import type { Profile, Proposal, Video } from './types';

/**
 * Prototype store: everything lives in localStorage.
 * Swap this module for API calls when a backend exists.
 */

interface State {
  profile: Profile | null;
  proposals: Proposal[];
  videos: Video[];
}

const KEY = 'iru:v1';
const empty = (): State => ({ profile: null, proposals: [], videos: [] });

function load(): State {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? { ...empty(), ...JSON.parse(raw) } : empty();
  } catch {
    return empty();
  }
}

let state: State = load();
const listeners = new Set<() => void>();

function commit() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* storage unavailable — keep working in memory */
  }
  listeners.forEach((fn) => fn());
}

export const store = {
  get: () => state,
  subscribe(fn: () => void) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },

  setProfile(profile: Profile) {
    state = { ...state, profile };
    commit();
  },

  /** Replace untouched draft ideas; keep any proposal the creator approved or generated from. */
  replaceDraftIdeas(ideas: Proposal[]) {
    const kept = state.proposals.filter((p) => p.status !== 'draft');
    state = { ...state, proposals: [...kept, ...ideas] };
    commit();
  },

  getProposal: (id: string) => state.proposals.find((p) => p.id === id),

  saveProposal(proposal: Proposal) {
    const next = { ...proposal, updatedAt: Date.now() };
    state = { ...state, proposals: state.proposals.map((p) => (p.id === next.id ? next : p)) };
    commit();
  },

  addVideos(videos: Video[]) {
    state = { ...state, videos: [...videos, ...state.videos] };
    commit();
  },

  updateVideo(id: string, patch: Partial<Video>) {
    state = { ...state, videos: state.videos.map((v) => (v.id === id ? { ...v, ...patch } : v)) };
    commit();
  },

  reset() {
    state = empty();
    commit();
  },
};
