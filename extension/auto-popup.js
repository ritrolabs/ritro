// Popup side of automatic suggestions: the per-site switch and the suggestion for this page.
// Uses auth.js, sites.js, and isSafeUrl and escapeHtml from popup.js.
const autoToggle = document.getElementById("auto-toggle");
const autoHint = document.getElementById("auto-hint");
const suggestionBox = document.getElementById("suggestion");

async function showAutoState() {
  autoToggle.classList.add("hidden");
  autoHint.classList.add("hidden");
  suggestionBox.innerHTML = "";

  const { access_token, user_email } = await getSession();
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const pattern = sitePattern(tab?.url);
  if (!access_token || !pattern) return;

  const allowed = await chrome.permissions.contains({ origins: [pattern] });
  const { hostname } = new URL(tab.url);
  autoToggle.textContent = allowed ? `Stop suggesting on ${hostname}` : `Suggest saves on ${hostname}`;
  autoToggle.dataset.pattern = pattern;
  autoToggle.dataset.allowed = String(allowed);
  autoToggle.classList.remove("hidden");
  autoHint.classList.toggle("hidden", allowed);
  if (!allowed) return;

  const key = suggestionKey(tab.id);
  const stored = (await chrome.storage.session.get(key))[key];
  if (!stored?.save || stored.user_email !== user_email) return;
  if (stored.address !== pageAddress(tab.url) || stored.title !== tab.title || stored.save.url === tab.url) return;
  if (Date.now() - stored.at >= FRESH_MS) return chrome.action.setBadgeText({ text: "", tabId: tab.id });
  renderSuggestion(stored.save);
}

function renderSuggestion(save) {
  suggestionBox.innerHTML = `
    <p class="suggestion-label">You saved something related</p>
    <div class="bookmark-item">
      <div class="bookmark-info">
        <a href="${isSafeUrl(save.url) ? escapeHtml(save.url) : "#"}" target="_blank" rel="noopener noreferrer" class="bookmark-title">
          ${escapeHtml(save.title || save.url)}
        </a>
      </div>
      <button type="button" class="ghost">Not useful</button>
    </div>`;
  suggestionBox.querySelector("button").addEventListener("click", async () => {
    const { dismissed_saves = [] } = await chrome.storage.local.get("dismissed_saves");
    // Newest 500 are enough, and keep storage from growing without end
    await chrome.storage.local.set({ dismissed_saves: [...dismissed_saves, save.id].slice(-500) });
    await forgetSave(save.id);
    suggestionBox.innerHTML = "";
  });
}

autoToggle.addEventListener("click", async () => {
  // Must be the first call: Chrome only allows asking for a permission directly from a click
  const change = autoToggle.dataset.allowed === "true" ? "remove" : "request";
  await chrome.permissions[change]({ origins: [autoToggle.dataset.pattern] });
  await showAutoState();
});

// A lookup can finish after the popup has opened
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "session" && Object.keys(changes).some((k) => k.startsWith("suggestion:"))) showAutoState();
});

// Refresh after login, and drop everything on logout
new MutationObserver(showAutoState).observe(document.getElementById("main-view"), {
  attributeFilter: ["class"],
});
showAutoState();
