const SOURCES = [
  { name: 'Al Jazeera', category: 'World', url: 'https://www.aljazeera.com/xml/rss/all.xml' },
  { name: 'NPR', category: 'World', url: 'https://feeds.npr.org/1001/rss.xml' },
  { name: 'OpenAI', category: 'AI', url: 'https://openai.com/news/rss.xml' },
  { name: 'Google AI', category: 'AI', url: 'https://blog.google/technology/ai/rss/' },
  { name: 'MIT News', category: 'AI', url: 'https://news.mit.edu/rss/topic/artificial-intelligence2' },
  { name: 'TechCrunch', category: 'Technology', url: 'https://techcrunch.com/feed/' },
  { name: 'WIRED', category: 'Technology', url: 'https://www.wired.com/feed/rss' },
  { name: 'Ars Technica', category: 'Technology', url: 'https://feeds.arstechnica.com/arstechnica/index' },
  { name: 'Nature', category: 'Science', url: 'https://www.nature.com/nature.rss' },
  { name: 'ScienceDaily', category: 'Science', url: 'https://www.sciencedaily.com/rss/top/science.xml' },
  { name: 'Phys.org', category: 'Science', url: 'https://phys.org/rss-feed/' },
  { name: 'NPR Health', category: 'Medical', url: 'https://feeds.npr.org/1128/rss.xml' },
  { name: 'NPR Business', category: 'Money', url: 'https://feeds.npr.org/1006/rss.xml' },
  { name: 'NPR Culture', category: 'Culture', url: 'https://feeds.npr.org/1048/rss.xml' }
];

const CATEGORY_MEANING = {
  World: 'This can change safety, travel, prices, or daily life in some places.',
  AI: 'This can change tools people use for work, study, coding, and business.',
  Technology: 'This can change phones, apps, computers, or online safety.',
  Science: 'This helps us understand Earth, space, animals, or how life works.',
  Medical: 'This may help people protect health. It is news, not medical advice.',
  Money: 'This can change jobs, prices, business, or the cost of living.',
  Culture: 'This shows what people are making, reading, watching, and feeling.'
};

function decode(value = '') {
  return value
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/\s+/g, ' ').trim();
}

