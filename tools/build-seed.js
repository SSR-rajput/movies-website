// Builds seed.json from Wikipedia (poster + story from REST summary,
// director/cast/runtime from the infobox). Run: node tools/build-seed.js
const fs = require('fs');
const path = require('path');

// [wikipedia title, category, genre]
const LIST = [
  // Indian Cinema
  ['Stree 2','indian','Comedy Horror'],['Animal (2023 Indian film)','indian','Action Drama'],
  ['Pushpa 2: The Rule','indian','Action'],['Jawan (film)','indian','Action Thriller'],
  ['Pathaan (film)','indian','Action'],['Dangal (film)','indian','Sports Drama'],
  ['3 Idiots','indian','Comedy Drama'],['Kantara (film)','indian','Action Thriller'],
  ['KGF: Chapter 2','indian','Action'],['RRR','indian','Action Drama'],
  ['Baahubali 2: The Conclusion','indian','Epic Action'],['Uri: The Surgical Strike','indian','War Action'],
  ['Andhadhun','indian','Thriller'],['Munjya','indian','Comedy Horror'],
  ['Bhool Bhulaiyaa 2','indian','Comedy Horror'],['Chhichhore','indian','Comedy Drama'],
  ['Zindagi Na Milegi Dobara','indian','Drama'],['Gully Boy','indian','Musical Drama'],
  ['Bajrangi Bhaijaan','indian','Drama'],['War (2019 film)','indian','Action'],
  ['Kalki 2898 AD','indian','Sci-Fi Action'],['Maharaja (2024 film)','indian','Action Thriller'],
  ['Manjummel Boys','indian','Survival Thriller'],['Amaran (2024 film)','indian','War Drama'],
  ['Devara: Part 1','indian','Action'],['Lagaan','indian','Sports Drama'],
  // Hollywood / International
  ['Dune: Part Two','hollywood','Sci-Fi'],['Oppenheimer (film)','hollywood','Biographical Drama'],
  ['Interstellar','hollywood','Sci-Fi'],['Inception','hollywood','Sci-Fi Thriller'],
  ['The Dark Knight','hollywood','Action'],['Avengers: Endgame','hollywood','Superhero'],
  ['Avatar: The Way of Water','hollywood','Sci-Fi'],['Top Gun: Maverick','hollywood','Action'],
  ['John Wick: Chapter 4','hollywood','Action'],['Spider-Man: No Way Home','hollywood','Superhero'],
  ['Joker (2019 film)','hollywood','Drama'],['Titanic (1997 film)','hollywood','Romance Drama'],
  ['The Shawshank Redemption','hollywood','Drama'],['Forrest Gump','hollywood','Drama'],
  ['Gladiator (2000 film)','hollywood','Epic Action'],['Mad Max: Fury Road','hollywood','Action'],
  ['Parasite (2019 film)','hollywood','Thriller Drama'],
  // Horror
  ['Tumbbad','horror','Horror'],['Stree (2018 film)','horror','Comedy Horror'],
  ['Pari (2018 film)','horror','Horror'],['Bulbbul','horror','Horror'],
  ['The Conjuring','horror','Horror'],['It (2017 film)','horror','Horror'],
  ['A Quiet Place','horror','Horror'],['Get Out','horror','Horror Thriller'],
  ['Hereditary (film)','horror','Horror'],['The Nun (2018 film)','horror','Horror'],
  ['Insidious (film)','horror','Horror'],['Evil Dead Rise','horror','Horror'],
  ['Talk to Me (2022 film)','horror','Horror'],['Smile (2022 film)','horror','Horror'],
  // Classics
  ['Sholay','classics','Action Drama'],['Mughal-e-Azam','classics','Epic Romance'],
  ['Mother India','classics','Drama'],['Pyaasa','classics','Drama'],
  ['Dilwale Dulhania Le Jayenge','classics','Romance'],
  ['The Godfather','classics','Crime Drama'],['Casablanca (film)','classics','Romance Drama'],
  ['Psycho (1960 film)','classics','Horror Thriller'],['12 Angry Men (1957 film)','classics','Drama'],
  ['Seven Samurai','classics','Action Drama'],['Lawrence of Arabia (film)','classics','Epic Adventure'],
];

