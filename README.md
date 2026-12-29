# Petal Planner

A cute pink-and-white daily planner that runs entirely as a static site on
GitHub Pages. You sign in with a GitHub token, and your tasks are stored as a
small JSON "database" in a private GitHub repo.

- **Live site:** https://qhague.github.io/adelie/
- **Data store:** private repo `qhague/adelie-data`, file `data/planner.json`

## How it works

GitHub Pages can only serve static files, so there is no backend server. The
browser talks directly to the GitHub REST API:

- Your token is kept only in this browser's `localStorage` and is sent only to
  `api.github.com`. It is never committed or sent anywhere else.
- Tasks are read from and written to `data/planner.json` in the private data
  repo using the GitHub Contents API. Every change is a real git commit.

## Creating a token

Use a **fine-grained personal access token** scoped to just the data repo:

1. GitHub &rarr; **Settings** &rarr; **Developer settings** &rarr;
   **Fine-grained personal access tokens** &rarr; **Generate new token**.
2. **Repository access:** Only select repositories &rarr; `adelie-data`.
3. **Permissions:**
   - **Contents:** Read and write
   - **Metadata:** Read-only (added automatically)
4. Generate the token, copy it, and paste it into the planner's sign-in screen.

Paste the token into the site only. Never paste it into a chat or commit it.

## Data format

```json
{
  "days": {
    "2026-12-28": [
      { "id": "t1", "text": "Buy milk", "done": false }
    ]
  }
}
```

## Project structure

```
index.html          Login screen + planner shell
css/styles.css      Pink/white theme
js/config.js        Owner, data repo, branch, file path
js/github-store.js  Token auth + Contents API load/save
js/app.js           Day navigation + task actions
```

## Local preview

```bash
python3 -m http.server 8000
# then open http://localhost:8000/
```
