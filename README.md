# iru: ill rmbr u

IRU automates UGC video creation for fitness and activity creators.

**Prototype flow:** Profile → Video ideas → Proposal (edit, then approve) → Generate several videos → Library

## Repo layout

| Folder | Owner | What it is |
|---|---|---|
| [app/](app/) | Dashboard team | Vite + TypeScript dashboard (no framework) |
| [pipeline/](pipeline/) | Pipeline owner | Higgsfield visual pipeline (not started) |

The two folders are connected only by the HTTP contract in [pipeline/CONTRACT.md](pipeline/CONTRACT.md). The types are in [pipeline/types.ts](pipeline/types.ts), and the app imports them directly, so there's only one copy.

## Run the app

```bash
cd app
npm install
npm run dev     # http://localhost:5173
```

The app uses a **mock pipeline** by default: it pretends to render for about 7 seconds and then returns a sample clip. To use the real pipeline:

```bash
echo "VITE_PIPELINE_URL=http://localhost:8000" > app/.env.local
```

## App structure

```
app/src/
├── main.ts            hash router + nav
├── types.ts           Profile, Proposal, Video
├── store.ts           localStorage state (swap for an API later)
├── generator.ts       rule-based idea/proposal templates (swap for an LLM later)
├── generate.ts        variant planning, job submission, polling
├── pipeline/
│   ├── client.ts      HTTP client for the pipeline contract
│   └── mock.ts        fake pipeline used when VITE_PIPELINE_URL is unset
└── views/             profile, ideas, proposal, library
```

## Prototype limits

Data is stored in the browser only. There's no login, backend, social media connection or AI script writing yet.
