# ClauseGuard AI

AI-powered **Mutual Non-Disclosure Agreement (NDA) Contract Authoring Agent** built for the **Zycus Product Intern Assignment (Track A)**.

ClauseGuard AI combines deterministic input validation, the verbatim 7-section Zycus Track A Mutual NDA template, backend-only Google Gemini agents for authoring and risk review, independent post-generation validation, evidence-weighted confidence routing, a **Human-in-the-Loop (HITL) approval and rejection workflow**, and professionally formatted DOCX export.

---

## Key Features

- **5-Stage Agentic Pipeline**: Input Validation → Template Lookup → Contract Authoring (Gemini) → Risk Review (Gemini + Guardrails) → Deterministic Validation.
- **Verbatim 7-Section Track A NDA**: Preserves exact section numbering, headings, and contractual wording without inventing extra provisions or missing entity details.
- **Non-Standard Clause Guardrail**: Automatically flags unrestricted affiliate disclosure requests in Section 4 as `HIGH` risk (`approved: false`, `requiresLegalApproval: true`) and never silently inserts them into the agreement.
- **Payment Terms Intelligence**: Recognizes NDA payment terms as `NOT APPLICABLE` and verifies no fees, invoicing, or net-payment clauses are inserted.
- **Evidence-Weighted Confidence Routing**: Combines deterministic checks, input completeness, template provenance, and AI self-reported confidence with hard safety caps (`0.85–1.00` Automatic Suggestion, `0.60–0.84` Human Review, `< 0.60` Escalation).
- **Human-in-the-Loop (HITL) Workflow**: Supports `PENDING_REVIEW`, `APPROVED`, and `REJECTED` decisions with confirmation prompts, decision history, duplicate-decision prevention (`409`), and separate revised draft generation.
- **Draft & Execution Safeguards**: Displays a prominent **`DRAFT — PENDING LEGAL REVIEW`** banner in both the web preview and exported DOCX when pending review, clearly stating the document is not approved for execution.
- **Professional DOCX Export**: Generates formatted `.docx` files with agreement summary table, all 7 sections, two-column signature blocks, and an unresolved-placeholder blocker (`422`).

---

## Technology Stack

- **Frontend**: React 19, Vite 6, Tailwind CSS v4, Lucide Icons
- **Backend**: Node.js (`>= 18`, ES Modules), Express 5, CORS, dotenv
- **AI / LLM**: Google Gemini API (`@google/generative-ai`, `gemini-3.5-flash-lite`, backend-only)
- **Document Generation**: `docx` (OOXML `.docx` generation)
- **Deployment Targets**: Vercel (Frontend), Render (Backend)

---

## Architecture

```mermaid
flowchart LR
  UI["React + Vite + Tailwind UI<br/>(Vercel)"] -->|"/api/*"| API["Express API Server<br/>(Render)"]
  API --> S1["1. Input Validator<br/>agents/inputValidator.js"]
  S1 --> S2["2. Template Tool<br/>tools/templateTool.js"]
  S2 --> S3["3. Authoring Agent<br/>agents/authoringAgent.js<br/>(Gemini API)"]
  S3 --> S4["4. Risk Review Agent<br/>agents/riskReviewAgent.js<br/>(Gemini + Policy Guardrails)"]
  S4 --> S5["5. Validation Tool<br/>tools/validationTool.js<br/>(Deterministic Checks)"]
  S5 --> CONF["Evidence-Weighted<br/>Confidence & Routing"]
  CONF --> STORE["Contract Store<br/>services/contractStore.js"]
  STORE <--> HITL["HITL Review API<br/>POST /api/contract/:id/review"]
  CONF --> DOCX["DOCX Generator<br/>services/documentGenerator.js"]
```

### Five-Stage Agent & Tool Workflow

