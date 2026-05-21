import { normalizePlan, stepAction } from './step-utils.js';
import { STEP_COUNT } from './prompts.js';

const BANNED = /\b(easy|just|simple|simply)\b/i;
const COMPOUND = /\b(and then|then |after that|,\s*and\b)/i;
const PASSIVE = /\b(is |are |was |were |should be |must be )\b/i;

export function parseStepsJson(raw) {
  const text = (raw || '').trim();

  const jsonTag = text.match(/<json>([\s\S]*?)<\/json>/i);
  const candidate = jsonTag ? jsonTag[1].trim() : text;

  const objMatch = candidate.match(/\{[\s\S]*\}/);
  const arrMatch = candidate.match(/\[[\s\S]*\]/);

  let parsed;
  try {
    if (objMatch) {
      parsed = JSON.parse(objMatch[0]);
    } else if (arrMatch) {
      parsed = { steps: JSON.parse(arrMatch[0]) };
    } else {
      return { ok: false, error: 'No JSON in response', raw: text };
    }
  } catch (e) {
    return { ok: false, error: e.message, raw: text };
  }

  if (Array.isArray(parsed)) {
    parsed = { steps: parsed };
  }
  if (!Array.isArray(parsed.steps)) {
    return { ok: false, error: 'Missing steps array', raw: text, parsed };
  }

  const normalized = normalizePlan(parsed);
  return { ok: true, parsed: normalized, raw: text };
}

export function validateStep(step, { escalated = true } = {}) {
  const instruction = stepAction(step);
  const violations = [];

  if (!instruction) violations.push('empty human_action');
  if (!step.ui_label?.trim()) violations.push('missing ui_label');
  if (!step.tts_narrative?.trim()) violations.push('missing tts_narrative');
  if (!step.robot_cmd?.type) violations.push('missing robot_cmd.type');

  if (instruction.split(/\s+/).length > 28) violations.push('human_action too long');
  if (BANNED.test(instruction) || BANNED.test(step.tts_narrative || '')) {
    violations.push('banned word (easy/just/simple)');
  }
  if (COMPOUND.test(instruction)) violations.push('possible combined steps');
  if (escalated && PASSIVE.test(instruction)) violations.push('passive voice');
  if (instruction.split(/[.!?]+/).filter(Boolean).length > 1) {
    violations.push('multiple sentences in human_action');
  }

  return { ok: violations.length === 0, violations, instruction };
}

export function validatePlan(parsed, opts = {}) {
  const escalated = opts.escalated ?? parsed?.meta?.escalated ?? true;
  const stepResults = parsed.steps.map((s, i) => ({
    index: i,
    ...validateStep(s, { escalated }),
  }));
  const violations = stepResults.flatMap((r) =>
    r.violations.map((rule) => ({ step: r.index, rule }))
  );

  const n = parsed.steps.length;
  if (n !== STEP_COUNT) {
    violations.push({ step: -1, rule: `expected ${STEP_COUNT} steps, got ${n}` });
  }

  const structuralOk = stepResults.every((r) => r.ok) && n === STEP_COUNT;
  return {
    ok: structuralOk,
    stepResults,
    violations,
    escalated,
  };
}

export function vocabularyDistance(a, b) {
  const tok = (s) =>
    new Set(
      s
        .toLowerCase()
        .replace(/[^\w\s]/g, '')
        .split(/\s+/)
        .filter(Boolean)
    );
  const A = tok(a);
  const B = tok(b);
  let inter = 0;
  for (const w of A) if (B.has(w)) inter++;
  const union = new Set([...A, ...B]).size;
  return union ? 1 - inter / union : 0;
}
