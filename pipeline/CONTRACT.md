# Pipeline contract

The IRU server (`/server`) talks to the visual pipeline over plain HTTP. These two endpoints are the whole interface. The types live in [types.ts](types.ts), and the server imports them directly.

## `POST /jobs`

The server calls this once per video.

Request body (`CreateJobRequest`):

```json
{
  "proposalId": "p_ab12cd",
  "variantIndex": 0,
  "variantLabel": "Hook A · Cinematic",
  "hook": "You're doing deadlifts wrong. Here's the fix.",
  "style": "Cinematic",
  "format": { "platform": "TikTok", "aspectRatio": "9:16", "lengthSec": 30 },
  "shots": [
    { "description": "Side angle of a bad rep, lower back rounding", "onScreenText": "❌ This", "durationSec": 4 },
    { "description": "Same angle, correct rep, slow-mo lockout", "onScreenText": "✅ This", "durationSec": 6 }
  ],
  "caption": "Save this for leg day…",
  "creator": { "name": "Sam", "niche": "strength", "tone": "educational" }
}
```

Response `200` (`CreateJobResponse`):

```json
{ "jobId": "job_123" }
```

## `GET /jobs/:id`

The server checks this whenever the app polls a draft (about every 1.5 s) until the status is `done` or `failed`.

Response `200` (`JobStatusResponse`):

```json
{ "jobId": "job_123", "status": "rendering" }
{ "jobId": "job_123", "status": "done", "videoUrl": "https://…/job_123.mp4", "thumbnailUrl": "https://…/job_123.jpg" }
{ "jobId": "job_123", "status": "failed", "error": "Higgsfield timeout" }
```

`status` is one of `queued`, `rendering`, `done` or `failed`.

## Notes for the pipeline server

- `videoUrl` must be playable directly in a `<video>` tag (mp4 or webm).
- Editing the script in the app and rendering again sends a new `CreateJobRequest` and expects a new `jobId`.

## Connecting

The IRU server (`/server`) is the client of this contract. It builds one job per video from the creator's script ([server/src/render.ts](../server/src/render.ts)). Without a pipeline it falls back to a built-in mock. To use the real pipeline:

```bash
# server/.env
PIPELINE_URL=http://localhost:8000
```
