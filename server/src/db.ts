import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import type { Draft, Idea } from '../shared.ts';
import { seedDrafts, seedIdeas } from './seed.ts';
import { uid } from './util.ts';

/**
 * Tiny JSON-file database. Fine for a prototype with one creator;
 * swap for Postgres/Mongo when there are real accounts.
 */

export interface Data {
  creator: { name: string };
  ideas: Idea[];
  drafts: Draft[];
  seeded: boolean;
}

const FILE = resolve(process.env.DATA_FILE ?? new URL('../data/db.json', import.meta.url).pathname);

function empty(): Data {
  return { creator: { name: process.env.CREATOR_NAME ?? 'Donna' }, ideas: [], drafts: [], seeded: false };
}

let data: Data = load();

function load(): Data {
  try {
    if (existsSync(FILE)) return { ...empty(), ...JSON.parse(readFileSync(FILE, 'utf8')) };
  } catch (err) {
    console.warn(`Could not read ${FILE}, starting fresh: ${(err as Error).message}`);
  }
  return empty();
}

function save() {
  mkdirSync(dirname(FILE), { recursive: true });
  const tmp = `${FILE}.tmp`;
  writeFileSync(tmp, JSON.stringify(data, null, 2));
  renameSync(tmp, FILE);
}

export const db = {
  get: () => data,

  /** Seed demo content on first use, in the creator's timezone. */
  ensureSeeded(tzOffset: number) {
    if (data.seeded) return;
    data = { ...data, ideas: seedIdeas(), drafts: seedDrafts(tzOffset), seeded: true };
    save();
  },

  reset() {
    data = empty();
    save();
  },

  upsertIdea(question: string): Idea {
    const q = question.trim();
    const key = q.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    const now = new Date().toISOString();
    const existing = data.ideas.find((i) => i.question.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim() === key);
    if (existing) {
      existing.askedCount += 1;
      existing.lastAskedAt = now;
      save();
      return existing;
    }
    const idea: Idea = { id: uid('idea'), question: q, askedCount: 1, lastAskedAt: now };
    data.ideas.push(idea);
    save();
    return idea;
  },

  getDraft: (id: string) => data.drafts.find((d) => d.id === id),

  addDraft(d: Draft) {
    data.drafts.push(d);
    save();
    return d;
  },

  updateDraft(id: string, patch: Partial<Draft>): Draft | undefined {
    const d = data.drafts.find((x) => x.id === id);
    if (!d) return undefined;
    Object.assign(d, patch, { updatedAt: new Date().toISOString() });
    save();
    return d;
  },
};
