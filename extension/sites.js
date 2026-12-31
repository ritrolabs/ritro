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
