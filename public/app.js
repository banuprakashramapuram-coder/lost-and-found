const API = "/api";
const $ = (s) => document.querySelector(s);
let token = localStorage.getItem("ledgerToken") || "";
let mode = "login";
let items = [];

function toast(message) {
  const node = $("#toast");
  node.textContent = message;
  node.classList.add("show");
  setTimeout(() => node.classList.remove("show"), 2800);
}
async function request(path, options = {}) {
  const response = await fetch(API + path, {
    ...options,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(options.headers || {}) }
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.error || "Something went wrong.");
    error.status = response.status;
    throw error;
  }
  return data;
}
function updateAccountUI(user) {
  $("#loginOpen").classList.toggle("hidden", Boolean(user));
  $("#accountMenu").classList.toggle("hidden", !user);
  if (!user) {
    $("#accountMenu").open = false;
    return;
  }
  $("#profileInitial").textContent = user.name.trim().charAt(0).toUpperCase();
  $("#accountLabel").textContent = user.name.split(/\s+/)[0];
  $("#accountName").textContent = user.name;
  $("#accountEmail").textContent = user.email;
  $("#accountRole").classList.toggle("hidden", user.role !== "admin");
}
function clearSession() {
  token = "";
  localStorage.removeItem("ledgerToken");
  updateAccountUI(null);
}
async function restoreSession() {
  if (!token) {
    updateAccountUI(null);
    return;
  }
  try {
    const data = await request("/auth/me");
    updateAccountUI(data.user);
  } catch (error) {
    if (error.status === 401 || error.status === 404) clearSession();
    else toast("Unable to verify your session. Check your connection and refresh.");
  }
}
function openAuth() {
  $("#authMessage").textContent = "";
  $("#authDialog").showModal();
}
function openReport() {
  if (!token) { toast("Sign in first to publish a clue."); openAuth(); return; }
  $("#reportMessage").textContent = "";
  $("#reportDialog").showModal();
}
$("#loginOpen").addEventListener("click", openAuth);
$("#logoutButton").addEventListener("click", () => {
  clearSession();
  toast("You have been signed out.");
});
$("#reportOpen").addEventListener("click", openReport);
$("#reportOpenBottom").addEventListener("click", openReport);

document.querySelectorAll("[data-mode]").forEach(button => button.addEventListener("click", () => {
  mode = button.dataset.mode;
  document.querySelectorAll("[data-mode]").forEach(b => b.classList.toggle("active", b === button));
  $("#nameWrap").classList.toggle("hidden", mode !== "register");
  const emailInput = $("#authForm [name=email]");
  if (mode === "register") emailInput.pattern = ".+@(?:[^.@\\s]+\\.)*saiuniversity\\.edu\\.in";
  else emailInput.removeAttribute("pattern");
  $("#authSubmit").textContent = mode === "register" ? "Create account ↗" : "Sign in ↗";
  $("#authMessage").textContent = "";
}));
$("#authForm").addEventListener("submit", async event => {
  event.preventDefault();
  const form = Object.fromEntries(new FormData(event.currentTarget));
  try {
    const data = await request(`/auth/${mode === "register" ? "register" : "login"}`, { method: "POST", body: JSON.stringify(form) });
    token = data.token;
    localStorage.setItem("ledgerToken", token);
    updateAccountUI(data.user);
    $("#accountMenu").open = false;
    $("#authDialog").close();
    toast(`Welcome to the archive, ${data.user.name}.`);
    event.currentTarget.reset();
  } catch (error) { $("#authMessage").textContent = error.message; }
});
$("#reportForm").addEventListener("submit", async event => {
  event.preventDefault();
  const data = Object.fromEntries(new FormData(event.currentTarget));
  try {
    await request("/items", { method: "POST", body: JSON.stringify(data) });
    $("#reportDialog").close();
    event.currentTarget.reset();
    toast("Your clue has been added to the archive.");
    loadItems();
    restoreSession();
  } catch (error) { $("#reportMessage").textContent = error.message; }
});

function safe(value = "") {
  return String(value).replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]));
}
function renderItems(list) {
  const grid = $("#itemGrid");
  if (!list.length) {
    grid.innerHTML = '<div class="empty-state">No clues match this search. Try another keyword or clear a filter.</div>';
    return;
  }
  grid.innerHTML = list.map((item, index) => {
    const date = item.date ? new Date(item.date).toLocaleDateString(undefined, { month: "short", day: "numeric" }) : "DATE UNKNOWN";
    const visual = item.imageUrl ? `<img src="${safe(item.imageUrl)}" alt="" loading="lazy">` : `<b>${item.type === "found" ? "⚿" : "▤"}</b>`;
    return `<article class="item-card"><div class="item-visual ${item.type === "found" ? "visual-key" : "visual-book"}">${visual}<span>FIELD CLUE · ${String(index + 1).padStart(3, "0")}</span></div><div class="item-body"><div class="item-meta"><span class="status ${safe(item.type)}">${safe(item.type).toUpperCase()}</span><span>${safe(item.location).toUpperCase()} · ${safe(date)}</span></div><h3>${safe(item.title)}</h3><p>${safe(item.description)}</p><button class="claim-link" data-claim="${safe(item._id)}">Submit a claim <span>↗</span></button></div></article>`;
  }).join("");
  grid.querySelectorAll("[data-claim]").forEach(button => button.addEventListener("click", async () => {
    if (!token) { openAuth(); return; }
    const message = prompt("Share a detail that proves this item belongs to you or that you can identify it:");
    if (!message) return;
    try { await request(`/items/${button.dataset.claim}/claims`, { method: "POST", body: JSON.stringify({ message }) }); toast("Claim submitted for review."); }
    catch (error) { toast(error.message); }
  }));
}
async function loadItems() {
  const params = new URLSearchParams();
  if ($("#searchInput").value.trim()) params.set("q", $("#searchInput").value.trim());
  if ($("#typeFilter").value) params.set("type", $("#typeFilter").value);
  if ($("#categoryFilter").value) params.set("category", $("#categoryFilter").value);
  try {
    const data = await request("/items?" + params.toString());
    items = data.items || [];
    renderItems(items);
    $("#boardNote").textContent = `${items.length} live clue${items.length === 1 ? "" : "s"} in the archive.`;
  } catch {
    $("#boardNote").textContent = "Sample clues are shown until the server and database are connected.";
  }
}
["searchInput", "typeFilter", "categoryFilter"].forEach(id => $("#" + id).addEventListener(id === "searchInput" ? "input" : "change", loadItems));
$("#refreshBtn").addEventListener("click", loadItems);
document.querySelectorAll("[data-demo]").forEach(button => button.addEventListener("click", () => toast("Connect MongoDB to load and claim live campus reports.")));
loadItems();