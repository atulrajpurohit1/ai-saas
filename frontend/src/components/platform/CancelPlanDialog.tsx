'use client';

import { useRef } from 'react';
import { Ban, CheckCircle2, Loader2 } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { type CompRow, type PlatformTenant } from '@/lib/platform';

export type CancelPlanTarget =
  | { kind: 'subscription'; tenant: PlatformTenant }
  | { kind: 'free'; comp: CompRow };

export default function CancelPlanDialog({
  target,
  busy,
  error,
  onClose,
  onConfirm,
  onReturnFocus,
}: {
  target: CancelPlanTarget | null;
  busy: boolean;
  error: string;
  onClose: () => void;
  onConfirm: () => void;
  onReturnFocus: () => void;
}) {
  const keepButton = useRef<HTMLButtonElement>(null);
  const queued = target?.kind === 'free' && target.comp.scheduled;
  const name =
    target?.kind === 'subscription'
      ? target.tenant.name
      : (target?.comp.tenantName ?? target?.comp.tenantId);
  const billed =
    target?.kind === 'subscription' &&
    target.tenant.plan === 'STRIPE' &&
    target.tenant.hasProviderSubscription;
  return (
    <Dialog
      open={!!target}
      onOpenChange={(open) => {
        if (!open && !busy) onClose();
      }}
    >
      <DialogContent
        showCloseButton={!busy}
        onEscapeKeyDown={(e) => {
          if (busy) e.preventDefault();
        }}
        onPointerDownOutside={(e) => {
          if (busy) e.preventDefault();
        }}
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          keepButton.current?.focus();
        }}
        onCloseAutoFocus={(e) => {
          e.preventDefault();
          onReturnFocus();
        }}
      >
        <DialogHeader>
          <Ban className="mb-1 h-7 w-7 text-error" />
          <DialogTitle>
            {queued ? 'Cancel queued free plan?' : 'Cancel subscription?'}
          </DialogTitle>
          <DialogDescription className="break-words [overflow-wrap:anywhere]">
            {name}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3 text-sm leading-6">
          <p>
            {queued
              ? 'This free plan will no longer start when the current paid plan ends. The current paid subscription will continue unchanged.'
              : billed
                ? 'Plan access and recurring billing will end immediately. This does not issue a refund. Any queued free plan will also be cancelled.'
                : 'Free or manually assigned plan access will end immediately. Users will need a new plan to use plan features.'}
          </p>
          <p className="flex items-start gap-2 rounded-lg bg-emerald-500/10 p-3 text-emerald-800">
            <CheckCircle2 className="mt-1 h-4 w-4 shrink-0" />
            Company records, users and credit balances are kept.
          </p>
          {error && (
            <p
              role="alert"
              className="rounded-lg border border-error/30 bg-error-wash p-3 text-error"
            >
              {error}
            </p>
          )}
        </div>
        <DialogFooter>
          <button
            ref={keepButton}
            type="button"
            disabled={busy}
            onClick={onClose}
            className="rounded-lg border border-border px-4 text-sm font-semibold hover:bg-muted disabled:opacity-60"
          >
            Keep {queued ? 'queued plan' : 'subscription'}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-error px-4 text-sm font-semibold text-white disabled:opacity-60"
          >
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            {busy
              ? 'Cancelling…'
              : queued
                ? 'Cancel queued plan'
                : 'Cancel subscription'}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
