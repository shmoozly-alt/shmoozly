// Weather for the strip under the live ticker: /api/weather?lat=..&lon=..
// US locations use the National Weather Service (free, public, fine for any site).
// Anywhere else (Israel, Canada) falls back to Open-Meteo.
// The CDN keeps each location for 20 minutes, so the weather services are asked rarely.
const UA = 'Shmoozly/1.0 (+https://shmoozly.com)';
const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function kindFromText(t = '') {
  t = t.toLowerCase();
  if (/thunder|t-storm/.test(t)) return 'storm';
  if (/snow|flurr|sleet|ice|wintry/.test(t)) return 'snow';
  if (/rain|shower|drizzle/.test(t)) return 'rain';
  if (/fog|haze|smoke|mist/.test(t)) return 'fog';
  if (/partly|mostly sunny|mostly clear|few clouds|increasing clouds|decreasing clouds/.test(t)) return 'partly';
  if (/cloud|overcast/.test(t)) return 'cloud';
  return 'sun';
}
function kindFromCode(c) {
  if (c >= 95) return 'storm';
  if ((c >= 71 && c <= 77) || c === 85 || c === 86) return 'snow';
  if ((c >= 51 && c <= 67) || (c >= 80 && c <= 82)) return 'rain';
  if (c === 45 || c === 48) return 'fog';
  if (c === 1 || c === 2) return 'partly';
  if (c === 3) return 'cloud';
  return 'sun';
}
const TEXT = { storm: 'Thunderstorms', snow: 'Snow', rain: 'Rain', fog: 'Fog', partly: 'Partly cloudy', cloud: 'Cloudy', sun: 'Clear' };

async function getJSON(url, ms = 7000) {
  const c = new AbortController(); const t = setTimeout(() => c.abort(), ms);
  try {
    const r = await fetch(url, { headers: { 'user-agent': UA, accept: 'application/geo+json, application/json' }, signal: c.signal });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return await r.json();
  } finally { clearTimeout(t); }
}

async function nws(lat, lon) {
  const pt = (await getJSON(`https://api.weather.gov/points/${lat},${lon}`)).properties;
  const [hourly, daily] = await Promise.all([getJSON(pt.forecastHourly), getJSON(pt.forecast)]);
  const h = hourly.properties.periods[0];
  const P = daily.properties.periods;
  const days = [];
  for (let i = 0; i < P.length && days.length < 4; i++) {
    const p = P[i];
    if (!p.isDaytime) { if (i === 0) days.push({ name: 'Tonight', hi: null, lo: p.temperature, kind: kindFromText(p.shortForecast), text: p.shortForecast }); continue; }
    const night = P[i + 1] && !P[i + 1].isDaytime ? P[i + 1] : null;
    days.push({ name: days.length ? DAY[new Date(p.startTime).getDay()] : 'Today', hi: p.temperature, lo: night ? night.temperature : null, kind: kindFromText(p.shortForecast), text: p.shortForecast });
  }
  return { src: 'National Weather Service', unit: 'F', now: { t: h.temperature, text: h.shortForecast, kind: kindFromText(h.shortForecast), day: h.isDaytime }, days };
}

async function openMeteo(lat, lon, unit) {
  const j = await getJSON(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,weather_code,is_day&daily=weather_code,temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=4${unit === 'F' ? '&temperature_unit=fahrenheit' : ''}`);
  const k = kindFromCode(j.current.weather_code);
  const days = j.daily.time.map((d, i) => {
    const kd = kindFromCode(j.daily.weather_code[i]);
    return { name: i ? DAY[new Date(d + 'T12:00:00').getDay()] : 'Today', hi: Math.round(j.daily.temperature_2m_max[i]), lo: Math.round(j.daily.temperature_2m_min[i]), kind: kd, text: TEXT[kd] };
  });
  return { src: 'Open-Meteo', unit, now: { t: Math.round(j.current.temperature_2m), text: TEXT[k], kind: k, day: !!j.current.is_day }, days };
}

export default async (req) => {
  const q = new URL(req.url).searchParams;
  const lat = Number(q.get('lat')), lon = Number(q.get('lon'));
  if (!isFinite(lat) || !isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return Response.json({ error: 'Bad location' }, { status: 400 });
  const la = lat.toFixed(3), lo = lon.toFixed(3), unit = q.get('unit') === 'C' ? 'C' : 'F';
  let out = null;
  const inUS = lat > 18 && lat < 72 && lon > -170 && lon < -65;
  if (inUS && unit === 'F') { try { out = await nws(la, lo); } catch (e) { /* fall back */ } }
  if (!out) { try { out = await openMeteo(la, lo, unit); } catch (e) { /* nothing */ } }
  if (!out) return Response.json({ error: 'Weather is not available right now.' }, { status: 502 });
  return new Response(JSON.stringify(out), {
    headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=600', 'netlify-cdn-cache-control': 'public, durable, s-maxage=1200, stale-while-revalidate=600' },
  });
};

export const config = { path: '/api/weather' };
