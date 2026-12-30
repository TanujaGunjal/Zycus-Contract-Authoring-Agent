import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  FileText,
  History,
  Info,
  Loader2,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import {
  CheckStatusBadge,
  ReviewStatusBadge,
  SeverityBadge,
  StatusBadge,
  WorkflowStatusBadge,
} from '../components/StatusBadge.jsx';

const BREAKDOWN_LABELS = {
  deterministicValidation: 'Deterministic Validation',
  inputCompleteness: 'Input Completeness',
  templateAndEvidence: 'Template & Evidence Quality',
  authoringSelfReported: 'Authoring Agent Self-Confidence',
  riskReviewSelfReported: 'Risk Review Agent Self-Confidence',
};

function EmptyAnalysis({ onGoAuthoring }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-6 py-16 text-center shadow-xs">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-500">
        <ShieldCheck className="h-6 w-6" />
      </div>
      <h3 className="mt-4 text-base font-semibold text-slate-900">
        No analysis results available yet
      </h3>
      <p className="mx-auto mt-1 max-w-md text-sm text-slate-500">
        Submit a contract authoring request to inspect input validation, risk flags,
        evidence-weighted confidence scores, and deterministic verification results.
      </p>
      <button
        type="button"
        onClick={onGoAuthoring}
        className="mt-5 inline-flex items-center gap-2 rounded-lg bg-blue-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-blue-800"
      >
        Go to Contract Authoring
        <ArrowRight className="h-4 w-4" />
      </button>
    </div>
  );
}

