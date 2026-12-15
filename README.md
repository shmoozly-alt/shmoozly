# Shmoozly News

The hottest frum headlines, the newest Jewish podcast episodes and the best DansDeals, refreshed every 5 minutes.

## What's in this folder
- `index.html`: the website (Home, News, Israel, Community, Podcasts, Deals tabs).
- `netlify/functions/feeds.mjs`: reads every RSS feed on Netlify's servers and returns one bundle at `/api/feeds`. Netlify caches it for 5 minutes.
- `netlify/functions/zmanim.mjs`: turns a visitor's zip code into a location for personalized zmanim (at `/api/zmanim`).
- `netlify/functions/weather.mjs`: the weather strip under the ticker (at `/api/weather`). Uses the National Weather Service for US locations and Open-Meteo elsewhere; no keys needed.
- `netlify.toml`: tells Netlify where the site and the function are.

## Put it online (the feed reader needs one of these two ways; drag-and-drop alone won't run it)

### Option A: Netlify CLI (about 5 minutes)
1. Install Node.js from nodejs.org.
2. Open a terminal in this folder and run:
   - `npm install -g netlify-cli`
   - `netlify login`
   - `netlify deploy --prod`
3. Pick your existing Shmoozly site (or create one). Done.

### Option B: GitHub
1. Upload this folder to a new GitHub repository.
2. In Netlify: Add new site > Import an existing project > pick the repository > Deploy.
   Every change you push updates the site automatically.

## Changing sources
Edit the `NEWS` and `PODS` lists at the top of `netlify/functions/feeds.mjs`.
