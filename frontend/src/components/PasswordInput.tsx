'use client';

import React, { useId, useState } from 'react';
import { Check, Eye, EyeOff, LucideIcon } from 'lucide-react';

interface PasswordInputProps {
  value: string;
  onChange: (value: string) => void;
  className: string;
  iconClassName: string;
  icon: LucideIcon;
  iconSize?: number;
  placeholder?: string;
  required?: boolean;
  autoComplete?: string;
  id?: string;
  showRequirements?: boolean;
  compareWith?: string;
}

/**
 * Password field with a show/hide toggle, styled to match the existing
 * AegisLead auth inputs (icon on the left, border/radius/typography from
 * the caller's `className`). Purely a display toggle — it does not touch
 * validation, auth requests, or form submission.
 */
export default function PasswordInput({
  value,
  onChange,
  className,
  iconClassName,
  icon: Icon,
  iconSize = 17,
  placeholder,
  required,
  autoComplete,
  id,
  showRequirements = false,
  compareWith,
}: PasswordInputProps) {
  const [visible, setVisible] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const capsLockId = `${inputId}-caps-lock`;
  const guidanceId = `${inputId}-guidance`;
  const matchId = `${inputId}-match`;
  const longEnough = Array.from(value).length >= 8;
  const tooLong = showRequirements && new TextEncoder().encode(value).length > 72;
  const comparing = compareWith !== undefined && value.length > 0;
  const matches = value === compareWith;

  return (
    <div>
      <div className="relative">
      <Icon className={iconClassName} size={iconSize} aria-hidden="true" />
      <input
        id={inputId}
        type={visible ? 'text' : 'password'}
        className={`${className} pr-11`}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        required={required}
        autoComplete={autoComplete}
        minLength={showRequirements ? 8 : undefined}
        aria-invalid={tooLong || (comparing && !matches) || undefined}
        aria-describedby={[capsLock && capsLockId, showRequirements && guidanceId, comparing && matchId].filter(Boolean).join(' ') || undefined}
        onKeyDown={(event) => setCapsLock(event.getModifierState('CapsLock'))}
        onKeyUp={(event) => setCapsLock(event.getModifierState('CapsLock'))}
        onBlur={() => setCapsLock(false)}
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? 'Hide password' : 'Show password'}
        aria-pressed={visible}
        aria-controls={inputId}
        tabIndex={0}
        className="absolute right-1.5 top-1/2 flex h-9 w-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-[var(--radius-sm)] text-muted-foreground transition hover:bg-muted hover:text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 motion-reduce:transition-none"
      >
        {visible ? <EyeOff size={18} /> : <Eye size={18} />}
      </button>
      </div>
      {capsLock && <p id={capsLockId} role="status" className="mt-1.5 text-xs font-medium text-warning">Caps Lock is on.</p>}
      {showRequirements && <p id={guidanceId} className={`mt-2 flex items-start gap-1.5 text-xs leading-5 ${tooLong ? 'text-error' : longEnough ? 'text-success' : 'text-muted-foreground'}`}>
        {longEnough && !tooLong && <Check size={14} className="mt-0.5 shrink-0" aria-hidden="true" />}
        {tooLong ? 'This password is too long. Please use a shorter phrase.' : longEnough ? 'Password length is good.' : 'Use at least 8 characters. Try a memorable phrase.'}
      </p>}
      {comparing && <p id={matchId} role="status" className={`mt-2 text-xs font-medium ${matches ? 'text-success' : 'text-error'}`}>{matches ? 'Passwords match.' : 'Passwords do not match yet.'}</p>}
    </div>
  );
}
