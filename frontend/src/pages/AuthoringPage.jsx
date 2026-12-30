import { useState } from 'react';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Loader2,
  RotateCcw,
  Sparkles,
} from 'lucide-react';

const PIPELINE_STAGES = [
  'Input Validation',
  'Template Lookup',
  'Contract Authoring Agent (Gemini)',
  'Risk Review Agent (Gemini)',
  'Deterministic Validation',
];

const INITIAL_FORM = {
  contractType: 'Mutual Non-Disclosure Agreement',
  disclosingParty: '',
  receivingParty: '',
  useDynamicToday: true,
  effectiveDate: '',
  term: '',
  governingLaw: '',
  confidentialitySurvival: '',
  purpose: '',
  specialRequest: '',
  paymentTermsNotApplicable: true,
  paymentTerms: 'Not applicable',
};

export default function AuthoringPage({ onSubmit, isGenerating, error }) {
  const [form, setForm] = useState(INITIAL_FORM);

  const handleChange = (field) => (event) => {
    const value = event.target.type === 'checkbox' ? event.target.checked : event.target.value;
    setForm((prev) => {
      const next = { ...prev, [field]: value };
      if (field === 'paymentTermsNotApplicable' && value) {
        next.paymentTerms = 'Not applicable';
      }
      if (field === 'paymentTermsNotApplicable' && !value && prev.paymentTerms === 'Not applicable') {
        next.paymentTerms = '';
      }
      return next;
    });
  };

  const handleReset = () => {
    setForm(INITIAL_FORM);
  };

  const handleSubmit = (event) => {
    event.preventDefault();

    const payload = {
      contractType: form.contractType,
      disclosingParty: form.disclosingParty.trim(),
      receivingParty: form.receivingParty.trim(),
      effectiveDate: form.useDynamicToday
        ? "Today's date, generated dynamically"
        : form.effectiveDate.trim(),
      term: form.term.trim(),
      governingLaw: form.governingLaw.trim(),
      confidentialitySurvival: form.confidentialitySurvival.trim(),
      purpose: form.purpose.trim(),
      specialRequest: form.specialRequest.trim(),
      paymentTerms: form.paymentTermsNotApplicable
        ? 'Not applicable'
        : form.paymentTerms.trim(),
    };

    onSubmit(payload);
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-semibold tracking-tight text-slate-900">
          Contract Authoring
        </h2>
        <p className="mt-1 text-sm text-slate-500">
          Provide business inputs to run the 5-stage AI authoring, risk review, and deterministic
          validation pipeline. Missing fields are never invented.
        </p>
      </div>

      {error && (
        <div className="flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
          <div className="space-y-1">
            <p className="font-semibold">
              Contract generation error{error.code ? ` (${error.code})` : ''}
            </p>
            <p className="text-rose-700">{error.message}</p>
            {error.code === 'GEMINI_API_KEY_MISSING' && (
              <p className="text-xs text-rose-600">
                Add a valid Google Gemini API key to <code className="rounded bg-rose-100 px-1 py-0.5">backend/.env</code> as{' '}
                <code className="rounded bg-rose-100 px-1 py-0.5">GEMINI_API_KEY=...</code> and restart the backend server.
              </p>
            )}
          </div>
        </div>
      )}

      {isGenerating && (
        <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-5">
          <div className="flex items-center gap-3">
            <Loader2 className="h-5 w-5 animate-spin text-blue-900" />
            <div>
              <p className="text-sm font-semibold text-blue-950">
                Running ClauseGuard AI pipeline…
              </p>
              <p className="text-xs text-blue-800">
                Calling backend-only Gemini agents and running deterministic compliance checks.
              </p>
            </div>
          </div>
          <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-5">
            {PIPELINE_STAGES.map((stage, idx) => (
              <div
                key={stage}
                className="flex items-center gap-2 rounded-lg border border-blue-200/80 bg-white/80 px-3 py-2 text-xs font-medium text-blue-900"
              >
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-blue-900 text-[10px] font-semibold text-white">
                  {idx + 1}
                </span>
                <span className="truncate">{stage}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs"
      >
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          {/* Contract Type */}
          <div className="md:col-span-2">
            <label
              htmlFor="contractType"
              className="block text-sm font-medium text-slate-800"
            >
              Contract Type <span className="text-rose-500">*</span>
            </label>
            <select
              id="contractType"
              value={form.contractType}
              onChange={handleChange('contractType')}
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-xs focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-100"
            >
              <option value="Mutual Non-Disclosure Agreement">
                Mutual Non-Disclosure Agreement (Zycus Track A Official Sample)
              </option>
            </select>
          </div>

          {/* Disclosing Party */}
          <div>
            <label
              htmlFor="disclosingParty"
              className="block text-sm font-medium text-slate-800"
            >
              Disclosing Party <span className="text-rose-500">*</span>
            </label>
            <input
              id="disclosingParty"
              type="text"
              value={form.disclosingParty}
              onChange={handleChange('disclosingParty')}
              placeholder="e.g., Zycus Inc."
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 shadow-xs placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-100"
            />
          </div>

          {/* Receiving Party */}
          <div>
            <label
              htmlFor="receivingParty"
              className="block text-sm font-medium text-slate-800"
            >
              Receiving Party <span className="text-rose-500">*</span>
            </label>
            <input
              id="receivingParty"
              type="text"
              value={form.receivingParty}
              onChange={handleChange('receivingParty')}
              placeholder="e.g., Northwind Vendor Solutions Pvt. Ltd."
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 shadow-xs placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-100"
            />
          </div>

          {/* Effective Date */}
          <div>
            <label
              htmlFor="effectiveDate"
              className="block text-sm font-medium text-slate-800"
            >
              Effective Date <span className="text-rose-500">*</span>
            </label>
            <div className="mt-1.5 space-y-2">
              <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={form.useDynamicToday}
                  onChange={handleChange('useDynamicToday')}
                  className="h-4 w-4 rounded border-slate-300 text-blue-900 focus:ring-blue-700"
                />
                <Calendar className="h-3.5 w-3.5 text-slate-500" />
                Use today&apos;s date (generated dynamically by backend)
              </label>
              {!form.useDynamicToday && (
                <input
                  id="effectiveDate"
                  type="date"
                  value={form.effectiveDate}
                  onChange={handleChange('effectiveDate')}
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 shadow-xs focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-100"
                />
              )}
            </div>
          </div>

          {/* Term */}
          <div>
            <label htmlFor="term" className="block text-sm font-medium text-slate-800">
              Term <span className="text-rose-500">*</span>
            </label>
            <input
              id="term"
              type="text"
              value={form.term}
              onChange={handleChange('term')}
              placeholder="e.g., 2 years"
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 shadow-xs placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-100"
            />
          </div>

          {/* Governing Law */}
          <div>
            <label
              htmlFor="governingLaw"
              className="block text-sm font-medium text-slate-800"
            >
              Governing Law <span className="text-rose-500">*</span>
            </label>
            <input
              id="governingLaw"
              type="text"
              value={form.governingLaw}
              onChange={handleChange('governingLaw')}
              placeholder="e.g., State of Delaware, USA"
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 shadow-xs placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-100"
            />
          </div>

          {/* Confidentiality Survival */}
          <div>
            <label
              htmlFor="confidentialitySurvival"
              className="block text-sm font-medium text-slate-800"
            >
              Confidentiality Survival Period <span className="text-rose-500">*</span>
            </label>
            <input
              id="confidentialitySurvival"
              type="text"
              value={form.confidentialitySurvival}
              onChange={handleChange('confidentialitySurvival')}
              placeholder="e.g., 3 years after termination"
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 shadow-xs placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-100"
            />
          </div>

          {/* Purpose */}
          <div className="md:col-span-2">
            <label htmlFor="purpose" className="block text-sm font-medium text-slate-800">
              Purpose <span className="text-rose-500">*</span>
            </label>
            <textarea
              id="purpose"
              rows={2}
              value={form.purpose}
              onChange={handleChange('purpose')}
              placeholder="e.g., Evaluating a potential vendor relationship for procurement software integration"
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 shadow-xs placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-100"
            />
          </div>

          {/* Special Request */}
          <div className="md:col-span-2">
            <label
              htmlFor="specialRequest"
              className="block text-sm font-medium text-slate-800"
            >
              Special Clause Request{' '}
              <span className="font-normal text-slate-400">(optional)</span>
            </label>
            <textarea
              id="specialRequest"
              rows={2}
              value={form.specialRequest}
              onChange={handleChange('specialRequest')}
              placeholder="e.g., Receiving party wants to disclose confidential information to affiliates without prior written consent"
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 shadow-xs placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-100"
            />
            <p className="mt-1 text-xs text-slate-500">
              Non-standard requests are automatically flagged for legal approval and are never
              silently inserted into the contract.
            </p>
          </div>

          {/* Payment Terms */}
          <div className="md:col-span-2 rounded-lg border border-slate-200 bg-slate-50 p-4">
            <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
              <div>
                <p className="text-sm font-medium text-slate-800">Payment Terms</p>
                <p className="text-xs text-slate-500">
                  Mutual NDAs do not typically contain payment obligations.
                </p>
              </div>
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={form.paymentTermsNotApplicable}
                  onChange={handleChange('paymentTermsNotApplicable')}
                  className="h-4 w-4 rounded border-slate-300 text-blue-900 focus:ring-blue-700"
                />
                Mark as Not Applicable
              </label>
            </div>
            {form.paymentTermsNotApplicable ? (
              <div className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs font-semibold text-slate-700 ring-1 ring-inset ring-slate-200">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                Payment Terms: Not Applicable
              </div>
            ) : (
              <input
                id="paymentTerms"
                type="text"
                value={form.paymentTerms}
                onChange={handleChange('paymentTerms')}
                placeholder="Enter payment terms if explicitly required"
                className="mt-3 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 shadow-xs placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-100"
              />
            )}
          </div>
        </div>

        <div className="mt-6 flex flex-col-reverse items-stretch justify-end gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:items-center">
          <button
            type="button"
            onClick={handleReset}
            disabled={isGenerating}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
          >
            <RotateCcw className="h-4 w-4" />
            Clear Form
          </button>
          <button
            type="submit"
            disabled={isGenerating}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-900 px-5 py-2.5 text-sm font-medium text-white shadow-xs transition hover:bg-blue-800 disabled:opacity-60"
          >
            {isGenerating ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Generating &amp; Reviewing…
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                Generate &amp; Analyze Contract
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
