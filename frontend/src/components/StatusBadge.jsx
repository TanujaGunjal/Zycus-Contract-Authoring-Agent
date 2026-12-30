import { AlertTriangle, CheckCircle2, Info, ShieldAlert, XCircle } from 'lucide-react';

const STYLES = {
  emerald: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  amber: 'bg-amber-50 text-amber-800 ring-amber-200',
  rose: 'bg-rose-50 text-rose-700 ring-rose-200',
  blue: 'bg-blue-50 text-blue-700 ring-blue-200',
  slate: 'bg-slate-100 text-slate-700 ring-slate-200',
  navy: 'bg-slate-900 text-white ring-slate-900',
};

export function StatusBadge({ tone = 'slate', icon = null, children, className = '' }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset whitespace-nowrap ${STYLES[tone] || STYLES.slate} ${className}`}
    >
      {icon}
      {children}
    </span>
  );
}

export function ConfidenceBandBadge({ band, label }) {
  if (band === 'AUTO_SUGGESTION') {
    return (
      <StatusBadge tone="emerald" icon={<CheckCircle2 className="h-3.5 w-3.5" />}>
        {label || 'Eligible for automatic suggestion'}
      </StatusBadge>
    );
  }
  if (band === 'HUMAN_REVIEW') {
    return (
      <StatusBadge tone="amber" icon={<AlertTriangle className="h-3.5 w-3.5" />}>
        {label || 'Human review'}
      </StatusBadge>
    );
  }
  return (
    <StatusBadge tone="rose" icon={<ShieldAlert className="h-3.5 w-3.5" />}>
      {label || 'Escalation'}
    </StatusBadge>
  );
}

export function SeverityBadge({ severity }) {
  const sev = String(severity || 'INFO').toUpperCase();
  if (sev === 'CRITICAL') {
    return (
      <StatusBadge tone="rose" icon={<XCircle className="h-3.5 w-3.5" />}>
        CRITICAL
      </StatusBadge>
    );
  }
  if (sev === 'HIGH') {
    return (
      <StatusBadge tone="rose" icon={<AlertTriangle className="h-3.5 w-3.5" />}>
        HIGH
      </StatusBadge>
    );
  }
  if (sev === 'MEDIUM') {
    return (
      <StatusBadge tone="amber" icon={<AlertTriangle className="h-3.5 w-3.5" />}>
        MEDIUM
      </StatusBadge>
    );
  }
  return (
    <StatusBadge tone="blue" icon={<Info className="h-3.5 w-3.5" />}>
      {sev}
    </StatusBadge>
  );
}

export function CheckStatusBadge({ status }) {
  if (status === 'PASS') {
    return (
      <StatusBadge tone="emerald" icon={<CheckCircle2 className="h-3.5 w-3.5" />}>
        PASS
      </StatusBadge>
    );
  }
  if (status === 'WARN') {
    return (
      <StatusBadge tone="amber" icon={<AlertTriangle className="h-3.5 w-3.5" />}>
        WARN
      </StatusBadge>
    );
  }
  return (
    <StatusBadge tone="rose" icon={<XCircle className="h-3.5 w-3.5" />}>
      FAIL
    </StatusBadge>
  );
}

export function ReviewStatusBadge({ status }) {
  if (status === 'APPROVED') {
    return (
      <StatusBadge tone="emerald" icon={<CheckCircle2 className="h-3.5 w-3.5" />}>
        APPROVED
      </StatusBadge>
    );
  }
  if (status === 'REJECTED') {
    return (
      <StatusBadge tone="rose" icon={<XCircle className="h-3.5 w-3.5" />}>
        REJECTED
      </StatusBadge>
    );
  }
  if (status === 'PENDING_REVIEW') {
    return (
      <StatusBadge tone="amber" icon={<AlertTriangle className="h-3.5 w-3.5" />}>
        PENDING_REVIEW
      </StatusBadge>
    );
  }
  return <StatusBadge tone="slate">{status || 'NOT_REQUIRED'}</StatusBadge>;
}

export function WorkflowStatusBadge({ status }) {
  if (status === 'READY') {
    return (
      <StatusBadge tone="emerald" icon={<CheckCircle2 className="h-3.5 w-3.5" />}>
        READY
      </StatusBadge>
    );
  }
  if (status === 'NEEDS REVIEW') {
    return (
      <StatusBadge tone="amber" icon={<AlertTriangle className="h-3.5 w-3.5" />}>
        NEEDS REVIEW
      </StatusBadge>
    );
  }
  return (
    <StatusBadge tone="rose" icon={<ShieldAlert className="h-3.5 w-3.5" />}>
      BLOCKED
    </StatusBadge>
  );
}
