
const productDB = []; // loaded from the server

/* ---------- STATE ---------- */
let currentUser = null;
let cart = [];
let orders = [];

/* ---------- INIT ---------- */
document.addEventListener("DOMContentLoaded", () => {
  loadUserSession();
  loadCart();
  loadProducts();
  updateCartUI();
  initChatWelcome();
});

/* =========================================================
   PAGE NAVIGATION
   ========================================================= */
function showPage(pageName) {
  document.querySelectorAll(".page").forEach(p => p.classList.remove("active"));
  document.getElementById(pageName + "-page").classList.add("active");

  document.querySelectorAll(".nav-link").forEach(l => l.classList.remove("active"));
  document.getElementById("nav-" + pageName).classList.add("active");

  if (pageName === "profile") refreshProfileUI();
  if (pageName === "cart") renderCart();

  window.scrollTo({ top: 0, behavior: "smooth" });
}

/* =========================================================
   SEARCH & PRODUCT MATCHING
   ========================================================= */
function searchProduct(query) {
  if (!query || query.trim() === "") {
    showToast("Please enter a product name to search");
    return;
  }
  query = query.trim().toLowerCase();

  // Match by name or keywords
  let matched = productDB.filter(p =>
    p.name.toLowerCase().includes(query) ||
    p.keywords.some(k => k.includes(query) || query.includes(k))
  );

  // Fallback: partial word match
  if (matched.length === 0) {
    const words = query.split(" ");
    matched = productDB.filter(p =>
      words.some(w => p.name.toLowerCase().includes(w) || p.keywords.some(k => k.includes(w)))
    );
  }

  if (matched.length === 0) {
    showToast("No matching products found. Try 'iPhone', 'laptop', 'shoes'...");
    return;
  }

  if (matched.length === 1) {
    openComparison(matched[0].id);
  } else {
    showSearchResults(matched);
  }
}

function showSearchResults(products) {
  const catalogSection = document.querySelector(".catalog-section");
  let resultsSection = document.getElementById("dynamicResults");

  if (!resultsSection) {
    resultsSection = document.createElement("section");
    resultsSection.id = "dynamicResults";
    resultsSection.className = "results-section";
    catalogSection.parentNode.insertBefore(resultsSection, catalogSection);
  }

  resultsSection.innerHTML = `
    <h2>🔎 Search Results (${products.length} found)</h2>
    <div class="results-grid">
      ${products.map(p => buildProductCard(p)).join("")}
    </div>
  `;
  resultsSection.scrollIntoView({ behavior: "smooth" });
}

/* =========================================================
   PRODUCT CARD BUILDER
   ========================================================= */
function buildProductCard(product) {
  const bestPrice = Math.min(...product.platforms.map(pl => pl.price));
  const bestRatingPlatform = product.platforms.reduce((a, b) => (b.rating > a.rating ? b : a));

  return `
    <div class="product-card">
      <div class="product-img" onclick="openComparison(${product.id})">${product.icon}</div>
      <h4 onclick="openComparison(${product.id})">${product.name}</h4>
      <div class="product-price">₹${bestPrice.toLocaleString()} <small>₹${product.platforms[0].mrp.toLocaleString()}</small></div>
      <div class="product-rating">⭐ ${bestRatingPlatform.rating} best rated (${bestRatingPlatform.name})</div>
      <div class="btn-row">
        <button class="btn-compare" onclick="openComparison(${product.id})">Compare</button>
        <button class="btn-compare btn-cart-small" onclick="quickAddToCart(${product.id})">🛒 Add</button>
      </div>
    </div>
  `;
}

function renderCatalog() {
  const grid = document.getElementById("catalogGrid");
  grid.innerHTML = productDB.map(p => buildProductCard(p)).join("");
}

/* =========================================================
   COMPARISON TABLE
   ========================================================= */
