'use client';

import { formatDate as fmtDate } from '@/lib/format';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import DashboardLayout from '@/components/DashboardLayout';
import AiPlanNotice from '@/components/AiPlanNotice';
import PageHeader from '@/components/PageHeader';
import StatusBadge, { type StatusTone } from '@/components/StatusBadge';
import EmptyState from '@/components/EmptyState';
import LoadingState from '@/components/LoadingState';
import ErrorState from '@/components/ErrorState';
import SearchField from '@/components/SearchField';
import OverviewFilters from '@/components/OverviewFilters';
import Pagination from '@/components/Pagination';
import ConfirmDialog from '@/components/ConfirmDialog';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useAuth } from '@/context/AuthContext';
import { getApiErrorMessage } from '@/lib/api-error';
import { createRfp, deleteRfp, downloadRfpPdf, getRfps, Rfp } from '@/lib/rfp';
import { getRfpDeadline } from '@/lib/rfp-deadlines';
import {
  Copy,
  Download,
  Eye,
  FilePenLine,
  FileText,
  Loader2,
  Plus,
  Trash2,
  AlertTriangle,
  CalendarClock,
  CalendarDays,
  Search,
} from 'lucide-react';

const STATUS_TONE: Record<Rfp['status'], StatusTone> = {
  DRAFT: 'warning',
  GENERATED: 'primary',
  FINALIZED: 'success',
  EVALUATED: 'info',
  AWARDED: 'warning',
};

function formatDate(value: string | null) {
  if (!value) return '—';
  return fmtDate(value);
}

