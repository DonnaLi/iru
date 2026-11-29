import type { Draft, FormatId, Idea, PlatformId, PresenterId } from '../shared.ts';
import { localAt } from './schedule.ts';
import { templateScript } from './scripts.ts';
import { uid } from './util.ts';

/** Demo content so the app isn't empty on first run. */

export function seedIdeas(): Idea[] {
  const now = Date.now();
  const q = (question: string, askedCount: number, hoursAgo: number): Idea => ({
    id: uid('idea'),
    question,
    askedCount,
    lastAskedAt: new Date(now - hoursAgo * 3_600_000).toISOString(),
  });
  return [
    q('Is it okay to train sore?', 14, 3),
    q('How much protein do I need?', 11, 20),
    q('Best warm-up for squats?', 9, 30),
    q('How many rest days should I take?', 6, 50),
    q('Why does my lower back hurt after deadlifts?', 5, 70),
  ];
}

export function seedDrafts(tzOffset: number): Draft[] {
  const now = new Date();
  // Next Friday / Sunday (or a week out if today is that day), like the Figma mock.
  const localDay = new Date(now.getTime() - tzOffset * 60_000).getUTCDay();
  const until = (dow: number) => ((dow - localDay + 7) % 7) || 7;

  const make = (topic: string, format: FormatId, presenter: PresenterId, platforms: PlatformId[], when: Date): Draft => {
    const w = templateScript(format, topic, 0);
    const iso = when.toISOString();
    return {
      id: uid('d'),
      format,
      topic,
      presenter,
      voice: presenter === 'ai-host' ? 'ai' : 'mine',
      script: w.script,
      hooks: w.hooks,
      caption: w.caption,
      link: '',
      platforms,
      scheduledAt: iso,
      suggestedAt: iso,
      status: 'scheduled',
      render: { status: 'idle' },
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    };
  };

  // If 6 PM has already passed today, keep the first post in the future.
  let first = localAt(0, 18, 0, tzOffset, now);
  if (first.getTime() < now.getTime()) first = localAt(1, 18, 0, tzOffset, now);

  return [
    make('3 hinge mistakes killing your deadlift', 'exercise-demo', 'ai-twin', ['tiktok', 'reels'], first),
    make('Why you stall after month 3', 'quick-tip', 'ai-twin', ['reels'], localAt(until(5), 7, 30, tzOffset, now)),
    make('12-week strength program is open', 'program-promo', 'self', ['tiktok'], localAt(until(0), 10, 0, tzOffset, now)),
  ];
}
