import {
  buildPromptByMode,
  defaultWorkerPromptMode,
  REPROMPT_MODE,
} from '@shared/prompts.js';
import { parseStepsJson } from '@shared/validators.js';
import { normalizePlan, stepAction } from '@shared/step-utils.js';
import { mockStepsForMode } from '@shared/mock-steps.js';

async function callOpenAI(messages, model, temperature) {
  const key = import.meta.env.VITE_OPENAI_API_KEY;
  const base = import.meta.env.VITE_OPENAI_BASE_URL || 'https://api.openai.com/v1';
  const res = await fetch(`${base}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${key}`,
    },
    body: JSON.stringify({ model, messages, temperature }),
  });
  if (!res.ok) throw new Error(`${res.status}: ${await res.text()}`);
  const data = await res.json();
  return data.choices?.[0]?.message?.content ?? '';
}

function finishParse(raw, mode, escalated) {
  const parsed = parseStepsJson(raw);
  if (!parsed.ok) throw new Error(parsed.error);
  const plan = normalizePlan(parsed.parsed);
  return { steps: plan.steps, raw, mode, escalated };
}

export async function generateSteps({
  task,
  promptMode = defaultWorkerPromptMode(),
  constraintProfile = 'None',
  repromptContext,
  fromStepIndex,
  model,
}) {
  const { system, user, mode, escalated } = buildPromptByMode(promptMode, {
    task,
    constraintProfile,
    repromptContext,
    fromStepIndex,
  });

  if (!import.meta.env.VITE_OPENAI_API_KEY || model === 'mock') {
    await new Promise((r) => setTimeout(r, 400));
    const steps = mockStepsForMode(mode, task);
    return {
      steps,
      raw: JSON.stringify({ steps, meta: { promptMode: mode } }),
      mode,
      escalated,
    };
  }

  const m = model === 'gpt-4o' ? 'gpt-4o' : 'gpt-4o-mini';
  const raw = await callOpenAI(
    [
      { role: 'system', content: system },
      { role: 'user', content: user },
    ],
    m,
    escalated ? 0.2 : 0.5
  );
  return finishParse(raw, mode, escalated);
}

export async function coachRegenerateRemaining({
  task,
  previousSteps,
  stepIndex,
  coachNotes,
  constraintProfile,
  model,
}) {
  const previousOutput = { steps: previousSteps };
  const rejectionReason =
    coachNotes?.trim() ||
    'Steps need to be simpler and more concrete for this worker.';

  return generateSteps({
    task,
    promptMode: REPROMPT_MODE,
    constraintProfile,
    repromptContext: {
      task,
      previousOutput,
      rejectionReason,
      fixAll: !coachNotes?.trim(),
    },
    fromStepIndex: stepIndex,
    model,
  });
}

export async function rephraseStep({ instruction, stepIndex, model }) {
  const { system, user } = buildPromptByMode('few-shot', {
    task: `Rephrase in different words. Same meaning.\nOriginal: "${instruction}"\nReturn ONE step in the standard JSON steps array.`,
    constraintProfile: 'None',
  });
  if (!import.meta.env.VITE_OPENAI_API_KEY || model === 'mock') {
    return {
      instruction: instruction.replace(/^Pick up/i, 'Grasp').replace(/^Walk/i, 'Move'),
    };
  }
  const raw = await callOpenAI(
    [
      { role: 'system', content: system },
      { role: 'user', content: user },
    ],
    'gpt-4o-mini',
    0.3
  );
  const parsed = parseStepsJson(raw);
  if (!parsed.ok) throw new Error(parsed.error);
  const step = normalizePlan(parsed.parsed).steps[0];
  return { instruction: stepAction(step) };
}
