# SpamScope Chrome Extension

Hides or flags spam comments and replies on YouTube and Instagram before they enter your feed.

## How it works

1. Content scripts (`src/content/youtube`, `src/content/instagram`) watch the
   comments DOM via `MutationObserver` and extract every new comment into a
   stable `{id, text, username}` payload.
2. The payloads are debounced and batched in the content script, then handed
   to the background service worker.
3. The background worker calls `POST /api/extension/classify` on the SpamScope
   backend (which internally reuses the Hugging Face spam model used by the
   main app, with a heuristic fallback).
4. Based on the returned score the UI either:
   - **hides** the comment (score ≥ 0.80) behind a clickable "Hidden by
     SpamScope" placeholder,
   - **blurs and flags** it (0.45 ≤ score < 0.80) with a "may be spam" banner
     and a one-click reveal, or
   - **leaves it alone** (score < 0.45).
5. An LRU cache in both the content script and background worker avoids
   re-classifying comments that re-render on scroll / SPA navigation.

## Project layout

```
extension/
├── manifest.config.ts                   # MV3 manifest (via @crxjs)
├── vite.config.ts
├── src/
│   ├── background/service-worker.ts     # Batches + calls backend, caches verdicts
│   ├── content/
│   │   ├── shared/                      # Classifier queue, UI, scanner, styles
│   │   ├── youtube/index.ts             # YouTube DOM adapter
│   │   └── instagram/index.ts           # Instagram DOM adapter
│   ├── popup/                           # Popup UI (toggle, stats, backend URL)
│   └── shared/                          # Types, settings, stats (used by all surfaces)
└── public/icons/                        # Placeholder icons — swap before publish
```

## Build

```bash
npm install
npm run build            # outputs to dist/
npm run typecheck        # strict TS check
npm run dev              # HMR for popup / content scripts
```

## Load in Chrome

1. Run `npm run build`.
2. Open `chrome://extensions`, turn on **Developer mode**.
3. Click **Load unpacked** and pick the `dist/` folder.
4. Open the SpamScope popup from the toolbar and set **Backend** to your
   running API (default `http://localhost:5001`).
5. Start the backend (`cd ../back && npm run dev`).
6. Open a YouTube video or Instagram post — spam comments should disappear and
   suspicious ones should show a warning banner within a second of rendering.

## Backend contract

```
POST <backendUrl>/api/extension/classify
Content-Type: application/json

{
  "comments": [
    { "id": "yt:user:abc:first 80 chars of text", "text": "...", "username": "user" }
  ]
}

200 OK
{
  "results": [
    { "id": "yt:user:abc:...", "label": "spam" | "maybe-spam" | "clean",
      "confidence": 0.93, "reason": "High spam confidence (0.93)." }
  ]
}
```

The backend accepts up to 50 comments per request and allows any
`chrome-extension://*` origin.
