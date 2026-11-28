import type { NicheId, Profile, Proposal, Shot, Tone } from './types';
import { uid } from './util';

/**
 * Rule-based idea generator. No AI calls — swap `generateIdeas` for an LLM
 * call later; it only needs to return Proposal[] in the same shape.
 */

export const NICHES: { id: NicheId; label: string }[] = [
  { id: 'strength', label: 'Strength training' },
  { id: 'running', label: 'Running' },
  { id: 'yoga', label: 'Yoga' },
  { id: 'hyrox', label: 'HYROX / hybrid' },
  { id: 'calisthenics', label: 'Calisthenics' },
];

export const TONES: { id: Tone; label: string }[] = [
  { id: 'hype', label: 'Hype' },
  { id: 'educational', label: 'Educational' },
  { id: 'chill', label: 'Chill' },
];

export const STYLES = ['Clean studio', 'Cinematic', 'Raw handheld', 'High-energy cuts', 'Minimal text-led'] as const;
export const PLATFORMS = ['TikTok', 'Instagram Reels', 'YouTube Shorts'] as const;
export const ASPECTS = ['9:16', '1:1', '16:9'] as const;

interface NicheVocab {
  move: string;
  mistake: string;
  myth: string;
  truth: string;
  workout: string;
  goal: string;
  tag: string;
}

const VOCAB: Record<NicheId, NicheVocab> = {
  strength: {
    move: 'deadlift',
    mistake: 'rounding your lower back',
    myth: 'lifting heavy makes you bulky',
    truth: 'muscle takes years and a surplus, not one heavy session',
    workout: 'full-body barbell session',
    goal: 'a 2x bodyweight deadlift',
    tag: '#strengthtraining',
  },
  running: {
    move: 'easy run',
    mistake: 'running every run too fast',
    myth: 'you need to stretch before every run',
    truth: 'a dynamic warm-up beats static stretching before you run',
    workout: 'interval session',
    goal: 'a sub-25 5K',
    tag: '#running',
  },
  yoga: {
    move: 'downward dog',
    mistake: 'locking your knees',
    myth: 'you need to be flexible to start yoga',
    truth: 'flexibility is the result, not the entry ticket',
    workout: '20-minute morning flow',
    goal: 'touching your toes pain-free',
    tag: '#yoga',
  },
  hyrox: {
    move: 'sled push',
    mistake: 'sprinting the first run',
    myth: 'you need to be a runner to do HYROX',
    truth: 'pacing and station efficiency matter more than speed',
    workout: 'HYROX simulation',
    goal: 'a sub-90 HYROX finish',
    tag: '#hyrox',
  },
  calisthenics: {
    move: 'pull-up',
    mistake: 'doing half reps',
    myth: 'you need a gym to build muscle',
    truth: 'progressive bodyweight training builds real muscle',
    workout: 'bodyweight push-pull session',
    goal: 'your first muscle-up',
    tag: '#calisthenics',
  },
};

const voice = (tone: Tone, line: string): string => {
  if (tone === 'hype') return `${line.replace(/\.$/, '')}! 🔥`;
  if (tone === 'chill') return `Okay so… ${line.charAt(0).toLowerCase()}${line.slice(1)}`;
  return line;
};

const shot = (description: string, onScreenText: string, durationSec: number): Shot => ({
  id: uid('s'),
  description,
  onScreenText,
  durationSec,
});

type Draft = Omit<Proposal, 'id' | 'status' | 'updatedAt' | 'variantCount' | 'variantAxis' | 'platform' | 'aspectRatio'>;

