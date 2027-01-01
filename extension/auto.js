// Automatic related saves, on sites the user allowed: one quiet badge per page, never an
// overlay on the page itself. Uses auth.js and sites.js. Failures stay silent.

const inFlight = new Set();

function setSuggestionBadge(tabId, on) {
  chrome.action.setBadgeText({ text: on ? "1" : "", tabId }).catch(() => {});
  if (on) chrome.action.setBadgeBackgroundColor({ color: "#3E3A9C", tabId }).catch(() => {});
}

// Every path that shows a suggestion goes through here. The dismissed list is read after the
// badge is set, so a dismissal that lands while we were working always wins.
async function showSuggestionBadge(tabId, on, save) {
  setSuggestionBadge(tabId, on);
  // Checked even with the badge off: a cached save can be shown later, on another query string
  if (!save) return;
  const { dismissed_saves = [] } = await chrome.storage.local.get("dismissed_saves");
  if (!dismissed_saves.includes(save.id)) return;
  await chrome.storage.session.remove(suggestionKey(tabId));
  setSuggestionBadge(tabId, false);
}

async function suggestFor(tabId, tab) {
  const pattern = sitePattern(tab.url);
  if (!pattern || !(await chrome.permissions.contains({ origins: [pattern] }))) return;
  const { access_token, user_email } = await getSession();
  if (!access_token) return;

  // Chrome can report the same page as loaded more than once: ask the server only once
  const key = suggestionKey(tabId);
  const stored = (await chrome.storage.session.get(key))[key];
  // Keyed on what is sent, so a change of query string alone doesn't ask again
  const address = pageAddress(tab.url);
  if (
    stored?.address === address &&
    stored.title === tab.title &&
    stored.user_email === user_email &&
    Date.now() - stored.at < FRESH_MS
  )
    return showSuggestionBadge(tabId, Boolean(stored.save) && stored.save.url !== tab.url, stored.save);
  const request = `${tabId} ${address} ${tab.title}`;
  if (inFlight.has(request)) return;
  inFlight.add(request);

  try {
    setSuggestionBadge(tabId, false);
    const { dismissed_saves = [] } = await chrome.storage.local.get("dismissed_saves");
    const res = await apiFetch("/api/bookmarks/related", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: address, title: tab.title, auto: true, dismissed: dismissed_saves }),
    });
    if (!res.ok) return;
    const saves = await res.json();

    // The tab, the account or the permission may have changed while this was in flight
    const now = await chrome.tabs.get(tabId);
    if (!now.url || pageAddress(now.url) !== address || now.title !== tab.title) return;
    if ((await getSession()).user_email !== user_email) return;
    if (!(await chrome.permissions.contains({ origins: [pattern] }))) return;
    // Read again: a save may have been marked not useful while the server was answering
    const latest = (await chrome.storage.local.get("dismissed_saves")).dismissed_saves ?? [];
    // Keep a save even if it is this exact page: it applies again once the query string changes
    const candidates = saves.filter((s) => !latest.includes(s.id));
    const save = candidates.find((s) => s.url !== now.url) ?? candidates[0] ?? null;
    const entry = { address, title: tab.title, user_email, save, at: Date.now() };
    await chrome.storage.session.set({ [key]: entry });
    // Logout can finish its cleanup while the lines above are waiting
    if ((await getSession()).user_email !== user_email) {
      await chrome.storage.session.remove(key);
      return setSuggestionBadge(tabId, false);
    }
    await showSuggestionBadge(tabId, Boolean(save) && save.url !== now.url, save);
  } finally {
    inFlight.delete(request);
  }
}

// Puts the suggestion badge back after other feedback used the same spot
async function restoreBadge(tabId) {
  const key = suggestionKey(tabId);
  const stored = (await chrome.storage.session.get(key))[key];
  const { url, title } = await chrome.tabs.get(tabId);
  const { user_email } = await getSession();
  // The same checks the popup makes before it shows the suggestion
  const current =
    Boolean(url && stored?.save) &&
    stored.address === pageAddress(url) &&
    stored.title === title &&
    stored.save.url !== url &&
    stored.user_email === user_email &&
    Date.now() - stored.at < FRESH_MS;
  await showSuggestionBadge(tabId, current, stored?.save);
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
