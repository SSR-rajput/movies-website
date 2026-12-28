// Film Adda - Movies Website (standalone for Render free hosting)
// Single Node.js server, ZERO npm dependencies. Node >= 18 (global fetch).
// Catalog: seed.json (64 movies from Wikipedia). Auto-update: periodically
// pulls newest films from Wikipedia categories and adds them (isNew=true),
// persisted to cache.json. NOTE: Render free filesystem is ephemeral, so
// cache.json resets on redeploy/restart - auto-update simply runs again.
const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 3000;
const UA = { 'User-Agent': 'FilmAddaMoviesWebsite/1.0 (personal project)' };
const SEED = JSON.parse(fs.readFileSync(path.join(__dirname, 'seed.json'), 'utf8'));
const CACHE_FILE = path.join(__dirname, 'cache.json');

let cache = { added: [], lastUpdate: null, trailers: {} };
try { cache = Object.assign(cache, JSON.parse(fs.readFileSync(CACHE_FILE, 'utf8'))); } catch (e) {}
function saveCache() { try { fs.writeFileSync(CACHE_FILE, JSON.stringify(cache)); } catch (e) {} }
function catalog() {
  const seen = new Set(SEED.map(m => m.id));
  return SEED.concat(cache.added.filter(m => !seen.has(m.id)));
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function getJson(url, headers) {
  for (let i = 0; i < 4; i++) {
    const r = await fetch(url, { headers: Object.assign({}, UA, headers || {}) });
    if (r.ok) return r.json();
    if (r.status !== 429 && r.status < 500) throw new Error(url + ' -> ' + r.status);
    await sleep(3000 * (i + 1)); // Wikipedia rate limit: wait and retry
  }
  throw new Error(url + ' -> rate limited');
}
function sendJson(res, code, obj) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(obj));
}

