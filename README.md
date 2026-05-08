# Issue Planner Frontend

Regular React + Vite frontend for the existing backend in
`C:\Users\yoga\Documents\Programming\AI\issue-planner-v1`.

## What it does

- takes issue text from a browser form
- calls the FastAPI backend `POST /plan`
- shows summary, tasks, risks, test cases, assumptions, and open questions
- optionally shows the full run artifact with prompts and metadata

## Project location

`C:\Users\yoga\Documents\Programming\AI\issue-planner-frontend`

## Prerequisites

- Node.js 20.x
- the backend project dependencies installed in `issue-planner-v1`

## Backend setup

From `C:\Users\yoga\Documents\Programming\AI\issue-planner-v1`:

```powershell
.\.venv\Scripts\Activate.ps1
uvicorn issue_planner.api:app --reload
```

The frontend expects the backend at `http://127.0.0.1:8000` by default.

If you want live OpenAI runs instead of mock mode, make sure the backend has
`OPENAI_API_KEY` configured in its `.env`.

## Frontend setup

From `C:\Users\yoga\Documents\Programming\AI\issue-planner-frontend`:

```powershell
Copy-Item .env.example .env.local
npm install
npm run dev
```

## Environment variables

`.env.local`

```env
VITE_API_BASE_URL=http://127.0.0.1:8000
```

## Available scripts

```powershell
npm run dev
npm run build
npm run preview
npm run lint
```

## Notes

- mock mode works without an OpenAI key
- the backend keeps CORS open for local development
- the frontend is pinned to Vite 5 so it runs on the current local Node version
