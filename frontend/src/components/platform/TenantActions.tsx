'use client';

import { DropdownMenu } from 'radix-ui';
import { useRef } from 'react';
import {
  Ban,
  Coins,
  Gift,
  MoreHorizontal,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { type PlatformTenant } from '@/lib/platform';

export default function TenantActions({
  tenant,
  busy,
  onGift,
  onCancel,
  onSuspend,
  onDelete,
}: {
  tenant: PlatformTenant;
  busy: boolean;
  onGift: (tenant: PlatformTenant, kind: 'plan' | 'credits') => void;
  onCancel: (
    tenant: PlatformTenant,
    returnFocusTo?: HTMLElement | null,
  ) => void;
  onSuspend: (tenant: PlatformTenant) => void;
  onDelete: (tenant: PlatformTenant) => void;
}) {
  const manageButton = useRef<HTMLButtonElement>(null);
  const itemClass =
    'flex min-h-11 cursor-pointer items-center gap-2 rounded-md px-3 text-sm outline-none data-[highlighted]:bg-muted data-[disabled]:opacity-50';
  return (
    <div className="grid grid-cols-3 gap-2 [&>button]:min-w-0 [&>button]:gap-1 [&>button]:px-2 lg:flex lg:items-center lg:justify-end lg:[&>button]:px-3">
      <button
        type="button"
        disabled={busy}
        onClick={() => onGift(tenant, 'plan')}
        aria-label={`Gift a plan to ${tenant.name}`}
        className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border border-primary/25 px-3 text-xs font-semibold text-primary hover:bg-primary/10 disabled:opacity-50"
      >
        <Gift className="h-3.5 w-3.5" />
        Plan
      </button>
      <button
        type="button"
        disabled={busy}
        onClick={() => onGift(tenant, 'credits')}
        aria-label={`Gift credits to ${tenant.name}`}
        className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border border-primary/25 px-3 text-xs font-semibold text-primary hover:bg-primary/10 disabled:opacity-50"
      >
        <Coins className="h-3.5 w-3.5" />
        Credits
      </button>
      <DropdownMenu.Root>
        <DropdownMenu.Trigger asChild>
          <button
            ref={manageButton}
            type="button"
            disabled={busy}
            aria-label={`Manage ${tenant.name}`}
            className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border border-border px-3 text-xs font-semibold hover:bg-muted disabled:opacity-50"
          >
            <MoreHorizontal className="h-3.5 w-3.5" />
            Manage
          </button>
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content
            align="end"
            sideOffset={5}
            className="z-40 min-w-56 max-w-[calc(100vw-2rem)] rounded-xl border border-border bg-card p-1.5 shadow-xl"
          >
            <DropdownMenu.Label className="px-3 py-2 text-xs font-semibold text-muted-foreground">
              Account actions
            </DropdownMenu.Label>
            {tenant.plan !== 'NONE' && (
              <DropdownMenu.Item
                onSelect={() => onCancel(tenant, manageButton.current)}
                className={itemClass}
              >
                <Ban className="h-4 w-4" />
                Cancel subscription
              </DropdownMenu.Item>
            )}
            <DropdownMenu.Item
              onSelect={() => onSuspend(tenant)}
              className={itemClass}
            >
              {tenant.isActive ? (
                <Ban className="h-4 w-4" />
              ) : (
                <RotateCcw className="h-4 w-4" />
              )}
              {tenant.isActive ? 'Suspend account' : 'Reactivate account'}
            </DropdownMenu.Item>
            <DropdownMenu.Separator className="my-1 h-px bg-border" />
            <DropdownMenu.Item
              onSelect={() => onDelete(tenant)}
              className={`${itemClass} text-error`}
            >
              <Trash2 className="h-4 w-4" />
              Delete company permanently
            </DropdownMenu.Item>
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
    </div>
  );
}