function openComparison(productId) {
  const product = productDB.find(p => p.id === productId);
  if (!product) return;

  const section = document.getElementById("comparisonSection");
  const lowestPrice = Math.min(...product.platforms.map(p => p.price));
  const highestRating = Math.max(...product.platforms.map(p => p.rating));

  const rows = product.platforms.map(pl => {
    const isBestPrice = pl.price === lowestPrice;
    const isBestRating = pl.rating === highestRating;
    const initials = pl.name.substring(0, 2).toUpperCase();

    return `
      <tr>
        <td>
          <div class="platform-cell">
            <div class="platform-icon" style="background:${pl.color}">${initials}</div>
            ${pl.name}
            ${isBestPrice ? '<span class="best-badge">Best Price</span>' : ''}
            ${isBestRating && !isBestPrice ? '<span class="best-badge" style="background:#FDCB6E;color:#2D3436;">Top Rated</span>' : ''}
          </div>
        </td>
        <td><b>₹${pl.price.toLocaleString()}</b> <span style="color:#999;text-decoration:line-through;font-size:12px;">₹${pl.mrp.toLocaleString()}</span>${priceNote(pl)}</td>
        <td>⭐ ${pl.rating} (${pl.reviews.toLocaleString()} reviews)</td>
        <td>${pl.delivery}</td>
        <td>${buyButton(product, pl)}</td>
      </tr>
    `;
  }).join("");

  section.innerHTML = `
    <div class="compare-box">
      <button class="close-compare" onclick="closeComparison()">✕</button>
      <h2>${product.icon} ${product.name}</h2>
      <p class="compare-sub">Comparing prices & ratings across ${product.platforms.length} platforms</p>
      <div class="compare-table-wrap">
        <table class="compare-table">
          <thead>
            <tr>
              <th>Platform</th>
              <th>Price</th>
              <th>Rating & Reviews</th>
              <th>Delivery</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    </div>
  `;
  section.style.display = "block";
  section.scrollIntoView({ behavior: "smooth" });
}

function closeComparison() {
  document.getElementById("comparisonSection").style.display = "none";
}

/* =========================================================
   CART SYSTEM
   ========================================================= */
function loadCart() {
  const saved = localStorage.getItem("buylo_cart");
  cart = saved ? JSON.parse(saved) : [];
}

function saveCart() {
  localStorage.setItem("buylo_cart", JSON.stringify(cart));
  updateCartUI();
}

function quickAddToCart(productId) {
  const product = productDB.find(p => p.id === productId);
  if (!product) return;
  // Pick the platform with lowest price by default
  const bestPlatform = product.platforms.reduce((a, b) => (b.price < a.price ? b : a));
  addToCartFromCompare(productId, bestPlatform.name);
}

function addToCartFromCompare(productId, platformName) {
  const product = productDB.find(p => p.id === productId);
  const platform = product.platforms.find(p => p.name === platformName);

  const cartItem = {
    cartId: Date.now(),
    productId: product.id,
    name: product.name,
    icon: product.icon,
    platform: platform.name,
    price: platform.price,
    color: platform.color
  };

  cart.push(cartItem);
  saveCart();
  showToast(`✅ ${product.name} added to cart from ${platform.name}!`);
}

function removeFromCart(cartId) {
  cart = cart.filter(item => item.cartId !== cartId);
  saveCart();
  renderCart();
  showToast("Item removed from cart");
}

function updateCartUI() {
  document.getElementById("cartBadge").textContent = cart.length;
  const statCart = document.getElementById("statCart");
  if (statCart) statCart.textContent = cart.length;
}

function renderCart() {
  const container = document.getElementById("cartItems");
  const summary = document.getElementById("cartSummary");

  if (cart.length === 0) {
    container.innerHTML = `<div class="empty-msg">🛒 Your cart is empty. Start comparing products to add items!</div>`;
    summary.style.display = "none";
    return;
  }

  container.innerHTML = cart.map(item => `
    <div class="cart-item">
      <div class="cart-item-img">${item.icon}</div>
      <div class="cart-item-info">
        <h4>${item.name}</h4>
        <p>From <b style="color:${item.color}">${item.platform}</b></p>
      </div>
      <div class="cart-item-price">₹${item.price.toLocaleString()}</div>
      <button class="remove-btn" onclick="removeFromCart(${item.cartId})">Remove</button>
    </div>
  `).join("");

  const total = cart.reduce((sum, item) => sum + item.price, 0);
  document.getElementById("cartTotal").textContent = "₹" + total.toLocaleString();
  summary.style.display = "flex";
}

