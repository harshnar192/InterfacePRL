# Job Coach Orchestrator

## Worker app (simple)

```bash
cd frontend && npm run dev
```

- **Home** — what the system does  
- **Workspace** — start task → steps go live immediately  
- Pause **60s** on a step → “Are you okay?”  
- **Call job coach** → reprompt loop (previous JSON + rejection reason)  
- **Compare all modes** → five prompt strategies on the same task  

No API key → mock steps. Key in `frontend/.env.local` (gitignored).

## Eval script (compare all prompt modes)

```bash
cd testing-backend
npm run eval:mock
```

For **each task** in `test_inputs.json`, runs **5 modes**:

`zero-shot` · `one-shot` · `few-shot` · `cot-full` · `zero-shot-cot`

Single-task JSON (all modes):

```bash
npm run task:all:mock -- "Pack a warehouse order"
# → outputs/last-task-all-modes.json
```

Reprompt demo (few-shot → coach rejection → revise):

```bash
npm run task:reprompt:mock -- "Pack a warehouse order"
# → outputs/last-reprompt-demo.json
```

Scores by: JSON validity, guardrails, step count, brevity, mode–task fit.

Outputs per run:

| File | Content |
|------|---------|
| `<task>__<mode>.json` | Raw result per mode |
| `<task>__comparison.json` | Scores + **winner** for that task |
| `summary.json` | All comparisons |
| `report.md` / `.docx` | Human-readable ranking |

Live API:

```bash
cp .env.example .env   # OPENAI_API_KEY=
npm run eval
```

Single task:

```bash
node eval.js --mock --case sled-assemble-standard
```

## Task traits (`test_inputs.json`)

```json
"taskTraits": { "complexity": "low|medium|high", "needsIDD": true|false }
```

Eval picks the highest-scoring mode; `heuristicSuggestion` in comparison JSON shows rule-based guess for cross-check.

## Security

Never commit `.env` or `.env.local`.
