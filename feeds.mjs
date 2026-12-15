// Shmoozly feed reader: fetches every news site, podcast and DansDeals, returns one JSON bundle.
// Netlify's CDN caches the result for 15 minutes, so the sites are read at most 4 times an hour.

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36 Shmoozly/1.0';
const FIFTEEN_MIN = 15 * 60 * 1000;

export const NEWS = [
  { id: 'ywn', name: 'Yeshiva World News', urls: ['https://www.theyeshivaworld.com/feed', 'https://www.theyeshivaworld.com/news/feed'] },
  { id: 'vin', name: 'VIN News', urls: ['https://vinnews.com/feed/', 'https://www.vosizneias.com/feed/'] },
  { id: 'matzav', name: 'Matzav', urls: ['https://matzav.com/feed/'] },
  { id: 'tls', name: 'The Lakewood Scoop', area: 'community', urls: ['https://thelakewoodscoop.com/feed/', 'https://thelakewoodscoop.com/news/feed/'] },
  { id: 'monsey', name: 'Monsey Scoop', area: 'community', urls: ['https://monseyscoop.com/feed/'] },
  { id: 'florida', name: 'Florida Scoop', area: 'community', urls: ['https://floridascoop.com/feed/', 'https://www.floridascoop.com/feed/'] },
  { id: 'cbnu', name: 'CBN Unfiltered', urls: ['https://cbnunfiltered.com/feed/'],
    scrape: { url: 'https://cbnunfiltered.com/latest-news/', re: /href="(https:\/\/cbnunfiltered\.com\/(?!classified-|category\/|tag\/|author\/|page\/)[a-z0-9-]{16,}\/)"[^>]*>([\s\S]{8,400}?)<\/a>/g, base: '' },
    skip: /^\s*(classified|sponsored|advertisement)\b/i, skipLink: /\/classified-/ },
  { id: 'bhol', name: 'בחדרי חרדים', area: 'israel', lang: 'he',
    urls: ['https://www.bhol.co.il/rss', 'https://www.bhol.co.il/rss.xml'],
    scrape: { url: 'https://www.bhol.co.il/', re: /href="((?:https:\/\/www\.bhol\.co\.il)?\/news\/\d+)"[^>]*>([\s\S]{8,400}?)<\/a>/g, base: 'https://www.bhol.co.il' } },
];

export const PODS = [
  { id: 'lchaim', name: 'Living Lchaim', yt: { channel: 'UCJHk7NZyFnyphA_jfdK5rvA' } },
  { id: 'km', name: 'Kosher Money', yt: { playlist: 'PLI8a9R9xblEbj3S5R7i35kBL9n8sF6rCl' } },
  { id: 'mp', name: 'Meaningful People', yt: { playlist: 'PLMRtGZlhEhVtRvgaOBuS6LR5hSHbD1oqP', channel: 'UCwHYp-o1OlEVnMRoXLoaaOA' } },
  { id: 'btb', name: 'Behind the Bima', yt: { playlist: 'PLDgOc89QgYN2FIgfdTCzMnhVgRKM2pvAx' } },
  { id: 'breitowitz', name: 'The Q&A with Rabbi Breitowitz', yt: { playlist: 'PLcmpd_l0Ylu5nYc-Q01HKB-UzHJhy6oJG' }, apple: 1479338239 },
  { id: 'emunah', name: 'Daily Emunah with Rabbi David Ashear', apple: 1403815619 },
  { id: 'jhs', name: 'Jewish History Soundbites', yt: { channel: 'UCHDwF_skC5EqALTM5Uba4eA' }, rss: 'https://feed.podbean.com/jsoundbites/feed.xml' },
  { id: 'ribner', name: 'Rav Gershon Ribner', apple: 1565409987 },
];

const FORUM = ['https://www.imamother.com/forum/feed.php?mode=topics_active', 'https://www.imamother.com/forum/feed.php', 'https://www.imamother.com/forum/app.php/feed/topics_active', 'https://www.imamother.com/forum/app.php/feed', 'https://www.imamother.com/forum/rss.php'];

const DEALS = ['https://www.dansdeals.com/feed/', 'https://feeds.feedburner.com/Dansdeals'];

/* ---------- helpers ---------- */
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', hellip: '…', ndash: '–', mdash: '—', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“' };
export const decode = s => String(s || '')
  .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
  .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d))
  .replace(/&([a-z]+);/gi, (m, n) => ENT[n.toLowerCase()] ?? m);