/* =========================================================
   AUTHENTICATION SYSTEM
   ========================================================= */
function switchTab(tab) {
  document.querySelectorAll(".auth-tab").forEach(t => t.classList.remove("active"));
  document.querySelectorAll(".auth-form").forEach(f => f.classList.remove("active"));

  document.getElementById("tab-" + tab).classList.add("active");
  document.getElementById(tab + "Form").classList.add("active");
}

function refreshProfileUI() {
  const authBox = document.getElementById("authBox");
  const profileBox = document.getElementById("profileBox");

  if (currentUser) {
    authBox.style.display = "none";
    profileBox.style.display = "block";

    document.getElementById("profileName").textContent = currentUser.name;
    document.getElementById("profileEmail").textContent = currentUser.email;
    document.getElementById("avatarInitial").textContent = currentUser.name.charAt(0).toUpperCase();
    document.getElementById("statOrders").textContent = orders.length;
    document.getElementById("statCart").textContent = cart.length;

    renderOrderHistory();
  } else {
    authBox.style.display = "block";
    profileBox.style.display = "none";
  }
}

/* =========================================================
   ORDER HISTORY
   ========================================================= */
function renderOrderHistory() {
  const container = document.getElementById("orderHistory");

  if (orders.length === 0) {
    container.innerHTML = `<p class="empty-msg">No orders yet. Start shopping!</p>`;
    return;
  }

  container.innerHTML = orders.slice().reverse().map(order => `
    <div class="order-item">
      <div>
        <b>${order.id}</b><br>
        <small style="color:#636E72;">${order.items.length} item(s) • ${order.date}</small>
      </div>
      <div><b style="color:#6C5CE7;">₹${order.total.toLocaleString()}</b></div>
    </div>
  `).join("");
}

/* =========================================================
   CHATBOT
   ========================================================= */
const chatResponses = {
  "how does buylo work": "BuyLo searches for your product across Amazon, Flipkart & other platforms, then compares prices, ratings and reviews so you can pick the best deal! 🛍️",
  "how it works?": "BuyLo searches for your product across Amazon, Flipkart & other platforms, then compares prices, ratings and reviews so you can pick the best deal! 🛍️",
  "best price tips": "💡 Tip: Always check the 'Best Price' badge in our comparison table — it highlights the lowest price automatically. Also check delivery time before deciding!",
  "price tips": "💡 Tip: Always check the 'Best Price' badge in our comparison table — it highlights the lowest price automatically. Also check delivery time before deciding!",
  "track my cart": `You currently have ${cart.length} item(s) in your cart. Go to the Cart page from the top menu to view details! 🛒`,
  "track cart": `You currently have ${cart.length} item(s) in your cart. Go to the Cart page from the top menu to view details! 🛒`,
  "contact support": "📧 You can reach our support team at support@buylo.com or call us at +91-9876543210. We're happy to help!",
  "support": "📧 You can reach our support team at support@buylo.com or call us at +91-9876543210. We're happy to help!",
  "hi": "Hello! 👋 I'm BuyLo Assistant. Ask me about product comparisons",
   "hello": "Hi there! 😊 How can I help you shop smarter today?",
  "hey": "Hey! 👋 Need help comparing products or tracking your order?",
  "thanks": "You're welcome! Happy shopping with BuyLo! 🛍️",
  "thank you": "You're welcome! Happy shopping with BuyLo! 🛍️",
  "bye": "Goodbye! 👋 Come back soon for more great deals on BuyLo.",
  "who are you": "I'm the BuyLo Assistant 🤖 — here to help you compare prices, check reviews, and find the best deals across shopping platforms!",
  "default": "I'm still learning! 🤔 Try asking about 'how it works', 'price tips', 'track my cart', or 'contact support'. You can also just search for a product using the search bar above!"
};

