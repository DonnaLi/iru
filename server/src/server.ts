import { createReadStream, existsSync } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { extname, join, normalize, resolve } from 'node:path';
import {
  type AppState,
  type CreateDraftRequest,
  type Draft,
  FORMATS,
  PLATFORMS,
  PRESENTERS,
  type UpdateDraftRequest,
} from '../shared.ts';
import { db } from './db.ts';
import { refreshRender, renderMode, startRender } from './render.ts';
import { bestTime } from './schedule.ts';
import { scriptWriter, writeScript } from './scripts.ts';
import { uid } from './util.ts';

/** IRU API. Routes are listed in ../README.md. Also serves the built app (app/dist). */

const PORT = Number(process.env.PORT ?? 8787);
const APP_DIST = resolve(process.env.APP_DIST ?? new URL('../../app/dist', import.meta.url).pathname);

class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function json(res: ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }).end(JSON.stringify(body));
}

async function readJson<T>(req: IncomingMessage): Promise<T> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 200_000) throw new HttpError(413, 'Body too large');
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}') as T;
  } catch {
    throw new HttpError(400, 'Invalid JSON body');
  }
}

const isOneOf = <T extends string>(list: { id: T }[], v: unknown): v is T => list.some((x) => x.id === v);
const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : undefined);

function tzFrom(url: URL, body?: { tzOffset?: unknown }): number {
  const raw = body?.tzOffset ?? url.searchParams.get('tz');
  const n = Number(raw);
  return Number.isFinite(n) && Math.abs(n) <= 14 * 60 ? n : 0;
}

/** Mark posts whose time has passed as posted (no real social accounts are connected yet). */
function settlePosted() {
  const now = Date.now();
  for (const d of db.get().drafts) {
    if (d.status === 'scheduled' && new Date(d.scheduledAt).getTime() < now) db.updateDraft(d.id, { status: 'posted' });
  }
}

function takenSlots(exceptId?: string): string[] {
  return db
    .get()
    .drafts.filter((d) => d.status === 'scheduled' && d.id !== exceptId)
    .map((d) => d.scheduledAt);
}

async function draftWithFreshRender(id: string): Promise<Draft> {
  const d = db.getDraft(id);
  if (!d) throw new HttpError(404, 'Draft not found');
  const render = await refreshRender(d.render);
  if (render !== d.render && JSON.stringify(render) !== JSON.stringify(d.render)) return db.updateDraft(id, { render })!;
  return d;
}

/* ---------- routes ---------- */

async function getState(url: URL): Promise<AppState> {
  db.ensureSeeded(tzFrom(url));
  settlePosted();
  const { creator, ideas, drafts } = db.get();
  return {
    creator,
    ideas: [...ideas].sort((a, b) => b.askedCount - a.askedCount || b.lastAskedAt.localeCompare(a.lastAskedAt)),
    scheduled: drafts.filter((d) => d.status === 'scheduled').sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt)),
    renderMode,
    scriptWriter,
  };
}

async function createDraft(url: URL, body: CreateDraftRequest): Promise<Draft> {
  if (!isOneOf(FORMATS, body.format)) throw new HttpError(400, 'format is not valid');
  if (!isOneOf(PRESENTERS, body.presenter)) throw new HttpError(400, 'presenter is not valid');
  const topic = str(body.topic, 200);
  if (!topic) throw new HttpError(400, 'topic is required');

  const written = await writeScript(body.format, topic, body.presenter);
  const when = bestTime(takenSlots(), tzFrom(url, body)).toISOString();
  const now = new Date().toISOString();
  return db.addDraft({
    id: uid('d'),
    format: body.format,
    topic,
    presenter: body.presenter,
    ideaId: str(body.ideaId, 64),
    voice: body.presenter === 'ai-host' ? 'ai' : 'mine',
    script: written.script,
    hooks: written.hooks,
    caption: written.caption,
    link: '',
    platforms: ['tiktok', 'reels'],
    scheduledAt: when,
    suggestedAt: when,
    status: 'draft',
    render: { status: 'idle' },
    createdAt: now,
    updatedAt: now,
  });
}

function updateDraft(id: string, body: UpdateDraftRequest): Draft {
  const d = db.getDraft(id);
  if (!d) throw new HttpError(404, 'Draft not found');
  const patch: Partial<Draft> = {};

  if (body.voice === 'mine' || body.voice === 'ai') patch.voice = body.voice;
  if (body.caption !== undefined) patch.caption = str(body.caption, 2200) ?? d.caption;
  if (body.link !== undefined) patch.link = str(body.link, 500) ?? '';
  if (body.platforms !== undefined) {
    const p = Array.isArray(body.platforms) ? body.platforms.filter((x) => isOneOf(PLATFORMS, x)) : [];
    if (!p.length) throw new HttpError(400, 'Pick at least one platform');
    patch.platforms = PLATFORMS.map((x) => x.id).filter((x) => p.includes(x));
  }
  if (body.scheduledAt !== undefined) {
    const t = new Date(String(body.scheduledAt));
    if (Number.isNaN(t.getTime())) throw new HttpError(400, 'scheduledAt is not a valid time');
    if (t.getTime() < Date.now() - 60_000) throw new HttpError(400, 'Pick a time in the future');
    patch.scheduledAt = t.toISOString();
  }
  if (body.script) {
    const s = body.script;
    const next = {
      hook: str(s.hook, 400) || d.script.hook,
      teach: str(s.teach, 1500) || d.script.teach,
      cta: str(s.cta, 400) || d.script.cta,
      overlay: str(s.overlay, 60) ?? d.script.overlay,
    };
    if (JSON.stringify(next) !== JSON.stringify(d.script)) {
      patch.script = next;
      patch.render = { status: 'idle' }; // the old render no longer matches the script
    }
  }
  return db.updateDraft(id, patch)!;
}

