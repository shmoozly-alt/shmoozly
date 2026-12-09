// Shmoozly headline collector.
// Reads config/sources.json, finds each site's RSS/Atom feed, and writes data/headlines.json.
// Run locally with:  node scripts/fetch-feeds.mjs
// Optional env: SITE_URL (the live site, used to keep stories from feeds that fail this run),
//               OUT_DIR (default "data"), SOURCES (default "config/sources.json").

import { XMLParser } from 'fast-xml-parser';
import fs from 'node:fs/promises';
import path from 'node:path';

const OUT_DIR = process.env.OUT_DIR || 'data';
const SOURCES = process.env.SOURCES || 'config/sources.json';
const SITE_URL = (process.env.SITE_URL || '').replace(/\/?$/, '/');
const UA = 'Mozilla/5.0 (compatible; ShmoozlyBot/1.0; RSS reader)';
const PER_SOURCE = 25;          // newest stories kept per site
const MAX_AGE_DAYS = 10;        // ignore stories older than this
const MAX_ITEMS = 400;          // total stories in the file
const IMAGE_LOOKUPS = 40;       // max article pages opened per run to find a photo

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@',
  textNodeName: '#text',
  processEntities: true,
  htmlEntities: true,
  trimValues: true,
});

const arr = (x) => (x == null ? [] : Array.isArray(x) ? x : [x]);
const txt = (x) => {
  if (x == null) return '';
  if (Array.isArray(x)) return txt(x[0]);
  if (typeof x === 'object') return String(x['#text'] ?? '');
  return String(x);
};
const decode = (s) =>
  String(s)
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&nbsp;/g, ' ').replace(/&quot;/g, '"').replace(/&#039;|&apos;/g, "'")
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const clean = (s) => decode(String(s).replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
const abs = (u, base) => { try { const x = new URL(decode(u), base); return /^https?:$/.test(x.protocol) ? x.href : ''; } catch { return ''; } };
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

async function get(url, { timeout = 15000, max = 3_000_000 } = {}) {
  const res = await fetch(url, {
    headers: { 'user-agent': UA, accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml, text/html;q=0.8, */*;q=0.5' },
    redirect: 'follow',
    signal: AbortSignal.timeout(timeout),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const body = await res.text();
  return { body: body.slice(0, max), url: res.url || url };
}

function parseFeed(xml, base) {
  if (!/<(rss|feed|rdf:RDF)[\s>]/i.test(xml.slice(0, 3000))) return null;
  const doc = parser.parse(xml);
  let raw = [];
  if (doc.rss) raw = arr(doc.rss.channel?.item);
  else if (doc['rdf:RDF']) raw = arr(doc['rdf:RDF'].item);
  else if (doc.feed) raw = arr(doc.feed.entry);
  else return null;

  return raw.map((it) => {
    const title = clean(txt(it.title));
    let link = '';
    if (doc.feed) {
      const links = arr(it.link);
      const alt = links.find((l) => !l['@rel'] || l['@rel'] === 'alternate') || links[0];
      link = alt?.['@href'] || txt(alt);
    } else {
      link = txt(it.link) || (it.guid && it.guid['@isPermaLink'] !== 'false' ? txt(it.guid) : '');
    }
    const date = txt(it.pubDate) || txt(it['dc:date']) || txt(it.published) || txt(it.updated);
    const html = txt(it['content:encoded']) || txt(it.content) || txt(it.description) || txt(it.summary);

    let image = '';
    const media = [...arr(it['media:content']), ...arr(it['media:group']?.['media:content'])];
    const m = media.find((c) => c['@medium'] === 'image' || /^image\//.test(c['@type'] || '')) || media.find((c) => /\.(jpe?g|png|webp|gif)(\?|$)/i.test(c['@url'] || ''));
    if (m) image = m['@url'];
    if (!image) image = arr(it['media:thumbnail'])[0]?.['@url'] || '';
    if (!image) { const e = arr(it.enclosure).find((x) => /^image\//.test(x['@type'] || '')); if (e) image = e['@url']; }
    if (!image) { const im = /<img[^>]+src=["']([^"']+)["']/i.exec(html); if (im) image = im[1]; }

    const t = Date.parse(date);
    return {
      title,
      link: abs(link, base),
      published: Number.isFinite(t) ? new Date(t).toISOString() : null,
      image: image ? abs(image, base) : '',
      summary: clean(html).slice(0, 240),
    };
  }).filter((x) => x.title && x.link);
}

function discover(html, base) {
  const found = [];
  const re = /<link\b[^>]*>/gi;
  let m;
  while ((m = re.exec(html))) {
    const tag = m[0];
    if (!/rel=["']?alternate/i.test(tag) || !/application\/(rss|atom)\+xml/i.test(tag)) continue;
    const href = /href=["']([^"']+)["']/i.exec(tag)?.[1];
    if (href && !/comment/i.test(href)) found.push(abs(href, base));
  }
  return found.filter(Boolean);
}

async function feedFor(site) {
  const tried = new Set();
  const attempt = async (u) => {
    if (!u || tried.has(u)) return null;
    tried.add(u);
    try {
      const { body, url } = await get(u);
      const items = parseFeed(body, url);
      return items && items.length ? { items, feed: url } : null;
    } catch { return null; }
  };
  for (const f of site.feeds || []) { const r = await attempt(f); if (r) return r; }
  // 1) autodiscovery from the home page
  try {
    const { body, url } = await get(site.url, { max: 600_000 });
    for (const f of discover(body, url)) { const r = await attempt(f); if (r) return r; }
  } catch { /* home page unreachable; still try common paths */ }
  // 2) common feed paths
  const root = site.url.replace(/\/$/, '');
  for (const p of ['/feed/', '/rss', '/rss.xml', '/feed.xml', '/feed']) { const r = await attempt(root + p); if (r) return r; }
  throw new Error('No working RSS feed found');
}

async function pool(list, n, fn) {
  const out = new Array(list.length);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, list.length) }, async () => {
    while (i < list.length) { const k = i++; out[k] = await fn(list[k], k); }
  }));
  return out;
}

