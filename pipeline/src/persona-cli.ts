import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fal } from '@fal-ai/client';
import { zipSync } from 'fflate';
import { getPersona, nanoBananaEdit, slugify } from './persona.ts';

/**
 * Persona tools (needs FAL_KEY in pipeline/.env):
 *
 *   npm run persona -- face  "<creator name>" [niche]   create (or show) the base face
 *   npm run persona -- train "<creator name>" [niche]   build a dataset with Nano Banana and train a LoRA
 *
 * The creator name must match the one in the app's Profile, since personas are stored per creator.
 */

const [command, name, niche = 'fitness'] = process.argv.slice(2);
if (!['face', 'train'].includes(command) || !name) {
  console.log('Usage: npm run persona -- <face|train> "<creator name>" [niche]');
  process.exit(1);
}

const persona = await getPersona({ name, niche, tone: '' });
console.log(`Persona "${persona.slug}"\n  face: ${persona.facePath}\n  description: ${persona.description}`);
if (command === 'face') {
  console.log(persona.loraUrl ? `  LoRA: ${persona.loraUrl}` : '  No LoRA yet: shots use Nano Banana with the face as reference.');
  process.exit(0);
}

// Step 2: a varied dataset of the same person, made with Nano Banana from the base face.
const SCENES = [
  'Close-up portrait, smiling, outdoor park in daylight',
  'Head and shoulders, serious focused expression, dim gym with weights behind',
  'Three-quarter view portrait, laughing, bright modern studio',
  'Side profile portrait, natural window light',
  'Full body standing, arms crossed, commercial gym floor',
  'Full body mid-squat with a barbell on the back, gym',
  'Upper body, holding a water bottle, running track at sunset',
  'Full body walking toward the camera on a city street, casual athleisure',
  'Seated on a bench, resting between sets, looking to the side',
  'Close-up portrait, slight sweat, after a workout, outdoor',
  'Full body doing a plank on a yoga mat, home living room',
  'Upper body, holding dumbbells at shoulder height, gym mirror behind',
  'Head and shoulders, wearing a grey hoodie, coffee shop',
  'Full body stretching a hamstring, beach at morning',
  'Three-quarter view, tying shoes on a bench, locker room',
  'Close-up portrait, looking slightly up, overcast sky behind',
];

const dataDir = join(persona.dir, 'dataset');
await mkdir(dataDir, { recursive: true });
console.log(`\nGenerating ${SCENES.length} dataset images with Nano Banana…`);
const files: Record<string, Uint8Array> = {};
await Promise.all(
  SCENES.map(async (scene, i) => {
    const prompt = `${scene}. Photorealistic photo, natural skin texture, no text.`;
    const bytes = await nanoBananaEdit(persona, prompt, i % 2 ? '1:1' : '9:16', 1000 + i);
    const file = `img-${String(i).padStart(2, '0')}.jpg`;
    await writeFile(join(dataDir, file), bytes);
    files[file] = bytes;
    console.log(`  ✓ ${file}: ${scene}`);
  }),
);
files['face.jpg'] = await readFile(persona.facePath);

// Step 3: train the LoRA.
fal.config({ credentials: process.env.FAL_KEY });
const triggerWord = `iru_${slugify(name).replace(/-/g, '_')}`;
console.log('\nUploading dataset…');
const zipUrl = await fal.storage.upload(new Blob([zipSync(files)], { type: 'application/zip' }));
console.log(`Training LoRA (trigger word "${triggerWord}"). This takes a few minutes…`);
const result = await fal.subscribe('fal-ai/flux-lora-fast-training', {
  input: { images_data_url: zipUrl, trigger_word: triggerWord, steps: Number(process.env.PERSONA_LORA_STEPS ?? 1000) },
  logs: true,
  onQueueUpdate: (u) => {
    if (u.status === 'IN_QUEUE') console.log(`  queued (position ${u.queue_position ?? '?'})`);
    if (u.status === 'IN_PROGRESS') u.logs?.slice(-1).forEach((l) => console.log(`  ${l.message}`));
  },
});
const loraUrl = (result.data as { diffusers_lora_file?: { url: string } }).diffusers_lora_file?.url;
if (!loraUrl) throw new Error('Training finished without a LoRA file');

const metaPath = join(persona.dir, 'persona.json');
const meta = JSON.parse(await readFile(metaPath, 'utf8'));
await writeFile(metaPath, JSON.stringify({ ...meta, triggerWord, loraUrl }, null, 2));
console.log(`\nDone. ${metaPath} now points at the LoRA, so new videos for "${name}" use it.`);
