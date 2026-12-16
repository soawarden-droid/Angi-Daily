export default async function handler(req, res) {
  const raw = String(req.query.url || '');
  let target;
  try { target = new URL(raw); } catch { return res.status(400).send('bad url'); }
  if (target.protocol !== 'https:') return res.status(400).send('https only');
  const host = target.hostname.toLowerCase();
  if (host === 'localhost' || /^\d+\.\d+\.\d+\.\d+$/.test(host) || host.endsWith('.local')) {
    return res.status(400).send('blocked host');
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const upstream = await fetch(target.toString(), {
      signal: controller.signal,
      headers: { 'user-agent': 'Mozilla/5.0 Angi-Daily/1.0', accept: 'image/avif,image/webp,image/*' }
    });
    if (!upstream.ok) return res.status(502).send('image fetch failed');
    const type = upstream.headers.get('content-type') || '';
    if (!type.startsWith('image/')) return res.status(502).send('not an image');
    const buf = Buffer.from(await upstream.arrayBuffer());
    if (buf.length > 4 * 1024 * 1024) return res.status(502).send('image too large');
    res.setHeader('Content-Type', type);
    res.setHeader('Cache-Control', 'public, s-maxage=86400, stale-while-revalidate=604800');
    return res.status(200).send(buf);
  } catch {
    return res.status(502).send('image fetch failed');
  } finally { clearTimeout(timer); }
}
