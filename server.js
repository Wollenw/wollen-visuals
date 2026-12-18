const express = require("express");
const multer = require("multer");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const ROOT = __dirname;
const PROJECTS = path.join(ROOT, "PROJECTS");
const PORT = process.env.PORT || 3000;
const CATEGORIES = ["AUTOMOTIVE", "PRODUCT VISUALIZATION", "EXPERIMENTAL CGI", "COMMERCIAL WORK"];
const EXT = { "image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp" };
CATEGORIES.forEach((c) => fs.mkdirSync(path.join(PROJECTS, c), { recursive: true }));

// ---- admin password (ADMIN_PASSWORD env, or generated once and stored hashed) ----
const AUTH_FILE = path.join(ROOT, ".admin.json");
const hash = (pw, salt) => crypto.scryptSync(pw, salt, 32).toString("hex");
let auth;
if (process.env.ADMIN_PASSWORD) {
  const salt = crypto.randomBytes(16).toString("hex");
  auth = { salt, hash: hash(process.env.ADMIN_PASSWORD, salt) };
} else if (fs.existsSync(AUTH_FILE)) {
  auth = JSON.parse(fs.readFileSync(AUTH_FILE, "utf8"));
} else {
  const pw = crypto.randomBytes(9).toString("base64url");
  const salt = crypto.randomBytes(16).toString("hex");
  auth = { salt, hash: hash(pw, salt) };
  fs.writeFileSync(AUTH_FILE, JSON.stringify(auth));
  console.log(`\n  First run - admin password: ${pw}\n  (set ADMIN_PASSWORD to choose your own)\n`);
}
const sessions = new Map();
const attempts = new Map();
const cookie = (req) => Object.fromEntries((req.headers.cookie || "").split(";").map((c) => c.trim().split("=")).filter((p) => p[0]));
const isAdmin = (req) => sessions.has(cookie(req).wv_session);
const requireAdmin = (req, res, next) => (isAdmin(req) ? next() : res.status(401).json({ error: "Not signed in" }));

// ---- storage helpers ----
const slugRe = /^[a-z0-9-]+$/;
const fileRe = /^[a-z0-9._-]+$/i;
const slugify = (s) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 50) || "project";

function listAll() {
  const out = [];
  for (const cat of CATEGORIES) {
    const dir = path.join(PROJECTS, cat);
    for (const d of fs.readdirSync(dir, { withFileTypes: true })) {
      const f = path.join(dir, d.name, "project.json");
      if (d.isDirectory() && fs.existsSync(f)) {
        try { out.push({ ...JSON.parse(fs.readFileSync(f, "utf8")), category: cat }); } catch {}
      }
    }
  }
  return out;
}
const find = (slug) => (slugRe.test(slug) ? listAll().find((p) => p.slug === slug) : null);
const dirOf = (p) => path.join(PROJECTS, p.category, p.slug);
const save = (p) => {
  const { category, ...rest } = p;
  rest.updated = new Date().toISOString();
  fs.writeFileSync(path.join(dirOf(p), "project.json"), JSON.stringify(rest, null, 2));
};
const media = (p, f) => `/media/${encodeURIComponent(p.category)}/${p.slug}/${f}`;
const view = (p) => ({
  slug: p.slug, title: p.title, description: p.description, category: p.category, status: p.status,
  year: p.year, updated: p.updated, cover: p.cover ? media(p, p.cover) : null,
  images: p.images.map((f) => ({ file: f, url: media(p, f) })),
});

const app = express();
app.disable("x-powered-by");
app.use(express.json({ limit: "1mb" }));
app.use((req, res, next) => { res.set("X-Content-Type-Options", "nosniff"); next(); });

// ---- auth ----
app.post("/api/login", (req, res) => {
  const ip = req.ip, a = attempts.get(ip) || { n: 0, t: Date.now() };
  if (Date.now() - a.t > 15 * 60e3) { a.n = 0; a.t = Date.now(); }
  if (a.n >= 8) return res.status(429).json({ error: "Too many attempts. Try again later." });
  const ok = typeof req.body.password === "string" &&
    crypto.timingSafeEqual(Buffer.from(hash(req.body.password, auth.salt)), Buffer.from(auth.hash));
  if (!ok) { attempts.set(ip, { n: a.n + 1, t: a.t }); return res.status(401).json({ error: "Wrong password" }); }
  const tok = crypto.randomBytes(24).toString("hex");
  sessions.set(tok, Date.now());
  res.set("Set-Cookie", `wv_session=${tok}; HttpOnly; SameSite=Strict; Path=/; Max-Age=86400`);
  res.json({ ok: true });
});
app.post("/api/logout", (req, res) => {
  sessions.delete(cookie(req).wv_session);
  res.set("Set-Cookie", "wv_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0");
  res.json({ ok: true });
});
app.get("/api/me", (req, res) => res.json({ admin: isAdmin(req), categories: CATEGORIES }));