function initChatWelcome() {
  const messagesBox = document.getElementById("chatbotMessages");
  addBotMessage("👋 Hi! I'm your BuyLo Assistant. Ask me anything about product comparison, pricing, or your cart — or use the quick buttons below!");
}

function toggleChatbot() {
  const win = document.getElementById("chatbotWindow");
  win.classList.toggle("open");
  if (win.classList.contains("open")) {
    document.getElementById("chatbotInput").focus();
  }
}

function addBotMessage(text) {
  const messagesBox = document.getElementById("chatbotMessages");
  const msg = document.createElement("div");
  msg.className = "chat-msg bot";
  msg.textContent = text;
  messagesBox.appendChild(msg);
  messagesBox.scrollTop = messagesBox.scrollHeight;
}

function addUserMessage(text) {
  const messagesBox = document.getElementById("chatbotMessages");
  const msg = document.createElement("div");
  msg.className = "chat-msg user";
  msg.textContent = text;
  messagesBox.appendChild(msg);
  messagesBox.scrollTop = messagesBox.scrollHeight;
}

function getBotResponse(userText) {
  const cleaned = userText.trim().toLowerCase().replace(/[?.!]/g, "");

  if (cleaned.includes("cart")) {
    return `You currently have ${cart.length} item(s) in your cart. Open the Cart page from the top menu. 🛒`;
  }

  // Direct match
  if (chatResponses[cleaned]) {
    return chatResponses[cleaned];
  }

  // Partial match - check if any key is contained in the user message
  for (const key in chatResponses) {
    if (key !== "default" && (cleaned.includes(key) || key.includes(cleaned))) {
      return chatResponses[key];
    }
  }

  // Check if user is asking about a product in our database
  const matchedProduct = productDB.find(p =>
    p.name.toLowerCase().includes(cleaned) ||
    p.keywords.some(k => cleaned.includes(k) || k.includes(cleaned))
  );

  if (matchedProduct) {
    const bestPrice = Math.min(...matchedProduct.platforms.map(pl => pl.price));
    const bestPlatform = matchedProduct.platforms.find(pl => pl.price === bestPrice);
    setTimeout(() => openComparison(matchedProduct.id), 800);
    return `Found it! 🎉 ${matchedProduct.name} is cheapest on ${bestPlatform.name} at ₹${bestPrice.toLocaleString()}. Opening comparison table for you now...`;
  }

  return chatResponses["default"];
}

function sendChat() {
  const input = document.getElementById("chatbotInput");
  const text = input.value.trim();
  if (text === "") return;

  addUserMessage(text);
  input.value = "";

  // Simulate typing delay
  setTimeout(() => {
    const response = getBotResponse(text);
    addBotMessage(response);
  }, 500);
}

function quickChat(text) {
  addUserMessage(text);
  setTimeout(() => {
    const response = getBotResponse(text);
    addBotMessage(response);
  }, 500);
}

/* =========================================================
   TOAST NOTIFICATIONS
   ========================================================= */
function showToast(message) {
  const toast = document.getElementById("toast");
  toast.textContent = message;
  toast.classList.add("show");

  setTimeout(() => {
    toast.classList.remove("show");
  }, 3000);
}

/* =========================================================
   ENTER KEY SUPPORT FOR SEARCH BOXES
   ========================================================= */
document.addEventListener("DOMContentLoaded", () => {
  const navInput = document.getElementById("navSearchInput");
  const heroInput = document.getElementById("heroSearchInput");

  if (navInput) {
    navInput.addEventListener("keypress", (e) => {
      if (e.key === "Enter") searchProduct(navInput.value);
    });
  }

  if (heroInput) {
    heroInput.addEventListener("keypress", (e) => {
      if (e.key === "Enter") searchProduct(heroInput.value);
    });
  }
});

/* =========================================================
   CLOSE CHATBOT WHEN CLICKING OUTSIDE (Optional UX improvement)
   ========================================================= */
