# ClauseGuard AI
### AI-assisted NDA drafting with deterministic safeguards and human review

ClauseGuard AI is a contract-authoring MVP that turns structured business inputs into a review-ready Mutual Non-Disclosure Agreement (NDA). It combines a multi-stage AI workflow with rule-based validation so routine drafting can be accelerated without allowing missing information or non-standard requests to pass silently.

> **Core product principle:** automate the predictable parts of contract drafting; make uncertainty and non-standard language visible to a human reviewer.

---

## Project at a glance

| | |
|---|---|
| **Track** | Zycus Product Intern — AI PM Track, Track A: Contract Authoring |
| **Product** | ClauseGuard AI |
| **Workflow** | Business inputs → NDA draft → risk review → validation → human decision → DOCX |
| **Frontend** | React, Vite, Tailwind CSS |
| **Backend** | Node.js, Express |
| **AI** | Google Gemini, called from the backend |
| **Document output** | Word `.docx` |
| **Repository** | [TanujaGunjal/Zycus-Contract-Authoring-Agent](https://github.com/TanujaGunjal/Zycus-Contract-Authoring-Agent) |
| **Live demo** | [Open ClauseGuard AI](https://tanuja-clauseguard-ai-frontend.vercel.app) |
| **Backend health** | [Check API status](https://zycus-contract-authoring-agent.onrender.com/api/health) |

---

## The problem

Contract authoring often starts with a template and business inputs that may be incomplete, ambiguous, or inconsistent with the supplied agreement. A basic AI fill-in-the-blanks workflow can produce polished text while still making unsafe assumptions—for example, inventing missing details, inserting irrelevant commercial terms, or accepting a non-standard clause without review.

ClauseGuard AI addresses this with a controlled workflow:

- **Validate before drafting.** Missing or ambiguous essential inputs stop the workflow before AI authoring.
- **Draft against a defined template.** The authoring agent fills the supplied seven-section NDA structure.
- **Review for risk.** Non-standard requests are surfaced instead of silently becoming contractual language.
- **Check the output independently.** Deterministic checks validate key fields and template integrity.
- **Keep a human in control.** Reviewers can inspect, edit, approve, or reject proposed wording.
- **Preserve the baseline.** A revised draft is generated separately; the original standard draft is retained.

---

## Product workflow

```mermaid
flowchart TD
    A[Business inputs] --> B[Input validation]
    B -->|Missing or ambiguous essentials| X[BLOCKED — request clarification]
    B -->|Inputs complete| C[Template lookup]
    C --> D[AI contract authoring]
    D --> E[Risk review]
    E --> F[10 deterministic checks]
    F --> G{Workflow decision}
    G -->|No review-required issue| H[READY]
    G -->|Non-standard clause| I[NEEDS REVIEW]
    I --> J[Human reviewer]
    J -->|Approve or edit| K[Separate revised draft]
    J -->|Reject| L[Retain standard wording]
    H --> M[DOCX export]
    K --> M
    L --> M
```

### Workflow statuses

| Status | Meaning | Expected behavior |
|---|---|---|
| `READY` | Essential inputs are complete and no review-required issue remains. | Generate the draft for review and DOCX export. |
| `NEEDS REVIEW` | Inputs are usable, but a non-standard request needs a human decision. | Preserve the standard wording and present the issue and proposed alternative for review. |
| `BLOCKED` | An essential input is missing, ambiguous, or fails a blocking validation. | Stop authoring and show what needs clarification. |

These are application workflow states, not legal opinions or a substitute for a legal team's approval process.

---

## Key capabilities

### 1. Multi-stage authoring pipeline
The backend orchestrates input validation, template lookup, AI drafting, risk review, and deterministic validation. Each stage has a defined responsibility and contributes to the final workflow outcome.

### 2. Risk-aware handling of affiliate disclosure
The Track A sample asks for an affiliate disclosure carve-out without prior written consent. ClauseGuard AI flags this as a high-risk, non-standard request under the project's configured review rules. It retains the supplied standard wording and presents a restricted alternative separately for human review.

### 3. Reviewer-controlled clause changes
The reviewer can edit the proposed clause before recording a decision. The application keeps the original suggestion and reviewer-edited wording separately, prevents duplicate review decisions, and generates a separate revised draft when the clause is approved. Rejection retains the standard wording.

### 4. Mutual NDA consistency option
The supplied template is titled a Mutual NDA, while Sections 4 and 5 use unilateral Receiving Party wording. The application surfaces this consistency issue and offers a proposed bilateral wording option. The original template wording remains the default unless a reviewer explicitly selects the alternative.

### 5. Deterministic validation and Word export
The validation layer checks required party details, date, term, confidentiality survival, governing law, payment-term exclusion, unresolved placeholders, expected section structure, and affiliate-risk handling. The DOCX generator produces a formatted Word document and blocks export when unresolved template placeholders remain.

---

## Architecture: agents and tools

| Component | Location | Responsibility |
|---|---|---|
| **Input Validator** | `backend/agents/inputValidator.js` | Validates required inputs, detects placeholders and ambiguity, resolves an explicitly requested current date, treats NDA payment terms as not applicable, and flags special requests. |
| **Template Lookup Tool** | `backend/tools/templateTool.js` | Supplies the seven-section NDA structure and proposed alternative wording. |
| **Authoring Agent** | `backend/agents/authoringAgent.js` | Uses Gemini to populate the template while following input constraints and preserving unapproved language separately. |
| **Risk Review Agent** | `backend/agents/riskReviewAgent.js` | Reviews the generated draft against the supplied inputs and identifies non-standard requests and consistency issues. |
| **Validation Tool** | `backend/tools/validationTool.js` | Runs independent deterministic checks on the generated contract. |
| **Orchestrator** | `backend/services/contractOrchestrator.js` | Runs the stages in sequence and derives the user-facing workflow status. |
| **Review Store** | `backend/services/contractStore.js` | Records review decisions and keeps baseline and revised contract data separate during the server session. |
| **DOCX Generator** | `backend/services/documentGenerator.js` | Creates the downloadable Word document, including review-state messaging and signature sections. |

**AI vs. deterministic logic:** Gemini supports contract authoring and risk analysis. Input gates, workflow statuses, validation checks, review-decision constraints, and export safeguards are implemented as application logic rather than delegated to model confidence.

---

## Example: affiliate disclosure request

The supplied Track A scenario includes a request to let the receiving party disclose confidential information to affiliates without prior written consent.

1. The input is accepted as a special request and flagged for review.
2. The generated standard NDA retains the supplied prior-written-consent wording; unrestricted affiliate disclosure is not silently inserted.
3. The reviewer sees the risk explanation and a proposed restricted alternative based on need-to-know access, written confidentiality obligations, and responsibility for affiliate breaches.
4. The reviewer can edit the proposed text and choose whether to preserve the original mutual NDA wording or select the proposed bilateral Sections 4 and 5 option.
5. Approval records a **human clause decision** and creates a separate revised draft. Rejection retains the standard wording.
6. The interface distinguishes clause-level review from full agreement legal approval and execution.

---

## Key product and engineering decisions

- **Deterministic readiness gates:** user-facing statuses are based on explicit application rules. An AI-generated confidence score is not allowed to override a missing-input block or a review-required risk.
- **Backend-only AI integration:** Gemini requests are made by the Express backend so the API key is not exposed in browser code.
- **No invented essentials:** missing or ambiguous essential inputs are sent back for clarification rather than filled with guessed values.
- **Baseline and revision are separate:** the standard draft is preserved when a reviewer approves a proposed clause; the revised draft is generated independently.
- **Export-time placeholder guard:** DOCX generation checks for unresolved template placeholders and refuses export when required fields remain unfilled.
- **Visible uncertainty:** risk flags and review outcomes remain distinguishable even after a reviewer records a clause decision.

---

## Run locally

### Prerequisites

- Node.js and npm
- A Google Gemini API key for AI-powered authoring (the application also includes a deterministic fallback path)

### 1. Configure the backend

From the repository root:

```powershell
cd backend
npm install
Copy-Item .env.example .env
```

Add your key to `backend/.env`:

```env
GEMINI_API_KEY=your_gemini_api_key
GEMINI_MODEL=gemini-3.5-flash-lite
```

Do not commit your `.env` file or share your API key.

Start the backend:

```powershell
npm.cmd start
```

The backend runs at `http://localhost:5000`. Health check:

- [http://localhost:5000/api/health](http://localhost:5000/api/health)

### 2. Start the frontend

Open a second terminal from the repository root:

```powershell
cd frontend
npm install
npm.cmd run dev
```

Open [http://localhost:5173](http://localhost:5173).

If your frontend environment requires an explicit backend URL, configure `VITE_API_BASE_URL` to point to the backend API, for example:

```env
VITE_API_BASE_URL=http://localhost:5000/api
```

**Windows note:** if PowerShell blocks `npm.ps1` due to its execution policy, use `npm.cmd` as shown above. This avoids changing the machine-wide execution policy.

---

## Verification

The following checks were run locally during development:

| Check | Result |
|---|---:|
| Backend automated tests | **6 passed, 0 failed** |
| Frontend production build | **Passed** |
| Track A sample-input acceptance run | **Passed** |
| Live local DOCX endpoint | **HTTP 200; valid DOCX file** |

### Automated scenarios

The backend scenario suite covers:

1. **Missing company name** — workflow is `BLOCKED`; no contract is generated and the missing name is not invented.
2. **Ambiguous term (`a few years`)** — workflow is `BLOCKED` and clarification is requested.
3. **NDA payment terms (`Net 15`)** — payment terms are recognized as not applicable and are excluded from the NDA text.
4. **Affiliate disclosure request** — workflow is `NEEDS REVIEW`; the risk is flagged and the standard wording is retained.
5. **Reviewer-edited clause and bilateral wording** — empty edits are rejected, original and edited text are stored separately, revised DOCX generation works, and duplicate review decisions are blocked.

Run the tests:

```powershell
npm.cmd --prefix backend test
```

Run the frontend production build:

```powershell
npm.cmd --prefix frontend run build
```

The local Track A acceptance run used the supplied Zycus/Northwind sample inputs and verified the seven-section output, dynamically resolved effective date, two-year term, three-year confidentiality survival, Delaware governing law, exclusion of payment terms, no unresolved placeholders, affiliate-risk flag, and successful DOCX download.

---

## Assumptions and limitations

This project is an assignment prototype built around a simplified, non-binding NDA sample. It is not legal advice and is not a production contract-management system.

- The assignment did not provide a separate legal playbook. Validation rules, risk labels, workflow gates, restricted affiliate wording, and proposed bilateral wording are **implementation assumptions created for this prototype**. They are not official Zycus policies or legal requirements.
- Contract records and review decisions are stored in an in-memory `Map`. They are lost when the backend process restarts and are not suitable for durable or multi-instance deployment.
- Reviewer identity is optional self-entered text. The prototype does not implement authentication, role-based access control, or a persistent approval audit service.
- The application uses the supplied simplified NDA structure; it is not a substitute for review against an organization's approved legal template and playbook.
- Address, signatory name, and title details may remain blank when not supplied. The system does not invent execution details.
- Gemini availability affects the AI-assisted path. A deterministic fallback is available for demonstration and resilience, but fallback output should not be represented as Gemini-generated text.
- **Deployment:** the frontend is hosted on Vercel and the backend on Render. The Render free instance may spin down after inactivity, so the first request can take longer to respond.
- Contract records and review decisions remain in-memory; a backend restart clears the session data. This is an assignment demo, not a persistent production workflow.

---

## Repository structure

```text
.
├── backend/
│   ├── agents/
│   ├── routes/
│   ├── services/
│   ├── tools/
│   └── tests/
├── frontend/
│   └── src/
│       ├── components/
│       ├── pages/
│       └── services/
├── render.yaml
└── README.md
```

---

## Built for the Zycus AI Product Manager assignment

**Track A — Contract Authoring Agent**

The project demonstrates multi-step agent orchestration, use of AI coding tools, debugging and validation, and product decisions around uncertainty and human review.

**Author:** [Tanuja Gunjal](https://github.com/TanujaGunjal)

---

*ClauseGuard AI is an educational prototype for the Zycus assignment. Contract outputs require appropriate human and legal review before any real-world use.*
