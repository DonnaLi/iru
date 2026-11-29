# IRU server

The API behind the app. Node, no runtime dependencies (runs TypeScript directly). Data lives in `data/db.json` and is seeded with demo content on first request.

```bash
npm install          # dev tooling only (typecheck)
npm run dev          # http://localhost:8787
```

If `../app/dist` exists, the server also serves the app, so one process is the whole demo.

## Config (`.env`, all optional)

| Variable | Default | What it does |
|---|---|---|
| `PIPELINE_URL` | unset → mock | Visual pipeline base URL. Unset: renders are mocked (sample clip after ~6 s). |
| `POLLINATIONS_TOKEN` / `SCRIPT_LLM_KEY` | unset → templates | Turns on LLM script writing. |
| `SCRIPT_LLM_URL`, `SCRIPT_LLM_MODEL` | Pollinations, `openai` | Any OpenAI-compatible chat endpoint. |
| `CREATOR_NAME` | `Donna` | Name in "Hi, ___." |
| `PORT` | `8787` | |
| `DATA_FILE` | `./data/db.json` | |

## API

Types are in [shared.ts](shared.ts).

| Method | Path | Does |
|---|---|---|
| GET | `/api/state?tz=<offset>` | Creator, client ideas (most asked first), upcoming scheduled posts. `tz` is `Date.getTimezoneOffset()`, used to seed demo times. |
| POST | `/api/ideas` `{question}` | Log a client question; repeats bump its count. |
| POST | `/api/drafts` `{format, topic, presenter, ideaId?, tzOffset?}` | Write a script and suggest a posting time. |
| GET | `/api/drafts/:id` | Draft, with a fresh render status. |
| PATCH | `/api/drafts/:id` | Update `voice`, `script`, `caption`, `link`, `platforms`, `scheduledAt`. Editing the script resets the render. |
| POST | `/api/drafts/:id/hook` | Swap in the next alternative hook. |
| POST | `/api/drafts/:id/render` | Start a render (pipeline or mock). Safe to call twice. |
| POST | `/api/drafts/:id/schedule` `{scheduledAt?}` | Schedule the post. Starts a render if there isn't one. |
| POST | `/api/reset` | Wipe and re-seed on the next request. |

## How the pieces map

- **Script** ([src/scripts.ts](src/scripts.ts)): an LLM, or hand-written scripts for common topics (deadlift, soreness, protein, squat warm-up, rest days, plateaus), then per-format templates.
- **Timings**: estimated from speaking pace, plus demo time per teaching point ([shared.ts](shared.ts) `timings`).
- **Best time** ([src/schedule.ts](src/schedule.ts)): next free slot at 6 PM, 7:30 AM or noon in the creator's timezone, at least 30 min out.
- **Render** ([src/render.ts](src/render.ts)): builds a pipeline `CreateJobRequest`: a hook shot, up to 3 teaching shots and a CTA shot.