export default function AnalysisPage({
  record,
  onGoAuthoring,
  onViewContract,
  onSubmitReview,
  isSubmittingReview = false,
  reviewError = '',
}) {
  const [reviewerName, setReviewerName] = useState('');
  const [reviewComment, setReviewComment] = useState('');
  const [wordingOption, setWordingOption] = useState('PRESERVE_ORIGINAL');
  const [editedClause, setEditedClause] = useState('');
  const [localValidationError, setLocalValidationError] = useState('');
  const [pendingConfirm, setPendingConfirm] = useState(null);

  const initialProposedAlternative =
    record?.riskFlags?.find(
      (flag) => flag.code?.includes('AFFILIATE') || /\baffiliates?\b/i.test(flag.issue || ''),
    )?.proposedAlternative || '';

  useEffect(() => {
    setEditedClause(initialProposedAlternative);
    setWordingOption(record?.reviewDecision?.wordingOption || 'PRESERVE_ORIGINAL');
    setLocalValidationError('');
    setPendingConfirm(null);
  }, [record?.id, initialProposedAlternative, record?.reviewDecision?.wordingOption]);

  if (!record) {
    return <EmptyAnalysis onGoAuthoring={onGoAuthoring} />;
  }

  const {
    id: contractId,
    status,
    pipeline = [],
    workflowStatus,
    confidence,
    humanReview,
    riskReview,
    riskFlags = [],
    validationResults,
    inputValidation,
    reviewStatus = 'PENDING_REVIEW',
    reviewDecision,
    reviewHistory = [],
  } = record;

  const mutualConsistency = riskReview?.mutualConsistencyCheck;

  const currentWorkflowStatus =
    workflowStatus?.status ||
    (status === 'VALIDATION_FAILED'
      ? 'BLOCKED'
      : humanReview?.required
        ? 'NEEDS REVIEW'
        : 'READY');

  const isDecisionFinalized = reviewStatus === 'APPROVED' || reviewStatus === 'REJECTED';

  const handleConfirmDecision = async () => {
    if (!pendingConfirm || !contractId || !onSubmitReview) return;
    if (pendingConfirm === 'APPROVED' && !editedClause.trim()) {
      setLocalValidationError('Approved clause wording cannot be empty.');
      setPendingConfirm(null);
      return;
    }
    setLocalValidationError('');
    await onSubmitReview(contractId, {
      decision: pendingConfirm,
      reviewer: reviewerName,
      comment: reviewComment,
      wordingOption,
      ...(pendingConfirm === 'APPROVED' ? { editedClause: editedClause.trim() } : {}),
    });
    setPendingConfirm(null);
  };

  const missingFields = inputValidation?.missingFields || [];
  const ambiguousFields = inputValidation?.ambiguousFields || [];
  const inputErrors = inputValidation?.errors || [];
  const missingExecutionDetails = inputValidation?.metadata?.missingExecutionDetails || [];
  const paymentTermsStatus = inputValidation?.metadata?.paymentTermsStatus;
  const paymentTermsDisplay =
    paymentTermsStatus === 'NOT_APPLICABLE' ||
    inputValidation?.normalizedInputs?.paymentTerms === 'NOT APPLICABLE'
      ? 'Not Applicable'
      : inputValidation?.normalizedInputs?.paymentTerms || 'Not Provided';

  const affiliateFlags = riskFlags.filter(
    (flag) => flag.code?.includes('AFFILIATE') || /\baffiliates?\b/i.test(flag.issue || ''),
  );

  const scorePct = confidence?.overall !== undefined ? Math.round(confidence.overall * 100) : 0;
  const scoreBarColor =
    confidence?.band === 'AUTO_SUGGESTION'
      ? 'bg-emerald-600'
      : confidence?.band === 'HUMAN_REVIEW'
        ? 'bg-amber-500'
        : 'bg-rose-600';

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-slate-900">
            Analysis Results
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            {status === 'VALIDATION_FAILED'
              ? 'Pipeline halted at Stage 1 because required inputs were missing or ambiguous.'
              : 'Evidence-weighted review combining AI agents and deterministic validation.'}
          </p>
        </div>
        {record.contract && (
          <button
            type="button"
            onClick={onViewContract}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-blue-800"
          >
            <FileText className="h-4 w-4" />
            View Generated Contract
          </button>
        )}
      </div>

      {/* Input Validation Summary Strip */}
      {inputValidation && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-xs">
          <StatusBadge tone={inputValidation.isValid && inputValidation.readyForDrafting ? 'emerald' : 'rose'}>
            Required Fields: {inputValidation.summary?.providedCount ?? 0}/
            {inputValidation.summary?.requiredCount ?? 8}{' '}
            {inputValidation.isValid && inputValidation.readyForDrafting ? 'Passed' : 'Action Needed'}
          </StatusBadge>
          <StatusBadge tone={(inputValidation.summary?.nonStandardCount ?? 0) > 0 ? 'amber' : 'emerald'}>
            {inputValidation.summary?.nonStandardCount ?? 0} Non-Standard{' '}
            {(inputValidation.summary?.nonStandardCount ?? 0) === 1 ? 'Request' : 'Requests'}
          </StatusBadge>
          <StatusBadge tone="blue">Payment Terms: {paymentTermsDisplay}</StatusBadge>
          {affiliateFlags.length > 0 && <ReviewStatusBadge status={reviewStatus} />}
        </div>
      )}

      {/* Prominent Human Review Warning Banner */}
      {humanReview?.required && (
        <div
          className={`rounded-xl border p-5 ${
            humanReview.escalationRequired
              ? 'border-rose-300 bg-rose-50 text-rose-900'
              : 'border-amber-300 bg-amber-50 text-amber-950'
          }`}
        >
          <div className="flex items-start gap-3">
            {humanReview.escalationRequired ? (
              <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
            ) : (
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            )}
            <div className="flex-1 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-semibold">
                  {humanReview.escalationRequired
                    ? 'Escalation Required — Do Not Execute'
                    : 'Human & Legal Review Required Before Execution'}
                </h3>
                {humanReview.requiredApprovers?.length > 0 && (
                  <StatusBadge tone={humanReview.escalationRequired ? 'rose' : 'amber'}>
                    Approvers: {humanReview.requiredApprovers.join(', ')}
                  </StatusBadge>
                )}
              </div>
              <ul className="list-disc space-y-1 pl-5 text-xs leading-5">
                {humanReview.reasons?.map((reason) => (
                  <li key={reason}>{reason}</li>
                ))}
              </ul>
              {humanReview.actionItems?.length > 0 && (
                <div className="mt-2 rounded-lg bg-white/70 p-3 text-xs">
                  <p className="font-semibold">Required Action Items</p>
                  <ul className="mt-1 space-y-1">
                    {humanReview.actionItems.map((item) => (
                      <li key={item}>• {item}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Explicit Affiliate Disclosure Approval Alert + HITL Workflow */}
      {affiliateFlags.length > 0 && (
        <div
          className={`rounded-xl border-2 bg-white p-5 shadow-xs ${
            reviewStatus === 'APPROVED'
              ? 'border-emerald-300'
              : reviewStatus === 'REJECTED'
                ? 'border-slate-300'
                : 'border-rose-300'
          }`}
        >
          <div className="flex items-start gap-3">
            <div
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                reviewStatus === 'APPROVED'
                  ? 'bg-emerald-100 text-emerald-700'
                  : reviewStatus === 'REJECTED'
                    ? 'bg-slate-100 text-slate-700'
                    : 'bg-rose-100 text-rose-700'
              }`}
            >
              <ShieldAlert className="h-5 w-5" />
            </div>
            <div className="flex-1 space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-semibold text-slate-900">
                  Affiliate Disclosure Request — Human-in-the-Loop Review
                </h3>
                <ReviewStatusBadge status={reviewStatus} />
                {reviewStatus === 'APPROVED' ? (
                  <StatusBadge tone="emerald">Human-Approved Clause (Not AI-Approved)</StatusBadge>
                ) : reviewStatus === 'REJECTED' ? (
                  <StatusBadge tone="slate">Standard Section 4 Retained</StatusBadge>
                ) : (
                  <StatusBadge tone="rose">NOT APPROVED</StatusBadge>
                )}
              </div>

              <p className="text-sm text-slate-700">{affiliateFlags[0].issue}</p>

              <p className="text-xs text-slate-600">
                <span className="font-semibold">Standard position:</span>{' '}
                {affiliateFlags[0].standardPosition ||
                  'Prior written consent required before sharing confidential information with affiliates.'}
              </p>

              {affiliateFlags[0].proposedAlternative && (
                <div className="space-y-3 rounded-lg border border-dashed border-amber-400 bg-amber-50 p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wide text-amber-900">
                      Original AI Suggestion — Not Approved Contractual Language
                    </span>
                    <StatusBadge tone="amber">AI-Generated Draft Suggestion</StatusBadge>
                  </div>
                  <p className="text-xs italic leading-5 text-amber-950">
                    &ldquo;{affiliateFlags[0].originalProposedAlternative || affiliateFlags[0].proposedAlternative}&rdquo;
                  </p>

                  <div className="border-t border-amber-200 pt-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label
                        htmlFor="editableProposedClause"
                        className="text-xs font-semibold text-slate-900"
                      >
                        Reviewer Editable Proposed Clause
                      </label>
                      {!isDecisionFinalized &&
                        editedClause.trim() !==
                          (affiliateFlags[0].originalProposedAlternative ||
                            affiliateFlags[0].proposedAlternative) && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditedClause(
                                affiliateFlags[0].originalProposedAlternative ||
                                  affiliateFlags[0].proposedAlternative,
                              );
                              setLocalValidationError('');
                            }}
                            className="text-[11px] font-medium text-blue-900 underline hover:text-blue-700"
                          >
                            Reset to AI Suggestion
                          </button>
                        )}
                    </div>
                    <textarea
                      id="editableProposedClause"
                      rows={3}
                      value={
                        isDecisionFinalized
                          ? affiliateFlags[0].finalApprovedWording ||
                            affiliateFlags[0].proposedAlternative
                          : editedClause
                      }
                      onChange={(e) => {
                        setEditedClause(e.target.value);
                        if (localValidationError) setLocalValidationError('');
                      }}
                      disabled={isDecisionFinalized || isSubmittingReview}
                      className="mt-1.5 w-full rounded-md border border-amber-300 bg-white px-3 py-2 text-xs leading-5 text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-100 disabled:bg-slate-100 disabled:text-slate-600"
                    />
                    <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                      <span>
                        {isDecisionFinalized
                          ? affiliateFlags[0].wasEditedByReviewer
                            ? 'Source: Reviewer-Edited Text (Human-Approved)'
                            : reviewStatus === 'APPROVED'
                              ? 'Source: Original AI Suggestion (Human-Approved)'
                              : 'Source: Rejected — Not Inserted'
                          : editedClause.trim() !==
                              (affiliateFlags[0].originalProposedAlternative ||
                                affiliateFlags[0].proposedAlternative)
                            ? 'Modified by reviewer — will be recorded separately from the AI suggestion.'
                            : 'Unmodified AI suggestion — edit above if legal counsel requires custom wording.'}
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {(localValidationError || reviewError) && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
                  {localValidationError || reviewError}
                </div>
              )}

              {/* Mutual NDA Consistency Check (Sections 4 & 5) */}
              {mutualConsistency?.detected && (
                <div className="rounded-lg border border-blue-200 bg-blue-50/60 p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-blue-950">
                      Mutual NDA Consistency Check (Sections 4 &amp; 5)
                    </span>
                    <StatusBadge tone="amber">
                      Proposed Drafting Option — Requires Legal Review
                    </StatusBadge>
                  </div>
                  <p className="mt-1.5 text-xs leading-5 text-slate-700">
                    {mutualConsistency.explanation}
                  </p>
                  <div className="mt-3 space-y-2">
                    <label className="flex cursor-pointer items-start gap-2.5 rounded-md border border-slate-200 bg-white p-2.5 text-xs">
                      <input
                        type="radio"
                        name="wordingOption"
                        value="PRESERVE_ORIGINAL"
                        checked={
                          (isDecisionFinalized
                            ? reviewDecision?.wordingOption || 'PRESERVE_ORIGINAL'
                            : wordingOption) === 'PRESERVE_ORIGINAL'
                        }
                        onChange={(e) => setWordingOption(e.target.value)}
                        disabled={isDecisionFinalized || isSubmittingReview}
                        className="mt-0.5"
                      />
                      <div>
                        <span className="font-semibold text-slate-900">
                          Preserve Original Supplied Template Wording (Default)
                        </span>
                        <p className="text-slate-500">
                          Keeps original Track A Sections 4 &amp; 5 wording untouched.
                        </p>
                      </div>
                    </label>
                    <label className="flex cursor-pointer items-start gap-2.5 rounded-md border border-amber-300 bg-white p-2.5 text-xs">
                      <input
                        type="radio"
                        name="wordingOption"
                        value="BILATERAL_SECTIONS_4_AND_5"
                        checked={
                          (isDecisionFinalized
                            ? reviewDecision?.wordingOption
                            : wordingOption) === 'BILATERAL_SECTIONS_4_AND_5'
                        }
                        onChange={(e) => setWordingOption(e.target.value)}
                        disabled={isDecisionFinalized || isSubmittingReview}
                        className="mt-0.5"
                      />
                      <div className="space-y-1">
                        <span className="font-semibold text-slate-900">
                          Use Proposed Bilateral Wording for Sections 4 &amp; 5 (Requires Legal Review)
                        </span>
                        <p className="italic text-slate-600">
                          <strong>Sec. 4:</strong> &ldquo;{mutualConsistency.proposedBilateralWording?.section4}&rdquo;
                        </p>
                        <p className="italic text-slate-600">
                          <strong>Sec. 5:</strong> &ldquo;{mutualConsistency.proposedBilateralWording?.section5}&rdquo;
                        </p>
                      </div>
                    </label>
                  </div>
                </div>
              )}

              {/* Reviewer Inputs & Action Buttons */}
              {contractId && onSubmitReview && (
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="reviewerName"
                        className="block text-xs font-medium text-slate-700"
                      >
                        Reviewer Identity <span className="text-slate-400">(optional)</span>
                      </label>
                      <input
                        id="reviewerName"
                        type="text"
                        value={reviewerName}
                        onChange={(e) => setReviewerName(e.target.value)}
                        disabled={isDecisionFinalized || isSubmittingReview}
                        placeholder="e.g., Jane Doe (Legal Counsel)"
                        className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 disabled:bg-slate-100 disabled:text-slate-500"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="reviewComment"
                        className="block text-xs font-medium text-slate-700"
                      >
                        Review Notes <span className="text-slate-400">(optional)</span>
                      </label>
                      <input
                        id="reviewComment"
                        type="text"
                        value={reviewComment}
                        onChange={(e) => setReviewComment(e.target.value)}
                        disabled={isDecisionFinalized || isSubmittingReview}
                        placeholder="Reason or conditions for decision"
                        className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 disabled:bg-slate-100 disabled:text-slate-500"
                      />
                    </div>
                  </div>

                  {/* Confirmation Prompt */}
                  {pendingConfirm && !isDecisionFinalized && (
                    <div className="mt-3 flex flex-col justify-between gap-3 rounded-lg border border-amber-300 bg-amber-50 p-3 sm:flex-row sm:items-center">
                      <p className="text-xs font-medium text-amber-950">
                        {pendingConfirm === 'APPROVED'
                          ? 'Confirm human approval of the restricted affiliate alternative? This does not legally approve or execute the entire agreement.'
                          : 'Confirm rejection of the affiliate carve-out? Standard Section 4 (prior written consent) will be retained.'}
                      </p>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setPendingConfirm(null)}
                          disabled={isSubmittingReview}
                          className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={handleConfirmDecision}
                          disabled={isSubmittingReview}
                          className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold text-white ${
                            pendingConfirm === 'APPROVED'
                              ? 'bg-emerald-700 hover:bg-emerald-800'
                              : 'bg-rose-700 hover:bg-rose-800'
                          }`}
                        >
                          {isSubmittingReview && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                          Confirm {pendingConfirm === 'APPROVED' ? 'Approval' : 'Rejection'}
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                    <p className="text-[11px] text-slate-500">
                      {isDecisionFinalized
                        ? `Decision finalized (${reviewStatus}). Buttons are locked to prevent duplicate changes.`
                        : 'Human review required. AI cannot approve its own flagged clause.'}
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setPendingConfirm('REJECTED')}
                        disabled={isDecisionFinalized || isSubmittingReview}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-white px-3.5 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        Reject Request
                      </button>
                      <button
                        type="button"
                        onClick={() => setPendingConfirm('APPROVED')}
                        disabled={isDecisionFinalized || isSubmittingReview}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Approve Proposed Alternative
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Reviewer Decision History */}
              {reviewHistory.length > 0 && (
                <div className="rounded-lg border border-slate-200 bg-white p-3.5">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                    <History className="h-3.5 w-3.5 text-blue-900" />
                    Reviewer Decision History
                  </div>
                  <div className="mt-2 space-y-2">
                    {reviewHistory.map((entry) => (
                      <div
                        key={`${entry.timestamp}-${entry.decision}`}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-slate-50 px-3 py-2 text-xs"
                      >
                        <div className="space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <ReviewStatusBadge status={entry.decision} />
                            <span className="font-medium text-slate-800">
                              Reviewer: {entry.reviewer || 'Not provided'}
                            </span>
                            {entry.wordingOption && (
                              <StatusBadge tone="blue">
                                {entry.wordingOption === 'BILATERAL_SECTIONS_4_AND_5'
                                  ? 'Bilateral Sec. 4 & 5 Selected'
                                  : 'Original Template Wording'}
                              </StatusBadge>
                            )}
                            {entry.decision === 'APPROVED' && (
                              <StatusBadge tone={entry.wasEditedByReviewer ? 'amber' : 'emerald'}>
                                {entry.wasEditedByReviewer
                                  ? 'Reviewer-Edited Clause'
                                  : 'AI Suggestion (Human-Approved)'}
                              </StatusBadge>
                            )}
                          </div>
                          {entry.comment && (
                            <p className="text-slate-600">Notes: {entry.comment}</p>
                          )}
                        </div>
                        <span className="text-[11px] text-slate-500">
                          {new Date(entry.timestamp).toLocaleString()}
                        </span>
                      </div>
                    ))}
                  </div>
                  <p className="mt-2 text-[11px] text-slate-500">
                    {reviewStatus === 'APPROVED'
                      ? 'Human approval applies solely to the proposed Section 4 restricted affiliate alternative. It does not constitute full legal approval or execute the contract. Open Generated Contract to view or export the revised draft.'
                      : 'Affiliate carve-out rejected. Standard Section 4 wording (prior written consent) remains unchanged.'}
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Top Grid: Deterministic Readiness Status + Pipeline Trace */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Deterministic Readiness Status Card */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Contract Readiness Status
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                Deterministic gate based on input completeness, policy checks, and flagged clauses.
              </p>
            </div>
            <WorkflowStatusBadge status={currentWorkflowStatus} />
          </div>

          <div
            className={`mt-4 rounded-lg border p-4 ${
              currentWorkflowStatus === 'READY'
                ? 'border-emerald-200 bg-emerald-50/60 text-emerald-950'
                : currentWorkflowStatus === 'NEEDS REVIEW'
                  ? 'border-amber-200 bg-amber-50/60 text-amber-950'
                  : 'border-rose-200 bg-rose-50/60 text-rose-950'
            }`}
          >
            <p className="text-xs font-semibold uppercase tracking-wide">
              Status Reason{workflowStatus?.reasons?.length > 1 ? 's' : ''}
            </p>
            <ul className="mt-2 list-disc space-y-1 pl-4 text-xs leading-5">
              {(workflowStatus?.reasons?.length
                ? workflowStatus.reasons
                : [
                    currentWorkflowStatus === 'READY'
                      ? 'Required inputs are complete and no non-standard clauses require review.'
                      : currentWorkflowStatus === 'NEEDS REVIEW'
                        ? 'Inputs are complete, but a non-standard clause requires human review.'
                        : 'Essential information is missing or ambiguous.',
                  ]
              ).map((reason) => (
                <li key={reason}>{reason}</li>
              ))}
            </ul>
          </div>

          {workflowStatus?.deterministicRule && (
            <p className="mt-3 text-xs text-slate-600">
              <span className="font-semibold">Rule:</span> {workflowStatus.deterministicRule}
            </p>
          )}

          {confidence && (
            <details className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
              <summary className="cursor-pointer font-medium text-slate-700">
                Internal Diagnostics (Evidence-Weighted Breakdown)
              </summary>
              <div className="mt-2.5 space-y-1.5">
                {Object.entries(confidence.breakdown || {}).map(([key, item]) => (
                  <div key={key} className="flex items-center justify-between">
                    <span>
                      {BREAKDOWN_LABELS[key] || key} ({Math.round(item.weight * 100)}%)
                    </span>
                    <span className="font-mono font-medium text-slate-900">
                      {item.score.toFixed(2)}
                    </span>
                  </div>
                ))}
                <div className="border-t border-slate-200 pt-1.5 flex items-center justify-between font-medium text-slate-800">
                  <span>Internal Diagnostic Index</span>
                  <span className="font-mono">{confidence.overall.toFixed(2)}</span>
                </div>
              </div>
            </details>
          )}
        </div>

        {/* Pipeline Execution Trace & Key Policy Summary */}
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <h3 className="text-sm font-semibold text-slate-900">Pipeline Execution Trace</h3>
            <div className="mt-4 space-y-3">
              {pipeline.map((step, idx) => (
                <div key={step.stage} className="flex items-start gap-3">
                  <div className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold text-slate-700">
                    {idx + 1}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-slate-900">{step.stage}</p>
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] text-slate-400">{step.durationMs}ms</span>
                        <StatusBadge
                          tone={
                            step.status === 'PASSED'
                              ? 'emerald'
                              : step.status === 'FLAGGED'
                                ? 'amber'
                                : 'rose'
                          }
                        >
                          {step.status}
                        </StatusBadge>
                      </div>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500">{step.summary}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
              <p className="text-xs font-medium text-slate-500">Payment Terms</p>
              <p className="mt-1.5 text-sm font-semibold text-slate-900">{paymentTermsDisplay}</p>
              <p className="mt-0.5 text-[11px] text-slate-500">
                {paymentTermsDisplay === 'Not Applicable'
                  ? 'Confirmed excluded from NDA'
                  : 'Verify applicability'}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
              <p className="text-xs font-medium text-slate-500">Effective Date</p>
              <p className="mt-1.5 text-sm font-semibold text-slate-900">
                {inputValidation?.normalizedInputs?.effectiveDate || 'Missing'}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500">
                {inputValidation?.metadata?.effectiveDate?.resolutionSource === 'DYNAMIC_TODAY'
                  ? 'Dynamically generated today'
                  : inputValidation?.metadata?.effectiveDate?.resolutionSource || '—'}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Missing or Ambiguous Information */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <h3 className="text-sm font-semibold text-slate-900">
          Missing or Ambiguous Information
        </h3>
        {missingFields.length === 0 &&
        ambiguousFields.length === 0 &&
        inputErrors.length === 0 &&
        missingExecutionDetails.length === 0 ? (
          <p className="mt-2 flex items-center gap-2 text-xs text-emerald-700">
            <CheckCircle2 className="h-4 w-4" />
            No missing or ambiguous fields detected.
          </p>
        ) : (
          <div className="mt-3 space-y-3">
            {missingFields.length > 0 && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
                <p className="font-semibold">Missing Required Fields</p>
                <p className="mt-1">{missingFields.join(', ')}</p>
              </div>
            )}
            {ambiguousFields.map((item) => (
              <div
                key={item.field}
                className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900"
              >
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                <div>
                  <span className="font-semibold">{item.field}:</span> {item.reason}
                </div>
              </div>
            ))}
            {inputErrors.map((err) => (
              <div
                key={`${err.code}-${err.field}`}
                className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-900"
              >
                <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-600" />
                <span>{err.message}</span>
              </div>
            ))}
            {missingExecutionDetails.length > 0 && (
              <div className="flex items-start gap-2 rounded-lg border border-blue-200 bg-blue-50 p-3 text-xs text-blue-900">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-700" />
                <span>
                  Optional execution details intentionally left blank (never invented):{' '}
                  <strong>{missingExecutionDetails.join(', ')}</strong>.
                </span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Risk Flags */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-900">Risk Flags</h3>
          <StatusBadge tone={riskFlags.length > 0 ? 'amber' : 'emerald'}>
            {riskFlags.length} {riskFlags.length === 1 ? 'flag' : 'flags'}
          </StatusBadge>
        </div>

        {riskFlags.length === 0 ? (
          <p className="mt-3 flex items-center gap-2 text-xs text-emerald-700">
            <CheckCircle2 className="h-4 w-4" />
            No risk flags raised during review.
          </p>
        ) : (
          <div className="mt-4 space-y-3">
            {riskFlags.map((flag) => (
              <div
                key={flag.id || flag.code}
                className="rounded-lg border border-slate-200 bg-slate-50/70 p-4"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <SeverityBadge severity={flag.severity} />
                  <span className="text-xs font-semibold text-slate-900">{flag.code}</span>
                  {flag.section && (
                    <StatusBadge tone="slate">Section {flag.section}</StatusBadge>
                  )}
                  <StatusBadge tone={flag.approved ? 'emerald' : 'rose'}>
                    {flag.approved ? 'Approved' : 'Unapproved'}
                  </StatusBadge>
                  {flag.requiresLegalApproval && (
                    <StatusBadge tone="amber">Legal Approval Required</StatusBadge>
                  )}
                </div>
                <p className="mt-2 text-sm text-slate-800">{flag.issue}</p>
                {flag.standardPosition && (
                  <p className="mt-1.5 text-xs text-slate-600">
                    <span className="font-semibold">Standard position:</span>{' '}
                    {flag.standardPosition}
                  </p>
                )}
                {flag.proposedAlternative && (
                  <div className="mt-2 rounded-md border border-dashed border-amber-300 bg-amber-50/70 p-2.5 text-xs text-amber-950">
                    <p className="font-semibold uppercase tracking-wide text-[10px] text-amber-900">
                      Proposed Alternative (Not Part of Approved Agreement)
                    </p>
                    <p className="mt-1 italic leading-5">&ldquo;{flag.proposedAlternative}&rdquo;</p>
                  </div>
                )}
                {flag.recommendation && (
                  <p className="mt-1 text-xs text-slate-600">
                    <span className="font-semibold">Recommendation:</span> {flag.recommendation}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Deterministic Validation Checks */}
      {validationResults && (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-4">
            <h3 className="text-sm font-semibold text-slate-900">
              Deterministic Validation Checks
            </h3>
            <StatusBadge tone={validationResults.passed ? 'emerald' : 'rose'}>
              {validationResults.summary.passedCount}/{validationResults.summary.totalChecks} Passed
            </StatusBadge>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
              <thead className="bg-slate-50 uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-3">Check</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3">Details</th>
                  <th className="px-5 py-3">Evidence</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {validationResults.checks.map((check) => (
                  <tr key={check.id}>
                    <td className="px-5 py-3 font-medium text-slate-900">{check.name}</td>
                    <td className="px-5 py-3">
                      <CheckStatusBadge status={check.status} />
                    </td>
                    <td className="px-5 py-3 text-slate-600">{check.message}</td>
                    <td className="px-5 py-3 font-mono text-[11px] text-slate-500">
                      {check.evidence}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
