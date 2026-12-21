import React, { useEffect, useRef } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { Shell } from './components/layout/Shell';
import { LoginPage } from './components/auth/LoginPage';
import { AccessDeniedView } from './components/auth/AccessDeniedView';
import { resolvePageFromPathname } from './lib/accessPolicy';
import { recordActivityLog } from './services/accessService';
import { HomePage } from './components/pages/HomePage';
import { LandscapePage } from './components/pages/LandscapePage';
import { PerformancePage } from './components/pages/PerformancePage';
import { JobsProcessesPage } from './components/pages/JobsProcessesPage';
import { DatabasePage } from './components/pages/DatabasePage';
import { SecurityPage } from './components/pages/SecurityPage';
import { AlertsEventsPage } from './components/pages/AlertsEventsPage';
import { InterfacesConnectivityPage } from './components/pages/InterfacesConnectivityPage';
import { TransportsPage } from './components/pages/TransportsPage';
import { BackupRecoveryPage } from './components/pages/BackupRecoveryPage';
import { SystemOperationsPage } from './components/pages/SystemOperationsPage';
import { ReportsPage } from './components/pages/ReportsPage';
import { SettingsPage } from './components/pages/SettingsPage';
import { SmartAssistantPage } from './components/pages/SmartAssistantPage';

const AppContent: React.FC = () => {
  const { currentPage, navigate, locale } = useApp();
  const {
    authReady,
    loadingSession,
    firebaseUser,
    authorized,
    denialReason,
    effectivePermissions,
    canAccessPage,
  } = useAuth();

  const deepLinkHandledRef = useRef(false);
  const explicitDeepLinkRef = useRef(false);
  const lastLoggedDeniedRef = useRef<string | null>(null);

  // Resolve initial direct URL pathname and browser back/forward navigation
  useEffect(() => {
    const applyPath = () => {
      const matched = resolvePageFromPathname(window.location.pathname);
      if (matched) {
        if (!deepLinkHandledRef.current && window.location.pathname !== '/') {
          explicitDeepLinkRef.current = true;
        }
        navigate(matched);
      }
      deepLinkHandledRef.current = true;
    };

    applyPath();
    window.addEventListener('popstate', applyPath);
    return () => window.removeEventListener('popstate', applyPath);
  }, []);

  // Keep URL pathname aligned with active page? Only update if not breaking SPA routes
  // Wait: if user lands on '/' without home permission and no explicit deep link, go to first permitted page
  useEffect(() => {
    if (
      authorized &&
      !explicitDeepLinkRef.current &&
      currentPage === 'home' &&
      !canAccessPage('home') &&
      effectivePermissions.pages.length > 0
    ) {
      navigate(effectivePermissions.pages[0]);
    }
  }, [authorized, currentPage, canAccessPage, effectivePermissions.pages, navigate]);

  // Best-effort audit log for denied page navigation / direct URL access (deduplicated)
  useEffect(() => {
    if (!authorized || !firebaseUser?.emailVerified) return;
    if (canAccessPage(currentPage)) {
      lastLoggedDeniedRef.current = null;
      return;
    }
    const key = `${firebaseUser.uid}:${currentPage}`;
    if (lastLoggedDeniedRef.current === key) return;
    lastLoggedDeniedRef.current = key;
    void recordActivityLog({
      userId: firebaseUser.uid,
      userEmail: firebaseUser.email || '',
      eventType: 'ACCESS_DENIED',
      result: 'DENIED',
      description: `Blocked navigation to restricted page "${currentPage}".`,
      metadata: { pageId: currentPage, reason: 'PAGE_PERMISSION_DENIED', path: window.location.pathname },
    }).catch(() => {});
  }, [authorized, firebaseUser, currentPage, canAccessPage]);

  if (!authReady || (firebaseUser && loadingSession && !authorized && !denialReason)) {
    return (
      <div className="min-h-screen bg-[#070e17] text-[#e2ecf8] flex flex-col items-center justify-center gap-3">
        <div className="w-8 h-8 rounded-full border-2 border-cyan-500/30 border-t-cyan-400 animate-spin" />
        <p className="text-xs text-[#7890a8]">
          {locale === 'fa' ? 'در حال بررسی نشست و دسترسی...' : 'Verifying session and access...'}
        </p>
      </div>
    );
  }

  if (!firebaseUser) {
    return <LoginPage />;
  }

  if (!authorized) {
    return <AccessDeniedView reason={denialReason || 'ACCOUNT_NOT_PROVISIONED'} />;
  }

  const renderCurrentPage = () => {
    if (!canAccessPage(currentPage)) {
      const fallbackPage = effectivePermissions.pages[0];
      return (
        <AccessDeniedView
          showPageBackOnly
          reason="PAGE_PERMISSION_DENIED"
          onGoHome={fallbackPage ? () => navigate(fallbackPage) : undefined}
        />
      );
    }

    return (
      <>
        {currentPage === 'home' && <HomePage />}
        {currentPage === 'landscape' && <LandscapePage />}
        {currentPage === 'performance' && <PerformancePage />}
        {currentPage === 'jobs-processes' && <JobsProcessesPage />}
        {currentPage === 'database' && <DatabasePage />}
        {currentPage === 'security' && <SecurityPage />}
        {currentPage === 'alerts-events' && <AlertsEventsPage />}
        {currentPage === 'interfaces-connectivity' && <InterfacesConnectivityPage />}
        {currentPage === 'transports' && <TransportsPage />}
        {currentPage === 'backup-recovery' && <BackupRecoveryPage />}
        {currentPage === 'system-operations' && <SystemOperationsPage />}
        {currentPage === 'reports' && <ReportsPage />}
        {currentPage === 'settings' && <SettingsPage />}
        {currentPage === 'smart-assistant' && <SmartAssistantPage />}
      </>
    );
  };

  return <Shell>{renderCurrentPage()}</Shell>;
};

export default function App() {
  return (
    <AppProvider>
      <AuthProvider>
        <AppContent />
      </AuthProvider>
    </AppProvider>
  );
}

