'use client';

import { formatDate as fmtDate } from '@/lib/format';
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import PageHeader from '@/components/PageHeader';
import PlanBadge from '@/components/platform/PlanBadge';
import PlanDirectory from '@/components/platform/PlanDirectory';
import TenantActions from '@/components/platform/TenantActions';
import TenantMobileCards from '@/components/platform/TenantMobileCards';
import CancelPlanDialog, {
  type CancelPlanTarget,
} from '@/components/platform/CancelPlanDialog';
import { Skeleton } from '@/components/ui/skeleton';
import { usePlatformAuth } from '@/context/PlatformAuthContext';
import { getApiErrorMessage } from '@/lib/api-error';
import { cn } from '@/lib/utils';
import {
  COMP_PLAN_LABELS,
  type CompPlanKey,
  type CompRow,
  type PlatformOverview,
  type PlatformTenant,
  type AiUsageBreakdown,
  type RechargeAttempt,
  cancelSubscription,
  createTenant,
  deleteTenant,
  getAiUsage,
  getOverview,
  getRecharges,
  getTenants,
  grantComp,
  grantFreeCredits,
  listComps,
  reactivateTenant,
  revokeComp,
  suspendTenant,
} from '@/lib/platform';
import {
  AlertTriangle,
  ArrowUpDown,
  Ban,
  BarChart3,
  Building2,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clipboard,
  Clock3,
  Coins,
  CreditCard,
  Eye,
  EyeOff,
  Gift,
  KeyRound,
  LayoutDashboard,
  Loader2,
  LockKeyhole,
  LogOut,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  Tag,
  Users,
  X,
} from 'lucide-react';

type Tab = 'trials' | 'tenants' | 'ai' | 'recharges';
type TenantStatusFilter = 'all' | 'active' | 'suspended';
type TenantPlanFilter = 'all' | 'STRIPE' | 'TRIAL' | 'COMP' | 'NONE';
type TenantSort = 'name' | 'users' | 'credits' | 'ai' | 'joined';
type RechargeStatusFilter = 'all' | RechargeAttempt['status'];

const RECHARGE_FILTERS: { key: RechargeStatusFilter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'FAILED', label: 'Failed' },
  { key: 'SUCCEEDED', label: 'Succeeded' },
  { key: 'SKIPPED', label: 'Skipped' },
];

const EXPIRY_CHOICES = [
  { key: '7', label: '7 days' },
  { key: '15', label: '15 days' },
  { key: '30', label: '30 days' },
  { key: 'custom', label: 'Custom' },
  { key: 'lifetime', label: 'Lifetime' },
] as const;

type ExpiryChoice = (typeof EXPIRY_CHOICES)[number]['key'];

function formatDate(value: string | null) {
  if (!value) return '—';
  return fmtDate(value);
}

