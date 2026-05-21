#!/usr/bin/env node
/**
 * Eval: for EACH test case, run ALL prompt modes and score them.
 * Picks the best mode per task based on eval metrics.
 *
 *   npm run eval:mock
 *   npm run eval
 *   node eval.js --mock --case sled-assemble-standard
 */
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { Document, Packer, Paragraph, TextRun, HeadingLevel } from 'docx';
import { PROMPT_MODES, suggestModeForTaskTraits } from '../shared/prompts.js';
import { scoreResponse, rankModesForTask } from '../shared/eval-metrics.js';
import { queryWithMode, parseResponse } from './lib/llm.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = __dirname;

dotenv.config({ path: path.join(ROOT, '.env') });
dotenv.config({ path: path.join(ROOT, '../frontend/.env.local') });

const args = process.argv.slice(2);
const onlyCase = args.includes('--case') ? args[args.indexOf('--case') + 1] : null;
const forceMock = args.includes('--mock') || process.env.LLM_ENGINE === 'mock';

const apiKey = forceMock ? null : process.env.OPENAI_API_KEY || process.env.VITE_OPENAI_API_KEY;
const baseUrl =
  process.env.OPENAI_BASE_URL ||
  process.env.VITE_OPENAI_BASE_URL ||
  'https://api.openai.com/v1';

async function runMode(testCase, promptMode) {
  const row = { promptMode, ok: false, score: 0, errors: [], breakdown: null };
  try {
    if (forceMock) process.env.LLM_ENGINE = 'mock';
    const { raw, mode, engine } = await queryWithMode(testCase, promptMode, apiKey, baseUrl);
    row.engine = engine;
    const parsed = parseResponse(raw);
    row.raw = raw;
    if (!parsed.ok) {
      row.errors.push(parsed.error);
      return row;
    }
    row.parsed = parsed.parsed;
    const traits = {
      ...testCase.taskTraits,
      escalationState: testCase.escalationState,
      constraintProfile: testCase.constraintProfile,
    };
    const scored = scoreResponse(parsed.parsed, { promptMode: mode || promptMode, taskTraits: traits });
    row.score = scored.score;
    row.breakdown = scored.breakdown;
    row.validation = scored.validation;
    row.violations = scored.validation.violations;
    row.ok = scored.ok;
    row.promptMode = mode || promptMode;
  } catch (e) {
    row.errors.push(e.message);
  }
  return row;
}

