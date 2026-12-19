import { cn } from '@/lib/utils';

export default function PlanBadge({
  plan,
  planName,
}: {
  plan: string;
  planName?: string | null;
}) {
  const styles: Record<string, string> = {
    TRIAL: 'bg-amber-500/15 text-amber-700 border-amber-500/30',
    COMP: 'bg-violet-500/15 text-violet-700 border-violet-500/30',
    STRIPE: 'bg-emerald-500/15 text-emerald-700 border-emerald-500/30',
    NONE: 'bg-muted text-muted-foreground border-border',
  };
  const fallback =
    plan === 'STRIPE'
      ? 'Subscription'
      : plan === 'COMP'
        ? 'Free plan'
        : plan === 'TRIAL'
          ? 'Trial'
          : 'No Plan';
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-xs font-semibold',
        styles[plan] ?? styles.NONE,
      )}
    >
      {planName
        ? planName.replace(/^AegisLead\s+/, '').replace(/\s+Plan$/, '')
        : fallback}
    </span>
  );
}
