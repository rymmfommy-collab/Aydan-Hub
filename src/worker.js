// Aydan Hub Worker
// Serves the static site from /Aydan Hub and adds dynamic routes:
//   /app/<slug>   one indexable page per item in the Supabase `files` table
//   /sitemap.xml  lists the home page and every item page
//   /robots.txt   points crawlers to the sitemap
//   /api/comments accepts new comments/questions (shown right away; admin can delete)

const SUPABASE_URL = 'https://tvasdkfdizdwkroatgno.supabase.co';
// Publishable key: safe to be public. Access is limited by row-level security.
const SUPABASE_KEY = 'sb_publishable_UQ0g7DJ4_Um1nrAEd6z4nA_LnMUIcSA';
const SITE_NAME = 'çábTech';
const CACHE_SECONDS = 120;

// IndexNow (Bing, Yandex and others). The key is public by design: the same
// text is served at /<key>.txt so search engines can confirm you own the site.
const INDEXNOW_KEY = 'c2f08c072e75993255f893bafcf1877d';
// Tried in order. IndexNow shares submissions between participating search engines,
// so the first one that accepts is enough. If one is throttling (429), try the next.
const INDEXNOW_ENDPOINTS = [
  'https://api.indexnow.org/IndexNow',
  'https://www.bing.com/indexnow',
  'https://yandex.com/indexnow',
];
// Only this account may trigger notifications.
const ADMIN_EMAIL = 'rymmfommy@gmail.com';

const CATEGORY_LABELS = {
  GAMES: 'Game',
  APPS: 'App',
  LINK: 'Description',
  FILES: 'File',
  HOME: 'File',
};

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

// Returns a normalised http(s) URL, or null for anything else.
function safeHttp(u) {
  try {
    const x = new URL(u);
    return x.protocol === 'https:' || x.protocol === 'http:' ? x.href : null;
  } catch (e) {
    return null;
  }
}

async function supabase(path, fresh = false) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    headers: { apikey: SUPABASE_KEY, Accept: 'application/json' },
    ...(fresh ? {} : { cf: { cacheTtl: CACHE_SECONDS, cacheEverything: true } }),
  });
  if (!res.ok) throw new Error(`Supabase responded ${res.status}`);
  return res.json();
}

function htmlResponse(body, status = 200, extra = {}) {
  return new Response(body, {
    status,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': status === 200 ? `public, max-age=${CACHE_SECONDS}` : 'no-store',
      ...extra,
    },
  });
}