function usd(value: number) {
  return `$${value.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function StatCard({
  icon: Icon,
  label,
  value,
  hint,
}: {
  icon: typeof Building2;
  label: string;
  value: string | number;
  hint?: string;
}) {
  return (
    <div className="group rounded-xl border border-border bg-card p-4 shadow-sm transition hover:-translate-y-0.5 hover:border-primary/25 hover:shadow-md motion-reduce:transform-none">
      <div className="flex flex-wrap items-center gap-2 text-muted-foreground sm:gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary transition group-hover:bg-primary group-hover:text-primary-foreground">
          <Icon size={17} />
        </span>
        <span className="text-xs font-semibold uppercase tracking-[0.08em]">
          {label}
        </span>
      </div>
      <div className="mt-3 text-2xl font-bold tracking-tight text-foreground">
        {value}
      </div>
      {hint && <div className="mt-1 text-xs text-muted-foreground">{hint}</div>}
    </div>
  );
}

function SortButton({
  active,
  children,
  onClick,
}: {
  active: boolean;
  children: React.ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'inline-flex items-center gap-1.5 font-semibold transition hover:text-foreground',
        active && 'text-foreground',
      )}
    >
      {children}
      <ArrowUpDown className={cn('h-3 w-3', active && 'text-primary')} />
    </button>
  );
}

function SuperAdminContent() {
  const { admin } = usePlatformAuth();
  const [tab, setTab] = useState<Tab>('tenants');

  const [overview, setOverview] = useState<PlatformOverview | null>(null);
  const [comps, setComps] = useState<CompRow[]>([]);
  const [tenants, setTenants] = useState<PlatformTenant[]>([]);
  const [aiUsage, setAiUsage] = useState<AiUsageBreakdown | null>(null);
  const [recharges, setRecharges] = useState<RechargeAttempt[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [error, setError] = useState('');
  const [aiError, setAiError] = useState('');
  const [rechargeError, setRechargeError] = useState('');
  const [rechargeStatus, setRechargeStatus] =
    useState<RechargeStatusFilter>('all');
  const [giftJump, setGiftJump] = useState<{
    kind: 'plan' | 'credits';
    tenantId: string;
  } | null>(null);
  const planGiftRef = useRef<HTMLFormElement>(null);
  const creditGiftRef = useRef<HTMLFormElement>(null);

  // Grant form state.
  const [formTenantId, setFormTenantId] = useState('');
  const [formPlan, setFormPlan] = useState<CompPlanKey>('TRIAL');
  const [formExpiry, setFormExpiry] = useState<ExpiryChoice>('30');
  const [formCustomDays, setFormCustomDays] = useState(30);
  const [formReason, setFormReason] = useState('');
  const [granting, setGranting] = useState(false);
  const [formError, setFormError] = useState('');
  const [formNotice, setFormNotice] = useState('');
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [cancelingId, setCancelingId] = useState<string | null>(null);
  const [subscriptionError, setSubscriptionError] = useState('');
  const [subscriptionNotice, setSubscriptionNotice] = useState('');
  const [cancelTarget, setCancelTarget] = useState<CancelPlanTarget | null>(
    null,
  );
  const cancelReturnFocus = useRef<HTMLElement | null>(null);
  const [creditTenantId, setCreditTenantId] = useState('');
  const [creditAmount, setCreditAmount] = useState(1000);
  const [creditReason, setCreditReason] = useState('');
  const [grantingCredits, setGrantingCredits] = useState(false);
  const [creditError, setCreditError] = useState('');
  const [creditNotice, setCreditNotice] = useState('');

  // Tenant management state.
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState('');
  const [newOwnerEmail, setNewOwnerEmail] = useState('');
  const [newOwnerName, setNewOwnerName] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [creating, setCreating] = useState(false);
  const [tenantError, setTenantError] = useState('');
  const [tenantNotice, setTenantNotice] = useState('');
  const [busyTenantId, setBusyTenantId] = useState<string | null>(null);
  const [tenantQuery, setTenantQuery] = useState('');
  const [tenantStatus, setTenantStatus] = useState<TenantStatusFilter>('all');
  const [tenantPlan, setTenantPlan] = useState<TenantPlanFilter>('all');
  const [tenantSort, setTenantSort] = useState<TenantSort>('name');
  const [tenantPage, setTenantPage] = useState(1);
  const [tenantPageSize, setTenantPageSize] = useState(10);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [copiedTenantId, setCopiedTenantId] = useState<string | null>(null);
  const [suspendTarget, setSuspendTarget] = useState<PlatformTenant | null>(
    null,
  );
  const [suspendReason, setSuspendReason] = useState('');
  /** The tenant a delete confirmation is open for, plus the typed name. */
  const [deleteTarget, setDeleteTarget] = useState<PlatformTenant | null>(null);
  const [deleteConfirmName, setDeleteConfirmName] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      const [overviewR, compsR, tenantsR, aiR, rechargesR] = await Promise.all([
        getOverview(),
        listComps(),
        getTenants(),
        getAiUsage()
          .then((data) => ({ data, error: '' }))
          .catch((err) => ({
            data: null,
            error: getApiErrorMessage(err, 'AI usage is unavailable.'),
          })),
        getRecharges()
          .then((data) => ({ data, error: '' }))
          .catch((err) => ({
            data: [] as RechargeAttempt[],
            error: getApiErrorMessage(err, 'Recharge history is unavailable.'),
          })),
      ]);
      setOverview(overviewR);
      setComps(compsR);
      setTenants(tenantsR);
      setAiUsage(aiR.data);
      setAiError(aiR.error);
      setRecharges(rechargesR.data);
      setRechargeError(rechargesR.error);
      setLastUpdated(new Date());
    } catch (err) {
      setError(getApiErrorMessage(err, 'Unable to load platform data.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (tab !== 'trials' || !giftJump) return;
    const form =
      giftJump.kind === 'plan' ? planGiftRef.current : creditGiftRef.current;
    form?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    form?.querySelector('select')?.focus({ preventScroll: true });
  }, [tab, giftJump]);

  const activeComps = useMemo(() => comps.filter((c) => c.active), [comps]);
  const otherSubscriptions = useMemo(
    () => tenants.filter((tenant) => tenant.plan === 'STRIPE'),
    [tenants],
  );
  // Grants waiting on a paid plan to run out. Listed apart from the active
  // ones, because "has free access" and "will have free access" are different
  // answers to the only question this screen is asked.
  const scheduledComps = useMemo(
    () => comps.filter((c) => c.scheduled && !c.active),
    [comps],
  );
  const suspendedCount = tenants.filter((tenant) => !tenant.isActive).length;
  const failedRechargeCount = recharges.filter(
    (attempt) => attempt.status === 'FAILED',
  ).length;
  const filteredRecharges = recharges.filter(
    (attempt) => rechargeStatus === 'all' || attempt.status === rechargeStatus,
  );
  const reviewCount =
    suspendedCount + scheduledComps.length + failedRechargeCount;

  const openGift = (tenant: PlatformTenant, kind: 'plan' | 'credits') => {
    if (kind === 'plan') setFormTenantId(tenant.tenantId);
    else setCreditTenantId(tenant.tenantId);
    setGiftJump({ kind, tenantId: tenant.tenantId });
    setTab('trials');
  };

  const filteredTenants = useMemo(() => {
    const query = tenantQuery.trim().toLowerCase();
    const rows = tenants.filter((tenant) => {
      const matchesQuery =
        !query ||
        tenant.name.toLowerCase().includes(query) ||
        tenant.email?.toLowerCase().includes(query) ||
        tenant.slug.toLowerCase().includes(query) ||
        tenant.tenantId.toLowerCase().includes(query);
      const matchesStatus =
        tenantStatus === 'all' ||
        (tenantStatus === 'active' ? tenant.isActive : !tenant.isActive);
      const matchesPlan = tenantPlan === 'all' || tenant.plan === tenantPlan;
      return matchesQuery && matchesStatus && matchesPlan;
    });

    return [...rows].sort((a, b) => {
      switch (tenantSort) {
        case 'users':
          return b.userCount - a.userCount;
        case 'credits':
          return b.creditBalance - a.creditBalance;
        case 'ai':
          return b.aiCostUsd30d - a.aiCostUsd30d;
        case 'joined':
          return (
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
          );
        default:
          return a.name.localeCompare(b.name);
      }
    });
  }, [tenantPlan, tenantQuery, tenantSort, tenantStatus, tenants]);

  const pageCount = Math.max(
    1,
    Math.ceil(filteredTenants.length / tenantPageSize),
  );
  const currentPage = Math.min(tenantPage, pageCount);
  const pageStart = (currentPage - 1) * tenantPageSize;
  const pagedTenants = filteredTenants.slice(
    pageStart,
    pageStart + tenantPageSize,
  );
  const planRecipient = tenants.find(
    (tenant) => tenant.tenantId === formTenantId,
  );
  const creditRecipient = tenants.find(
    (tenant) => tenant.tenantId === creditTenantId,
  );
  const grantDays =
    formExpiry === 'lifetime'
      ? null
      : formExpiry === 'custom'
        ? formCustomDays
        : Number(formExpiry);
  const grantWillQueue =
    !!planRecipient &&
    planRecipient.plan === 'STRIPE' &&
    planRecipient.hasProviderSubscription &&
    (!planRecipient.currentPeriodEnd ||
      new Date(planRecipient.currentPeriodEnd).getTime() >
        (lastUpdated?.getTime() ?? 0));

  const passwordScore = useMemo(() => {
    if (!newPassword) return 0;
    return [
      newPassword.length >= 12,
      /[a-z]/.test(newPassword) && /[A-Z]/.test(newPassword),
      /\d/.test(newPassword),
      /[^A-Za-z0-9]/.test(newPassword),
    ].filter(Boolean).length;
  }, [newPassword]);

  const refresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const copyTenantId = async (tenantId: string) => {
    try {
      await navigator.clipboard.writeText(tenantId);
      setCopiedTenantId(tenantId);
      window.setTimeout(() => setCopiedTenantId(null), 1600);
    } catch {
      setTenantError(`Could not copy automatically. Tenant ID: ${tenantId}`);
    }
  };

  const submitGrant = async (event: React.FormEvent) => {
    event.preventDefault();
    setFormError('');
    setFormNotice('');

    if (!formTenantId) {
      setFormError('Choose a tenant to grant access to.');
      return;
    }
    if (formReason.trim().length < 3) {
      setFormError('Give a reason for the access (at least 3 characters).');
      return;
    }

    let expiresInDays: number | undefined;
    if (formExpiry === 'lifetime') {
      expiresInDays = undefined;
    } else if (formExpiry === 'custom') {
      if (
        !Number.isInteger(formCustomDays) ||
        formCustomDays < 1 ||
        formCustomDays > 3650
      ) {
        setFormError('Enter 1 to 3,650 whole days for custom access.');
        return;
      }
      expiresInDays = formCustomDays;
    } else {
      expiresInDays = Number(formExpiry);
    }

    setGranting(true);
    try {
      const result = await grantComp({
        tenantId: formTenantId,
        package: formPlan,
        expiresInDays,
        reason: formReason.trim(),
      });
      const tenantName =
        tenants.find((t) => t.tenantId === formTenantId)?.name ?? formTenantId;
      setFormNotice(
        result.scheduled
          ? `${tenantName} is inside a paid period, so ${COMP_PLAN_LABELS[formPlan]} ` +
              `is queued and starts ${
                result.startsAt
                  ? `on ${formatDate(result.startsAt)}`
                  : 'when their paid plan ends'
              }. Their paid plan is untouched until then.`
          : `${COMP_PLAN_LABELS[formPlan]} granted to ${tenantName}.`,
      );
      setFormReason('');
      await load();
    } catch (err) {
      setFormError(getApiErrorMessage(err, 'Could not grant access.'));
    } finally {
      setGranting(false);
    }
  };

  const submitCreditGrant = async (event: React.FormEvent) => {
    event.preventDefault();
    setCreditError('');
    setCreditNotice('');
    if (!creditTenantId) {
      setCreditError('Choose a tenant.');
      return;
    }
    if (
      !Number.isInteger(creditAmount) ||
      creditAmount < 1 ||
      creditAmount > 100_000
    ) {
      setCreditError('Enter 1 to 100,000 whole credits.');
      return;
    }
    if (creditReason.trim().length < 3) {
      setCreditError('Give a reason of at least 3 characters.');
      return;
    }
    setGrantingCredits(true);
    try {
      const result = await grantFreeCredits({
        tenantId: creditTenantId,
        amount: creditAmount,
        reason: creditReason.trim(),
      });
      const name =
        tenants.find((t) => t.tenantId === creditTenantId)?.name ??
        creditTenantId;
      setCreditNotice(
        `${creditAmount.toLocaleString()} credits granted to ${name}. Balance: ${result.balance.toLocaleString()}.`,
      );
      setCreditReason('');
      await load();
    } catch (err) {
      setCreditError(getApiErrorMessage(err, 'Could not grant credits.'));
    } finally {
      setGrantingCredits(false);
    }
  };

  const openCancellation = (
    target: CancelPlanTarget,
    returnFocusTo?: HTMLElement | null,
  ) => {
    cancelReturnFocus.current =
      returnFocusTo ?? (document.activeElement as HTMLElement);
    setSubscriptionError('');
    setSubscriptionNotice('');
    setCancelTarget(target);
  };

  const openSuspend = (tenant: PlatformTenant) => {
    setSuspendTarget(tenant);
    setSuspendReason('');
    setTenantError('');
    setTenantNotice('');
  };

  const openDelete = (tenant: PlatformTenant) => {
    setDeleteTarget(tenant);
    setDeleteConfirmName('');
    setTenantError('');
    setTenantNotice('');
  };

  const revoke = async (row: CompRow) => {
    setRevokingId(row.tenantId);
    setSubscriptionError('');
    try {
      await revokeComp({
        tenantId: row.tenantId,
        reason: 'Revoked from super-admin',
      });
      setCancelTarget(null);
      setSubscriptionNotice(
        `${row.scheduled ? 'Queued free plan' : 'Free access'} cancelled for ${row.tenantName ?? row.tenantId}. Company data and credits have been kept.`,
      );
      await load();
    } catch (err) {
      setSubscriptionError(getApiErrorMessage(err, 'Could not revoke access.'));
    } finally {
      setRevokingId(null);
    }
  };

  const cancelTenantSubscription = async (tenant: PlatformTenant) => {
    setCancelingId(tenant.tenantId);
    setSubscriptionError('');
    setSubscriptionNotice('');
    try {
      await cancelSubscription({
        tenantId: tenant.tenantId,
        confirmName: tenant.name,
      });
      setCancelTarget(null);
      setSubscriptionNotice(
        `Subscription cancelled for ${tenant.name}. Company data and credits have been kept.`,
      );
      await load();
    } catch (err) {
      setSubscriptionError(
        getApiErrorMessage(err, 'Could not cancel the subscription.'),
      );
    } finally {
      setCancelingId(null);
    }
  };

  const submitCreateTenant = async (event: React.FormEvent) => {
    event.preventDefault();
    setTenantError('');
    setTenantNotice('');

    if (newName.trim().length < 2) {
      setTenantError('Enter the tenant/company name.');
      return;
    }
    // Mirrors the server's floor (CreateTenantDto). Checked here only so the
    // operator finds out before the round trip, never instead of it.
    if (newPassword.length < 12) {
      setTenantError('The owner password must be at least 12 characters.');
      return;
    }

    setCreating(true);
    try {
      const created = await createTenant({
        name: newName.trim(),
        ownerEmail: newOwnerEmail.trim(),
        ownerName: newOwnerName.trim() || undefined,
        ownerPassword: newPassword,
      });
      setTenantNotice(
        `Created ${created.name}. The owner signs in at /login as ${created.ownerEmail}.`,
      );
      setNewName('');
      setNewOwnerEmail('');
      setNewOwnerName('');
      setNewPassword('');
      setShowCreate(false);
      await load();
    } catch (err) {
      setTenantError(getApiErrorMessage(err, 'Could not create the tenant.'));
    } finally {
      setCreating(false);
    }
  };

  const confirmSuspendChange = async () => {
    if (!suspendTarget) return;
    const tenant = suspendTarget;
    setTenantError('');
    setTenantNotice('');
    setBusyTenantId(tenant.tenantId);
    try {
      if (tenant.isActive) {
        await suspendTenant({
          tenantId: tenant.tenantId,
          reason: suspendReason.trim() || undefined,
        });
        setTenantNotice(`${tenant.name} is suspended and cannot sign in.`);
      } else {
        await reactivateTenant(tenant.tenantId);
        setTenantNotice(`${tenant.name} can sign in again.`);
      }
      setSuspendTarget(null);
      setSuspendReason('');
      await load();
    } catch (err) {
      setTenantError(getApiErrorMessage(err, 'Could not update the tenant.'));
    } finally {
      setBusyTenantId(null);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setTenantError('');
    setTenantNotice('');
    setBusyTenantId(deleteTarget.tenantId);
    try {
      const result = await deleteTenant({
        tenantId: deleteTarget.tenantId,
        confirmName: deleteConfirmName.trim(),
      });
      setTenantNotice(`${result.name} and all of its data have been deleted.`);
      setDeleteTarget(null);
      setDeleteConfirmName('');
      await load();
    } catch (err) {
      setTenantError(getApiErrorMessage(err, 'Could not delete the tenant.'));
    } finally {
      setBusyTenantId(null);
    }
  };

  if (loading) {
    return (
      <div
        role="status"
        aria-label="Loading platform data"
        className="space-y-5"
      >
        <span className="sr-only">Loading platform data. Please wait.</span>
        <Skeleton className="h-10 w-56" />
        <Skeleton className="h-16 w-full" />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
          {Array.from({ length: 6 }, (_, index) => (
            <Skeleton key={index} className="h-28" />
          ))}
        </div>
        <Skeleton className="h-14 w-full" />
        <Skeleton className="h-80 w-full" />
      </div>
    );
  }

  if (error && !lastUpdated) {
    return (
      <div className="space-y-5">
        <PageHeader title="Platform overview" icon={ShieldCheck} />
        <div
          role="alert"
          className="rounded-xl border border-error/30 bg-error-wash p-5"
        >
          <h2 className="font-semibold">Platform data could not be loaded</h2>
          <p className="mt-2 text-sm">{error}</p>
          <button
            type="button"
            disabled={refreshing}
            onClick={() => void refresh()}
            className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-lg border border-error/30 px-4 text-sm font-semibold disabled:opacity-60"
          >
            <RefreshCw
              className={cn('h-4 w-4', refreshing && 'animate-spin')}
            />
            {refreshing ? 'Retrying…' : 'Retry loading platform data'}
          </button>
        </div>
      </div>
    );
  }

  const tabs = [
    {
      key: 'tenants' as const,
      label: 'Tenants',
      icon: Building2,
      count: tenants.length,
    },
    {
      key: 'trials' as const,
      label: 'Plans & trials',
      icon: Gift,
      count:
        activeComps.length + scheduledComps.length + otherSubscriptions.length,
    },
    {
      key: 'ai' as const,
      label: 'AI usage',
      icon: Sparkles,
      count: aiUsage?.byFeature.length ?? 0,
    },
    {
      key: 'recharges' as const,
      label: 'Recharges',
      icon: CreditCard,
      count: recharges.length,
    },
  ];

  return (
    <>
      <PageHeader
        title="Platform overview"
        description="Monitor tenant health, access, usage and billing activity from one secure workspace."
        icon={ShieldCheck}
      />

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3 shadow-sm">
        <div className="flex items-center gap-3">
          <span
            className={cn(
              'flex h-9 w-9 items-center justify-center rounded-lg',
              error || aiError || rechargeError
                ? 'bg-amber-500/10 text-amber-600'
                : 'bg-emerald-500/10 text-emerald-600',
            )}
          >
            {error || aiError || rechargeError ? (
              <AlertTriangle className="h-4 w-4" />
            ) : (
              <CheckCircle2 className="h-4 w-4" />
            )}
          </span>
          <div>
            <div className="text-sm font-semibold text-foreground">
              {error || aiError || rechargeError
                ? 'Some data is unavailable'
                : refreshing
                  ? 'Refreshing platform data'
                  : 'Platform data loaded'}
            </div>
            <div className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
              <span>
                {lastUpdated
                  ? `Updated ${lastUpdated.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
                  : 'Waiting for first sync'}
              </span>
              <span aria-hidden="true">·</span>
              <span>{admin?.email}</span>
            </div>
          </div>
        </div>
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto [&>a]:min-h-11 [&>button]:min-h-11">
          <button
            type="button"
            onClick={() => void refresh()}
            disabled={refreshing}
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-border px-3 text-xs font-semibold text-muted-foreground transition hover:bg-muted hover:text-foreground disabled:cursor-not-allowed disabled:opacity-60"
          >
            <RefreshCw
              className={cn('h-3.5 w-3.5', refreshing && 'animate-spin')}
            />
            {refreshing ? 'Refreshing' : 'Refresh'}
          </button>
          <Link
            href="/super-admin/analytics"
            className="inline-flex h-9 items-center gap-2 rounded-lg bg-foreground px-3 text-xs font-semibold text-background transition hover:opacity-90"
          >
            <BarChart3 className="h-3.5 w-3.5" />
            Analytics
          </Link>
          <Link
            href="/super-admin/sales"
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-border px-3 text-xs font-semibold text-foreground transition hover:bg-muted"
          >
            <Tag className="h-3.5 w-3.5" /> Sales & offers
          </Link>
        </div>
      </div>

      {error && (
        <div
          className="mb-4 flex flex-wrap items-center gap-2 rounded-lg border border-error/30 bg-error-wash p-3 text-sm text-error"
          role="alert"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span className="flex-1">
            {error} Showing the last successfully loaded data.
          </span>
          <button
            type="button"
            onClick={() => void refresh()}
            disabled={refreshing}
            className="rounded-lg border border-error/30 px-3 py-1.5 text-xs font-semibold hover:bg-error/10 disabled:opacity-60"
          >
            Retry
          </button>
        </div>
      )}

      {overview && (
        <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
          <StatCard icon={Building2} label="Tenants" value={overview.tenants} />
          <StatCard
            icon={ShieldCheck}
            label="Paying"
            value={overview.subscriptions.paying}
          />
          <StatCard
            icon={Gift}
            label="Free plans"
            value={
              overview.subscriptions.trial + overview.subscriptions.compedPaid
            }
            hint={`${overview.subscriptions.trial} trial · ${overview.subscriptions.compedPaid} comped`}
          />
          <StatCard
            icon={Ban}
            label="Suspended"
            value={suspendedCount}
            hint="Accounts with access paused"
          />
          <StatCard
            icon={Coins}
            label="Credits out"
            value={overview.creditsOutstanding.toLocaleString()}
            hint="Unspent across all tenants"
          />
          <StatCard
            icon={Sparkles}
            label="AI cost 30d"
            value={usd(overview.ai.costUsd)}
            hint={`${overview.ai.calls.toLocaleString()} calls`}
          />
        </div>
      )}

      {!error && lastUpdated && (
        <div className="mb-6 rounded-xl border border-border bg-card p-4 shadow-sm">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            {reviewCount > 0 || rechargeError ? (
              <AlertTriangle className="h-4 w-4 text-amber-600" />
            ) : (
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            )}
            <h2 className="text-sm font-semibold text-foreground">
              {reviewCount > 0 || rechargeError
                ? 'Review queue'
                : 'Nothing needs review'}
            </h2>
            <span className="text-xs text-muted-foreground">
              {reviewCount > 0 || rechargeError
                ? 'Recent items worth a look'
                : 'No suspended accounts, queued gifts or failed recent top-ups'}
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {suspendedCount > 0 && (
              <button
                type="button"
                onClick={() => {
                  setTenantStatus('suspended');
                  setTab('tenants');
                }}
                className="rounded-lg border border-border px-3 py-2 text-xs font-medium text-foreground transition hover:border-primary/40 hover:bg-primary/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
              >
                {suspendedCount} suspended account
                {suspendedCount === 1 ? '' : 's'}
              </button>
            )}
            {scheduledComps.length > 0 && (
              <button
                type="button"
                onClick={() => setTab('trials')}
                className="rounded-lg border border-border px-3 py-2 text-xs font-medium text-foreground transition hover:border-primary/40 hover:bg-primary/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
              >
                {scheduledComps.length} queued plan gift
                {scheduledComps.length === 1 ? '' : 's'}
              </button>
            )}
            {(failedRechargeCount > 0 || rechargeError) && (
              <button
                type="button"
                onClick={() => {
                  setRechargeStatus('FAILED');
                  setTab('recharges');
                }}
                className="rounded-lg border border-border px-3 py-2 text-xs font-medium text-foreground transition hover:border-primary/40 hover:bg-primary/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
              >
                {rechargeError
                  ? 'Recharge data unavailable'
                  : `${failedRechargeCount} failed top-up${failedRechargeCount === 1 ? '' : 's'}`}
              </button>
            )}
          </div>
        </div>
      )}

      <div
        role="tablist"
        aria-label="Platform administration sections"
        className="mb-5 grid grid-cols-2 gap-2 rounded-xl border border-border bg-muted/45 p-1.5 lg:grid-cols-4"
      >
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            id={`platform-tab-${t.key}`}
            aria-controls={`platform-panel-${t.key}`}
            aria-selected={tab === t.key}
            tabIndex={tab === t.key ? 0 : -1}
            onClick={() => setTab(t.key)}
            onKeyDown={(event) => {
              if (
                !['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(event.key)
              )
                return;
              event.preventDefault();
              const index = tabs.findIndex((item) => item.key === t.key);
              const next =
                event.key === 'Home'
                  ? 0
                  : event.key === 'End'
                    ? tabs.length - 1
                    : (index +
                        (event.key === 'ArrowRight' ? 1 : -1) +
                        tabs.length) %
                      tabs.length;
              setTab(tabs[next].key);
              document
                .getElementById(`platform-tab-${tabs[next].key}`)
                ?.focus();
            }}
            className={cn(
              'flex min-h-11 items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm font-semibold transition',
              tab === t.key
                ? 'bg-card text-foreground shadow-sm ring-1 ring-border'
                : 'text-muted-foreground hover:bg-card/60 hover:text-foreground',
            )}
          >
            <span className="flex items-center gap-2">
              <t.icon
                className={cn('h-4 w-4', tab === t.key && 'text-primary')}
              />
              {t.label}
            </span>
            <span className="rounded-full bg-muted px-2 py-0.5 text-xs tabular-nums text-muted-foreground">
              {t.count}
            </span>
          </button>
        ))}
      </div>

      {(tab === 'trials' || tab === 'tenants') && subscriptionNotice && (
        <p
          role="status"
          className="mb-4 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-600"
        >
          {subscriptionNotice}
        </p>
      )}
      {(tab === 'trials' || tab === 'tenants') &&
        subscriptionError &&
        !cancelTarget && (
          <p
            role="alert"
            className="mb-4 rounded-lg border border-error/30 bg-error-wash p-3 text-sm text-error"
          >
            {subscriptionError}
          </p>
        )}

      <CancelPlanDialog
        target={cancelTarget}
        busy={cancelingId !== null || revokingId !== null}
        error={subscriptionError}
        onClose={() => setCancelTarget(null)}
        onReturnFocus={() => {
          const focusTarget = cancelReturnFocus.current;
          if (focusTarget?.isConnected) focusTarget.focus();
          else document.getElementById(`platform-tab-${tab}`)?.focus();
        }}
        onConfirm={() => {
          if (!cancelTarget || cancelingId !== null || revokingId !== null)
            return;
          if (cancelTarget.kind === 'free') void revoke(cancelTarget.comp);
          else void cancelTenantSubscription(cancelTarget.tenant);
        }}
      />

      {tab === 'trials' && (
        <div
          role="tabpanel"
          id="platform-panel-trials"
          aria-labelledby="platform-tab-trials"
          tabIndex={0}
          className="grid min-w-0 gap-6 lg:grid-cols-[minmax(0,360px)_1fr]"
        >
          {/* Grant form */}
          <form
            ref={planGiftRef}
            onSubmit={submitGrant}
            className="h-fit rounded-xl border border-border bg-card p-5 lg:col-start-1 lg:row-start-1"
          >
            <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <Gift size={16} className="text-primary" /> Grant free access
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              The Trial plan unlocks every feature except AI. Credits can be
              granted separately below.
            </p>

            {formNotice && (
              <div className="mt-3 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-2.5 text-xs text-emerald-600">
                {formNotice}
              </div>
            )}
            {formError && (
              <div className="mt-3 rounded-lg border border-error/30 bg-error-wash p-2.5 text-xs text-error">
                {formError}
              </div>
            )}

            <label className="mt-4 block text-xs font-medium text-muted-foreground">
              Tenant
              <select
                value={formTenantId}
                onChange={(e) => setFormTenantId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground"
              >
                <option value="">Select a tenant…</option>
                {tenants.map((t) => (
                  <option key={t.tenantId} value={t.tenantId}>
                    {t.name}
                    {t.planName
                      ? ` (${t.planName.replace(/^AegisLead\s+/, '')})`
                      : ''}
                  </option>
                ))}
              </select>
            </label>

            <label className="mt-3 block text-xs font-medium text-muted-foreground">
              Plan
              <select
                value={formPlan}
                onChange={(e) => setFormPlan(e.target.value as CompPlanKey)}
                className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground"
              >
                {(Object.keys(COMP_PLAN_LABELS) as CompPlanKey[]).map((key) => (
                  <option key={key} value={key}>
                    {COMP_PLAN_LABELS[key]}
                    {key === 'TRIAL' ? ' — no AI' : ''}
                  </option>
                ))}
              </select>
            </label>

            <div className="mt-3 text-xs font-medium text-muted-foreground">
              Duration
              <div className="mt-1 flex flex-wrap gap-1.5">
                {EXPIRY_CHOICES.map((choice) => (
                  <button
                    key={choice.key}
                    type="button"
                    onClick={() => setFormExpiry(choice.key)}
                    aria-pressed={formExpiry === choice.key}
                    className={cn(
                      'rounded-lg border px-2.5 py-1.5 text-xs font-medium transition',
                      formExpiry === choice.key
                        ? 'border-primary bg-primary/10 text-primary'
                        : 'border-border text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {choice.label}
                  </button>
                ))}
              </div>
            </div>

            {formExpiry === 'custom' && (
              <label className="mt-3 block text-xs font-medium text-muted-foreground">
                Custom days
                <input
                  type="number"
                  min={1}
                  max={3650}
                  value={formCustomDays}
                  onChange={(e) => setFormCustomDays(Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground"
                />
              </label>
            )}

            <label className="mt-3 block text-xs font-medium text-muted-foreground">
              Reason
              <input
                type="text"
                value={formReason}
                required
                minLength={3}
                maxLength={500}
                onChange={(e) => setFormReason(e.target.value)}
                placeholder="e.g. Pilot customer, agreed 30-day trial"
                className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground"
              />
            </label>

            {planRecipient && (
              <div
                className="mt-4 space-y-2 rounded-lg border border-primary/20 bg-primary/5 p-3 text-xs leading-5"
                aria-label="Plan grant preview"
              >
                <p className="break-words font-semibold">
                  {COMP_PLAN_LABELS[formPlan]} for {planRecipient.name}
                </p>
                <p>
                  {grantDays === null
                    ? 'Lifetime access, with no expiry.'
                    : Number.isInteger(grantDays) &&
                        grantDays >= 1 &&
                        grantDays <= 3650
                      ? `${grantDays} days of access${grantWillQueue ? ', counted from activation' : `, estimated until ${formatDate(new Date((lastUpdated?.getTime() ?? 0) + grantDays * 86400000).toISOString())}`}.`
                      : 'Enter 1 to 3,650 whole days.'}
                </p>
                <p>
                  {formPlan === 'TRIAL'
                    ? 'AI features are excluded from this plan.'
                    : 'Includes AI access. Credits are granted separately.'}
                </p>
                <p
                  className={
                    grantWillQueue
                      ? 'font-medium text-amber-800'
                      : 'text-muted-foreground'
                  }
                >
                  {grantWillQueue
                    ? 'This free plan will queue behind the paid subscription. The paid plan keeps running until it ends.'
                    : planRecipient.plan !== 'NONE'
                      ? `This replaces the current ${planRecipient.planName ?? 'plan'} immediately.`
                      : 'Access starts immediately after the grant is saved.'}
                </p>
              </div>
            )}
            <button
              type="submit"
              disabled={granting}
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition hover:opacity-90 disabled:opacity-60"
            >
              {granting && <Loader2 className="h-4 w-4 animate-spin" />}
              {granting ? 'Granting access…' : 'Grant access'}
            </button>
          </form>

          <form
            ref={creditGiftRef}
            onSubmit={submitCreditGrant}
            className="rounded-xl border border-border bg-card p-5 lg:col-start-1 lg:row-start-2"
          >
            <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <Coins size={16} className="text-primary" /> Grant free AI credits
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Add credits for AI work and prospect searches. This does not
              change the tenant&apos;s plan or AI access.
            </p>
            {creditNotice && (
              <div className="mt-3 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-2.5 text-xs text-emerald-600">
                {creditNotice}
              </div>
            )}
            {creditError && (
              <div className="mt-3 rounded-lg border border-error/30 bg-error-wash p-2.5 text-xs text-error">
                {creditError}
              </div>
            )}
            <label className="mt-4 block text-xs font-medium text-muted-foreground">
              Tenant
              <select
                value={creditTenantId}
                onChange={(e) => setCreditTenantId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground"
              >
                <option value="">Select a tenant…</option>
                {tenants.map((tenant) => (
                  <option key={tenant.tenantId} value={tenant.tenantId}>
                    {tenant.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="mt-3 block text-xs font-medium text-muted-foreground">
              Credits
              <input
                type="number"
                min={1}
                max={100000}
                step={1}
                value={creditAmount}
                onChange={(e) => setCreditAmount(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground"
              />
            </label>
            <div
              className="mt-2 flex flex-wrap gap-2"
              aria-label="Quick credit amounts"
            >
              {[1000, 5000, 10000].map((amount) => (
                <button
                  key={amount}
                  type="button"
                  aria-pressed={creditAmount === amount}
                  onClick={() => setCreditAmount(amount)}
                  className={cn(
                    'min-h-10 rounded-lg border px-3 text-xs font-medium',
                    creditAmount === amount
                      ? 'border-primary/30 bg-primary/10 text-primary'
                      : 'border-border text-muted-foreground hover:bg-muted',
                  )}
                >
                  +{amount.toLocaleString()}
                </button>
              ))}
            </div>
            {creditRecipient && (
              <div
                aria-label="Credit grant preview"
                className="mt-3 rounded-lg border border-primary/20 bg-primary/5 p-3 text-xs leading-5"
              >
                <p className="break-words font-semibold">
                  {creditRecipient.name}
                </p>
                <p>
                  Current balance:{' '}
                  {creditRecipient.creditBalance.toLocaleString()} credits
                </p>
                <p className="font-semibold">
                  {Number.isInteger(creditAmount) &&
                  creditAmount > 0 &&
                  creditAmount <= 100000
                    ? `After grant: ${(creditRecipient.creditBalance + creditAmount).toLocaleString()} credits`
                    : 'Enter 1 to 100,000 whole credits.'}
                </p>
              </div>
            )}
            <label className="mt-3 block text-xs font-medium text-muted-foreground">
              Reason
              <input
                type="text"
                maxLength={500}
                value={creditReason}
                required
                minLength={3}
                onChange={(e) => setCreditReason(e.target.value)}
                placeholder="e.g. Pilot customer credit gift"
                className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground"
              />
            </label>
            <button
              type="submit"
              disabled={grantingCredits}
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition hover:opacity-90 disabled:opacity-60"
            >
              {grantingCredits && <Loader2 className="h-4 w-4 animate-spin" />}
              {grantingCredits ? 'Granting credits…' : 'Grant credits'}
            </button>
          </form>

          <PlanDirectory
            tenants={tenants}
            comps={comps}
            busy={cancelingId !== null || revokingId !== null}
            onCancel={(tenant) =>
              openCancellation({ kind: 'subscription', tenant })
            }
            onRevoke={(comp) => openCancellation({ kind: 'free', comp })}
          />
        </div>
      )}

      {tab === 'tenants' && (
        <div
          role="tabpanel"
          id="platform-panel-tenants"
          aria-labelledby="platform-tab-tenants"
          tabIndex={0}
          className="min-w-0 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-foreground">
                Tenant directory
              </h2>
              <div className="mt-0.5 text-sm text-muted-foreground">
                {tenants.length} total ·{' '}
                {tenants.filter((t) => t.isActive).length} active ·{' '}
                {tenants.filter((t) => !t.isActive).length} suspended
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setShowCreate((open) => !open);
                setTenantError('');
                setTenantNotice('');
              }}
              className="flex h-10 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground shadow-sm transition hover:brightness-95"
            >
              {showCreate ? (
                <X className="h-4 w-4" />
              ) : (
                <Plus className="h-4 w-4" />
              )}
              {showCreate ? 'Close form' : 'Add tenant'}
            </button>
          </div>

          {tenantNotice && (
            <p className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-600">
              {tenantNotice}
            </p>
          )}
          {tenantError && !deleteTarget && !suspendTarget && (
            <p
              role="alert"
              className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
            >
              {tenantError}
            </p>
          )}

          {showCreate && (
            <form
              onSubmit={submitCreateTenant}
              className="grid gap-4 rounded-xl border border-primary/20 bg-card p-5 shadow-sm sm:grid-cols-2"
            >
              <div className="flex items-start gap-3 border-b border-border pb-4 sm:col-span-2">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <Building2 className="h-4 w-4" />
                </span>
                <div>
                  <h3 className="text-sm font-semibold text-foreground">
                    Create a tenant account
                  </h3>
                  <p className="mt-0.5 text-xs leading-5 text-muted-foreground">
                    Creates the company and its first owner. The owner receives
                    full rights only inside their tenant and never gains access
                    to this console.
                  </p>
                </div>
              </div>
              <div>
                <label
                  htmlFor="new-tenant-name"
                  className="mb-1.5 block text-sm font-medium text-foreground"
                >
                  Company name
                </label>
                <input
                  id="new-tenant-name"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  required
                  autoFocus
                  placeholder="Acme Security"
                  className="h-10 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/10"
                />
              </div>
              <div>
                <label
                  htmlFor="new-owner-name"
                  className="mb-1.5 block text-sm font-medium text-foreground"
                >
                  Owner name{' '}
                  <span className="text-muted-foreground/60">(optional)</span>
                </label>
                <input
                  id="new-owner-name"
                  value={newOwnerName}
                  onChange={(e) => setNewOwnerName(e.target.value)}
                  placeholder="Jordan Lee"
                  className="h-10 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/10"
                />
              </div>
              <div>
                <label
                  htmlFor="new-owner-email"
                  className="mb-1.5 block text-sm font-medium text-foreground"
                >
                  Owner email
                </label>
                <input
                  id="new-owner-email"
                  type="email"
                  value={newOwnerEmail}
                  onChange={(e) => setNewOwnerEmail(e.target.value)}
                  required
                  placeholder="owner@company.com"
                  className="h-10 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/10"
                />
              </div>
              <div>
                <label
                  htmlFor="new-owner-password"
                  className="mb-1.5 block text-sm font-medium text-foreground"
                >
                  Owner password{' '}
                  <span className="text-muted-foreground/60">
                    (min 12 chars)
                  </span>
                </label>
                <div className="relative">
                  <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <input
                    id="new-owner-password"
                    type={showNewPassword ? 'text' : 'password'}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    required
                    minLength={12}
                    autoComplete="new-password"
                    className="h-10 w-full rounded-lg border border-border bg-background pl-9 pr-10 text-sm text-foreground outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword((visible) => !visible)}
                    aria-label={
                      showNewPassword ? 'Hide password' : 'Show password'
                    }
                    className="absolute right-1 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground transition hover:bg-muted hover:text-foreground"
                  >
                    {showNewPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
                <div className="mt-2 flex items-center gap-2">
                  <div className="grid flex-1 grid-cols-4 gap-1">
                    {[1, 2, 3, 4].map((level) => (
                      <span
                        key={level}
                        className={cn(
                          'h-1 rounded-full bg-muted',
                          passwordScore >= level &&
                            (passwordScore < 3
                              ? 'bg-amber-500'
                              : passwordScore === 3
                                ? 'bg-sky-500'
                                : 'bg-emerald-500'),
                        )}
                      />
                    ))}
                  </div>
                  <span className="text-xs font-medium text-muted-foreground">
                    {newPassword
                      ? ['Weak', 'Weak', 'Fair', 'Good', 'Strong'][
                          passwordScore
                        ]
                      : '12+ characters'}
                  </span>
                </div>
              </div>
              <div className="flex items-center justify-end gap-2 border-t border-border pt-4 sm:col-span-2">
                <button
                  type="submit"
                  disabled={creating}
                  className="order-2 flex h-10 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground transition hover:brightness-95 disabled:opacity-60"
                >
                  {creating && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Create tenant
                </button>
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="h-10 rounded-lg border border-border px-4 text-sm font-medium text-muted-foreground transition hover:bg-muted hover:text-foreground"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}

          <div className="grid gap-3 rounded-xl border border-border bg-card p-3 shadow-sm lg:grid-cols-[minmax(260px,1fr)_auto_auto_auto]">
            <label className="relative">
              <span className="sr-only">Search tenants</span>
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <input
                type="search"
                value={tenantQuery}
                onChange={(event) => {
                  setTenantQuery(event.target.value);
                  setTenantPage(1);
                }}
                placeholder="Search name, email, slug or tenant ID"
                className="h-10 w-full rounded-lg border border-border bg-background pl-9 pr-9 text-sm text-foreground outline-none transition placeholder:text-muted-foreground focus:border-primary focus:ring-2 focus:ring-primary/10"
              />
              {tenantQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setTenantQuery('');
                    setTenantPage(1);
                  }}
                  aria-label="Clear search"
                  className="absolute right-1.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </label>
            <select
              aria-label="Filter by account status"
              value={tenantStatus}
              onChange={(event) => {
                setTenantStatus(event.target.value as TenantStatusFilter);
                setTenantPage(1);
              }}
              className="h-10 rounded-lg border border-border bg-background px-3 text-sm text-foreground outline-none focus:border-primary"
            >
              <option value="all">All statuses</option>
              <option value="active">Active only</option>
              <option value="suspended">Suspended only</option>
            </select>
            <select
              aria-label="Filter by plan"
              value={tenantPlan}
              onChange={(event) => {
                setTenantPlan(event.target.value as TenantPlanFilter);
                setTenantPage(1);
              }}
              className="h-10 rounded-lg border border-border bg-background px-3 text-sm text-foreground outline-none focus:border-primary"
            >
              <option value="all">All plans</option>
              <option value="STRIPE">Paid & manual</option>
              <option value="TRIAL">Trial</option>
              <option value="COMP">Comped</option>
              <option value="NONE">No plan</option>
            </select>
            <select
              aria-label="Sort tenants"
              value={tenantSort}
              onChange={(event) => {
                setTenantSort(event.target.value as TenantSort);
                setTenantPage(1);
              }}
              className="h-10 rounded-lg border border-border bg-background px-3 text-sm text-foreground outline-none focus:border-primary"
            >
              <option value="name">Sort: Name</option>
              <option value="joined">Sort: Newest</option>
              <option value="users">Sort: Users</option>
              <option value="credits">Sort: Credits</option>
              <option value="ai">Sort: AI cost</option>
            </select>
          </div>

          <div className="flex items-center justify-between px-1 text-xs text-muted-foreground">
            <span role="status">
              {filteredTenants.length
                ? `${pageStart + 1}–${Math.min(pageStart + tenantPageSize, filteredTenants.length)} of ${filteredTenants.length}`
                : '0'}{' '}
              tenants
              {filteredTenants.length !== tenants.length
                ? ` (${tenants.length} total)`
                : ''}
            </span>
            {(tenantQuery ||
              tenantStatus !== 'all' ||
              tenantPlan !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setTenantQuery('');
                  setTenantStatus('all');
                  setTenantPlan('all');
                  setTenantPage(1);
                }}
                className="font-semibold text-primary hover:underline"
              >
                Clear filters
              </button>
            )}
          </div>

          <TenantMobileCards
            tenants={pagedTenants}
            copiedTenantId={copiedTenantId}
            onCopy={(tenantId) => void copyTenantId(tenantId)}
            busy={
              busyTenantId !== null ||
              cancelingId !== null ||
              revokingId !== null
            }
            onGift={openGift}
            onCancel={(tenant, returnFocusTo) =>
              openCancellation({ kind: 'subscription', tenant }, returnFocusTo)
            }
            onSuspend={openSuspend}
            onDelete={openDelete}
          />

          <div className="hidden max-h-[640px] overflow-auto rounded-xl border border-border bg-card shadow-sm lg:block">
            <table className="w-full min-w-[930px] text-sm">
              <thead className="sticky top-0 z-10 bg-muted/95 backdrop-blur">
                <tr className="border-b border-border text-left text-xs text-muted-foreground">
                  <th className="px-4 py-3 font-medium">
                    <SortButton
                      active={tenantSort === 'name'}
                      onClick={() => setTenantSort('name')}
                    >
                      Tenant
                    </SortButton>
                  </th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Plan</th>
                  <th className="px-4 py-3 font-medium">
                    <SortButton
                      active={tenantSort === 'users'}
                      onClick={() => setTenantSort('users')}
                    >
                      Users
                    </SortButton>
                  </th>
                  <th className="px-4 py-3 font-medium">
                    <SortButton
                      active={tenantSort === 'credits'}
                      onClick={() => setTenantSort('credits')}
                    >
                      Credits
                    </SortButton>
                  </th>
                  <th className="px-4 py-3 font-medium">
                    <SortButton
                      active={tenantSort === 'ai'}
                      onClick={() => setTenantSort('ai')}
                    >
                      AI cost 30d
                    </SortButton>
                  </th>
                  <th className="px-4 py-3 font-medium">
                    <SortButton
                      active={tenantSort === 'joined'}
                      onClick={() => setTenantSort('joined')}
                    >
                      Joined
                    </SortButton>
                  </th>
                  <th className="px-4 py-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {pagedTenants.map((t) => (
                  <tr
                    key={t.tenantId}
                    className={cn(
                      'group transition hover:bg-muted/40',
                      !t.isActive && 'bg-muted/20',
                    )}
                  >
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-sm font-bold text-primary">
                          {t.name.slice(0, 1).toUpperCase()}
                        </span>
                        <div className="min-w-0">
                          <div className="truncate font-semibold text-foreground">
                            {t.name}
                          </div>
                          <div className="truncate text-xs text-muted-foreground">
                            {t.email ?? t.slug}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => void copyTenantId(t.tenantId)}
                          title="Copy tenant ID"
                          aria-label={`Copy tenant ID for ${t.name}`}
                          className="ml-auto flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-muted-foreground opacity-0 transition hover:bg-muted hover:text-foreground focus:opacity-100 group-hover:opacity-100"
                        >
                          {copiedTenantId === t.tenantId ? (
                            <Check className="h-3.5 w-3.5 text-emerald-600" />
                          ) : (
                            <Clipboard className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      {t.isActive ? (
                        <span className="inline-flex items-center rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2 py-0.5 text-xs font-semibold text-emerald-600">
                          Active
                        </span>
                      ) : (
                        <span
                          className="inline-flex items-center rounded-full border border-amber-500/30 bg-amber-500/15 px-2 py-0.5 text-xs font-semibold text-amber-600"
                          title={t.suspendedReason ?? 'No reason recorded'}
                        >
                          Suspended
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <PlanBadge plan={t.plan} planName={t.planName} />
                    </td>
                    <td className="px-4 py-3 text-foreground">
                      <span className="inline-flex items-center gap-1">
                        <Users className="h-3.5 w-3.5 text-muted-foreground" />
                        {t.userCount}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-foreground">
                      {t.creditBalance.toLocaleString()}
                    </td>
                    <td className="px-4 py-3 text-foreground">
                      {usd(t.aiCostUsd30d)}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {formatDate(t.createdAt)}
                    </td>
                    <td className="px-4 py-3">
                      <TenantActions
                        tenant={t}
                        busy={
                          busyTenantId !== null ||
                          cancelingId !== null ||
                          revokingId !== null
                        }
                        onGift={openGift}
                        onCancel={(tenant, returnFocusTo) =>
                          openCancellation(
                            { kind: 'subscription', tenant },
                            returnFocusTo,
                          )
                        }
                        onSuspend={openSuspend}
                        onDelete={openDelete}
                      />
                    </td>
                  </tr>
                ))}
                {filteredTenants.length === 0 && (
                  <tr>
                    <td
                      colSpan={8}
                      className="px-4 py-8 text-center text-muted-foreground"
                    >
                      <Building2 className="mx-auto mb-2 h-7 w-7 text-muted-foreground/60" />
                      <div className="font-medium text-foreground">
                        No matching tenants
                      </div>
                      <div className="mt-1 text-xs">
                        Try a different search or clear the filters.
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <nav
            aria-label="Tenant pagination"
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-3 text-xs"
          >
            <label className="flex items-center gap-2 text-muted-foreground">
              Per page
              <select
                aria-label="Tenants per page"
                value={tenantPageSize}
                onChange={(event) => {
                  setTenantPageSize(Number(event.target.value));
                  setTenantPage(1);
                }}
                className="min-h-11 rounded-lg border border-border bg-background px-3 text-foreground"
              >
                {[10, 25, 50].map((size) => (
                  <option key={size} value={size}>
                    {size}
                  </option>
                ))}
              </select>
            </label>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={currentPage === 1}
                onClick={() => setTenantPage(currentPage - 1)}
                aria-label="Previous tenant page"
                className="flex h-11 w-11 items-center justify-center rounded-lg border border-border hover:bg-muted disabled:opacity-40"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="tabular-nums">
                Page {currentPage} of {pageCount}
              </span>
              <button
                type="button"
                disabled={currentPage === pageCount}
                onClick={() => setTenantPage(currentPage + 1)}
                aria-label="Next tenant page"
                className="flex h-11 w-11 items-center justify-center rounded-lg border border-border hover:bg-muted disabled:opacity-40"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </nav>

          {suspendTarget && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
              <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="tenant-access-dialog-title"
                className="w-full max-w-md rounded-xl border border-border bg-card p-5 shadow-2xl"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <span
                      className={cn(
                        'flex h-10 w-10 shrink-0 items-center justify-center rounded-lg',
                        suspendTarget.isActive
                          ? 'bg-amber-500/10 text-amber-600'
                          : 'bg-emerald-500/10 text-emerald-600',
                      )}
                    >
                      {suspendTarget.isActive ? (
                        <Ban className="h-5 w-5" />
                      ) : (
                        <RotateCcw className="h-5 w-5" />
                      )}
                    </span>
                    <div>
                      <h2
                        id="tenant-access-dialog-title"
                        className="text-base font-semibold text-foreground"
                      >
                        {suspendTarget.isActive ? 'Suspend' : 'Reactivate'}{' '}
                        {suspendTarget.name}?
                      </h2>
                      <p className="mt-1 text-sm leading-6 text-muted-foreground">
                        {suspendTarget.isActive
                          ? 'Every user, client and guard on this account will be signed out and blocked. All tenant data is preserved.'
                          : 'Users, clients and guards will be able to sign in to this account again.'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSuspendTarget(null)}
                    aria-label="Close"
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                {suspendTarget.isActive && (
                  <label className="mt-4 block text-sm font-medium text-foreground">
                    Reason{' '}
                    <span className="font-normal text-muted-foreground">
                      (optional)
                    </span>
                    <textarea
                      value={suspendReason}
                      onChange={(event) => setSuspendReason(event.target.value)}
                      maxLength={500}
                      rows={3}
                      autoFocus
                      placeholder="e.g. Payment review, customer request"
                      className="mt-1.5 w-full resize-none rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/10"
                    />
                  </label>
                )}

                {tenantError && (
                  <p
                    role="alert"
                    className="mt-3 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
                  >
                    {tenantError}
                  </p>
                )}

                <div className="mt-5 flex justify-end gap-2 border-t border-border pt-4">
                  <button
                    type="button"
                    onClick={() => setSuspendTarget(null)}
                    className="h-10 rounded-lg border border-border px-4 text-sm font-semibold text-muted-foreground transition hover:bg-muted hover:text-foreground"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => void confirmSuspendChange()}
                    disabled={busyTenantId === suspendTarget.tenantId}
                    className={cn(
                      'flex h-10 items-center gap-2 rounded-lg px-4 text-sm font-semibold text-white transition disabled:opacity-60',
                      suspendTarget.isActive
                        ? 'bg-amber-600 hover:bg-amber-700'
                        : 'bg-emerald-600 hover:bg-emerald-700',
                    )}
                  >
                    {busyTenantId === suspendTarget.tenantId && (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    )}
                    {suspendTarget.isActive
                      ? 'Suspend account'
                      : 'Reactivate account'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/*
            Typing the tenant's exact name is the confirmation. The server
            requires the same value, so this dialog is the humane presentation
            of a precondition that holds either way -- not the only thing
            standing between a stray click and a deleted customer.
          */}
          {deleteTarget && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
              <div className="w-full max-w-md rounded-xl border border-destructive/40 bg-card p-5">
                <div className="mb-3 flex items-center gap-2 text-destructive">
                  <AlertTriangle className="h-5 w-5" />
                  <h2 className="text-sm font-semibold">
                    Delete {deleteTarget.name}?
                  </h2>
                </div>
                <p className="mb-3 text-xs text-muted-foreground">
                  This permanently removes the tenant and everything it owns —{' '}
                  {deleteTarget.userCount} user
                  {deleteTarget.userCount === 1 ? '' : 's'}, plus all leads,
                  invoices, shifts, incidents and evidence. It cannot be undone.
                  To block access without losing the data, suspend the tenant
                  instead.
                </p>
                <label
                  htmlFor="delete-confirm"
                  className="mb-1.5 block text-xs font-medium text-muted-foreground"
                >
                  Type{' '}
                  <span className="font-semibold text-foreground">
                    {deleteTarget.name}
                  </span>{' '}
                  to confirm
                </label>
                <input
                  id="delete-confirm"
                  value={deleteConfirmName}
                  onChange={(e) => setDeleteConfirmName(e.target.value)}
                  autoComplete="off"
                  className="mb-4 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground outline-none focus:border-destructive"
                />
                {tenantError && (
                  <p
                    role="alert"
                    className="mb-3 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
                  >
                    {tenantError}
                  </p>
                )}
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setDeleteTarget(null);
                      setDeleteConfirmName('');
                    }}
                    className="rounded-lg border border-border px-3 py-2 text-xs font-medium text-muted-foreground transition hover:text-foreground"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={confirmDelete}
                    disabled={
                      busyTenantId === deleteTarget.tenantId ||
                      deleteConfirmName.trim() !== deleteTarget.name.trim()
                    }
                    className="flex items-center gap-2 rounded-lg bg-destructive px-3 py-2 text-xs font-semibold text-destructive-foreground transition hover:opacity-90 disabled:opacity-50"
                  >
                    {busyTenantId === deleteTarget.tenantId && (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    )}
                    Delete permanently
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'ai' && aiUsage && (
        <div
          role="tabpanel"
          id="platform-panel-ai"
          aria-labelledby="platform-tab-ai"
          tabIndex={0}
          className="grid min-w-0 gap-6 lg:grid-cols-2"
        >
          <div className="overflow-x-auto rounded-xl border border-border bg-card">
            <div className="border-b border-border px-4 py-3 text-sm font-semibold text-foreground">
              Cost by feature ({aiUsage.windowDays}d)
            </div>
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <th className="px-4 py-2 font-medium">Feature</th>
                  <th className="px-4 py-2 font-medium">Calls</th>
                  <th className="px-4 py-2 font-medium">Cost</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {aiUsage.byFeature.map((f) => (
                  <tr key={f.feature}>
                    <td className="px-4 py-2 text-foreground">{f.feature}</td>
                    <td className="px-4 py-2 text-muted-foreground">
                      {f.calls}
                    </td>
                    <td className="px-4 py-2 text-foreground">
                      {usd(f.totalCostUsd)}
                    </td>
                  </tr>
                ))}
                {aiUsage.byFeature.length === 0 && (
                  <tr>
                    <td
                      colSpan={3}
                      className="px-4 py-6 text-center text-muted-foreground"
                    >
                      No AI usage in this window.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <div className="overflow-x-auto rounded-xl border border-border bg-card">
            <div className="border-b border-border px-4 py-3 text-sm font-semibold text-foreground">
              Top tenants by AI cost
            </div>
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <th className="px-4 py-2 font-medium">Tenant</th>
                  <th className="px-4 py-2 font-medium">Calls</th>
                  <th className="px-4 py-2 font-medium">Cost</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {aiUsage.topTenants.map((t) => (
                  <tr key={t.tenantId ?? 'system'}>
                    <td className="px-4 py-2 text-foreground">{t.name}</td>
                    <td className="px-4 py-2 text-muted-foreground">
                      {t.calls}
                    </td>
                    <td className="px-4 py-2 text-foreground">
                      {usd(t.costUsd)}
                    </td>
                  </tr>
                ))}
                {aiUsage.topTenants.length === 0 && (
                  <tr>
                    <td
                      colSpan={3}
                      className="px-4 py-6 text-center text-muted-foreground"
                    >
                      No AI usage in this window.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'ai' && !aiUsage && (
        <div
          role="tabpanel"
          id="platform-panel-ai"
          aria-labelledby="platform-tab-ai"
          tabIndex={0}
          className="min-w-0 rounded-xl border border-amber-500/30 bg-amber-500/5 p-5"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 text-amber-600" />
            <div>
              <h2 className="text-sm font-semibold text-foreground">
                AI usage could not be loaded
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {aiError || 'Try refreshing the dashboard.'}
              </p>
              <button
                type="button"
                onClick={() => void refresh()}
                disabled={refreshing}
                className="mt-3 inline-flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-2 text-xs font-semibold text-foreground hover:bg-muted disabled:opacity-60"
              >
                <RefreshCw
                  className={cn('h-3.5 w-3.5', refreshing && 'animate-spin')}
                />{' '}
                Retry loading
              </button>
            </div>
          </div>
        </div>
      )}

      {tab === 'recharges' && (
        <div
          role="tabpanel"
          id="platform-panel-recharges"
          aria-labelledby="platform-tab-recharges"
          tabIndex={0}
          className="min-w-0 space-y-4"
        >
          {rechargeError ? (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-5">
              <div className="flex items-start gap-3">
                <AlertTriangle className="mt-0.5 h-5 w-5 text-amber-600" />
                <div>
                  <h2 className="text-sm font-semibold text-foreground">
                    Recharge history could not be loaded
                  </h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {rechargeError}
                  </p>
                  <button
                    type="button"
                    onClick={() => void refresh()}
                    disabled={refreshing}
                    className="mt-3 inline-flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-2 text-xs font-semibold text-foreground hover:bg-muted disabled:opacity-60"
                  >
                    <RefreshCw
                      className={cn(
                        'h-3.5 w-3.5',
                        refreshing && 'animate-spin',
                      )}
                    />{' '}
                    Retry loading
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-foreground">
                    Recharge attempts
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    Showing the {recharges.length} most recent attempts
                  </p>
                </div>
                <div
                  className="flex flex-wrap gap-1 rounded-lg border border-border bg-muted/40 p-1"
                  aria-label="Filter recharge attempts"
                >
                  {RECHARGE_FILTERS.map((filter) => {
                    const count =
                      filter.key === 'all'
                        ? recharges.length
                        : recharges.filter(
                            (attempt) => attempt.status === filter.key,
                          ).length;
                    return (
                      <button
                        key={filter.key}
                        type="button"
                        aria-pressed={rechargeStatus === filter.key}
                        onClick={() => setRechargeStatus(filter.key)}
                        className={cn(
                          'rounded-md px-2.5 py-1.5 text-xs font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary',
                          rechargeStatus === filter.key
                            ? 'bg-card text-foreground shadow-sm'
                            : 'text-muted-foreground hover:text-foreground',
                        )}
                      >
                        {filter.label}{' '}
                        <span className="tabular-nums">{count}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="overflow-x-auto rounded-xl border border-border bg-card">
                <table className="w-full min-w-[720px] text-sm">
                  <thead>
                    <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
                      <th className="px-4 py-3 font-medium">Tenant</th>
                      <th className="px-4 py-3 font-medium">Status</th>
                      <th className="px-4 py-3 font-medium">Pack</th>
                      <th className="px-4 py-3 font-medium">Charged</th>
                      <th className="px-4 py-3 font-medium">Credits</th>
                      <th className="px-4 py-3 font-medium">When</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {filteredRecharges.map((r) => (
                      <tr key={r.id}>
                        <td className="px-4 py-3 font-medium text-foreground">
                          {r.tenantName ?? r.tenantId}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={cn(
                              'text-xs font-semibold',
                              r.status === 'SUCCEEDED'
                                ? 'text-emerald-600'
                                : r.status === 'FAILED'
                                  ? 'text-error'
                                  : 'text-muted-foreground',
                            )}
                          >
                            {r.status}
                          </span>
                          {r.failureReason && (
                            <div className="text-xs text-muted-foreground">
                              {r.failureReason}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-muted-foreground">
                          {r.packKey}
                        </td>
                        <td className="px-4 py-3 text-foreground">
                          {r.amountCharged === null
                            ? '—'
                            : usd(r.amountCharged)}
                        </td>
                        <td className="px-4 py-3 text-foreground">
                          {r.creditsGranted ?? '—'}
                        </td>
                        <td className="px-4 py-3 text-muted-foreground">
                          {formatDate(r.createdAt)}
                        </td>
                      </tr>
                    ))}
                    {filteredRecharges.length === 0 && (
                      <tr>
                        <td
                          colSpan={6}
                          className="px-4 py-8 text-center text-muted-foreground"
                        >
                          {recharges.length === 0
                            ? 'No recharge attempts yet.'
                            : `No ${rechargeStatus.toLowerCase()} attempts in this recent history.`}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}
    </>
  );
}

/**
 * Standalone shell for the platform-owner area, deliberately NOT the customer
 * DashboardLayout: no tenant sidebar, no module nav, no app chrome. It is its
 * own surface living only at this URL and not linked from the customer app.
 *
 * Access rests on a platform session (PlatformAuthContext), which exists only
 * if `platform-auth/me` succeeded -- a server answer about a PlatformAdmin
 * row, not a flag on a tenant user. Anyone without one is sent to
 * /super-admin/login and sees nothing in between.
 *
 * What this replaced: the gate used to read `user.isSuperAdmin` off the TENANT
 * session, a flag signup set for every tenant's founding user, so every
 * customer reached this console in full. It also redirected to the customer
 * /login, which both told them the route existed and sent them somewhere that
 * could sign them straight back into it. Now an unauthenticated visitor lands
 * on a platform login they cannot pass with tenant credentials, and the API
 * enforces the same boundary with a separate signing secret.
 */
export default function SuperAdminPage() {
  const { admin, loading, idleMinutesRemaining, logout } = usePlatformAuth();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;
    if (!admin) router.replace('/super-admin/login');
  }, [admin, loading, router]);

  // Reveal nothing until a platform admin is confirmed: anyone else only ever
  // sees this blank loader before the redirect fires.
  if (loading || !admin) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-background">
        <div className="h-10 w-10 animate-spin rounded-full border-t-2 border-b-2 border-primary" />
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-background">
      <header className="sticky top-0 z-30 border-b border-border bg-card/95 shadow-sm backdrop-blur">
        <div className="mx-auto flex min-h-16 w-full max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-sm">
              <ShieldCheck className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <div className="truncate text-sm font-bold tracking-tight text-foreground">
                AegisLead
              </div>
              <div className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                Platform control
              </div>
            </div>
            <nav
              className="ml-3 hidden items-center gap-1 border-l border-border pl-4 md:flex"
              aria-label="Platform navigation"
            >
              <span className="inline-flex h-9 items-center gap-2 rounded-lg bg-primary/10 px-3 text-xs font-semibold text-primary">
                <LayoutDashboard className="h-3.5 w-3.5" /> Overview
              </span>
              <Link
                href="/super-admin/analytics"
                className="inline-flex h-9 items-center gap-2 rounded-lg px-3 text-xs font-semibold text-muted-foreground transition hover:bg-muted hover:text-foreground"
              >
                <BarChart3 className="h-3.5 w-3.5" /> Analytics
              </Link>
              <Link
                href="/super-admin/sales"
                className="inline-flex h-9 items-center gap-2 rounded-lg px-3 text-xs font-semibold text-muted-foreground transition hover:bg-muted hover:text-foreground"
              >
                <Tag className="h-3.5 w-3.5" /> Sales
              </Link>
            </nav>
          </div>
          <div className="flex items-center gap-2">
            <span
              title="Session locks after 15 minutes without activity"
              className="hidden h-9 items-center gap-2 rounded-lg border border-emerald-500/20 bg-emerald-500/10 px-3 text-xs font-semibold text-emerald-700 lg:inline-flex"
            >
              <LockKeyhole className="h-3.5 w-3.5" /> Secure session
              <span className="flex items-center gap-1 font-medium text-emerald-700/75">
                <Clock3 className="h-3 w-3" /> {idleMinutesRemaining}m
              </span>
            </span>
            <div className="hidden items-center gap-2.5 px-2 sm:flex">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-foreground text-xs font-bold text-background">
                {(admin.name || admin.email).slice(0, 1).toUpperCase()}
              </span>
              <div className="max-w-44 leading-tight">
                <div className="truncate text-xs font-semibold text-foreground">
                  {admin.name || 'Platform operator'}
                </div>
                <div className="truncate text-xs text-muted-foreground">
                  {admin.email}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={async () => {
                await logout();
                router.replace('/super-admin/login');
              }}
              className="flex h-9 items-center gap-1.5 rounded-lg border border-border px-3 text-xs font-semibold text-muted-foreground transition hover:bg-muted hover:text-foreground"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Sign out</span>
            </button>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 sm:py-8">
        <SuperAdminContent />
      </main>
    </div>
  );
}