function newHook(id: string): Draft {
  const d = db.getDraft(id);
  if (!d) throw new HttpError(404, 'Draft not found');
  const options = d.hooks.length ? d.hooks : [d.script.hook];
  const next = options[(options.indexOf(d.script.hook) + 1) % options.length];
  return db.updateDraft(id, { script: { ...d.script, hook: next }, render: { status: 'idle' } })!;
}

async function render(id: string): Promise<Draft> {
  const d = await draftWithFreshRender(id);
  if (d.render.status === 'queued' || d.render.status === 'rendering' || d.render.status === 'done') return d;
  try {
    return db.updateDraft(id, { render: await startRender(d, db.get().creator.name) })!;
  } catch (err) {
    return db.updateDraft(id, { render: { status: 'failed', error: (err as Error).message } })!;
  }
}

async function schedule(id: string, body: { scheduledAt?: string }): Promise<Draft> {
  let d = updateDraft(id, body.scheduledAt ? { scheduledAt: body.scheduledAt } : {});
  if (new Date(d.scheduledAt).getTime() < Date.now()) throw new HttpError(400, 'That time has passed. Pick a new one.');
  d = db.updateDraft(id, { status: 'scheduled' })!;
  if (d.render.status === 'idle' || d.render.status === 'failed') d = await render(id);
  return d;
}

/* ---------- static app ---------- */

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.json': 'application/json',
};

async function serveApp(url: URL, res: ServerResponse) {
  if (!existsSync(APP_DIST)) {
    return json(res, 404, { error: 'App not built. Run `npm run demo` from the repo root, or use the Vite dev server on :5173.' });
  }
  const rel = normalize(decodeURIComponent(url.pathname)).replace(/^(\.\.[/\\])+/, '');
  let file = join(APP_DIST, rel);
  if (!file.startsWith(APP_DIST)) return json(res, 403, { error: 'Forbidden' });
  const info = await stat(file).catch(() => null);
  if (!info || info.isDirectory()) file = join(APP_DIST, 'index.html');
  res.writeHead(200, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream' });
  createReadStream(file).pipe(res);
}

/* ---------- router ---------- */

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', 'http://localhost');
  const path = url.pathname;
  const m = path.match(/^\/api\/drafts\/([\w-]+)(?:\/(hook|render|schedule))?$/);
  try {
    if (!path.startsWith('/api/')) {
      if (req.method !== 'GET' && req.method !== 'HEAD') return json(res, 405, { error: 'Method not allowed' });
      return await serveApp(url, res);
    }
    if (req.method === 'GET' && path === '/api/health') return json(res, 200, { ok: true, renderMode, scriptWriter });
    if (req.method === 'GET' && path === '/api/state') return json(res, 200, await getState(url));
    if (req.method === 'POST' && path === '/api/ideas') {
      const { question } = await readJson<{ question?: string }>(req);
      const q = str(question, 200);
      if (!q) throw new HttpError(400, 'question is required');
      return json(res, 200, db.upsertIdea(q));
    }
    if (req.method === 'POST' && path === '/api/reset') {
      db.reset();
      return json(res, 200, { ok: true });
    }
    if (req.method === 'POST' && path === '/api/drafts') return json(res, 200, await createDraft(url, await readJson(req)));
    if (m) {
      const [, id, action] = m;
      if (!action && req.method === 'GET') return json(res, 200, await draftWithFreshRender(id));
      if (!action && req.method === 'PATCH') return json(res, 200, updateDraft(id, await readJson(req)));
      if (action === 'hook' && req.method === 'POST') return json(res, 200, newHook(id));
      if (action === 'render' && req.method === 'POST') return json(res, 200, await render(id));
      if (action === 'schedule' && req.method === 'POST') return json(res, 200, await schedule(id, await readJson(req)));
    }
    json(res, 404, { error: 'Not found' });
  } catch (err) {
    if (err instanceof HttpError) return json(res, err.status, { error: err.message });
    console.error(err);
    json(res, 500, { error: 'Internal error' });
  }
});

server.listen(PORT, () => {
  console.log(`IRU API on http://localhost:${PORT}`);
  console.log(`Scripts: ${scriptWriter === 'llm' ? 'LLM' : 'built-in templates'} · Renders: ${renderMode === 'pipeline' ? process.env.PIPELINE_URL : 'mock (set PIPELINE_URL to use the real pipeline)'}`);
  if (existsSync(APP_DIST)) console.log(`Serving the app from ${APP_DIST}`);
});
