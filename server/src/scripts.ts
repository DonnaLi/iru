import type { FormatId, PresenterId, Script } from '../shared.ts';

/**
 * Script writer. Uses an LLM when a key is configured (any OpenAI-compatible
 * endpoint; defaults to Pollinations' free text model). Otherwise it uses a
 * small library of hand-written scripts for common topics, then generic
 * templates per format. Either way the result is a 3-part short-form script:
 * HOOK → TEACH → CALL TO ACTION.
 */

const LLM_URL = process.env.SCRIPT_LLM_URL ?? 'https://gen.pollinations.ai/v1/chat/completions';
const LLM_KEY = process.env.SCRIPT_LLM_KEY ?? process.env.POLLINATIONS_TOKEN;
const LLM_MODEL = process.env.SCRIPT_LLM_MODEL ?? 'openai';
export const scriptWriter: 'llm' | 'templates' = process.env.SCRIPT_LLM !== 'off' && LLM_KEY ? 'llm' : 'templates';

export interface Written {
  script: Script;
  caption: string;
  hooks: string[];
}

interface Entry {
  match: RegExp;
  hooks: string[];
  teach: string;
  cta?: string;
  overlay: string;
  caption: string;
}

const DEFAULT_CTA = 'Want me to check your form? Tap the link and book a free call.';

/** Hand-written scripts for the topics coaches get asked about most. */
const LIBRARY: Entry[] = [
  {
    match: /deadlift|hinge|lower back/i,
    hooks: [
      "If your lower back hurts after deadlifts, it's probably one of these three things.",
      'Your deadlift is not a back exercise. Here are the 3 mistakes making it one.',
      'I fix these three deadlift mistakes in almost every new client.',
    ],
    teach:
      "One: hips too low, so it turns into a squat. Two: the bar drifts away from your legs. Three: you're pulling with your back, not pushing the floor.",
    overlay: 'Stop rounding your back',
    caption: 'Lower back sore after deadlifts? Check these 3 things before your next session. Free form check: link in bio.',
  },
  {
    match: /sore|doms|recovery/i,
    hooks: [
      'Is it okay to train sore? My clients ask me this every single week.',
      "Sore from yesterday's session? Here's how to tell if you should still train.",
      'Soreness is not a sign of a good workout. Here is what it actually means.',
    ],
    teach:
      "Mild soreness is fine. Warm up, and if it fades after ten minutes, train as planned. If it's sharp, one-sided or gets worse, train a different muscle group today. And sleep and protein do more for soreness than any stretch.",
    cta: 'Want a plan that works around your recovery? Tap the link and book a free call.',
    overlay: 'Train sore, not hurt',
    caption: 'Sore from your last session? Use the 10-minute rule before you skip. Free coaching call: link in bio.',
  },
  {
    match: /protein/i,
    hooks: [
      "How much protein do you actually need? It's less complicated than the internet says.",
      'Stop guessing your protein. Here is the simple number I give every client.',
      'You are probably eating half the protein you need to build muscle.',
    ],
    teach:
      'Aim for about 1.6 grams per kilo of bodyweight a day if you lift. Split it across three or four meals, around 30 grams each. Easy wins: Greek yogurt, eggs, chicken, tofu and a shake when you are short.',
    cta: 'Want me to set your numbers for you? Tap the link and book a free call.',
    overlay: '1.6 g per kg, every day',
    caption: 'The protein number I give every client, and 5 easy ways to hit it. Free nutrition call: link in bio.',
  },
  {
    match: /warm.?up|squat/i,
    hooks: [
      'The best squat warm-up takes five minutes. Most people skip the part that matters.',
      'Stop warming up for squats on the treadmill.',
      'Your squat feels stiff because of your warm-up, not your mobility.',
    ],
    teach:
      'Start with 90 seconds of bodyweight squats and hip openers. Then two sets of goblet squats with a pause at the bottom. Then ramp up: empty bar, then 50, 70 and 85 percent of your working weight for a few reps each.',
    cta: 'Want a warm-up built for your body? Tap the link and book a free call.',
    overlay: 'Ramp up, don’t jump in',
    caption: 'My 5-minute squat warm-up. Save it for leg day. Free form check: link in bio.',
  },
  {
    match: /rest day|rest days|overtrain/i,
    hooks: [
      'How many rest days do you actually need? Fewer than you think, but more than zero.',
      'Rest days are where the progress actually happens.',
      'If you never take rest days, this is for you.',
    ],
    teach:
      'Most people do well with two rest days a week. Train the same muscle every 48 to 72 hours. On rest days, walk, stretch and keep your protein up. If your lifts stall for two weeks, add a day off before you add more volume.',
    cta: 'Want a weekly plan that fits your schedule? Tap the link and book a free call.',
    overlay: 'Two rest days a week',
    caption: 'How many rest days you need, and what to do on them. Free coaching call: link in bio.',
  },
  {
    match: /stall|plateau|month 3|stuck/i,
    hooks: [
      'Why you stall after month three, and the fix that works for almost everyone.',
      'Stuck at the same weights for weeks? Read this before you change programs.',
      'The first three months are easy gains. Here is what changes after that.',
    ],
    teach:
      'Beginner gains slow down around month three. The fix is not a new program. Add one rep or a little weight each week, track every session, and give each lift six weeks before you judge it.',
    cta: 'Want a program that keeps you progressing? Tap the link and book a free call.',
    overlay: 'Track it, then add one rep',
    caption: 'Why progress stalls around month 3, and how to keep going. Free coaching call: link in bio.',
  },
];