async function ogImage(url) {
  try {
    const { body, url: final } = await get(url, { timeout: 10000, max: 400_000 });
    const m = /<meta[^>]+(?:property|name)=["'](?:og:image|twitter:image)["'][^>]*>/i.exec(body);
    const c = m && /content=["']([^"']+)["']/i.exec(m[0]);
    return c ? abs(c[1], final) : '';
  } catch { return ''; }
}

async function main() {
  const cfg = JSON.parse(await fs.readFile(SOURCES, 'utf8'));
  const sites = cfg.sites.filter((s) => s.feed);

  let previous = { items: [] };
  if (SITE_URL !== '/') {
    try { previous = JSON.parse((await get(SITE_URL + 'data/headlines.json', { timeout: 10000 })).body); }
    catch { console.log('No previous headlines found (fine on the first run).'); }
  }
  const prevByLink = new Map(arr(previous.items).map((x) => [x.link, x]));
  const now = Date.now();
  const cutoff = now - MAX_AGE_DAYS * 864e5;

  const status = [];
  const results = await pool(sites, 6, async (site) => {
    const id = slug(site.name);
    try {
      const { items, feed } = await feedFor(site);
      const seen = new Set();
      const kept = items
        .map((x) => {
          const prev = prevByLink.get(x.link);
          const published = x.published || prev?.published || new Date(now).toISOString();
          return { ...x, image: x.image || prev?.image || '', published, source: id, sourceName: site.name, sourceUrl: site.url, cat: site.cats[0] };
        })
        .filter((x) => Date.parse(x.published) >= cutoff && Date.parse(x.published) <= now + 36e5)
        .filter((x) => { const k = x.title.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; })
        .sort((a, b) => b.published.localeCompare(a.published))
        .slice(0, PER_SOURCE);
      status.push({ id, name: site.name, ok: true, count: kept.length, feed });
      console.log(`OK   ${site.name.padEnd(24)} ${kept.length} stories  ${feed}`);
      return kept;
    } catch (e) {
      const carried = arr(previous.items).filter((x) => x.source === id && Date.parse(x.published) >= cutoff);
      status.push({ id, name: site.name, ok: false, count: carried.length, error: String(e.message || e) });
      console.log(`FAIL ${site.name.padEnd(24)} ${e.message}${carried.length ? ` (kept ${carried.length} earlier stories)` : ''}`);
      return carried;
    }
  });

  const byLink = new Map();
  for (const x of results.flat()) if (!byLink.has(x.link)) byLink.set(x.link, x);
  const items = [...byLink.values()].sort((a, b) => b.published.localeCompare(a.published)).slice(0, MAX_ITEMS);

  // Find photos for the newest stories that have none.
  const needs = items.filter((x) => !x.image).slice(0, IMAGE_LOOKUPS);
  await pool(needs, 6, async (x) => { x.image = await ogImage(x.link); });

  await fs.mkdir(OUT_DIR, { recursive: true });
  const out = { generated: new Date().toISOString(), count: items.length, sources: status.sort((a, b) => a.name.localeCompare(b.name)), items };
  await fs.writeFile(path.join(OUT_DIR, 'headlines.json'), JSON.stringify(out));
  const ok = status.filter((s) => s.ok).length;
  console.log(`\nWrote ${items.length} stories from ${ok}/${status.length} feeds to ${OUT_DIR}/headlines.json`);
}

main().catch((e) => { console.error(e); process.exit(1); });
