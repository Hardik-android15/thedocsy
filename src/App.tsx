import { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Lock,
  Megaphone,
  Wrench,
  X,
} from 'lucide-react';
import { getToolByRoute, type ToolCategory } from './data/tools';
import {
  createSavedDocument,
  deleteOwnAccount,
  deleteSavedDocument,
  fetchAccountMe,
  fetchBootstrap,
  logoutAccount,
  submitSupportTicket,
  updateAccountProfile,
  type UpsertAccountResponse,
} from './lib/account/api';
import { PLANS_BY_ID, getNextResetDate, type PlanId } from './lib/account/plans';
import {
  clearToolHistoryStorage,
  createInitialAccountState,
  getFeatureFlag,
  mergeFeatureFlags,
  saveToolHistory,
  type AccountStoreState,
  type AccountUser,
  type FeatureFlagEntry,
  type SystemConfigState,
} from './lib/account/store';
import { usePageMeta } from './lib/seo';
import { Footer } from './components/shared/Footer';
import { Header } from './components/shared/Header';
import { CommandPalette } from './components/ui/CommandPalette';
import { DocumentScanLoader } from './components/ui/DocumentLoader';
import { SignInModal } from './components/ui/SignInModal';
import { UpgradeModal } from './components/ui/UpgradeModal';
import { CategoryDirectoryView } from './components/views/CategoryDirectoryView';
import { HomeView } from './components/views/HomeView';
import { InfoPagesView } from './components/views/InfoPagesView';
import { PricingView } from './components/views/PricingView';

// Lazy-load heavy tool & admin bundles so the homepage stays lightweight
const PdfToolView = lazy(() =>
  import('./components/views/PdfToolView').then((m) => ({ default: m.PdfToolView }))
);
const AiToolView = lazy(() =>
  import('./components/views/AiToolView').then((m) => ({ default: m.AiToolView }))
);
const BusinessToolView = lazy(() =>
  import('./components/views/BusinessToolView').then((m) => ({ default: m.BusinessToolView }))
);
const CreativeLabToolView = lazy(() =>
  import('./components/views/CreativeLabToolView').then((m) => ({ default: m.CreativeLabToolView }))
);
const AccountView = lazy(() =>
  import('./components/views/AccountView').then((m) => ({ default: m.AccountView }))
);
const AdminView = lazy(() =>
  import('./components/views/AdminView').then((m) => ({ default: m.AdminView }))
);

function ViewFallback() {
  return <DocumentScanLoader label="Preparing workspace…" showSkeletonGrid />;
}

