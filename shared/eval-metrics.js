import { validatePlan } from './validators.js';
import { PROMPT_MODE_META, STEP_COUNT } from './prompts.js';
import { stepAction } from './step-utils.js';

/**
 * Score a single LLM response for eval comparison across prompt modes.
 * Higher = better (max ~100).
 */
export function scoreResponse(parsed, { promptMode, taskTraits = {} }) {
  const meta = PROMPT_MODE_META[promptMode] || {};
  const needsIDD =
    taskTraits.needsIDD === true || taskTraits.escalationState === 'Escalated';
  const validation = validatePlan(parsed, { escalated: true });

  let score = 0;
  const breakdown = {};

  breakdown.parseStructure = parsed?.steps?.length > 0 ? 25 : 0;
  score += breakdown.parseStructure;

  const passWeight = 35;
  const violationPenalty = Math.min(validation.violations.length * 6, passWeight);
  breakdown.guardrails = Math.max(0, passWeight - violationPenalty);
  score += breakdown.guardrails;

  const n = parsed?.steps?.length ?? 0;
  breakdown.stepCount = n === STEP_COUNT ? 20 : n >= 3 && n <= 8 ? 10 : 0;
  score += breakdown.stepCount;

  const lengths = (parsed?.steps || []).map((s) =>
    stepAction(s).split(/\s+/).filter(Boolean).length
  );
  const avg = lengths.length ? lengths.reduce((a, b) => a + b, 0) / lengths.length : 99;
  breakdown.brevity = avg <= 18 ? 15 : avg <= 25 ? 10 : avg <= 30 ? 5 : 0;
  score += breakdown.brevity;

  breakdown.modeFit = 0;
  if (promptMode === 'few-shot') breakdown.modeFit = 10;
  else if (promptMode === 'cot-full' && taskTraits.complexity === 'high') breakdown.modeFit = 9;
  else if (promptMode === 'zero-shot-cot') breakdown.modeFit = 8;
  else if (promptMode === 'one-shot') breakdown.modeFit = 7;
  else if (promptMode === 'zero-shot' && !needsIDD) breakdown.modeFit = 6;
  if (meta.cot && taskTraits.complexity === 'high') breakdown.modeFit = Math.max(breakdown.modeFit, 8);
  score += breakdown.modeFit;

  return {
    score: Math.round(score),
    breakdown,
    validation,
    ok: validation.ok && breakdown.parseStructure > 0,
  };
}

export function rankModesForTask(modeResults) {
  const sorted = [...modeResults].sort((a, b) => b.score - a.score);
  return {
    ranked: sorted.map((r) => ({
      promptMode: r.promptMode,
      score: r.score,
      ok: r.ok,
    })),
    winner: sorted[0]?.promptMode ?? null,
    winnerScore: sorted[0]?.score ?? 0,
  };
}
