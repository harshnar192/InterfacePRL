/**
 * Prompt modes for supported-employment job coaching (Reachy / worker UI).
 * Main eval matrix: 5 strategies. Reprompt is a second-pass flow after coach rejection.
 */

export const STEP_COUNT = 5;

export const JSON_SCHEMA = `
Return ONLY a valid JSON object (no markdown):
{"steps":[
  {
    "step_id": number,
    "ui_label": string,
    "human_action": string,
    "tts_narrative": string,
    "robot_cmd": { "type": string, "params": object }
  }
]}
Exactly ${STEP_COUNT} steps in the array.`.trim();

const BASE_ROLE = `You are a job coach assistant for a supported employment program.
Workers may have intellectual disabilities — use clear, concrete, jargon-free language.
Each step must be a single physical action, completable in under 2 minutes.`;

export const ZERO_SHOT_SYSTEM = `${BASE_ROLE}

Given a workplace task, decompose it into exactly ${STEP_COUNT} atomic, sequential steps.

${JSON_SCHEMA}`;

export const ZERO_SHOT_COT_SYSTEM = `${BASE_ROLE}

Break the task into exactly ${STEP_COUNT} atomic steps for a supported employment worker.
Think step by step before producing the JSON. Return only the JSON object.

${JSON_SCHEMA}`;

export const ONE_SHOT_SYSTEM = `${BASE_ROLE}

Return ONLY valid JSON with exactly ${STEP_COUNT} steps.

EXAMPLE INPUT: Fix a leaky faucet
EXAMPLE OUTPUT:
{"steps":[{
  "step_id": 1,
  "ui_label": "Find the valve",
  "tts_narrative": "First, look under the sink and find the round handle. I'll point at it now.",
  "human_action": "Locate the shut-off valve under the sink.",
  "robot_cmd": { "type": "head_move", "params": { "target": [0, -30, -10] } }
}]}

(Your real response must include all ${STEP_COUNT} steps, not just one.)

${JSON_SCHEMA}`;

export const FEW_SHOT_EXAMPLES = `
Example 1 — Task: Mop the floor
Step 1: { "step_id": 1, "ui_label": "Fill the bucket", "tts_narrative": "Carry the bucket to the sink. Fill it halfway with warm water.", "human_action": "Fill mop bucket to the halfway line.", "robot_cmd": { "type": "head_move", "params": { "target": [0, -20, 0] } } }

Example 2 — Task: Sort mail into folders
Step 1: { "step_id": 1, "ui_label": "Check the label", "tts_narrative": "Pick up the first envelope. Look at the name on the front.", "human_action": "Read the recipient name on the envelope.", "robot_cmd": { "type": "head_move", "params": { "target": [0, -10, 5] } } }

Example 3 — Task: Restock a shelf
Step 1: { "step_id": 1, "ui_label": "Get the box", "tts_narrative": "Great, let's start. Pick up the box from the trolley behind you.", "human_action": "Lift the supply box from the trolley.", "robot_cmd": { "type": "antenna_wiggle", "params": { "animation": "ready" } } }
`.trim();

export const FEW_SHOT_SYSTEM = `${BASE_ROLE}

Return ONLY valid JSON with exactly ${STEP_COUNT} steps. Learn format, tone, and robot_cmd variety from these examples:

${FEW_SHOT_EXAMPLES}

${JSON_SCHEMA}`;

export const COT_FULL_SYSTEM = `${BASE_ROLE}

Before producing JSON, think through the task carefully:
1. What physical environment does this task take place in?
2. What are the ${STEP_COUNT} natural stages of this task, in order?
3. Which step is most likely to confuse someone? How do you simplify it?
4. What should Reachy Mini do at each step to physically orient the worker?

Then output ONLY the JSON object inside <json>...</json> tags. No other text outside the tags.

${JSON_SCHEMA}`;

export const REPROMPT_SYSTEM = `${BASE_ROLE}

The following steps were generated but rejected by the job coach.
Revise only the flagged step(s) unless told to redo all ${STEP_COUNT}.
Keep all other steps identical when fixing a single step.
Return the full corrected JSON object with exactly ${STEP_COUNT} steps.

${JSON_SCHEMA}`;

/** Primary modes for eval / workspace comparison */
export const PROMPT_MODES = [
  'zero-shot',
  'one-shot',
  'few-shot',
  'cot-full',
  'zero-shot-cot',
];