export default function RfpListPage() {
  const { can } = useAuth();
  const [rfps, setRfps] = useState<Rfp[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionId, setActionId] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [deadlineFilter, setDeadlineFilter] = useState('all');
  const [sortBy, setSortBy] = useState('newest');
  const [page, setPage] = useState(1);
  const [today, setToday] = useState<Date | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Rfp | null>(null);
  const deleteInFlight = useRef(false);

  const fetchData = async () => {
    setLoading(true);
    try {
      const data = await getRfps();
      setRfps(Array.isArray(data) ? data : []);
      setError('');
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not load RFPs.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  useEffect(() => {
    setToday(new Date());
    const interval = window.setInterval(() => setToday(new Date()), 60_000);
    return () => window.clearInterval(interval);
  }, []);

  const deadlines = useMemo(() => new Map(rfps.map((rfp) => [rfp.id, getRfpDeadline(rfp, today)])), [rfps, today]);
  const filteredRfps = useMemo(() => {
    const query = searchQuery.trim().toLocaleLowerCase();
    return rfps.filter((rfp) => {
      const matchesDeadline = deadlineFilter === 'all' ||
        (deadlineFilter === 'unscheduled' ? !rfp.dueDate : deadlines.get(rfp.id)?.kind === deadlineFilter);
      return matchesDeadline && (!query || [rfp.title, rfp.clientName, rfp.companyName, rfp.projectName].some((text) => text?.toLocaleLowerCase().includes(query)));
    }).sort((a, b) => {
      if (sortBy === 'title') return a.title.localeCompare(b.title);
      if (sortBy === 'deadline') {
        const aDue = a.dueDate ? Date.parse(a.dueDate) : Infinity;
        const bDue = b.dueDate ? Date.parse(b.dueDate) : Infinity;
        if (aDue !== bDue) return aDue - bDue;
      }
      return Date.parse(b.createdAt) - Date.parse(a.createdAt);
    });
  }, [rfps, deadlines, searchQuery, deadlineFilter, sortBy]);
  const currentPage = Math.min(page, Math.max(1, Math.ceil(filteredRfps.length / 10)));
  const visibleRfps = filteredRfps.slice((currentPage - 1) * 10, currentPage * 10);
  const clearFilters = () => { setSearchQuery(''); setDeadlineFilter('all'); setPage(1); };
  const deadlineOverview = [
    { key: 'all', label: 'All RFPs', count: rfps.length, detail: 'Your full RFP library', icon: FileText },
    { key: 'overdue', label: 'Overdue', count: rfps.filter((rfp) => deadlines.get(rfp.id)?.kind === 'overdue').length, detail: 'Deadlines that need attention', icon: AlertTriangle },
    { key: 'soon', label: 'Due this week', count: rfps.filter((rfp) => deadlines.get(rfp.id)?.kind === 'soon').length, detail: 'Due today or in the next 7 days', icon: CalendarClock },
    { key: 'unscheduled', label: 'No deadline', count: rfps.filter((rfp) => !rfp.dueDate).length, detail: 'A due date has not been set', icon: CalendarDays },
  ];

  const handleDuplicate = async (rfp: Rfp) => {
    setActionId(rfp.id);
    try {
      await createRfp({
        title: `${rfp.title} (Copy)`,
        clientName: rfp.clientName,
        companyName: rfp.companyName || undefined,
        industry: rfp.industry || undefined,
        projectName: rfp.projectName || undefined,
        dueDate: rfp.dueDate || undefined,
        startDate: rfp.startDate || undefined,
        endDate: rfp.endDate || undefined,
        estimatedBudget: rfp.estimatedBudget ?? undefined,
        securityTypes: rfp.securityTypes,
        numberOfLocations: rfp.numberOfLocations ?? undefined,
        address: rfp.address || undefined,
        operatingHours: rfp.operatingHours || undefined,
        guardsRequired: rfp.guardsRequired ?? undefined,
        additionalRequirements: rfp.additionalRequirements || undefined,
        generatedContent: rfp.generatedContent || undefined,
        status: 'DRAFT',
      });
      toast.success('RFP duplicated.');
      fetchData();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Could not duplicate this RFP.'));
    } finally {
      setActionId('');
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget || deleteInFlight.current) return;
    const rfp = deleteTarget;
    deleteInFlight.current = true;
    setActionId(rfp.id);
    try {
      await deleteRfp(rfp.id);
      setRfps((current) => current.filter((item) => item.id !== rfp.id));
      toast.success('RFP deleted.');
      setDeleteTarget(null);
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Could not delete this RFP.'));
    } finally {
      setActionId('');
      deleteInFlight.current = false;
    }
  };

  const handleDownload = async (rfp: Rfp) => {
    setActionId(rfp.id);
    try {
      await downloadRfpPdf(rfp.id, rfp.title);
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Could not download PDF.'));
    } finally {
      setActionId('');
    }
  };

  return (
    <DashboardLayout requiredModule="LEAD_GEN" requiredPermissions="rfp.view">
      <AiPlanNotice feature="AI RFP and proposal generation" />
      <PageHeader
        title="RFP Management"
        description="Create, generate, and manage Requests for Proposal."
        actions={
          can('rfp.create') && (
            <Button asChild>
              <Link href="/rfp/new">
                <Plus size={16} />
                Create RFP
              </Link>
            </Button>
          )
        }
      />

      {error && (
        <div className="mb-6">
          <ErrorState message={error} onRetry={fetchData} />
        </div>
      )}

      {!loading && !error && rfps.length > 0 && (
        <>
          <OverviewFilters label="RFP deadline overview" items={deadlineOverview} value={deadlineFilter} onChange={(value) => { setDeadlineFilter(value); setPage(1); }} />
          <div className="mb-5 rounded-2xl border border-border bg-card p-4 shadow-sm">
            <div className="grid items-end gap-3 sm:grid-cols-[minmax(0,1fr)_200px]">
              <SearchField label="Search RFPs" value={searchQuery} onChange={(value) => { setSearchQuery(value); setPage(1); }} placeholder="Search title, client, company, or project" />
              <label className="block space-y-1"><span className="text-eyebrow">Sort RFPs</span>
                <select value={sortBy} onChange={(event) => { setSortBy(event.target.value); setPage(1); }} className="h-10 w-full rounded-lg border border-input bg-card px-3 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  <option value="newest">Newest first</option><option value="deadline">Nearest deadline</option><option value="title">Title A to Z</option>
                </select>
              </label>
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
              <p role="status">Showing {filteredRfps.length} of {rfps.length} RFPs</p>
              {(searchQuery.trim() || deadlineFilter !== 'all') && <Button variant="ghost" size="sm" onClick={clearFilters}>Clear filters</Button>}
            </div>
          </div>
        </>
      )}

      <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
        {loading ? (
          <LoadingState label="Loading RFPs..." />
        ) : error ? null : rfps.length === 0 ? (
          <EmptyState
            icon={FileText}
            title="No RFPs yet"
            description='Use the "Create RFP" button to draft your first Request for Proposal.'
          />
        ) : filteredRfps.length === 0 ? (
          <EmptyState icon={Search} title="No matching RFPs" description="Try another search or deadline filter." action={<Button variant="outline" onClick={clearFilters}>Clear filters</Button>} />
        ) : (
          <div className="overflow-x-auto">
            <Table className="responsive-table">
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="px-6 py-3 text-xs uppercase tracking-wider text-muted-foreground">Title</TableHead>
                  <TableHead className="px-6 py-3 text-xs uppercase tracking-wider text-muted-foreground">Client</TableHead>
                  <TableHead className="px-6 py-3 text-xs uppercase tracking-wider text-muted-foreground">Due Date</TableHead>
                  <TableHead className="px-6 py-3 text-xs uppercase tracking-wider text-muted-foreground">Status</TableHead>
                  <TableHead className="px-6 py-3 text-xs uppercase tracking-wider text-muted-foreground">Created By</TableHead>
                  <TableHead className="px-6 py-3 text-xs uppercase tracking-wider text-muted-foreground">Created Date</TableHead>
                  <TableHead className="px-6 py-3 text-right text-xs uppercase tracking-wider text-muted-foreground">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {visibleRfps.map((rfp) => (
                  <TableRow key={rfp.id}>
                    <TableCell className="px-6 py-4 whitespace-normal" data-label="Title">
                      <div className="font-semibold text-foreground">{rfp.title}</div>
                      {rfp.projectName && <div className="mt-1 text-sm text-muted-foreground">{rfp.projectName}</div>}
                    </TableCell>
                    <TableCell className="px-6 py-4 text-sm whitespace-normal text-foreground" data-label="Client">
                      <div>{rfp.clientName}</div>
                      {rfp.companyName && <div className="mt-1 text-muted-foreground">{rfp.companyName}</div>}
                    </TableCell>
                    <TableCell className="px-6 py-4 text-sm whitespace-normal text-foreground" data-label="Due Date">
                      {formatDate(rfp.dueDate)}
                      {deadlines.get(rfp.id) && <div className="mt-1"><StatusBadge label={deadlines.get(rfp.id)!.label} tone={deadlines.get(rfp.id)!.kind === 'overdue' ? 'error' : 'warning'} /></div>}
                    </TableCell>
                    <TableCell className="px-6 py-4 whitespace-normal" data-label="Status">
                      <StatusBadge label={rfp.status} tone={STATUS_TONE[rfp.status]} />
                    </TableCell>
                    <TableCell className="px-6 py-4 text-sm whitespace-normal text-foreground" data-label="Created By">
                      {rfp.createdByUser?.name || rfp.createdByUser?.email || '—'}
                    </TableCell>
                    <TableCell className="px-6 py-4 text-sm whitespace-normal text-foreground" data-label="Created Date">
                      {formatDate(rfp.createdAt)}
                    </TableCell>
                    <TableCell className="px-6 py-4 text-right whitespace-normal" data-label="Actions">
                      <div className="flex flex-wrap justify-end gap-2">
                        <Button asChild variant="outline" size="icon-sm" title="View">
                          <Link href={`/rfp/${rfp.id}`}>
                            <Eye size={16} />
                          </Link>
                        </Button>
                        {can('rfp.update') && (
                          <Button asChild variant="outline" size="icon-sm" title="Edit">
                            <Link href={`/rfp/${rfp.id}/edit`}>
                              <FilePenLine size={16} />
                            </Link>
                          </Button>
                        )}
                        <Button
                          variant="outline"
                          size="icon-sm"
                          title="Duplicate"
                          onClick={() => handleDuplicate(rfp)}
                          disabled={actionId === rfp.id || !can('rfp.create')}
                        >
                          {actionId === rfp.id ? <Loader2 className="animate-spin" size={16} /> : <Copy size={16} />}
                        </Button>
                        <Button
                          variant="outline"
                          size="icon-sm"
                          title="Export PDF"
                          onClick={() => handleDownload(rfp)}
                          disabled={actionId === rfp.id}
                        >
                          <Download size={16} />
                        </Button>
                        {can('rfp.delete') && (
                          <Button
                            variant="outline"
                            size="icon-sm"
                            title="Delete"
                            onClick={() => setDeleteTarget(rfp)}
                            disabled={actionId === rfp.id}
                            className="border-error/20 bg-error-wash text-error hover:bg-error-wash hover:text-error"
                          >
                            <Trash2 size={16} />
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </div>
      {!loading && !error && <Pagination page={currentPage} pageCount={Math.ceil(filteredRfps.length / 10)} onPageChange={setPage} summary={`Showing ${(currentPage - 1) * 10 + 1}-${Math.min(currentPage * 10, filteredRfps.length)} of ${filteredRfps.length} RFPs`} />}
      <ConfirmDialog open={deleteTarget !== null} onOpenChange={(open) => { if (!open) setDeleteTarget(null); }} title="Delete RFP?" description={<>Permanently delete <strong className="break-words text-foreground">{deleteTarget?.title}</strong>? This cannot be undone.</>} confirmLabel="Delete RFP" destructive loading={deleteTarget !== null && actionId === deleteTarget.id} onConfirm={handleDelete} />
    </DashboardLayout>
  );
}
