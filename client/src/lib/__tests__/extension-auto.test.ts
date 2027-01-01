// Runs the extension's service worker scripts against a fake `chrome`
import { readFileSync } from "node:fs";
import { createContext, runInContext } from "node:vm";
import { describe, expect, it, vi } from "vitest";

const source = (name: string) =>
  readFileSync(new URL(`../../../../extension/${name}`, import.meta.url), "utf8");

function load({ allowed = true, saves = [{ id: "s1", url: "https://saved.com", title: "Saved" }], dismissed = [] as string[] } = {}) {
  const session: Record<string, unknown> = {};
  const event = { addListener: () => {} };
  const tab = { url: "https://docs.example.com/joins?token=secret#x", title: "SQL joins" };
  const chrome = {
    permissions: { contains: async () => allowed, onAdded: event, onRemoved: event },
    tabs: { get: async () => tab, onUpdated: event, onRemoved: event },
    action: { setBadgeText: vi.fn(async () => {}), setBadgeBackgroundColor: async () => {} },
    storage: {
      onChanged: event,
      local: { get: async () => ({ dismissed_saves: dismissed }) },
      session: {
        get: async (key: string) => ({ [key]: session[key] }),
        set: async (values: object) => void Object.assign(session, values),
        remove: async (key: string) => void delete session[key],
      },
    },
  };
  const apiFetch = vi.fn(async (_path: string, _options: { body: string }) => ({ ok: true, json: async () => saves }));
  const context = createContext({
    chrome,
    apiFetch,
    URL,
    API_BASE: "https://ritro.vercel.app",
    SUPABASE_URL: "https://x.supabase.co",
    getSession: async () => ({ access_token: "t", user_email: "a@b.com" }),
  });
  runInContext(source("sites.js") + source("auto.js"), context);
  const visit = () => context.suggestFor(1, tab) as Promise<void>;
  const restore = () => context.restoreBadge(1) as Promise<void>;
  return { visit, restore, tab, chrome, apiFetch, session, badge: chrome.action.setBadgeText };
}

describe("automatic suggestions", () => {
  it("sends nothing for a site the user hasn't allowed", async () => {
    const { visit, apiFetch } = load({ allowed: false });
    await visit();
    expect(apiFetch).not.toHaveBeenCalled();
  });

  it("leaves the query string out, shows a badge, and asks once per page", async () => {
    const { visit, apiFetch, badge } = load();
    await visit();
    await visit();
    expect(apiFetch).toHaveBeenCalledTimes(1);
    expect(JSON.parse(apiFetch.mock.calls[0][1].body)).toEqual({
      url: "https://docs.example.com/joins",
      title: "SQL joins",
      auto: true,
      dismissed: [],
    });
    expect(badge).toHaveBeenLastCalledWith({ text: "1", tabId: 1 });
  });

  it("tells the server which saves were marked not useful", async () => {
    const { visit, apiFetch } = load({ dismissed: ["s1"] });
    await visit();
    expect(JSON.parse(apiFetch.mock.calls[0][1].body).dismissed).toEqual(["s1"]);
  });

  it("doesn't restore the badge when the page is now the suggested save", async () => {
    const { visit, restore, tab, badge } = load();
    await visit();
    tab.url = "https://docs.example.com/joins?v=2";
    await restore();
    expect(badge).toHaveBeenLastCalledWith({ text: "1", tabId: 1 });
    const saved = load({ saves: [{ id: "s2", url: "https://docs.example.com/joins?v=3", title: "Self" }] });
    await saved.visit();
    saved.tab.url = "https://docs.example.com/joins?v=3";
    await saved.restore();
    expect(saved.badge).toHaveBeenLastCalledWith({ text: "", tabId: 1 });
  });

  it("drops a save dismissed while it was being cached", async () => {
    const dismissed: string[] = [];
    const { visit, chrome, session, badge } = load({ dismissed });
    const set = chrome.storage.session.set;
    // The popup dismisses and finishes clearing just before this write lands
    chrome.storage.session.set = async (values) => {
      dismissed.push("s1");
      await set(values);
    };
    await visit();
    expect(session).toEqual({});
    expect(badge).toHaveBeenLastCalledWith({ text: "", tabId: 1 });
  });

  it("ignores an answer for a title the page no longer has", async () => {
    const { visit, tab, chrome, session } = load();
    chrome.tabs.get = async () => ({ ...tab, title: "Newer title" });
    await visit();
    expect(session).toEqual({});
  });

  it("clears the badge for a save dismissed just before the badge is set", async () => {
    const dismissed: string[] = [];
    const { visit, session, badge } = load({ dismissed });
    // The popup dismisses and clears the badge before the worker's "1" arrives
    badge.mockImplementation(async (...args: unknown[]) => {
      if ((args[0] as { text: string }).text === "1") dismissed.push("s1");
    });
    await visit();
    expect(session).toEqual({});
    expect(badge).toHaveBeenLastCalledWith({ text: "", tabId: 1 });
  });

  it("keeps the current page as a candidate for another query string", async () => {
    const { visit, restore, tab, badge } = load({
      saves: [{ id: "s2", url: "https://docs.example.com/joins?v=1", title: "Self" }],
    });
    tab.url = "https://docs.example.com/joins?v=1";
    await visit();
    expect(badge).toHaveBeenLastCalledWith({ text: "", tabId: 1 });
    tab.url = "https://docs.example.com/joins?v=2";
    await visit();
    expect(badge).toHaveBeenLastCalledWith({ text: "1", tabId: 1 });
    tab.title = "Other title";
    await restore();
    expect(badge).toHaveBeenLastCalledWith({ text: "", tabId: 1 });
  });

  it.each(["visit", "restore"] as const)("drops a save dismissed after the cache was read (%s)", async (path) => {
    const dismissed: string[] = [];
    const page = load({ dismissed });
    await page.visit();
    const get = page.chrome.storage.session.get;
    page.chrome.storage.session.get = async (key) => {
      const result = await get(key);
      dismissed.push("s1");
      return result;
    };
    await page[path]();
    expect(page.session).toEqual({});
    expect(page.badge).toHaveBeenLastCalledWith({ text: "", tabId: 1 });
  });

  it("doesn't keep a dismissed save that is hidden on the current page", async () => {
    const dismissed: string[] = [];
    const { visit, tab, chrome, session } = load({
      dismissed,
      saves: [{ id: "s1", url: "https://docs.example.com/joins?v=1", title: "Self" }],
    });
    tab.url = "https://docs.example.com/joins?v=1";
    const set = chrome.storage.session.set;
    chrome.storage.session.set = async (values) => {
      dismissed.push("s1");
      await set(values);
    };
    await visit();
    expect(session).toEqual({});
  });
});
