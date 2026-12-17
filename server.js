const { User, Product, Order } = require("./models");

require("dotenv").config();
// Fix for MongoDB "querySrv ETIMEOUT": set DNS_SERVERS=8.8.8.8,1.1.1.1 in .env
if (process.env.DNS_SERVERS) require("dns").setServers(process.env.DNS_SERVERS.split(","));
const path = require("path");
const express = require("express");
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const rateLimit = require("express-rate-limit");
const { refreshPrices } = require("./refresh");

const { MONGODB_URI, JWT_SECRET, PORT = 5000, ADMIN_KEY, REFRESH_HOURS } = process.env;
if (!MONGODB_URI || !JWT_SECRET) throw new Error("Set MONGODB_URI and JWT_SECRET");

const app = express();
app.set("trust proxy", 1);
app.use(express.json({ limit: "20kb" }));
app.use(express.static(path.join(__dirname, "public")));

const publicUser = u => ({ name: u.name, email: u.email });
const session = u => ({ user: publicUser(u), token: jwt.sign({ id: u._id }, JWT_SECRET, { expiresIn: "7d" }) });
const publicOrder = o => ({ id: o.orderId, items: o.items, total: o.total, date: o.createdAt.toISOString().slice(0, 10) });
const fail = (res, code, error) => res.status(code).json({ error });

function auth(req, res, next) {
  try {
    req.userId = jwt.verify((req.headers.authorization || "").replace("Bearer ", ""), JWT_SECRET).id;
    next();
  } catch {
    fail(res, 401, "Please login again");
  }
}

const authLimit = rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, message: { error: "Too many attempts. Try later." } });

app.post("/api/signup", authLimit, async (req, res) => {
  const name = String(req.body?.name || "").trim();
  const email = String(req.body?.email || "").trim().toLowerCase();
  const password = String(req.body?.password || "");
  if (!name || !email.includes("@") || password.length < 6) return fail(res, 400, "Enter name, valid email and 6+ character password");
  if (await User.exists({ email })) return fail(res, 409, "Email already registered. Please login.");
  const user = await User.create({ name, email, passwordHash: await bcrypt.hash(password, 10) });
  res.status(201).json(session(user));
});

app.post("/api/login", authLimit, async (req, res) => {
  const user = await User.findOne({ email: String(req.body?.email || "").trim().toLowerCase() });
  if (!user || !(await bcrypt.compare(String(req.body?.password || ""), user.passwordHash)))
    return fail(res, 401, "Invalid email or password.");
  res.json(session(user));
});

app.get("/api/me", auth, async (req, res) => {
  const user = await User.findById(req.userId);
  if (!user) return fail(res, 401, "Account not found");
  res.json(publicUser(user));
});

app.get("/api/products", async (req, res) => {
  res.json(await Product.find({}, "-_id -__v").sort("id").lean());
});

app.get("/api/orders", auth, async (req, res) => {
  const orders = await Order.find({ user: req.userId }).sort("createdAt");
  res.json(orders.map(publicOrder));
});

// Prices are read from the database, never trusted from the browser
app.post("/api/orders", auth, async (req, res) => {
  const wanted = req.body?.items;
  if (!Array.isArray(wanted) || !wanted.length || wanted.length > 50) return fail(res, 400, "Cart must have 1 to 50 items");
  const products = await Product.find().lean();
  const items = [];
  for (const w of wanted) {
    const p = products.find(x => x.id === w?.productId);
    const pl = p?.platforms.find(x => x.name === w.platform);
    if (!pl) return fail(res, 400, "An item in your cart is no longer available");
    items.push({ productId: p.id, name: p.name, icon: p.icon, platform: pl.name, price: pl.price });
  }
  const total = items.reduce((sum, i) => sum + i.price, 0);
  const order = await Order.create({ user: req.userId, orderId: "ORD" + Date.now(), items, total });
  res.status(201).json(publicOrder(order));
});

// ---- Admin (send header x-admin-key) ----
const admin = (req, res, next) => (ADMIN_KEY && req.headers["x-admin-key"] === ADMIN_KEY ? next() : fail(res, 403, "Admin key required"));

app.post("/api/admin/refresh", authLimit, admin, async (req, res) => res.json(await refreshPrices()));

app.post("/api/admin/product", authLimit, admin, async (req, res) => {
  const { id, name, icon = "🛍️", keywords = [] } = req.body || {};
  if (!id || !name) return fail(res, 400, "id and name are required");
  await Product.updateOne({ id }, { $setOnInsert: { id, name, icon, keywords, platforms: [] } }, { upsert: true });
  res.status(201).json({ ok: true });
});

// Add or update a store listing (Amazon ASIN, Flipkart FSN, or a manually verified Meesho/Myntra price)
app.post("/api/admin/listing", authLimit, admin, async (req, res) => {
  const { productId, platform, price, mrp, url, externalId, rating, reviews, delivery, color } = req.body || {};
  const p = await Product.findOne({ id: productId });
  if (!p || !platform || !(price > 0)) return fail(res, 400, "Valid productId, platform and price are required");
  if (url && !/^https:\/\//.test(url)) return fail(res, 400, "url must start with https://");
  let pl = p.platforms.find(x => x.name === platform);
  if (!pl) pl = p.platforms[p.platforms.push({ name: platform, color: color || "#6c5ce7", rating: 4, reviews: 0, delivery: "-" }) - 1];
  const patch = Object.fromEntries(Object.entries({ price, mrp: mrp ?? price, url, externalId, rating, reviews, delivery }).filter(([, v]) => v !== undefined));
  Object.assign(pl, patch, { source: "manual", verifiedAt: new Date() });
  await p.save();
  res.json({ ok: true });
});

app.use((err, req, res, next) => {
  console.error(err);
  fail(res, err.status || 500, "Something went wrong");
});

mongoose.connect(MONGODB_URI, { serverSelectionTimeoutMS: 20000, family: 4 }).then(async () => {
  if (!(await Product.countDocuments())) await Product.insertMany(require("./products.json"));
  app.listen(PORT, () => console.log(`BuyLo running on port ${PORT}`));
  const run = () => refreshPrices().then(r => console.log("Price refresh:", r)).catch(console.error);
  run();
  setInterval(run, (Number(REFRESH_HOURS) || 12) * 3600 * 1000);
}).catch(err => { console.error(err); process.exit(1); });
