import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Download,
  FileText,
  Loader2,
  Printer,
  ShieldAlert,
} from 'lucide-react';
import { ReviewStatusBadge, StatusBadge, WorkflowStatusBadge } from '../components/StatusBadge.jsx';
import { downloadContractDocx } from '../services/api.js';

export default function ContractViewPage({ record, onGoAuthoring, onViewAnalysis }) {
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState('');
  const [downloadedFile, setDownloadedFile] = useState('');
  const [draftVersion, setDraftVersion] = useState('standard');

  useEffect(() => {
    setDraftVersion('standard');
  }, [record?.id]);

  if (!record || !record.contract) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white px-6 py-16 text-center shadow-xs">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-500">
          <FileText className="h-6 w-6" />
        </div>
        <h3 className="mt-4 text-base font-semibold text-slate-900">
          No generated contract to display
        </h3>
        <p className="mx-auto mt-1 max-w-md text-sm text-slate-500">
          Complete Contract Authoring to preview the formatted 7-section Mutual NDA and export
          it as a DOCX file.
        </p>
        <button
          type="button"
          onClick={onGoAuthoring}
          className="mt-5 inline-flex items-center gap-2 rounded-lg bg-blue-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-blue-800"
        >
          Open Contract Authoring
          <ArrowRight className="h-4 w-4" />
        </button>
      </div>
    );
  }

  const {
    contract: standardContract,
    revisedContract,
    workflowStatus,
    reviewStatus = 'PENDING_REVIEW',
    reviewDecision,
    inputValidation,
    riskFlags = [],
    humanReview,
  } = record;

  const hasRevisedDraft =
    (reviewStatus === 'APPROVED' || reviewStatus === 'REJECTED') &&
    Boolean(revisedContract);
  const activeVersion = hasRevisedDraft && draftVersion === 'revised' ? 'revised' : 'standard';
  const contract = activeVersion === 'revised' ? revisedContract : standardContract;
  const inputs = inputValidation?.normalizedInputs || {};
  const unapprovedFlags = riskFlags.filter((f) => f.requiresLegalApproval && !f.approved);
  const paymentTermsDisplay =
    inputValidation?.metadata?.paymentTermsStatus === 'NOT_APPLICABLE' ||
    inputs.paymentTerms === 'NOT APPLICABLE'
      ? 'Not Applicable'
      : inputs.paymentTerms || 'Not Provided';

  const handleDownload = async () => {
    setDownloading(true);
    setDownloadError('');
    setDownloadedFile('');
    try {
      const filename = await downloadContractDocx(record, activeVersion);
      setDownloadedFile(filename);
    } catch (err) {
      setDownloadError(err.message || 'Failed to download DOCX.');
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="no-print flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-slate-900">
            Generated Contract
          </h2>
          <div className="mt-1.5 flex flex-wrap items-center gap-2">
            <WorkflowStatusBadge
              status={
                workflowStatus?.status || (humanReview?.required ? 'NEEDS REVIEW' : 'READY')
              }
            />
            <ReviewStatusBadge status={reviewStatus} />
            <StatusBadge tone="slate">
              {contract.sections.length} Sections
            </StatusBadge>
            <StatusBadge tone="blue">Payment Terms: {paymentTermsDisplay}</StatusBadge>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onViewAnalysis}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
          >
            View Analysis
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
          >
            <Printer className="h-4 w-4" />
            Print
          </button>
          <button
            type="button"
            onClick={handleDownload}
            disabled={downloading}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-900 px-4 py-2 text-sm font-medium text-white shadow-xs transition hover:bg-blue-800 disabled:opacity-60"
          >
            {downloading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Exporting…
              </>
            ) : (
              <>
                <Download className="h-4 w-4" />
                Download DOCX
              </>
            )}
          </button>
        </div>
      </div>

      {downloadError && (
        <div className="no-print flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
          <span>{downloadError}</span>
        </div>
      )}

      {downloadedFile && (
        <div className="no-print rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800">
          Downloaded: {downloadedFile}
        </div>
      )}

      {/* Version Toggle when Human-Approved Revised Draft is available */}
      {hasRevisedDraft && (
        <div className="no-print flex flex-col justify-between gap-3 rounded-xl border border-emerald-300 bg-emerald-50 p-4 sm:flex-row sm:items-center">
          <div className="text-xs text-emerald-950">
            <p className="font-semibold">
              {reviewDecision?.wordingOption === 'BILATERAL_SECTIONS_4_AND_5'
                ? 'Revised Draft Available (Proposed Bilateral Sections 4 & 5 Selected)'
                : 'Human-Approved Affiliate Clause Available'}{' '}
              {reviewDecision?.reviewer ? `(Reviewer: ${reviewDecision.reviewer})` : ''}
            </p>
            <p className="mt-0.5 text-emerald-800">
              Clause approval is human-recorded (not AI-approved). The full agreement still
              requires final legal review and execution.
            </p>
          </div>
          <div className="inline-flex rounded-lg border border-emerald-300 bg-white p-1">
            <button
              type="button"
              onClick={() => setDraftVersion('standard')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition ${
                activeVersion === 'standard'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-700 hover:bg-slate-50'
              }`}
            >
              Original Standard NDA
            </button>
            <button
              type="button"
              onClick={() => setDraftVersion('revised')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition ${
                activeVersion === 'revised'
                  ? 'bg-emerald-700 text-white'
                  : 'text-slate-700 hover:bg-slate-50'
              }`}
            >
              Revised Draft
            </button>
          </div>
        </div>
      )}

      {/* Review Warning Outside Legal Paper */}
      {reviewStatus === 'REJECTED' ? (
        <div className="no-print rounded-xl border border-slate-300 bg-slate-100 p-4 text-xs text-slate-800">
          <p className="font-semibold">
            Affiliate Carve-Out Rejected by Human Reviewer{' '}
            {reviewDecision?.reviewer ? `(${reviewDecision.reviewer})` : ''}
          </p>
          <p className="mt-0.5 text-slate-600">
            Standard Section 4 wording (requiring prior written consent) has been retained.
          </p>
        </div>
      ) : (
        (humanReview?.required || unapprovedFlags.length > 0) && (
        <div className="no-print rounded-xl border border-amber-300 bg-amber-50 p-4 text-amber-950">
          <div className="flex items-start gap-3">
            {humanReview?.escalationRequired ? (
              <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
            ) : (
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            )}
            <div className="space-y-1 text-xs">
              <p className="font-semibold">
                {humanReview?.escalationRequired
                  ? 'DRAFT — PENDING LEGAL REVIEW (Escalation Required — Do Not Execute)'
                  : 'DRAFT — PENDING LEGAL REVIEW'}
              </p>
              <p>
                This document is <strong>NOT approved for execution</strong> until the required
                human/legal review is completed. Flagged non-standard requests (including
                affiliate disclosure without prior written consent, if requested) are{' '}
                <strong>not silently approved</strong> and remain at standard template posture.
              </p>
            </div>
          </div>
        </div>
      )
      )}

      {/* Legal Paper Preview */}
      <article className="print-sheet mx-auto max-w-4xl rounded-xl border border-slate-200 bg-white px-8 py-10 shadow-sm sm:px-14 sm:py-12">
        {reviewStatus === 'PENDING_REVIEW' && (
          <div className="mb-6 rounded-lg border-2 border-amber-400 bg-amber-50 px-4 py-3 text-center">
            <p className="text-xs font-bold tracking-wider text-amber-900">
              DRAFT — PENDING LEGAL REVIEW
            </p>
            <p className="mt-0.5 text-xs text-amber-900">
              This document is not approved for execution until the required human/legal review
              is completed.
            </p>
          </div>
        )}

        {reviewStatus === 'APPROVED' && (
          <div className="mb-6 rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-3 text-center">
            <p className="text-xs font-bold tracking-wider text-emerald-900">
              {activeVersion === 'revised'
                ? 'REVISED DRAFT — SECTION 4 CLAUSE HUMAN-APPROVED'
                : 'STANDARD DRAFT — SECTION 4 ALTERNATIVE HUMAN-APPROVED SEPARATELY'}
            </p>
            <p className="mt-0.5 text-xs text-emerald-800">
              {reviewDecision?.reviewer
                ? `Reviewed by ${reviewDecision.reviewer}. `
                : 'Human review recorded. '}
              Clause approval does not constitute full legal approval or execution of the
              agreement.
            </p>
          </div>
        )}

        {reviewStatus === 'REJECTED' && (
          <div className="mb-6 rounded-lg border border-slate-300 bg-slate-100 px-4 py-3 text-center">
            <p className="text-xs font-bold tracking-wider text-slate-800">
              STANDARD DRAFT — AFFILIATE CARVE-OUT REJECTED
            </p>
            <p className="mt-0.5 text-xs text-slate-600">
              Original standard NDA Section 4 wording (requiring prior written consent) is
              retained.
            </p>
          </div>
        )}

        <header className="border-b-2 border-blue-900 pb-6 text-center">
          <h1 className="text-2xl font-bold tracking-wide text-slate-900">
            {contract.title}
          </h1>
          <p className="mt-2 text-xs text-slate-500">
            Effective Date: {inputs.effectiveDate || '—'} &nbsp;•&nbsp; Governing Law:{' '}
            {inputs.governingLaw || '—'}
          </p>
        </header>

        {/* Summary Grid */}
        <section className="my-8 overflow-hidden rounded-lg border border-slate-200">
          <dl className="divide-y divide-slate-200 text-sm">
            {[
              ['Disclosing Party', inputs.disclosingParty],
              ['Receiving Party', inputs.receivingParty],
              ['Effective Date', inputs.effectiveDate],
              ['Term', inputs.term],
              ['Confidentiality Survival', inputs.confidentialitySurvival],
              ['Governing Law', inputs.governingLaw],
              ['Purpose', inputs.purpose],
            ].map(([label, value]) => (
              <div key={label} className="grid grid-cols-1 sm:grid-cols-3">
                <dt className="bg-slate-50 px-4 py-2.5 text-xs font-semibold uppercase tracking-wide text-slate-600">
                  {label}
                </dt>
                <dd className="px-4 py-2.5 text-sm text-slate-900 sm:col-span-2">
                  {value || '—'}
                </dd>
              </div>
            ))}
          </dl>
        </section>

        {/* Preamble */}
        <p className="mb-8 text-justify text-sm leading-7 text-slate-800">
          {contract.preamble}
        </p>

        {/* 7 Sections */}
        <div className="space-y-7">
          {contract.sections.map((section) => (
            <section key={section.number}>
              <h2 className="border-b border-slate-200 pb-1.5 text-base font-semibold text-blue-950">
                {section.number}. {section.heading}
              </h2>
              <p className="mt-3 whitespace-pre-line text-justify text-sm leading-7 text-slate-800">
                {section.content}
              </p>
            </section>
          ))}
        </div>

        {/* Two-Column Signature Block (avoid duplicating Section 7 wording) */}
        <footer className="mt-10 border-t-2 border-blue-900 pt-6">
          {!contract.sections.some(
            (s) => s.number === 7 && /signature/i.test(s.heading || ''),
          ) && (
            <p className="mb-6 text-sm leading-6 text-slate-800">
              <strong>IN WITNESS WHEREOF,</strong> the Parties have executed this Agreement
              as of the Effective Date.
            </p>
          )}

          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
            {[
              { role: 'Disclosing Party', name: inputs.disclosingParty || 'Disclosing Party' },
              { role: 'Receiving Party', name: inputs.receivingParty || 'Receiving Party' },
            ].map((party) => (
              <div
                key={party.role}
                className="rounded-lg border border-slate-300 border-t-2 border-t-blue-900 p-5"
              >
                <p className="text-[11px] font-semibold uppercase tracking-wider text-blue-900">
                  {party.role}
                </p>
                <p className="mt-1 text-sm font-semibold text-slate-900">{party.name}</p>
                <div className="mt-6 space-y-4 text-xs text-slate-700">
                  <div className="border-b border-slate-400 pb-1">Signature:</div>
                  <div className="border-b border-slate-400 pb-1">Name:</div>
                  <div className="border-b border-slate-400 pb-1">Title:</div>
                  <div className="border-b border-slate-400 pb-1">Date:</div>
                </div>
              </div>
            ))}
          </div>

          <p className="mt-6 text-xs italic text-slate-500">
            Note: Entity addresses, registration numbers, and signatory details were
            intentionally left blank rather than auto-generated. Complete these prior to
            execution.
          </p>
        </footer>
      </article>

      {/* Template provenance note */}
      {contract.templateMetadata && !contract.templateMetadata.isVerbatimSourceTemplate && (
        <p className="no-print mx-auto max-w-4xl text-center text-xs text-slate-500">
          Template source note: {contract.templateMetadata.sourceNote}
        </p>
      )}
    </div>
  );
}
