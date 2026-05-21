import { buildPromptByMode } from '../../shared/prompts.js';
import { parseStepsJson } from '../../shared/validators.js';
import { normalizePlan } from '../../shared/step-utils.js';
import { mockStepsForMode } from '../../shared/mock-steps.js';

export async function queryWithMode(testCase, promptMode, apiKey, baseUrl) {
  const { system, user, mode, escalated } = buildPromptByMode(promptMode, {
    task: testCase.task || testCase.taskScope,
    constraintProfile: testCase.constraintProfile,
    repromptContext: testCase.repromptContext,
  });

  const engine = process.env.LLM_ENGINE || testCase.llmEngine || 'mock';

  if (engine === 'mock' || !apiKey) {
    const steps = mockStepsForMode(promptMode, testCase.task || testCase.taskScope);
    const payload = { steps, meta: { promptMode: mode } };
    return { raw: JSON.stringify(payload, null, 2), mode, escalated, engine: 'mock' };
  }

  const model = engine === 'gpt-4o' ? 'gpt-4o' : 'gpt-4o-mini';
  const res = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature: escalated ? 0.2 : 0.5,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user },
      ],
    }),
  });

  if (!res.ok) throw new Error(`API ${res.status}: ${await res.text()}`);
  const data = await res.json();
  return {
    raw: data.choices?.[0]?.message?.content ?? '',
    mode,
    escalated,
    engine: model,
  };
}

export function parseResponse(raw) {
  const result = parseStepsJson(raw);
  if (result.ok) {
    result.parsed = normalizePlan(result.parsed);
  }
  return result;
}
