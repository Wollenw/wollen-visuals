const CATS = ["ALL", "AUTOMOTIVE", "PRODUCT VISUALIZATION", "EXPERIMENTAL CGI", "COMMERCIAL WORK"];
const EMAIL = "ethanlucasw6@gmail.com";
const IG = "https://www.instagram.com/wollen_visuals/";
const PHONE = "618-974-6448";
const app = document.getElementById("app");
const nav = document.getElementById("nav");
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
let P = [];
let pending = null;

const fromApi = (p) => {
  const cover = p.cover || p.images[0]?.url;
  return { slug: p.slug, title: esc(p.title), cat: p.category, year: esc(p.year), desc: esc(p.description).replace(/\n/g, "<br>"), cover, shots: p.images.map((i) => i.url).filter((u) => u !== cover) };
};

const home = () => {
  const hero = P[0];
  return `
<section class="hero" id="top">
  ${hero ? `<div class="bg"><img src="${hero.cover}" alt="${hero.title}"></div>` : ""}
  <div class="hero-copy">
    <h1>WOLLEN<br>VISUALS</h1>
    <p class="sub">Automotive &amp; Product Visualization</p>
    <p class="tag">“Crafted through light, form &amp; detail.”</p>
    <a class="btn" href="#/" data-go="work">EXPLORE WORK</a>
  </div>
</section>
<section id="work">
  <div class="sec-head fade"><h2>Selected Work</h2>
    <div class="filters">${CATS.filter((c) => c === "ALL" || P.some((p) => p.cat === c)).map((c, i) => `<button class="${i ? "" : "on"}" data-f="${c}">${c}</button>`).join("")}</div></div>
  <div class="grid">${P.map((p) => `
    <a class="card fade" href="#/work/${p.slug}" data-cat="${p.cat}">
      <div class="img"><img src="${p.cover}" alt="${p.title}" loading="lazy"></div>
      <div class="meta"><h3>${p.title}</h3><span>${p.cat}</span></div></a>`).join("")}</div>
</section>
<section class="about" id="about"><div class="about-in">
  <h2 class="fade">Light, material<br>&amp; precision.</h2>
  <div class="fade"><p>Wollen Visuals is an independent 3D artist creating visually striking digital imagery for automotive, product and commercial work.</p>
  <p>Every frame is built around attention to detail: considered lighting, accurate materials, deliberate composition and uncompromising realism.</p>
  <div class="skills"><span>MODELING</span><span>LIGHTING</span><span>SHADING</span><span>RENDERING</span><span>POST</span></div></div>
</div></section>
<section class="contact" id="contact"><div class="contact-in">
  <h2 class="fade">Let’s create<br>something.</h2>
  <div class="fade"><p>Commercial visualization inquiries and creative collaborations.</p>
  <div class="links"><a href="mailto:${EMAIL}">${EMAIL}</a><a href="tel:+1${PHONE.replace(/\D/g,'')}">${PHONE}</a><a href="${IG}" target="_blank" rel="noopener">Instagram ↗</a></div></div>
</div></section>
<footer><span>© ${new Date().getFullYear()} WOLLEN VISUALS</span><span>3D VISUALIZATION &amp; CGI</span></footer>`;
};

const project = (p, i) => {
  const n = P[(i + 1) % P.length], pr = P[(i - 1 + P.length) % P.length];
  return `<article class="project">
  <div class="p-head"><div><span class="cat">${p.cat}</span><h1>${p.title}</h1></div>
    <div><p>${p.desc}</p><div class="facts" style="margin-top:28px"><div>YEAR<b>${p.year}</b></div><div>CATEGORY<b>${p.cat}</b></div></div></div></div>
  <div class="shots">${[p.cover, ...p.shots].map((s) => `<div class="fade"><img src="${s}" alt="${p.title}" loading="lazy" onload="if(this.naturalWidth>this.naturalHeight*1.3)this.parentNode.classList.add('wide')"></div>`).join("")}</div>
  <div class="pager"><a href="#/work/${pr.slug}"><small>PREVIOUS</small>${pr.title}</a><a href="#/work/${n.slug}" style="text-align:right"><small>NEXT</small>${n.title}</a></div>
  <footer><a href="#/" data-go="work">← ALL WORK</a><a href="mailto:${EMAIL}">${EMAIL}</a></footer></article>`;
};

function reveal() {
  const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } }), { threshold: .08 });
  document.querySelectorAll(".fade").forEach((el) => io.observe(el));
}

function render() {
  const m = location.hash.match(/^#\/work\/(.+)$/);
  const i = m ? P.findIndex((p) => p.slug === m[1]) : -1;
  app.innerHTML = i >= 0 ? project(P[i], i) : home();
  if (i < 0 && pending) { const t = pending; pending = null; setTimeout(() => document.getElementById(t)?.scrollIntoView({ behavior: "smooth" }), 30); }
  else window.scrollTo(0, 0);
  reveal();
}

document.addEventListener("click", (e) => {
  const go = e.target.closest("[data-go]");
  if (go) {
    e.preventDefault();
    const t = go.dataset.go;
    if (location.hash.startsWith("#/work/")) { pending = t; location.hash = "#/"; }
    else document.getElementById(t)?.scrollIntoView({ behavior: "smooth" });
    return;
  }
  if (e.target.closest("[data-home]")) { if (!location.hash.startsWith("#/work/")) { e.preventDefault(); scrollTo({ top: 0, behavior: "smooth" }); } return; }
  const f = e.target.closest("[data-f]");
  if (f) {
    document.querySelectorAll(".filters button").forEach((b) => b.classList.toggle("on", b === f));
    document.querySelectorAll(".card").forEach((c) => c.classList.toggle("hide", f.dataset.f !== "ALL" && c.dataset.cat !== f.dataset.f));
  }
});
addEventListener("hashchange", render);
addEventListener("scroll", () => nav.classList.toggle("solid", scrollY > 60), { passive: true });

// Live API when running server.js; static projects.json on Vercel.
const load = (u) => fetch(u).then((r) => { if (!r.ok) throw 0; return r.json(); });
load("/api/projects").catch(() => load("/projects.json"))
  .then((l) => { P = l.map(fromApi); }).catch(() => {}).finally(render);
