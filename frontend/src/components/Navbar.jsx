import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import {
  ShieldCheck,
  Bell,
  LogOut,
  LayoutDashboard,
  Compass,
  CheckCheck,
  Menu,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import api from '../services/api';
import { formatDateTime } from '../utils/format';

export default function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [notifs, setNotifs] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notifOpen, setNotifOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const loadNotifications = async () => {
    if (!user) return;
    try {
      const res = await api.get('/notifications');
      setNotifs(res.data.data || []);
      setUnreadCount(res.data.meta?.unread_count || 0);
    } catch {
      // ignore transient errors
    }
  };

  useEffect(() => {
    loadNotifications();
  }, [user, location.pathname]);

  const handleMarkAllRead = async () => {
    try {
      await api.patch('/notifications/read-all');
      setUnreadCount(0);
      setNotifs((prev) => prev.map((n) => ({ ...n, is_read: true })));
    } catch {
      // ignore
    }
  };

  const dashboardPath =
    user?.role === 'admin'
      ? '/admin'
      : user?.role === 'ngo'
        ? '/ngo'
        : '/donor';

  const dashboardLabel =
    user?.role === 'admin'
      ? 'Platform Admin'
      : user?.role === 'ngo'
        ? 'NGO Workspace'
        : 'Donor Impact';

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3.5 sm:px-6 lg:px-8">
        <Link to="/" className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-sm">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <div>
            <span className="text-lg font-extrabold tracking-tight text-slate-900">
              TrustLedger<span className="text-emerald-600">NGO</span>
            </span>
            <p className="hidden text-[11px] font-medium text-slate-500 sm:block">
              Milestone-Gated Escrow &amp; SHA-256 Audit Tracker
            </p>
          </div>
        </Link>

        <nav className="hidden items-center gap-6 md:flex">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-700 transition hover:text-emerald-600"
          >
            <Compass className="h-4 w-4" />
            Explore Campaigns
          </Link>

          {user ? (
            <>
              <Link
                to={dashboardPath}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-50 px-3.5 py-2 text-sm font-semibold text-emerald-800 transition hover:bg-emerald-100"
              >
                <LayoutDashboard className="h-4 w-4" />
                {dashboardLabel}
              </Link>

              {/* Notification Bell */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setNotifOpen((o) => !o)}
                  className="relative rounded-xl border border-slate-200 p-2 text-slate-600 transition hover:bg-slate-50"
                  title="Notifications"
                >
                  <Bell className="h-5 w-5" />
                  {unreadCount > 0 && (
                    <span className="absolute -right-1 -top-1 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white">
                      {unreadCount}
                    </span>
                  )}
                </button>

                {notifOpen && (
                  <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-2xl border border-slate-200 bg-white p-4 shadow-xl">
                    <div className="mb-3 flex items-center justify-between border-b border-slate-100 pb-2">
                      <span className="text-sm font-bold text-slate-900">
                        Alerts &amp; Updates
                      </span>
                      {unreadCount > 0 && (
                        <button
                          type="button"
                          onClick={handleMarkAllRead}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 hover:text-emerald-700"
                        >
                          <CheckCheck className="h-3.5 w-3.5" />
                          Mark all read
                        </button>
                      )}
                    </div>
                    <div className="max-h-72 space-y-2.5 overflow-y-auto">
                      {notifs.length === 0 ? (
                        <p className="py-6 text-center text-xs text-slate-500">
                          No notifications yet.
                        </p>
                      ) : (
                        notifs.slice(0, 10).map((n) => (
                          <div
                            key={n.notif_id}
                            className={`rounded-xl border p-3 text-xs ${
                              n.is_read
                                ? 'border-slate-100 bg-slate-50/60 text-slate-600'
                                : 'border-emerald-200 bg-emerald-50/50 text-slate-900'
                            }`}
                          >
                            <div className="font-bold">{n.title}</div>
                            <p className="mt-1 leading-relaxed">{n.message}</p>
                            <div className="mt-1.5 text-[10px] text-slate-400">
                              {formatDateTime(n.sent_at)}
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-3 border-l border-slate-200 pl-4">
                <div className="text-right">
                  <div className="text-xs font-bold text-slate-900">{user.name}</div>
                  <div className="text-[11px] uppercase tracking-wider text-emerald-600 font-semibold">
                    {user.role}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="rounded-xl border border-slate-200 p-2 text-slate-500 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
                  title="Sign out"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </div>
            </>
          ) : (
            <div className="flex items-center gap-3">
              <Link to="/login" className="btn-secondary">
                Sign In
              </Link>
              <Link to="/register" className="btn-primary">
                Register Donor / NGO
              </Link>
            </div>
          )}
        </nav>

        <button
          type="button"
          className="rounded-xl border border-slate-200 p-2 text-slate-600 md:hidden"
          onClick={() => setMobileOpen((v) => !v)}
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {mobileOpen && (
        <div className="space-y-2 border-t border-slate-200 bg-white px-4 py-4 md:hidden">
          <Link
            to="/"
            onClick={() => setMobileOpen(false)}
            className="block rounded-xl px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Explore Campaigns
          </Link>
          {user ? (
            <>
              <Link
                to={dashboardPath}
                onClick={() => setMobileOpen(false)}
                className="block rounded-xl bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-800"
              >
                {dashboardLabel}
              </Link>
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  handleLogout();
                }}
                className="w-full rounded-xl px-3 py-2 text-left text-sm font-semibold text-rose-600 hover:bg-rose-50"
              >
                Sign Out ({user.name})
              </button>
            </>
          ) : (
            <div className="flex gap-2 pt-2">
              <Link to="/login" onClick={() => setMobileOpen(false)} className="btn-secondary flex-1">
                Sign In
              </Link>
              <Link to="/register" onClick={() => setMobileOpen(false)} className="btn-primary flex-1">
                Register
              </Link>
            </div>
          )}
        </div>
      )}
    </header>
  );
}
