# Shmoozly

The frum world's headlines and favorite sites on one front page. Every 20 minutes, GitHub collects the newest stories from each site's RSS feed and republishes the site. Hosting is free on GitHub Pages.

## What's in this folder

| File | What it does |
|---|---|
| `index.html`, `assets/` | The website (design, carousel, ticker, search, ad spaces) |
| `config/sources.json` | The list of every site, its section, and whether to pull its headlines |
| `scripts/fetch-feeds.mjs` | The program that collects headlines and writes `data/headlines.json` |
| `.github/workflows/update.yml` | Tells GitHub to run that program every 20 minutes and publish the site |

---

## Setup (about 15 minutes, no coding)

### 1. Make a GitHub account
Go to **github.com** and sign up (free).

### 2. Create the repository
1. Click **+** (top right) → **New repository**.
2. Name it `shmoozly`.
3. Choose **Public** (free GitHub Pages needs a public repository).
4. Click **Create repository**.

### 3. Upload the files
1. On the new repository page, click **uploading an existing file**.
2. Unzip `shmoozly.zip` on your computer, open the `shmoozly` folder, select **everything inside it**, and drag it onto the GitHub page.
3. Click **Commit changes**.

**Important: the `.github` folder is hidden on most computers**, so it often doesn't get uploaded. Check that your repository shows a `.github` folder. If it doesn't:
1. Click **Add file → Create new file**.
2. In the name box type exactly: `.github/workflows/update.yml`
3. Open `update.yml` from the zip in Notepad or TextEdit, copy everything, and paste it into GitHub.
4. Click **Commit changes**.

(On a Mac you can show hidden files in Finder with **Cmd + Shift + .**)

### 4. Turn on GitHub Pages
1. In the repository, go to **Settings → Pages**.
2. Under **Build and deployment → Source**, choose **GitHub Actions**.

### 5. Run it the first time
1. Go to the **Actions** tab. If GitHub asks, click to enable workflows.
2. Click **Update headlines and publish site** on the left → **Run workflow** → **Run workflow**.
3. Wait 1–3 minutes until it shows a green check.

Your site is now live at:
**`https://YOUR-USERNAME.github.io/shmoozly/`**

From now on it updates by itself every 20 minutes. Open pages also check for new stories every 5 minutes and show a red "new stories" button.

---

## Checking which sites are sending headlines

Open the latest run in the **Actions** tab → **build** → **Collect headlines**. Each site shows:

```
OK   Yeshiva World News       25 stories  https://www.theyeshivaworld.com/feed/
FAIL Some Site                No working RSS feed found
```

You can also open `https://YOUR-USERNAME.github.io/shmoozly/data/headlines.json` and look at the `sources` list.

The program finds each site's feed automatically. Some sites block automated readers or have no feed. If a site keeps failing:
- **If you know its feed address**, edit `config/sources.json` on GitHub (click the file → pencil icon) and add a `feeds` line:
  ```json
  { "name": "Hamodia", "url": "https://hamodia.com", "cats": ["news"], "desc": "...", "feed": true,
    "feeds": ["https://hamodia.com/feed/"] },
  ```
- **To stop trying**, change `"feed": true` to `"feed": false`. The site still appears in the directory.

If a site fails on one run, its stories from the previous run are kept, so nothing disappears suddenly.

## Adding or removing a site
Edit `config/sources.json`. Each site looks like this:
```json
{ "name": "Site Name", "url": "https://example.com", "cats": ["news"], "desc": "Short description", "feed": true }
```
Section ids: `news`, `torah`, `deals`, `travel`, `music`, `inspiration`, `kosher`. Commit the change, and the site republishes within a few minutes.

---

## Your own domain (shmoozly.com)
1. Buy the domain from a registrar (Cloudflare, Namecheap, Porkbun, etc.), usually about $10–20 a year.
2. In GitHub: **Settings → Pages → Custom domain**, enter `shmoozly.com`, and save.
3. Add a file named `CNAME` (no extension) to the repository containing just: `shmoozly.com`
4. At your registrar, add the DNS records GitHub shows you (four `A` records for the bare domain, and a `CNAME` for `www` pointing to `YOUR-USERNAME.github.io`).
5. Back in **Settings → Pages**, tick **Enforce HTTPS** once it becomes available.

## Turning on real ads
Every ad space is a box marked `class="ad"` in `index.html` or `assets/app.js`, with a `data-ad-slot` name:

| Slot | Size | Where |
|---|---|---|
| `leaderboard` | 970×90 | Top of the page |
| `sidebar-1`, `sidebar-2` | 300×250 | Right column |
| `infeed-2`, `infeed-4`, `infeed-6` | 728×90 | Between sections (in `assets/app.js`) |
| `footer` | 970×90 | Above the footer |

**Google AdSense:** apply at adsense.google.com once you have your own domain. After approval:
1. Paste Google's `<script>` into `index.html` where the comment says *Google AdSense*.
2. Replace the inside of each ad box with the ad unit code Google gives you.
3. Add the `ads.txt` file Google gives you to the main folder of the repository. The workflow publishes it automatically.

**Selling ads directly** to local businesses: replace the inside of an ad box with their image and link, e.g.
`<a href="https://their-site.com"><img src="assets/ads/their-banner.jpg" alt="Their Business"></a>`

## Things to know
- **Timing:** GitHub sometimes runs scheduled jobs a few minutes late when it's busy.
- **60-day rule:** GitHub pauses scheduled jobs in public repositories after 60 days with no changes to the repository. GitHub emails you first; click the link to re-enable, or make any small edit to keep it active.
- **Publishers:** Shmoozly shows each story's headline, a short excerpt, and the photo from the publisher's feed, and links readers to the original site. Photos load directly from the publisher's site. If any publisher asks to be removed, set its `"feed"` to `false`.
- **Contact email:** the footer shows `hello@shmoozly.com (sample)`. Change it in `index.html`.

## Testing on your own computer (optional)
With Node.js 20+ installed:
```
npm install
OUT_DIR=data node scripts/fetch-feeds.mjs
npx serve .
```
Then open the address it prints.
