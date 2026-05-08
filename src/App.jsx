import {
  useCallback,
  startTransition,
  useDeferredValue,
  useEffect,
  useState,
} from 'react'
import './App.css'

const DEFAULT_API_BASE_URL = normalizeBaseUrl(
  import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000',
)

const SAMPLE_ISSUE = `We need a forgot-password flow for the web login page.

Requirements:
- Users can request a password reset email from the login page.
- The UI should not reveal whether the email exists in the system.
- Reset links should expire after a limited time.
- We need clear test coverage for success, invalid token, and expired token cases.`

function normalizeBaseUrl(value) {
  return value.trim().replace(/\/+$/, '')
}

function getErrorMessage(error) {
  if (error instanceof Error) {
    return error.message
  }

  return 'The request failed for an unknown reason.'
}

function toSentenceCase(value) {
  if (!value) {
    return ''
  }

  return `${value.charAt(0).toUpperCase()}${value.slice(1)}`
}

function formatTime(value) {
  try {
    return new Date(value).toLocaleString()
  } catch {
    return value
  }
}

async function parseResponse(response) {
  const text = await response.text()

  if (!text) {
    return null
  }

  try {
    return JSON.parse(text)
  } catch {
    return text
  }
}

function StatusBadge({ state, label }) {
  return <span className={`status-badge status-${state}`}>{label}</span>
}

function MetricCard({ label, value, hint }) {
  return (
    <article className="metric-card">
      <p className="metric-label">{label}</p>
      <p className="metric-value">{value}</p>
      <p className="metric-hint">{hint}</p>
    </article>
  )
}

function ToggleField({ checked, label, hint, onChange }) {
  return (
    <label className="toggle-field">
      <span className="toggle-copy">
        <span className="toggle-label">{label}</span>
        <span className="toggle-hint">{hint}</span>
      </span>
      <span className="toggle-control">
        <input type="checkbox" checked={checked} onChange={onChange} />
        <span className="toggle-track" aria-hidden="true">
          <span className="toggle-thumb" />
        </span>
      </span>
    </label>
  )
}

function SectionCard({ eyebrow, title, children, className = '' }) {
  const classes = className ? `result-card ${className}` : 'result-card'

  return (
    <section className={classes}>
      <div className="card-header">
        <p className="card-eyebrow">{eyebrow}</p>
        <h2>{title}</h2>
      </div>
      {children}
    </section>
  )
}

function EmptyState() {
  return (
    <section className="empty-state">
      <p className="empty-kicker">Ready when you are</p>
      <h2>Drop in an issue, then generate a plan.</h2>
      <p>
        The app will call the sibling FastAPI backend and render the structured
        implementation plan with tasks, risks, tests, assumptions, and open questions.
      </p>
    </section>
  )
}

function PriorityPill({ priority }) {
  return (
    <span className={`priority-pill priority-${priority}`}>
      {toSentenceCase(priority)}
    </span>
  )
}

function TaskList({ tasks }) {
  return (
    <SectionCard eyebrow="Execution" title="Implementation tasks">
      <ol className="task-list">
        {tasks.map((task, index) => (
          <li
            key={`${task.title}-${index}`}
            className="task-item"
            style={{ '--stagger': `${index * 70}ms` }}
          >
            <div className="task-topline">
              <h3>{task.title}</h3>
              <PriorityPill priority={task.priority} />
            </div>
            <p>{task.description}</p>
          </li>
        ))}
      </ol>
    </SectionCard>
  )
}

function BulletListCard({ eyebrow, title, items, formatter }) {
  return (
    <SectionCard eyebrow={eyebrow} title={title}>
      <ul className="bullet-list">
        {items.map((item, index) => (
          <li
            key={`${title}-${index}`}
            className="bullet-item"
            style={{ '--stagger': `${index * 60}ms` }}
          >
            {formatter(item)}
          </li>
        ))}
      </ul>
    </SectionCard>
  )
}

function RiskList({ risks }) {
  return (
    <SectionCard eyebrow="Risk" title="Risks and mitigations">
      <div className="risk-grid">
        {risks.map((risk, index) => (
          <article
            key={`${risk.risk}-${index}`}
            className="risk-item"
            style={{ '--stagger': `${index * 70}ms` }}
          >
            <h3>{risk.risk}</h3>
            <p>
              <strong>Impact:</strong> {risk.impact}
            </p>
            <p>
              <strong>Mitigation:</strong> {risk.mitigation}
            </p>
          </article>
        ))}
      </div>
    </SectionCard>
  )
}

