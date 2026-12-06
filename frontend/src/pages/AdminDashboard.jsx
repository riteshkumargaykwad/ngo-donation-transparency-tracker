import React, { useEffect, useState, useCallback } from 'react';
import { Bar } from 'react-chartjs-2';
import {
  ShieldCheck,
  CheckCircle2,
  XCircle,
  Lock,
  ExternalLink,
  Download,
  RefreshCw,
  AlertOctagon,
} from 'lucide-react';
import api from '../services/api';
import { formatINR, formatDateTime, categoryLabel } from '../utils/format';
import { StatusBadge, TransparencyBadge } from '../components/StatusBadge';

const TABS = [
  { id: 'overview', label: 'Overview & Analytics' },
  { id: 'ngos', label: 'NGO Verifications' },
  { id: 'campaigns', label: 'Campaign Approvals' },
  { id: 'milestones', label: 'Milestone Escrow Releases' },
  { id: 'audit', label: 'SHA-256 Audit Ledger & Fraud' },
];

export default function AdminDashboard() {
  const [tab, setTab] = useState('overview');
  const [overview, setOverview] = useState(null);
  const [ngos, setNgos] = useState([]);
  const [campaigns, setCampaigns] = useState([]);
  const [submittedMilestones, setSubmittedMilestones] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [chainHealth, setChainHealth] = useState(null);
  const [fraudReports, setFraudReports] = useState([]);
  const [toast, setToast] = useState('');
  const [verifyingChain, setVerifyingChain] = useState(false);

  const notify = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 4000);
  };

  const loadAll = useCallback(async () => {
    const [ovRes, ngoRes, campRes, msRes, audRes, frRes] = await Promise.all([
      api.get('/admin/overview'),
      api.get('/admin/ngos'),
      api.get('/admin/campaigns'),
      api.get('/admin/milestones/submitted'),
      api.get('/admin/audit-logs?limit=80'),
      api.get('/admin/fraud-reports'),
    ]);
    setOverview(ovRes.data.data);
    setNgos(ngoRes.data.data || []);
    setCampaigns(campRes.data.data || []);
    setSubmittedMilestones(msRes.data.data || []);
    setAuditLogs(audRes.data.data || []);
    setChainHealth(audRes.data.meta || ovRes.data.data?.audit_chain_health);
    setFraudReports(frRes.data.data || []);
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleReviewNGO = async (ngoId, decision) => {
    const reason =
      decision === 'reject'
        ? window.prompt('Enter rejection reason for NGO:') || 'Incomplete registration certificate'
        : 'Documents verified';
    await api.patch(`/admin/ngos/${ngoId}/review`, { decision, reason });
    notify(`NGO ${decision}d and recorded in SHA-256 audit log!`);
    await loadAll();
  };

  const handleReviewCampaign = async (campaignId, decision) => {
    const reason =
      decision === 'reject'
        ? window.prompt('Enter rejection reason for Campaign:') || 'Requires clearer milestone budget'
        : 'Approved for public fundraising';
    await api.patch(`/admin/campaigns/${campaignId}/review`, { decision, reason });
    notify(`Campaign ${decision}d!`);
    await loadAll();
  };

  const handleReviewMilestone = async (milestoneId, decision) => {
    const reason =
      decision === 'reject'
        ? window.prompt('Enter revision feedback for NGO:') || 'Upload clearer GST vendor invoice'
        : 'Field evidence & proforma invoices verified; escrow tranche unlocked.';
    await api.patch(`/admin/milestones/${milestoneId}/review`, { decision, reason });
    notify(
      decision === 'approve'
        ? 'Milestone verified, escrow funds released & Transparency Score updated!'
        : 'Milestone sent back for revision.'
    );
    await loadAll();
  };

  const handleResolveFraud = async (reportId, status) => {
    const notes = window.prompt('Compliance resolution notes:') || `Marked ${status} by Admin`;
    await api.patch(`/admin/fraud-reports/${reportId}`, { status, admin_notes: notes });
    notify(`Fraud report marked ${status}!`);
    await loadAll();
  };

  const handleLiveVerifyChain = async () => {
    setVerifyingChain(true);
    try {
      const res = await api.get('/admin/audit-logs/verify');
      setChainHealth(res.data.data);
      notify(
        res.data.data.valid
          ? `Cryptographic integrity confirmed across all ${res.data.data.total_entries} SHA-256 blocks!`
          : 'ALERT: Tampering detected in audit_log!'
      );
    } finally {
      setVerifyingChain(false);
    }
  };

  const handleExportSystemReport = async () => {
    const res = await api.get('/admin/reports/system');
    const blob = new Blob([JSON.stringify(res.data.data, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ngo-transparency-system-report-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const kpis = overview?.kpis || {};
  const catStats = overview?.category_breakdown || [];

  const catChart = {
    labels: catStats.map((c) => categoryLabel(c.category)),
    datasets: [
      {
        label: 'Total Funds Raised by Cause (INR)',
        data: catStats.map((c) => c.raised),
        backgroundColor: ['#059669', '#0ea5e9', '#6366f1', '#f59e0b'],
        borderRadius: 8,
      },
    ],
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">
            Platform Compliance &amp; Escrow Command Center
          </h1>
          <p className="text-xs text-slate-500">
            Verify NGOs, release phased milestone funds, resolve flags, and verify SHA-256 ledger integrity
          </p>
        </div>

        <button type="button" onClick={handleExportSystemReport} className="btn-secondary text-xs">
          <Download className="h-4 w-4" />
          Export System Audit Report (JSON)
        </button>
      </div>

      {toast && (
        <div className="mt-5 flex items-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-xs font-bold text-emerald-900">
          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          {toast}
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="mt-6 flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`rounded-xl px-4 py-2 text-xs font-bold transition ${
              tab === t.id
                ? 'bg-slate-900 text-white shadow-sm'
                : 'bg-white text-slate-600 hover:bg-slate-100'
            }`}
          >
            {t.label}
            {t.id === 'ngos' && kpis.pending_ngos > 0 && (
              <span className="ml-2 rounded-full bg-amber-500 px-1.5 py-0.5 text-[10px] text-white">
                {kpis.pending_ngos}
              </span>
            )}
            {t.id === 'milestones' && kpis.submitted_milestones > 0 && (
              <span className="ml-2 rounded-full bg-emerald-500 px-1.5 py-0.5 text-[10px] text-white">
                {kpis.submitted_milestones}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* TAB 1: OVERVIEW */}
      {tab === 'overview' && (
        <div className="mt-6 space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="card p-5">
              <div className="text-xs font-bold uppercase text-slate-500">Platform Raised</div>
              <div className="mt-1 text-2xl font-extrabold text-slate-900">
                {formatINR(kpis.total_raised)}
              </div>
            </div>
            <div className="card p-5">
              <div className="text-xs font-bold uppercase text-amber-700">Protected Escrow</div>
              <div className="mt-1 text-2xl font-extrabold text-amber-800">
                {formatINR(kpis.escrow_held)}
              </div>
            </div>
            <div className="card p-5">
              <div className="text-xs font-bold uppercase text-sky-700">Released Tranches</div>
              <div className="mt-1 text-2xl font-extrabold text-sky-800">
                {formatINR(kpis.total_released)}
              </div>
            </div>
            <div className="card p-5">
              <div className="text-xs font-bold uppercase text-emerald-700">Invoice Utilized</div>
              <div className="mt-1 text-2xl font-extrabold text-emerald-800">
                {formatINR(kpis.total_utilized)}
              </div>
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-12">
            <div className="card p-6 lg:col-span-7">
              <h3 className="text-sm font-extrabold text-slate-900">
                Fundraising Distribution by Cause
              </h3>
              <div className="mt-4 h-60">
                <Bar
                  data={catChart}
                  options={{
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: { legend: { display: false } },
                  }}
                />
              </div>
            </div>

            <div className="card flex flex-col justify-between bg-slate-900 p-6 text-white lg:col-span-5">
              <div>
                <div className="inline-flex items-center gap-2 rounded-full bg-emerald-500/20 px-3 py-1 text-xs font-bold text-emerald-300">
                  <Lock className="h-3.5 w-3.5" />
                  SHA-256 Ledger Integrity Monitor
                </div>
                <h3 className="mt-4 text-xl font-extrabold">
                  {chainHealth?.valid ? '100% Cryptographically Valid' : 'Tamper Alert Detected'}
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-slate-300">
                  Total Chained Blocks: <strong>{chainHealth?.total_entries || 0}</strong>
                </p>
                <div className="mt-3 rounded-xl bg-slate-800 p-3 font-mono text-[11px] break-all text-emerald-300">
                  Head: {chainHealth?.head_hash || '—'}
                </div>
              </div>

              <button
                type="button"
                disabled={verifyingChain}
                onClick={handleLiveVerifyChain}
                className="btn-primary mt-6 w-full"
              >
                <RefreshCw className={`h-4 w-4 ${verifyingChain ? 'animate-spin' : ''}`} />
                Re-Verify Entire SHA-256 Chain Now
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: NGO VERIFICATIONS */}
      {tab === 'ngos' && (
        <div className="mt-6 space-y-4">
          {ngos.map((n) => (
            <div key={n.ngo_id} className="card flex flex-wrap items-center justify-between gap-4 p-5">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-base font-extrabold text-slate-900">{n.org_name}</span>
                  <StatusBadge status={n.verified_status} />
                  <TransparencyBadge score={n.transparency_score} />
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  Reg: <span className="font-mono font-bold">{n.reg_number}</span> • Contact:{' '}
                  {n.user?.email} • {n.address}
                </p>
                {n.docs_url && (
                  <a
                    href={n.docs_url}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-emerald-700 hover:underline"
                  >
                    Inspect Registration Certificate <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>

              <div className="flex gap-2">
                {n.verified_status !== 'approved' && (
                  <button
                    type="button"
                    onClick={() => handleReviewNGO(n.ngo_id, 'approve')}
                    className="btn-primary px-3.5 py-2 text-xs"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    Verify &amp; Approve
                  </button>
                )}
                {n.verified_status !== 'rejected' && (
                  <button
                    type="button"
                    onClick={() => handleReviewNGO(n.ngo_id, 'reject')}
                    className="btn-secondary px-3.5 py-2 text-xs text-rose-600"
                  >
                    <XCircle className="h-4 w-4" />
                    Reject
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* TAB 3: CAMPAIGN APPROVALS */}
      {tab === 'campaigns' && (
        <div className="mt-6 space-y-4">
          {campaigns.map((c) => (
            <div key={c.campaign_id} className="card flex flex-wrap items-center justify-between gap-4 p-5">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-base font-extrabold text-slate-900">{c.title}</span>
                  <StatusBadge status={c.status} />
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  NGO: <strong>{c.ngo?.org_name}</strong> • Target: {formatINR(c.target_amount)} •{' '}
                  {(c.milestones || []).length} Phased Milestones
                </p>
              </div>
              {c.status === 'pending_approval' && (
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => handleReviewCampaign(c.campaign_id, 'approve')}
                    className="btn-primary px-3.5 py-2 text-xs"
                  >
                    Approve Campaign
                  </button>
                  <button
                    type="button"
                    onClick={() => handleReviewCampaign(c.campaign_id, 'reject')}
                    className="btn-secondary px-3.5 py-2 text-xs text-rose-600"
                  >
                    Reject
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* TAB 4: MILESTONE ESCROW RELEASES */}
      {tab === 'milestones' && (
        <div className="mt-6 space-y-4">
          {submittedMilestones.length === 0 ? (
            <div className="card p-10 text-center text-xs font-semibold text-slate-500">
              All submitted milestones have been reviewed!
            </div>
          ) : (
            submittedMilestones.map(({ milestone: m, campaign: c, escrow_balance: escrow }) => (
              <div key={m.milestone_id} className="card p-6">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="rounded-lg bg-slate-900 px-2.5 py-0.5 text-xs font-bold text-white">
                        Phase {m.phase_order}
                      </span>
                      <h3 className="text-base font-extrabold text-slate-900">{m.title}</h3>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      Campaign: <strong>{c.title}</strong> ({c.ngo?.org_name})
                    </p>
                    <p className="mt-2 text-xs text-slate-700">
                      <strong>NGO Progress Notes:</strong> {m.progress_notes}
                    </p>

                    <div className="mt-3 flex flex-wrap gap-2">
                      {(m.evidence_files || []).map((url, idx) => (
                        <a
                          key={idx}
                          href={url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700"
                        >
                          Inspect Evidence #{idx + 1} <ExternalLink className="h-3 w-3" />
                        </a>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-right">
                    <div className="text-[11px] font-bold uppercase text-amber-800">
                      Available Campaign Escrow
                    </div>
                    <div className="text-lg font-extrabold text-amber-950">
                      {formatINR(escrow)}
                    </div>
                    <div className="text-[11px] text-amber-700">
                      Phase Budget: {formatINR(m.target_amount)}
                    </div>
                    <div className="mt-3 flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => handleReviewMilestone(m.milestone_id, 'approve')}
                        className="btn-primary px-3.5 py-2 text-xs"
                      >
                        <ShieldCheck className="h-4 w-4" />
                        Verify &amp; Release Funds
                      </button>
                      <button
                        type="button"
                        onClick={() => handleReviewMilestone(m.milestone_id, 'reject')}
                        className="btn-secondary px-3 py-2 text-xs text-rose-600"
                      >
                        Request Revision
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB 5: SHA-256 AUDIT LEDGER & FRAUD FLAGS */}
      {tab === 'audit' && (
        <div className="mt-6 space-y-8">
          {/* Fraud Reports */}
          <div className="card p-6">
            <div className="flex items-center gap-2">
              <AlertOctagon className="h-5 w-5 text-rose-600" />
              <h3 className="text-base font-extrabold text-slate-900">
                Donor Compliance &amp; Fraud Flags ({fraudReports.length})
              </h3>
            </div>
            {fraudReports.length === 0 ? (
              <p className="mt-3 text-xs text-slate-500">No suspicious campaign flags filed.</p>
            ) : (
              <div className="mt-4 space-y-3">
                {fraudReports.map((r) => (
                  <div
                    key={r.report_id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-4 text-xs"
                  >
                    <div>
                      <div className="flex items-center gap-2 font-bold text-slate-900">
                        <span>{r.campaign?.title}</span>
                        <StatusBadge status={r.status} />
                      </div>
                      <p className="mt-1 text-slate-600">
                        <strong>{r.reason}:</strong> {r.details}
                      </p>
                    </div>
                    {r.status === 'open' && (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => handleResolveFraud(r.report_id, 'resolved')}
                          className="btn-primary bg-rose-600 px-3 py-1.5 text-xs hover:bg-rose-700"
                        >
                          Confirm &amp; Freeze Campaign
                        </button>
                        <button
                          type="button"
                          onClick={() => handleResolveFraud(r.report_id, 'dismissed')}
                          className="btn-secondary px-3 py-1.5 text-xs"
                        >
                          Dismiss Flag
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Cryptographic Audit Ledger */}
          <div className="card overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-6 py-4">
              <div>
                <h3 className="text-base font-extrabold text-slate-900">
                  Immutable SHA-256 Hash-Chained Audit Log
                </h3>
                <p className="text-xs text-slate-500">
                  Every row hashes <code className="font-mono">prev_hash + entity + action + actor + timestamp + metadata</code>
                </p>
              </div>
              <button
                type="button"
                disabled={verifyingChain}
                onClick={handleLiveVerifyChain}
                className="btn-primary text-xs"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${verifyingChain ? 'animate-spin' : ''}`} />
                Verify Hash Chain ({chainHealth?.valid ? 'VALID' : 'CHECK'})
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-[11px] uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Block #</th>
                    <th className="px-4 py-3">Timestamp</th>
                    <th className="px-4 py-3">Action</th>
                    <th className="px-4 py-3">Entity</th>
                    <th className="px-4 py-3">Prev SHA-256</th>
                    <th className="px-4 py-3">Entry SHA-256</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {auditLogs.map((l) => (
                    <tr key={l.log_id} className="hover:bg-slate-50/80">
                      <td className="px-4 py-3 font-mono font-bold text-slate-900">#{l.log_id}</td>
                      <td className="px-4 py-3 text-slate-500">{formatDateTime(l.timestamp)}</td>
                      <td className="px-4 py-3">
                        <span className="rounded-md bg-emerald-50 px-2 py-0.5 font-mono font-semibold text-emerald-800">
                          {l.action}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-700">
                        {l.entity_type} #{l.entity_id}
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] text-slate-400">
                        {l.prev_hash.slice(0, 14)}…
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] font-semibold text-slate-800">
                        {l.entry_hash.slice(0, 18)}…
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