const BASE_CSS = `
  :root { --p:#7d5fff; --s:#ff00de; --bg:#ffffff; --ink:#14102e; --soft:#5b5683; --desc:#2b2552; --accent:#5a3fe0; --qtext:#c200a8;
    --header-bg:rgba(255,255,255,.95); --line:rgba(125,95,255,.22); --header-shadow:0 4px 24px rgba(125,95,255,.12);
    --card:#fff; --card-border:rgba(125,95,255,.22); --card-shadow:0 6px 18px rgba(125,95,255,.10);
    --pic-bg:#efeaff; --input-bg:#f6f3ff; --input-border:rgba(125,95,255,.30);
    --gold:#8a6d3b; --teal:#1b6b78; --pill:#efeaff; --pill-on:#ffffff; --menu-bg:rgba(250,247,255,.55); }
  :root[data-theme="dark"] { --bg:#070512; --ink:#ffffff; --soft:#b9b3dd; --desc:#e6e2ff; --accent:#cfc4ff; --qtext:#ffb3f3;
    --header-bg:rgba(7,5,18,.95); --line:rgba(255,255,255,.12); --header-shadow:0 4px 24px rgba(0,0,0,.35);
    --card:rgba(255,255,255,.04); --card-border:rgba(255,255,255,.12); --card-shadow:none;
    --pic-bg:rgba(255,255,255,.06); --input-bg:rgba(255,255,255,.07); --input-border:rgba(255,255,255,.18);
    --gold:#d1b27a; --teal:#7dd3e0; --pill:rgba(255,255,255,.10); --pill-on:rgba(255,255,255,.20); --menu-bg:rgba(7,5,18,.55); }
  * { box-sizing: border-box; }
  body { margin:0; background:var(--bg); color:var(--ink); font-family:'Inter',system-ui,sans-serif; line-height:1.55; }
    /* HEADER: logo at the left, title in the middle, buttons at the right */
  .site-head { position: relative; z-index: 30; background: var(--header-bg); border-bottom: 1px solid var(--line); }
  .site-row { display: flex; align-items: center; gap: 8px; padding: 10px 4%; }
  .logo { flex: none; display: block; }
  .logo img { width: 46px; height: 46px; display: block; filter: drop-shadow(0 0 8px rgba(125,95,255,0.35)); }
  .site-title { flex: 1; min-width: 0; text-align: center; text-decoration: none; color: inherit; }
  .kicker { font-size: 0.56rem; letter-spacing: 0.24em; text-transform: uppercase; color: var(--gold); font-weight: 500; }
  .brand-name { font-size: 1.05rem; font-weight: 800; margin: 2px 0; letter-spacing: -0.2px; line-height: 1.1; }
  .brand-tag { font-size: 0.62rem; color: var(--teal); letter-spacing: 0.02em; line-height: 1.25; }
  .acts { flex: none; display: flex; align-items: center; gap: 4px; }
  .icon-btn { width: 36px; height: 36px; display: inline-flex; align-items: center; justify-content: center; background: none; border: 0; padding: 0; cursor: pointer; color: var(--ink); text-decoration: none; }
  .icon-btn svg { width: 24px; height: 24px; stroke: currentColor; fill: none; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
  .icon-btn:hover { color: var(--p); }
  .icon-btn.round { width: 38px; height: 38px; margin-right: 2px; border: 1px solid var(--line); border-radius: 50%; }
  .icon-btn.round svg { width: 20px; height: 20px; }
  :root[data-theme="light"] .icon-btn .moon { display: none; }
  :root[data-theme="dark"] .icon-btn .sun { display: none; }
  .searchbar { display: none; padding: 10px 5%; border-top: 1px solid var(--line); background: var(--bg); }
  .searchbar.open { display: block; }
  .searchbar input { width: 100%; box-sizing: border-box; font: inherit; color: var(--ink); background: var(--pic-bg); border: 1px solid var(--line); border-radius: 12px; padding: 12px 14px; }
  /* full-page transparent menu */
    .menu { position: fixed; inset: 0; z-index: 10000; display: flex; flex-direction: column; align-items: flex-end; padding: 22px 7% 40px; background: var(--menu-bg);
        -webkit-backdrop-filter: blur(14px) saturate(160%); backdrop-filter: blur(14px) saturate(160%);
        opacity: 0; visibility: hidden; transition: opacity 0.25s ease, visibility 0.25s; }
    .menu.open { opacity: 1; visibility: visible; }
    .menu .close { width: 44px; height: 44px; border-radius: 50%; border: 1px solid var(--line); background: var(--header-bg); display: flex; align-items: center; justify-content: center; cursor: pointer; margin-bottom: 26px; padding: 0; color: var(--ink); }
    .menu .close svg { width: 22px; height: 22px; stroke: currentColor; fill: none; stroke-width: 2.2; stroke-linecap: round; }
    .menu a { display: block; text-align: right; padding: 14px 4px; font-weight: 900; font-size: clamp(1.8rem, 8vw, 2.6rem); letter-spacing: -0.5px; text-transform: uppercase; color: var(--ink); text-decoration: none; }
    .menu a:hover { color: var(--p); }
    .menu .menu-brand { margin-top: auto; align-self: center; font-size: 0.7rem; letter-spacing: 0.28em; text-transform: uppercase; color: var(--gold); }
    @media (prefers-reduced-motion: reduce) { .menu { transition: none; } }
  main { max-width:720px; margin:0 auto; padding:28px 5% 60px; }
  h1 { font-size:clamp(1.6rem,6vw,2.4rem); font-weight:900; margin:0 0 6px; }
  .crumbs { font-size:.8rem; color:var(--soft); margin-bottom:18px; }
  .crumbs a { color:var(--p); text-decoration:none; }
  .hero { display:flex; gap:18px; align-items:flex-start; flex-wrap:wrap; margin-bottom:22px; }
  .icon { width:140px; height:140px; border-radius:18px; object-fit:cover; background:var(--pic-bg); border:1px solid rgba(125,95,255,.25); box-shadow:0 0 18px rgba(125,95,255,.25); }
  .tag { display:inline-block; background:rgba(125,95,255,.14); color:var(--accent); border-radius:999px; padding:2px 12px; font-size:.75rem; font-weight:700; text-transform:uppercase; letter-spacing:1px; }
  .btn { display:inline-block; margin-top:14px; background:linear-gradient(45deg,var(--p),var(--s)); color:#fff; text-decoration:none; padding:14px 28px; border-radius:12px; font-weight:900; text-transform:uppercase; letter-spacing:1px; }
  h2 { font-size:1.1rem; margin:30px 0 10px; color:var(--p); text-transform:uppercase; letter-spacing:1px; }
  p.desc { white-space:pre-line; color:var(--desc); }
  dl { display:grid; grid-template-columns:max-content 1fr; gap:8px 18px; margin:0; background:var(--card); box-shadow:var(--card-shadow); border:1px solid var(--card-border); border-radius:14px; padding:16px 18px; }
  dt { color:var(--soft); font-size:.8rem; text-transform:uppercase; letter-spacing:1px; font-weight:700; }
  dd { margin:0; overflow-wrap:anywhere; }
  ul.links { list-style:none; margin:0; padding:0; display:flex; flex-direction:column; gap:10px; }
  ul.links a { display:flex; align-items:center; gap:12px; padding:12px 14px; border-radius:14px; color:var(--ink); text-decoration:none; background:var(--card); box-shadow:var(--card-shadow); border:1px solid var(--card-border); }
  ul.links a:hover { border-color:var(--p); }
  ul.links .t { flex:1; min-width:0; display:flex; flex-direction:column; gap:2px; }
  ul.links .n { font-weight:900; }
  ul.links .d { font-size:.85rem; color:var(--soft); }
  ul.links .go { flex-shrink:0; color:#fff; background:linear-gradient(45deg,var(--p),var(--s)); border-radius:8px; padding:6px 12px; font-size:.75rem; font-weight:900; text-transform:uppercase; }
  .cm { list-style:none; margin:0 0 18px; padding:0; display:flex; flex-direction:column; gap:10px; }
  .cm li { background:var(--card); box-shadow:var(--card-shadow); border:1px solid var(--card-border); border-radius:14px; padding:12px 14px; }
  .cm .who { font-weight:900; }
  .cm .q { margin-left:8px; font-size:.65rem; background:rgba(255,0,222,.12); color:var(--qtext); border-radius:999px; padding:1px 8px; text-transform:uppercase; letter-spacing:1px; }
  .cm .when { color:var(--soft); font-size:.75rem; margin-left:8px; }
  .cm p { margin:6px 0 0; white-space:pre-line; overflow-wrap:anywhere; color:var(--desc); }
  .cm .rep { margin-top:8px; padding:8px 12px; border-left:3px solid var(--p); background:rgba(125,95,255,.12); border-radius:0 10px 10px 0; font-size:.92rem; }
  .cm .rep b { color:var(--accent); }
  form.cf { display:flex; flex-direction:column; gap:10px; background:var(--card); box-shadow:var(--card-shadow); border:1px solid var(--card-border); border-radius:14px; padding:16px; }
  form.cf input, form.cf textarea, form.cf select { font:inherit; color:var(--ink); background:var(--input-bg); border:1px solid var(--input-border); border-radius:10px; padding:10px 12px; width:100%; }
  form.cf textarea { min-height:90px; resize:vertical; }
  form.cf .row { display:flex; gap:10px; } form.cf .row > * { flex:1; min-width:0; }
  form.cf button { font:inherit; border:0; cursor:pointer; color:#fff; background:linear-gradient(45deg,var(--p),var(--s)); border-radius:12px; padding:12px; font-weight:900; text-transform:uppercase; letter-spacing:1px; }
  form.cf button:disabled { opacity:.6; }
  form.cf .hp { position:absolute; left:-9999px; height:0; overflow:hidden; }
  #cmsg { font-size:.9rem; min-height:1.2em; margin:0; }
  .dl { cursor:pointer; -webkit-user-select:none; user-select:none; -webkit-touch-callout:none; -webkit-user-drag:none; }
  .note { margin-top:26px; font-size:.8rem; color:var(--soft); }
  /* LIQUID GLASS THEME */
:root,:root[data-theme="dark"]{--ink:#ffffff;--soft:rgba(255,255,255,.72);--desc:rgba(255,255,255,.9);--accent:#d8ceff;--qtext:#ffb3f3;--ac:#8b6dff;--g-bg:rgba(255,255,255,.09);--g-bg2:rgba(24,18,52,.92);--g-bd:rgba(255,255,255,.22);--g-sh:0 10px 32px rgba(0,0,0,.35), inset 0 1px 0 rgba(255,255,255,.35);--blur:24px;--g-menu:rgba(7,5,26,.5);--gold:#e9d5a6;--teal:#9ff0ff;--input-bg:rgba(255,255,255,.10);--input-border:rgba(255,255,255,.22);--pic-bg:rgba(255,255,255,.08);
  --wall-base:#07051a;--wall:radial-gradient(520px 440px at 6% 4%,rgba(125,95,255,.7),transparent 70%),radial-gradient(480px 420px at 98% 24%,rgba(255,0,222,.42),transparent 70%),radial-gradient(520px 460px at 14% 74%,rgba(24,194,156,.34),transparent 70%),radial-gradient(520px 440px at 92% 96%,rgba(47,138,232,.5),transparent 70%)}
  :root[data-theme="light"]{--ink:#17123a;--soft:#4d4880;--desc:#2b2552;--accent:#5a3fe0;--qtext:#c200a8;--ac:#6a3df0;--g-bg:rgba(255,255,255,.38);--g-bg2:rgba(255,255,255,.92);--g-bd:rgba(255,255,255,.75);--g-sh:0 8px 28px rgba(80,60,180,.16), inset 0 1px 0 rgba(255,255,255,.9);--blur:22px;--g-menu:rgba(240,236,255,.45);--gold:#8a6d3b;--teal:#1b6b78;--input-bg:rgba(255,255,255,.55);--input-border:rgba(125,95,255,.30);--pic-bg:rgba(255,255,255,.5);
  --wall-base:#e9e4ff;--wall:radial-gradient(520px 460px at 8% 6%,rgba(150,120,255,.75),transparent 70%),radial-gradient(480px 420px at 96% 20%,rgba(255,140,220,.65),transparent 70%),radial-gradient(560px 480px at 12% 78%,rgba(110,225,205,.65),transparent 70%),radial-gradient(520px 460px at 92% 94%,rgba(120,175,255,.7),transparent 70%)}
  :root,:root[data-theme="light"],:root[data-theme="dark"]{ --card-bg:var(--g-bg); --card:var(--g-bg); --card-border:var(--g-bd); --card-shadow:var(--g-sh); --line:var(--g-bd); --header-bg:var(--g-bg); --page:transparent; --menu-bg:var(--g-menu); }
html{min-height:100%}
body{background:var(--wall) fixed; background-color:var(--wall-base); color:var(--ink)}
.site-head{margin:10px 10px 0; border-radius:28px; position:sticky; top:10px; background:var(--g-bg); border:1px solid var(--g-bd); box-shadow:var(--g-sh); -webkit-backdrop-filter:blur(var(--blur)) saturate(190%); backdrop-filter:blur(var(--blur)) saturate(190%)}
.icon-btn.round{background:rgba(255,255,255,.18)}
dl,ul.links a,.cm li,form.cf{ -webkit-backdrop-filter:blur(var(--blur)) saturate(190%); backdrop-filter:blur(var(--blur)) saturate(190%); box-shadow:var(--g-sh); border-radius:22px }
.icon{box-shadow:inset 0 1px 0 rgba(255,255,255,.55), 0 6px 18px rgba(0,0,0,.25); border:1px solid var(--g-bd)}
.btn{border:1px solid rgba(255,255,255,.5); box-shadow:inset 0 1px 0 rgba(255,255,255,.5), 0 8px 22px rgba(0,0,0,.25)}
ul.links .go{border-radius:999px}
.cm .rep{background:rgba(255,255,255,.12)}
.crumbs a{color:var(--accent)} h2{color:var(--accent)}
/* PERFORMANCE: same look, much less work for the phone while scrolling */
:root,:root[data-theme="dark"]{--g-sh-lite:0 4px 14px rgba(0,0,0,.25), inset 0 1px 0 rgba(255,255,255,.3)}
:root[data-theme="light"]{--g-sh-lite:0 4px 14px rgba(80,60,180,.12), inset 0 1px 0 rgba(255,255,255,.9)}
body{background:none; background-color:var(--wall-base)}
body::before{content:""; position:fixed; inset:0; z-index:-1; pointer-events:none; background:var(--wall); transform:translateZ(0)}
dl,ul.links a,.cm li,form.cf{-webkit-backdrop-filter:none; backdrop-filter:none; box-shadow:var(--g-sh-lite)}
.site-head{-webkit-backdrop-filter:blur(14px) saturate(160%); backdrop-filter:blur(14px) saturate(160%)}/* PALETTE C: charcoal + sand, one blue accent (only on things to click) */
:root,:root[data-theme="dark"]{--pc-bg:#1E1E1C;--pc-tile:#2A2926;--pc-tile2:#34322E;--pc-ink:#D8CBB3;--pc-soft:#A39A88;--pc-bd:rgba(216,203,179,.14);--pc-ac:#2F6BFF}
:root[data-theme="light"]{--pc-bg:#D8CBB3;--pc-tile:#E8DFCC;--pc-tile2:#D2C4A9;--pc-ink:#1E1E1C;--pc-soft:#5D5647;--pc-bd:rgba(30,30,28,.12);--pc-ac:#2F6BFF}
:root,:root[data-theme]{--ink:var(--pc-ink);--soft:var(--pc-soft);--desc:var(--pc-ink);--accent:var(--pc-ink);--qtext:var(--pc-ink);--gold:var(--pc-soft);--teal:var(--pc-soft);--ac:var(--pc-ac);--g-bg:var(--pc-tile);--g-bg2:var(--pc-tile);--g-bd:var(--pc-bd);--g-sh:none;--g-sh-lite:none;--g-menu:var(--pc-bg);--wall:none;--wall-base:var(--pc-bg);--input-bg:var(--pc-tile2);--input-border:var(--pc-bd);--p:var(--pc-ac);--s:var(--pc-ac)}
body{background:var(--pc-bg)!important;color:var(--pc-ink)} body::before{display:none!important}
.site-head,dl,ul.links a,.cm li,form.cf{background:var(--pc-tile)!important;border-color:var(--pc-bd)!important;box-shadow:none!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important;color:var(--pc-ink)}
.icon-btn,.icon-btn.round{background:transparent!important;border-color:var(--pc-bd)!important;color:var(--pc-ink)!important} .icon-btn svg{stroke:var(--pc-ink)!important}
.kicker,.brand-tag{color:var(--pc-soft)!important} .brand-name,h1,.cm .who,ul.links .n,dd{color:var(--pc-ink)!important}
h2{color:var(--pc-ink)!important} .crumbs a{color:var(--pc-ac)!important}
.btn,ul.links .go,form.cf button{background:var(--pc-ac)!important;color:#fff!important;box-shadow:none!important}
.tag{background:var(--pc-tile2)!important;color:var(--pc-ink)!important}
.icon{background:var(--pc-tile2)!important;border:1px solid var(--pc-bd)!important;box-shadow:none!important}
.cm .q{background:var(--pc-tile2)!important;color:var(--pc-ink)!important}
.cm .rep{background:var(--pc-tile2)!important;border-left-color:var(--pc-ac)!important} .cm .rep b{color:var(--pc-ink)!important}
form.cf input,form.cf textarea,form.cf select{background:var(--pc-tile2)!important;color:var(--pc-ink)!important;border-color:var(--pc-bd)!important}
.menu{background:var(--pc-bg)!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important} .menu a{color:var(--pc-ink)!important}
.note,dt,.when,ul.links .d{color:var(--pc-soft)!important}
`;