function ArtifactPanel({ artifact }) {
  return (
    <SectionCard eyebrow="Trace" title="Run artifact" className="artifact-card">
      <div className="artifact-metadata">
        <div>
          <span>Generated</span>
          <strong>{formatTime(artifact.generated_at)}</strong>
        </div>
        <div>
          <span>Model</span>
          <strong>{artifact.model}</strong>
        </div>
        <div>
          <span>Mode</span>
          <strong>{artifact.used_mock ? 'Mock' : 'Live API'}</strong>
        </div>
      </div>
      <details className="prompt-block">
        <summary>System prompt</summary>
        <pre>{artifact.system_prompt}</pre>
      </details>
      <details className="prompt-block">
        <summary>User prompt</summary>
        <pre>{artifact.user_prompt}</pre>
      </details>
    </SectionCard>
  )
}

function App() {
  const [issueText, setIssueText] = useState(SAMPLE_ISSUE)
  const [useMock, setUseMock] = useState(true)
  const [includeArtifact, setIncludeArtifact] = useState(false)
  const [planResponse, setPlanResponse] = useState(null)
  const [errorMessage, setErrorMessage] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [health, setHealth] = useState({
    state: 'checking',
    message: 'Checking backend availability...',
    data: null,
  })

  const deferredIssueText = useDeferredValue(issueText)
  const normalizedIssueText = deferredIssueText.trim()
  const wordCount = normalizedIssueText ? normalizedIssueText.split(/\s+/).length : 0
  const lineCount = normalizedIssueText ? normalizedIssueText.split(/\n+/).length : 0

  const refreshHealth = useCallback(async () => {
    setHealth((current) => ({
      state: 'checking',
      message: 'Checking backend availability...',
      data: current.data,
    }))

    try {
      const response = await fetch(`${DEFAULT_API_BASE_URL}/health`)
      const payload = await parseResponse(response)

      if (!response.ok || typeof payload !== 'object' || payload === null) {
        const detail =
          typeof payload === 'object' && payload !== null && 'detail' in payload
            ? payload.detail
            : 'Health check failed.'
        throw new Error(detail)
      }

      setHealth({
        state: 'ready',
        message: 'Backend connected.',
        data: payload,
      })
    } catch (error) {
      setHealth({
        state: 'error',
        message: getErrorMessage(error),
        data: null,
      })
    }
  }, [])

  useEffect(() => {
    void refreshHealth()
  }, [refreshHealth])

  async function handleSubmit(event) {
    event.preventDefault()

    const trimmedText = issueText.trim()
    if (!trimmedText) {
      setErrorMessage('Issue text cannot be empty.')
      return
    }

    setErrorMessage('')
    setIsSubmitting(true)

    try {
      const response = await fetch(`${DEFAULT_API_BASE_URL}/plan`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          issue_text: trimmedText,
          use_mock: useMock,
          include_artifact: includeArtifact,
        }),
      })

      const payload = await parseResponse(response)

      if (!response.ok || typeof payload !== 'object' || payload === null) {
        const detail =
          typeof payload === 'object' && payload !== null && 'detail' in payload
            ? payload.detail
            : 'The planner request failed.'
        throw new Error(detail)
      }

      startTransition(() => {
        setPlanResponse(payload)
      })

      setHealth((current) => ({
        state: 'ready',
        message: 'Backend connected.',
        data: current.data ?? {
          status: 'ok',
          model: payload.model,
          api_key_configured: !payload.used_mock,
        },
      }))
    } catch (error) {
      setErrorMessage(getErrorMessage(error))
    } finally {
      setIsSubmitting(false)
    }
  }

  const healthLabel =
    health.state === 'ready'
      ? 'Online'
      : health.state === 'error'
        ? 'Offline'
        : 'Checking'

  const planStats = planResponse
    ? {
        tasks: planResponse.plan.tasks.length,
        tests: planResponse.plan.test_cases.length,
        risks: planResponse.plan.risks.length,
      }
    : {
        tasks: 0,
        tests: 0,
        risks: 0,
      }

  return (
    <div className="page-shell">
      <div className="ambient ambient-left" aria-hidden="true" />
      <div className="ambient ambient-right" aria-hidden="true" />

      <header className="hero-panel">
        <div className="hero-copy">
          <p className="eyebrow">Regular React + Vite frontend</p>
          <h1>Issue Planner, but built for the browser.</h1>
          <p className="hero-text">
            This app sits in front of the existing FastAPI backend from
            <code> issue-planner-v1 </code>
            and turns raw issue text into a structured implementation plan without touching
            the CLI.
          </p>
          <div className="hero-links">
            <a href={`${DEFAULT_API_BASE_URL}/docs`} target="_blank" rel="noreferrer">
              Open API docs
            </a>
            <button type="button" className="ghost-button" onClick={() => void refreshHealth()}>
              Refresh status
            </button>
            <span className="hero-inline-note">Backend URL: {DEFAULT_API_BASE_URL}</span>
          </div>
        </div>

        <div className="hero-metrics">
          <MetricCard
            label="Backend"
            value={healthLabel}
            hint={health.state === 'ready' ? health.data.model : health.message}
          />
          <MetricCard
            label="Input"
            value={`${wordCount} words`}
            hint={`${lineCount} lines in the current issue draft`}
          />
          <MetricCard
            label="Last plan"
            value={`${planStats.tasks} tasks`}
            hint={`${planStats.tests} tests, ${planStats.risks} risks`}
          />
        </div>
      </header>

      <main className="workspace">
        <section className="composer-panel">
          <div className="panel-topline">
            <div>
              <p className="eyebrow">Input</p>
              <h2>Describe the issue or short product spec.</h2>
            </div>
            <StatusBadge state={health.state} label={healthLabel} />
          </div>

          <form className="composer-form" onSubmit={handleSubmit}>
            <label className="input-field" htmlFor="issue-text">
              <span className="field-label">Issue text</span>
              <textarea
                id="issue-text"
                name="issue-text"
                value={issueText}
                onChange={(event) => setIssueText(event.target.value)}
                placeholder="Paste a bug report, feature request, or spec."
              />
            </label>

            <div className="inline-stats">
              <span>{wordCount} words</span>
              <span>{lineCount} lines</span>
              <span>{normalizedIssueText ? 'Ready to submit' : 'Add some issue text first'}</span>
            </div>

            <div className="toggle-grid">
              <ToggleField
                checked={useMock}
                onChange={(event) => setUseMock(event.target.checked)}
                label="Mock mode"
                hint="Skip the OpenAI API and return the backend's built-in mock response."
              />
              <ToggleField
                checked={includeArtifact}
                onChange={(event) => setIncludeArtifact(event.target.checked)}
                label="Include artifact"
                hint="Return prompts and run metadata so you can inspect the full trace."
              />
            </div>

            {errorMessage ? <p className="error-banner">{errorMessage}</p> : null}

            <div className="action-row">
              <button
                type="submit"
                className="primary-button"
                disabled={isSubmitting || !issueText.trim()}
              >
                {isSubmitting ? 'Generating plan...' : 'Generate plan'}
              </button>
              <button
                type="button"
                className="ghost-button"
                onClick={() => setIssueText(SAMPLE_ISSUE)}
              >
                Load sample
              </button>
              <button
                type="button"
                className="ghost-button"
                onClick={() => setIssueText('')}
              >
                Clear
              </button>
            </div>
          </form>

          <section className="connection-note">
            <p className="connection-copy">
              <strong>Backend status:</strong> {health.message}
            </p>
            <p className="connection-copy">
              <strong>API key:</strong>{' '}
              {health.state === 'ready'
                ? health.data.api_key_configured
                  ? 'configured for live runs'
                  : 'not configured, use mock mode or set OPENAI_API_KEY in the backend'
                : 'unknown until the health check succeeds'}
            </p>
          </section>

          <section className="workflow-panel">
            <p className="eyebrow">Workflow</p>
            <ol>
              <li>Start the backend with `uvicorn issue_planner.api:app --reload`.</li>
              <li>Paste an issue, bug report, or short spec into the form.</li>
              <li>Generate a plan and inspect the structured output below.</li>
            </ol>
          </section>
        </section>

        <section className="results-panel">
          <div className="panel-topline">
            <div>
              <p className="eyebrow">Output</p>
              <h2>Structured plan</h2>
            </div>
            {planResponse ? (
              <StatusBadge
                state={planResponse.used_mock ? 'checking' : 'ready'}
                label={planResponse.used_mock ? 'Mock run' : 'Live run'}
              />
            ) : (
              <StatusBadge state="checking" label="Waiting" />
            )}
          </div>

          {planResponse ? (
            <div className="results-grid">
              <SectionCard eyebrow="Summary" title="High-level direction" className="summary-card">
                <p className="summary-text">{planResponse.plan.summary}</p>
              </SectionCard>

              <TaskList tasks={planResponse.plan.tasks} />

              <BulletListCard
                eyebrow="Assumptions"
                title="Working assumptions"
                items={planResponse.plan.assumptions}
                formatter={(item) => item}
              />

              <RiskList risks={planResponse.plan.risks} />

              <BulletListCard
                eyebrow="Validation"
                title="Test cases"
                items={planResponse.plan.test_cases}
                formatter={(item) => (
                  <>
                    <strong>{item.title}</strong>
                    <span>{item.description}</span>
                  </>
                )}
              />

              <BulletListCard
                eyebrow="Questions"
                title="Open questions"
                items={planResponse.plan.open_questions}
                formatter={(item) => item}
              />

              {planResponse.artifact ? <ArtifactPanel artifact={planResponse.artifact} /> : null}

              <details className="json-panel">
                <summary>Raw API response</summary>
                <pre>{JSON.stringify(planResponse, null, 2)}</pre>
              </details>
            </div>
          ) : (
            <EmptyState />
          )}
        </section>
      </main>
    </div>
  )
}

export default App
