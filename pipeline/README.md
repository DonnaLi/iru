# IRU visual pipeline

Turns an approved video proposal into rendered videos. It serves the two endpoints in [CONTRACT.md](CONTRACT.md); the shared types are in [types.ts](types.ts).

## How a job renders

It makes no video-model calls. Each `POST /jobs` (one video variant):

1. **Plans the shots with an LLM** ([planner.ts](src/planner.ts)). The proposal's shots are camera directions such as "Close-up on the problem area" or "Exercise 2, quick cuts", and image models turn those into random close-ups. One call per video rewrites each shot into an image prompt that shows a named exercise, done by the same athlete in every shot. It also writes an on-screen headline and a short coaching instruction for each shot. This uses Pollinations' free text model with your `POLLINATIONS_TOKEN`. If the call fails, simple rules take over.
2. **Generates one still image per shot** with a cheap or free text-to-image model, at the proposal's aspect ratio. Every shot in a variant uses the same style keywords and seed so they look consistent.
3. **Stitches the images locally with ffmpeg** into the full-length video. Each shot gets a slow push-in, pull-out or drift. The hook is drawn at the top of shot 1, each shot's headline (yellow) and coaching instruction (white) sit in the lower third, and shots crossfade. Shot durations come from the proposal.

The mp4 and the first-shot thumbnail are saved to `output/` and served by this server at `/files/…`, so the URLs don't expire.

**Cost per video = number of shots × image price.** Planning and stitching are free.

| `IMAGE_PROVIDER` | Price per image | Notes |
|---|---|---|
| `pollinations` (default) | free | Without a key: 1 image every 45 s per IP (a 5-shot video takes about 4 min) and a watermark. With `POLLINATIONS_TOKEN` (an `sk_…` key from enter.pollinations.ai): no watermark and about 10 s per video. |
| `fal` | ~$0.003 | FLUX.1 schnell. Needs `FAL_KEY`. Recommended for real output. |
| `higgsfield` | Higgsfield credits | SOUL V2. Needs `HF_API_KEY_ID` / `HF_API_KEY_SECRET`. |

## Voiceover

Off by default (silent video, as before). Set `ELEVENLABS_API_KEY` (from [elevenlabs.io](https://elevenlabs.io/app/home)) to narrate the hook and each shot's coaching cue with ElevenLabs text-to-speech, muxed onto the stitched video. `ELEVENLABS_VOICE_ID` picks the voice (defaults to the premade voice "Rachel"). If the narration runs longer than the video, it's cut to the video's length; if it's shorter, the video just finishes silent.

## Setup

Requires Node ≥ 23.6 (runs TypeScript directly, no build step) and ffmpeg.

```bash
brew install ffmpeg        # or set FFMPEG_PATH
cd pipeline
cp .env.example .env       # optional: pick a provider and add its key
npm install                # dev tooling only (typecheck)
npm run dev                # http://localhost:8000
curl localhost:8000/health # {"ok":true,"imageProvider":"pollinations","ffmpeg":"..."}
```

Point the IRU server at it:

```bash
echo "PIPELINE_URL=http://localhost:8000" >> ../server/.env
```

All config options are listed in [.env.example](.env.example).

## Known limits

- **Jobs are in memory.** If you restart the server, it forgets in-flight jobs. Files that are already rendered stay in `output/`.
- **No music.** Voiceover narration is supported (see above); background music is still a later step.
- **Emoji are removed** from the text overlays, because the font can't draw them.
- **Poses are approximate.** Cheap image models show the right exercise and equipment, but they often show the setup position rather than the hardest point of the rep, and subtle form faults (such as a slightly rounded back) aren't reliable.
- **The images are stills.** Motion comes from a slow zoom or pan on each shot. Real movement would need an image-to-video model, which costs about $0.05–0.50 per clip.