const FORMAT_TEMPLATES: Record<FormatId, (topic: string) => Omit<Entry, 'match'>> = {
  'exercise-demo': (t) => ({
    hooks: [`${t}. Watch this before your next session.`, `I see this every day in the gym: ${lower(t)}.`, `Most people get this wrong. ${t}.`],
    teach:
      'Here is what to look for. First, own the starting position before you move. Second, control the lowering, no bouncing. Third, film one set from the side and compare it to this.',
    overlay: 'Film your set from the side',
    caption: `${t}. Save this for your next session. Free form check: link in bio.`,
  }),
  'quick-tip': (t) => ({
    hooks: [`${t}? Here's the short answer.`, `One tip that changes everything: ${lower(t)}.`, `You asked: ${lower(t)}. Here's what I tell my clients.`],
    teach: 'Keep it simple. Pick one change, do it every session for two weeks, and write down how it feels. Small, repeatable beats perfect.',
    cta: 'Want a plan built around you? Tap the link and book a free call.',
    overlay: 'One change, two weeks',
    caption: `${t}: the short answer. Free coaching call: link in bio.`,
  }),
  'client-story': (t) => ({
    hooks: [`This is what happened when my client focused on ${lower(t)}.`, `Twelve weeks ago my client couldn't do this. ${t}.`, `My client asked me about ${lower(t)}. Here's what we did.`],
    teach: 'We started with the basics: three sessions a week, simple lifts, and tracking every set. We changed one thing at a time. The results came from showing up, not from a secret program.',
    cta: 'Want results like this? Tap the link and book a free call.',
    overlay: 'Real client, real results',
    caption: `A real client story: ${lower(t)}. Shared with their permission. Free coaching call: link in bio.`,
  }),
  'program-promo': (t) => ({
    hooks: [`${t}. Here's who it's for.`, `If you want to get stronger without guessing, ${lower(t)}.`, `Doors are open: ${lower(t)}.`],
    teach: 'You get a plan written for your schedule, weekly form checks on video, and a coach who answers your messages. It works whether you train at home or in the gym.',
    cta: 'Spots are limited. Tap the link and book a free call to see if it fits.',
    overlay: 'Coaching that fits your week',
    caption: `${t}. Limited spots. Book a free call: link in bio.`,
  }),
};

function lower(s: string): string {
  const t = s.trim().replace(/[.?!]+$/, '');
  return /^[A-Z][a-z]/.test(t) ? t[0].toLowerCase() + t.slice(1) : t;
}