| Stage | File | Responsibility |
| --- | --- | --- |
| **1. Input Validation** | `backend/agents/inputValidator.js` | Validates required fields, never invents missing inputs, resolves `"today's date"` dynamically only when explicitly requested, detects placeholders/ambiguities, normalizes NDA payment terms to `NOT APPLICABLE`, and flags affiliate disclosure without prior written consent as `HIGH` risk. |
| **2. Template Lookup** | `backend/tools/templateTool.js` | Callable tool retrieving the verbatim 7-section Zycus Track A Mutual NDA template (`isVerbatimSourceTemplate: true`) and Section 4 `[SPECIAL CLAUSE, IF ANY]` metadata. |
| **3. Contract Authoring Agent** | `backend/agents/authoringAgent.js` | Uses Gemini (backend-only) to populate all placeholders, preserve all 7 numbered sections, exclude payment terms, retain standard Section 4 prior-written-consent language, and avoid inventing addresses/signatories. |
| **4. Risk Review Agent** | `backend/agents/riskReviewAgent.js` | Uses Gemini to audit the draft against original inputs and template policy. Applies a hard deterministic guardrail that **never** silently approves unrestricted affiliate disclosure (`approved: false`, `requiresLegalApproval: true`, `isApprovedContractualLanguage: false`, with a restricted `proposedAlternative`). |
| **5. Deterministic Validation** | `backend/tools/validationTool.js` | Independently checks both party names, effective date, term, survival period + context, governing law, absence of payment terms, absence of unresolved placeholders, all 7 section headings preserved, and affiliate carve-out flagging. |

### Human-in-the-Loop (HITL) Approval & Rejection

- **Three Review Statuses**: `PENDING_REVIEW`, `APPROVED`, `REJECTED`.
- **Approve Proposed Alternative**: Records the human decision, timestamp, and optional reviewer identity (never invented if omitted), marks the Section 4 alternative as **human-approved** (never AI-approved), and builds a separate `revisedContract` draft available in the UI and via `?version=revised` DOCX export. Does **not** mark the full contract as legally approved or auto-executed.
- **Reject Request**: Records `REJECTED`, retains the original standard Section 4 wording (requiring prior written consent), and does not insert any affiliate carve-out.
- **Duplicate Prevention**: Subsequent decision attempts on a finalized contract return `409 DUPLICATE_REVIEW_DECISION`.

### Evidence-Weighted Confidence Routing

Confidence does **not** rely solely on AI self-reporting:
- **35%** Deterministic validation score
- **20%** Input completeness (penalizes missing/ambiguous fields)
- **15%** Template & evidence quality
- **15%** Authoring agent self-reported confidence
- **15%** Risk review agent self-reported confidence

Hard safety caps:
- Unflagged or silently approved affiliate carve-out → capped at **`0.45`** (`ESCALATION`)
- Failed deterministic validation or unresolved placeholders → capped at **`0.55–0.59`** (`ESCALATION`)
- High-severity/non-standard clause requiring legal sign-off → capped at **`0.78`** (`HUMAN_REVIEW`)

---

## Project Structure

```text
Zycus-Contract-Authoring-Agent/
├── backend/
│   ├── agents/
│   │   ├── inputValidator.js
│   │   ├── authoringAgent.js
│   │   └── riskReviewAgent.js
│   ├── routes/
│   │   ├── health.js
│   │   └── contract.js
│   ├── services/
│   │   ├── geminiClient.js
│   │   ├── contractOrchestrator.js
│   │   ├── contractStore.js
│   │   └── documentGenerator.js
│   ├── tools/
│   │   ├── templateTool.js
│   │   └── validationTool.js
│   ├── server.js
│   ├── package.json
│   └── .env.example
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   │   └── StatusBadge.jsx
│   │   ├── pages/
│   │   │   ├── DashboardPage.jsx
│   │   │   ├── AuthoringPage.jsx
│   │   │   ├── AnalysisPage.jsx
│   │   │   └── ContractViewPage.jsx
│   │   ├── services/
│   │   │   └── api.js
│   │   ├── App.jsx
│   │   ├── index.css
│   │   └── main.jsx
│   ├── index.html
│   ├── vite.config.js
│   ├── vercel.json
│   ├── package.json
│   └── .env.example
├── render.yaml
├── .gitignore
└── README.md
```

---

## Local Setup & Running

### Prerequisites
- Node.js `>= 18`
- A Google Gemini API key

