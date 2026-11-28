# Pipeline contract

The dashboard (`/app`) talks to the visual pipeline over plain HTTP. These two endpoints are the whole interface. The types live in [types.ts](types.ts), and the app imports them directly.

## `POST /jobs`

The app calls this once per video variant. If a proposal asks for 3 variants, the app sends 3 requests.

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

The app polls this about every 1.5 s until the status is `done` or `failed`.

Response `200` (`JobStatusResponse`):

```json
{ "jobId": "job_123", "status": "rendering" }
{ "jobId": "job_123", "status": "done", "videoUrl": "https://…/job_123.mp4", "thumbnailUrl": "https://…/job_123.jpg" }
{ "jobId": "job_123", "status": "failed", "error": "Higgsfield timeout" }
```

`status` is one of `queued`, `rendering`, `done` or `failed`.

## Notes for the pipeline server

- Enable CORS for the app's dev origin (`http://localhost:5173`).
- `videoUrl` must be playable directly in a `<video>` tag (mp4 or webm).
- **Regenerate** in the app sends the same `CreateJobRequest` again and expects a new `jobId`.

## Connecting the app

Without any configuration, the app uses a built-in mock (`app/src/pipeline/mock.ts`). To point it at a real pipeline:

```bash
# app/.env.local
VITE_PIPELINE_URL=http://localhost:8000
```
