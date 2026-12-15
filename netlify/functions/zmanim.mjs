// Looks up a US zip code (via Hebcal) and returns its location so the page can calculate zmanim.
// Locations don't change, so the CDN keeps each zip for 30 days.
export default async (req) => {
  const zip = new URL(req.url).searchParams.get('zip') || '';
  if (!/^\d{5}$/.test(zip)) return Response.json({ error: 'Please enter a 5-digit US zip code.' }, { status: 400 });
  try {
    const today = new Date().toISOString().slice(0, 10);
    const r = await fetch(`https://www.hebcal.com/zmanim?cfg=json&zip=${zip}&date=${today}`, { headers: { 'user-agent': 'Shmoozly/1.0 (+https://shmoozly.com)' } });
    const j = await r.json();
    const l = j.location;
    if (!l || l.latitude == null) return Response.json({ error: 'We could not find that zip code.' }, { status: 404 });
    return new Response(JSON.stringify({ name: l.title || `${l.city || ''} ${l.zip || zip}`.trim(), lat: l.latitude, lon: l.longitude, tz: l.tzid, il: false }), {
      headers: { 'content-type': 'application/json', 'netlify-cdn-cache-control': 'public, durable, s-maxage=2592000' },
    });
  } catch (e) {
    return Response.json({ error: 'Zip lookup is not available right now.' }, { status: 502 });
  }
};

export const config = { path: '/api/zmanim' };