function cleanTopic(topic: string): string {
  return topic.trim().replace(/^["“”']+|["“”']+$/g, '').trim();
}

function fromLibrary(format: FormatId, topic: string): Omit<Entry, 'match'> {
  return LIBRARY.find((e) => e.match.test(topic)) ?? FORMAT_TEMPLATES[format](cleanTopic(topic).replace(/[.?!]+$/, ''));
}

export function templateScript(format: FormatId, topic: string, seed: number): Written {
  const e = fromLibrary(format, topic);
  const hooks = e.hooks;
  return {
    script: { hook: hooks[seed % hooks.length], teach: e.teach, cta: e.cta ?? DEFAULT_CTA, overlay: e.overlay },
    caption: e.caption,
    hooks,
  };
}

const SYSTEM = `You write short-form vertical video scripts (TikTok/Reels/Shorts) for a personal trainer or online fitness coach.
Return JSON only:
{"hooks": [string, string, string], "teach": string, "cta": string, "overlay": string, "caption": string}
- hooks: 3 different opening lines, max 20 words each, spoken to camera, specific and curiosity-driven. No hashtags, no emoji.
- teach: the body, spoken, 30 to 60 words. Concrete, numbered points when it fits ("One: ... Two: ...").
- cta: one spoken line that sends viewers to the coach's booking link (e.g. "Tap the link and book a free call").
- overlay: 2 to 5 words burned into the video, the key takeaway.
- caption: the post caption, 1 to 2 sentences, ends with "link in bio". No hashtags.
Plain language, friendly and confident. Never give medical advice beyond general fitness guidance.`;

const FORMAT_BRIEF: Record<FormatId, string> = {
  'exercise-demo': 'Exercise demo: show a move and the common mistakes.',
  'quick-tip': 'Quick tip: one hook, one lesson, under 30 seconds total.',
  'client-story': 'Client story: a real client, told with consent. Do not invent names or specific numbers.',
  'program-promo': "Program promo: sell the coach's program with one clear offer.",
};

const PRESENTER_BRIEF: Record<PresenterId, string> = {
  'ai-twin': "Spoken by the coach's AI twin, in first person as the coach.",
  'ai-host': 'Spoken by an AI host who presents on behalf of the coach (refer to "my coach" or the coach by role, not "I").',
  self: 'Filmed and spoken by the coach, in first person.',
};

async function llmScript(format: FormatId, topic: string, presenter: PresenterId): Promise<Written> {
  const res = await fetch(LLM_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${LLM_KEY}` },
    body: JSON.stringify({
      model: LLM_MODEL,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: SYSTEM },
        { role: 'user', content: `${FORMAT_BRIEF[format]}\n${PRESENTER_BRIEF[presenter]}\nTopic: ${cleanTopic(topic)}` },
      ],
    }),
    signal: AbortSignal.timeout(25_000),
  });
  if (!res.ok) throw new Error(`Script LLM ${res.status}`);
  const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
  const raw = data.choices?.[0]?.message?.content ?? '';
  const json = JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1)) as Partial<{
    hooks: string[];
    teach: string;
    cta: string;
    overlay: string;
    caption: string;
  }>;
  const hooks = (json.hooks ?? []).filter((h) => typeof h === 'string' && h.trim()).map((h) => h.trim());
  if (!hooks.length || !json.teach || !json.cta) throw new Error('Script LLM returned an incomplete script');
  return {
    script: { hook: hooks[0], teach: json.teach.trim(), cta: json.cta.trim(), overlay: (json.overlay ?? '').trim() },
    caption: (json.caption ?? '').trim(),
    hooks,
  };
}

/** Write a full script. Falls back to templates if the LLM is off or fails. */
export async function writeScript(format: FormatId, topic: string, presenter: PresenterId): Promise<Written> {
  if (scriptWriter === 'llm') {
    try {
      return await llmScript(format, topic, presenter);
    } catch (err) {
      console.warn(`Script LLM failed, using templates: ${(err as Error).message}`);
    }
  }
  return templateScript(format, topic, 0);
}
