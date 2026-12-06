import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Search,
  MapPin,
  ShieldCheck,
  Lock,
  FileSpreadsheet,
  ArrowUpRight,
  CheckCircle2,
} from 'lucide-react';
import api from '../services/api';
import { formatINR, calcPercent, categoryLabel } from '../utils/format';
import { StatusBadge, TransparencyBadge } from '../components/StatusBadge';

const CATEGORIES = [
  { id: 'all', label: 'All Causes' },
  { id: 'health', label: 'Healthcare' },
  { id: 'education', label: 'Education' },
  { id: 'animal_welfare', label: 'Animal Welfare' },
  { id: 'other', label: 'Community Impact' },
];

export default function HomePage() {
  const [campaigns, setCampaigns] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('all');

  const fetchCampaigns = async (q = search, cat = category) => {
    setLoading(true);
    try {
      const params = {};
      if (q.trim()) params.search = q.trim();
      if (cat !== 'all') params.category = cat;
      const res = await api.get('/campaigns', { params });
      setCampaigns(res.data.data || []);
    } catch {
      setCampaigns([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCampaigns('', category);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [category]);

  const handleSearch = (e) => {
    e.preventDefault();
    fetchCampaigns(search, category);
  };

  return (
    <div>
      {/* Hero Banner */}
      <section className="border-b border-slate-200 bg-gradient-to-br from-slate-900 via-emerald-950 to-slate-900 text-white">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-1 text-xs font-bold text-emerald-300">
              <ShieldCheck className="h-4 w-4" />
              100% Milestone-Gated Escrow &amp; SHA-256 Audited Ledger
            </div>
            <h1 className="mt-5 text-3xl font-extrabold tracking-tight sm:text-5xl">
              Track Every Rupee from{' '}
              <span className="text-emerald-400">Donation to Vendor Invoice.</span>
            </h1>
            <p className="mt-4 text-base leading-relaxed text-slate-300">
              Donations are held in protected escrow and released phase-by-phase only when NGOs upload field evidence and GST vendor invoices verified by Platform Compliance Admins.
            </p>

            {/* Search Bar */}
            <form onSubmit={handleSearch} className="mt-8 flex flex-col gap-3 sm:flex-row">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search campaigns by cause, village, city, or NGO..."
                  className="w-full rounded-xl border border-white/15 bg-white/10 py-3 pl-10 pr-4 text-sm text-white placeholder-slate-400 backdrop-blur focus:border-emerald-400 focus:outline-none"
                />
              </div>
              <button type="submit" className="btn-primary px-6 py-3">
                Search Campaigns
              </button>
            </form>

            {/* Trust Pillars */}
            <div className="mt-8 grid gap-4 pt-4 text-xs text-slate-300 sm:grid-cols-3">
              <div className="flex items-center gap-2">
                <Lock className="h-4 w-4 text-emerald-400" />
                <span>Escrow-Gated Milestone Tranches</span>
              </div>
              <div className="flex items-center gap-2">
                <FileSpreadsheet className="h-4 w-4 text-emerald-400" />
                <span>Public Vendor GST Invoices</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                <span>Tamper-Evident SHA-256 Hash Chain</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Filter Bar & Campaign Grid */}
      <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap gap-2">
            {CATEGORIES.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setCategory(c.id)}
                className={`rounded-xl px-4 py-2 text-xs font-bold transition ${
                  category === c.id
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>
          <div className="text-xs font-semibold text-slate-500">
            Showing {campaigns.length} verified campaign{campaigns.length === 1 ? '' : 's'}
          </div>
        </div>

        {loading ? (
          <div className="grid gap-6 py-12 md:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="card h-96 animate-pulse bg-slate-100" />
            ))}
          </div>
        ) : campaigns.length === 0 ? (
          <div className="card mt-8 p-12 text-center">
            <p className="text-sm font-semibold text-slate-600">
              No matching verified campaigns found. Try clearing your search filter!
            </p>
          </div>
        ) : (
          <div className="mt-8 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {campaigns.map((camp) => {
              const pct = calcPercent(camp.raised_amount, camp.target_amount);
              const verifiedMs = (camp.milestones || []).filter(
                (m) => m.status === 'verified'
              ).length;
              const totalMs = (camp.milestones || []).length;

              return (
                <Link
                  key={camp.campaign_id}
                  to={`/campaigns/${camp.campaign_id}`}
                  className="card group flex flex-col overflow-hidden transition hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-lg"
                >
                  <div className="relative h-48 w-full overflow-hidden bg-slate-200">
                    {camp.banner_url ? (
                      <img
                        src={camp.banner_url}
                        alt={camp.title}
                        className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center bg-gradient-to-br from-emerald-700 to-slate-800 text-sm font-bold text-white">
                        {categoryLabel(camp.category)}
                      </div>
                    )}
                    <div className="absolute left-3 top-3 flex gap-2">
                      <span className="rounded-full bg-slate-900/80 px-2.5 py-1 text-[11px] font-bold text-white backdrop-blur">
                        {categoryLabel(camp.category)}
                      </span>
                      <StatusBadge status={camp.status} />
                    </div>
                  </div>

                  <div className="flex flex-1 flex-col p-5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs font-bold text-emerald-700">
                        {camp.ngo?.org_name || 'Verified NGO'}
                      </span>
                      {camp.ngo && <TransparencyBadge score={camp.ngo.transparency_score} />}
                    </div>

                    <h2 className="mt-2.5 line-clamp-2 text-base font-extrabold text-slate-900 group-hover:text-emerald-700">
                      {camp.title}
                    </h2>

                    <div className="mt-2 flex items-center gap-1 text-xs text-slate-500">
                      <MapPin className="h-3.5 w-3.5 text-slate-400" />
                      {camp.location}
                    </div>

                    <p className="mt-2.5 line-clamp-2 text-xs leading-relaxed text-slate-600">
                      {camp.description}
                    </p>

                    <div className="mt-auto pt-5">
                      {/* Funding Progress */}
                      <div className="flex items-baseline justify-between text-xs">
                        <span className="text-sm font-extrabold text-slate-900">
                          {formatINR(camp.raised_amount)}
                        </span>
                        <span className="text-slate-500">
                          of {formatINR(camp.target_amount)} ({pct}%)
                        </span>
                      </div>
                      <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full bg-emerald-600 transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>

                      {/* Escrow & Milestone Footer */}
                      <div className="mt-3.5 flex items-center justify-between border-t border-slate-100 pt-3 text-[11px] font-semibold text-slate-600">
                        <span>
                          Released: <strong className="text-emerald-700">{formatINR(camp.released_amount)}</strong>
                        </span>
                        <span className="inline-flex items-center gap-1 text-emerald-700">
                          {verifiedMs}/{totalMs} Milestones Verified
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        </span>
                      </div>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
