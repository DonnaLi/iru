# iru: ill rmbr u

IRU automates short-form video for fitness coaches. It turns the questions your clients keep asking into scripted, rendered, scheduled videos.

**Flow** (from the Figma file *UGC Platform for Coaches — UI*):
Home → New video (format, topic, who's on camera) → Script (hook / teach / call to action) → Post it (caption, booking link, platforms, time) → Scheduled

## Quick demo

Needs **Node 22.18 or later**.

```bash
npm run demo        # installs, builds the app, starts everything on http://localhost:8787
```

That's the whole demo. With no keys set it writes scripts from built-in templates and "renders" with a mock that returns a sample clip after about 6 seconds. Use **Reset demo data** in the Home menu (☰) to start over.

## Repo layout

| Folder | What it is |
|---|---|
| [app/](app/) | Mobile web app. Vite + TypeScript, no framework. Implements the Figma screens. |
| [server/](server/) | IRU API: client ideas, drafts, script writing, scheduling. Stores data in a JSON file and serves the built app. |
| [pipeline/](pipeline/) | Video renderer: AI stills per shot, stitched with ffmpeg. |

```
app  ──/api──▶  server  ──POST /jobs──▶  pipeline
```

The app only talks to the server. The server talks to the pipeline over the HTTP contract in [pipeline/CONTRACT.md](pipeline/CONTRACT.md). Shared API types live in [server/shared.ts](server/shared.ts).

## Development

Run each piece in its own terminal:

```bash
cd server && npm install && npm run dev     # API on :8787
cd app && npm install && npm run dev        # app on :5173 (proxies /api to :8787)
```

### Real renders

Start the pipeline (see [pipeline/README.md](pipeline/README.md), needs ffmpeg), then point the server at it:

```bash
cd pipeline && npm install && npm run dev                  # :8000
echo "PIPELINE_URL=http://localhost:8000" >> server/.env   # then restart the server
```

"Make video" now sends a job to the pipeline. The finished clip shows up on the Script and Post it screens.

### AI scripts

Add `POLLINATIONS_TOKEN=sk_...` (free from https://enter.pollinations.ai) to `server/.env`. The server then writes scripts with an LLM, including three alternative hooks for **New hook**. Any OpenAI-compatible endpoint works; see [server/.env.example](server/.env.example).

## App structure

```
app/src/
├── main.ts          hash router: #/ · #/create · #/script/:id · #/publish/:id · #/done/:id
├── api.ts           client for server/
├── ui.ts            shared bits: icons, top bar, glow backgrounds, video tile, toast
├── format.ts        "Today, 6:00 PM" style labels
├── style.css        Figma tokens and layout
└── views/           home, create, script, publish, done
app/public/figma/    icons and background glows exported from the Figma file
```

## Prototype limits

- One creator, no login. Data is a JSON file (`server/data/db.json`).
- No social accounts are connected yet. Scheduled posts are marked as posted when their time passes, but nothing is actually published.
- Client ideas are seeded. `POST /api/ideas {"question": "..."}` logs a new client question (or bumps its count). That's the hook for the text-message side of IRU.
- The AI twin, AI host and voice choices are saved and sent to the pipeline as the presenter style, but there's no face or voice cloning yet. Videos have no audio.
