// "Related saves": only runs on click, so the current page is read only when the user asks.
// Uses apiFetch (auth.js), showAuthView, isSafeUrl and escapeHtml (popup.js).
const relatedBtn = document.getElementById("related-btn");
const relatedList = document.getElementById("related-list");

function renderRelated(saves) {
  if (saves.length === 0) {
    relatedList.innerHTML = '<p class="empty-state">Nothing related in your saves yet.</p>';
    return;
  }
  relatedList.innerHTML = saves
    .map(
      (s) => `
    <div class="bookmark-item">
      <div class="bookmark-info">
        <a href="${isSafeUrl(s.url) ? escapeHtml(s.url) : "#"}" target="_blank" rel="noopener noreferrer" class="bookmark-title">
          ${escapeHtml(s.title || s.url)}
        </a>
      </div>
    </div>`,
    )
    .join("");
}

relatedBtn.addEventListener("click", async () => {
  relatedBtn.disabled = true;
  relatedList.innerHTML = '<p class="empty-state">Looking...</p>';
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!isSafeUrl(tab?.url)) {
      relatedList.innerHTML = '<p class="empty-state">This works on web pages only.</p>';
      return;
    }
    const { user_email: requestedFor } = await getSession();
    const res = await apiFetch("/api/bookmarks/related", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: tab.url, title: tab.title }),
    });
    if (!res.ok) throw new Error("lookup failed");
    const saves = await res.json();
    // Logged out or switched account while loading: never show the previous account's saves
    const { user_email: current } = await getSession();
    if (current === requestedFor) renderRelated(saves);
  } catch (e) {
    relatedList.innerHTML = "";
    if (e.status === 401) return showAuthView();
    relatedList.innerHTML = '<p class="empty-state">Couldn\'t look up related saves. Try again.</p>';
  } finally {
    relatedBtn.disabled = false;
  }
});

// The next account must not see this one's results. Every way out (log out, expired session)
// ends at the login view, so clear whenever the main view is hidden.
const mainViewEl = document.getElementById("main-view");
new MutationObserver(() => {
  if (mainViewEl.classList.contains("hidden")) relatedList.innerHTML = "";
}).observe(mainViewEl, { attributeFilter: ["class"] });
