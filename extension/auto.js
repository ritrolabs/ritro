// Automatic related saves, on sites the user allowed: one quiet badge per page, never an
// overlay on the page itself. Uses auth.js and sites.js. Failures stay silent.

const inFlight = new Set();

function setSuggestionBadge(tabId, on) {
  chrome.action.setBadgeText({ text: on ? "1" : "", tabId }).catch(() => {});
  if (on) chrome.action.setBadgeBackgroundColor({ color: "#3E3A9C", tabId }).catch(() => {});
}

async function suggestFor(tabId, tab) {
  const pattern = sitePattern(tab.url);
  if (!pattern || !(await chrome.permissions.contains({ origins: [pattern] }))) return;
  const { access_token, user_email } = await getSession();
  if (!access_token) return;

  // Chrome can report the same page as loaded more than once: ask the server only once
  const key = suggestionKey(tabId);
  const stored = (await chrome.storage.session.get(key))[key];
  if (stored?.pageUrl === tab.url && stored.user_email === user_email)
    return setSuggestionBadge(tabId, Boolean(stored.save));
  const request = `${tabId} ${tab.url}`;
  if (inFlight.has(request)) return;
  inFlight.add(request);

  try {
    setSuggestionBadge(tabId, false);
    // Path only: query strings and fragments can carry tokens, and matching doesn't use them
    const { origin, pathname } = new URL(tab.url);
    const res = await apiFetch("/api/bookmarks/related", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: origin + pathname, title: tab.title, auto: true }),
    });
    if (!res.ok) return;
    const saves = await res.json();
    const { dismissed_saves = [] } = await chrome.storage.local.get("dismissed_saves");
    const save = saves.find((s) => s.url !== tab.url && !dismissed_saves.includes(s.id)) ?? null;

    // The tab, the account or the permission may have changed while this was in flight
    const now = await chrome.tabs.get(tabId);
    if (now.url !== tab.url || (await getSession()).user_email !== user_email) return;
    if (!(await chrome.permissions.contains({ origins: [pattern] }))) return;
    await chrome.storage.session.set({ [key]: { pageUrl: tab.url, user_email, save } });
    setSuggestionBadge(tabId, Boolean(save));
  } finally {
    inFlight.delete(request);
  }
}

async function clearSuggestions() {
  const keys = Object.keys(await chrome.storage.session.get(null)).filter((k) => k.startsWith("suggestion:"));
  await chrome.storage.session.remove(keys);
  for (const k of keys) setSuggestionBadge(Number(k.split(":")[1]), false);
}

chrome.tabs.onUpdated.addListener((tabId, change, tab) => {
  // tab.url is only filled in for sites we have permission on
  if (change.status === "complete" && tab.url) suggestFor(tabId, tab).catch(() => {});
});

chrome.tabs.onRemoved.addListener((tabId) => chrome.storage.session.remove(suggestionKey(tabId)));

// A site was just switched on: check the page already open. Done here because
// Chrome can close the popup while it shows the permission question.
chrome.permissions.onAdded.addListener(async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.url) suggestFor(tab.id, tab).catch(() => {});
});
chrome.permissions.onRemoved.addListener(() => clearSuggestions());

// Logout or a different account: the next person must not see these
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && changes.user_email) clearSuggestions();
});
