// Builds the static site for hosting (Vercel): copies published projects into public/work and writes public/projects.json.
const fs = require("fs");
const path = require("path");
const PROJECTS = path.join(__dirname, "PROJECTS");
const OUT = path.join(__dirname, "public");
fs.rmSync(path.join(OUT, "work"), { recursive: true, force: true });
const list = [];
for (const cat of fs.readdirSync(PROJECTS, { withFileTypes: true }).filter((d) => d.isDirectory())) {
  for (const d of fs.readdirSync(path.join(PROJECTS, cat.name), { withFileTypes: true }).filter((x) => x.isDirectory())) {
    const src = path.join(PROJECTS, cat.name, d.name), f = path.join(src, "project.json");
    if (!fs.existsSync(f)) continue;
    const p = JSON.parse(fs.readFileSync(f, "utf8"));
    if (p.status !== "published" || !p.images.length) continue;
    const dest = path.join(OUT, "work", p.slug);
    fs.mkdirSync(dest, { recursive: true });
    const url = (n) => `/work/${p.slug}/${n}`;
    p.images.forEach((n) => fs.copyFileSync(path.join(src, n), path.join(dest, n)));
    list.push({ slug: p.slug, title: p.title, description: p.description, category: cat.name, year: p.year, created: p.created,
      cover: url(p.cover || p.images[0]), images: p.images.map((n) => ({ file: n, url: url(n) })) });
  }
}
list.sort((a, b) => (b.created || "").localeCompare(a.created || ""));
fs.writeFileSync(path.join(OUT, "projects.json"), JSON.stringify(list));
console.log(`Built ${list.length} published project(s)`);
