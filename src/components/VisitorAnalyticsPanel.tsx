import React, { useState, useEffect, useCallback } from 'react';
import {
  Users,
  Activity,
  Calendar,
  RefreshCcw,
  ShieldCheck,
  Lock,
  CheckCircle2,
  AlertTriangle,
  Globe,
  Clock
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

interface VisitorAnalyticsData {
  totalVisitors: number;
  historicalBaseline: number;
  newUniqueSinceBaseline: number;
  todayVisitors: number;
  todayDateIst: string;
  liveActiveVisitors: number;
  activeSessionTtlSeconds: number;
  firestoreSyncStatus: 'synced' | 'rules_protected' | 'pending';
  lastUpdatedAt: string;
  istTimestamp: string;
  authMethod?: string;
}

interface VisitorAnalyticsPanelProps {
  memoryToken: string | null;
  onTokenChange: (token: string | null) => void;
}

export const VisitorAnalyticsPanel: React.FC<VisitorAnalyticsPanelProps> = ({
  memoryToken,
  onTokenChange
}) => {
  const { user: firebaseUser, signInWithGoogle } = useAuth();
  const [analytics, setAnalytics] = useState<VisitorAnalyticsData | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [requiresInitialSetup, setRequiresInitialSetup] = useState<boolean>(false);
  const [passcodeInput, setPasscodeInput] = useState<string>('');
  const [confirmPasscodeInput, setConfirmPasscodeInput] = useState<string>('');
  const [isAuthenticating, setIsAuthenticating] = useState<boolean>(false);

  const checkAuthStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/visitor-analytics/auth-status');
      if (res.ok) {
        const data = await res.json();
        setRequiresInitialSetup(Boolean(data.requiresInitialSetup));
      }
    } catch {
      // ignore
    }
  }, []);

  const fetchAnalytics = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      let bearer = memoryToken;
      if (!bearer && firebaseUser) {
        bearer = await firebaseUser.getIdToken();
      }
      if (!bearer) {
        setAnalytics(null);
        await checkAuthStatus();
        setLoading(false);
        return;
      }

      const res = await fetch('/api/admin/visitor-analytics', {
        headers: {
          Authorization: `Bearer ${bearer}`
        }
      });

      if (res.status === 401 || res.status === 403) {
        if (memoryToken) {
          onTokenChange(null);
        }
        setAnalytics(null);
        await checkAuthStatus();
        setErrorMsg(
          firebaseUser && !memoryToken
            ? 'Your signed-in Google account is not authorized for Visitor Analytics, or verify with your server analytics passcode below.'
            : 'Administrator verification required to read Visitor Analytics.'
        );
        setLoading(false);
        return;
      }

      const data = await res.json();
      if (!res.ok || !data.success) {
        setErrorMsg(data.error || 'Failed to load Visitor Analytics.');
      } else {
        setAnalytics(data);
        setErrorMsg(null);
      }
    } catch {
      setErrorMsg('Network error while fetching Visitor Analytics.');
    } finally {
      setLoading(false);
    }
  }, [memoryToken, firebaseUser, checkAuthStatus, onTokenChange]);

  useEffect(() => {
    void fetchAnalytics();
    const interval = window.setInterval(() => {
      if (memoryToken || firebaseUser) {
        void fetchAnalytics();
      }
    }, 15000);
    return () => window.clearInterval(interval);
  }, [fetchAnalytics, memoryToken, firebaseUser]);

  const handlePasscodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (requiresInitialSetup && passcodeInput !== confirmPasscodeInput) {
      setErrorMsg('Passcodes do not match. Please enter the same passcode twice.');
      return;
    }

    setIsAuthenticating(true);
    try {
      const res = await fetch('/api/admin/visitor-analytics/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          passcode: passcodeInput,
          mode: requiresInitialSetup ? 'setup' : 'login'
        })
      });
      const data = await res.json();
      if (!res.ok || !data.token) {
        if (data.requiresInitialSetup) {
          setRequiresInitialSetup(true);
        }
        setErrorMsg(data.error || 'Verification failed.');
      } else {
        setPasscodeInput('');
        setConfirmPasscodeInput('');
        setRequiresInitialSetup(false);
        onTokenChange(data.token);
      }
    } catch {
      setErrorMsg('Network error during administrator verification.');
    } finally {
      setIsAuthenticating(false);
    }
  };

  const handleGoogleAdminSignIn = async () => {
    setErrorMsg(null);
    setIsAuthenticating(true);
    try {
      await signInWithGoogle();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Google Sign-In cancelled or failed.');
    } finally {
      setIsAuthenticating(false);
    }
  };

  if (!analytics) {
    return (
      <div className="p-5 sm:p-6 space-y-6 overflow-y-auto flex-1">
        <div className="max-w-xl mx-auto bg-gradient-to-br from-[#FAF5EE] via-white to-[#F2E8DC] border-2 border-[#E7DAC8] rounded-3xl p-6 sm:p-8 shadow-sm space-y-5">
          <div className="flex items-start gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-slate-900 text-cyan-300 flex items-center justify-center shrink-0 shadow-sm">
              <Lock className="w-6 h-6" />
            </div>
            <div>
              <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-amber-100 text-[#8E5B3E] border border-amber-300">
                Strictly Admin-Only
              </span>
              <h3 className="font-serif font-bold text-lg text-slate-900 mt-1">
                Visitor Analytics Security Verification
              </h3>
              <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                {requiresInitialSetup
                  ? 'First-run setup: Set a server-verified administrator analytics passcode (minimum 6 characters) or sign in with your authorized Firebase Admin Google account.'
                  : 'Verify with your authorized Firebase Admin Google account or server-side analytics passcode to unlock live Visitor Analytics.'}
              </p>
            </div>
          </div>

          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="space-y-4">
            <button
              type="button"
              onClick={handleGoogleAdminSignIn}
              disabled={isAuthenticating}
              className="w-full py-2.5 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold shadow-xs transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <ShieldCheck className="w-4 h-4 text-cyan-400" />
              <span>Sign in with Authorized Google Admin Account</span>
            </button>

            <div className="relative flex items-center justify-center">
              <div className="border-t border-[#E2D9CC] w-full" />
              <span className="bg-[#FAF5EE] px-3 text-[11px] font-semibold text-slate-500 uppercase">
                or
              </span>
              <div className="border-t border-[#E2D9CC] w-full" />
            </div>

            <form onSubmit={handlePasscodeSubmit} autoComplete="off" className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {requiresInitialSetup
                    ? 'Create Administrator Analytics Passcode'
                    : 'Administrator Analytics Passcode'}
                </label>
                <input
                  type="password"
                  required
                  minLength={requiresInitialSetup ? 6 : 4}
                  value={passcodeInput}
                  onChange={e => setPasscodeInput(e.target.value)}
                  placeholder={requiresInitialSetup ? 'Minimum 6 characters' : 'Enter server analytics passcode'}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#DFCFC0] bg-white text-xs font-medium text-slate-900 focus:ring-2 focus:ring-[#8E5B3E] focus:outline-hidden"
                />
              </div>

              {requiresInitialSetup && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Confirm Analytics Passcode
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={confirmPasscodeInput}
                    onChange={e => setConfirmPasscodeInput(e.target.value)}
                    placeholder="Re-enter analytics passcode"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#DFCFC0] bg-white text-xs font-medium text-slate-900 focus:ring-2 focus:ring-[#8E5B3E] focus:outline-hidden"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={isAuthenticating || loading}
                className="w-full py-2.5 px-4 rounded-xl bg-[#8E5B3E] hover:bg-[#784A31] text-white text-xs font-bold shadow-xs transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>
                  {requiresInitialSetup ? 'Claim Passcode & Open Analytics' : 'Verify & Open Visitor Analytics'}
                </span>
              </button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="p-5 sm:p-6 space-y-6 overflow-y-auto flex-1">
      {/* Header Banner */}
      <div className="p-5 rounded-2xl bg-gradient-to-br from-slate-900 to-slate-850 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-md">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="text-[11px] uppercase tracking-wider text-cyan-300 font-semibold">
              Private Admin Telemetry
            </span>
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 font-bold">
              Admin-Only Access
            </span>
          </div>
          <h3 className="text-xl sm:text-2xl font-serif font-bold text-white">
            Visitor Analytics
          </h3>
          <p className="text-xs text-slate-300">
            Confidential hospital website traffic metrics • Never displayed on public pages
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void fetchAnalytics()}
            disabled={loading}
            className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-slate-700 font-bold text-xs flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
          >
            <RefreshCcw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh Live Metrics</span>
          </button>
        </div>
      </div>

      {/* Three Primary KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5">
        {/* 1. Total Website Visitors */}
        <div className="bg-gradient-to-br from-[#FAF5EE] via-white to-[#F2E8DC] border-2 border-[#E7DAC8] rounded-2xl p-5 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-[#7A5338]">
              Total Website Visitors
            </span>
            <div className="w-9 h-9 rounded-xl bg-[#8E5B3E] text-white flex items-center justify-center shadow-2xs">
              <Globe className="w-4.5 h-4.5" />
            </div>
          </div>
          <div className="text-3xl sm:text-4xl font-serif font-black text-slate-900 tracking-tight">
            {analytics.totalVisitors.toLocaleString('en-IN')}
          </div>
          <div className="pt-2 border-t border-[#EAE1D3] text-[11px] text-slate-600 flex items-center justify-between">
            <span>Verified Baseline: <strong className="text-[#8E5B3E]">{analytics.historicalBaseline}</strong></span>
            <span className="text-emerald-700 font-bold">
              +{analytics.newUniqueSinceBaseline} Unique
            </span>
          </div>
        </div>

        {/* 2. Today's Visitors (IST) */}
        <div className="bg-white border-2 border-cyan-200/80 rounded-2xl p-5 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-cyan-800">
              Today&apos;s Visitors
            </span>
            <div className="w-9 h-9 rounded-xl bg-cyan-50 border border-cyan-200 text-cyan-700 flex items-center justify-center">
              <Calendar className="w-4.5 h-4.5" />
            </div>
          </div>
          <div className="text-3xl sm:text-4xl font-serif font-black text-slate-900 tracking-tight">
            {analytics.todayVisitors.toLocaleString('en-IN')}
          </div>
          <div className="pt-2 border-t border-slate-100 text-[11px] text-slate-600 flex items-center justify-between">
            <span>IST Date: <strong className="font-mono text-slate-800">{analytics.todayDateIst}</strong></span>
            <span className="text-cyan-700 font-semibold">Resets 12:00 AM IST</span>
          </div>
        </div>

        {/* 3. Live Active Visitors */}
        <div className="bg-white border-2 border-emerald-200/80 rounded-2xl p-5 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-emerald-800 flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              Live Active Visitors
            </span>
            <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center">
              <Activity className="w-4.5 h-4.5" />
            </div>
          </div>
          <div className="text-3xl sm:text-4xl font-serif font-black text-slate-900 tracking-tight">
            {analytics.liveActiveVisitors.toLocaleString('en-IN')}
          </div>
          <div className="pt-2 border-t border-slate-100 text-[11px] text-slate-600 flex items-center justify-between">
            <span>Heartbeat Presence</span>
            <span className="text-emerald-700 font-semibold">
              {analytics.activeSessionTtlSeconds}s inactivity expiry
            </span>
          </div>
        </div>
      </div>

      {/* Verification & Security Status Card */}
      <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="font-bold text-slate-800 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <span>Tracking Integrity & Security Safeguards</span>
          </div>
          <span className="text-[11px] text-slate-500 font-mono flex items-center gap-1">
            <Clock className="w-3.5 h-3.5 text-slate-400" />
            {analytics.istTimestamp}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
          <div className="bg-white p-3 rounded-xl border border-slate-200 flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <div>
              <div className="font-bold text-slate-800">830 Baseline Protected</div>
              <div className="text-[11px] text-slate-500">Initial count never overwritten or reset</div>
            </div>
          </div>

          <div className="bg-white p-3 rounded-xl border border-slate-200 flex items-start gap-2">
            <Users className="w-4 h-4 text-cyan-600 shrink-0 mt-0.5" />
            <div>
              <div className="font-bold text-slate-800">Unique Deduplication</div>
              <div className="text-[11px] text-slate-500">Refreshes & admin visits excluded</div>
            </div>
          </div>

          <div className="bg-white p-3 rounded-xl border border-slate-200 flex items-start gap-2">
            <Lock className="w-4 h-4 text-[#8E5B3E] shrink-0 mt-0.5" />
            <div>
              <div className="font-bold text-slate-800">Zero Public Exposure</div>
              <div className="text-[11px] text-slate-500">Public pages & endpoints return no counts</div>
            </div>
          </div>

          <div className="bg-white p-3 rounded-xl border border-slate-200 flex items-start gap-2">
            <ShieldCheck className={`w-4 h-4 shrink-0 mt-0.5 ${analytics.firestoreSyncStatus === 'synced' ? 'text-emerald-600' : 'text-amber-600'}`} />
            <div>
              <div className="font-bold text-slate-800">
                {analytics.firestoreSyncStatus === 'synced' ? 'Firestore Synced' : 'Firestore Rules Locked'}
              </div>
              <div className="text-[11px] text-slate-500">
                {analytics.firestoreSyncStatus === 'synced'
                  ? 'Atomic Firestore transaction active'
                  : 'Direct public Firestore writes blocked'}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
