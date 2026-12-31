// Shared by popup.js's page and the service worker. Needs API_BASE and SUPABASE_URL from auth.js.
// Automatic suggestions are off until the user allows a site. The granted site permissions are
// the allowlist, so there is no second list to keep in step with Chrome's.

// The extension's own hosts already have permission, so they can't be switched on or off
const OWN_HOSTS = [new URL(API_BASE).hostname, new URL(SUPABASE_URL).hostname];

// "https://docs.example.com/a?b" -> "https://docs.example.com/*", or null if it can't be allowed
function sitePattern(url) {
  if (!URL.canParse(url ?? "")) return null;
  const { protocol, hostname } = new URL(url);
  if (protocol !== "http:" && protocol !== "https:") return null;
  if (OWN_HOSTS.includes(hostname)) return null;
  return `${protocol}//${hostname}/*`;
}

const suggestionKey = (tabId) => `suggestion:${tabId}`;
// Older answers are not shown, so a save deleted on the website stops being suggested
const FRESH_MS = 5 * 60 * 1000;

// The part of a page's address that matching uses. Query strings and fragments can carry tokens.
function pageAddress(url) {
  const { origin, pathname } = new URL(url);
  return origin + pathname;
}

// Drops every tab's suggestion for a save that was dismissed or deleted
async function forgetSave(id) {
  const all = await chrome.storage.session.get(null);
  for (const [key, value] of Object.entries(all)) {
    if (!key.startsWith("suggestion:") || value.save?.id !== id) continue;
    await chrome.storage.session.remove(key);
    await chrome.action.setBadgeText({ text: "", tabId: Number(key.split(":")[1]) }).catch(() => {});
  }
}
