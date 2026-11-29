# iru: ill rmbr u

IRU automates UGC video creation for fitness and activity creators.

**Prototype flow:** Profile → Video ideas → Proposal (edit, then approve) → Generate several videos → Library

## Repo layout

| Folder | Owner | What it is |
|---|---|---|
| [app/](app/) | Dashboard team | Vite + TypeScript dashboard (no framework) |
| [pipeline/](pipeline/) | Pipeline owner | Node server that renders videos: AI images per shot, stitched with ffmpeg |

The two folders are connected only by the HTTP contract in [pipeline/CONTRACT.md](pipeline/CONTRACT.md). The types are in [pipeline/types.ts](pipeline/types.ts), and the app imports them directly, so there's only one copy.

## Setup

### Prerequisites

- **Node 23.6 or later.** The pipeline runs TypeScript directly, with no build step.
- **ffmpeg**, for stitching the videos: `brew install ffmpeg` on macOS.
- **A Pollinations API key.** This is optional but recommended. Get a free `sk_…` key at https://enter.pollinations.ai. Without it, image generation is limited to 1 image every 45 s and the images are watermarked.

### 1. Start the pipeline

```bash
cd pipeline
npm install
cp .env.example .env       # then add POLLINATIONS_TOKEN=sk_...
npm run dev                # http://localhost:8000
```

Check that it's ready: `curl localhost:8000/health` should return `"ok":true`. If it returns `"ffmpeg":"missing"`, ffmpeg isn't installed or isn't on your PATH.

### 2. Start the app

```bash
echo "VITE_PIPELINE_URL=http://localhost:8000" > app/.env.local
cd app
npm install
npm run dev                # http://localhost:5173
```

Approve a proposal in the app. Each variant then shows up in the Library about 10 seconds later.

If you skip `app/.env.local`, the app uses a built-in **mock pipeline** instead: it pretends to render for about 7 seconds and then returns a sample clip. That's useful for UI work when the pipeline isn't running.

### How videos are made

First, a free LLM call rewrites each shot so its image shows a specific exercise, and writes a short coaching instruction for its on-screen text. Then the pipeline generates one still image per shot. It then stitches the images into the full-length video locally with ffmpeg, adding slow zoom and pan motion, the hook and on-screen text, and crossfades between shots. There are no paid video-model calls. A video costs only its images, which are free on Pollinations or about $0.003 each on fal.

To keep the same AI athlete in every video, set `PERSONA=on` (see [pipeline/README.md](pipeline/README.md#consistent-persona-personaon)). To change the image provider, set `IMAGE_PROVIDER` in `pipeline/.env` to `pollinations`, `fal` or `higgsfield`. The other config options and known limits are in [pipeline/README.md](pipeline/README.md).

## App structure

```
app/src/
├── main.ts            hash router + nav
├── types.ts           Profile, Proposal, Video
├── store.ts           localStorage state (swap for an API later)
├── generator.ts       rule-based idea/proposal templates (swap for an LLM later)
├── generate.ts        variant planning, job submission, polling
├── pipeline/
│   ├── client.ts      HTTP client for the pipeline contract
│   └── mock.ts        fake pipeline used when VITE_PIPELINE_URL is unset
└── views/             profile, ideas, proposal, library
```

## Prototype limits

Data is stored in the browser only. There's no login, social media connection or AI script writing yet. The pipeline keeps job status in memory, so restarting it loses any renders in progress. Finished videos stay in `pipeline/output/`. The videos have no audio yet.