function tag(block, names) {
  for (const name of names) {
    const match = block.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${name}>`, 'i'));
    if (match) return decode(match[1]);
  }
  return '';
}

function attr(block, pattern) {
  const match = block.match(pattern);
  return match ? decode(match[1]) : '';
}

function firstSentence(text) {
  const clean = decode(text);
  if (!clean) return '';
  const match = clean.match(/^.{30,260}?[.!?](?:\s|$)/);
  return (match ? match[0] : clean.slice(0, 240)).trim();
}

function normalizeImage(raw='') {
  let image = decode(raw).replace(/&amp;/g,'&');
  if (!image.startsWith('http')) return '';
  if (/tracking|pixel|spacer|1x1/i.test(image)) return '';
  // NPR serves huge originals (1920-6000px) that time out on slow mobile data.
  image = image.replace(/crop\/\d+x\d+\+\d+\+\d+\/resize\/\d+x\d+!/, 'crop/1200x675+0+0/resize/800x450!');
  image = image.replace(/quality\/\d+/, 'quality/70');
  // WIRED master images are also very large; ask CDN for a phone-size copy.
  image = image.replace('/master/pass/', '/w_800,c_limit/');
  return '/api/img?url=' + encodeURIComponent(image);
}

function parseFeed(xml, source) {
  const blocks = xml.match(/<(?:item|entry)\b[\s\S]*?<\/(?:item|entry)>/gi) || [];
  return blocks.slice(0, 14).map((block) => {
    const title = tag(block, ['title']);
    let url = tag(block, ['link']);
    if (!url || !url.startsWith('http')) {
      url = attr(block, /<link[^>]+href=["']([^"']+)["']/i);
    }
    const summary = firstSentence(tag(block, ['description', 'summary', 'content:encoded', 'content']));
    const publishedRaw = tag(block, ['pubDate', 'published', 'updated', 'dc:date']);
    const published = Date.parse(publishedRaw);
    const image = attr(block, /<(?:media:content|media:thumbnail|enclosure)[^>]+url=["']([^"']+)["']/i)
      || attr(block, /<img[^>]+src=["']([^"']+)["']/i);
    return {
      id: Buffer.from(`${source.name}|${url || title}`).toString('base64url').slice(0, 24),
      title,
      summary: summary || 'Open the source to read the full story.',
      simple: summary || 'A new story was published. Open it to see the full details.',
      why: CATEGORY_MEANING[source.category],
      source: source.name,
      category: source.category,
      url,
      image: normalizeImage(image),
      publishedAt: Number.isFinite(published) ? new Date(published).toISOString() : new Date().toISOString()
    };
  }).filter((item) => item.title && item.url.startsWith('http')
    && !/\b(promo code|coupon|discount code|% off|best deals?|gift guide)\b/i.test(item.title));
}

async function ogImage(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4500);
  try {
    const r = await fetch(url, { signal: controller.signal, headers: { 'user-agent': 'Mozilla/5.0 Angi-Daily/1.0' } });
    if (!r.ok) return '';
    const html = (await r.text()).slice(0, 250000);
    const m = html.match(/<meta[^>]+(?:property|name)=["'](?:og:image|twitter:image)["'][^>]+content=["']([^"']+)["']/i)
      || html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["'](?:og:image|twitter:image)["']/i);
    return m ? normalizeImage(m[1]) : '';
  } catch { return ''; } finally { clearTimeout(timer); }
}

async function fillMissingImages(items) {
  const missing = items.filter((i) => !i.image).slice(0, 36);
  let next = 0;
  async function worker() {
    while (next < missing.length) {
      const item = missing[next++];
      item.image = await ogImage(item.url);
    }
  }
  await Promise.all(Array.from({ length: 8 }, worker));
  return items;
}

async function fetchSource(source) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9000);
  try {
    const response = await fetch(source.url, {
      signal: controller.signal,
      headers: { 'user-agent': 'Angi-Daily/1.0' }
    });
    if (!response.ok) return { source: source.name, ok: false, items: [] };
    const xml = await response.text();
    return { source: source.name, ok: true, items: parseFeed(xml, source) };
  } catch {
    return { source: source.name, ok: false, items: [] };
  } finally {
    clearTimeout(timer);
  }
}

export default async function handler(req, res) {
  const requested = String(req.query.category || 'All');
  const sources = requested === 'All' ? SOURCES : SOURCES.filter((s) => s.category === requested);
  const results = await Promise.all(sources.map(fetchSource));
  const seen = new Set();
  const sorted = results.flatMap((r) => r.items)
    .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt))
    .filter((item) => {
      const key = item.title.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  // Mix categories at the top so one fast source cannot fill the whole first screen.
  const buckets = new Map();
  for (const item of sorted) {
    if (!buckets.has(item.category)) buckets.set(item.category, []);
    buckets.get(item.category).push(item);
  }
  const order = ['World', 'AI', 'Technology', 'Science', 'Medical', 'Money', 'Culture'];
  const items = [];
  while (items.length < Math.min(90, sorted.length)) {
    let added = false;
    for (const category of order) {
      const bucket = buckets.get(category);
      if (bucket?.length) { items.push(bucket.shift()); added = true; }
      if (items.length >= 90) break;
    }
    if (!added) break;
  }

  await fillMissingImages(items);
  res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=900');
  res.status(200).json({
    app: 'Angi',
    category: requested,
    updatedAt: new Date().toISOString(),
    sourcesOk: results.filter((r) => r.ok).map((r) => r.source),
    sourcesFailed: results.filter((r) => !r.ok).map((r) => r.source),
    count: items.length,
    items
  });
}
