import React, { useEffect, useState, useCallback } from 'react';
import { Bar, Doughnut } from 'react-chartjs-2';
import {
  ShieldCheck,
  CheckCircle2,
  XCircle,
  Lock,
  ExternalLink,
  Download,
  RefreshCw,
  AlertOctagon,
  Users,
  Smartphone,
  ChevronDown,
  ChevronUp,
  FileSpreadsheet,
  Unlock,
  X,
} from 'lucide-react';
import api from '../services/api';
import {
  formatINR,
  formatDateTime,
  categoryLabel,
  exportToCSV,
} from '../utils/format';
import { StatusBadge, TransparencyBadge } from '../components/StatusBadge';

const TABS = [
  { id: 'overview', label: 'Telemetry & Leaderboard' },
  { id: 'ngos', label: 'NGO KYC Desk' },
  { id: 'campaigns', label: 'Campaign Governance' },
  { id: 'milestones', label: 'Escrow Disbursements' },
  { id: 'fraud', label: 'Risk & Fraud Desk' },
  { id: 'audit', label: 'SHA-256 Ledger & Users' },
];

export default function AdminDashboard() {
  const [tab, setTab] = useState('overview');
  const [overview, setOverview] = useState(null);
  const [ngos, setNgos] = useState([]);
  const [ngoFilter, setNgoFilter] = useState('all');
  const [campaigns, setCampaigns] = useState([]);
  const [campFilter, setCampFilter] = useState('all');
  const [submittedMilestones, setSubmittedMilestones] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [entityFilter, setEntityFilter] = useState('');
  const [expandedBlock, setExpandedBlock] = useState(null);
  const [chainHealth, setChainHealth] = useState(null);
  const [fraudReports, setFraudReports] = useState([]);
  const [usersList, setUsersList] = useState([]);
  const [toast, setToast] = useState('');
  const [verifyingChain, setVerifyingChain] = useState(false);

  // Structured Compliance Review Modal (replaces browser window.prompt)
  const [decisionModal, setDecisionModal] = useState(null);
  const [decisionNotes, setDecisionNotes] = useState('');
  const [processingDecision, setProcessingDecision] = useState(false);

  const notify = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 4500);
  };

  const loadAll = useCallback(async () => {
    const [ovRes, ngoRes, campRes, msRes, audRes, frRes, usrRes] = await Promise.all([
      api.get('/admin/overview'),
      api.get('/admin/ngos'),
      api.get('/admin/campaigns'),
      api.get('/admin/milestones/submitted'),
      api.get('/admin/audit-logs?limit=120'),
      api.get('/admin/fraud-reports'),
      api.get('/admin/users'),
    ]);
    setOverview(ovRes.data.data);
    setNgos(ngoRes.data.data || []);
    setCampaigns(campRes.data.data || []);
    setSubmittedMilestones(msRes.data.data || []);
    setAuditLogs(audRes.data.data || []);
    setChainHealth(audRes.data.meta || ovRes.data.data?.audit_chain_health);
    setFraudReports(frRes.data.data || []);
    setUsersList(usrRes.data.data || []);
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const openDecisionModal = (config) => {
    setDecisionNotes(config.defaultNotes || '');
    setDecisionModal(config);
  };

  const handleConfirmDecision = async (e) => {
    e.preventDefault();
    if (!decisionModal) return;
    setProcessingDecision(true);
    try {
      const { kind, targetId, decision } = decisionModal;
      if (kind === 'ngo') {
        await api.patch(`/admin/ngos/${targetId}/review`, {
          decision,
          reason: decisionNotes,
        });
        notify(`NGO KYC ${decision}d and recorded in SHA-256 ledger!`);
      } else if (kind === 'campaign') {
        await api.patch(`/admin/campaigns/${targetId}/review`, {
          decision,
          reason: decisionNotes,
        });
        notify(`Campaign ${decision}d!`);
      } else if (kind === 'milestone') {
        await api.patch(`/admin/milestones/${targetId}/review`, {
          decision,
          reason: decisionNotes,
        });
        notify(
          decision === 'approve'
            ? 'Escrow tranche disbursed, next milestone unlocked & Trust Score recalculated!'
            : 'Revision request dispatched to NGO.'
        );
      } else if (kind === 'fraud') {
        await api.patch(`/admin/fraud-reports/${targetId}`, {
          status: decision,
          admin_notes: decisionNotes,
        });
        notify(`Fraud investigation updated to ${decision}!`);
      }
      setDecisionModal(null);
      await loadAll();
    } finally {
      setProcessingDecision(false);
    }
  };

  const handleUserAccess = async (userId, action) => {
    await api.patch(`/admin/users/${userId}/access`, { action });
    notify(`User account ${action}ed & logged to SHA-256 audit chain!`);
    await loadAll();
  };

  const handleLiveVerifyChain = async () => {
    setVerifyingChain(true);
    try {
      const res = await api.get('/admin/audit-logs/verify');
      setChainHealth(res.data.data);
      notify(
        res.data.data.valid
          ? `SHA-256 cryptographic integrity verified across all ${res.data.data.total_entries} blocks!`
          : 'CRITICAL ALERT: Hash-chain tampering detected!'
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
    a.download = `ngo-governance-audit-report-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportAuditCSV = () => {
    exportToCSV(
      `sha256-audit-chain-${new Date().toISOString().slice(0, 10)}.csv`,
      auditLogs.map((l) => ({
        Block_ID: l.log_id,
        Timestamp_UTC: l.timestamp,
        Entity_Type: l.entity_type,
        Entity_ID: l.entity_id,
        Action: l.action,
        Actor_ID: l.actor_id || 'system',
        Prev_SHA256: l.prev_hash,
        Entry_SHA256: l.entry_hash,
      }))
    );
  };

  const kpis = overview?.kpis || {};
  const catStats = overview?.category_breakdown || [];
  const leaderboard = overview?.ngo_leaderboard || [];

  const filteredNGOs =
    ngoFilter === 'all' ? ngos : ngos.filter((n) => n.verified_status === ngoFilter);

  const filteredCampaigns =
    campFilter === 'all' ? campaigns : campaigns.filter((c) => c.status === campFilter);

  const filteredLogs = entityFilter
    ? auditLogs.filter((l) => l.entity_type === entityFilter)
    : auditLogs;

  const catChart = {
    labels: catStats.map((c) => categoryLabel(c.category)),
    datasets: [
      {
        label: 'Gross Funds Raised (INR)',
        data: catStats.map((c) => c.raised),
        backgroundColor: ['#059669', '#0ea5e9', '#6366f1', '#f59e0b'],
        borderRadius: 8,
      },
    ],
  };

  const custodyDoughnut = {
    labels: ['GST Invoice Utilized', 'Disbursed (Pending Invoice)', 'Protected in Escrow'],
    datasets: [
      {
        data: [
          Math.max(0, kpis.total_utilized || 0),
          Math.max(0, (kpis.total_released || 0) - (kpis.total_utilized || 0)),
          Math.max(0, kpis.escrow_held || 0),
        ],
        backgroundColor: ['#059669', '#0ea5e9', '#f59e0b'],
        borderWidth: 0,
      },
    ],
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Governance Header */}
      <div className="card bg-gradient-to-r from-slate-900 via-slate-800 to-slate-900 p-6 text-white">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-extrabold">
                Platform Compliance &amp; Escrow Governance
              </h1>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-3 py-0.5 text-xs font-bold ${
                  chainHealth?.valid
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : 'bg-rose-500/20 text-rose-300'
                }`}
              >
                <Lock className="h-3.5 w-3.5" />
                {chainHealth?.valid
                  ? `SHA-256 VALID • ${chainHealth.total_entries} BLOCKS`
                  : 'LEDGER CHECK'}
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-300">
              Statutory NGO KYC approvals, milestone-gated escrow disbursements, fraud freeze controls &amp; user identity security
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={verifyingChain}
              onClick={handleLiveVerifyChain}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-white/20"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${verifyingChain ? 'animate-spin' : ''}`} />
              Verify Ledger
            </button>
            <button
              type="button"
              onClick={handleExportSystemReport}
              className="btn-primary text-xs"
            >
              <Download className="h-4 w-4" />
              Export Audit Dossier (JSON)
            </button>
          </div>
        </div>
      </div>

      {toast && (
        <div className="mt-5 flex items-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-xs font-bold text-emerald-900">
          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          {toast}
        </div>
      )}

      {/* Navigation Tabs with Queue Badges */}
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
            {t.id === 'campaigns' && kpis.pending_campaigns > 0 && (
              <span className="ml-2 rounded-full bg-indigo-500 px-1.5 py-0.5 text-[10px] text-white">
                {kpis.pending_campaigns}
              </span>
            )}
            {t.id === 'milestones' && kpis.submitted_milestones > 0 && (
              <span className="ml-2 rounded-full bg-emerald-500 px-1.5 py-0.5 text-[10px] text-white">
                {kpis.submitted_milestones}
              </span>
            )}
            {t.id === 'fraud' && kpis.open_fraud_reports > 0 && (
              <span className="ml-2 rounded-full bg-rose-600 px-1.5 py-0.5 text-[10px] text-white">
                {kpis.open_fraud_reports}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* TAB 1: EXECUTIVE TELEMETRY & LEADERBOARD */}
      {tab === 'overview' && (
        <div className="mt-6 space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
            <div className="card p-4">
              <div className="text-[10px] font-bold uppercase text-slate-500">Gross Platform GTV</div>
              <div className="mt-1 text-xl font-extrabold text-slate-900">
                {formatINR(kpis.total_raised)}
              </div>
            </div>
            <div className="card p-4">
              <div className="text-[10px] font-bold uppercase text-amber-700">Escrow Custody</div>
              <div className="mt-1 text-xl font-extrabold text-amber-800">
                {formatINR(kpis.escrow_held)}
              </div>
            </div>
            <div className="card p-4">
              <div className="text-[10px] font-bold uppercase text-sky-700">Disbursed Tranches</div>
              <div className="mt-1 text-xl font-extrabold text-sky-800">
                {formatINR(kpis.total_released)}
              </div>
            </div>
            <div className="card p-4">
              <div className="text-[10px] font-bold uppercase text-emerald-700">Invoice Accounted</div>
              <div className="mt-1 text-xl font-extrabold text-emerald-800">
                {Number(kpis.utilization_rate_pct || 0).toFixed(1)}%
              </div>
            </div>
            <div className="card p-4">
              <div className="text-[10px] font-bold uppercase text-indigo-700">Verified NGOs</div>
              <div className="mt-1 text-xl font-extrabold text-indigo-900">
                {kpis.approved_ngos || 0}
              </div>
            </div>
            <div className="card p-4">
              <div className="text-[10px] font-bold uppercase text-slate-500">OTP Verified Users</div>
              <div className="mt-1 text-xl font-extrabold text-slate-900">
                {kpis.phone_verified_users || 0} / {kpis.total_users || 0}
              </div>
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-12">
            <div className="card p-6 lg:col-span-8">
              <h3 className="text-sm font-extrabold text-slate-900">
                Platform Capital Distribution by Cause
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
            <div className="card p-6 lg:col-span-4">
              <h3 className="text-sm font-extrabold text-slate-900">Escrow vs GST Custody Split</h3>
              <div className="mx-auto mt-4 w-52">
                <Doughnut
                  data={custodyDoughnut}
                  options={{
                    cutout: '66%',
                    plugins: { legend: { position: 'bottom', labels: { boxWidth: 10 } } },
                  }}
                />
              </div>
            </div>
          </div>

          {/* NGO Transparency Leaderboard */}
          <div className="card overflow-hidden">
            <div className="border-b border-slate-100 px-6 py-4">
              <h3 className="text-base font-extrabold text-slate-900">
                NGO Transparency &amp; Compliance Leaderboard
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-[11px] uppercase text-slate-500">
                  <tr>
                    <th className="px-5 py-3">Rank</th>
                    <th className="px-5 py-3">Organization</th>
                    <th className="px-5 py-3">Reg. ID</th>
                    <th className="px-5 py-3">Signatory Contact</th>
                    <th className="px-5 py-3">KYC Status</th>
                    <th className="px-5 py-3 text-right">Trust Score</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {leaderboard.map((n, idx) => (
                    <tr key={n.ngo_id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3 font-extrabold text-slate-500">#{idx + 1}</td>
                      <td className="px-5 py-3 font-bold text-slate-900">{n.org_name}</td>
                      <td className="px-5 py-3 font-mono text-slate-600">{n.reg_number}</td>
                      <td className="px-5 py-3 text-slate-600">
                        {n.user?.email} {n.user?.phone ? `• ${n.user.phone}` : ''}
                      </td>
                      <td className="px-5 py-3">
                        <StatusBadge status={n.verified_status} />
                      </td>
                      <td className="px-5 py-3 text-right">
                        <TransparencyBadge score={n.transparency_score} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: NGO KYC DESK */}
      {tab === 'ngos' && (
        <div className="mt-6 space-y-4">
          <div className="flex flex-wrap gap-1.5">
            {['all', 'pending', 'approved', 'rejected'].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setNgoFilter(st)}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold capitalize ${
                  ngoFilter === st
                    ? 'bg-emerald-600 text-white'
                    : 'border border-slate-200 bg-white text-slate-600'
                }`}
              >
                {st}
              </button>
            ))}
          </div>

          {filteredNGOs.map((n) => (
            <div
              key={n.ngo_id}
              className="card flex flex-wrap items-center justify-between gap-4 p-5"
            >
              <div className="max-w-2xl">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-base font-extrabold text-slate-900">{n.org_name}</span>
                  <StatusBadge status={n.verified_status} />
                  <TransparencyBadge score={n.transparency_score} />
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  Reg ID: <span className="font-mono font-bold text-slate-800">{n.reg_number}</span> • Signatory:{' '}
                  {n.user?.name} ({n.user?.email} {n.user?.phone ? `• ${n.user.phone}` : ''})
                </p>
                <p className="mt-1 text-xs text-slate-600">{n.address}</p>
                {n.description && (
                  <p className="mt-1.5 text-xs text-slate-500">{n.description}</p>
                )}
                {n.docs_url && (
                  <a
                    href={n.docs_url}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-2.5 inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
                  >
                    Inspect Statutory KYC Certificate <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>

              <div className="flex gap-2">
                {n.verified_status !== 'approved' && (
                  <button
                    type="button"
                    onClick={() =>
                      openDecisionModal({
                        kind: 'ngo',
                        targetId: n.ngo_id,
                        decision: 'approve',
                        title: `Verify & Approve ${n.org_name}`,
                        defaultNotes: 'Registration certificate & signatory OTP mobile verified.',
                      })
                    }
                    className="btn-primary px-3.5 py-2 text-xs"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    Approve KYC
                  </button>
                )}
                {n.verified_status !== 'rejected' && (
                  <button
                    type="button"
                    onClick={() =>
                      openDecisionModal({
                        kind: 'ngo',
                        targetId: n.ngo_id,
                        decision: 'reject',
                        title: `Reject / Request Revision for ${n.org_name}`,
                        defaultNotes: 'Please upload a legible 80G / Trust registration PDF.',
                      })
                    }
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

      {/* TAB 3: CAMPAIGN GOVERNANCE */}
      {tab === 'campaigns' && (
        <div className="mt-6 space-y-4">
          <div className="flex flex-wrap gap-1.5">
            {['all', 'pending_approval', 'active', 'in_progress', 'completed', 'closed', 'rejected'].map(
              (st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setCampFilter(st)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold capitalize ${
                    campFilter === st
                      ? 'bg-emerald-600 text-white'
                      : 'border border-slate-200 bg-white text-slate-600'
                  }`}
                >
                  {st.replace('_', ' ')}
                </button>
              )
            )}
          </div>

          {filteredCampaigns.map((c) => (
            <div
              key={c.campaign_id}
              className="card flex flex-wrap items-center justify-between gap-4 p-5"
            >
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-base font-extrabold text-slate-900">{c.title}</span>
                  <StatusBadge status={c.status} />
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  NGO: <strong>{c.ngo?.org_name}</strong> • Target: {formatINR(c.target_amount)} • Raised:{' '}
                  <strong>{formatINR(c.raised_amount)}</strong> • {(c.milestones || []).length} Phased Milestones
                </p>
              </div>
              {c.status === 'pending_approval' && (
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      openDecisionModal({
                        kind: 'campaign',
                        targetId: c.campaign_id,
                        decision: 'approve',
                        title: `Approve Campaign: ${c.title}`,
                        defaultNotes: 'Milestone budgets & NGO KYC verified for public fundraising.',
                      })
                    }
                    className="btn-primary px-3.5 py-2 text-xs"
                  >
                    Approve Campaign
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      openDecisionModal({
                        kind: 'campaign',
                        targetId: c.campaign_id,
                        decision: 'reject',
                        title: `Reject Campaign: ${c.title}`,
                        defaultNotes: 'Clarify milestone phase breakdown before approval.',
                      })
                    }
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

      {/* TAB 4: ESCROW DISBURSEMENT DESK */}
      {tab === 'milestones' && (
        <div className="mt-6 space-y-4">
          {submittedMilestones.length === 0 ? (
            <div className="card p-10 text-center text-xs font-semibold text-slate-500">
              All submitted milestone disbursement requests have been processed!
            </div>
          ) : (
            submittedMilestones.map(({ milestone: m, campaign: c, escrow_balance: escrow }) => {
              const remainingNeed = Math.max(0, m.target_amount - m.released_amount);
              const simulatedTranche = Math.min(escrow, remainingNeed);

              return (
                <div key={m.milestone_id} className="card p-6">
                  <div className="flex flex-wrap items-start justify-between gap-6">
                    <div className="max-w-2xl">
                      <div className="flex items-center gap-2">
                        <span className="rounded-lg bg-slate-900 px-2.5 py-0.5 text-xs font-bold text-white">
                          Phase {m.phase_order}
                        </span>
                        <h3 className="text-base font-extrabold text-slate-900">{m.title}</h3>
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        Campaign: <strong>{c.title}</strong> ({c.ngo?.org_name})
                      </p>
                      <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
                        <strong>NGO Field Report:</strong> {m.progress_notes}
                      </div>

                      <div className="mt-3 flex flex-wrap gap-2">
                        {(m.evidence_files || []).map((url, idx) => (
                          <a
                            key={idx}
                            href={url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
                          >
                            Inspect Proof #{idx + 1} <ExternalLink className="h-3 w-3" />
                          </a>
                        ))}
                      </div>
                    </div>

                    <div className="min-w-[260px] rounded-2xl border border-amber-200 bg-amber-50/80 p-4">
                      <div className="text-[11px] font-bold uppercase text-amber-800">
                        Escrow Disbursement Simulation
                      </div>
                      <div className="mt-2 space-y-1 text-xs text-amber-950">
                        <div className="flex justify-between">
                          <span>Available Escrow:</span>
                          <strong>{formatINR(escrow)}</strong>
                        </div>
                        <div className="flex justify-between">
                          <span>Phase Budget Need:</span>
                          <strong>{formatINR(remainingNeed)}</strong>
                        </div>
                        <div className="flex justify-between border-t border-amber-200 pt-1.5 text-sm font-extrabold text-emerald-800">
                          <span>Tranche to Release:</span>
                          <span>{formatINR(simulatedTranche)}</span>
                        </div>
                      </div>

                      <div className="mt-4 flex gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            openDecisionModal({
                              kind: 'milestone',
                              targetId: m.milestone_id,
                              decision: 'approve',
                              title: `Verify Phase ${m.phase_order} & Disburse ${formatINR(simulatedTranche)}`,
                              defaultNotes:
                                'Field evidence & proforma invoices verified; escrow tranche authorized.',
                            })
                          }
                          className="btn-primary flex-1 py-2 text-xs"
                        >
                          <ShieldCheck className="h-4 w-4" />
                          Verify &amp; Disburse
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            openDecisionModal({
                              kind: 'milestone',
                              targetId: m.milestone_id,
                              decision: 'reject',
                              title: `Request Revision for Phase ${m.phase_order}`,
                              defaultNotes: 'Please attach clearer GST supplier invoice.',
                            })
                          }
                          className="btn-secondary px-3 py-2 text-xs text-rose-600"
                        >
                          Revision
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* TAB 5: RISK & FRAUD INVESTIGATION DESK */}
      {tab === 'fraud' && (
        <div className="card mt-6 p-6">
          <div className="flex items-center gap-2">
            <AlertOctagon className="h-5 w-5 text-rose-600" />
            <h3 className="text-base font-extrabold text-slate-900">
              Whistleblower &amp; Donor Compliance Flags ({fraudReports.length})
            </h3>
          </div>
          {fraudReports.length === 0 ? (
            <p className="mt-4 text-xs text-slate-500">
              Zero open fraud or invoice discrepancy reports.
            </p>
          ) : (
            <div className="mt-4 space-y-3">
              {fraudReports.map((r) => (
                <div
                  key={r.report_id}
                  className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 p-4 text-xs"
                >
                  <div className="max-w-2xl">
                    <div className="flex items-center gap-2 font-bold text-slate-900">
                      <span>{r.campaign?.title}</span>
                      <StatusBadge status={r.status} />
                    </div>
                    <p className="mt-1 text-slate-600">
                      <strong>{r.reason}:</strong> {r.details}
                    </p>
                    <p className="mt-1 text-[11px] text-slate-400">
                      Filed by {r.reporter?.name || `User #${r.reporter_id}`} •{' '}
                      {formatDateTime(r.created_at)}
                    </p>
                  </div>
                  {(r.status === 'open' || r.status === 'investigating') && (
                    <div className="flex flex-wrap gap-2">
                      {r.status === 'open' && (
                        <button
                          type="button"
                          onClick={() =>
                            openDecisionModal({
                              kind: 'fraud',
                              targetId: r.report_id,
                              decision: 'investigating',
                              title: 'Escalate Flag to Active Investigation',
                              defaultNotes: 'Compliance audit team reviewing vendor GST filings.',
                            })
                          }
                          className="btn-secondary px-3 py-1.5 text-xs text-amber-700"
                        >
                          Mark Investigating
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          openDecisionModal({
                            kind: 'fraud',
                            targetId: r.report_id,
                            decision: 'resolved',
                            title: 'Confirm Violation & Freeze Campaign',
                            defaultNotes:
                              'Violation confirmed. Campaign frozen and NGO Trust Score penalized (-15 pts).',
                          })
                        }
                        className="btn-primary bg-rose-600 px-3 py-1.5 text-xs hover:bg-rose-700"
                      >
                        Confirm &amp; Freeze Campaign
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          openDecisionModal({
                            kind: 'fraud',
                            targetId: r.report_id,
                            decision: 'dismissed',
                            title: 'Dismiss Unsubstantiated Flag',
                            defaultNotes: 'Verified against original vendor GST invoices; no discrepancy.',
                          })
                        }
                        className="btn-secondary px-3 py-1.5 text-xs"
                      >
                        Dismiss
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 6: SHA-256 BLOCK EXPLORER & USER ACCESS DIRECTORY */}
      {tab === 'audit' && (
        <div className="mt-6 space-y-8">
          {/* SHA-256 Block Explorer */}
          <div className="card overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-6 py-4">
              <div>
                <h3 className="text-base font-extrabold text-slate-900">
                  SHA-256 Cryptographic Hash-Chain Explorer ({filteredLogs.length} blocks)
                </h3>
                <p className="text-xs text-slate-500">
                  Click any block row to inspect full 64-byte cryptographic links &amp; JSONB payload
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={entityFilter}
                  onChange={(e) => setEntityFilter(e.target.value)}
                  className="input-field w-40 py-1.5 text-xs"
                >
                  <option value="">All Entities</option>
                  <option value="user">User / OTP Auth</option>
                  <option value="ngo">NGO KYC</option>
                  <option value="campaign">Campaign</option>
                  <option value="donation">Donation</option>
                  <option value="milestone">Milestone Escrow</option>
                  <option value="expense">Expense Invoice</option>
                  <option value="fraud_report">Fraud Report</option>
                </select>

                <button
                  type="button"
                  onClick={handleExportAuditCSV}
                  className="btn-secondary py-1.5 text-xs"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5" />
                  Export CSV
                </button>
              </div>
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
                    <th className="px-4 py-3" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredLogs.map((l) => {
                    const isOpen = expandedBlock === l.log_id;
                    return (
                      <React.Fragment key={l.log_id}>
                        <tr
                          onClick={() => setExpandedBlock(isOpen ? null : l.log_id)}
                          className="cursor-pointer hover:bg-slate-50/80"
                        >
                          <td className="px-4 py-3 font-mono font-bold text-slate-900">
                            #{l.log_id}
                          </td>
                          <td className="px-4 py-3 text-slate-500">
                            {formatDateTime(l.timestamp)}
                          </td>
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
                          <td className="px-4 py-3 text-slate-400">
                            {isOpen ? (
                              <ChevronUp className="h-4 w-4" />
                            ) : (
                              <ChevronDown className="h-4 w-4" />
                            )}
                          </td>
                        </tr>
                        {isOpen && (
                          <tr className="bg-slate-900 text-slate-200">
                            <td colSpan={7} className="px-6 py-4 font-mono text-[11px]">
                              <div>
                                <span className="text-slate-400">prev_hash : </span>
                                <span className="text-amber-300">{l.prev_hash}</span>
                              </div>
                              <div className="mt-1">
                                <span className="text-slate-400">entry_hash: </span>
                                <span className="text-emerald-300">{l.entry_hash}</span>
                              </div>
                              <div className="mt-2 text-slate-300">
                                <span className="text-slate-400">metadata  : </span>
                                {JSON.stringify(l.metadata || {})}
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Platform User Identity & Security Directory */}
          <div className="card overflow-hidden">
            <div className="flex items-center gap-2 border-b border-slate-100 px-6 py-4">
              <Users className="h-5 w-5 text-emerald-600" />
              <h3 className="text-base font-extrabold text-slate-900">
                User Identity, Mobile OTP &amp; Lockout Directory ({usersList.length})
              </h3>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-[11px] uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">User</th>
                    <th className="px-4 py-3">Role</th>
                    <th className="px-4 py-3">Mobile OTP</th>
                    <th className="px-4 py-3">Last Login</th>
                    <th className="px-4 py-3">Account Status</th>
                    <th className="px-4 py-3 text-right">Security Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {usersList.map((u) => {
                    const isLocked =
                      u.locked_until && new Date(u.locked_until).getTime() > Date.now();
                    return (
                      <tr key={u.user_id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3">
                          <div className="font-bold text-slate-900">{u.name}</div>
                          <div className="text-[11px] text-slate-500">{u.email}</div>
                        </td>
                        <td className="px-4 py-3 uppercase font-bold text-slate-700">{u.role}</td>
                        <td className="px-4 py-3">
                          {u.phone ? (
                            <span className="inline-flex items-center gap-1 font-mono text-emerald-700 font-semibold">
                              <Smartphone className="h-3.5 w-3.5" />
                              {u.phone}
                            </span>
                          ) : (
                            <span className="text-slate-400">Unlinked</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-slate-500">
                          {u.last_login_at ? formatDateTime(u.last_login_at) : '—'}
                        </td>
                        <td className="px-4 py-3">
                          {!u.is_active ? (
                            <StatusBadge status="rejected" />
                          ) : isLocked ? (
                            <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
                              Locked (Brute-Force)
                            </span>
                          ) : (
                            <StatusBadge status="active" />
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          {u.role !== 'admin' && (
                            <div className="inline-flex gap-1.5">
                              {isLocked && (
                                <button
                                  type="button"
                                  onClick={() => handleUserAccess(u.user_id, 'unlock')}
                                  className="btn-secondary px-2.5 py-1 text-[11px]"
                                >
                                  <Unlock className="h-3 w-3" /> Unlock
                                </button>
                              )}
                              {u.is_active ? (
                                <button
                                  type="button"
                                  onClick={() => handleUserAccess(u.user_id, 'suspend')}
                                  className="btn-secondary px-2.5 py-1 text-[11px] text-rose-600"
                                >
                                  Suspend
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handleUserAccess(u.user_id, 'activate')}
                                  className="btn-primary px-2.5 py-1 text-[11px]"
                                >
                                  Reactivate
                                </button>
                              )}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Structured Compliance Decision Modal */}
      {decisionModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-extrabold text-slate-900">
                {decisionModal.title}
              </h3>
              <button type="button" onClick={() => setDecisionModal(null)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>

            <form onSubmit={handleConfirmDecision} className="mt-4 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Official Audit Log Notes *
                </label>
                <textarea
                  rows={3}
                  required
                  value={decisionNotes}
                  onChange={(e) => setDecisionNotes(e.target.value)}
                  className="input-field text-xs"
                />
                <p className="mt-1 text-[11px] text-slate-400">
                  This rationale will be hashed into the immutable SHA-256 PostgreSQL audit chain.
                </p>
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setDecisionModal(null)}
                  className="btn-secondary flex-1"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={processingDecision}
                  className="btn-primary flex-1"
                >
                  {processingDecision ? 'Recording...' : 'Confirm & Sign Block'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
