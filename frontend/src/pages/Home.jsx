/**
 * Home — how to run the prompt-mode experiment (browser + Node).
 */
import { Link } from 'react-router-dom';
import { PROMPT_MODES, STEP_COUNT } from '@shared/prompts.js';

export default function Home() {
  return (
    <div className="layout home">
      <header className="home-hero">
        <p className="home-eyebrow">Job Coach Orchestrator</p>
        <h1>Experiment runbook</h1>
        <p className="lead">
          Compare five prompt strategies on the same workplace task. Follow the steps below so each
          run produces valid JSON, distinct mode outputs, and saved results.
        </p>
      </header>

      <nav className="home-actions" aria-label="Open app">
        <Link to="/workspace" className="btn">
          Open workspace
        </Link>
      </nav>

      <section className="card" aria-labelledby="prereq-heading">
        <h2 id="prereq-heading">1. Prerequisites</h2>
        <ol className="home-list runbook-list">
          <li>
            <strong>Node.js</strong> installed (v18+).
          </li>
          <li>
            From repo root, install once:
            <pre className="cmd-pre cmd-pre-inline">
              <code>{'cd frontend && npm install\ncd ../testing-backend && npm install'}</code>
            </pre>
          </li>
          <li>
            <strong>Mock (no key):</strong> leave <code>VITE_OPENAI_API_KEY</code> empty in{' '}
            <code>frontend/.env.local</code> — each mode uses different sample steps.
          </li>
          <li>
            <strong>Live experiment:</strong> set <code>VITE_OPENAI_API_KEY=sk-…</code> in that
            file, then restart the dev server.
          </li>
        </ol>
      </section>

      <section className="card" aria-labelledby="app-heading">
        <h2 id="app-heading">2. Start the UI</h2>
        <pre className="cmd-pre">
          <code>{'cd job-coach-orchestrator/frontend\nnpm run dev'}</code>
        </pre>
        <p className="hint">Open the URL shown (usually http://127.0.0.1:5173/).</p>
        <ul className="home-checklist">
          <li>Yellow banner = mock. Green banner = live OpenAI.</li>
          <li>Workspace shows which engine is active at the top.</li>
        </ul>
      </section>

      <section className="card" aria-labelledby="browser-heading">
        <h2 id="browser-heading">3. Run comparison in the browser</h2>
        <ol className="home-list runbook-list">
          <li>
            <strong>Workspace</strong> → enter one task (e.g. <code>Assemble a sled at bench 3</code>
            ).
          </li>
          <li>
            <strong>Compare all prompt modes</strong> → <strong>Run all modes</strong>.
          </li>
          <li>
            Expand each panel — confirm steps differ across modes (especially step 3).
          </li>
          <li>
            <strong>Download JSON</strong> to save the browser run locally.
          </li>
        </ol>
        <p className="mode-tags" aria-label="Prompt modes tested">
          {PROMPT_MODES.map((mode) => (
            <span key={mode} className="badge mode-tag">
              {mode}
            </span>
          ))}
        </p>
        <p className="hint">Each mode must return exactly {STEP_COUNT} steps with ui_label, human_action, tts_narrative, robot_cmd.</p>
      </section>

      <section className="card" aria-labelledby="node-heading">
        <h2 id="node-heading">4. Run comparison from Node (saved file)</h2>
        <p className="cmd-label">All five modes, one task</p>
        <pre className="cmd-pre">
          <code>{'cd testing-backend\nnpm run task:all:mock -- "Assemble a sled at bench 3"'}</code>
        </pre>
        <p className="hint">
          Output: <code>testing-backend/outputs/last-task-all-modes.json</code>
        </p>
        <p className="cmd-label">With API key (live)</p>
        <pre className="cmd-pre">
          <code>{'# same key as frontend/.env.local, or testing-backend/.env\nnpm run task:all -- "Assemble a sled at bench 3"'}</code>
        </pre>
        <p className="cmd-label">Reprompt loop demo</p>
        <pre className="cmd-pre">
          <code>{'npm run task:reprompt:mock -- "Pack a warehouse order"\n# → outputs/last-reprompt-demo.json'}</code>
        </pre>
      </section>

      <section className="card" aria-labelledby="eval-heading">
        <h2 id="eval-heading">5. Full eval (all test cases + scores)</h2>
        <pre className="cmd-pre">
          <code>{'cd testing-backend\nnpm run eval:mock    # no API key\nnpm run eval          # live API'}</code>
        </pre>
        <p className="hint">
          Reads <code>test_inputs.json</code>. Writes timestamped folder under{' '}
          <code>outputs/</code> with per-mode JSON, <code>comparison.json</code>, winner per task,{' '}
          <code>report.md</code>, and <code>.docx</code>.
        </p>
        <pre className="cmd-pre">
          <code>npm run eval:mock -- --case sled-assemble-standard</code>
        </pre>
        <p className="hint">Single case for a quick smoke test.</p>
      </section>

      <section className="card" aria-labelledby="verify-heading">
        <h2 id="verify-heading">6. Verify the experiment ran correctly</h2>
        <ul className="home-checklist">
          <li>All {PROMPT_MODES.length} modes completed without errors.</li>
          <li>Each mode has {STEP_COUNT} steps in the JSON.</li>
          <li>Step text is not identical across every mode (mock and live should differ by strategy).</li>
          <li>
            <code>last-task-all-modes.json</code> or Download JSON contains{' '}
            <code>results[]</code> with <code>promptMode</code> and <code>steps</code>.
          </li>
          <li>Eval run: <code>summary.json</code> lists <code>evalWinner</code> per test case.</li>
        </ul>
      </section>

      <section className="card" aria-labelledby="worker-heading">
        <h2 id="worker-heading">7. Optional — worker flow</h2>
        <p className="card-intro">
          Separate from the five-mode comparison: simulates one worker on zero-shot steps, stall
          check-in (60s), and job-coach reprompt.
        </p>
        <p className="hint">Workspace → Start task (worker — zero-shot).</p>
      </section>

      <footer className="home-footer">
        <p className="hint">Never commit <code>.env.local</code> or API keys.</p>
      </footer>
    </div>
  );
}