export default function App() {
  const [currentPath, setCurrentPath] = useState<string>(() => {
    const raw = window.location.pathname || '/';
    return raw.length > 1 && raw.endsWith('/') ? raw.slice(0, -1) : raw;
  });
  const [commandOpen, setCommandOpen] = useState(false);
  const [commandQuery, setCommandQuery] = useState('');
  const [signInOpen, setSignInOpen] = useState(false);
  const [upgradeOpen, setUpgradeOpen] = useState(false);
  const [upgradeReason, setUpgradeReason] = useState<string | null>(null);
  const [bannerDismissed, setBannerDismissed] = useState<string>('');
  const [account, setAccount] = useState<AccountStoreState>(() => createInitialAccountState());
  const [bootstrapLoaded, setBootstrapLoaded] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Dynamically update document.title, description, OpenGraph, and robots tags
  usePageMeta(currentPath);

  const notify = useCallback((message: string) => {
    setToastMessage(message);
  }, []);

  const refreshBootstrap = useCallback(async () => {
    try {
      const res = await fetchBootstrap();
      setAccount((prev) => ({
        ...prev,
        systemConfig: res.systemConfig,
        featureFlags: mergeFeatureFlags(res.featureFlags),
      }));
    } catch {
      // Keep current/default flags if backend isn't reachable yet
    } finally {
      setBootstrapLoaded(true);
    }
  }, []);

  // Load live SystemConfig + FeatureFlags and restore signed HttpOnly session on boot
  useEffect(() => {
    void refreshBootstrap();

    let active = true;
    fetchAccountMe()
      .then((res) => {
        if (!active) return;
        setAccount((prev) => ({
          ...prev,
          user: res.user,
          usageRecords: res.usageRecords,
          savedDocuments: res.savedDocuments,
        }));
      })
      .catch(() => {
        // 401 when signed out is expected
      });

    return () => {
      active = false;
    };
  }, [refreshBootstrap]);

  // Re-sync live tool flags whenever user returns to this tab or navigates routes
  useEffect(() => {
    const onFocusOrVisible = () => {
      if (document.visibilityState === 'visible') {
        void refreshBootstrap();
      }
    };
    window.addEventListener('focus', onFocusOrVisible);
    document.addEventListener('visibilitychange', onFocusOrVisible);
    return () => {
      window.removeEventListener('focus', onFocusOrVisible);
      document.removeEventListener('visibilitychange', onFocusOrVisible);
    };
  }, [refreshBootstrap]);

  useEffect(() => {
    if (bootstrapLoaded) {
      void refreshBootstrap();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentPath]);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 4000);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  // Track recently visited tools locally in browser history timeline
  useEffect(() => {
    const tool = getToolByRoute(currentPath);
    if (!tool) return;
    setAccount((prev) => {
      const nextEntry = {
        id: `hist_${Date.now()}`,
        toolId: tool.id,
        title: tool.title,
        route: tool.route,
        categoryLabel: tool.categoryLabel,
        visitedAt: new Date().toISOString(),
      };
      const filtered = prev.history.filter((h) => h.toolId !== tool.id);
      const nextHistory = [nextEntry, ...filtered].slice(0, 20);
      saveToolHistory(nextHistory);
      return {
        ...prev,
        history: nextHistory,
      };
    });
  }, [currentPath]);

  const navigate = useCallback((target: string) => {
    if (target === '/#faq') {
      if (window.location.pathname !== '/') {
        window.history.pushState({}, '', '/');
        setCurrentPath('/');
        window.setTimeout(() => {
          document.getElementById('faq')?.scrollIntoView({ behavior: 'smooth' });
        }, 60);
      } else {
        document.getElementById('faq')?.scrollIntoView({ behavior: 'smooth' });
      }
      return;
    }

    const normalized =
      target.length > 1 && target.endsWith('/') ? target.slice(0, -1) : target;

    if (normalized !== window.location.pathname) {
      window.history.pushState({}, '', normalized);
    }
    setCurrentPath(normalized);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  useEffect(() => {
    const onPopState = () => {
      const next = window.location.pathname || '/';
      setCurrentPath(next.length > 1 && next.endsWith('/') ? next.slice(0, -1) : next);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Global Ctrl+K / Cmd+K Universal Search shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandQuery('');
        setCommandOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const openSearch = useCallback((initialQuery = '') => {
    setCommandQuery(initialQuery);
    setCommandOpen(true);
  }, []);

  const openUpgradeModal = useCallback((reason?: string) => {
    setUpgradeReason(reason ?? null);
    setUpgradeOpen(true);
  }, []);

  const handleSignedIn = useCallback(
    (response: UpsertAccountResponse) => {
      setAccount((prev) => ({
        ...prev,
        user: response.user,
        usageRecords: response.usageRecords,
        savedDocuments: response.savedDocuments,
      }));
      const roleNote = response.user.role === 'ADMIN' ? ' · Admin access enabled' : '';
      const bonusNote =
        response.referralBonusAwarded > 0
          ? ` · +${response.referralBonusAwarded} referral bonus credits`
          : '';
      notify(
        `Signed in as ${response.user.email} (${PLANS_BY_ID[response.user.plan].name}${roleNote}${bonusNote}).`
      );
      if (response.user.role === 'ADMIN') {
        navigate('/admin');
      }
    },
    [navigate, notify]
  );

  const handleUpdateProfile = useCallback(
    async (name: string, email: string) => {
      try {
        const { user } = await updateAccountProfile({ name, email });
        setAccount((prev) => ({ ...prev, user }));
        notify('Profile saved to your account.');
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Could not update profile.');
      }
    },
    [notify]
  );

  const handleSelectPlan = useCallback(
    (plan: PlanId, cycle: 'monthly' | 'annual') => {
      if (plan === 'FREE') {
        notify('Contact support or cancel from billing to downgrade to the Free plan.');
        return;
      }
      if (!account.user) {
        setSignInOpen(true);
        notify('Please sign in first before upgrading your plan.');
        return;
      }
      openUpgradeModal(
        `Complete Razorpay checkout (${cycle}) to activate the ${PLANS_BY_ID[plan].name} plan.`
      );
    },
    [account.user, notify, openUpgradeModal]
  );

  const handlePaymentSuccess = useCallback(
    (result: {
      plan: PlanId;
      billingCycle: 'monthly' | 'annual';
      amountInr: number;
      couponCode?: string;
      externalId: string;
      creditsAllowance: number;
      creditsAdded?: number;
      creditsRemaining?: number;
      idempotent?: boolean;
    }) => {
      const def = PLANS_BY_ID[result.plan];
      const added = result.creditsAdded ?? def.creditsAllowance;
      let nextTotal = result.creditsRemaining ?? result.creditsAllowance;

      setAccount((prev) => {
        if (!prev.user) return prev;
        // Authoritative server rolled-over balance; fall back to local stack if unpersisted
        nextTotal =
          typeof result.creditsRemaining === 'number'
            ? result.creditsRemaining
            : result.idempotent
              ? prev.user.creditsRemaining
              : prev.user.creditsRemaining + added;
        return {
          ...prev,
          user: {
            ...prev.user,
            plan: result.plan,
            creditsRemaining: nextTotal,
            creditsResetAt: getNextResetDate(result.plan),
          },
        };
      });

      if (result.idempotent) {
        notify(`Payment already processed. Current balance: ${nextTotal} credits.`);
      } else {
        notify(`Upgraded to ${def.name}! +${added} credits added (${nextTotal} total credits).`);
      }
    },
    [notify]
  );

  const handleCreditsSynced = useCallback((nextCreditsRemaining: number) => {
    setAccount((prev) => {
      if (!prev.user) return prev;
      return {
        ...prev,
        user: {
          ...prev.user,
          creditsRemaining: nextCreditsRemaining,
        },
      };
    });
  }, []);

  const handleRecordUsage = useCallback(
    (entry: { tool: string; provider: string; model: string; creditsUsed: number }) => {
      setAccount((prev) => {
        if (!prev.user) return prev;
        const record = {
          id: `use_${Date.now()}`,
          userId: prev.user.id,
          tool: entry.tool,
          provider: entry.provider,
          model: entry.model,
          creditsUsed: entry.creditsUsed,
          createdAt: new Date().toISOString(),
        };
        return {
          ...prev,
          usageRecords: [record, ...prev.usageRecords].slice(0, 50),
        };
      });
    },
    []
  );

  const handleSaveDocument = useCallback(
    async (entry: { toolType: string; title: string; metadataJson: Record<string, unknown> }) => {
      if (!account.user) {
        setSignInOpen(true);
        notify('Sign in first to save document metadata to your account.');
        return;
      }
      try {
        const { document } = await createSavedDocument(entry);
        setAccount((prev) => ({
          ...prev,
          savedDocuments: [document, ...prev.savedDocuments],
        }));
        notify(`Saved "${document.title}" to your account.`);
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Could not save document.');
      }
    },
    [account.user, notify]
  );

  const handleDeleteDocument = useCallback(
    async (docId: string) => {
      try {
        await deleteSavedDocument(docId);
        setAccount((prev) => ({
          ...prev,
          savedDocuments: prev.savedDocuments.filter((d) => d.id !== docId),
        }));
        notify('Saved document deleted.');
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Could not delete document.');
      }
    },
    [notify]
  );

  const handleSubmitTicket = useCallback(
    async (ticket: { email: string; subject: string; message: string }) => {
      await submitSupportTicket(ticket);
    },
    []
  );

  const handleClearHistory = useCallback(() => {
    clearToolHistoryStorage();
    setAccount((prev) => ({ ...prev, history: [] }));
    notify('Tool history cleared.');
  }, [notify]);

  const handleSignOut = useCallback(async () => {
    try {
      await logoutAccount();
    } catch {
      // Clear local UI state regardless
    }
    setAccount((prev) => ({
      ...prev,
      user: null,
      usageRecords: [],
      savedDocuments: [],
    }));
    notify('Signed out.');
    if (currentPath.startsWith('/account/') || currentPath.startsWith('/admin')) {
      navigate('/');
    }
  }, [currentPath, navigate, notify]);

  const handleDeleteAccount = useCallback(async () => {
    try {
      await deleteOwnAccount();
      clearToolHistoryStorage();
      setAccount((prev) => ({
        ...createInitialAccountState(),
        systemConfig: prev.systemConfig,
        featureFlags: prev.featureFlags,
      }));
      notify('Your account and associated records were permanently deleted.');
      navigate('/');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not delete account.');
    }
  }, [navigate, notify]);

  const handleSystemConfigChanged = useCallback((systemConfig: SystemConfigState) => {
    setAccount((prev) => ({ ...prev, systemConfig }));
  }, []);

  const handleFeatureFlagChanged = useCallback((flag: FeatureFlagEntry) => {
    setAccount((prev) => {
      const exists = prev.featureFlags.some((f) => f.toolId === flag.toolId);
      return {
        ...prev,
        featureFlags: exists
          ? prev.featureFlags.map((f) => (f.toolId === flag.toolId ? flag : f))
          : [...prev.featureFlags, flag],
      };
    });
  }, []);

  const handleCurrentUserUpdated = useCallback((user: AccountUser) => {
    setAccount((prev) => ({ ...prev, user }));
  }, []);

  const renderView = () => {
    const isAdminRoute = currentPath === '/admin' || currentPath.startsWith('/admin/');
    const isAdminUser = account.user?.role === 'ADMIN';

    // Global Maintenance Mode gate (keeps /admin and admins operational)
    if (account.systemConfig.maintenanceMode && !isAdminRoute && !isAdminUser) {
      return (
        <div className="mx-auto max-w-2xl px-4 py-20 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-amber-500/40 bg-amber-500/10 text-amber-300">
            <Wrench className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="mt-5 font-display text-2xl font-bold text-[#ECE5F2] sm:text-3xl">
            Under Scheduled Maintenance
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-[#9C92A6]">
            TheDocsy is temporarily offline while we apply updates. Please check back shortly.
          </p>
          <button
            type="button"
            onClick={() => setSignInOpen(true)}
            className="btn-tactile mt-6 inline-flex h-10 items-center justify-center rounded-lg border border-[#261F2E] bg-[#16121B] px-4 text-xs font-medium text-[#ECE5F2] hover:border-[#D4A5FF]/45"
          >
            Admin Sign In
          </button>
        </div>
      );
    }

    if (isAdminRoute) {
      return (
        <Suspense fallback={<ViewFallback />}>
          <AdminView
            currentUser={account.user}
            systemConfig={account.systemConfig}
            featureFlags={account.featureFlags}
            onSystemConfigChanged={handleSystemConfigChanged}
            onFeatureFlagChanged={handleFeatureFlagChanged}
            onCurrentUserUpdated={handleCurrentUserUpdated}
            onOpenSignIn={() => setSignInOpen(true)}
            onNavigate={navigate}
            onNotify={notify}
          />
        </Suspense>
      );
    }

    if (currentPath === '/') {
      return (
        <HomeView
          onNavigate={navigate}
          onOpenSearch={openSearch}
          featureFlags={account.featureFlags}
        />
      );
    }

    if (currentPath === '/pricing') {
      return (
        <PricingView
          onSelectPlan={(planId, cycle, label) => {
            if (planId === 'FREE') {
              handleSelectPlan('FREE', cycle);
              return;
            }
            if (!account.user) {
              setSignInOpen(true);
              notify(`Selected ${label}. Sign in first to continue.`);
            } else {
              handleSelectPlan(planId, cycle);
            }
          }}
        />
      );
    }

    if (currentPath === '/account' || currentPath.startsWith('/account/')) {
      return (
        <Suspense fallback={<ViewFallback />}>
          <AccountView
            path={currentPath === '/account' ? '/account/profile' : currentPath}
            account={account}
            onNavigate={navigate}
            onOpenSignIn={() => setSignInOpen(true)}
            onUpdateProfile={(name, email) => {
              void handleUpdateProfile(name, email);
            }}
            onSelectPlan={handleSelectPlan}
            onDeleteDocument={(docId) => {
              void handleDeleteDocument(docId);
            }}
            onClearHistory={handleClearHistory}
            onSignOut={() => {
              void handleSignOut();
            }}
            onDeleteAccount={() => {
              void handleDeleteAccount();
            }}
            onNotify={notify}
          />
        </Suspense>
      );
    }

    const directoryCategories: ToolCategory[] = [
      'pdf-tools',
      'ai',
      'business',
      'creative-lab',
    ];
    for (const cat of directoryCategories) {
      if (currentPath === `/${cat}`) {
        return (
          <CategoryDirectoryView
            category={cat}
            onNavigate={navigate}
            featureFlags={account.featureFlags}
          />
        );
      }
    }

    const tool = getToolByRoute(currentPath);
    if (tool) {
      // Wait for live FeatureFlags on hard reload so Paid Only tools never flash unlocked
      if (!bootstrapLoaded) {
        return <DocumentScanLoader label="Checking tool access…" />;
      }

      // Enforce Admin FeatureFlag across all 32 tools
      const flag = getFeatureFlag(account.featureFlags, tool.id);
      if (!flag.enabled && !isAdminUser) {
        return (
          <div className="mx-auto max-w-2xl px-4 py-16 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-amber-500/40 bg-amber-500/10 text-amber-300">
              <Wrench className="h-5 w-5" aria-hidden="true" />
            </div>
            <h1 className="mt-4 font-display text-2xl font-bold text-[#ECE5F2]">
              Temporarily Unavailable / Under Maintenance
            </h1>
            <p className="mt-2 text-sm text-[#9C92A6]">
              {tool.title} has been temporarily paused by an administrator.
            </p>
            <button
              type="button"
              onClick={() => navigate(`/${tool.category}`)}
              className="btn-tactile mt-6 h-10 rounded-lg border border-[#261F2E] bg-[#16121B] px-4 text-xs font-medium text-[#ECE5F2] hover:border-[#D4A5FF]/45"
            >
              Browse {tool.categoryLabel}
            </button>
          </div>
        );
      }

      const userPlan = account.user?.plan ?? 'FREE';
      if (flag.accessLevel === 'PAID' && userPlan === 'FREE' && !isAdminUser) {
        return (
          <div className="mx-auto max-w-2xl px-4 py-16 text-center">
            <div className="glass-mauve rounded-2xl p-8 sm:p-10 shadow-2xl">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-[#E288B8]/40 bg-[#E288B8]/12 text-[#F0A5D6]">
                <Lock className="h-5 w-5" aria-hidden="true" />
              </div>
              <span className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-[#E288B8]/35 bg-[#E288B8]/12 px-3 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#F0A5D6]">
                PRO · Paid Only
              </span>
              <h1 className="mt-3 font-display text-2xl font-bold text-[#ECE5F2]">
                Unlock {tool.title}
              </h1>
              <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-[#9C92A6]">
                This tool is restricted to paid workspace plans. Upgrade to Starter (₹49/mo), Pro (₹99/mo), or Business (₹299/mo) to run {tool.title}.
              </p>
              <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    if (!account.user) {
                      setSignInOpen(true);
                      notify('Sign in first to upgrade your plan and unlock PRO tools.');
                      return;
                    }
                    openUpgradeModal(`${tool.title} requires an active paid workspace plan.`);
                  }}
                  className="btn-mauve-primary h-11 rounded-full px-6 text-xs font-semibold"
                >
                  Upgrade to Unlock
                </button>
                {!account.user && (
                  <button
                    type="button"
                    onClick={() => setSignInOpen(true)}
                    className="btn-tactile h-11 rounded-full border border-[#261F2E] bg-[#0B0A0F] px-5 text-xs font-medium text-[#ECE5F2] hover:border-[#D4A5FF]/45"
                  >
                    Sign In (Paid Account)
                  </button>
                )}
              </div>
            </div>
          </div>
        );
      }

      if (tool.category === 'pdf-tools') {
        return (
          <Suspense fallback={<ViewFallback />}>
            <PdfToolView tool={tool} onNavigate={navigate} onNotify={notify} />
          </Suspense>
        );
      }
      if (tool.category === 'ai') {
        return (
          <Suspense fallback={<ViewFallback />}>
            <AiToolView
              tool={tool}
              onNavigate={navigate}
              onNotify={notify}
              creditsRemaining={account.user?.creditsRemaining}
              creditCostOverride={flag.creditCost}
              isSignedIn={Boolean(account.user)}
              isBanned={Boolean(account.user?.isBanned)}
              onRequireSignIn={() => setSignInOpen(true)}
              onRequireUpgrade={openUpgradeModal}
              onCreditsSynced={handleCreditsSynced}
              onRecordUsage={handleRecordUsage}
              onSaveDocument={(entry) => {
                void handleSaveDocument(entry);
              }}
            />
          </Suspense>
        );
      }
      if (tool.category === 'business') {
        return (
          <Suspense fallback={<ViewFallback />}>
            <BusinessToolView
              tool={tool}
              onNavigate={navigate}
              onNotify={notify}
              onSaveDocument={(entry) => {
                void handleSaveDocument(entry);
              }}
            />
          </Suspense>
        );
      }
      return (
        <Suspense fallback={<ViewFallback />}>
          <CreativeLabToolView tool={tool} onNavigate={navigate} onNotify={notify} />
        </Suspense>
      );
    }

    if (
      currentPath === '/about' ||
      currentPath === '/contact' ||
      currentPath === '/privacy' ||
      currentPath === '/terms'
    ) {
      return (
        <InfoPagesView
          path={currentPath}
          userEmail={account.user?.email ?? null}
          onNotify={notify}
          onNavigate={navigate}
          onSubmitTicket={handleSubmitTicket}
        />
      );
    }

    return (
      <HomeView
        onNavigate={navigate}
        onOpenSearch={openSearch}
        featureFlags={account.featureFlags}
      />
    );
  };

  const bannerText = account.systemConfig.announcementBanner.trim();
  const showBanner = Boolean(bannerText) && bannerDismissed !== bannerText;

  return (
    <div className="flex min-h-screen flex-col overflow-x-hidden bg-[#0B0A0F] text-[#ECE5F2]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-[#D4A5FF] focus:px-4 focus:py-2 focus:text-xs focus:font-semibold focus:text-[#0B0A0F]"
      >
        Skip to main content
      </a>

      {/* Global Announcement Banner (configured via /admin Security & Site Settings) */}
      {showBanner && (
        <div
          role="region"
          aria-label="Site announcement"
          className="border-b border-[#D4A5FF]/20 bg-[#1B1622] px-4 py-2 text-xs text-[#ECE5F2]"
        >
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2">
              <Megaphone className="h-3.5 w-3.5 shrink-0 text-[#D4A5FF]" aria-hidden="true" />
              <span className="leading-snug">{bannerText}</span>
            </div>
            <button
              type="button"
              onClick={() => setBannerDismissed(bannerText)}
              aria-label="Dismiss announcement"
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded text-[#9C92A6] hover:text-[#ECE5F2]"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      <Header
        currentPath={currentPath}
        onNavigate={navigate}
        onOpenSearch={() => openSearch('')}
        onOpenSignIn={() => setSignInOpen(true)}
        userEmail={account.user?.email ?? null}
        creditsRemaining={account.user?.creditsRemaining}
        isAdmin={account.user?.role === 'ADMIN'}
      />

      <main id="main-content" className="flex-1 min-w-0">
        <div
          key={currentPath}
          className={getToolByRoute(currentPath) ? 'animate-tool-enter' : 'animate-page-enter'}
        >
          {renderView()}
        </div>
      </main>

      <Footer
        onNavigate={navigate}
        onOpenSignIn={() => setSignInOpen(true)}
      />

      <CommandPalette
        open={commandOpen}
        initialQuery={commandQuery}
        onClose={() => setCommandOpen(false)}
        onSelectRoute={navigate}
        featureFlags={account.featureFlags}
      />

      <SignInModal
        open={signInOpen}
        onClose={() => setSignInOpen(false)}
        onSignedIn={handleSignedIn}
      />

      <UpgradeModal
        open={upgradeOpen}
        reason={upgradeReason}
        currentPlan={account.user?.plan ?? 'FREE'}
        userEmail={account.user?.email}
        userName={account.user?.name}
        onClose={() => setUpgradeOpen(false)}
        onPaymentSuccess={handlePaymentSuccess}
        onPaymentFailed={(msg) => notify(msg)}
      />

      {/* Lightweight Toast Notification */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="animate-modal-panel glass-mauve fixed bottom-4 left-4 right-4 z-50 mx-auto flex max-w-md items-center justify-between gap-3 rounded-xl border-[#D4A5FF]/35 px-4 py-3 text-xs text-[#ECE5F2] shadow-2xl sm:left-auto sm:right-6"
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <CheckCircle2
              className="h-4 w-4 shrink-0 text-[#D4A5FF]"
              aria-hidden="true"
            />
            <span className="leading-snug">{toastMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setToastMessage(null)}
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded text-[#9C92A6] hover:text-[#ECE5F2]"
            aria-label="Dismiss notification"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}
