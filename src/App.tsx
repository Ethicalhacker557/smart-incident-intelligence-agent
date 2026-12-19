import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  Activity,
  Bot,
  Database,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  Repeat,
  ShieldCheck,
  Terminal,
  X,
} from 'lucide-react';
import { AnalyzerView } from './components/AnalyzerView';
import { DashboardView } from './components/DashboardView';
import { IncidentChatPanel } from './components/IncidentChatPanel';
import { IncidentDetailPanel } from './components/IncidentDetailPanel';
import { IncidentHistoryView } from './components/IncidentHistoryView';
import { RecurrenceView } from './components/RecurrenceView';
import { ToastContainer } from './components/ToastContainer';
import { auth, googleProvider, testFirestoreConnection } from './lib/firebase';
import {
  seedDemoIncidents,
  subscribeToFixRecords,
  subscribeToIncidents,
} from './lib/incidentStore';
import type { FixRecord, IncidentRecord, ToastNotification } from './types/incident';

type NavTab = 'dashboard' | 'analyzer' | 'history' | 'recurrence' | 'assistant';

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [incidents, setIncidents] = useState<IncidentRecord[]>([]);
  const [fixes, setFixes] = useState<FixRecord[]>([]);
  const [dataLoading, setDataLoading] = useState(true);

  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [selectedIncidentId, setSelectedIncidentId] = useState<string | null>(null);
  const [chatIncidentId, setChatIncidentId] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [seedingDemo, setSeedingDemo] = useState(false);
  const [toasts, setToasts] = useState<ToastNotification[]>([]);

  const notify = useCallback(
    (type: ToastNotification['type'], title: string, message?: string) => {
      const id = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-3), { id, type, title, message }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 5000);
    },
    []
  );

  useEffect(() => {
    void testFirestoreConnection();
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (!nextUser) {
        setIncidents([]);
        setFixes([]);
        setDataLoading(false);
      }
    });
    return unsub;
  }, []);

  useEffect(() => {
    if (!authReady || !user) return;
    setDataLoading(true);
    let incLoaded = false;
    let fixLoaded = false;

    const unsubInc = subscribeToIncidents(user.uid, (rows) => {
      setIncidents(rows);
      incLoaded = true;
      if (fixLoaded) setDataLoading(false);
    });

    const unsubFix = subscribeToFixRecords(user.uid, (rows) => {
      setFixes(rows);
      fixLoaded = true;
      if (incLoaded) setDataLoading(false);
    });

    return () => {
      unsubInc();
      unsubFix();
    };
  }, [authReady, user]);

  const selectedIncident = useMemo(
    () => incidents.find((i) => i.id === selectedIncidentId) || null,
    [incidents, selectedIncidentId]
  );

  const activeChatIncident = useMemo(
    () =>
      incidents.find((i) => i.id === chatIncidentId) ||
      selectedIncident ||
      incidents[0] ||
      null,
    [incidents, chatIncidentId, selectedIncident]
  );

  async function handleGoogleSignIn() {
    setAuthError(null);
    setAuthBusy(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to sign in with Google.';
      setAuthError(msg);
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleSignOut() {
    try {
      await signOut(auth);
      setSelectedIncidentId(null);
      setChatIncidentId(null);
      setActiveTab('dashboard');
    } catch (err) {
      notify(
        'error',
        'Sign Out Error',
        err instanceof Error ? err.message : 'Could not sign out.'
      );
    }
  }

  async function handleLoadDemo() {
    if (!user || seedingDemo) return;
    setSeedingDemo(true);
    try {
      const result = await seedDemoIncidents(user.uid, incidents);
      if (result.skipped) {
        notify(
          'info',
          'Demo Incidents Already Loaded',
          'All 7 sample incidents are already in your persistent Firestore memory.'
        );
      } else {
        notify(
          'success',
          `Loaded ${result.inserted} Demo Incidents`,
          'Includes Java, MySQL, API Timeout, Python, React, and HikariPool incidents with fix outcomes.'
        );
      }
    } catch (err) {
      notify(
        'error',
        'Demo Load Failed',
        err instanceof Error ? err.message : 'Unable to seed demo incidents.'
      );
    } finally {
      setSeedingDemo(false);
    }
  }

  function navigateTo(tab: NavTab) {
    setActiveTab(tab);
    setSelectedIncidentId(null);
    setMobileMenuOpen(false);
  }

  function openIncidentDetail(incident: IncidentRecord) {
    setSelectedIncidentId(incident.id);
    setMobileMenuOpen(false);
  }

  function openChatForIncident(incidentId: string) {
    setChatIncidentId(incidentId);
    setSelectedIncidentId(null);
    setActiveTab('assistant');
    setMobileMenuOpen(false);
  }

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#0C0C0F] flex items-center justify-center p-6">
        <div className="flex items-center gap-3 text-sm font-medium text-[#A5A5AD]">
          <Activity className="w-5 h-5 text-[#D4AF37] animate-spin" />
          Initializing Incident Intelligence Workspace...
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-[#0C0C0F] text-[#F5F1E8] flex items-center justify-center p-6">
        <div className="max-w-lg w-full luxury-card rounded-2xl p-8 space-y-6">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-[#17171D] border border-[#A88932]/65 flex items-center justify-center shadow-sm">
              <Terminal className="w-5 h-5 text-[#F1D78A]" />
            </div>
            <div>
              <h1 className="text-lg font-bold font-display text-[#F5F1E8]">
                Smart Incident Intelligence Agent
              </h1>
              <p className="text-xs font-medium text-[#D4AF37]">
                Engineering Incident Memory &amp; Root-Cause Platform
              </p>
            </div>
          </div>

          <p className="text-sm text-[#F5F1E8]/90 leading-relaxed">
            &ldquo;Don&apos;t just fix incidents. Remember them, learn from them, and prevent them from
            happening again.&rdquo;
          </p>

          <div className="border-t border-[#39352A] pt-4 space-y-2.5 text-xs text-[#A5A5AD]">
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="w-4 h-4 text-[#10B981] shrink-0" />
              <span>AI log analysis powered by Gemini on the backend</span>
            </div>
            <div className="flex items-center gap-2.5">
              <Database className="w-4 h-4 text-[#D4AF37] shrink-0" />
              <span>Persistent Firestore incident memory, fix tracking &amp; recurrence warnings</span>
            </div>
          </div>

          {authError && (
            <div className="p-3 rounded-lg bg-[#EF4444]/12 border border-[#EF4444]/40 text-xs font-medium text-[#EF4444]">
              {authError}
            </div>
          )}

          <button
            type="button"
            disabled={authBusy}
            onClick={() => void handleGoogleSignIn()}
            className="luxury-btn-primary w-full py-2.5 px-4 rounded-lg disabled:opacity-60 font-semibold text-sm transition-all cursor-pointer"
          >
            {authBusy ? 'Signing in...' : 'Sign in with Google'}
          </button>
        </div>
      </div>
    );
  }

  const navItems: Array<{ id: NavTab; label: string; Icon: typeof LayoutDashboard }> = [
    { id: 'dashboard', label: 'Dashboard', Icon: LayoutDashboard },
    { id: 'analyzer', label: 'Incident Analyzer', Icon: Terminal },
    { id: 'history', label: 'Incident History', Icon: History },
    { id: 'recurrence', label: 'Recurrence & Patterns', Icon: Repeat },
    { id: 'assistant', label: 'AI Assistant', Icon: Bot },
  ];

  const pageTitleMap: Record<NavTab, string> = {
    dashboard: 'Executive Operations Dashboard',
    analyzer: 'AI Incident Analyzer',
    history: 'Persistent Incident History',
    recurrence: 'Recurring Incident Detection',
    assistant: 'AI Incident Assistant',
  };

  const activeBreadcrumb = selectedIncident
    ? `Incidents / ${selectedIncident.incidentCode}`
    : `Workspace / ${pageTitleMap[activeTab]}`;

  return (
    <div className="min-h-screen bg-[#0C0C0F] text-[#F5F1E8] flex">
      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 bg-black/75 backdrop-blur-[1px] z-30 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Sidebar Navigation — Obsidian Titanium */}
      <aside
        className={`fixed lg:static inset-y-0 left-0 z-40 w-[256px] shrink-0 bg-[#17171D] border-r border-[#39352A] flex flex-col justify-between transition-transform duration-200 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="p-5 space-y-6">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#272730] to-[#131318] border border-[#A88932]/65 flex items-center justify-center shrink-0 shadow-sm">
                <Terminal className="w-4 h-4 text-[#F1D78A]" />
              </div>
              <span className="text-sm font-bold font-display text-[#F5F1E8] truncate">
                Incident Intelligence
              </span>
            </div>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="lg:hidden text-[#A5A5AD] hover:text-[#F5F1E8]"
              aria-label="Close navigation"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <nav className="space-y-1.5" aria-label="Primary Navigation">
            {navItems.map(({ id, label, Icon }) => {
              const isActive = !selectedIncident && activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => navigateTo(id)}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-medium transition-all whitespace-nowrap cursor-pointer ${
                    isActive
                      ? 'bg-gradient-to-r from-[#D4AF37]/18 to-[#A88932]/8 text-[#F1D78A] border border-[#A88932]/55 shadow-sm'
                      : 'text-[#A5A5AD] hover:text-[#F5F1E8] hover:bg-[#222229] border border-transparent'
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 shrink-0 ${isActive ? 'text-[#D4AF37]' : 'text-[#A5A5AD]'}`}
                  />
                  <span className="truncate">{label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Bottom Demo Loader & Account */}
        <div className="p-4 border-t border-[#39352A] space-y-3 bg-[#17171D]">
          <button
            type="button"
            disabled={seedingDemo}
            onClick={() => void handleLoadDemo()}
            className="luxury-btn-secondary w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-medium transition-all whitespace-nowrap cursor-pointer disabled:opacity-50"
          >
            <Database className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
            {seedingDemo ? 'Loading Demos...' : 'Load Demo Incidents'}
          </button>

          <div className="flex items-center justify-between gap-2 pt-1">
            <div className="min-w-0">
              <p className="text-xs font-medium text-[#F5F1E8] truncate">
                {user.displayName || 'Engineer'}
              </p>
              <p className="text-[11px] text-[#A5A5AD] truncate">{user.email}</p>
            </div>
            <button
              type="button"
              onClick={() => void handleSignOut()}
              title="Sign out"
              aria-label="Sign out"
              className="p-2 rounded-lg text-[#A5A5AD] hover:text-[#EF4444] hover:bg-[#222229] transition-colors cursor-pointer shrink-0"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area — Obsidian */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Header Bar */}
        <header className="h-14 border-b border-[#39352A] bg-[#0C0C0F]/90 backdrop-blur px-4 lg:px-8 flex items-center justify-between gap-4 sticky top-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation"
              className="lg:hidden p-1.5 rounded-lg text-[#A5A5AD] hover:text-[#F5F1E8] hover:bg-[#222229]"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="text-xs font-medium text-[#A5A5AD] truncate">{activeBreadcrumb}</span>
          </div>

          <button
            type="button"
            onClick={() => navigateTo('analyzer')}
            className="luxury-btn-primary inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg font-semibold text-xs whitespace-nowrap shrink-0 transition-all cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Analyze Incident
          </button>
        </header>

        {/* Viewport Content */}
        <main className="flex-1 p-4 lg:p-8 max-w-[1400px] w-full mx-auto">
          {!selectedIncident && (
            <div className="mb-6">
              <h1 className="text-2xl font-bold font-display text-[#F5F1E8]">
                {pageTitleMap[activeTab]}
              </h1>
              <p className="text-xs text-[#A5A5AD] mt-1">
                Don&apos;t just fix incidents. Remember them, learn from them, and prevent them from happening again.
              </p>
            </div>
          )}

          {selectedIncident ? (
            <IncidentDetailPanel
              uid={user.uid}
              incident={selectedIncident}
              allIncidents={incidents}
              allFixes={fixes}
              onBack={() => setSelectedIncidentId(null)}
              onSelectIncident={openIncidentDetail}
              onNotify={notify}
            />
          ) : activeTab === 'dashboard' ? (
            <DashboardView
              incidents={incidents}
              fixes={fixes}
              loading={dataLoading}
              onNavigateAnalyze={() => navigateTo('analyzer')}
              onNavigateRecurrence={() => navigateTo('recurrence')}
              onSelectIncident={openIncidentDetail}
              onLoadDemo={() => void handleLoadDemo()}
              seedingDemo={seedingDemo}
            />
          ) : activeTab === 'analyzer' ? (
            <AnalyzerView
              uid={user.uid}
              incidents={incidents}
              fixes={fixes}
              onIncidentCreated={(id) => {
                setSelectedIncidentId(id);
              }}
              onOpenChatForIncident={openChatForIncident}
              onNotify={notify}
            />
          ) : activeTab === 'history' ? (
            <IncidentHistoryView
              incidents={incidents}
              onSelectIncident={openIncidentDetail}
              onOpenChat={openChatForIncident}
            />
          ) : activeTab === 'recurrence' ? (
            <RecurrenceView
              incidents={incidents}
              fixes={fixes}
              onSelectIncident={openIncidentDetail}
            />
          ) : (
            <IncidentChatPanel
              uid={user.uid}
              incident={activeChatIncident}
              allIncidents={incidents}
              allFixes={fixes}
              showIncidentSelector
              onSelectIncident={(id) => setChatIncidentId(id)}
              onNotify={notify}
            />
          )}
        </main>
      </div>

      <ToastContainer
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />
    </div>
  );
}
