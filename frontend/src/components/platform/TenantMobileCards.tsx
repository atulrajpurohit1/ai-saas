import { Check, Clipboard, Users } from 'lucide-react';
import { type PlatformTenant } from '@/lib/platform';
import { formatDate } from '@/lib/format';
import PlanBadge from './PlanBadge';
import TenantActions from './TenantActions';

export default function TenantMobileCards({
  tenants,
  copiedTenantId,
  onCopy,
  ...actions
}: {
  tenants: PlatformTenant[];
  copiedTenantId: string | null;
  onCopy: (tenantId: string) => void;
} & Omit<React.ComponentProps<typeof TenantActions>, 'tenant'>) {
  return (
    <div className="space-y-3 lg:hidden" aria-label="Tenant cards">
      {tenants.length === 0 && (
        <div className="rounded-xl border border-border bg-card p-6 text-center">
          <h3 className="font-semibold">No matching tenants</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            Try a different search or clear the filters above.
          </p>
        </div>
      )}
      {tenants.map((tenant) => (
        <article
          key={tenant.tenantId}
          className="min-w-0 rounded-xl border border-border bg-card p-4 shadow-sm"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h3 className="break-words text-sm font-semibold [overflow-wrap:anywhere]">
                {tenant.name}
              </h3>
              <p className="mt-1 break-words text-xs text-muted-foreground [overflow-wrap:anywhere]">
                {tenant.email ?? tenant.slug}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onCopy(tenant.tenantId)}
              aria-label={`Copy tenant ID for ${tenant.name}`}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-border text-muted-foreground hover:bg-muted"
            >
              {copiedTenantId === tenant.tenantId ? (
                <Check className="h-4 w-4 text-emerald-700" />
              ) : (
                <Clipboard className="h-4 w-4" />
              )}
            </button>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <PlanBadge plan={tenant.plan} planName={tenant.planName} />
            <span
              className={`text-xs font-semibold ${tenant.isActive ? 'text-emerald-700' : 'text-amber-800'}`}
            >
              {tenant.isActive ? 'Active account' : 'Suspended account'}
            </span>
          </div>
          {!tenant.isActive && tenant.suspendedReason && (
            <p className="mt-2 break-words text-xs text-amber-800">
              {tenant.suspendedReason}
            </p>
          )}
          <dl className="my-4 grid grid-cols-2 gap-x-4 gap-y-3 border-y border-border py-3 text-xs">
            <div>
              <dt className="text-muted-foreground">Users</dt>
              <dd className="mt-1 flex items-center gap-1 font-semibold tabular-nums">
                <Users className="h-3.5 w-3.5" />
                {tenant.userCount}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Credits</dt>
              <dd className="mt-1 font-semibold tabular-nums">
                {tenant.creditBalance.toLocaleString()}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">AI cost · 30 days</dt>
              <dd className="mt-1 font-semibold tabular-nums">
                ${tenant.aiCostUsd30d.toFixed(2)}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Joined</dt>
              <dd className="mt-1 font-semibold">
                {formatDate(tenant.createdAt)}
              </dd>
            </div>
          </dl>
          <TenantActions tenant={tenant} {...actions} />
        </article>
      ))}
    </div>
  );
}
