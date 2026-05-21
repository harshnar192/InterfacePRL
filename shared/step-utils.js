/** Display / TTS text for a step (supports legacy `instruction` field). */
export function stepAction(step) {
  return (step?.human_action || step?.instruction || '').trim();
}

export function stepLabel(step) {
  return (step?.ui_label || stepAction(step) || 'Step').trim();
}

export function stepTts(step) {
  return (step?.tts_narrative || stepAction(step)).trim();
}

/** Normalize LLM output to the supported employment step shape (+ legacy aliases). */
export function normalizeStep(step, index = 0) {
  const human_action = stepAction(step);
  const step_id = step.step_id ?? step.id ?? index + 1;
  return {
    step_id,
    ui_label: step.ui_label || `Step ${step_id}`,
    human_action,
    tts_narrative: stepTts(step) || human_action,
    robot_cmd: step.robot_cmd ?? { type: 'head_move', params: { target: [0, -10, 0] } },
    id: step_id,
    instruction: human_action,
  };
}

export function normalizePlan(parsed) {
  const rawSteps = Array.isArray(parsed) ? parsed : parsed?.steps;
  if (!rawSteps?.length) return parsed;
  const steps = rawSteps.map((s, i) => normalizeStep(s, i));
  return { ...(Array.isArray(parsed) ? {} : parsed), steps };
}