// ---------- Wikipedia helpers (same parsing as tools/build-seed.js) ----------
function cleanWiki(s) {
  if (!s) return '';
  return s.replace(/<ref[^>]*>.*?<\/ref>/gs, '').replace(/<ref[^>]*\/>/g, '')
    .replace(/\{\{plainlist\|/gi, '').replace(/\{\{ubl\|/gi, '')
    .replace(/\{\{[^{}]*\}\}/g, '')
    .replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, '$2').replace(/\[\[([^\]]+)\]\]/g, '$1')
    .replace(/'''?/g, '').replace(/<br\s*\/?>/gi, ', ')
    .replace(/^\s*\*\s*/gm, '').replace(/\s*\n\s*/g, ', ')
    .replace(/,(\s*,)+/g, ',').replace(/^[\s,|}]+|[\s,|}]+$/g, '')
    .replace(/\s{2,}/g, ' ').trim();
}
function infoboxField(wikitext, field) {
  const re = new RegExp('\\n\\|\\s*' + field + '\\s*=([\\s\\S]*?)(?=\\n\\|\\s*[a-z_]+\\s*=|\\n\\}\\})', 'i');
  const m = wikitext.match(re);
  return m ? cleanWiki(m[1]) : '';
}
async function fetchMovie(wikiTitle, category, genre) {
  const slug = encodeURIComponent(wikiTitle.replace(/ /g, '_'));
  const sum = await getJson('https://en.wikipedia.org/api/rest_v1/page/summary/' + slug);
  if (sum.type === 'disambiguation') return null;
  let wikitext = '';
  try {
    const rev = await getJson('https://en.wikipedia.org/w/api.php?action=query&format=json&prop=revisions&rvprop=content&rvslots=main&rvsection=0&titles=' + slug);
    const page = Object.values(rev.query.pages)[0];
    wikitext = page.revisions ? page.revisions[0].slots.main['*'] : '';
  } catch (e) {}
  const released = wikitext.match(/\|\s*released\s*=[^\n]*?(\d{4})/i);
  const descYear = (sum.description || '').match(/(\d{4})/);
  const poster = sum.originalimage ? sum.originalimage.source.split('?')[0]
    : (sum.thumbnail ? sum.thumbnail.source.split('?')[0] : '');
  if (!poster) return null;
  const runtimeRaw = infoboxField(wikitext, 'runtime');
  const runtimeMin = runtimeRaw.match(/(\d+)\s*minutes/);
  return {
    id: wikiTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''),
    wikiTitle,
    title: sum.title.replace(/\s*\((?:\d{4} )?(?:Indian |American )?(?:film|Hindi film)\)$/i, ''),
    year: released ? +released[1] : (descYear ? +descYear[1] : null),
    category, genre, poster,
    story: (sum.extract || '').split('\n')[0].slice(0, 900),
    director: infoboxField(wikitext, 'director'),
    cast: infoboxField(wikitext, 'starring').split(',').slice(0, 6).join(', '),
    runtime: runtimeMin ? runtimeMin[1] + ' min' : runtimeRaw,
    language: infoboxField(wikitext, 'language'),
    isNew: true, addedAt: new Date().toISOString(),
  };
}

// ---------- Auto-update: newest films from Wikipedia categories ----------
let updating = false;
async function autoUpdate() {
  if (updating) return { added: 0, busy: true };
  updating = true;
  let addedCount = 0;
  try {
    const year = new Date().getFullYear();
    const sources = [
      ['Category:' + year + '_Hindi-language_films', 'indian', 'Hindi Film'],
      ['Category:' + year + '_American_films', 'hollywood', 'Hollywood Film'],
      ['Category:' + year + '_horror_films', 'horror', 'Horror'],
      ['Category:' + (year - 1) + '_Hindi-language_films', 'indian', 'Hindi Film'],
    ];
    const known = new Set(catalog().map(m => m.wikiTitle.toLowerCase()));
    for (const [cat, category, genre] of sources) {
      if (addedCount >= 12) break;
      let members = [];
      try {
        const d = await getJson('https://en.wikipedia.org/w/api.php?action=query&format=json&list=categorymembers&cmtype=page&cmlimit=30&cmsort=timestamp&cmdir=desc&cmtitle=' + encodeURIComponent(cat));
        members = d.query.categorymembers;
      } catch (e) { continue; }
      for (const mem of members) {
        if (addedCount >= 12) break;
        if (known.has(mem.title.toLowerCase())) continue;
        if (/^(List of|Category:)/.test(mem.title)) continue;
        await sleep(700); // be polite to Wikipedia
        try {
          const m = await fetchMovie(mem.title, category, genre);
          if (m && m.story && m.year >= year - 1) {
            cache.added.unshift(m);
            known.add(mem.title.toLowerCase());
            addedCount++;
          }
        } catch (e) { /* skip, keep existing catalog */ }
      }
    }
    cache.added = cache.added.slice(0, 60);
    cache.lastUpdate = new Date().toISOString();
    saveCache();
  } catch (e) { /* fetch failed: serve existing catalog */ }
  updating = false;
  return { added: addedCount };
}

// ---------- Trailers: in-page only, never redirect ----------
// 1) Internet Archive movie_trailers direct h.264 mp4 (strict title match)
// 2) YouTube embed iframe in-page (oEmbed-verified title, embeddable)
// 3) null -> page shows retry message, no external link button.
function norm(s) { return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); }
async function iaTrailer(title, year) {
  const q = 'collection:movie_trailers AND title:(' + title.replace(/[()"]/g, ' ') + ')';
  const url = 'https://archive.org/advancedsearch.php?output=json&rows=15&fl[]=identifier&fl[]=title&fl[]=year&q=' + encodeURIComponent(q);
  const d = await getJson(url);
  const docs = (d.response && d.response.docs) || [];
  const nt = norm(title);
  const candidates = docs.filter(doc => {
    const dt = norm(doc.title);
    if (!dt.includes(nt)) return false;
    if (!/trailer|teaser/.test(dt)) return false;
    if (year && doc.year && Math.abs(doc.year - year) > 1) return false;
    return true;
  });
  for (const doc of candidates.slice(0, 4)) {
    try {
      const meta = await getJson('https://archive.org/metadata/' + doc.identifier);
      const files = (meta.files || []).filter(f =>
        /\.mp4$/i.test(f.name) && /h\.264|mpeg4/i.test(f.format || '') &&
        !/hevc|x265|10bit/i.test(f.name) && // HEVC won't play in most browsers
        (!f.size || +f.size < 80 * 1024 * 1024));
      if (files.length) {
        files.sort((a, b) => (+a.size || 0) - (+b.size || 0));
        return 'https://archive.org/download/' + doc.identifier + '/' + encodeURIComponent(files[0].name);
      }
    } catch (e) {}
  }
  return null;
}
async function youtubeEmbed(title, year) {
  const query = title + ' ' + (year || '') + ' official trailer';
  const r = await fetch('https://www.youtube.com/results?search_query=' + encodeURIComponent(query),
    { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' } });
  if (!r.ok) return null;
  const html = await r.text();
  const ids = [...new Set([...html.matchAll(/"videoId":"([\w-]{11})"/g)].map(m => m[1]))].slice(0, 6);
  const nt = norm(title);
  for (const id of ids) {
    try {
      const oe = await getJson('https://www.youtube.com/oembed?format=json&url=' +
        encodeURIComponent('https://www.youtube.com/watch?v=' + id));
      const t = norm(oe.title);
      // oEmbed success also means embedding is allowed for this video.
      if (t.includes(nt) && /trailer|teaser/.test(t)) return id;
    } catch (e) { /* 401 = embedding disabled, try next */ }
  }
  return null;
}
async function resolveTrailer(title, year) {
  const key = norm(title) + '|' + (year || '');
  if (cache.trailers[key]) return cache.trailers[key];
  let result = { type: null };
  try {
    const direct = await iaTrailer(title, year);
    if (direct) result = { type: 'direct', url: direct };
  } catch (e) {}
  if (!result.type) {
    try {
      const id = await youtubeEmbed(title, year);
      if (id) result = { type: 'embed', videoId: id };
    } catch (e) {}
  }
  if (result.type) { cache.trailers[key] = result; saveCache(); }
  return result;
}

// ---------- HTTP server ----------
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const p = url.pathname;
  try {
    if (p === '/' || p === '/index.html') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end(fs.readFileSync(path.join(__dirname, 'public', 'index.html')));
    }
    if (p === '/api/movies') {
      return sendJson(res, 200, {
        movies: catalog(),
        total: catalog().length,
        lastUpdate: cache.lastUpdate,
        autoUpdate: true,
      });
    }
    if (p === '/api/refresh' && req.method === 'POST') {
      const r = await autoUpdate();
      return sendJson(res, 200, { ok: true, added: r.added, total: catalog().length, lastUpdate: cache.lastUpdate });
    }
    if (p === '/api/trailer') {
      const title = url.searchParams.get('title') || '';
      const year = parseInt(url.searchParams.get('year') || '', 10) || null;
      if (!title) return sendJson(res, 400, { error: 'title required' });
      return sendJson(res, 200, await resolveTrailer(title, year));
    }
    if (p === '/api/search') {
      // Live lookup for movies outside the catalog, via Wikipedia search.
      const q = url.searchParams.get('q') || '';
      if (!q) return sendJson(res, 200, { results: [] });
      const d = await getJson('https://en.wikipedia.org/w/api.php?action=query&format=json&list=search&srlimit=8&srsearch=' +
        encodeURIComponent(q + ' film'));
      const results = [];
      for (const hit of d.query.search) {
        if (/^(List of|Category:)/.test(hit.title)) continue;
        try {
          const m = await fetchMovie(hit.title, 'search', 'Film');
          if (m && /film/i.test(m.story || '') && (m.director || m.runtime)) { m.isNew = false; results.push(m); }
        } catch (e) {}
        if (results.length >= 5) break;
        await sleep(300);
      }
      return sendJson(res, 200, { results });
    }
    if (p === '/health') return sendJson(res, 200, { ok: true, movies: catalog().length });
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('Not found');
  } catch (e) {
    sendJson(res, 500, { error: String(e.message || e) });
  }
});

server.listen(PORT, () => {
  console.log('Film Adda Movies Website running on port ' + PORT + ' | catalog: ' + catalog().length + ' movies');
  // Auto-update on startup if stale (>12h), then every 12 hours.
  const stale = !cache.lastUpdate || (Date.now() - Date.parse(cache.lastUpdate) > 12 * 3600 * 1000);
  if (stale) setTimeout(() => autoUpdate().then(r => console.log('Auto-update: +' + r.added + ' new movies')), 3000);
  setInterval(() => autoUpdate(), 12 * 3600 * 1000);
});