const UA = { 'User-Agent': 'FilmAddaMoviesWebsite/1.0 (personal project)' };
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function getJson(url) {
  for (let i = 0; i < 6; i++) {
    const r = await fetch(url, { headers: UA });
    if (r.ok) return r.json();
    if (r.status !== 429 && r.status < 500) throw new Error(url + ' -> ' + r.status);
    await sleep(4000 * (i + 1));
  }
  throw new Error(url + ' -> rate limited');
}
function cleanWiki(s) {
  if (!s) return '';
  return s
    .replace(/<ref[^>]*>.*?<\/ref>/gs, '').replace(/<ref[^>]*\/>/g, '')
    .replace(/\{\{plainlist\|/gi, '').replace(/\{\{ubl\|/gi, '')
    .replace(/\{\{[^{}]*\}\}/g, '')
    .replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, '$2')
    .replace(/\[\[([^\]]+)\]\]/g, '$1')
    .replace(/'''?/g, '').replace(/<br\s*\/?>/gi, ', ')
    .replace(/^\s*\*\s*/gm, '').replace(/\s*\n\s*/g, ', ')
    .replace(/,(\s*,)+/g, ',').replace(/^[\s,|}]+|[\s,|}]+$/g, '')
    .replace(/\s{2,}/g, ' ').trim();
}
function infoboxField(wikitext, field) {
  // field value may span lines until next "| field =" at line start
  const re = new RegExp('\\n\\|\\s*' + field + '\\s*=([\\s\\S]*?)(?=\\n\\|\\s*[a-z_]+\\s*=|\\n\\}\\})', 'i');
  const m = wikitext.match(re);
  return m ? cleanWiki(m[1]) : '';
}
async function fetchMovie(wikiTitle, category, genre) {
  const slug = encodeURIComponent(wikiTitle.replace(/ /g, '_'));
  const sum = await getJson('https://en.wikipedia.org/api/rest_v1/page/summary/' + slug);
  const api = 'https://en.wikipedia.org/w/api.php?action=query&format=json&prop=revisions&rvprop=content&rvslots=main&rvsection=0&titles=' + slug;
  const rev = await getJson(api);
  const page = Object.values(rev.query.pages)[0];
  const wikitext = page.revisions ? page.revisions[0].slots.main['*'] : '';
  const released = wikitext.match(/\|\s*released\s*=[^\n]*?(\d{4})/i);
  const descYear = (sum.description || '').match(/(\d{4})/);
  const extractYear = (sum.extract || '').match(/\b(19|20)\d{2}\b/);
  const poster = sum.originalimage ? sum.originalimage.source.split('?')[0]
    : (sum.thumbnail ? sum.thumbnail.source.split('?')[0] : '');
  const runtimeRaw = infoboxField(wikitext, 'runtime');
  const runtimeMin = runtimeRaw.match(/(\d+)\s*minutes/);
  return {
    id: wikiTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''),
    wikiTitle,
    title: sum.title.replace(/\s*\((?:\d{4} )?(?:Indian |American )?(?:film|Hindi film)\)$/i, ''),
    year: released ? +released[1] : (descYear ? +descYear[1] : (extractYear ? +extractYear[0] : null)),
    category, genre,
    poster,
    story: (sum.extract || '').split('\n')[0].slice(0, 900),
    director: infoboxField(wikitext, 'director'),
    cast: infoboxField(wikitext, 'starring').split(',').slice(0, 6).join(', '),
    runtime: runtimeMin ? runtimeMin[1] + ' min' : runtimeRaw,
    language: infoboxField(wikitext, 'language'),
    isNew: false,
  };
}
(async () => {
  let out = [];
  try { out = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'seed.json'), 'utf8')); } catch (e) {}
  const done = new Set(out.map(m => m.wikiTitle));
  for (const [t, c, g] of LIST) {
    if (done.has(t)) continue;
    await sleep(900);
    try {
      const m = await fetchMovie(t, c, g);
      if (!m.poster) { console.log('NO POSTER, skipped:', t); continue; }
      out.push(m);
      console.log('OK', m.title, m.year, '|', m.director, '|', m.runtime);
    } catch (e) { console.log('FAIL', t, e.message); }
  }
  fs.writeFileSync(path.join(__dirname, '..', 'seed.json'), JSON.stringify(out, null, 1));
  console.log('TOTAL', out.length);
})();