const cdata = s => String(s || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
const strip = s => decode(cdata(s).replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
const tag = (x, n) => { const m = x.match(new RegExp('<' + n + '(?:\\s[^>]*)?>([\\s\\S]*?)</' + n + '>', 'i')); return m ? cdata(m[1]).trim() : ''; };
const iso = d => { const t = new Date(d); return isNaN(t) ? null : t.toISOString(); };

async function get(url, ms = 7000) {
  const c = new AbortController(); const t = setTimeout(() => c.abort(), ms);
  try {
    const r = await fetch(url, { headers: { 'user-agent': UA, accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml, text/html, application/json, */*' }, signal: c.signal, redirect: 'follow' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return await r.text();
  } finally { clearTimeout(t); }
}

export function parseFeed(xml) {
  const atom = /<feed[\s>]/i.test(xml) && !/<rss[\s>]/i.test(xml);
  const blocks = xml.match(atom ? /<entry[\s>][\s\S]*?<\/entry>/gi : /<item[\s>][\s\S]*?<\/item>/gi) || [];
  return blocks.map(b => {
    const title = strip(tag(b, 'title'));
    let link = atom
      ? ((b.match(/<link[^>]*rel="alternate"[^>]*href="([^"]+)"/i) || b.match(/<link[^>]*href="([^"]+)"/i) || [])[1])
      : (strip(tag(b, 'link')) || strip(tag(b, 'guid')));
    const date = iso(strip(tag(b, 'pubDate') || tag(b, 'published') || tag(b, 'updated') || tag(b, 'dc:date')));
    const yt = (b.match(/<yt:videoId>([^<]+)</i) || [])[1] || null;
    const body = decode(cdata(tag(b, 'content:encoded') || tag(b, 'description') || tag(b, 'media:description')));
    let img = (b.match(/<media:thumbnail[^>]*url="([^"]+)"/i) || b.match(/<media:content[^>]*url="([^"]+\.(?:jpe?g|png|webp|gif)[^"]*)"/i)
      || b.match(/<enclosure[^>]*url="([^"]+\.(?:jpe?g|png|webp)[^"]*)"/i) || b.match(/<itunes:image[^>]*href="([^"]+)"/i) || body.match(/<img[^>]+src="([^"]+)"/i) || [])[1] || null;
    const c = parseInt(strip(tag(b, 'slash:comments')), 10);
    const audio = (b.match(/<enclosure[^>]*url="([^"]+)"[^>]*type="(?:audio|video)\//i) || b.match(/<enclosure[^>]*type="(?:audio|video)\/[^"]*"[^>]*url="([^"]+)"/i) || [])[1] || null;
    const cats = [...b.matchAll(/<category[^>]*>([\s\S]*?)<\/category>/gi)].map(m => strip(m[1])).filter(Boolean);
    return { title, link: decode(link || ''), date, yt, img: img ? decode(img) : null, comments: isNaN(c) ? null : c, audio: audio ? decode(audio) : null, cats, dur: strip(tag(b, 'itunes:duration')) || null };
  }).filter(i => i.title && i.link);
}

export function scrape(html, s) {
  const seen = new Set(), out = [];
  for (const m of html.matchAll(s.re)) {
    const link = m[1].startsWith('http') ? m[1] : s.base + m[1];
    const title = strip(m[2]);
    if (title.length < 12 || seen.has(link)) continue;
    seen.add(link); out.push({ title, link, date: null, img: null, comments: null, approx: true });
    if (out.length >= 20) break;
  }
  const now = Date.now();
  out.forEach((it, i) => { it.date = new Date(now - (i + 1) * 12 * 60000).toISOString(); });
  return out;
}

async function newsSource(s) {
  for (const u of s.urls) {
    try { const items = parseFeed(await get(u)); if (items.length) return items; } catch (e) { /* try next */ }
  }
  if (s.scrape) { try { return scrape(await get(s.scrape.url), s.scrape); } catch (e) { /* give up */ } }
  return [];
}

// YouTube's channel feeds sometimes fail from cloud servers, so try several addresses for the same videos.
// UULF... is the channel's "long videos" uploads list (no Shorts); UU... is all uploads.
const YT = 'https://www.youtube.com/feeds/videos.xml?';
const ytFeeds = y => {
  const u = [];
  if (y.channel) {
    const id = y.channel.replace(/^UC/, '');
    u.push(YT + 'playlist_id=UULF' + id, YT + 'channel_id=' + y.channel, YT + 'playlist_id=UU' + id);
  }
  if (y.playlist) u.push(YT + 'playlist_id=' + y.playlist);
  return u;
};
async function ytItems(y, log) {
  for (const u of ytFeeds(y)) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const items = parseFeed(await get(u, 8000)).filter(i => i.yt && !/\/shorts\//.test(i.link));
        if (items.length) { log.yt = u.split('?')[1]; return items.map(i => ({ ...i, img: 'https://i.ytimg.com/vi/' + i.yt + '/hqdefault.jpg' })); }
        log.err.push(u.split('?')[1] + ': empty'); break;
      } catch (e) { log.err.push(u.split('?')[1] + ': ' + e.message); }
    }
  }
  return [];
}
async function appleFeed(id) {
  const j = JSON.parse(await get('https://itunes.apple.com/lookup?id=' + id + '&entity=podcast'));
  const r = (j.results || [])[0]; if (!r || !r.feedUrl) throw new Error('no feed');
  return { items: parseFeed(await get(r.feedUrl)), art: r.artworkUrl600 || null, page: r.collectionViewUrl || null };
}

async function podSource(p) {
  let items = [], art = null, page = null;
  const jobs = [], log = { yt: null, err: [] };
  if (p.yt) jobs.push(ytItems(p.yt, log));
  if (p.apple) jobs.push(appleFeed(p.apple).then(r => { art = r.art; page = r.page; return r.items; }));
  if (p.rss) jobs.push(get(p.rss).then(parseFeed));
  for (const r of await Promise.allSettled(jobs)) if (r.status === 'fulfilled') items.push(...r.value);
  items = items.filter(i => i.date).sort((a, b) => b.date.localeCompare(a.date));
  // If a YouTube version is within a week of the newest episode, lead with it so it can play on the page.
  const ytI = items.findIndex(i => i.yt);
  if (ytI > 0 && (new Date(items[0].date) - new Date(items[ytI].date)) < 7 * 864e5) items.unshift(items.splice(ytI, 1)[0]);
  items = items.slice(0, 3)
    .map(i => ({ title: i.title, link: i.link, date: i.date, yt: i.yt, img: i.img || art, dur: i.dur }));
  return { id: p.id, name: p.name, page, art, items, check: log };
}

async function forum() {
  for (const u of FORUM) {
    try {
      const items = parseFeed(await get(u));
      if (!items.length) continue;
      const seen = new Set(), out = [];
      for (const i of items) {
        const parts = i.title.split(/\s+[•|»]\s+/), title = parts.pop().replace(/^Re:\s*/i, ''), board = parts.join(' ') || (i.cats[0] || '');
        const link = i.link.replace(/&(amp;)?p=\d+/, '').replace(/#p\d+$/, '');
        if (seen.has(link)) continue; seen.add(link);
        out.push({ title, link, date: i.date, board });
        if (out.length >= 15) break;
      }
      return out;
    } catch (e) { /* next */ }
  }
  return [];
}

async function deals() {
  for (const u of DEALS) {
    try { const items = parseFeed(await get(u)); if (items.length) return items.map(i => ({ title: i.title, link: i.link, date: i.date, comments: i.comments, cats: i.cats, img: i.img })); } catch (e) { /* next */ }
  }
  return [];
}

export async function buildBundle() {
  const [newsRes, podRes, dealRes, forumRes] = await Promise.all([
    Promise.all(NEWS.map(async s => ({ s, items: await newsSource(s) }))),
    Promise.all(PODS.map(p => podSource(p).catch(() => ({ id: p.id, name: p.name, items: [] })))),
    deals().catch(() => []),
    forum().catch(() => []),
  ]);
  const news = [], sources = {};
  for (const { s, items } of newsRes) {
    const keep = items.filter(i => !(s.skip && s.skip.test(i.title)) && !(s.skipLink && s.skipLink.test(i.link))).slice(0, 25);
    sources[s.id] = { name: s.name, ok: keep.length > 0, count: keep.length };
    keep.forEach(i => news.push({ src: s.id, title: i.title, link: i.link, date: i.date, img: i.img, comments: i.comments, approx: !!i.approx, lang: s.lang || null }));
  }
  return { updated: new Date().toISOString(), sources, news, pods: podRes, deals: dealRes, forum: forumRes };
}

let memo = null;
export default async () => {
  if (!memo || Date.now() - memo.t > FIFTEEN_MIN) memo = { t: Date.now(), body: JSON.stringify(await buildBundle()) };
  return new Response(memo.body, {
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'public, max-age=0, must-revalidate',
      'netlify-cdn-cache-control': 'public, durable, s-maxage=900, stale-while-revalidate=300',
    },
  });
};

export const config = { path: '/api/feeds' };
