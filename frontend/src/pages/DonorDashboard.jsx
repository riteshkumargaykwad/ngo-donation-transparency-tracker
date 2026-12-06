import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bar } from 'react-chartjs-2';
import {
  HeartHandshake,
  Download,
  ExternalLink,
  CheckCircle2,
  Receipt,
  Sparkles,
} from 'lucide-react';
import api, { getReceiptUrl } from '../services/api';
import { formatINR, formatDateTime } from '../utils/format';

export default function DonorDashboard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get('/donor/dashboard')
      .then((res) => setData(res.data.data))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-emerald-600 border-t-transparent" />
      </div>
    );
  }

  const summary = data?.summary || {};
  const donations = data?.donations || [];
  const timeline = data?.timeline || [];

  // Aggregate per-campaign contributions for Chart.js
  const byCampaign = {};
  donations.forEach((d) => {
    const title = d.campaign?.title ? d.campaign.title.slice(0, 28) + '…' : `Campaign #${d.campaign_id}`;
    byCampaign[title] = (byCampaign[title] || 0) + Number(d.amount || 0);
  });

  const barData = {
    labels: Object.keys(byCampaign),
    datasets: [
      {
        label: 'Amount Contributed (INR)',
        data: Object.values(byCampaign),
        backgroundColor: '#059669',
        borderRadius: 8,
      },
    ],
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Donor Impact &amp; Escrow Tracker</h1>
          <p className="text-xs text-slate-500">
            Track your contributions, milestone verifications, and download SHA-256 receipts
          </p>
        </div>
        <Link to="/" className="btn-primary">
          <HeartHandshake className="h-4 w-4" />
          Support Another Campaign
        </Link>
      </div>

      {/* Summary KPIs */}
      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="card p-5">
          <div className="text-xs font-bold uppercase text-slate-500">Total Contributed</div>
          <div className="mt-1.5 text-2xl font-extrabold text-emerald-700">
            {formatINR(summary.total_contributed)}
          </div>
        </div>
        <div className="card p-5">
          <div className="text-xs font-bold uppercase text-slate-500">Campaigns Supported</div>
          <div className="mt-1.5 text-2xl font-extrabold text-slate-900">
            {summary.campaigns_supported || 0}
          </div>
        </div>
        <div className="card p-5">
          <div className="text-xs font-bold uppercase text-slate-500">Verified Milestones</div>
          <div className="mt-1.5 text-2xl font-extrabold text-indigo-700">
            {summary.verified_milestones || 0}
          </div>
        </div>
        <div className="card p-5">
          <div className="text-xs font-bold uppercase text-slate-500">Vendor GST Invoices</div>
          <div className="mt-1.5 text-2xl font-extrabold text-amber-700">
            {summary.verified_invoices || 0}
          </div>
        </div>
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-12">
        {/* Receipts Table */}
        <div className="card overflow-hidden lg:col-span-7">
          <div className="border-b border-slate-100 px-6 py-4">
            <h2 className="text-base font-extrabold text-slate-900">
              Contributions &amp; Official Receipts
            </h2>
          </div>

          {donations.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500">
              You haven&apos;t made any donations yet. Browse verified campaigns to make your first escrow-protected gift!
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {donations.map((d) => (
                <div key={d.donation_id} className="flex flex-wrap items-center justify-between gap-4 px-6 py-4">
                  <div>
                    <Link
                      to={`/campaigns/${d.campaign_id}`}
                      className="text-sm font-bold text-slate-900 hover:text-emerald-700"
                    >
                      {d.campaign?.title || `Campaign #${d.campaign_id}`}
                    </Link>
                    <div className="mt-1 text-xs text-slate-500">
                      {formatDateTime(d.donated_at)} • Ref: <span className="font-mono">{d.transaction_ref}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-sm font-extrabold text-emerald-700">
                      {formatINR(d.amount)}
                    </span>
                    <a
                      href={getReceiptUrl(d.donation_id, false)}
                      target="_blank"
                      rel="noreferrer"
                      className="btn-secondary px-3 py-1.5 text-xs"
                    >
                      <Receipt className="h-3.5 w-3.5" />
                      Receipt
                    </a>
                    <a
                      href={getReceiptUrl(d.donation_id, true)}
                      className="btn-primary px-3 py-1.5 text-xs"
                      title="Download Receipt"
                    >
                      <Download className="h-3.5 w-3.5" />
                    </a>
                  </div>
                </div>
              ))}
            </div>
          )}

          {donations.length > 0 && (
            <div className="border-t border-slate-100 p-6">
              <h3 className="mb-3 text-xs font-extrabold uppercase tracking-wider text-slate-500">
                Portfolio Allocation
              </h3>
              <div className="h-52">
                <Bar
                  data={barData}
                  options={{
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: { legend: { display: false } },
                  }}
                />
              </div>
            </div>
          )}
        </div>

        {/* Impact & Milestone Verification Timeline */}
        <div className="card p-6 lg:col-span-5">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-emerald-600" />
            <h2 className="text-base font-extrabold text-slate-900">
              Live Impact &amp; Milestone Timeline
            </h2>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Real-time feed of your donations and verified field milestones
          </p>

          <div className="mt-6 space-y-4">
            {timeline.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-400">No timeline activity yet.</p>
            ) : (
              timeline.map((ev, idx) => (
                <div key={idx} className="relative flex gap-3.5 pb-2">
                  <div
                    className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${
                      ev.event_type === 'milestone_verified'
                        ? 'bg-emerald-100 text-emerald-700'
                        : 'bg-indigo-100 text-indigo-700'
                    }`}
                  >
                    <CheckCircle2 className="h-4 w-4" />
                  </div>
                  <div className="flex-1 rounded-xl border border-slate-100 bg-slate-50/70 p-3">
                    <div className="text-xs font-bold text-slate-900">{ev.title}</div>
                    <p className="mt-0.5 text-[11px] text-slate-600">{ev.subtitle}</p>
                    <div className="mt-1.5 flex items-center justify-between text-[10px] text-slate-400">
                      <span>{formatDateTime(ev.timestamp)}</span>
                      <Link
                        to={`/campaigns/${ev.campaign_id}`}
                        className="inline-flex items-center gap-0.5 font-bold text-emerald-600 hover:underline"
                      >
                        Inspect <ExternalLink className="h-2.5 w-2.5" />
                      </Link>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
