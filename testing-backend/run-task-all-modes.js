#!/usr/bin/env node
/**
 * Run ALL prompt modes for one task and write a single JSON results file.
 *
 *   npm run task:all -- "Assemble a sled at bench 3"
 *   npm run task:all:mock -- "Pack order 42"
 *   node run-task-all-modes.js --task "Sort packages" --out ./outputs/my-run.json
 */
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { PROMPT_MODES } from '../shared/prompts.js';
import { queryWithMode, parseResponse } from './lib/llm.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = __dirname;

dotenv.config({ path: path.join(ROOT, '.env') });
dotenv.config({ path: path.join(ROOT, '../frontend/.env.local') });

const args = process.argv.slice(2);
const forceMock = args.includes('--mock') || process.env.LLM_ENGINE === 'mock';
const taskFlag = args.includes('--task') ? args[args.indexOf('--task') + 1] : null;
const outFlag = args.includes('--out') ? args[args.indexOf('--out') + 1] : null;
const positional = args.filter((a) => !a.startsWith('--') && a !== taskFlag && a !== outFlag);
const task = taskFlag || positional.join(' ').trim();

if (!task) {
  console.error('Usage: node run-task-all-modes.js [--mock] [--task "…"] ["task text"]');
  console.error('   or: npm run task:all -- "Assemble a sled at bench 3"');
  process.exit(1);
}

const apiKey = forceMock ? null : process.env.OPENAI_API_KEY || process.env.VITE_OPENAI_API_KEY;
const baseUrl =
  process.env.OPENAI_BASE_URL ||
  process.env.VITE_OPENAI_BASE_URL ||
  'https://api.openai.com/v1';

const testCase = {
  task,
  taskScope: task,
  constraintProfile: 'None',
  escalationState: 'Standard',
  llmEngine: forceMock ? 'mock' : 'gpt-4o-mini',
};

async function runOne(promptMode) {
  const row = {
    promptMode,
    ok: false,
    steps: null,
    raw: null,
    error: null,
    engine: null,
  };
  try {
    if (forceMock) process.env.LLM_ENGINE = 'mock';
    const { raw, mode, engine } = await queryWithMode(testCase, promptMode, apiKey, baseUrl);
    row.engine = engine;
    row.raw = raw;
    row.promptMode = mode || promptMode;
    const parsed = parseResponse(raw);
    if (!parsed.ok) {
      row.error = parsed.error;
      return row;
    }
    row.steps = parsed.parsed.steps;
    row.meta = parsed.parsed.meta ?? null;
    row.ok = true;
  } catch (e) {
    row.error = e.message;
  }
  return row;
}

async function main() {
  console.log(`Task: ${task}`);
  console.log(`API: ${apiKey ? 'live' : 'mock'}`);
  console.log(`Modes: ${PROMPT_MODES.join(', ')}\n`);

  const results = [];
  for (const mode of PROMPT_MODES) {
    process.stdout.write(`  ${mode.padEnd(20)} `);
    const row = await runOne(mode);
    results.push(row);
    console.log(row.ok ? '✓' : `✗ ${row.error || 'failed'}`);
  }

  const payload = {
    task,
    at: new Date().toISOString(),
    engine: apiKey ? 'live' : 'mock',
    promptModes: PROMPT_MODES,
    results,
  };

  const defaultOut = path.join(ROOT, 'outputs', 'last-task-all-modes.json');
  const outPath = outFlag ? path.resolve(outFlag) : defaultOut;
  await fs.mkdir(path.dirname(outPath), { recursive: true });
  await fs.writeFile(outPath, JSON.stringify(payload, null, 2));

  console.log(`\nWrote: ${outPath}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
