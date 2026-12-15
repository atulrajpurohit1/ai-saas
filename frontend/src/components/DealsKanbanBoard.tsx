'use client';

import React, { useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { DndContext, DragEndEvent, DragOverlay, DragStartEvent, PointerSensor, useDraggable, useDroppable, useSensor, useSensors } from '@dnd-kit/core';
import { toast } from 'sonner';
import { AlertTriangle, GaugeCircle, Target, GripVertical, Loader2 } from 'lucide-react';
import { Deal, DEAL_STAGES, DEAL_STAGE_COLORS, DealStage, normalizeStage, updateDealStage } from '@/lib/deals';
import { formatEnumLabel } from '@/lib/format';
import { getApiErrorMessage } from '@/lib/api-error';
import { cn } from '@/lib/utils';

const scoreClass = (score?: number | null) => {
  if (score === null || score === undefined) return 'bg-muted text-muted-foreground';
  if (score >= 75) return 'bg-success-wash text-success';
  if (score >= 50) return 'bg-warning-wash text-warning';
  return 'bg-error-wash text-error';
};

const riskClass = (risk?: string | null) => {
  const normalized = (risk || '').toLowerCase();
  if (normalized.includes('high') || normalized.includes('critical')) return 'bg-error-wash text-error';
  if (normalized.includes('medium') || normalized.includes('moderate')) return 'bg-warning-wash text-warning';
  if (normalized.includes('low')) return 'bg-success-wash text-success';
  return null;
};

function DealCard({ deal, isDragging }: { deal: Deal; isDragging?: boolean }) {
  const assessment = deal.salesAssessments?.[0];
  const risk = riskClass(assessment?.riskProfile);

  return (
    <div
      className={cn(
        'rounded-xl border border-border bg-card p-3.5 shadow-sm transition-all',
        isDragging ? 'rotate-2 opacity-90 shadow-md' : 'hover:border-primary/30',
      )}
    >
      <Link
        href={`/deals/${deal.id}`}
        onClick={(e) => isDragging && e.preventDefault()}
        className="block truncate text-sm font-semibold text-foreground hover:text-primary"
      >
        {deal.name}
      </Link>
      <p className="mt-1 flex items-center gap-1 truncate text-xs text-muted-foreground">
        <Target size={12} className="shrink-0" />
        {deal.lead?.company}
        {deal.lead?.name && ` · ${deal.lead.name}`}
      </p>
      {deal.client && (
        <p className="mt-1 truncate text-xs font-medium text-success">Client: {deal.client.name}</p>
      )}

      <div className="mt-2.5 flex flex-wrap gap-1.5">
        {typeof assessment?.leadScore === 'number' && (
          <span className={cn('inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-bold', scoreClass(assessment.leadScore))}>
            <GaugeCircle size={11} /> {assessment.leadScore} score
          </span>
        )}
        {risk && assessment?.riskProfile && (
          <span className={cn('inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-bold', risk)}>
            <AlertTriangle size={11} /> {formatEnumLabel(assessment.riskProfile)}
          </span>
        )}
      </div>

      {assessment?.recommendedNextAction && (
        <p className="mt-2.5 line-clamp-2 rounded-lg bg-muted px-2.5 py-2 text-[11px] leading-4 text-muted-foreground">
          {assessment.recommendedNextAction}
        </p>
      )}
    </div>
  );
}

function DraggableDealCard({ deal, canUpdateStage, savingId, onMove }: {
  deal: Deal;
  canUpdateStage: boolean;
  savingId: string | null;
  onMove: (id: string, stage: DealStage) => Promise<void>;
}) {
  const disabled = !canUpdateStage || Boolean(savingId);
  const { setNodeRef, setActivatorNodeRef, listeners, attributes, isDragging } = useDraggable({ id: deal.id, disabled });

  return (
    <div
      ref={setNodeRef}
      className={isDragging ? 'opacity-30' : undefined}
    >
      <DealCard deal={deal} />
      {canUpdateStage && (
        <div className="mt-1 flex items-center gap-2 rounded-lg border border-border bg-card p-1.5">
          <button ref={setActivatorNodeRef} type="button" {...listeners} {...attributes} disabled={disabled} aria-label={`Drag ${deal.name} to another stage`} className="flex size-10 shrink-0 touch-none cursor-grab items-center justify-center rounded-md text-muted-foreground hover:bg-muted focus-visible:outline-2 focus-visible:outline-primary active:cursor-grabbing disabled:cursor-not-allowed disabled:opacity-50">
            <GripVertical size={16} aria-hidden="true" />
          </button>
          <select aria-label={`Stage for ${deal.name}`} value={normalizeStage(deal.stage)} disabled={disabled} onChange={(event) => void onMove(deal.id, event.target.value as DealStage)} className="h-10 min-w-0 flex-1 rounded-md border border-input bg-card px-2 text-base text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60 sm:text-sm">
            {DEAL_STAGES.map((stage) => <option key={stage} value={stage}>{stage}</option>)}
          </select>
          {savingId === deal.id && <Loader2 size={16} aria-label="Saving stage" className="shrink-0 animate-spin text-primary motion-reduce:animate-none" />}
        </div>
      )}
    </div>
  );
}

function KanbanColumn({ stage, deals, canUpdateStage, savingId, onMove }: {
  stage: DealStage;
  deals: Deal[];
  canUpdateStage: boolean;
  savingId: string | null;
  onMove: (id: string, stage: DealStage) => Promise<void>;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: stage, disabled: !canUpdateStage || Boolean(savingId) });
  const totalValueLabel = deals.length === 1 ? '1 deal' : `${deals.length} deals`;

  return (
    <div
      ref={setNodeRef}
      data-stage={stage}
      role="region"
      aria-label={`${stage}, ${totalValueLabel}`}
      className={cn(
        'flex w-72 shrink-0 flex-col rounded-xl border p-3 transition-colors sm:w-80',
        isOver ? 'border-primary/40 bg-primary/[0.03]' : 'border-border bg-muted/40',
      )}
    >
      <div className="mb-3 flex items-center justify-between px-1">
        <div className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: DEAL_STAGE_COLORS[stage.toLowerCase()] }} />
          <h4 className="text-sm font-semibold text-foreground">{stage}</h4>
        </div>
        <span className="rounded-full bg-card px-2 py-0.5 text-[10px] font-bold text-muted-foreground shadow-sm">{totalValueLabel}</span>
      </div>

      <div className="flex-1 space-y-2.5 overflow-y-auto pb-2" style={{ maxHeight: '65vh' }}>
        {deals.length === 0 ? (
          <div className="rounded-lg border border-dashed border-border py-8 text-center text-xs text-muted-foreground">
            {canUpdateStage ? 'Move a deal here using its stage menu or drag handle.' : 'No deals in this stage.'}
          </div>
        ) : (
          deals.map((deal) => <DraggableDealCard key={deal.id} deal={deal} canUpdateStage={canUpdateStage} savingId={savingId} onMove={onMove} />)
        )}
      </div>
    </div>
  );
}

