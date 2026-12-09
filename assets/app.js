/* Shmoozly front page. Loads config/sources.json and data/headlines.json, renders, and refreshes. */
(() => {
  'use strict';
  const REFRESH_MS = 5 * 60 * 1000;   // check for new headlines every 5 minutes
  const SLIDE_MS = 7000;
  const COLORS = { news: ['#cc0000', '#4a0000'], torah: ['#0b2a4a', '#123f6e'], deals: ['#1d6b3a', '#0d3a1f'], travel: ['#0a5f86', '#073a52'], music: ['#4a2a7a', '#2a1648'], inspiration: ['#8a5200', '#4a2c00'], kosher: ['#333a44', '#1a1e24'] };
  const TOOLS = [['MyZmanim', 'https://www.myzmanim.com', 'Zmanim'], ['Hebcal', 'https://www.hebcal.com', 'Calendar'], ['GoDaven', 'https://www.godaven.com', 'Minyanim'], ['Star-K', 'https://www.star-k.org', 'Kashrus alerts'], ['Sefaria', 'https://www.sefaria.org', 'Texts'], ['cRc', 'https://www.crcweb.org', 'Medicine guide']];

  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const safe = (u) => (/^https?:\/\//i.test(u || '') ? u : '#');
  const ini = (s) => String(s).replace(/^The /, '').split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();

  let cfg = { categories: [], sites: [] };
  let data = { items: [], sources: [] };
  let seenLinks = new Set();
  let pending = null;

  const ago = (iso) => {
    const m = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000));
    if (m < 1) return 'Just now';
    if (m < 60) return m + ' min ago';
    const h = Math.round(m / 60);
    if (h < 24) return h + (h === 1 ? ' hour ago' : ' hours ago');
    const d = Math.round(h / 24);
    return d + (d === 1 ? ' day ago' : ' days ago');
  };
  const isNew = (iso) => Date.now() - Date.parse(iso) < 60 * 60000;
  const tAttr = (iso) => `<time data-t="${esc(iso)}">${esc(ago(iso))}</time>`;
  const media = (x, cls = '') => {
    const [c1, c2] = COLORS[x.cat] || COLORS.kosher;
    const img = x.image ? `<img src="${esc(safe(x.image))}" alt="" loading="lazy" referrerpolicy="no-referrer">` : '';
    return `<span class="media ${x.image ? '' : 'noimg'} ${cls}" style="--c1:${c1};--c2:${c2}">${img}<span class="ini">${esc(ini(x.sourceName || ''))}</span></span>`;
  };
  const meta = (x) => `<span class="meta"><span class="src">${esc(x.sourceName)}</span>${tAttr(x.published)}${isNew(x.published) ? '<span class="new">NEW</span>' : ''}</span>`;
  const A = (x, cls, inner) => `<a class="${cls}" href="${esc(safe(x.link))}" target="_blank" rel="noopener">${inner}</a>`;
  const catName = (id) => (cfg.categories.find((c) => c.id === id) || {}).name || id;

  // Image errors: swap to the branded fallback panel.
  document.addEventListener('error', (e) => {
    if (e.target.tagName === 'IMG') { const m = e.target.closest('.media'); if (m) m.classList.add('noimg'); }
  }, true);

  function header() {
    const now = new Date();
    $('gdate').textContent = now.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
    try { $('hdate').textContent = new Intl.DateTimeFormat('en-u-ca-hebrew', { day: 'numeric', month: 'long', year: 'numeric' }).format(now); } catch (e) { /* older browsers */ }
    const d = (6 - now.getDay() + 7) % 7;
    $('shab').textContent = d === 0 ? 'Shabbos today' : d === 1 ? 'Shabbos tomorrow' : d + ' days to Shabbos';
    $('year').textContent = now.getFullYear();
    $('nav').innerHTML = cfg.categories.map((c) => `<a href="#${esc(c.id)}">${esc(c.name)}</a>`).join('');
    $('tools').innerHTML = TOOLS.map((t) => `<a href="${esc(t[1])}" target="_blank" rel="noopener">${esc(t[0])}<span>${esc(t[2])}</span></a>`).join('');
  }

  function updatedLine() {
    if (!data.generated) { $('updated').textContent = 'Headlines update every 20 minutes'; return; }
    $('updated').textContent = 'Updated ' + ago(data.generated).toLowerCase();
  }

  function breaking() {
    const fresh = data.items.filter((x) => x.cat === 'news' && Date.now() - Date.parse(x.published) < 45 * 60000).slice(0, 5);
    const list = fresh.length ? fresh : data.items.filter((x) => x.cat === 'news').slice(0, 3);
    const box = $('breaking');
    if (!list.length) { box.hidden = true; return; }
    box.hidden = false;
    $('btag').textContent = fresh.length ? 'BREAKING' : 'JUST IN';
    let i = 0;
    const show = () => { const x = list[i % list.length]; const el = $('bline'); el.href = safe(x.link); el.textContent = x.title + '  ·  ' + x.sourceName; };
    show();
    clearInterval(breaking.t);
    if (list.length > 1) breaking.t = setInterval(() => { const el = $('bline'); el.classList.add('fade'); setTimeout(() => { i++; show(); el.classList.remove('fade'); }, 350); }, 6000);
  }

  function ticker() {
    const list = data.items.slice(0, 30);
    if (!list.length) { $('track').innerHTML = cfg.sites.slice(0, 20).map((s) => `<a href="${esc(safe(s.url))}" target="_blank" rel="noopener"><b>${esc(catName(s.cats[0]).toUpperCase())}</b>${esc(s.name)}: ${esc(s.desc)}</a>`).join('').repeat(2); return; }
    const one = list.map((x) => `<a href="${esc(safe(x.link))}" target="_blank" rel="noopener"><b>${esc(x.sourceName.toUpperCase())}</b>${esc(x.title)}</a>`).join('');
    $('track').innerHTML = one + one;
    $('track').style.setProperty('--dur', Math.max(60, list.length * 7) + 's');
  }

  function latest() {
    const list = data.items.slice(0, 11);
    $('lcount').textContent = data.items.length ? data.items.length + ' stories today' : '';
    $('latest').innerHTML = list.length
      ? list.map((x) => `<li>${A(x, '', `<span class="h">${esc(x.title)}</span>${meta(x)}`)}</li>`).join('')
      : '<li class="noheads" style="padding:12px 0">Fresh headlines arrive here every 20 minutes.</li>';
  }

  // Hero: newest stories with photos, one per source for variety.
  let slideIdx = 0, slideTimer = null, slideCount = 0;
  function hero() {
    const picks = [], used = new Set();
    for (const x of data.items) {
      if (!x.image || used.has(x.source)) continue;
      if (!['news', 'inspiration'].includes(x.cat) && picks.length < 3) continue;
      picks.push(x); used.add(x.source);
      if (picks.length === 6) break;
    }
    if (picks.length < 3) for (const x of data.items) { if (!picks.includes(x) && !used.has(x.source)) { picks.push(x); used.add(x.source); } if (picks.length === 6) break; }
    hero.picks = picks;
    if (!picks.length) {
      $('slides').innerHTML = `<div class="slide"><span class="media noimg" style="--c1:#0b2a4a;--c2:#3a0000"><span class="ini">SHMOOZLY</span></span><div class="cap"><span class="kick">WELCOME</span><span class="h">The frum world's headlines, Torah and deals on one front page</span><p class="sum">Stories from Yeshiva World News, Hamodia, Matzav, VIN and dozens more arrive here every 20 minutes.</p></div></div>`;
      $('dots').innerHTML = ''; slideCount = 1; return;
    }
    $('slides').innerHTML = picks.map((x, i) => A(x, 'slide', `${media(x)}<span class="cap"><span class="kick">${esc(i === 0 ? 'TOP STORY' : catName(x.cat).toUpperCase())}</span><span class="h">${esc(x.title)}</span>${x.summary ? `<span class="sum">${esc(x.summary)}</span>` : ''}${meta(x)}</span>`)).join('');
    $('dots').innerHTML = picks.map((_, i) => `<button aria-label="Story ${i + 1}" aria-current="${i === 0}"><span></span></button>`).join('');
    slideCount = picks.length; slideIdx = 0;
    startSlides();
  }
  function goSlide(i) {
    if (!slideCount) return;
    slideIdx = (i + slideCount) % slideCount;
    const s = $('slides');
    s.scrollTo({ left: s.clientWidth * slideIdx });
    [...$('dots').children].forEach((d, k) => { d.setAttribute('aria-current', k === slideIdx); const sp = d.firstChild; if (sp) { sp.style.animation = 'none'; void sp.offsetWidth; sp.style.animation = ''; } });
  }
  function startSlides() {
    clearInterval(slideTimer);
    if (slideCount < 2 || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    slideTimer = setInterval(() => { if (!$('hero').classList.contains('paused') && !document.hidden) goSlide(slideIdx + 1); }, SLIDE_MS);
  }
  function wireHero() {
    $('hprev').onclick = () => { goSlide(slideIdx - 1); startSlides(); };
    $('hnext').onclick = () => { goSlide(slideIdx + 1); startSlides(); };
    $('dots').onclick = (e) => { const b = e.target.closest('button'); if (b) { goSlide([...$('dots').children].indexOf(b)); startSlides(); } };
    const h = $('hero');
    h.addEventListener('mouseenter', () => h.classList.add('paused'));
    h.addEventListener('mouseleave', () => h.classList.remove('paused'));
    h.addEventListener('focusin', () => h.classList.add('paused'));
    h.addEventListener('focusout', () => h.classList.remove('paused'));
    h.addEventListener('keydown', (e) => { if (e.key === 'ArrowLeft') { goSlide(slideIdx - 1); startSlides(); } if (e.key === 'ArrowRight') { goSlide(slideIdx + 1); startSlides(); } });
    let st; $('slides').addEventListener('scroll', () => { clearTimeout(st); st = setTimeout(() => { const s = $('slides'); const k = Math.round(s.scrollLeft / s.clientWidth); if (k !== slideIdx) { slideIdx = k; [...$('dots').children].forEach((d, j) => d.setAttribute('aria-current', j === k)); } }, 120); });
  }

  function cards() {
    const used = new Set((hero.picks || []).map((x) => x.link));
    const srcs = new Set();
    const list = data.items.filter((x) => { if (used.has(x.link) || srcs.has(x.source)) return false; srcs.add(x.source); return true; }).slice(0, 3);
    $('cards').innerHTML = list.map((x) => A(x, 'card', `${media(x)}<span><span class="h">${esc(x.title)}</span>${meta(x)}</span>`)).join('');
  }

  function bars() {
    const counts = {};
    const day = Date.now() - 864e5;
    for (const x of data.items) if (Date.parse(x.published) > day) counts[x.sourceName] = (counts[x.sourceName] || 0) + 1;
    const top = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 6);
    const max = top[0]?.[1] || 1;
    $('bars').innerHTML = top.length
      ? top.map(([n, c]) => `<button class="bar" data-src="${esc(n)}"><span>${esc(n)}</span><em>${c} today</em><i><b style="width:${(c / max) * 100}%"></b></i></button>`).join('')
      : '<p class="noheads">Shows which sites posted most in the last 24 hours.</p>';
  }

  function siteLinks(list) {
    return list.map((s) => `<a href="${esc(safe(s.url))}" target="_blank" rel="noopener">${esc(s.name)}<span>${esc(s.desc)}</span>${s.note ? `<span class="note">${esc(s.note)}</span>` : ''}</a>`).join('');
  }

  function sections() {
    let html = '', k = 0;
    for (const c of cfg.categories) {
      const items = data.items.filter((x) => x.cat === c.id);
      const sites = cfg.sites.filter((s) => s.cats.includes(c.id));
      html += `<section class="sec" id="${esc(c.id)}"><div class="sechead"><h2>${esc(c.name)}</h2><small>${esc(c.blurb)}</small></div>`;
      if (items.length) {
        const lead = items.find((x) => x.image) || items[0];
        const rest = items.filter((x) => x !== lead).slice(0, 5);
        html += `<div class="secgrid">${A(lead, 'slead', `${media(lead)}<span class="h">${esc(lead.title)}</span>${lead.summary ? `<p>${esc(lead.summary)}</p>` : ''}${meta(lead)}`)}
          <ul class="hlist">${rest.map((x) => `<li>${A(x, '', `<span><span class="h">${esc(x.title)}</span>${meta(x)}</span>${media(x)}`)}</li>`).join('')}</ul>
          <div class="sites"><h4>${esc(c.name)} sites</h4>${siteLinks(sites)}</div></div>`;
      } else {
        html += `<div class="sitegrid">${sites.map(dsite).join('')}</div>`;
      }
      html += '</section>';
      if (++k % 2 === 0 && k < cfg.categories.length) html += `<div class="ad ad-feed" data-ad-slot="infeed-${k}"><div><strong>728 × 90 In-feed</strong>Sponsored placement</div></div>`;
    }
    $('sections').innerHTML = html;
  }

  const liveSet = () => new Set(data.items.map((x) => x.sourceName));
  function dsite(s) {
    const [c1] = COLORS[s.cats[0]] || COLORS.kosher;
    const live = liveSet().has(s.name) ? '<span class="live">● LIVE</span>' : '';
    return `<a class="dsite" href="${esc(safe(s.url))}" target="_blank" rel="noopener"><span class="badge" style="--c1:${c1}">${esc(ini(s.name))}</span><span><span class="h">${esc(s.name)}</span>${live}<p>${esc(s.desc)}</p>${s.note ? `<span class="note">${esc(s.note)}</span>` : ''}</span></a>`;
  }
  function directory() {
    $('directory').innerHTML = cfg.sites.map(dsite).join('');
    $('dircount').textContent = cfg.sites.length + ' sites';
  }

  function footer() {
    $('fcols').innerHTML = cfg.categories.map((c) => `<div><h5>${esc(c.name)}</h5>${cfg.sites.filter((s) => s.cats[0] === c.id).slice(0, 6).map((s) => `<a href="${esc(safe(s.url))}" target="_blank" rel="noopener">${esc(s.name)}</a>`).join('')}</div>`).join('');
  }

  // Search across headlines and sites.
  function search(q) {
    const t = q.trim().toLowerCase();
    $('home').hidden = !!t; $('search').hidden = !t;
    if (!t) return;
    const hits = data.items.filter((x) => (x.title + ' ' + x.summary + ' ' + x.sourceName).toLowerCase().includes(t)).slice(0, 60);
    const sites = cfg.sites.filter((s) => (s.name + ' ' + s.desc + ' ' + s.cats.map(catName).join(' ')).toLowerCase().includes(t));
    $('shead').textContent = `Results for “${q.trim()}”`;
    $('sresults').innerHTML =
      (hits.length ? `<div class="rgrid">${hits.map((x) => A(x, 'ritem', `${media(x)}<span><span class="h">${esc(x.title)}</span>${meta(x)}</span>`)).join('')}</div>` : '<p class="noheads">No headlines match.</p>') +
      (sites.length ? `<div class="sechead" style="margin-top:28px"><h2>Matching sites</h2><small>${sites.length}</small></div><div class="dirgrid">${sites.map(dsite).join('')}</div>` : '');
  }
  function wireSearch() {
    const q = $('q');
    let t; q.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => search(q.value), 150); });
    $('sform').addEventListener('submit', (e) => { e.preventDefault(); search(q.value); window.scrollTo({ top: 0 }); });
    $('sclear').onclick = () => { q.value = ''; search(''); };
    $('bars').addEventListener('click', (e) => { const b = e.target.closest('.bar'); if (b) { q.value = b.dataset.src; search(q.value); window.scrollTo({ top: 0 }); } });
  }

  function renderAll() {
    updatedLine(); breaking(); ticker(); latest(); hero(); cards(); bars(); sections(); directory(); footer();
    if ($('q').value) search($('q').value);
    seenLinks = new Set(data.items.map((x) => x.link));
  }

  async function load(url) {
    const r = await fetch(url + (url.includes('?') ? '&' : '?') + 't=' + Date.now(), { cache: 'no-store' });
    if (!r.ok) throw new Error(r.status);
    return r.json();
  }

  async function refresh() {
    try {
      const next = await load('data/headlines.json');
      if (next.generated === data.generated) return;
      const fresh = (next.items || []).filter((x) => !seenLinks.has(x.link)).length;
      if (!fresh) { data = next; updatedLine(); return; }
      pending = next;
      const pill = $('newpill');
      pill.textContent = `↑ ${fresh} new ${fresh === 1 ? 'story' : 'stories'}`;
      pill.hidden = false;
    } catch (e) { /* offline or not yet generated */ }
  }

  $('newpill').onclick = () => { if (pending) { data = pending; pending = null; renderAll(); } $('newpill').hidden = true; window.scrollTo({ top: 0, behavior: 'smooth' }); };

  // Keep "x min ago" labels current.
  setInterval(() => { document.querySelectorAll('time[data-t]').forEach((el) => { el.textContent = ago(el.dataset.t); }); updatedLine(); }, 60000);

  (async () => {
    try { cfg = await load('config/sources.json'); } catch (e) { console.error('Could not load sources', e); }
    header(); wireHero(); wireSearch();
    try { data = await load('data/headlines.json'); } catch (e) { data = { items: [], sources: [] }; }
    data.items = data.items || [];
    renderAll();
    setInterval(refresh, REFRESH_MS);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
  })();
})();
