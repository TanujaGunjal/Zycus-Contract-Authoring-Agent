import { useCallback, useEffect, useState } from 'react';
import {
  ClipboardCheck,
  FilePenLine,
  FileText,
  LayoutDashboard,
  Menu,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  checkHealth,
  fetchContractById,
  fetchDashboard,
  generateContract,
  submitReviewDecision,
} from './services/api.js';
import DashboardPage from './pages/DashboardPage.jsx';
import AuthoringPage from './pages/AuthoringPage.jsx';
import AnalysisPage from './pages/AnalysisPage.jsx';
import ContractViewPage from './pages/ContractViewPage.jsx';

const NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'authoring', label: 'Contract Authoring', icon: FilePenLine },
  { id: 'analysis', label: 'Analysis Results', icon: ClipboardCheck },
  { id: 'contract', label: 'Generated Contract', icon: FileText },
];

export default function App() {
  const [activePage, setActivePage] = useState('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [backendStatus, setBackendStatus] = useState('checking');
  const [dashboard, setDashboard] = useState(null);
  const [dashboardLoading, setDashboardLoading] = useState(false);
  const [dashboardError, setDashboardError] = useState('');

  const [activeRecord, setActiveRecord] = useState(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [generateError, setGenerateError] = useState(null);
  const [isSubmittingReview, setIsSubmittingReview] = useState(false);
  const [reviewError, setReviewError] = useState('');

  const loadHealth = useCallback(async () => {
    try {
      const data = await checkHealth();
      setBackendStatus(data.status === 'ok' ? 'connected' : 'degraded');
    } catch {
      setBackendStatus('offline');
    }
  }, []);

  const loadDashboard = useCallback(async () => {
    setDashboardLoading(true);
    setDashboardError('');
    try {
      const data = await fetchDashboard();
      setDashboard(data);
    } catch (err) {
      setDashboardError(err.message);
    } finally {
      setDashboardLoading(false);
    }
  }, []);

  useEffect(() => {
    loadHealth();
    loadDashboard();
  }, [loadHealth, loadDashboard]);

  const navigate = (pageId) => {
    setActivePage(pageId);
    setMobileMenuOpen(false);
  };

  const handleGenerate = async (inputs) => {
    setIsGenerating(true);
    setGenerateError(null);
    try {
      const result = await generateContract(inputs);
      setActiveRecord(result);
      await loadDashboard();
      setActivePage('analysis');
    } catch (err) {
      setGenerateError({
        message: err.message || 'Contract generation failed.',
        code: err.code,
        statusCode: err.statusCode,
      });
    } finally {
      setIsGenerating(false);
    }
  };

  const handleOpenRecord = async (id, targetPage = 'analysis') => {
    setGenerateError(null);
    setReviewError('');
    try {
      const record = await fetchContractById(id);
      setActiveRecord(record);
      setActivePage(targetPage);
    } catch (err) {
      setDashboardError(err.message);
    }
  };

  const handleReviewDecision = async (contractId, decisionPayload) => {
    setIsSubmittingReview(true);
    setReviewError('');
    try {
      const updated = await submitReviewDecision(contractId, decisionPayload);
      setActiveRecord((prev) =>
        prev && prev.id === contractId
          ? {
              ...prev,
              reviewStatus: updated.reviewStatus,
              reviewDecision: updated.reviewDecision,
              reviewHistory: updated.reviewHistory,
              riskFlags: updated.riskFlags,
              humanReview: updated.humanReview,
              revisedContract: updated.revisedContract,
              contract: updated.contract,
            }
          : prev,
      );
      await loadDashboard();
    } catch (err) {
      setReviewError(err.message || 'Failed to record review decision.');
    } finally {
      setIsSubmittingReview(false);
    }
  };

  const statusDot =
    backendStatus === 'connected'
      ? 'bg-emerald-500'
      : backendStatus === 'checking'
        ? 'bg-amber-400'
        : 'bg-rose-500';

  const statusText =
    backendStatus === 'connected'
      ? 'API Connected'
      : backendStatus === 'checking'
        ? 'Checking API…'
        : 'API Offline';

  const SidebarContent = (
    <div className="flex h-full flex-col bg-slate-900 text-slate-100">
      <div className="flex items-center justify-between border-b border-slate-800 px-5 py-5">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-600 text-white shadow-xs">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-semibold tracking-tight text-white">ClauseGuard AI</p>
            <p className="text-[11px] text-slate-400">Contract Authoring Agent</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="rounded-md p-1 text-slate-400 hover:bg-slate-800 hover:text-white lg:hidden"
          aria-label="Close navigation"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 space-y-1 px-3 py-4">
        {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
          const isActive = activePage === id;
          const showReviewDot =
            id === 'analysis' && activeRecord?.humanReview?.required;
          return (
            <button
              key={id}
              type="button"
              onClick={() => navigate(id)}
              className={`flex w-full items-center justify-between rounded-lg px-3.5 py-2.5 text-sm font-medium transition ${
                isActive
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
            >
              <span className="flex items-center gap-3">
                <Icon className="h-4 w-4 shrink-0" />
                {label}
              </span>
              {showReviewDot && (
                <span
                  className="h-2 w-2 rounded-full bg-amber-400"
                  title="Review required"
                />
              )}
            </button>
          );
        })}
      </nav>

      <div className="border-t border-slate-800 px-5 py-4 text-xs text-slate-400">
        <div className="flex items-center gap-2">
          <span className={`h-2 w-2 rounded-full ${statusDot}`} />
          <span className="font-medium text-slate-200">{statusText}</span>
        </div>
        <p className="mt-1.5 text-[11px] leading-4 text-slate-500">
          Zycus Track A • Backend-only Gemini pipeline with deterministic checks.
        </p>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 lg:block">
        {SidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-50 w-64 max-w-full">{SidebarContent}</aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-h-screen flex-col lg:pl-64">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-slate-200 bg-white/95 px-4 backdrop-blur-xs sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div>
              <h1 className="text-sm font-semibold text-slate-900">
                {NAV_ITEMS.find((item) => item.id === activePage)?.label}
              </h1>
              <p className="hidden text-xs text-slate-500 sm:block">
                Enterprise Mutual NDA Authoring &amp; Governance
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-700">
              <span className={`h-2 w-2 rounded-full ${statusDot}`} />
              {statusText}
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {activePage === 'dashboard' && (
            <DashboardPage
              dashboard={dashboard}
              loading={dashboardLoading}
              error={dashboardError}
              onRefresh={loadDashboard}
              onStartAuthoring={() => navigate('authoring')}
              onOpenRecord={handleOpenRecord}
            />
          )}

          {activePage === 'authoring' && (
            <AuthoringPage
              onSubmit={handleGenerate}
              isGenerating={isGenerating}
              error={generateError}
            />
          )}

          {activePage === 'analysis' && (
            <AnalysisPage
              record={activeRecord}
              onGoAuthoring={() => navigate('authoring')}
              onViewContract={() => navigate('contract')}
              onSubmitReview={handleReviewDecision}
              isSubmittingReview={isSubmittingReview}
              reviewError={reviewError}
            />
          )}

          {activePage === 'contract' && (
            <ContractViewPage
              record={activeRecord}
              onGoAuthoring={() => navigate('authoring')}
              onViewAnalysis={() => navigate('analysis')}
            />
          )}
        </main>
      </div>
    </div>
  );
}
