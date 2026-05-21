import { useState, useEffect, useRef, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { generateSteps, coachRegenerateRemaining } from '../lib/llm.js';
import {
  PROMPT_MODES,
  PROMPT_MODE_META,
  STEP_COUNT,
  defaultWorkerPromptMode,
  productionPromptMode,
  REPROMPT_MODE,
} from '@shared/prompts.js';
import { stepAction, stepTts } from '@shared/step-utils.js';

const PHASE = {
  IDLE: 'idle',
  GENERATING: 'generating',
  WORKER: 'worker',
  CHECK_IN: 'check-in',
  COACH: 'coach',
  DONE: 'done',
  COMPARE: 'compare',
};

const STALL_SECONDS = Number(import.meta.env.VITE_STALL_SECONDS) || 60;

function stepsToText(steps) {
  return steps.map((s) => stepAction(s)).join('\n');
}

function textToSteps(text) {
  return text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map((human_action, i) => ({
      step_id: i + 1,
      ui_label: `Step ${i + 1}`,
      human_action,
      tts_narrative: human_action,
      robot_cmd: { type: 'head_move', params: { target: [0, -10, 0] } },
      id: i + 1,
      instruction: human_action,
    }));
}

export default function Workspace() {
  const [phase, setPhase] = useState(PHASE.IDLE);
  const [task, setTask] = useState('Assemble a sled at bench 3');
  const [steps, setSteps] = useState([]);
  const [stepIndex, setStepIndex] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [promptMode, setPromptMode] = useState(defaultWorkerPromptMode());
  const [coachNotes, setCoachNotes] = useState('');
  const [coachEditText, setCoachEditText] = useState('');
  const [stallSeconds, setStallSeconds] = useState(0);
  const [compareResults, setCompareResults] = useState(null);
  const [compareLoading, setCompareLoading] = useState(false);
  const stepStartedAt = useRef(Date.now());
  const isLiveLlm = Boolean(import.meta.env.VITE_OPENAI_API_KEY?.trim());
  const model = isLiveLlm ? 'gpt-4o-mini' : 'mock';

  const resetStallTimer = useCallback(() => {
    stepStartedAt.current = Date.now();
    setStallSeconds(0);
  }, []);

  useEffect(() => {
    if (phase !== PHASE.WORKER) return;
    resetStallTimer();
    const tick = setInterval(() => {
      const elapsed = Math.floor((Date.now() - stepStartedAt.current) / 1000);
      setStallSeconds(elapsed);
      if (elapsed >= STALL_SECONDS && phase === PHASE.WORKER) {
        setPhase(PHASE.CHECK_IN);
      }
    }, 1000);
    return () => clearInterval(tick);
  }, [phase, stepIndex, resetStallTimer]);

  async function runAllPromptModes() {
    setError('');
    setCompareLoading(true);
    setCompareResults(null);
    setPhase(PHASE.COMPARE);
    const results = [];
    try {
      for (const mode of PROMPT_MODES) {
        try {
          const out = await generateSteps({ task, promptMode: mode, model });
          results.push({
            promptMode: mode,
            ok: true,
            steps: out.steps,
            raw: out.raw,
          });
        } catch (err) {
          results.push({ promptMode: mode, ok: false, error: err.message });
        }
      }
      setCompareResults({ task, at: new Date().toISOString(), engine: model, results });
    } catch (e) {
      setError(e.message);
      setPhase(PHASE.IDLE);
    } finally {
      setCompareLoading(false);
    }
  }

  function downloadCompareJson() {
    if (!compareResults) return;
    const blob = new Blob([JSON.stringify(compareResults, null, 2)], {
      type: 'application/json',
    });
    const slug = task.slice(0, 40).replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'task';
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${slug}-all-modes.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  const nodeSaveCmd = `cd testing-backend && npm run task:all:mock -- "${task.replace(/"/g, '\\"')}"`;

  async function startTask() {
    setError('');
    setLoading(true);
    setPhase(PHASE.GENERATING);
    try {
      const out = await generateSteps({
        task,
        promptMode: defaultWorkerPromptMode(),
        model,
      });
      setSteps(out.steps);
      setPromptMode(out.mode);
      setStepIndex(0);
      setPhase(PHASE.WORKER);
      resetStallTimer();
    } catch (e) {
      setError(e.message);
      setPhase(PHASE.IDLE);
    } finally {
      setLoading(false);
    }
  }

  function speak() {
    const s = steps[stepIndex];
    if (!s) return;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(new SpeechSynthesisUtterance(stepTts(s)));
    resetStallTimer();
  }

  function confirmReady() {
    resetStallTimer();
    if (stepIndex < steps.length - 1) {
      setStepIndex((i) => i + 1);
    } else {
      setPhase(PHASE.DONE);
    }
  }

  function imFineContinue() {
    setPhase(PHASE.WORKER);
    resetStallTimer();
  }

  function callJobCoach() {
    setCoachEditText(stepsToText(steps.slice(stepIndex)));
    setPromptMode(REPROMPT_MODE);
    setPhase(PHASE.COACH);
  }

  async function applyCoachAndResume() {
    setLoading(true);
    setError('');
    try {
      if (coachNotes.trim()) {
        const out = await coachRegenerateRemaining({
          task,
          previousSteps: steps,
          stepIndex,
          coachNotes,
          constraintProfile: 'Cognitive',
          model,
        });
        const head = steps.slice(0, stepIndex);
        setSteps([...head, ...out.steps]);
        setPromptMode(out.mode);
      } else {
        const tail = textToSteps(coachEditText);
        const head = steps.slice(0, stepIndex);
        setSteps([...head, ...tail]);
      }
      setCoachNotes('');
      setPromptMode(defaultWorkerPromptMode());
      setPhase(PHASE.WORKER);
      resetStallTimer();
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  const phaseLabel = phase;

  return (
    <div className="layout">
      <nav className="nav-top">
        <Link to="/" className="btn ghost" style={{ padding: '0.4rem 0.75rem', fontSize: '0.85rem' }}>
          ← Home
        </Link>
      </nav>

      <p className={`engine-badge ${isLiveLlm ? 'engine-live' : 'engine-mock'}`} role="status">
        {isLiveLlm
          ? 'Live LLM — each mode calls OpenAI with a different prompt'
          : 'Mock LLM — no API key yet; showing sample differences per mode (not real GPT output)'}
      </p>

      {phase !== PHASE.WORKER && phase !== PHASE.CHECK_IN && phase !== PHASE.COMPARE && (
        <>
          <h1>Workspace</h1>
          <span className={`phase ${phaseLabel}`}>Phase: {phaseLabel}</span>
          {phase !== PHASE.IDLE && <span className="badge">{promptMode}</span>}
          <p className="hint workspace-intro">
            Steps go live immediately — job coach only when worker needs help or is stuck.
          </p>
        </>
      )}

      {phase === PHASE.IDLE && (
        <>
          <div className="card">
            <label>Task</label>
            <input value={task} onChange={(e) => setTask(e.target.value)} />
            <div className="btn-row">
              <button type="button" className="btn" onClick={startTask} disabled={loading}>
                Start task (worker — {defaultWorkerPromptMode()})
              </button>
            </div>
            <p className="hint">
              Worker flow: {defaultWorkerPromptMode()} ({STEP_COUNT} steps). Production default:{' '}
              {productionPromptMode()}. Stall check-in after {STALL_SECONDS}s.
            </p>
          </div>
          <div className="card">
            <h2>Compare all prompt modes</h2>
            <p className="hint">
              Runs every mode for the same task: {PROMPT_MODES.join(' · ')}
            </p>
            <div className="btn-row">
              <button
                type="button"
                className="btn ghost"
                onClick={runAllPromptModes}
                disabled={compareLoading || loading}
              >
                Run all modes
              </button>
            </div>
            <p className="hint mono-hint">
              Save to Node file: <code>{nodeSaveCmd}</code>
              <br />
              Output: <code>testing-backend/outputs/last-task-all-modes.json</code>
            </p>
          </div>
        </>
      )}

      {phase === PHASE.COMPARE && (
        <div className="card compare-card">
          <nav className="nav-top compare-nav">
            <Link to="/" className="btn ghost" style={{ padding: '0.4rem 0.75rem', fontSize: '0.85rem' }}>
              ← Home
            </Link>
            <button
              type="button"
              className="btn ghost"
              style={{ padding: '0.4rem 0.75rem', fontSize: '0.85rem' }}
              onClick={() => {
                setPhase(PHASE.IDLE);
                setCompareResults(null);
              }}
            >
              ← Workspace
            </button>
          </nav>
          <h2>Compare prompt modes</h2>
          <p className="card-intro">{task}</p>
          {!import.meta.env.VITE_OPENAI_API_KEY && (
            <p className="hint compare-mock-note">
              Mock mode: each mode shows <strong>different illustrative</strong> steps. Add{' '}
              <code>VITE_OPENAI_API_KEY</code> in <code>.env.local</code> for real LLM differences.
            </p>
          )}
          {compareLoading && <p className="hint">Running {PROMPT_MODES.length} modes…</p>}
          {compareResults && (
            <>
              <div className="mode-grid">
                {compareResults.results.map((r) => (
                  <details key={r.promptMode} className="mode-panel">
                    <summary>
                      <span className="badge">
                        {PROMPT_MODE_META[r.promptMode]?.label || r.promptMode}
                      </span>
                      {r.ok ? ` · ${r.steps?.length ?? 0} steps` : ` · ${r.error || 'failed'}`}
                    </summary>
                    {r.ok ? (
                      <ol className="step-list">
                        {r.steps.map((s) => (
                          <li key={s.step_id ?? s.id}>
                            <strong>{s.ui_label}</strong> — {stepAction(s)}
                          </li>
                        ))}
                      </ol>
                    ) : (
                      <p className="hint">No steps returned</p>
                    )}
                  </details>
                ))}
              </div>
              <div className="btn-row">
                <button type="button" className="btn" onClick={downloadCompareJson}>
                  Download JSON
                </button>
                <button
                  type="button"
                  className="btn ghost"
                  onClick={() => {
                    setPhase(PHASE.IDLE);
                    setCompareResults(null);
                  }}
                >
                  Back
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {phase === PHASE.GENERATING && (
        <div className="card">
          <p className="hint">Building steps with {defaultWorkerPromptMode()}…</p>
        </div>
      )}

      {phase === PHASE.WORKER && (
        <div className="card worker-card">
          <div className="worker-progress">
            <span className="worker-progress-label">
              Step {stepIndex + 1} of {steps.length}
            </span>
            {stallSeconds > 0 && (
              <span className="worker-timer" aria-live="polite">
                {stallSeconds}s
              </span>
            )}
          </div>

          <div className="step-hero">{stepAction(steps[stepIndex])}</div>

          <div className="worker-actions" role="group" aria-label="What to do now">
            <button type="button" className="worker-action" onClick={speak}>
              <span className="worker-action-num" aria-hidden>
                1
              </span>
              <span className="worker-action-text">Hear it</span>
            </button>
            <button type="button" className="worker-action worker-action-primary" onClick={confirmReady}>
              <span className="worker-action-num" aria-hidden>
                2
              </span>
              <span className="worker-action-text">I&apos;m done — next step</span>
            </button>
          </div>

          <button type="button" className="worker-help" onClick={callJobCoach}>
            Need the job coach?
          </button>
        </div>
      )}

      {phase === PHASE.CHECK_IN && (
        <div className="card alert-card worker-card">
          <p className="worker-checkin-title">Taking a while — are you okay?</p>
          <p className="worker-checkin-sub">No rush. Keep going or ask for a coach.</p>
          <div className="worker-actions" role="group" aria-label="Check-in choices">
            <button type="button" className="worker-action worker-action-primary" onClick={imFineContinue}>
              <span className="worker-action-num" aria-hidden>
                1
              </span>
              <span className="worker-action-text">I&apos;m fine — continue</span>
            </button>
            <button type="button" className="worker-action worker-action-warn" onClick={callJobCoach}>
              <span className="worker-action-num" aria-hidden>
                2
              </span>
              <span className="worker-action-text">I need the job coach</span>
            </button>
          </div>
        </div>
      )}

      {phase === PHASE.COACH && (
        <div className="card coach-card">
          <h2>Job coach</h2>
          <p className="hint">
            Worker was overwhelmed or asked for help. Add coach rejection notes to run the{' '}
            <strong>reprompt</strong> loop (previous JSON + reason, max 3 retries in production).
            Or edit remaining steps manually.
          </p>
          <label>Remaining steps (one per line)</label>
          <textarea value={coachEditText} onChange={(e) => setCoachEditText(e.target.value)} />
          <label>Coach notes for LLM (optional)</label>
          <textarea
            value={coachNotes}
            onChange={(e) => setCoachNotes(e.target.value)}
            placeholder="What is confusing? Wrong location?"
          />
          <div className="btn-row">
            <button type="button" className="btn success" onClick={applyCoachAndResume} disabled={loading}>
              Apply & return to worker
            </button>
            <button type="button" className="btn ghost" onClick={() => setPhase(PHASE.WORKER)}>
              Cancel
            </button>
          </div>
        </div>
      )}

      {phase === PHASE.DONE && (
        <div className="card">
          <h2>Task complete</h2>
          <button
            type="button"
            className="btn"
            onClick={() => {
              setPhase(PHASE.IDLE);
              setStepIndex(0);
              setSteps([]);
              setCoachNotes('');
            }}
          >
            New task
          </button>
        </div>
      )}

      {error && <p style={{ color: 'var(--danger)' }}>{error}</p>}
    </div>
  );
}