function layout({ title, description, canonical, image, robots, jsonLd, body }) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta name="theme-color" content="#1E1E1C">
<script>(function(){var t='dark';try{t=localStorage.getItem('theme')||t}catch(e){}document.documentElement.setAttribute('data-theme',t==='dark'?'dark':'light')})();</script>
${robots ? `<meta name="robots" content="${esc(robots)}">` : ''}
<link rel="canonical" href="${esc(canonical)}">
<link rel="icon" type="image/png" href="/favicon.png">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<meta property="og:site_name" content="${SITE_NAME}">
<meta property="og:type" content="website">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${esc(canonical)}">
${image ? `<meta property="og:image" content="${esc(image)}">` : ''}
<meta name="twitter:card" content="${image ? 'summary_large_image' : 'summary'}">
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;700;900&display=swap" rel="stylesheet">
<style>${BASE_CSS}</style>
${jsonLd ? `<script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, '\\u003c')}</script>` : ''}
</head>
<body>
<header class="site-head">
        <div class="site-row">
            <a class="logo" href="/" aria-label="çábTech home"><img src="/logo.png" alt="çábTech logo"></a>
            <a class="site-title" href="/">
                <div class="kicker">Digital Hub</div>
                <div class="brand-name">çábTech</div>
                <div class="brand-tag">Let&#39;s Sail into Technology</div>
            </a>
            <div class="acts">
                <button class="icon-btn round" id="theme-btn" type="button" aria-label="Switch between dark and light mode" title="Dark / light mode"><svg class="sun" viewBox="0 0 24 24"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.4M12 19.1v2.4M2.5 12h2.4M19.1 12h2.4M5.3 5.3l1.7 1.7M17 17l1.7 1.7M18.7 5.3L17 7M7 17l-1.7 1.7"/></svg><svg class="moon" viewBox="0 0 24 24"><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"/></svg></button>
                <a class="icon-btn" href="/?search=1" aria-label="Search"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg></a>
                <button class="icon-btn" id="menu-btn" type="button" aria-label="Open menu" aria-expanded="false" aria-controls="menu"><svg viewBox="0 0 24 24"><path d="M3 6h18M3 12h18M3 18h18"/></svg></button>
            </div>
        </div>
    </header>
