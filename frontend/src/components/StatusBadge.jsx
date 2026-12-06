import React from 'react';
import { ShieldCheck } from 'lucide-react';

const styles = {
  draft: 'bg-slate-100 text-slate-700 border-slate-200',
  pending: 'bg-amber-50 text-amber-700 border-amber-200',
  pending_approval: 'bg-amber-50 text-amber-700 border-amber-200',
  submitted: 'bg-blue-50 text-blue-700 border-blue-200',
  active: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  in_progress: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  approved: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  verified: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  completed: 'bg-teal-50 text-teal-800 border-teal-200',
  captured: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  rejected: 'bg-rose-50 text-rose-700 border-rose-200',
  closed: 'bg-slate-200 text-slate-700 border-slate-300',
  open: 'bg-rose-50 text-rose-700 border-rose-200',
  investigating: 'bg-amber-50 text-amber-700 border-amber-200',
  resolved: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  dismissed: 'bg-slate-100 text-slate-600 border-slate-200',
};

const labels = {
  draft: 'Draft',
  pending: 'Pending',
  pending_approval: 'Pending Approval',
  submitted: 'Evidence Submitted',
  active: 'Active',
  in_progress: 'Funded / In Progress',
  approved: 'Verified NGO',
  verified: 'Verified & Released',
  completed: 'Completed',
  captured: 'Captured',
  rejected: 'Rejected',
  closed: 'Closed',
  open: 'Open Flag',
  investigating: 'Investigating',
  resolved: 'Action Taken',
  dismissed: 'Dismissed',
};

export function StatusBadge({ status }) {
  const cls = styles[status] || 'bg-slate-100 text-slate-700 border-slate-200';
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${cls}`}>
      {labels[status] || status}
    </span>
  );
}

export function TransparencyBadge({ score }) {
  const num = Number(score || 0);
  const color =
    num >= 85
      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
      : num >= 65
        ? 'bg-amber-50 text-amber-800 border-amber-200'
        : 'bg-rose-50 text-rose-800 border-rose-200';

  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-bold ${color}`}>
      <ShieldCheck className="h-3.5 w-3.5" />
      {num.toFixed(1)} / 100 Trust Score
    </span>
  );
}
