'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import { CheckCircle2, Loader2, MessageSquare, Star, ThumbsDown, ThumbsUp } from 'lucide-react';
import api from '@/lib/api';
import { getApiErrorMessage } from '@/lib/api-error';

interface AiFeedbackControlProps {
  aiGenerationId?: string;
  recommendationId?: string;
  actionId?: string;
  compact?: boolean;
}

export default function AiFeedbackControl({
  aiGenerationId,
  recommendationId,
  actionId,
  compact = false,
}: AiFeedbackControlProps) {
  const [open, setOpen] = useState(false);
  const [rating, setRating] = useState(0);
  const [isUseful, setIsUseful] = useState<boolean | null>(null);
  const [isAccurate, setIsAccurate] = useState(true);
  const [feedbackText, setFeedbackText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');
  const panelId = useId();
  const firstChoiceRef = useRef<HTMLButtonElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const canSubmit = Boolean(aiGenerationId || recommendationId || actionId);
  const readyToSubmit = canSubmit && rating > 0 && isUseful !== null;

  useEffect(() => {
    if (open) firstChoiceRef.current?.focus();
  }, [open]);

  const submit = async () => {
    if (!readyToSubmit) return;

    setSubmitting(true);
    setError('');
    try {
      await api.post('ai-feedback', {
        aiGenerationId,
        recommendationId,
        actionId,
        rating,
        feedbackText: feedbackText.trim() || undefined,
        isUseful,
        isAccurate,
      });
      setSubmitted(true);
      setOpen(false);
      setError('');
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not submit AI feedback.'));
    } finally {
      setSubmitting(false);
    }
  };

  if (submitted) {
    return (
      <div role="status" className="inline-flex min-h-9 items-center gap-2 rounded-xl border border-emerald-400/20 bg-emerald-400/10 px-3 py-2 text-xs font-bold text-emerald-200">
        <CheckCircle2 size={14} aria-hidden="true" />
        Feedback saved
      </div>
    );
  }

  return (
    <div className={compact ? 'mt-3' : 'mt-4'}>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((value) => !value)}
        disabled={!canSubmit}
        aria-expanded={open}
        aria-controls={panelId}
        title={!canSubmit ? 'Feedback is unavailable for this result' : undefined}
        className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs font-bold text-slate-200 transition hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 disabled:cursor-not-allowed disabled:opacity-50"
      >
        <MessageSquare size={14} aria-hidden="true" />
        Feedback
      </button>

      {open && (
        <div id={panelId} className="mt-3 rounded-2xl border border-white/10 bg-black/20 p-4">
          <p className="mb-2 text-sm font-semibold text-slate-100">How useful was this result?</p>
          <div className="mb-3 flex flex-wrap items-center gap-2" role="group" aria-label="Usefulness">
            <button
              ref={firstChoiceRef}
              type="button"
              onClick={() => {
                setIsUseful(true);
                setError('');
              }}
              aria-pressed={isUseful === true}
              className={`inline-flex min-h-9 items-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold transition ${
                isUseful === true
                  ? 'border-emerald-400/25 bg-emerald-400/10 text-emerald-200'
                  : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
              }`}
            >
              <ThumbsUp size={14} />
              Useful
            </button>
            <button
              type="button"
              onClick={() => {
                setIsUseful(false);
                setError('');
              }}
              aria-pressed={isUseful === false}
              className={`inline-flex min-h-9 items-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold transition ${
                isUseful === false
                  ? 'border-rose-400/25 bg-rose-400/10 text-rose-200'
                  : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
              }`}
            >
              <ThumbsDown size={14} />
              Not useful
            </button>
          </div>

          <p className="mb-1 text-xs font-semibold text-slate-300">Rating</p>
          <div className="mb-3 flex flex-wrap items-center gap-1.5" role="group" aria-label="Rating out of 5 stars">
            {[1, 2, 3, 4, 5].map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => { setRating(value); setError(''); }}
                aria-label={`${value} star rating`}
                aria-pressed={rating === value}
                className={`rounded-lg p-2 transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 ${
                  value <= rating
                    ? 'text-amber-300'
                    : 'text-slate-600 hover:text-slate-300'
                }`}
              >
                <Star size={17} fill={value <= rating ? 'currentColor' : 'none'} />
              </button>
            ))}
          </div>

          <label className="mb-2 flex items-center gap-2 text-xs font-semibold text-slate-300">
            <input
              type="checkbox"
              checked={isAccurate}
              onChange={(event) => setIsAccurate(event.target.checked)}
              className="h-4 w-4 rounded border-white/20 bg-black/30 accent-sky-500"
            />
            This result is accurate
          </label>

          <label className="mb-3 block text-xs font-semibold text-slate-300">
            Comment <span className="font-normal text-slate-400">(optional)</span>
            <textarea
              value={feedbackText}
              onChange={(event) => { setFeedbackText(event.target.value); setError(''); }}
              rows={3}
              maxLength={500}
              placeholder="Tell us what worked or what needs improvement"
              className="mt-1.5 w-full resize-y rounded-xl border border-white/10 bg-black/20 px-3 py-2 text-sm text-white outline-none transition placeholder:text-slate-500 focus:border-sky-400/60 focus-visible:ring-2 focus-visible:ring-sky-400/30"
            />
            <span className="mt-1 block text-right font-normal text-slate-400">{feedbackText.length}/500</span>
          </label>

          {error && <div role="alert" className="mb-3 text-xs font-semibold text-rose-300">{error}</div>}

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={submit}
              disabled={submitting || !readyToSubmit}
              aria-busy={submitting}
              className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-sky-500 px-4 py-2 text-sm font-bold text-white transition hover:bg-sky-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting && <Loader2 className="animate-spin motion-reduce:animate-none" size={15} aria-hidden="true" />}
              {submitting ? 'Sending...' : 'Submit feedback'}
            </button>
            <button
              type="button"
              onClick={() => { setOpen(false); triggerRef.current?.focus(); }}
              disabled={submitting}
              className="min-h-10 rounded-xl px-3 text-sm font-semibold text-slate-300 transition hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 disabled:opacity-60"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
