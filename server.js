require("dotenv").config();
const express = require("express");
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const cors = require("cors");
const path = require("path");

const app = express();
app.use(cors());
app.use(express.json({ limit: "2mb" }));
app.use(express.static(path.join(__dirname, "public")));
app.use((req, res, next) => {
  if (["POST", "PUT", "PATCH"].includes(req.method) && req.path.startsWith("/api/") &&
      (!req.is("application/json") || !req.body || typeof req.body !== "object" || Array.isArray(req.body))) {
    return res.status(400).json({ error: "A JSON request body is required." });
  }
  next();
});

const User = mongoose.model("User", new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true },
  role: { type: String, enum: ["user", "admin"], default: "user" }
}, { timestamps: true }));

const Item = mongoose.model("Item", new mongoose.Schema({
  title: { type: String, required: true, trim: true },
  category: { type: String, required: true },
  description: { type: String, required: true },
  location: { type: String, required: true },
  date: { type: Date, required: true },
  type: { type: String, enum: ["lost", "found"], required: true },
  imageUrl: String,
  status: { type: String, enum: ["open", "claimed", "returned"], default: "open" },
  owner: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true }
}, { timestamps: true }));

const Claim = mongoose.model("Claim", new mongoose.Schema({
  item: { type: mongoose.Schema.Types.ObjectId, ref: "Item", required: true },
  claimant: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  message: { type: String, required: true },
  status: { type: String, enum: ["pending", "approved", "rejected"], default: "pending" }
}, { timestamps: true }));

app.get("/api/health", (req, res) => {
  res.json({ status: "ok" });
});

function auth(req, res, next) {
  const token = (req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  if (!token) return res.status(401).json({ error: "Please sign in to continue." });
  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET);
    next();
  } catch {
    return res.status(401).json({ error: "Your session is invalid. Please sign in again." });
  }
}
function adminOnly(req, res, next) {
  if (req.user.role !== "admin") return res.status(403).json({ error: "Administrator access required." });
  next();
}
function asyncRoute(fn) {
  return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
}

app.post("/api/auth/register", asyncRoute(async (req, res) => {
  const { name, email, password } = req.body;
  const normalizedEmail = typeof email === "string" ? email.trim().toLowerCase() : "";
  if (!name || !normalizedEmail || !password || password.length < 8)
    return res.status(400).json({ error: "Name, email, and a password of at least 8 characters are required." });
  if (!/^[^\s@]+@(?:[^\s@.]+\.)*saiuniversity\.edu\.in$/.test(normalizedEmail))
    return res.status(400).json({ error: "Please use your Sai University email ending in @saiuniversity.edu.in." });
  const exists = await User.findOne({ email: normalizedEmail });
  if (exists) return res.status(409).json({ error: "An account with this email already exists." });
  const user = await User.create({ name, email: normalizedEmail, passwordHash: await bcrypt.hash(password, 12) });
  res.status(201).json({ token: sign(user), user: publicUser(user) });
}));
app.post("/api/auth/login", asyncRoute(async (req, res) => {
  const user = await User.findOne({ email: (req.body.email || "").toLowerCase() });
  if (!user || !(await bcrypt.compare(req.body.password || "", user.passwordHash)))
    return res.status(401).json({ error: "Email or password is incorrect." });
  res.json({ token: sign(user), user: publicUser(user) });
}));
function sign(user) {
  if (!process.env.JWT_SECRET) throw new Error("JWT_SECRET is not configured.");
  return jwt.sign({ id: user._id.toString(), role: user.role, name: user.name }, process.env.JWT_SECRET, { expiresIn: "2h" });
}
function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
function publicUser(user) {
  return { id: user._id, name: user.name, email: user.email, role: user.role };
}
app.get("/api/auth/me", auth, asyncRoute(async (req, res) => {
  const user = await User.findById(req.user.id).select("-passwordHash");
  if (!user) return res.status(404).json({ error: "Account not found." });
  res.json({ user });
}));