<nav class="menu" id="menu" aria-label="Menu">
        <button class="close" id="menu-close" type="button" aria-label="Close menu"><svg viewBox="0 0 24 24"><path d="M5 5l14 14M19 5L5 19"/></svg></button>
        <a href="/" data-go="home">Home</a>
        <a href="/games" data-go="games">Games</a>
        <a href="/apps" data-go="apps">Apps</a>
        <a href="/descriptions" data-go="links">Descriptions</a>
        <div class="menu-brand">çábTech</div>
    </nav>
<script>(function(){var m=document.getElementById('menu'),b=document.getElementById('menu-btn');function set(o){m.classList.toggle('open',o);b.setAttribute('aria-expanded',o?'true':'false');document.documentElement.style.overflow=o?'hidden':''}
b.addEventListener('click',function(){set(!m.classList.contains('open'))});document.getElementById('menu-close').addEventListener('click',function(){set(false)});m.addEventListener('click',function(e){if(e.target===m)set(false)});document.addEventListener('keydown',function(e){if(e.key==='Escape')set(false)});
document.getElementById('theme-btn').addEventListener('click',function(){var n=document.documentElement.getAttribute('data-theme')==='dark'?'light':'dark';document.documentElement.setAttribute('data-theme',n);try{localStorage.setItem('theme',n)}catch(e){}});
})();</script>
<main>
${body}
</main>
</body>
</html>`;
}

// Search engines show roughly 25-160 characters. Trim long text at a word boundary.
function metaDescription(text, fallback) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (clean.length < 25) return fallback;
  if (clean.length <= 155) return clean;
  const cut = clean.slice(0, 155);
  const lastSpace = cut.lastIndexOf(' ');
  return (lastSpace > 100 ? cut.slice(0, lastSpace) : cut).replace(/[\s,;:.\-]+$/, '') + '…';
}

function fmtDate(d) {
  const t = String(d || '').slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(t) ? t : '';
}

function renderComments(item, comments) {
  const list = (comments || []).map((c) => `<li><span class="who">${esc(c.name)}</span>${c.kind === 'question' ? '<span class="q">Question</span>' : ''}<span class="when">${esc(fmtDate(c.created_at))}</span><p>${esc(c.body)}</p>${c.reply ? `<div class="rep"><b>${SITE_NAME}:</b> ${esc(c.reply)}</div>` : ''}</li>`).join('');
  return `<h2>Comments &amp; questions</h2>
