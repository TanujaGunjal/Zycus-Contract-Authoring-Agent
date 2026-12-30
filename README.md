# ClauseGuard AI

An AI contract authoring agent that drafts Mutual Non-Disclosure Agreements (NDAs) while keeping non-standard legal decisions under human control.

---

## Links

- **Live Demo:** *Pending deployment — share your Vercel URL here once deployed*
- **Repository:** [https://github.com/TanujaGunjal/Zycus-Contract-Authoring-Agent](https://github.com/TanujaGunjal/Zycus-Contract-Authoring-Agent)

---

## Problem and Solution

Procurement and legal teams lose time drafting routine NDAs from incomplete or risky business requests. Letting an AI model draft contracts unchecked creates real danger: it can invent missing party details, insert payment clauses into an NDA, or quietly accept non-standard terms.

ClauseGuard AI solves this by separating drafting from control. It fills the seven-section Zycus Track A Mutual NDA template using Google Gemini, then verifies the output with ten independent rule-based checks. Standard contracts pass cleanly, while missing inputs block drafting and non-standard requests require human approval before entering a revised agreement.

---

## How It Works

```mermaid
flowchart LR
  A["Business Inputs"] --> B["Input Validator"]
  B -->|Missing or Ambiguous| X["BLOCKED"]
  B -->|Complete| C["Template Lookup"]
  C --> D["Authoring Agent (Gemini)"]
  D --> E["Risk Review Agent (Gemini + Rules)"]
  E --> F["10 Deterministic Checks"]
  F --> G{"Readiness Gate"}
  G -->|Standard| R["READY"]
  G -->|Flagged Clause| H["Human Review (Approve / Edit / Reject)"]
  R --> W["Download Word (.docx)"]
  H --> W
```

---

## Agents and Tools

| Component | File | What It Does | AI or Fixed Rules |
| --- | --- | --- | --- |
| **Input Validator** | `backend/agents/inputValidator.js` | Checks 8 required fields, catches placeholders/ambiguity, resolves `"today's date"` when requested, marks NDA payment terms `NOT APPLICABLE`, and flags special requests. | Fixed rules |
| **Template Lookup Tool** | `backend/tools/templateTool.js` | Supplies the seven-section Track A Mutual NDA template, bracketed placeholders, and proposed bilateral wording for Sections 4 and 5. | Fixed rules |
| **Authoring Agent** | `backend/agents/authoringAgent.js` | Populates all placeholders via Gemini without inventing missing facts, inserting payment terms, or adding unapproved clauses. | Gemini AI + fixed cleanup |
| **Risk Review Agent** | `backend/agents/riskReviewAgent.js` | Audits the draft against original inputs and flags non-standard requests (including unilateral vs. mutual wording in Sections 4 and 5). | Gemini AI + fixed guardrails |
| **Validation Tool** | `backend/tools/validationTool.js` | Runs 10 independent checks on party names, date, term, survival, governing law, zero payment terms, zero placeholders, 7 headings, and affiliate flagging. | Fixed rules |
| **Orchestrator & Review Store** | `backend/services/contractOrchestrator.js`, `backend/services/contractStore.js` | Sets `READY` / `NEEDS REVIEW` / `BLOCKED`, records human decisions (`APPROVED` / `REJECTED`), prevents duplicates (`409`), and builds revised drafts. | Fixed rules |
| **DOCX Generator** | `backend/services/documentGenerator.js` | Builds a formatted Word (`.docx`) file with a `DRAFT — PENDING LEGAL REVIEW` banner while pending, all 7 sections, and signature blocks. | Fixed rules |

---

## Human Review Example: Affiliate Disclosure Request

1. **Request submitted:** The receiving party asks to disclose confidential information to its affiliates without prior written consent.
2. **Flagged, not inserted:** The Input Validator and Risk Review Agent mark this as `HIGH` risk (`NEEDS REVIEW`). Section 4 keeps its original prior-written-consent wording, and the contract shows `DRAFT — PENDING LEGAL REVIEW`.
3. **Restricted alternative proposed:** The system presents a separate, restricted fallback clause (need-to-know basis, equivalent written confidentiality obligations, and full breach liability) alongside an editable text box.
4. **Mutual wording choice:** The reviewer can also choose to keep the original Sections 4 & 5 wording or select a proposed bilateral version.
5. **Reviewer decides:**
   - **Approve (as-is or edited):** Validates the text is non-empty, saves the original AI suggestion separately from any reviewer edits, and generates a separate revised draft (`?version=revised`) while leaving the original NDA untouched.
   - **Reject:** Retains the standard Section 4 wording and never inserts the affiliate carve-out.
6. **Clear boundary:** Approving a clause records a human clause decision—not an AI approval—and does not mean the full contract is legally approved or executed.

---

## Readiness Gates: Proceed, Review, or Block

| Status | When It Triggers | System Behavior |
| --- | --- | --- |
| **`READY`** | All 8 required fields are clear, all 10 deterministic checks pass, and no non-standard clause exists. | Contract is generated and ready for download. |
| **`NEEDS REVIEW`** | Required inputs are complete and deterministic checks pass, but a non-standard clause (such as affiliate disclosure) is flagged. | Standard draft is generated with a `PENDING LEGAL REVIEW` banner; human approval or rejection is required. |
| **`BLOCKED`** | Essential information is missing (e.g., no company name), ambiguous (e.g., `"a few years"`), or fails deterministic checks. | Halts before AI authoring so missing facts are never invented; shows exact clarification items. |

---

## Key Design Decisions

- **Deterministic gates over AI confidence percentages:** The backend keeps an internal weighted score for diagnostics, but user-facing status (`READY`, `NEEDS REVIEW`, `BLOCKED`) is rule-based so high AI self-confidence cannot bypass legal review.
- **Backend-only Gemini calls:** Keeping `@google/generative-ai` on the Express server prevents API key exposure and lets us enforce guardrails and key redaction on every response.
- **Separate baseline vs. revised drafts:** Approving or editing a proposed clause creates a new `revisedContract` rather than overwriting the original standard NDA, preserving an auditable trail.
- **Pre-export placeholder guard:** The DOCX generator refuses export (`422`) if any bracketed placeholder remains unresolved.

---

## Assumptions

- All NDA validation rules, risk severity levels, `READY` / `NEEDS REVIEW` / `BLOCKED` gates, the proposed restricted affiliate clause, and the proposed bilateral wording for Sections 4 & 5 are **implementation assumptions created for this project**. No separate legal playbook or rulebook was provided in the assignment, and these rules are not official Zycus legal policies.
- Contracts and review decisions are stored in memory (`contractStore.js`) for the active server session, and reviewer identity is optional self-entered text without login.

---

## How to Run Locally

```bash
# 1. Start Backend (http://localhost:5000)
cd backend
npm install
cp .env.example .env   # PowerShell: Copy-Item .env.example .env
# Set GEMINI_API_KEY=your_key_here in backend/.env
npm run dev

# 2. Start Frontend in a second terminal (http://localhost:5173)
cd frontend
npm install
npm run dev
```

*(On Windows PowerShell if `npm.ps1` is blocked, use `npm.cmd`.)*

---

## Tests Performed

1. **Automated Scenario Suite (`npm.cmd --prefix backend test` — `5/5` passed):**
   - **Missing company name:** Confirmed `BLOCKED`, `contract: null`, AI not called.
   - **Ambiguous term (`"a few years"`):** Confirmed `BLOCKED` with clarification reason.
   - **Payment terms (`"Net 15"`):** Confirmed `READY`, warning raised, `0` payment terms in contract text.
   - **Affiliate disclosure request:** Confirmed `NEEDS REVIEW`, `HIGH` risk, standard Section 4 retained.
   - **Editable proposed clause + bilateral wording:** Confirmed empty edit rejected (`400`), AI suggestion stored separately from edited text, revised `.docx` generated (`PK\x03\x04`), and duplicate review blocked (`409`).
2. **Frontend Production Build (`npm.cmd --prefix frontend run build`):** Passed (`2264` modules, `0` errors).
3. **Live Gemini End-to-End Run (prior to the latest UI/status refactor):** Verified `POST /api/contract/generate` (`200`, `gemini-3.5-flash-lite`) and `GET /api/contract/:id/docx` (`200`, `14,214` bytes) with the Track A sample inputs.