### 1. Backend
```bash
cd backend
npm install
cp .env.example .env   # Windows PowerShell: Copy-Item .env.example .env
# Edit backend/.env and set GEMINI_API_KEY=your_actual_key_here
npm run dev
```
Backend runs on `http://localhost:5000`.  
*(On Windows PowerShell where `npm.ps1` is restricted, use `npm.cmd`.)*

### 2. Frontend
```bash
cd frontend
npm install
npm run dev
```
Frontend runs on `http://localhost:5173` and proxies `/api/*` requests to `http://localhost:5000`.

---

## Environment Variables

### Backend (`backend/.env` / Render)

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `PORT` | No | `5000` | HTTP server port (set automatically by Render). |
| `NODE_ENV` | No | `development` | Set to `production` in production (hides stack traces). |
| `CORS_ORIGIN` | Yes (prod) | `http://localhost:5173` | Allowed frontend origin(s), comma-separated (e.g., `https://your-app.vercel.app`). |
| `GEMINI_API_KEY` | Yes | `your_gemini_api_key_here` | Google Gemini API key (backend-only; never expose in frontend). |
| `GEMINI_MODEL` | No | `gemini-3.5-flash-lite` | Gemini model identifier. |

### Frontend (`frontend/.env` / Vercel)

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `VITE_API_BASE_URL` | Yes (prod) | `/api` | Backend API base URL (e.g., `https://clauseguard-ai-backend.onrender.com/api`). |

---

## API Overview

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Service health status, timestamp, and uptime. |
| `GET` | `/api/contract/dashboard` | Live KPI stats (`totalContracts`, `contractsRequiringReview`, `approvedReviews`, `rejectedReviews`, `escalatedContracts`, `avgConfidence`) and `recentActivity`. |
| `POST` | `/api/contract/generate` | Runs the 5-stage pipeline (`200` completed, `422` missing/ambiguous inputs, `503` missing API key, `502` upstream Gemini error). |
| `GET` | `/api/contract/:id` | Retrieves a stored contract run by ID. |
| `POST` | `/api/contract/:id/review` | Records a HITL decision (`APPROVED` or `REJECTED`) with optional `reviewer` and `comment`. Returns `400` on invalid decision, `409` on duplicate decision. |
| `GET` | `/api/contract/:id/docx` | Downloads the formatted `.docx` for a stored run (supports `?version=revised` when `APPROVED`). |
| `POST` | `/api/contract/export-docx` | Generates and streams a `.docx` directly from a contract payload (`422` if unresolved placeholders remain). |

---

## Known Limitations

- **In-memory persistence**: `backend/services/contractStore.js` stores generated contracts and HITL decisions in memory for the active server session (resets on restart or Render free-tier sleep). `POST /api/contract/export-docx` provides a stateless DOCX export fallback.
- **Single contract type**: Currently configured for Mutual Non-Disclosure Agreements (7-section Zycus Track A sample).
- **No authentication / RBAC**: Reviewer identity is optionally self-entered and not backed by user login or role-based access control.
- **No API rate limiting**: `POST /api/contract/generate` is unthrottled in this MVP.
- **Execution details intentionally blank**: Entity addresses, registration numbers, and signatory names are never auto-invented and must be completed prior to execution.

---

## Deployment Instructions

### Backend → Render
1. Push this repository to GitHub.
2. In Render, select **New → Blueprint** (uses `render.yaml`) or **New → Web Service** with `rootDir: backend`, `buildCommand: npm install`, `startCommand: npm start`, and `healthCheckPath: /api/health`.
3. Set environment variables: `NODE_ENV=production`, `GEMINI_MODEL=gemini-3.5-flash-lite`, `GEMINI_API_KEY=<your-key>`, and `CORS_ORIGIN=https://<your-vercel-app>.vercel.app`.
4. Verify `GET https://<your-render-service>.onrender.com/api/health` returns `200 OK`.

### Frontend → Vercel
1. Import the repository in Vercel with **Root Directory** set to `frontend` (uses `frontend/vercel.json`).
2. Set `VITE_API_BASE_URL=https://<your-render-service>.onrender.com/api`.
3. Deploy and confirm `CORS_ORIGIN` on Render matches your Vercel domain.
