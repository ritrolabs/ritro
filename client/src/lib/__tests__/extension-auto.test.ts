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
  return { visit, apiFetch, session, badge: chrome.action.setBadgeText };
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
    });
    expect(badge).toHaveBeenLastCalledWith({ text: "1", tabId: 1 });
  });

  it("shows nothing for a save marked not useful", async () => {
    const { visit, session, badge } = load({ dismissed: ["s1"] });
    await visit();
    expect(session["suggestion:1"]).toMatchObject({ save: null });
    expect(badge).toHaveBeenLastCalledWith({ text: "", tabId: 1 });
  });
});