interface DealsKanbanBoardProps {
  deals: Deal[];
  onDealsChange: (deals: Deal[]) => void;
  canUpdateStage: boolean;
}

export default function DealsKanbanBoard({ deals, onDealsChange, canUpdateStage }: DealsKanbanBoardProps) {
  const [activeDealId, setActiveDealId] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const savingRef = useRef(false);
  const boardRef = useRef<HTMLDivElement>(null);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));

  const dealsByStage = useMemo(() => {
    const grouped: Record<DealStage, Deal[]> = { New: [], Contacted: [], Proposal: [], Won: [], Lost: [] };
    for (const deal of deals) {
      grouped[normalizeStage(deal.stage)].push(deal);
    }
    return grouped;
  }, [deals]);

  const activeDeal = deals.find((d) => d.id === activeDealId) || null;

  const handleDragStart = (event: DragStartEvent) => {
    setActiveDealId(String(event.active.id));
  };

  const moveDeal = async (dealId: string, nextStage: DealStage) => {
    if (!canUpdateStage || savingRef.current) return;
    const deal = deals.find((d) => d.id === dealId);
    if (!deal || normalizeStage(deal.stage) === nextStage) return;

    savingRef.current = true;
    setSavingId(dealId);
    const previousDeals = deals;
    onDealsChange(deals.map((d) => (d.id === dealId ? { ...d, stage: nextStage } : d)));

    try {
      await updateDealStage(dealId, nextStage);
      toast.success(`"${deal.name}" moved to ${nextStage}.`);
    } catch (err) {
      onDealsChange(previousDeals);
      toast.error(getApiErrorMessage(err, `Couldn't move "${deal.name}" — please try again.`));
    } finally {
      savingRef.current = false;
      setSavingId(null);
    }
  };

  const handleDragEnd = (event: DragEndEvent) => {
    setActiveDealId(null);
    if (event.over && DEAL_STAGES.includes(event.over.id as DealStage)) {
      void moveDeal(String(event.active.id), event.over.id as DealStage);
    }
  };

  return (
    <DndContext sensors={sensors} onDragStart={handleDragStart} onDragEnd={handleDragEnd} onDragCancel={() => setActiveDealId(null)}>
      <nav aria-label="Jump to pipeline stage" className="mb-3 flex flex-wrap gap-2">
        {DEAL_STAGES.map((stage) => (
          <button key={stage} type="button" onClick={() => {
            const board = boardRef.current;
            const column = board?.querySelector<HTMLElement>(`[data-stage="${stage}"]`);
            if (board && column) board.scrollTo({ left: column.getBoundingClientRect().left - board.getBoundingClientRect().left + board.scrollLeft, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
          }} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-border bg-card px-3 text-sm font-medium text-foreground hover:border-primary/40 hover:bg-primary/5 focus-visible:outline-2 focus-visible:outline-primary">
            <span className="size-2 rounded-full" style={{ backgroundColor: DEAL_STAGE_COLORS[stage.toLowerCase()] }} aria-hidden="true" />{stage}<span className="text-xs tabular-nums text-muted-foreground">{dealsByStage[stage].length}</span>
          </button>
        ))}
      </nav>
      <p role="status" className="mb-3 text-xs text-muted-foreground">{savingId ? 'Saving stage change…' : canUpdateStage ? 'Change stages with the menu on each card, or drag using its handle.' : 'Pipeline is read only. Open a deal to view its details.'}</p>
      <div ref={boardRef} role="region" aria-label="Sales pipeline board, scroll horizontally for more stages" tabIndex={0} className="flex gap-4 overflow-x-auto rounded-xl pb-4 outline-none focus-visible:ring-2 focus-visible:ring-ring">
        {DEAL_STAGES.map((stage) => (
          <KanbanColumn key={stage} stage={stage} deals={dealsByStage[stage]} canUpdateStage={canUpdateStage} savingId={savingId} onMove={moveDeal} />
        ))}
      </div>
      <DragOverlay>{activeDeal ? <DealCard deal={activeDeal} isDragging /> : null}</DragOverlay>
    </DndContext>
  );
}
