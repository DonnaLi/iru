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

With `PERSONA=on`, shot images come from fal's Nano Banana or your persona LoRA instead of `IMAGE_PROVIDER` (see below). Check fal's pricing page for current rates.

## Consistent persona (`PERSONA=on`)

By default each shot is a fresh text-to-image call, so the athlete's face changes between shots and between videos. With `PERSONA=on` (needs `FAL_KEY`), every video for a creator shows the same AI athlete:

1. **Base face.** The first job for a creator generates one reference portrait into `personas/<creator-slug>/face.jpg` and saves the athlete description in `persona.json`. To use a real person instead, replace `face.jpg` with their photo (with their consent) and edit the description.
2. **Nano Banana.** Each shot is made with `fal-ai/nano-banana/edit`, using the face as the reference image and the planner's prompt as the scene. The planner is given the persona's description so it doesn't invent a different person.
3. **LoRA (optional).** Run `npm run persona -- train "<creator name>" [niche]`. It makes 16 varied Nano Banana images of the persona, uploads them, trains `fal-ai/flux-lora-fast-training` and writes `loraUrl` and `triggerWord` into `persona.json`. From then on, shots use `fal-ai/flux-lora` with that LoRA. This is a one-time cost, and it's faster per image than Nano Banana.

`npm run persona -- face "<creator name>"` creates or shows the base face without rendering a video. The creator name must match the name in the app's Profile. Persona files are gitignored.

Label persona videos as AI-generated when they're posted, and don't present the persona as a real customer or trainer.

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

Point the app at it:

```bash
echo "VITE_PIPELINE_URL=http://localhost:8000" > ../app/.env.local
```

All config options are listed in [.env.example](.env.example).

## Known limits

- **Jobs are in memory.** If you restart the server, it forgets in-flight jobs. Files that are already rendered stay in `output/`.
- **No audio.** The videos are silent; music or a voiceover is a later step.
- **Emoji are removed** from the text overlays, because the font can't draw them.
- **Poses are approximate.** Cheap image models show the right exercise and equipment, but they often show the setup position rather than the hardest point of the rep, and subtle form faults (such as a slightly rounded back) aren't reliable.
- **The images are stills.** Motion comes from a slow zoom or pan on each shot. Real movement would need an image-to-video model, which costs about $0.05–0.50 per clip.