// ---- public API (published only) ----
app.get("/api/projects", (req, res) => {
  const list = listAll().filter((p) => p.status === "published" && p.images.length)
    .sort((a, b) => (b.created || "").localeCompare(a.created || ""));
  res.json(list.map(view));
});
app.get("/api/projects/:slug", (req, res) => {
  const p = find(req.params.slug);
  if (!p || p.status !== "published") return res.status(404).json({ error: "Not found" });
  res.json(view(p));
});

// ---- media: drafts only visible to admin ----
app.get("/media/:cat/:slug/:file", (req, res) => {
  const { cat, slug, file } = req.params;
  const p = CATEGORIES.includes(cat) && find(slug);
  if (!p || p.category !== cat || !fileRe.test(file) || !p.images.includes(file)) return res.status(404).end();
  if (p.status !== "published" && !isAdmin(req)) return res.status(404).end();
  res.set("Cache-Control", p.status === "published" ? "public, max-age=86400" : "private, no-store");
  res.sendFile(file, { root: dirOf(p) });
});

// ---- admin API ----
const admin = express.Router();
admin.use(requireAdmin);

admin.get("/projects", (req, res) => {
  res.json(listAll().sort((a, b) => (b.updated || "").localeCompare(a.updated || "")).map(view));
});

admin.post("/projects", (req, res) => {
  const { title, description = "", category, status = "draft" } = req.body;
  if (!title || !CATEGORIES.includes(category)) return res.status(400).json({ error: "Title and valid category required" });
  const slug = `${slugify(title)}-${crypto.randomBytes(2).toString("hex")}`;
  const p = { slug, title: String(title).slice(0, 120), description: String(description).slice(0, 5000), category,
    status: status === "published" ? "published" : "draft", year: String(new Date().getFullYear()),
    cover: null, images: [], created: new Date().toISOString() };
  fs.mkdirSync(dirOf(p), { recursive: true });
  save(p);
  res.json(view(p));
});

admin.put("/projects/:slug", (req, res) => {
  const p = find(req.params.slug);
  if (!p) return res.status(404).json({ error: "Not found" });
  const b = req.body, oldCat = p.category;
  if (typeof b.title === "string" && b.title.trim()) p.title = b.title.slice(0, 120);
  if (typeof b.description === "string") p.description = b.description.slice(0, 5000);
  if (typeof b.year === "string") p.year = b.year.slice(0, 10);
  if (b.status === "draft" || b.status === "published") p.status = b.status;
  if (typeof b.cover === "string" && p.images.includes(b.cover)) p.cover = b.cover;
  if (Array.isArray(b.order) && b.order.length === p.images.length && b.order.every((f) => p.images.includes(f))) p.images = b.order;
  if (b.category && CATEGORIES.includes(b.category) && b.category !== oldCat) {
    fs.renameSync(path.join(PROJECTS, oldCat, p.slug), path.join(PROJECTS, b.category, p.slug));
    p.category = b.category;
  }
  save(p);
  res.json(view(p));
});

admin.delete("/projects/:slug", (req, res) => {
  const p = find(req.params.slug);
  if (!p) return res.status(404).json({ error: "Not found" });
  fs.rmSync(dirOf(p), { recursive: true, force: true });
  res.json({ ok: true });
});

const upload = multer({
  storage: multer.diskStorage({
    destination: (req, f, cb) => { const p = find(req.params.slug); p ? cb(null, dirOf(p)) : cb(new Error("Project not found")); },
    filename: (req, f, cb) => cb(null, `${Date.now().toString(36)}-${crypto.randomBytes(3).toString("hex")}${EXT[f.mimetype]}`),
  }),
  limits: { fileSize: 150 * 1024 * 1024, files: 30 },
  fileFilter: (req, f, cb) => (EXT[f.mimetype] ? cb(null, true) : cb(new Error("Only JPG, PNG and WebP images are allowed"))),
});
admin.post("/projects/:slug/images", (req, res) => {
  if (!find(req.params.slug)) return res.status(404).json({ error: "Not found" });
  upload.array("images", 30)(req, res, (err) => {
    if (err) return res.status(400).json({ error: err.message });
    const p = find(req.params.slug);
    for (const f of req.files) p.images.push(f.filename);
    if (!p.cover && p.images.length) p.cover = p.images[0];
    save(p);
    res.json(view(p));
  });
});

admin.delete("/projects/:slug/images/:file", (req, res) => {
  const p = find(req.params.slug);
  if (!p || !p.images.includes(req.params.file)) return res.status(404).json({ error: "Not found" });
  fs.rmSync(path.join(dirOf(p), req.params.file), { force: true });
  p.images = p.images.filter((f) => f !== req.params.file);
  if (p.cover === req.params.file) p.cover = p.images[0] || null;
  save(p);
  res.json(view(p));
});
app.use("/api/admin", admin);

app.use("/admin", (req, res) => res.sendFile("index.html", { root: path.join(ROOT, "admin") }));
app.use(express.static(path.join(ROOT, "public")));
app.use((err, req, res, next) => res.status(500).json({ error: "Server error" }));

app.listen(PORT, () => console.log(`WOLLEN VISUALS running: http://localhost:${PORT}  |  dashboard: http://localhost:${PORT}/admin`));