async function main() {
  console.log('Job Coach Eval — all prompt modes per task');
  console.log('─'.repeat(48));
  console.log(`API: ${apiKey ? 'live' : 'mock'}`);
  console.log(`Modes: ${PROMPT_MODES.join(', ')}\n`);

  const tests = JSON.parse(await fs.readFile(path.join(ROOT, 'test_inputs.json'), 'utf8'));
  const filtered = onlyCase ? tests.filter((t) => t.id === onlyCase) : tests;
  if (!filtered.length) process.exit(1);

  const runId = new Date().toISOString().replace(/[:.]/g, '-');
  const runDir = path.join(ROOT, 'outputs', runId);
  await fs.mkdir(runDir, { recursive: true });

  const allComparisons = [];

  for (const testCase of filtered) {
    console.log(`\n📋 ${testCase.id}`);
    const modeResults = [];

    for (const mode of PROMPT_MODES) {
      process.stdout.write(`   ${mode.padEnd(18)} `);
      const result = await runMode(testCase, mode);
      modeResults.push(result);
      const icon = result.ok ? '✓' : '✗';
      console.log(`${icon} score ${result.score}${result.errors[0] ? ` (${result.errors[0]})` : ''}`);

      await fs.writeFile(
        path.join(runDir, `${testCase.id}__${mode}.raw.txt`),
        result.raw || result.errors.join('\n')
      );
      if (result.parsed) {
        await fs.writeFile(
          path.join(runDir, `${testCase.id}__${mode}.json`),
          JSON.stringify({ testCase, result }, null, 2)
        );
      }
    }

    const ranking = rankModesForTask(modeResults);
    const heuristic = suggestModeForTaskTraits({
      ...testCase.taskTraits,
      needsIDD: testCase.escalationState === 'Escalated',
      constraintProfile: testCase.constraintProfile,
    });

    const comparison = {
      testCaseId: testCase.id,
      task: testCase.task,
      taskTraits: testCase.taskTraits,
      matrix: {
        taskScope: testCase.taskScope,
        escalationState: testCase.escalationState,
        constraintProfile: testCase.constraintProfile,
      },
      modeResults: modeResults.map((r) => ({
        promptMode: r.promptMode,
        score: r.score,
        ok: r.ok,
        breakdown: r.breakdown,
        violations: r.violations?.length ?? 0,
      })),
      ranking: ranking.ranked,
      evalWinner: ranking.winner,
      evalWinnerScore: ranking.winnerScore,
      heuristicSuggestion: heuristic,
      agree: ranking.winner === heuristic,
    };
    allComparisons.push(comparison);

    await fs.writeFile(
      path.join(runDir, `${testCase.id}__comparison.json`),
      JSON.stringify(comparison, null, 2)
    );

    console.log(`   → Best: ${ranking.winner} (${ranking.winnerScore}) · heuristic: ${heuristic}${comparison.agree ? ' ✓' : ' ≠'}`);
  }

  const summary = {
    runId,
    at: new Date().toISOString(),
    mode: apiKey ? 'live' : 'mock',
    promptModes: PROMPT_MODES,
    comparisons: allComparisons,
  };

  await fs.writeFile(path.join(runDir, 'summary.json'), JSON.stringify(summary, null, 2));
  const md = buildReport(summary);
  await fs.writeFile(path.join(runDir, 'report.md'), md);
  await fs.writeFile(path.join(runDir, `validation-report-${runId}.docx`), await buildDocx(summary));

  console.log('\n' + '─'.repeat(48));
  console.log(`Output: ${runDir}`);
  console.log(`Report: report.md + validation-report-${runId}.docx`);
}

function buildReport(summary) {
  let md = `# Prompt Mode Comparison Report\n\nRun: \`${summary.runId}\`\n\n`;
  md += `Compared modes: ${summary.promptModes.join(', ')}\n\n`;
  for (const c of summary.comparisons) {
    md += `## ${c.testCaseId}\n`;
    md += `Task: ${c.task}\n`;
    md += `Traits: ${JSON.stringify(c.taskTraits)}\n\n`;
    md += `| Mode | Score | OK |\n|------|-------|----|\n`;
    for (const r of c.ranking) {
      md += `| ${r.promptMode} | ${r.score} | ${r.ok ? 'yes' : 'no'} |\n`;
    }
    md += `\n**Eval winner:** ${c.evalWinner} (${c.evalWinnerScore})\n`;
    md += `**Heuristic:** ${c.heuristicSuggestion}${c.agree ? '' : ' (differs from eval)'}\n\n`;
  }
  return md;
}

async function buildDocx(summary) {
  const children = [
    new Paragraph({ text: 'Prompt Mode Comparison', heading: HeadingLevel.HEADING_1 }),
  ];
  for (const c of summary.comparisons) {
    children.push(new Paragraph({ text: c.testCaseId, heading: HeadingLevel.HEADING_2 }));
    children.push(
      new Paragraph({
        children: [new TextRun(`Winner: ${c.evalWinner} (${c.evalWinnerScore})`)],
      })
    );
    for (const r of c.ranking) {
      children.push(
        new Paragraph({
          children: [new TextRun(`${r.promptMode}: ${r.score} ${r.ok ? 'OK' : 'FAIL'}`)],
        })
      );
    }
  }
  return Packer.toBuffer(new Document({ sections: [{ children }] }));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