${list ? `<ul class="cm">${list}</ul>` : '<p class="desc">No comments yet. Be the first to ask or comment.</p>'}
<form class="cf" id="cform" data-slug="${esc(item.slug)}">
  <div class="row">
    <input name="name" placeholder="Your name" maxlength="40" required autocomplete="nickname">
    <select name="kind" aria-label="Type"><option value="comment">Comment</option><option value="question">Question</option></select>
  </div>
  <textarea name="body" placeholder="Write your comment or question (no links)" maxlength="1000" required></textarea>
  <div class="hp" aria-hidden="true"><input name="website" tabindex="-1" autocomplete="off"></div>
  <button type="submit">Post</button>
  <p id="cmsg" role="status"></p>
</form>
<script>
(function(){
  var f=document.getElementById('cform'); if(!f) return;
  var m=document.getElementById('cmsg'), b=f.querySelector('button');
  var T={bad_name:'Please enter your name.',bad_body:'Please write at least 2 characters.',links:'Links are not allowed in comments.',rate:'You are posting too fast. Try again in a few minutes.',busy:'Too many comments waiting right now. Try again later.',bad_item:'This item no longer exists.'};
  f.addEventListener('submit',function(e){
    e.preventDefault(); b.disabled=true; m.textContent='Sending...';
    var d=new FormData(f);
    fetch('/api/comments',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({slug:f.dataset.slug,name:d.get('name'),kind:d.get('kind'),body:d.get('body'),website:d.get('website')})})
    .then(function(r){return r.json();})
    .then(function(j){
      if(j&&j.ok){f.reset();m.textContent='Thank you! Your message is posted. It will show on this page within a couple of minutes.';}
      else{m.textContent=T[j&&j.error]||'Could not send. Please try again.';}
      b.disabled=false;
    }).catch(function(){m.textContent='Could not send. Please try again.';b.disabled=false;});
  });
})();
</script>`;
}

// Download links are not written as normal links. The address is scrambled in the page and opened by a click,
// so "copy link address", long-press and right-click have nothing to copy.
function enc(u) {
  return btoa(String(u)).split('').reverse().join('');
}
const DL_SCRIPT = `<script>(function(){function go(t){try{var u=atob(t.getAttribute('data-u').split('').reverse().join(''));if(/^https?:\\/\\//i.test(u))window.open(u,'_blank','noopener')}catch(e){}}
document.addEventListener('click',function(e){var t=e.target.closest&&e.target.closest('[data-u]');if(t){e.preventDefault();go(t)}});
document.addEventListener('keydown',function(e){if(e.key==='Enter'){var t=e.target.closest&&e.target.closest('[data-u]');if(t){e.preventDefault();go(t)}}});
['contextmenu','dragstart','selectstart'].forEach(function(n){document.addEventListener(n,function(e){if(e.target.closest&&e.target.closest('[data-u]'))e.preventDefault()})});
})();</script>`;

// Visit counter for item pages: adds 1 to a daily page-view count. Nothing personal is stored.
const VISIT_SCRIPT = `<script>(function(){try{if(localStorage.getItem('notrack')||navigator.webdriver)return;var k='v:'+location.pathname;if(sessionStorage.getItem(k))return;sessionStorage.setItem(k,'1')}catch(e){}
fetch('${SUPABASE_URL}/rest/v1/rpc/track_visit',{method:'POST',headers:{apikey:'${SUPABASE_KEY}','Content-Type':'application/json'},body:JSON.stringify({p_path:location.pathname.replace(/\\/+$/,'')})}).catch(function(){})})();</script>`;

function renderAppPage(item, origin, comments) {
  const canonical = `${origin}/app/${item.slug}`;
  const label = CATEGORY_LABELS[item.category] || 'Item';
  const image = safeHttp(item.image_url);
  const download = safeHttp(item.url);
  // Up to 3 extra links, each with a short description (used for games)
  const links = (Array.isArray(item.links) ? item.links : [])
    .map((l) => ({ label: String((l && l.label) || '').slice(0, 40), url: safeHttp(l && l.url), description: String((l && l.description) || '').slice(0, 140) }))
    .filter((l) => l.url)
    .slice(0, 4);

  const description = metaDescription(
    item.description,
    `${item.title}: details and official download link on ${SITE_NAME}.`
  );

  const title = `${item.title} Download & Details | ${SITE_NAME}`;

  // Only include structured-data fields we actually have. Nothing is invented.
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': item.category === 'GAMES' ? 'VideoGame' : 'SoftwareApplication',
    name: item.title,
    url: canonical,
  };
  if (item.description) jsonLd.description = item.description.trim().slice(0, 500);
  if (image) jsonLd.image = image;
  if (item.version) jsonLd.softwareVersion = item.version;
  if (item.developer) jsonLd.author = { '@type': 'Organization', name: item.developer };
  if (item.license) jsonLd.license = item.license;
  if (item.created_at) jsonLd.datePublished = item.created_at;

  const rows = [
    ['Type', label],
    ['Version', item.version],
    ['Developer', item.developer],
    ['License', item.license],
    ['Size', item.size],
  ].filter(([, v]) => v);

  const body = `
<p class="crumbs"><a href="/">Home</a> / ${esc(label)}s / ${esc(item.title)}</p>
<div class="hero">
  ${image ? `<img class="icon" src="${esc(image)}" alt="${esc(item.title)} icon" width="140" height="140">` : ''}
  <div>
    <span class="tag">${esc(label)}</span>
    <h1>${esc(item.title)}</h1>
    ${download && !links.length ? `<a class="btn dl" role="link" tabindex="0" data-u="${enc(download)}">Get ${esc(item.title)}</a>` : ''}
  </div>
</div>
${item.description ? `<h2>About</h2><p class="desc">${esc(item.description)}</p>` : ''}
${links.length ? `<h2>Links</h2><ul class="links">${links.map((l) => `<li><a class="dl" role="link" tabindex="0" data-u="${enc(l.url)}"><span class="t"><span class="n">${esc(l.label || 'Link')}</span>${l.description ? `<span class="d">${esc(l.description)}</span>` : ''}</span><span class="go">Get</span></a></li>`).join('')}</ul>` : ''}
${rows.length ? `<h2>Details</h2><dl>${rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>` : ''}
<p class="note">${SITE_NAME} links to the official source where possible. Check the permissions, license and terms of any app before you install it.</p>
${renderComments(item, comments)}
${DL_SCRIPT}
${VISIT_SCRIPT}`;

  // A front-page tile that just points to another page of the site has no content of its own
  const robots = String(item.url || '').startsWith('/') ? 'noindex' : undefined;
  return layout({ title, description, canonical, image, robots, jsonLd, body });
}

function renderNotFound() {
  return layout({
    title: `Not found | ${SITE_NAME}`,
    description: 'This page does not exist.',
    canonical: 'https://x.cabtech.workers.dev/',
    robots: 'noindex',
    body: `<h1>Page not found</h1><p>That item does not exist or was removed.</p><a class="btn" href="/">Back to ${SITE_NAME}</a>`,
  });
}

function renderUnavailable() {
  return layout({
    title: `Temporarily unavailable | ${SITE_NAME}`,
    description: 'Please try again shortly.',
    canonical: 'https://x.cabtech.workers.dev/',
    robots: 'noindex',
    body: `<h1>Please try again</h1><p>The page could not load right now. Try again in a minute.</p>`,
  });
}

async function handleApp(slug, origin) {
  let rows;
  try {
    rows = await supabase(`files?slug=eq.${encodeURIComponent(slug)}&select=*&limit=1`);
  } catch (e) {
    return htmlResponse(renderUnavailable(), 503, { 'Retry-After': '60' });
  }
  if (!rows.length) return htmlResponse(renderNotFound(), 404);
  // Comments are optional: if they fail to load, the page still works.
  let comments = [];
  try {
    comments = await supabase(`comments?item_slug=eq.${encodeURIComponent(slug)}&status=eq.approved&select=name,body,kind,reply,created_at&order=created_at.asc&limit=100`);
  } catch (e) { /* show the page without comments */ }
  return htmlResponse(renderAppPage(rows[0], origin, comments));
}

async function handleSitemap(origin) {
  let rows;
  try {
    rows = await supabase('files?select=slug,url,created_at&slug=not.is.null&order=created_at.desc&limit=1000');
  } catch (e) {
    return new Response('Sitemap temporarily unavailable', { status: 503, headers: { 'Retry-After': '60' } });
  }
  const urls = [`<url><loc>${esc(origin)}/</loc></url>`, `<url><loc>${esc(origin)}/games</loc></url>`, `<url><loc>${esc(origin)}/apps</loc></url>`, `<url><loc>${esc(origin)}/descriptions</loc></url>`, `<url><loc>${esc(origin)}/contact</loc></url>`, `<url><loc>${esc(origin)}/ask</loc></url>`, `<url><loc>${esc(origin)}/socials</loc></url>`].concat(
    rows
      .filter((r) => /^[a-z0-9-]+$/.test(r.slug || '') && !String(r.url || '').startsWith('/'))
      .map((r) => {
        const lastmod = r.created_at ? `<lastmod>${esc(String(r.created_at).slice(0, 10))}</lastmod>` : '';
        return `<url><loc>${esc(origin)}/app/${esc(r.slug)}</loc>${lastmod}</url>`;
      })
  );
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`;
  return new Response(xml, {
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': `public, max-age=${CACHE_SECONDS}`,
    },
  });
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

// Confirms the caller is logged in to Supabase as the admin account.
async function isAdmin(request) {
  const auth = request.headers.get('Authorization') || '';
  if (!/^Bearer [\w-]+\.[\w-]+\.[\w-]+$/.test(auth)) return false;
  try {
    const res = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
      headers: { apikey: SUPABASE_KEY, Authorization: auth },
    });
    if (!res.ok) return false;
    const user = await res.json();
    return String(user.email || '').toLowerCase() === ADMIN_EMAIL;
  } catch (e) {
    return false;
  }
}

