# ClauseGuard AI

**AI-Powered Mutual Non-Disclosure Agreement (NDA) Contract Authoring Agent with Deterministic Validation and Human-in-the-Loop Governance**

*Developed for the Zycus AI-First Product Manager Recruitment Assignment — Track A: Contract Authoring*

![React](https://img.shields.io/badge/React-19-149ECA?style=flat-square&logo=react&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-6-646CFF?style=flat-square&logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-%3E%3D18-339933?style=flat-square&logo=node.js&logoColor=white)
![Express](https://img.shields.io/badge/Express-5-000000?style=flat-square&logo=express&logoColor=white)
![Google Gemini](https://img.shields.io/badge/Google_Gemini-API-4285F4?style=flat-square&logo=google&logoColor=white)
![DOCX](https://img.shields.io/badge/Export-DOCX-1E3A8A?style=flat-square)

ClauseGuard AI is a full-stack contract authoring application that automates standard Mutual NDA drafting while enforcing deterministic compliance checks, evidence-weighted confidence routing, and explicit human approval gates for non-standard clause requests.

---

## Table of Contents

- [Product Overview](#product-overview)
- [Key Features](#key-features)
- [Multi-Agent Architecture](#multi-agent-architecture)
- [Human-in-the-Loop Example](#human-in-the-loop-example)
- [Confidence Scoring and Deterministic Validation](#confidence-scoring-and-deterministic-validation)
- [Technology Stack](#technology-stack)
- [Installation and Local Setup](#installation-and-local-setup)
- [API Documentation](#api-documentation)
- [Testing and Verification](#testing-and-verification)
- [Deployment](#deployment)
- [Limitations and Future Improvements](#limitations-and-future-improvements)
- [Product Thinking](#product-thinking)

---

## Product Overview

### The Business Problem

In enterprise procurement and legal operations, routine Mutual Non-Disclosure Agreements (NDAs) create disproportionate turnaround delays. Business requestors frequently submit incomplete, ambiguous, or non-standard inputs (such as open-ended effective dates, irrelevant commercial payment terms, or unapproved third-party disclosure carve-outs), forcing legal teams to manually review boilerplate agreements or chase missing details.

### Why Automated Drafting Alone Is Insufficient

Using a large language model (LLM) to draft contracts end-to-end without guardrails introduces unacceptable enterprise risk:

- **Silent acceptance of non-standard terms:** An LLM asked to incorporate a business requestor's special request may quietly insert risky language (such as unrestricted affiliate disclosure) into a standard template.
- **Hallucinated execution details:** Generative models may invent missing addresses, signatory names, or commercial terms when inputs are omitted.
- **Unreliable self-confidence:** LLMs routinely report high confidence even when placeholders remain unresolved or policy rules are violated.

### How ClauseGuard AI Solves This

> **Core Product Principle:** *"Automate standard contract drafting while keeping non-standard contractual decisions under human control."*

ClauseGuard AI separates **language generation** (handled by Google Gemini on the backend) from **policy enforcement and verification** (handled by deterministic JavaScript validators and explicit Human-in-the-Loop controls).

- **Target Users:** Procurement managers, vendor onboarding teams, and corporate legal reviewers.
- **Track A Use Case:** Authoring a seven-section Mutual Non-Disclosure Agreement between **Zycus Inc.** and **Northwind Vendor Solutions Pvt. Ltd.** for procurement software integration, including dynamic effective date resolution, `NOT APPLICABLE` payment-term handling, and a non-standard affiliate disclosure request in Section 4.

---

## Key Features

| Feature | What It Does | Why It Matters |
| --- | --- | --- |
| **Dynamic Business Input Collection** | Captures contract type, party names, dynamic or explicit effective date, term, governing law, survival period, purpose, special requests, and payment terms in a structured form. | Eliminates ad-hoc email requests and ensures downstream agents receive consistent inputs. |
| **Input Validation & Missing-Info Handling** | Validates 8 required fields, rejects placeholders (`TBD`, `[...]`), resolves `"today's date"` dynamically only when requested, and normalizes NDA payment terms to `NOT APPLICABLE`. | Prevents the AI from inventing missing facts or forcing commercial payment clauses into an NDA. |
| **Original 7-Section NDA Template Retrieval** | Retrieves the verbatim Zycus Track A Mutual NDA template (`1. Purpose` through `7. Signatures`) and its Section 4 `[SPECIAL CLAUSE, IF ANY]` insertion metadata. | Preserves approved legal structure instead of letting the LLM improvise contract sections. |
| **Gemini-Powered Contract Authoring** | Populates all bracketed placeholders coherently via the backend-only Gemini API while removing `[SPECIAL CLAUSE, IF ANY]` and keeping Section 4 at standard wording. | Produces readable, consistent NDA prose without exposing API keys or altering approved boilerplate. |
| **Independent AI Risk Review** | Audits the generated NDA against the original inputs and template policy, backed by a deterministic guardrail that forces `approved: false` and `requiresLegalApproval: true` on unrestricted affiliate requests. | Prevents silent approval of risky deviations even if the model attempts to accept them. |
| **Non-Standard Clause Detection** | Identifies affiliate disclosure without prior written consent as `HIGH` severity (`CRITICAL` if inserted into the draft) and surfaces a restricted alternative strictly for human review. | Separates proposed negotiation fallbacks from approved contractual text. |
| **Deterministic Validation (10 Checks)** | Independently verifies party names, effective date, term, survival period, governing law, zero payment terms, zero unresolved placeholders, 7 matching section headings, and affiliate carve-out flagging. | Provides an auditable, LLM-independent pass/fail compliance gate. |
| **Evidence-Weighted Confidence & Safety Caps** | Scores each run using validation results, input completeness, provenance, and AI self-reports, then applies hard policy caps (`≤ 0.78` for legal review, `≤ 0.45–0.59` for escalation). | Ensures high AI self-confidence cannot bypass human review when non-standard clauses exist. |
| **Human-in-the-Loop Approval & Rejection** | Allows reviewers to inspect flagged clauses, confirm **Approve Proposed Alternative** (`APPROVED`) or **Reject Request** (`REJECTED`), and records optional reviewer identity and notes. | Keeps final contractual deviations strictly under accountable human control. |
| **Original vs. Revised Draft Preservation** | Preserves the original standard NDA untouched, creates a separate `revisedContract` only upon human approval, and displays a `DRAFT — PENDING LEGAL REVIEW` banner while pending. | Prevents unapproved edits from overwriting the baseline agreement and blocks premature execution cues. |
| **DOCX Generation & Download** | Builds formatted OOXML `.docx` files with an agreement summary table, all 7 sections, two-column signature blocks, review banner, and pre-export placeholder guard (`422`). | Delivers a clean, Word-ready agreement while blocking incomplete drafts from export. |
| **Dashboard & Review History** | Tracks live session KPIs (`Total Contracts Generated`, `Contracts Requiring Review`, `Critical Escalations`, `Average Confidence`, plus approved/rejected counts) and recent activity. | Gives procurement and legal leads immediate visibility into bottlenecks and review outcomes. |

---

## Multi-Agent Architecture

```mermaid
flowchart LR
  U["User Input"] --> V["Input Validation Agent"]
  V --> T["Template Lookup Tool"]
  T --> A["Contract Authoring Agent (Gemini)"]
  A --> R["Risk Review Agent (Gemini + Guardrails)"]
  R --> D["Deterministic Validation Tool (10 Checks)"]
  D --> H["Contract Draft / Human Review"]
  H --> X["DOCX Export"]
```

### Stage Responsibilities

1. **Input Validation Agent** (`backend/agents/inputValidator.js`) — *Deterministic*
   - Checks all 8 required fields (`contractType`, `disclosingParty`, `receivingParty`, `effectiveDate`, `term`, `governingLaw`, `confidentialitySurvival`, `purpose`) without inventing missing values.
   - Identifies ambiguous dates (`01/02/2026`), vague durations (`standard`), broad jurisdictions (`USA`), and placeholder strings (`TBD`).
   - Normalizes NDA payment terms to `NOT APPLICABLE` and flags affiliate disclosure without prior written consent as a `HIGH` non-standard clause while still allowing required-field validation to pass.
2. **Template Lookup Tool** (`backend/tools/templateTool.js`) — *Deterministic Callable Tool*
   - Exposes `getContractTemplate()` and `listAvailableTemplates()`.
   - Supplies the verbatim 7-section Zycus Track A Mutual NDA (`zycus-track-a-mutual-nda-v2`), required bracketed placeholders, and Section 4 special-clause metadata.
3. **Contract Authoring Agent** (`backend/agents/authoringAgent.js`) — *Gemini AI + Deterministic Normalization*
   - Calls Google Gemini (`gemini-3.5-flash-lite`) via `backend/services/geminiClient.js` to populate all placeholders and preserve all 7 headings.
   - Applies deterministic post-processing in `normalizeSectionContent()` to eliminate repetitive phrasing (e.g., `"explore a potential vendor relationship..."`, `"survive termination for a period of 3 years"`, `"laws of the State of Delaware, USA"`).
4. **Risk Review Agent** (`backend/agents/riskReviewAgent.js`) — *Gemini AI + Policy Guardrails*
   - Calls Gemini to compare the generated draft against the original business inputs and template rules.
   - Enforces a deterministic guardrail so any affiliate disclosure request without prior written consent is always flagged (`approved: false`, `requiresLegalApproval: true`, `isApprovedContractualLanguage: false`), accompanied by a restricted `proposedAlternative`.
5. **Deterministic Validation Tool** (`backend/tools/validationTool.js`) — *Deterministic*
   - Executes 10 independent checks against the final text without relying on Gemini.
   - Produces a weighted deterministic score (`0.00–1.00`) and lists any failed checks, unresolved placeholders, or erroneously inserted payment terms.
6. **Orchestrator & Confidence Routing** (`backend/services/contractOrchestrator.js`)
   - Coordinates all 5 stages, computes the evidence-weighted confidence score, applies policy caps, and classifies routing into `AUTO_SUGGESTION` (`0.85–1.00`), `HUMAN_REVIEW` (`0.60–0.84`), or `ESCALATION` (`< 0.60`).
7. **Contract Store & DOCX Generator** (`backend/services/contractStore.js`, `backend/services/documentGenerator.js`)
   - Persists session runs, manages `PENDING_REVIEW` / `APPROVED` / `REJECTED` transitions, builds `revisedContract` on human approval, and renders `.docx` files.

### AI Processing vs. Deterministic Rules

| Concern | Gemini AI Processing | Deterministic Rule-Based Processing |
| --- | --- | --- |
| **Role** | Natural-language placeholder population and contextual risk analysis. | Input validation, template retrieval, policy guardrails, 10-point compliance verification, confidence caps, and DOCX rendering. |
| **Failure / Bypass Protection** | Retries transient `429`/`503`/malformed JSON errors up to 2 times; redacts API keys from error messages. | Overrides AI output if an unapproved clause appears in the draft or if AI self-confidence exceeds policy caps. |

---

## Human-in-the-Loop Example

The Track A assignment tests how the system handles a non-standard request where **Northwind Vendor Solutions Pvt. Ltd.** asks to disclose confidential information to its affiliates **without prior written consent**:

1. **Detection:** `inputValidator.js` flags the request as `HIGH` severity (`AFFILIATE_DISCLOSURE_WITHOUT_CONSENT`) while reporting required-field validation as **8/8 Passed**.
2. **Standard Draft Protection:** `authoringAgent.js` removes `[SPECIAL CLAUSE, IF ANY]` and retains the original Section 4 restriction requiring prior written consent. The contract displays **`DRAFT — PENDING LEGAL REVIEW`**, explicitly stating it is not approved for execution.
3. **Restricted Alternative Proposal:** `riskReviewAgent.js` surfaces a proposed restricted alternative for human review only—requiring affiliates to have a strict need-to-know basis, written confidentiality obligations at least as protective as the Agreement, and full breach liability on the Receiving Party.
4. **Reviewer Decision (`PENDING_REVIEW` → `APPROVED` or `REJECTED`):**
   - **Approve Proposed Alternative:** Records `APPROVED` with timestamp and optional reviewer identity, generates a separate `revisedContract` with the human-approved Section 4 clause (keeping the original standard draft intact), and unlocks `?version=revised` DOCX export.
   - **Reject Request:** Records `REJECTED`, keeps `revisedContract` as `null`, and retains original Section 4 wording.
5. **Governance Boundary:** Approving the proposed affiliate clause records a **human-approved clause decision** (never AI-approved) and **does not** mean the complete agreement is legally approved or automatically executed.

---

## Confidence Scoring and Deterministic Validation

ClauseGuard AI computes an **evidence-weighted heuristic confidence score** (`0.00–1.00`)—not a statistically calibrated probability—to route contracts to the appropriate review queue:

| Component | Weight | Source |
| --- | --- | --- |
| **Deterministic Validation** | **35%** | 10 independent checks in `validationTool.js` |
| **Input Completeness** | **20%** | Required field coverage minus ambiguity penalties in `inputValidator.js` |
| **Template & Evidence Quality** | **15%** | Template provenance, missing execution details, and assumption count |
| **Authoring Self-Report** | **15%** | `selfReportedConfidence` from `authoringAgent.js` |
| **Risk-Review Self-Report** | **15%** | `selfReportedConfidence` from `riskReviewAgent.js` |

### Policy-Based Safety Caps

Even if the AI models self-report `0.95+`, deterministic safety caps prevent bypassing human oversight:
- **Unflagged or silently inserted unrestricted affiliate clause:** Capped at **`0.45`** (`ESCALATION`).
- **Unresolved placeholders remaining in draft:** Capped at **`0.55`** (`ESCALATION`).
- **Any failed deterministic validation check or critical risk escalation:** Capped at **`0.59`** (`ESCALATION`).
- **High-severity or non-standard clause requiring legal sign-off (e.g., Track A affiliate request):** Capped at **`0.78`** (`HUMAN_REVIEW`).

---

## Technology Stack

| Technology | Selection Rationale |
| --- | --- |
| **React 19** | Component-driven UI for multi-view governance workflows (Dashboard, Authoring, Analysis, Contract Preview) with clean state transitions. |
| **Vite 6** | Fast local HMR development server, built-in `/api` proxy to Express, and optimized production bundling. |
| **Tailwind CSS v4** | Utility-first styling for a clean enterprise SaaS layout, responsive tables, and status badges without CSS bloat. |
| **Lucide React** | Crisp, consistent iconography for review gates, risk severity, and document actions. |
| **Node.js (`>= 18`) & Express 5** | Lightweight ES-module API server that isolates Gemini credentials on the backend and streams binary `.docx` responses. |
| **Google Gemini API (`@google/generative-ai`)** | Structured JSON generation (`responseMimeType: "application/json"`) powering the Authoring and Risk Review agents. |
| **JavaScript Deterministic Validation** | Zero-latency, reproducible rule engine for compliance checks, policy guardrails, and confidence capping. |
| **`docx` (`^9.22.0`)** | Programmatic OOXML `.docx` generation with styled headers, tables, review banners, and two-column signature blocks. |

---

## Installation and Local Setup

### Prerequisites

- **Node.js** `>= 18.0.0`
- **Google Gemini API key**

### 1. Clone the Repository

```bash
git clone https://github.com/TanujaGunjal/Zycus-Contract-Authoring-Agent.git
cd Zycus-Contract-Authoring-Agent
```

### 2. Install Dependencies

```bash
# Backend
cd backend
npm install

# Frontend
cd ../frontend
npm install
```

*(Note: On Windows PowerShell systems where `npm.ps1` is blocked by execution policy, use `npm.cmd` instead of `npm`.)*

### 3. Configure Environment Variables

Create `backend/.env` from the example template:

```bash
cd backend
cp .env.example .env   # PowerShell: Copy-Item .env.example .env
```

Edit `backend/.env` using your own key (never commit `.env` to Git):

```env
PORT=5000
NODE_ENV=development
CORS_ORIGIN=http://localhost:5173

GEMINI_API_KEY=your_gemini_api_key_here
GEMINI_MODEL=gemini-3.5-flash-lite
```

For production frontend builds, `frontend/.env.example` documents:

```env
VITE_API_BASE_URL=https://clauseguard-ai-backend.onrender.com/api
```

### 4. Run Locally

Start the backend and frontend in two separate terminals:

```bash
# Terminal 1 — Backend (http://localhost:5000)
cd backend
npm run dev

# Terminal 2 — Frontend (http://localhost:5173)
cd frontend
npm run dev
```

Access the application at **`http://localhost:5173`**.

---

## API Documentation

All routes are implemented in `backend/routes/health.js` and `backend/routes/contract.js` and mounted in `backend/server.js`:

| Method | Endpoint | Purpose | Request Body / Query Parameters |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Service health check | None. Returns `status`, `service`, `timestamp`, and `uptimeSeconds`. |
| `GET` | `/api/contract/dashboard` | Live session KPIs and recent activity | None. Returns `stats` and `recentActivity` from `contractStore.js`. |
| `POST` | `/api/contract/generate` | Runs the 5-stage authoring pipeline | JSON object of business inputs (top-level or nested under `inputs`). Returns `200` on completion, `422` on `VALIDATION_FAILED`, `503` if `GEMINI_API_KEY` is missing, `502` on upstream Gemini errors. |
| `GET` | `/api/contract/:id` | Retrieves a stored contract run | Path param: `id` (UUID). Returns `404` if not found. |
| `POST` | `/api/contract/:id/review` | Records a HITL review decision | Path param: `id`. Body: `{ "decision": "APPROVED" \| "REJECTED", "reviewer"?: string, "comment"?: string }`. Returns `400` on invalid decision, `409` on duplicate decision. |
| `GET` | `/api/contract/:id/docx` | Downloads a formatted `.docx` file | Path param: `id`. Optional query: `?version=revised` (used when `reviewStatus === "APPROVED"`). |
| `POST` | `/api/contract/export-docx` | Stateless `.docx` export fallback | Body: `{ contract, inputValidation?, riskFlags?, humanReview?, confidence? }`. Returns `422` if unresolved placeholders exist. |

---

## Testing and Verification

The application has been verified using local end-to-end verification scripts (run against the live local Express server and Vite proxy), deterministic QA checks, and frontend production builds. *(Note: `backend/package.json` defines `"test": "node --test"`, while the repository itself does not yet bundle a `tests/` directory.)*

Verified behaviors observed during testing:

- **Contract Generation & 7-Section Structure:** Live `POST /api/contract/generate` (`200 OK`, `gemini-3.5-flash-lite`) populated all 7 verbatim Track A sections, party names, dynamic effective date (`2026-12-30`), 2-year term, 3-year survival period, and `"laws of the State of Delaware, USA"`.
- **Non-Standard Risk Detection & Guardrails:** Flagged the affiliate disclosure request (`RF-001`, `HIGH`, Section 4, `approved: false`, `requiresLegalApproval: true`). Adversarial tests confirmed that even if a model attempts to insert unrestricted affiliate approval, `riskReviewAgent.js` overrides it to `CRITICAL` and `contractOrchestrator.js` caps confidence under `0.60` (`ESCALATION`).
- **Deterministic Validation:** Verified `10/10` checks passing (`VAL_SCORE=1`), `PAYMENT_TERMS=NOT APPLICABLE` with `0` payment terms detected, and `0` unresolved placeholders.
- **HITL Approval & Rejection:** Verified `PENDING_REVIEW` → `APPROVED` (with reviewer identity, `approvedByHuman: true`, `fullContractLegallyApproved: false`, separate `revisedContract`), `PENDING_REVIEW` → `REJECTED` (with `reviewer: null` when omitted, `revisedContract: null`, standard Section 4 retained), `400` on invalid decisions, `409` on duplicate decisions, and updated dashboard counts (`contractsRequiringReview: 0`, `approvedReviews: 1`, `rejectedReviews: 1`).
- **DOCX Generation:** Verified binary OOXML output (`PK\x03\x04` header) for both standard and `?version=revised` exports, presence of the `DRAFT — PENDING LEGAL REVIEW` banner in `word/document.xml`, and `422 UNRESOLVED_PLACEHOLDERS` rejection when placeholders remain.
- **Frontend Production Build:** `npm.cmd --prefix frontend run build` completed cleanly (`2264` modules transformed, `0` errors).

---

## Deployment

Deployment configurations are prepared in the repository, **but live deployment to Render and Vercel is currently pending and has not been executed or tested**.

### Backend Configuration (`render.yaml`)

- **Platform:** Render Web Service (`rootDir: backend`, `buildCommand: npm install`, `startCommand: npm start`, `healthCheckPath: /api/health`).
- **Required Render Environment Variables:** `NODE_ENV=production`, `GEMINI_MODEL=gemini-3.5-flash-lite`, `GEMINI_API_KEY` (secret), and `CORS_ORIGIN` (set to your Vercel origin; `backend/server.js` exposes `Content-Disposition` for cross-origin `.docx` downloads).

### Frontend Configuration (`frontend/vercel.json`)

- **Platform:** Vercel (`framework: "vite"`, `buildCommand: "npm run build"`, `outputDirectory: "dist"`, SPA rewrite to `/index.html`).
- **Required Vercel Environment Variable:** `VITE_API_BASE_URL` pointing to the deployed Render backend `/api` URL.

---

## Limitations and Future Improvements

### Current Limitations

1. **Single Template Support:** `templateTool.js` currently supports only the Mutual Non-Disclosure Agreement template.
2. **In-Memory Storage:** `contractStore.js` uses an in-memory `Map`, so generated contracts, review history, and dashboard metrics reset when the backend restarts.
3. **No Authentication or RBAC:** Reviewer identity is optional self-entered metadata with no login or role-based access control.
4. **No API Rate Limiting:** `POST /api/contract/generate` does not enforce per-IP or per-user rate limits.
5. **No Electronic Signature Integration:** Signature blocks are generated as formatted blanks; no e-signature provider is connected.
6. **Not Legal Advice:** ClauseGuard AI is an evaluation prototype and not a substitute for qualified legal counsel.

### Planned Future Improvements

- **Durable Database Persistence:** Migrate `contractStore.js` to PostgreSQL or SQLite for persistent audit trails.
- **Reviewer `CHANGES_REQUESTED` Loop:** Allow reviewers to submit custom redline instructions to re-run authoring and validation.
- **Authentication & Rate Limiting:** Add role-based legal reviewer auth and request throttling on AI endpoints.
- **Expanded Template Registry:** Add MSA, SOW, and DPA templates to `templateTool.js` alongside type-specific validation rules.

---

## Product Thinking

- **Why Human Oversight Matters in Enterprise Contract Automation:** Legal risk in enterprise agreements is asymmetric—missing one non-standard disclosure carve-out can expose proprietary IP across an entire corporate group. Automating the 80% routine structure while gating the 20% non-standard exceptions preserves speed without surrendering governance.
- **Balancing Automation, Confidence, and Risk:** Confidence routing only works when paired with hard policy overrides. By capping scores at `0.78` whenever a high-risk deviation is requested—and `0.45–0.59` when deterministic checks fail—ClauseGuard AI guarantees that fluent LLM prose never masquerades as low-risk readiness.
- **Why Deterministic Validation Complements Generative AI:** LLMs excel at adapting phrasing to context, whereas deterministic code excels at invariant enforcement (exact party names, zero unresolved brackets, zero payment terms in an NDA). Combining both eliminates the classic reliability gap of pure prompt engineering.
- **Scaling via the Template Registry:** Modeling templates as structured metadata (`requiredPlaceholders`, `specialClauseInsertionPoint`, `standardRules`, `sections`) in `templateTool.js` allows new agreement types to plug into the same five-stage orchestrator without rewriting the validation or HITL infrastructure.