const TEMPLATES: { id: string; label: string; build: (p: Profile, v: NicheVocab) => Omit<Draft, 'templateId' | 'templateLabel'> }[] = [
  {
    id: 'form-fix',
    label: 'Form fix',
    build: (p, v) => ({
      title: `Fix your ${v.move} in 30 seconds`,
      angle: `Show the #1 mistake (${v.mistake}) side by side with the correct version.`,
      whyItWorks: `${p.audience || 'Your audience'} save form content to use mid-workout. Before/after contrast stops the scroll.`,
      lengthSec: 30,
      style: 'Clean studio',
      hooks: [
        `You're probably ${v.mistake}. Here's the fix.`,
        `Stop ${v.mistake} — do this instead.`,
        `The ${v.move} mistake I see every single day.`,
      ],
      shots: [
        shot(`Wrong rep: ${v.move} while ${v.mistake}, side angle`, '❌ This', 4),
        shot(`Close-up on the problem area, freeze frame`, 'Why it hurts you', 5),
        shot(`Correct rep, same angle, slow-mo on the key moment`, '✅ This', 6),
        shot(`Coaching cue to camera`, 'The cue that fixes it', 10),
        shot(`Talking head CTA`, 'Save for your next session', 5),
      ],
      caption: `The ${v.move} fix nobody tells you about. Save this for your next session.`,
      hashtags: [v.tag, '#formcheck', '#fitnesstips'],
      cta: 'Save this and tag a training partner',
    }),
  },
  {
    id: 'myth-bust',
    label: 'Myth-busting',
    build: (p, v) => ({
      title: `Myth: ${v.myth}`,
      angle: `Call out a common belief and replace it with the truth: ${v.truth}.`,
      whyItWorks: 'Contrarian hooks drive comments and shares — people love to argue or agree loudly.',
      lengthSec: 25,
      style: 'Minimal text-led',
      hooks: [
        `"${capitalize(v.myth)}" — wrong.`,
        `I believed ${v.myth} for years.`,
        `Your coach lied to you: ${v.myth}.`,
      ],
      shots: [
        shot('Talking head, myth on screen in big text', capitalize(v.myth), 4),
        shot('Shake head / buzzer moment', 'MYTH ❌', 2),
        shot(`B-roll of ${p.name || 'creator'} training while explaining`, capitalize(v.truth), 12),
        shot('Talking head CTA', 'What myth should I bust next?', 7),
      ],
      caption: `${capitalize(v.myth)}? Not quite. ${capitalize(v.truth)}.`,
      hashtags: [v.tag, '#mythbusting', '#fitnessmyths'],
      cta: 'Comment the next myth you want busted',
    }),
  },
  {
    id: 'workout-demo',
    label: 'Workout demo',
    build: (_p, v) => ({
      title: `My go-to ${v.workout}`,
      angle: 'Follow-along workout with each exercise, sets and reps on screen.',
      whyItWorks: 'Highly saveable — viewers come back to the video in the gym, boosting repeat views.',
      lengthSec: 45,
      style: 'High-energy cuts',
      hooks: [
        `Steal my ${v.workout}.`,
        `The only ${v.workout} you need this week.`,
        `Try this ${v.workout} and thank me later.`,
      ],
      shots: [
        shot('Wide shot walking into the gym/space', `My ${v.workout}`, 3),
        shot('Exercise 1, quick cuts', '1 · 3×8', 9),
        shot('Exercise 2, quick cuts', '2 · 3×10', 9),
        shot('Exercise 3, quick cuts', '3 · 3×12', 9),
        shot('Exercise 4 / finisher', 'Finisher · 2 min', 10),
        shot('Sweaty close-up to camera', 'Save it 💾', 5),
      ],
      caption: `Full ${v.workout} — save it for your next session.`,
      hashtags: [v.tag, '#workout', '#gymroutine'],
      cta: 'Save and try it this week',
    }),
  },
  {
    id: 'day-in-life',
    label: 'Day in the life',
    build: (p, v) => ({
      title: `A day of training for ${v.goal}`,
      angle: `Morning to night: training, food and recovery while chasing ${v.goal}.`,
      whyItWorks: 'Builds parasocial connection — viewers follow the person, not just the tips.',
      lengthSec: 40,
      style: 'Raw handheld',
      hooks: [
        `What a day chasing ${v.goal} actually looks like.`,
        `Day 1 of training for ${v.goal}.`,
        `Come train with me.`,
      ],
      shots: [
        shot('Alarm / morning routine, handheld', '6:00 AM', 5),
        shot('Breakfast, top-down', 'Fuel', 5),
        shot(`Training: ${v.workout} highlights`, 'Training', 15),
        shot(p.product ? `Using ${p.product}` : 'Recovery: stretching / foam roll', p.product ? p.product : 'Recovery', 8),
        shot('Night wind-down, talking to camera', 'Day 1 ✅', 7),
      ],
      caption: `Day in the life training for ${v.goal}. Follow along for the journey.`,
      hashtags: [v.tag, '#dayinthelife', '#fitnessjourney'],
      cta: 'Follow to see if I make it',
    }),
  },
  {
    id: 'transformation',
    label: 'Transformation',
    build: (_p, v) => ({
      title: `Then vs now: my road to ${v.goal}`,
      angle: 'Before/after with the three changes that made the difference.',
      whyItWorks: 'Transformations are the highest-converting fitness format — proof plus a roadmap.',
      lengthSec: 30,
      style: 'Cinematic',
      hooks: [
        `Same person. Different habits.`,
        `What changed between these two clips.`,
        `It took me a year to learn these 3 things.`,
      ],
      shots: [
        shot('Old clip, desaturated', 'Then', 4),
        shot('New clip, same movement, full color', 'Now', 4),
        shot('Change #1 b-roll', '1. Consistency over intensity', 7),
        shot('Change #2 b-roll', '2. Progressive overload', 7),
        shot('Change #3 b-roll + CTA', '3. Recovery', 8),
      ],
      caption: `Then vs now. 3 changes that got me closer to ${v.goal}.`,
      hashtags: [v.tag, '#transformation', '#progress'],
      cta: 'Follow for the full plan',
    }),
  },
  {
    id: 'product-review',
    label: 'Product review',
    build: (p, v) => {
      const product = p.product || 'my go-to gear';
      return {
        title: `Honest review: ${product}`,
        angle: `Real use during a ${v.workout} — what's good, what's not, who it's for.`,
        whyItWorks: 'Honest reviews build trust and convert affiliate links far better than ads.',
        lengthSec: 35,
        style: 'Clean studio',
        hooks: [
          `Is ${product} worth it? Honest take.`,
          `I tested ${product} for 30 days.`,
          `Don't buy ${product} until you watch this.`,
        ],
        shots: [
          shot(`Unboxing / hero shot of ${product}`, product, 5),
          shot(`Using it during ${v.workout}`, 'Real use', 10),
          shot('Close-up on the best feature', '👍 The good', 7),
          shot('Close-up on a weakness', '👎 The not-so-good', 6),
          shot('Verdict to camera', 'Link in bio', 7),
        ],
        caption: `My honest take on ${product} after a month of training.`,
        hashtags: [v.tag, '#review', '#gymgear'],
        cta: 'Link in bio for the code',
      };
    },
  },
];

export function generateIdeas(profile: Profile): Proposal[] {
  const v = VOCAB[profile.niche];
  return TEMPLATES.map((t) => {
    const d = t.build(profile, v);
    return {
      ...d,
      id: uid('p'),
      templateId: t.id,
      templateLabel: t.label,
      hooks: d.hooks.map((h) => voice(profile.tone, h)),
      platform: 'TikTok',
      aspectRatio: '9:16',
      variantCount: 3,
      variantAxis: 'hook',
      status: 'draft',
      updatedAt: Date.now(),
    };
  });
}

function capitalize(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