// POST /api/indexnow  body: { "slugs": ["moviebox"], "all": false }
// The Worker builds the URL list itself, so a caller can never submit other sites.
async function handleIndexNow(request, url) {
  if (!(await isAdmin(request))) return json({ ok: false, error: 'Not allowed' }, 401);

  let body = {};
  try { body = await request.json(); } catch (e) { /* empty body is fine */ }

  const origin = url.origin;
  const urls = new Set([`${origin}/`]);

  if (body && body.all === true) {
    try {
      const rows = await supabase('files?select=slug&slug=not.is.null&limit=1000', true);
      rows.forEach((r) => { if (/^[a-z0-9-]{1,100}$/.test(r.slug || '')) urls.add(`${origin}/app/${r.slug}`); });
    } catch (e) {
      return json({ ok: false, error: 'Could not read the list of pages' }, 502);
    }
  }
  const slugs = Array.isArray(body && body.slugs) ? body.slugs.slice(0, 50) : [];
  slugs.forEach((s) => { if (/^[a-z0-9-]{1,100}$/.test(String(s))) urls.add(`${origin}/app/${s}`); });

  const urlList = [...urls];
  const payload = JSON.stringify({
    host: url.hostname,
    key: INDEXNOW_KEY,
    keyLocation: `${origin}/${INDEXNOW_KEY}.txt`,
    urlList,
  });

  // IndexNow answers 200 or 202 when the submission is accepted.
  const tried = [];
  for (const endpoint of INDEXNOW_ENDPOINTS) {
    const name = new URL(endpoint).hostname;
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
        body: payload,
      });
      tried.push({ endpoint: name, status: res.status });
      if (res.status === 200 || res.status === 202) {
        return json({ ok: true, status: res.status, via: name, submitted: urlList.length, tried });
      }
    } catch (e) {
      tried.push({ endpoint: name, status: 0 });
    }
  }
  // Report the last real status so the admin page can show a useful code.
  const last = [...tried].reverse().find((t) => t.status) || { status: 0 };
  return json({ ok: false, status: last.status || undefined, error: last.status ? undefined : 'Could not reach IndexNow', tried }, last.status ? 200 : 502);
}

