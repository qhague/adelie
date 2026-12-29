# Petal Planner

A cute pink-and-white, flowery planner that runs entirely as a static site on
GitHub Pages. You sign in with a GitHub token, and your data is stored as a
small JSON "database" in a private GitHub repo. It can also sync two-way with
Google Calendar.

- **Live site:** https://qhague.github.io/adelie/
- **Data store:** private repo `qhague/adelie-data`, file `data/planner.json`

## Pages

- `index.html` - Home dashboard (today summary, next countdowns, stats, Google Calendar panel)
- `planner.html` - Planner with **Day / Week / Month** views and per-day task counts
- `countdowns.html` - Countdowns to important dates (exams, events) with days-remaining

## How it works

GitHub Pages only serves static files, so there is no backend server. The
browser talks directly to the GitHub REST API:

- Your token is kept only in this browser and is sent only to `api.github.com`.
- Tasks and countdowns are read from and written to `data/planner.json` using
  the GitHub Contents API. Every change is a real git commit.

### Data format

```json
{
  "days": {
    "2026-12-28": [
      { "id": "t1", "text": "Buy milk", "done": false }
    ]
  },
  "countdowns": [
    { "id": "c1", "title": "Calc Final", "date": "2027-05-01", "emoji": "\u2691" }
  ]
}
```

## Creating a GitHub token

Use a **fine-grained personal access token** scoped to just the data repo:

1. GitHub -> Settings -> Developer settings -> Fine-grained personal access
   tokens -> Generate new token.
2. Repository access: Only select repositories -> `adelie-data`.
3. Permissions: Contents = Read and write, Metadata = Read-only.
4. Generate, copy, and paste it into the planner's sign-in screen.

Paste the token into the site only. Never paste it into a chat or commit it.

## Google Calendar two-way sync (optional)

Sync runs fully in the browser via Google Identity Services (no server, no
client secret). To enable it you create a free Google OAuth Client ID:

1. Go to the [Google Cloud Console](https://console.cloud.google.com/), create
   a project (or pick one).
2. APIs & Services -> **Enable APIs** -> enable **Google Calendar API**.
3. APIs & Services -> **OAuth consent screen**: configure it (External), and
   add your Google account under **Test users**.
4. APIs & Services -> **Credentials** -> Create credentials -> **OAuth client ID**:
   - Application type: **Web application**
   - **Authorized JavaScript origins:** `https://qhague.github.io`
     (and `http://localhost:8000` if testing locally)
5. Copy the **Client ID** (looks like `...apps.googleusercontent.com`) into
   [`js/config.js`](js/config.js) under `gcal.clientId`, then commit.

Then open the Home page, click **Connect** in the Google Calendar panel, and
use **Sync now**. Tasks and countdowns become all-day events tagged so the app
only ever touches events it created.

## Project structure

```
index.html / planner.html / countdowns.html   Pages
css/styles.css          Pink/white flower theme
js/config.js            Owner, data repo, Google client ID
js/github-store.js      Token auth + Contents API load/save
js/common.js            Shared auth boot, nav, dates, counts, saving
js/gcal.js              Two-way Google Calendar sync
js/home.js / planner.js / countdowns-page.js   Per-page logic
```

## Local preview

```bash
python3 -m http.server 8000
# then open http://localhost:8000/
```
