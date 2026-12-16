'use client';

import React, { useRef } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Loader2, AlertTriangle, CircleCheck } from 'lucide-react';

interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: React.ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  /** Style the confirm button as a destructive action. */
  destructive?: boolean;
  loading?: boolean;
  onConfirm: () => void | Promise<void>;
}

/**
 * Accessible replacement for `window.confirm()` - focus-trapped, Esc-closable,
 * labelled dialog. Use for any irreversible or outward-facing action
 * (convert, delete, send).
 */
export default function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  destructive = false,
  loading = false,
  onConfirm,
}: ConfirmDialogProps) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  return (
    <Dialog open={open} onOpenChange={loading ? undefined : onOpenChange}>
      <DialogContent className="sm:max-w-sm" showCloseButton={!loading} onOpenAutoFocus={(event) => { event.preventDefault(); cancelRef.current?.focus(); }} onEscapeKeyDown={(event) => { if (loading) event.preventDefault(); }} onPointerDownOutside={(event) => { if (loading) event.preventDefault(); }}>
        <span className={`flex size-11 items-center justify-center rounded-xl ring-1 ring-inset ${destructive ? 'bg-error-wash text-error ring-error/20' : 'bg-primary/10 text-primary ring-primary/20'}`}>
          {destructive ? <AlertTriangle size={22} aria-hidden="true" /> : <CircleCheck size={22} aria-hidden="true" />}
        </span>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        <DialogFooter sticky className="mt-2">
          <Button ref={cancelRef} type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={loading}>
            {cancelLabel}
          </Button>
          <Button
            type="button"
            variant={destructive ? 'destructive' : 'default'}
            onClick={() => void onConfirm()}
            disabled={loading}
            aria-busy={loading}
          >
            {loading && <Loader2 size={15} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />}
            {loading ? 'Working…' : confirmLabel}
          </Button>
        </DialogFooter>
        {loading && <p role="status" className="text-center text-xs text-muted-foreground">Please wait while this action completes.</p>}
      </DialogContent>
    </Dialog>
  );
}