async function sha256Hex(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// POST /api/comments  body: { slug, name, kind, body, website }
async function handleComment(request, url) {
  const origin = request.headers.get('Origin');
  if (origin && origin !== url.origin) return json({ ok: false, error: 'forbidden' }, 403);
  const raw = await request.text();
  if (raw.length > 6000) return json({ ok: false, error: 'too_big' }, 413);
  let b;
  try { b = JSON.parse(raw); } catch (e) { return json({ ok: false, error: 'bad_request' }, 400); }
  if (!b || typeof b !== 'object') return json({ ok: false, error: 'bad_request' }, 400);
  // Hidden field only bots fill in: pretend it worked.
  if (b.website) return json({ ok: true });

  const slug = String(b.slug || '');
  if (!/^[a-z0-9-]{1,100}$/.test(slug)) return json({ ok: false, error: 'bad_item' }, 400);
  const ip = request.headers.get('CF-Connecting-IP') || '';
  const ipHash = ip ? (await sha256Hex(`aydan:${ip}`)).slice(0, 32) : null;

  let res;
  try {
    res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/submit_comment`, {
      method: 'POST',
      headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        p_slug: slug,
        p_name: String(b.name || '').slice(0, 100),
        p_body: String(b.body || '').slice(0, 2000),
        p_kind: String(b.kind || 'comment'),
        p_ip: ipHash,
      }),
    });
  } catch (e) {
    return json({ ok: false, error: 'unavailable' }, 502);
  }
  if (!res.ok) return json({ ok: false, error: 'unavailable' }, 502);
  const code = await res.json();
  if (code === 'ok') return json({ ok: true });
  return json({ ok: false, error: String(code) }, code === 'rate' ? 429 : 400);
}

function handleRobots(origin) {
  return new Response(`User-agent: *\nAllow: /\n\nSitemap: ${origin}/sitemap.xml\n`, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;
    const isRead = request.method === 'GET' || request.method === 'HEAD';

    if (path === '/api/indexnow') {
      if (request.method !== 'POST') return new Response('Method not allowed', { status: 405, headers: { Allow: 'POST' } });
      return handleIndexNow(request, url);
    }

    if (path === '/api/comments') {
      if (request.method !== 'POST') return new Response('Method not allowed', { status: 405, headers: { Allow: 'POST' } });
      return handleComment(request, url);
    }

    if (path === `/${INDEXNOW_KEY}.txt`) {
      if (!isRead) return new Response('Method not allowed', { status: 405, headers: { Allow: 'GET, HEAD' } });
      return new Response(INDEXNOW_KEY, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
    }

    if (path === '/robots.txt' || path === '/sitemap.xml' || path.startsWith('/app/')) {
      if (!isRead) return new Response('Method not allowed', { status: 405, headers: { Allow: 'GET, HEAD' } });

      if (path === '/robots.txt') return handleRobots(url.origin);
      if (path === '/sitemap.xml') return handleSitemap(url.origin);

      const match = path.match(/^\/app\/([a-z0-9-]{1,100})\/?$/);
      if (!match) return htmlResponse(renderNotFound(), 404);
      return handleApp(match[1], url.origin);
    }

    return env.ASSETS.fetch(request);
  },
};