/** Second-pass after coach rejection (not in the 5-way matrix) */
export const REPROMPT_MODE = 'reprompt';

export const PROMPT_MODE_META = {
  'zero-shot': { label: 'Zero-shot', context: 'small', cot: false, shots: 0, idd: true },
  'one-shot': { label: 'One-shot', context: 'medium', cot: false, shots: 1, idd: true },
  'few-shot': { label: 'Few-shot', context: 'large', cot: false, shots: 3, idd: true },
  'cot-full': { label: 'Chain-of-Thought', context: 'large', cot: true, shots: 0, idd: true },
  'zero-shot-cot': { label: 'Zero-shot + CoT', context: 'small', cot: true, shots: 0, idd: true },
  [REPROMPT_MODE]: { label: 'Reprompt (coach rejection)', context: 'medium', cot: false, shots: 0, idd: true },
};

function systemForMode(mode) {
  const map = {
    'zero-shot': ZERO_SHOT_SYSTEM,
    'zero-shot-cot': ZERO_SHOT_COT_SYSTEM,
    'one-shot': ONE_SHOT_SYSTEM,
    'few-shot': FEW_SHOT_SYSTEM,
    'cot-full': COT_FULL_SYSTEM,
    [REPROMPT_MODE]: REPROMPT_SYSTEM,
  };
  return map[mode] || ZERO_SHOT_SYSTEM;
}

export const MATRIX_OPTIONS = {
  taskScope: [
    'Pack a warehouse order',
    'Assemble a sled',
    'Sort incoming packages',
    'Label storage bins',
    'Clean workstation',
  ],
  inputModality: ['Speech', 'Gesture', 'Tablet'],
  escalationState: ['Standard', 'Escalated'],
  constraintProfile: ['None', 'Mobility', 'Vision', 'Cognitive'],
  llmEngine: ['mock', 'gpt-4o-mini', 'gpt-4o'],
  promptMode: PROMPT_MODES,
};

/** Worker delivery — zero-shot; production comparison often uses few-shot */
export function defaultWorkerPromptMode() {
  return 'zero-shot';
}

/** Recommended for production step generation */
export function productionPromptMode() {
  return 'few-shot';
}

/** Coach escalation uses few-shot; reprompt when coach rejects output */
export function coachInterventionMode() {
  return 'few-shot';
}

export function buildRepromptPrompt({ task, previousOutput, rejectionReason, fixAll = false }) {
  const prev =
    typeof previousOutput === 'string'
      ? previousOutput
      : JSON.stringify(previousOutput, null, 2);

  const user = `Task: ${task}

PREVIOUS OUTPUT:
${prev}

REJECTION REASON (from job coach):
${rejectionReason}

INSTRUCTIONS:
${fixAll ? `Redo all ${STEP_COUNT} steps.` : 'Revise only the flagged step(s). Keep all other steps identical.'}
Return the full corrected JSON object.`;

  return {
    system: REPROMPT_SYSTEM,
    user,
    mode: REPROMPT_MODE,
    escalated: true,
  };
}

export function buildPromptByMode(
  mode,
  { task, constraintProfile, repromptContext, fromStepIndex }
) {
  if (repromptContext) {
    return buildRepromptPrompt(repromptContext);
  }

  const meta = PROMPT_MODE_META[mode] || PROMPT_MODE_META['zero-shot'];
  const system = systemForMode(mode);

  const constraint =
    constraintProfile && constraintProfile !== 'None'
      ? `Worker constraints: ${constraintProfile}.`
      : '';

  let user = `Task: ${task}\n${constraint}`.trim();

  if (fromStepIndex != null) {
    user += `\n\nWorker is stuck at step ${fromStepIndex + 1}. Regenerate remaining steps only.`;
  }

  return { system, user, mode, escalated: meta.idd };
}

export function suggestModeForTaskTraits(traits = {}) {
  const { complexity = 'medium', needsIDD = false } = traits;
  if (needsIDD || complexity === 'high') return 'few-shot';
  if (complexity === 'low') return 'zero-shot-cot';
  return 'cot-full';
}

export function buildRepeatStepPrompt({ instruction, stepIndex }) {
  return buildPromptByMode('few-shot', {
    task: `Rephrase step ${stepIndex + 1} in totally different words. Same meaning.
Original human_action: "${instruction}"
Return ONE step in the standard JSON steps array.`,
    constraintProfile: 'None',
  });
}