app.get("/api/items", asyncRoute(async (req, res) => {
  const filter = { status: { $ne: "returned" } };
  if (req.query.type && ["lost", "found"].includes(req.query.type)) filter.type = req.query.type;
  if (req.query.category) filter.category = req.query.category;
  if (req.query.location) filter.location = new RegExp(escapeRegex(req.query.location), "i");
  if (req.query.q) filter.$or = [
    { title: new RegExp(escapeRegex(req.query.q), "i") },
    { description: new RegExp(escapeRegex(req.query.q), "i") }
  ];
  const items = await Item.find(filter).sort({ createdAt: -1 }).limit(100).populate("owner", "name");
  res.json({ items });
}));
app.post("/api/items", auth, asyncRoute(async (req, res) => {
  const { title, category, description, location, date, type, imageUrl } = req.body;
  if (![title, category, description, location, date, type].every(Boolean))
    return res.status(400).json({ error: "Please complete all required fields." });
  if (!["lost", "found"].includes(type)) return res.status(400).json({ error: "Type must be lost or found." });
  const item = await Item.create({ title, category, description, location, date, type, imageUrl, owner: req.user.id });
  res.status(201).json({ item });
}));
app.get("/api/me/items", auth, asyncRoute(async (req, res) => {
  res.json({ items: await Item.find({ owner: req.user.id }).sort({ createdAt: -1 }) });
}));
app.get("/api/me/claims", auth, asyncRoute(async (req, res) => {
  res.json({ claims: await Claim.find({ claimant: req.user.id }).populate("item").sort({ createdAt: -1 }) });
}));
app.post("/api/items/:id/claims", auth, asyncRoute(async (req, res) => {
  const item = await Item.findById(req.params.id);
  if (!item) return res.status(404).json({ error: "Item not found." });
  if (item.owner.toString() === req.user.id) return res.status(400).json({ error: "You cannot claim your own listing." });
  if (!req.body.message) return res.status(400).json({ error: "Tell us how you can identify this item." });
  const claim = await Claim.create({ item: item._id, claimant: req.user.id, message: req.body.message });
  res.status(201).json({ claim });
}));
app.get("/api/admin/overview", auth, adminOnly, asyncRoute(async (req, res) => {
  const [items, openItems, claims, pendingClaims, returned] = await Promise.all([
    Item.countDocuments(), Item.countDocuments({ status: "open" }), Claim.countDocuments(),
    Claim.countDocuments({ status: "pending" }), Item.countDocuments({ status: "returned" })
  ]);
  res.json({ stats: { items, openItems, claims, pendingClaims, returned } });
}));
app.get("/api/admin/claims", auth, adminOnly, asyncRoute(async (req, res) => {
  res.json({ claims: await Claim.find().populate("item").populate("claimant", "name email").sort({ createdAt: -1 }) });
}));
app.patch("/api/admin/claims/:id", auth, adminOnly, asyncRoute(async (req, res) => {
  const { status } = req.body;
  if (!["approved", "rejected"].includes(status)) return res.status(400).json({ error: "Status must be approved or rejected." });
  const claim = await Claim.findByIdAndUpdate(req.params.id, { status }, { new: true }).populate("item");
  if (!claim) return res.status(404).json({ error: "Claim not found." });
  if (status === "approved") await Item.findByIdAndUpdate(claim.item._id, { status: "claimed" });
  res.json({ claim });
}));
app.patch("/api/admin/items/:id/status", auth, adminOnly, asyncRoute(async (req, res) => {
  const { status } = req.body;
  if (!["open", "claimed", "returned"].includes(status)) return res.status(400).json({ error: "Invalid item status." });
  const item = await Item.findByIdAndUpdate(req.params.id, { status }, { new: true });
  if (!item) return res.status(404).json({ error: "Item not found." });
  res.json({ item });
}));

app.use((err, req, res, next) => {
  if (err.name === "ValidationError") return res.status(400).json({ error: "Please check the submitted information." });
  if (err.name === "CastError") return res.status(400).json({ error: "The submitted identifier or date is invalid." });
  if (err.code === 11000) return res.status(409).json({ error: "That email is already registered." });
  if (err.type === "entity.parse.failed") return res.status(400).json({ error: "The JSON request body is invalid." });
  if (err.status >= 400 && err.status < 500) return res.status(err.status).json({ error: "The request could not be processed." });
  console.error(err);
  res.status(500).json({ error: "Something went wrong. Please try again." });
});

let connectionPromise;
async function connectToDatabase() {
  if (!process.env.MONGODB_URI) throw new Error("MONGODB_URI is not configured.");
  if (!process.env.JWT_SECRET) throw new Error("JWT_SECRET is not configured.");
  if (mongoose.connection.readyState === 1) return;
  if (!connectionPromise) {
    connectionPromise = mongoose.connect(process.env.MONGODB_URI, {
      serverSelectionTimeoutMS: 8000,
      connectTimeoutMS: 8000
    }).catch(error => {
      connectionPromise = null;
      throw error;
    });
  }
  await connectionPromise;
}

if (require.main === module) {
  connectToDatabase()
    .then(() => app.listen(process.env.PORT || 3000, () => console.log(`Portal running at http://localhost:${process.env.PORT || 3000}`)))
    .catch(error => { console.error("Application startup failed:", error.message); process.exit(1); });
}

module.exports = { app, connectToDatabase };
