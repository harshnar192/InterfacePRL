#!/usr/bin/env node
/**
 * Demo the reprompt loop: generate with few-shot, then revise after a coach rejection.
 *
 *   npm run task:reprompt:mock -- "Pack a warehouse order"
 */
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { productionPromptMode, REPROMPT_MODE } from '../shared/prompts.js';
import { queryWithMode, parseResponse } from './lib/llm.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, '.env') });
dotenv.config({ path: path.join(__dirname, '../frontend/.env.local') });

const args = process.argv.slice(2);
const forceMock = args.includes('--mock');
const task = args.filter((a) => !a.startsWith('--')).join(' ').trim() || 'Pack a warehouse order';

const apiKey = forceMock ? null : process.env.OPENAI_API_KEY || process.env.VITE_OPENAI_API_KEY;
const baseUrl =
  process.env.OPENAI_BASE_URL ||
  process.env.VITE_OPENAI_BASE_URL ||
  'https://api.openai.com/v1';

const testCase = {
  task,
  taskScope: task,
  constraintProfile: 'None',
  llmEngine: forceMock ? 'mock' : 'gpt-4o-mini',
};

async function main() {
  if (forceMock) process.env.LLM_ENGINE = 'mock';

  const initial = await queryWithMode(testCase, productionPromptMode(), apiKey, baseUrl);
  const parsed = parseResponse(initial.raw);
  if (!parsed.ok) {
    console.error(parsed.error);
    process.exit(1);
  }

  const rejectionReason =
    'Step 3 is too complicated — the worker does not use a scanner; they match the label by eye.';

  const repromptCase = {
    ...testCase,
    repromptContext: {
      task,
      previousOutput: parsed.parsed,
      rejectionReason,
      fixAll: false,
    },
  };

  const revised = await queryWithMode(repromptCase, REPROMPT_MODE, apiKey, baseUrl);
  const parsed2 = parseResponse(revised.raw);

  const out = {
    task,
    at: new Date().toISOString(),
    initial: { mode: productionPromptMode(), steps: parsed.parsed.steps, raw: initial.raw },
    reprompt: {
      mode: REPROMPT_MODE,
      rejectionReason,
      ok: parsed2.ok,
      steps: parsed2.parsed?.steps,
      raw: revised.raw,
      error: parsed2.ok ? null : parsed2.error,
    },
  };

  const outPath = path.join(__dirname, 'outputs', 'last-reprompt-demo.json');
  await fs.mkdir(path.dirname(outPath), { recursive: true });
  await fs.writeFile(outPath, JSON.stringify(out, null, 2));
  console.log(`Wrote ${outPath}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