document.addEventListener("click", (e) => {
  const chatWindow = document.getElementById("chatbotWindow");
  const chatToggle = document.querySelector(".chatbot-toggle");

  if (chatWindow && chatWindow.classList.contains("open")) {
    if (!chatWindow.contains(e.target) && !chatToggle.contains(e.target)) {
      // Uncomment below line if you want click-outside-to-close behavior
      // chatWindow.classList.remove("open");
    }
  }
});
/* =========================================================
   BACKEND API (auth, products, orders)
   ========================================================= */
async function api(url, body) {
  const headers = { "Content-Type": "application/json" };
  const token = localStorage.getItem("buylo_token");
  if (token) headers.Authorization = "Bearer " + token;
  const res = await fetch("/api" + url, { method: body ? "POST" : "GET", headers, body: body && JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || "Request failed"), { status: res.status });
  return data;
}

async function loadProducts() {
  try {
    productDB.splice(0, productDB.length, ...(await api("/products")));
    renderCatalog();
  } catch {
    showToast("Could not load products. Please refresh.");
  }
}

async function authenticate(url, body, msgEl) {
  try {
    const { user, token } = await api(url, body);
    localStorage.setItem("buylo_token", token);
    msgEl.textContent = "";
    currentUser = user;
    await loadOrders();
    refreshProfileUI();
    showToast(`👋 Welcome, ${user.name}!`);
  } catch (err) {
    msgEl.textContent = "⚠️ " + err.message;
  }
}

const field = id => document.getElementById(id).value;

function signupUser(e) {
  e.preventDefault();
  authenticate("/signup", { name: field("signupName"), email: field("signupEmail"), password: field("signupPassword") }, document.getElementById("signupMsg"));
  return false;
}

function loginUser(e) {
  e.preventDefault();
  authenticate("/login", { email: field("loginEmail"), password: field("loginPassword") }, document.getElementById("loginMsg"));
  return false;
}

function clearSession() {
  currentUser = null;
  orders = [];
  localStorage.removeItem("buylo_token");
}

function logoutUser() {
  clearSession();
  document.getElementById("loginForm").reset();
  document.getElementById("signupForm").reset();
  refreshProfileUI();
  showToast("You have been logged out");
  showPage("home");
}

async function loadUserSession() {
  // remove data saved by the old frontend-only version (had plain passwords)
  localStorage.removeItem("buylo_users");
  localStorage.removeItem("buylo_currentUser");
  if (!localStorage.getItem("buylo_token")) return;
  try {
    currentUser = await api("/me");
    await loadOrders();
    refreshProfileUI();
  } catch (err) {
    if (err.status === 401) clearSession();
  }
}

async function loadOrders() {
  orders = await api("/orders");
}

async function checkout() {
  if (cart.length === 0) return;
  if (!currentUser) {
    showToast("Please login to checkout");
    showPage("profile");
    return;
  }
  const button = document.querySelector("#cartSummary button");
  button.disabled = true;
  try {
    const order = await api("/orders", { items: cart.map(({ productId, platform }) => ({ productId, platform })) });
    orders.push(order);
    cart = [];
    saveCart();
    renderCart();
    showToast("🎉 Order placed successfully!");
    showPage("profile");
  } catch (err) {
    if (err.status === 401) { clearSession(); showPage("profile"); }
    showToast(err.message);
  } finally {
    button.disabled = false;
  }
}

/* =========================================================
   PRICE TRUST LABELS + BUY NOW LINKS
   ========================================================= */
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function priceNote(pl) {
  const d = pl.verifiedAt && new Date(pl.verifiedAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
  const text = !d ? "⚠ Sample price" : pl.source === "api" ? `✔ Official API · ${d}` : `✔ Verified · ${d}`;
  return `<div style="font-size:11px;color:${d ? "#00a37a" : "#d98200"};">${text}</div>`;
}

function buyButton(product, pl) {
  if (/^https:\/\//.test(pl.url || ""))
    return `<a class="buy-btn" style="display:inline-block;text-decoration:none;" href="${esc(pl.url)}" target="_blank" rel="noopener noreferrer sponsored">Buy Now ↗</a>`;
  return `<button class="buy-btn" onclick="addToCartFromCompare(${product.id}, '${esc(pl.name)}')">Add to Cart</button>`;
}
