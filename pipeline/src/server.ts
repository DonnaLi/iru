import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { join } from 'node:path';
import type { CreateJobRequest } from '../types.ts';
import { PROVIDER } from './images.ts';
import { createJob, getJob, OUTPUT_DIR } from './jobs.ts';
import { PERSONA_ENABLED } from './persona.ts';
import { ffmpegPath } from './stitch.ts';

/** HTTP server for the contract in ../CONTRACT.md. */

const PORT = Number(process.env.PORT ?? 8000);
const ALLOWED_ORIGINS = (process.env.CORS_ORIGINS ?? 'http://localhost:5173').split(',').map((s) => s.trim());

function send(req: IncomingMessage, res: ServerResponse, status: number, body?: unknown) {
  const origin = req.headers.origin;
  if (origin && (ALLOWED_ORIGINS.includes('*') || ALLOWED_ORIGINS.includes(origin))) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  }
  if (body === undefined) return res.writeHead(status).end();
  res.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(body));
}

async function readJson(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 1_000_000) throw new Error('Body too large');
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

/** Static file with Range support (Safari needs it to play <video>). */
async function serveFile(req: IncomingMessage, res: ServerResponse, path: string, type: string) {
  const info = await stat(path).catch(() => null);
  if (!info) return send(req, res, 404, { error: 'File not found' });
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Accept-Ranges', 'bytes');
  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '');
  if (range && (range[1] || range[2])) {
    const start = range[1] ? Number(range[1]) : Math.max(0, info.size - Number(range[2]));
    const end = range[1] && range[2] ? Math.min(Number(range[2]), info.size - 1) : info.size - 1;
    if (start > end || start >= info.size) return res.writeHead(416, { 'Content-Range': `bytes */${info.size}` }).end();
    res.writeHead(206, { 'Content-Type': type, 'Content-Length': end - start + 1, 'Content-Range': `bytes ${start}-${end}/${info.size}` });
    return createReadStream(path, { start, end }).pipe(res);
  }
  res.writeHead(200, { 'Content-Type': type, 'Content-Length': info.size });
  createReadStream(path).pipe(res);
}

function validate(body: unknown): string | null {
  const b = body as Partial<CreateJobRequest> | null;
  if (!b || typeof b !== 'object') return 'Body must be a JSON object';
  if (!b.format || !['9:16', '1:1', '16:9'].includes(b.format.aspectRatio)) return 'format.aspectRatio must be 9:16, 1:1 or 16:9';
  if (!Array.isArray(b.shots)) return 'shots must be an array';
  if (typeof b.style !== 'string' || typeof b.hook !== 'string') return 'style and hook are required strings';
  if (!b.creator || typeof b.creator !== 'object') return 'creator is required';
  return null;
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', 'http://localhost');
  try {
    if (req.method === 'OPTIONS') return send(req, res, 204);

    if (req.method === 'GET' && url.pathname === '/health') {
      return send(req, res, 200, { ok: !!ffmpegPath(), imageProvider: PROVIDER, persona: PERSONA_ENABLED, ffmpeg: ffmpegPath() ?? 'missing' });
    }

    const file = url.pathname.match(/^\/files\/(job_[\w-]+\.(mp4|jpg))$/);
    if (req.method === 'GET' && file) return serveFile(req, res, join(OUTPUT_DIR, file[1]), file[2] === 'mp4' ? 'video/mp4' : 'image/jpeg');

    if (req.method === 'POST' && url.pathname === '/jobs') {
      let body: unknown;
      try {
        body = await readJson(req);
      } catch {
        return send(req, res, 400, { error: 'Invalid JSON body' });
      }
      const problem = validate(body);
      if (problem) return send(req, res, 400, { error: problem });
      const jobId = createJob(body as CreateJobRequest);
      return send(req, res, 200, { jobId });
    }

    const m = url.pathname.match(/^\/jobs\/([^/]+)$/);
    if (req.method === 'GET' && m) {
      const job = getJob(decodeURIComponent(m[1]));
      return job ? send(req, res, 200, job) : send(req, res, 404, { error: 'Unknown job' });
    }

    send(req, res, 404, { error: 'Not found' });
  } catch (err) {
    console.error(err);
    send(req, res, 500, { error: 'Internal error' });
  }
});

server.listen(PORT, () => {
  console.log(`IRU pipeline listening on http://localhost:${PORT}`);
  console.log(`Image provider: ${PROVIDER}`);
  if (!ffmpegPath()) console.warn('⚠ ffmpeg not found. Jobs will fail at the stitch step. Install it (brew install ffmpeg) or set FFMPEG_PATH');
});
