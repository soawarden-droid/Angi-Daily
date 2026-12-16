# Angi — Daily World in Simple English

Live mobile web app: world news, AI, technology, science, medical, money, culture, novel, and self-improvement.

## How it works
- `/api/feed` fetches public RSS sources every request, with 5-minute edge cache.
- The phone app auto-refreshes live stories every 5 minutes.
- `data/daily.json` holds the daily reading edition: Novel, Science, Medical, Improvement.
- PWA install, saved stories, search, category filters, simple-meaning reader.
- Original source link on every live story. Medical is education, not advice.

## Daily edition rule
Update `data/daily.json` every day with a new novel, science topic, medical topic, and self-improvement book/lesson in most simple English. Never repeat. Novel = story only. Science/Medical/Improvement = benefit, honest limit, concrete use.

## Deploy
Static site + one Vercel serverless function. No build command, no API key.
