import { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Clock,
  Download,
  Eye,
  FilePlus2,
  FileText,
  Gauge,
  Loader2,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { ConfidenceBandBadge, ReviewStatusBadge, StatusBadge } from '../components/StatusBadge.jsx';
import { downloadContractDocx, fetchContractById } from '../services/api.js';

function formatTimestamp(iso) {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function KpiCard({ title, value, subtitle, icon: Icon, iconWrapClass, accentBorderClass = '' }) {
  return (
    <div
      className={`rounded-xl border border-slate-200 bg-white p-5 shadow-xs transition hover:shadow-sm ${accentBorderClass}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{title}</p>
          <p className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">{value}</p>
          <p className="mt-1 text-xs text-slate-500">{subtitle}</p>
        </div>
        <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${iconWrapClass}`}>
          <Icon className="h-5 w-5" />
        </div>
      </div>
    </div>
  );
}

function ReviewStatusCell({ item }) {
  if (item.reviewStatus === 'APPROVED') {
    return <ReviewStatusBadge status="APPROVED" />;
  }
  if (item.reviewStatus === 'REJECTED') {
    return <ReviewStatusBadge status="REJECTED" />;
  }
  if (item.escalationRequired) {
    return (
      <StatusBadge tone="rose" icon={<ShieldAlert className="h-3.5 w-3.5" />}>
        Critical Escalation
      </StatusBadge>
    );
  }
  if (item.reviewStatus === 'PENDING_REVIEW' || item.humanReviewRequired) {
    return <ReviewStatusBadge status="PENDING_REVIEW" />;
  }
  return (
    <ConfidenceBandBadge band={item.confidenceBand} label={item.routingLabel} />
  );
}

export default function DashboardPage({
  dashboard,
  loading,
  error,
  onRefresh,
  onStartAuthoring,
  onOpenRecord,
}) {
  const [downloadingId, setDownloadingId] = useState(null);
  const [downloadError, setDownloadError] = useState('');

  const stats = dashboard?.stats || {
    totalContracts: 0,
    contractsRequiringReview: 0,
    approvedReviews: 0,
    rejectedReviews: 0,
    escalatedContracts: 0,
    autoSuggestionEligible: 0,
    avgConfidence: null,
  };
  const recentActivity = dashboard?.recentActivity || [];
  const latestContract = recentActivity[0] || null;

  const handleQuickDownload = async (id) => {
    setDownloadingId(id);
    setDownloadError('');
    try {
      const fullRecord = await fetchContractById(id);
      await downloadContractDocx(fullRecord);
    } catch (err) {
      setDownloadError(err.message || 'Failed to download DOCX.');
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-slate-900">
            Contract Governance Dashboard
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Live overview of AI-authored Mutual NDAs, legal review gates, and confidence routing.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={onStartAuthoring}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-900 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-800"
          >
            <FilePlus2 className="h-4 w-4" />
            New Contract
          </button>
        </div>
      </div>

      {(error || downloadError) && (
        <div className="flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
          <div>
            <p className="font-medium">
              {downloadError ? 'DOCX download failed' : 'Unable to load live dashboard metrics'}
            </p>
            <p className="mt-0.5 text-xs text-rose-700">{downloadError || error}</p>
          </div>
        </div>
      )}

      {/* Four Core KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          title="Total Contracts Generated"
          value={loading && !dashboard ? '…' : stats.totalContracts}
          subtitle="Completed 5-stage pipeline runs"
          icon={FileText}
          iconWrapClass="bg-blue-50 text-blue-900"
        />
        <KpiCard
          title="Contracts Requiring Review"
          value={loading && !dashboard ? '…' : stats.contractsRequiringReview}
          subtitle={`Pending review • ${stats.approvedReviews ?? 0} approved, ${stats.rejectedReviews ?? 0} rejected`}
          icon={AlertTriangle}
          iconWrapClass="bg-amber-50 text-amber-700"
          accentBorderClass="border-l-4 border-l-amber-400"
        />
        <KpiCard
          title="Critical Escalations"
          value={loading && !dashboard ? '…' : stats.escalatedContracts}
          subtitle="Confidence < 0.60 or critical policy defect"
          icon={ShieldAlert}
          iconWrapClass="bg-rose-50 text-rose-700"
          accentBorderClass="border-l-4 border-l-rose-500"
        />
        <KpiCard
          title="Average Confidence"
          value={
            loading && !dashboard
              ? '…'
              : stats.avgConfidence !== null
                ? `${Math.round(stats.avgConfidence * 100)}%`
                : '—'
          }
          subtitle="Evidence-weighted score across runs"
          icon={Gauge}
          iconWrapClass="bg-slate-100 text-slate-800"
        />
      </div>

      {/* Latest Generated NDA Quick-Inspect Spotlight */}
      {latestContract && (
        <div className="rounded-xl border border-blue-200 bg-gradient-to-r from-white to-blue-50/50 p-5 shadow-xs">
          <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 text-xs font-semibold uppercase tracking-wider text-blue-900">
                  <Sparkles className="h-3.5 w-3.5" />
                  Latest Generated NDA
                </span>
                <ReviewStatusCell item={latestContract} />
                <StatusBadge tone="slate">
                  Confidence:{' '}
                  {latestContract.confidenceScore !== null
                    ? `${Math.round(latestContract.confidenceScore * 100)}%`
                    : '—'}
                </StatusBadge>
                <StatusBadge tone={latestContract.riskFlagCount > 0 ? 'amber' : 'emerald'}>
                  {latestContract.riskFlagCount}{' '}
                  {latestContract.riskFlagCount === 1 ? 'Risk Flag' : 'Risk Flags'}
                </StatusBadge>
              </div>
              <h3 className="text-base font-semibold text-slate-900">
                {latestContract.contractType} — {latestContract.disclosingParty} &amp;{' '}
                {latestContract.receivingParty}
              </h3>
              <p className="text-xs text-slate-600">
                Effective Date: <strong>{latestContract.effectiveDate}</strong> &nbsp;•&nbsp;
                Generated {formatTimestamp(latestContract.createdAt)}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onOpenRecord(latestContract.id, 'analysis')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 transition hover:bg-slate-50"
              >
                <Eye className="h-3.5 w-3.5 text-blue-900" />
                Inspect Analysis
              </button>
              <button
                type="button"
                onClick={() => onOpenRecord(latestContract.id, 'contract')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 transition hover:bg-slate-50"
              >
                <FileText className="h-3.5 w-3.5 text-blue-900" />
                View NDA
              </button>
              {latestContract.canDownloadDocx && (
                <button
                  type="button"
                  onClick={() => handleQuickDownload(latestContract.id)}
                  disabled={downloadingId === latestContract.id}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-900 px-3.5 py-2 text-xs font-medium text-white shadow-xs transition hover:bg-blue-800 disabled:opacity-60"
                >
                  {downloadingId === latestContract.id ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Download className="h-3.5 w-3.5" />
                  )}
                  Download DOCX
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Confidence Routing Reference Strip */}
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-3">
        <div className="flex items-center gap-3 rounded-lg bg-emerald-50/70 px-3.5 py-2.5">
          <ShieldCheck className="h-5 w-5 shrink-0 text-emerald-700" />
          <div>
            <p className="text-xs font-semibold text-emerald-900">0.85 – 1.00</p>
            <p className="text-xs text-emerald-700">Eligible for automatic suggestion</p>
          </div>
        </div>
        <div className="flex items-center gap-3 rounded-lg bg-amber-50/70 px-3.5 py-2.5">
          <AlertTriangle className="h-5 w-5 shrink-0 text-amber-700" />
          <div>
            <p className="text-xs font-semibold text-amber-900">0.60 – 0.84</p>
            <p className="text-xs text-amber-700">Human / legal review required</p>
          </div>
        </div>
        <div className="flex items-center gap-3 rounded-lg bg-rose-50/70 px-3.5 py-2.5">
          <ShieldAlert className="h-5 w-5 shrink-0 text-rose-700" />
          <div>
            <p className="text-xs font-semibold text-rose-900">Below 0.60</p>
            <p className="text-xs text-rose-700">Critical escalation required</p>
          </div>
        </div>
      </div>

      {/* Recent Activity Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4 text-slate-500" />
            <h3 className="text-sm font-semibold text-slate-900">Recent Activity</h3>
          </div>
          <span className="text-xs text-slate-500">
            {recentActivity.length} {recentActivity.length === 1 ? 'record' : 'records'} from live
            backend store
          </span>
        </div>

        {recentActivity.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-blue-50 text-blue-900">
              <FileText className="h-6 w-6" />
            </div>
            <h4 className="mt-4 text-sm font-semibold text-slate-900">
              No contracts generated in this session yet
            </h4>
            <p className="mx-auto mt-1 max-w-md text-xs leading-5 text-slate-500">
              All KPI metrics and activity rows are populated strictly from live backend runs.
              Click <strong>New Contract</strong> to author, risk-review, and validate a Mutual
              NDA.
            </p>
            <button
              type="button"
              onClick={onStartAuthoring}
              className="mt-5 inline-flex items-center gap-2 rounded-lg bg-blue-900 px-4 py-2 text-xs font-medium text-white transition hover:bg-blue-800"
            >
              Start Contract Authoring
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50 text-xs font-medium uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-3">Contract</th>
                  <th className="px-5 py-3">Parties</th>
                  <th className="px-5 py-3">Effective Date</th>
                  <th className="px-5 py-3">Confidence</th>
                  <th className="px-5 py-3">Risk Flags</th>
                  <th className="px-5 py-3">Review Status</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {recentActivity.map((item) => (
                  <tr key={item.id} className="transition hover:bg-slate-50/80">
                    <td className="px-5 py-3.5">
                      <p className="font-medium text-slate-900">{item.contractType}</p>
                      <p className="text-[11px] text-slate-400">
                        {formatTimestamp(item.createdAt)}
                      </p>
                    </td>
                    <td className="px-5 py-3.5 text-xs text-slate-700">
                      <span className="font-medium text-slate-900">{item.disclosingParty}</span>
                      <span className="mx-1 text-slate-400">↔</span>
                      <span className="font-medium text-slate-900">{item.receivingParty}</span>
                    </td>
                    <td className="px-5 py-3.5 text-xs text-slate-600">{item.effectiveDate}</td>
                    <td className="px-5 py-3.5">
                      <span className="font-semibold text-slate-900">
                        {item.confidenceScore !== null
                          ? `${Math.round(item.confidenceScore * 100)}%`
                          : '—'}
                      </span>
                    </td>
                    <td className="px-5 py-3.5">
                      <StatusBadge tone={item.riskFlagCount > 0 ? 'amber' : 'emerald'}>
                        {item.riskFlagCount} {item.riskFlagCount === 1 ? 'flag' : 'flags'}
                      </StatusBadge>
                    </td>
                    <td className="px-5 py-3.5">
                      <ReviewStatusCell item={item} />
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onOpenRecord(item.id, 'analysis')}
                          className="inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium text-blue-900 transition hover:bg-blue-50"
                        >
                          Inspect
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenRecord(item.id, 'contract')}
                          className="inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100"
                        >
                          NDA
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
