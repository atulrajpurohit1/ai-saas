'use client';

import { formatDate as fmtDate } from '@/lib/format';
import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import DashboardLayout from '@/components/DashboardLayout';
import PageHeader from '@/components/PageHeader';
import EmptyState from '@/components/EmptyState';
import LoadingState from '@/components/LoadingState';
import ErrorState from '@/components/ErrorState';
import ConfirmDialog from '@/components/ConfirmDialog';
import Pagination from '@/components/Pagination';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import api from '@/lib/api';
import { getApiErrorMessage } from '@/lib/api-error';
import { cn } from '@/lib/utils';
import { sanitizePhoneIntl, validateEmail } from '@/lib/validation';
import { useNewIntent } from '@/hooks/useNewIntent';
import { Plus, Search, User, Upload, Loader2, Users, Trash2, FileUp, X, ChevronDown, ArrowDownUp } from 'lucide-react';
import LeadImportDialog from '@/components/LeadImportDialog';
import { toast } from 'sonner';

interface Lead {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  company: string;
  status: string;
  createdAt: string;
  salesAssessments?: Array<{
    leadScore: number | null;
    priorityTier: string | null;
    closeReadinessScore: number | null;
    discoveryQualityScore: number | null;
    recommendedNextAction: string | null;
    createdAt: string;
  }>;
}

const scoreClass = (score?: number | null) => {
  if ((score || 0) >= 75) return 'bg-success-wash text-success ring-success/20';
  if ((score || 0) >= 50) return 'bg-warning-wash text-warning ring-warning/20';
  if (typeof score === 'number') return 'bg-error-wash text-error ring-error/20';
  return 'bg-muted text-muted-foreground ring-border';
};

const priorityLabel = (value?: string | null) => (value ? value.toUpperCase() : 'UNSCORED');

const STATUS_TONE_CLASSES: Record<string, string> = {
  new: 'bg-info-wash text-info',
  contacted: 'bg-warning-wash text-warning',
  proposal_sent: 'bg-primary/8 text-primary',
  responded: 'bg-success-wash text-success',
  closed: 'bg-muted text-muted-foreground',
};

const statusToneClass = (status: string) => STATUS_TONE_CLASSES[status] || 'bg-success-wash text-success';
const STATUS_OPTIONS = [
  { value: 'new', label: 'New' },
  { value: 'contacted', label: 'Contacted' },
  { value: 'proposal_sent', label: 'Proposal sent' },
  { value: 'responded', label: 'Responded' },
  { value: 'closed', label: 'Closed' },
] as const;
type LeadSort = 'newest' | 'oldest' | 'name' | 'score';
const LEADS_PER_PAGE = 10;

export default function LeadsPage() {
  const [leads, setLeads] = useState<Lead[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [newLead, setNewLead] = useState({ name: '', email: '', phone: '', company: '' });
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sortBy, setSortBy] = useState<LeadSort>('newest');
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [savingStatusId, setSavingStatusId] = useState<string | null>(null);
  const [savingLead, setSavingLead] = useState(false);
  const [page, setPage] = useState(1);
  const [confirmTarget, setConfirmTarget] = useState<{ kind: 'delete' | 'convert'; lead: Lead } | null>(null);
  const [convertingId, setConvertingId] = useState<string | null>(null);

  const handlePdfUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploading(true);
    const formData = new FormData();
    formData.append('file', file);

    try {
      const res = await api.post('leads/analyze-pdf', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      const { name, company, email } = res.data;
      setNewLead({
        name: name !== 'Unknown' ? name : '',
        company: company !== 'Unknown' ? company : '',
        email: email || '',
        phone: '',
      });
    } catch (err) {
      console.error('PDF Analysis Error:', err);
      toast.error(getApiErrorMessage(err, 'Could not analyze this PDF.'));
    } finally {
      setIsUploading(false);
    }
  };

  const handleStatusChange = async (leadId: string, newStatus: string) => {
    const lead = leads.find((item) => item.id === leadId);
    if (!lead || lead.status === newStatus) return;
    setSavingStatusId(leadId);
    setLeads((current) => current.map((item) => item.id === leadId ? { ...item, status: newStatus } : item));
    try {
      await api.patch(`leads/${leadId}/status`, { status: newStatus });
      toast.success(`${lead.name} marked ${STATUS_OPTIONS.find((option) => option.value === newStatus)?.label.toLowerCase() || newStatus}.`);
    } catch (err) {
      setLeads((current) => current.map((item) => item.id === leadId ? { ...item, status: lead.status } : item));
      toast.error(getApiErrorMessage(err, 'Could not update lead status.'));
    } finally {
      setSavingStatusId(null);
    }
  };

  const handleDeleteLead = async (leadId: string, leadName: string) => {
    setDeletingId(leadId);
    try {
      await api.delete(`leads/${leadId}`);
      setLeads((prev) => prev.filter((lead) => lead.id !== leadId));
      toast.success(`${leadName} deleted.`);
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Could not delete lead.'));
    } finally {
      setDeletingId(null);
      setConfirmTarget(null);
    }
  };

  const handleConvertLead = async (lead: Lead) => {
    setConvertingId(lead.id);
    try {
      await api.post(`deals/convert/${lead.id}`);
      toast.success(`${lead.name} converted to a deal.`);
      await fetchLeads();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Could not convert lead.'));
    } finally {
      setConvertingId(null);
      setConfirmTarget(null);
    }
  };

  const fetchLeads = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await api.get('leads');
      setLeads(res.data);
    } catch (err) {
      console.error(err);
      setLoadError(getApiErrorMessage(err, "Couldn't load leads."));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLeads();
  }, []);

  useNewIntent(() => setShowModal(true));

  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.get('import') !== '1') return;
    setShowImport(true);
    url.searchParams.delete('import');
    window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
  }, []);

  const handleAddLead = async (e: React.FormEvent) => {
    e.preventDefault();
    const emailError = validateEmail(newLead.email);
    if (emailError) {
      toast.error(emailError);
      return;
    }
    setSavingLead(true);
    try {
      await api.post('leads', newLead);
      setShowModal(false);
      setNewLead({ name: '', email: '', phone: '', company: '' });
      toast.success('Lead created.');
      await fetchLeads();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Could not create lead.'));
    } finally {
      setSavingLead(false);
    }
  };

  const statusCounts = useMemo(() => STATUS_OPTIONS.map((option) => ({
    ...option,
    count: leads.filter((lead) => lead.status === option.value).length,
  })), [leads]);
  const filteredLeads = useMemo(() => {
    const query = searchQuery.trim().toLocaleLowerCase();
    return leads.filter((lead) => {
      if (statusFilter !== 'all' && lead.status !== statusFilter) return false;
      return !query || [lead.name, lead.company, lead.email || '', lead.phone || '']
        .some((value) => value.toLocaleLowerCase().includes(query));
    }).sort((a, b) => {
      if (sortBy === 'name') return a.name.localeCompare(b.name);
      if (sortBy === 'score') return (b.salesAssessments?.[0]?.leadScore ?? -1) - (a.salesAssessments?.[0]?.leadScore ?? -1);
      const dateDifference = new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      return sortBy === 'oldest' ? -dateDifference : dateDifference;
    });
  }, [leads, searchQuery, statusFilter, sortBy]);
  const hasActiveFilters = Boolean(searchQuery.trim() || statusFilter !== 'all');
  const pageCount = Math.ceil(filteredLeads.length / LEADS_PER_PAGE);
  const currentPage = Math.min(page, Math.max(pageCount, 1));
  const visibleLeads = filteredLeads.slice((currentPage - 1) * LEADS_PER_PAGE, currentPage * LEADS_PER_PAGE);
  const clearFilters = () => { setSearchQuery(''); setStatusFilter('all'); setPage(1); };

  return (
    <DashboardLayout requiredModule="LEAD_GEN">
      <PageHeader
        title="Leads"
        description="Find, qualify, and follow up with every opportunity."
        icon={Users}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => setShowImport(true)}>
              <FileUp size={16} />
              Import from CRM
            </Button>
            <Button onClick={() => setShowModal(true)}>
              <Plus size={16} />
              Add New Lead
            </Button>
          </div>
        }
      />

      <LeadImportDialog
        open={showImport}
        onOpenChange={setShowImport}
        onImported={fetchLeads}
      />

      <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
        <div className="border-b border-border bg-card p-4 sm:p-5">
          <div className="flex flex-col gap-3 md:flex-row md:items-center">
          <div className="group relative w-full md:max-w-md md:flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground transition-colors group-focus-within:text-primary" size={16} />
            <Input
              type="text"
              aria-label="Search leads by name, company, email, or phone"
              placeholder="Search name, company, email, or phone"
              value={searchQuery}
              onChange={(e) => { setSearchQuery(e.target.value); setPage(1); }}
              onKeyDown={(e) => {
                if (e.key === 'Escape' && searchQuery) {
                  e.preventDefault();
                  setSearchQuery('');
                  setPage(1);
                }
              }}
              className={cn('h-11 pl-9', searchQuery && 'pr-9')}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => { setSearchQuery(''); setPage(1); }}
                aria-label="Clear search"
                className="absolute right-1 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground transition hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 active:scale-95 motion-reduce:transition-none motion-reduce:active:scale-100"
              >
                <X size={14} aria-hidden="true" />
              </button>
            )}
          </div>
          <div className="relative flex items-center gap-2 md:ml-auto">
            <ArrowDownUp size={15} className="pointer-events-none absolute left-3 text-muted-foreground" aria-hidden="true" />
            <select
              aria-label="Sort leads"
              value={sortBy}
              onChange={(event) => { setSortBy(event.target.value as LeadSort); setPage(1); }}
              className="h-11 w-full appearance-none rounded-lg border border-border bg-background pl-9 pr-9 text-sm font-medium text-foreground outline-none transition-colors hover:border-primary/30 focus-visible:ring-2 focus-visible:ring-ring/50 md:w-44"
            >
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
              <option value="name">Name A–Z</option>
              <option value="score">Highest score</option>
            </select>
            <ChevronDown size={14} className="pointer-events-none absolute right-3 text-muted-foreground" aria-hidden="true" />
          </div>
          </div>
          {!loading && !loadError && leads.length > 0 && (
            <div className="mt-4 flex flex-wrap items-center gap-2" role="group" aria-label="Filter leads by status">
              {[{ value: 'all', label: 'All', count: leads.length }, ...statusCounts].map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => { setStatusFilter(option.value); setPage(1); }}
                  aria-pressed={statusFilter === option.value}
                  className={cn('inline-flex min-h-10 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50', statusFilter === option.value ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-background text-muted-foreground hover:border-primary/40 hover:text-foreground')}
                >
                  {option.label}<span className={cn('rounded-full px-1.5 py-0.5 tabular-nums', statusFilter === option.value ? 'bg-white/20' : 'bg-muted')}>{option.count}</span>
                </button>
              ))}
            </div>
          )}
          {!loading && !loadError && leads.length > 0 && (
            <div className="mt-4 flex min-h-7 flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
              <p role="status" aria-live="polite">Showing <strong className="font-semibold text-foreground">{filteredLeads.length}</strong> of {leads.length} leads</p>
              {hasActiveFilters && <button type="button" onClick={clearFilters} className="inline-flex min-h-8 items-center gap-1 font-semibold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"><X size={13} aria-hidden="true" /> Clear filters</button>}
            </div>
          )}
        </div>

        {loading ? (
          <LoadingState label="Loading leads…" />
        ) : loadError ? (
          <div className="p-4">
            <ErrorState message={loadError} onRetry={fetchLeads} />
          </div>
        ) : leads.length === 0 ? (
          <EmptyState
            icon={Users}
            title="No leads yet"
            description="Add a lead by hand, or use AI Prospect Search to find security buyers and import them here."
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <Button onClick={() => setShowModal(true)}>
                  <Plus size={16} />
                  Add New Lead
                </Button>
                <Button asChild variant="outline">
                  <Link href="/prospect-search">
                    <Search size={16} />
                    Find Prospects
                  </Link>
                </Button>
              </div>
            }
          />
        ) : filteredLeads.length === 0 ? (
          <EmptyState
            icon={Search}
            title="No matching leads"
            description="No leads match these filters. Try another search or status."
            action={
              <Button variant="outline" onClick={clearFilters}>
                <X size={16} />
                Clear filters
              </Button>
            }
          />
        ) : (
          <div>
            <Table className="responsive-table">
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="px-6 py-3 text-xs uppercase tracking-wider text-muted-foreground">Lead</TableHead>
                  <TableHead className="px-6 py-3 text-xs uppercase tracking-wider text-muted-foreground">Email</TableHead>
                  <TableHead className="px-6 py-3 text-xs uppercase tracking-wider text-muted-foreground">Status</TableHead>
                  <TableHead className="px-6 py-3 text-xs uppercase tracking-wider text-muted-foreground">AI Score</TableHead>
                  <TableHead className="px-6 py-3 text-xs uppercase tracking-wider text-muted-foreground">Created</TableHead>
                  <TableHead className="px-6 py-3" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {visibleLeads.map((lead) => {
                  const assessment = lead.salesAssessments?.[0];
                  // Prospect-imported leads often have no distinct contact name
                  // (it falls back to the company name) - showing the same
                  // string twice adds noise, not information.
                  const showCompanyLine = lead.company && lead.company !== lead.name;

                  return (
                    <TableRow key={lead.id} className="group/row">
                      <TableCell className="px-6 py-3.5 whitespace-normal" data-label="Lead">
                        <div className="flex items-center gap-3">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/8 text-primary">
                            <User size={16} />
                          </div>
                          <div className="min-w-0">
                            <Link href={`/leads/${lead.id}`} className="block truncate rounded-sm font-semibold text-foreground transition hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50">
                              {lead.name}
                            </Link>
                            {showCompanyLine && (
                              <div className="truncate text-xs text-muted-foreground">{lead.company}</div>
                            )}
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="max-w-64 px-6 py-3.5 text-sm whitespace-normal" data-label="Email">
                        {lead.email ? (
                          <a
                            href={`mailto:${lead.email}`}
                            className="break-all rounded-sm text-foreground underline-offset-2 transition-colors hover:text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                          >
                            {lead.email}
                          </a>
                        ) : (
                          <span className="text-muted-foreground">Not provided</span>
                        )}
                      </TableCell>
                      <TableCell className="px-6 py-3.5 whitespace-normal" data-label="Status">
                        <div
                          className={cn(
                            'relative inline-flex items-center rounded-full transition hover:brightness-95',
                            statusToneClass(lead.status),
                          )}
                        >
                          <select
                            value={lead.status}
                            onChange={(e) => handleStatusChange(lead.id, e.target.value)}
                            disabled={savingStatusId === lead.id}
                            aria-label={`Change status for ${lead.name}`}
                            className="cursor-pointer appearance-none rounded-full border-0 bg-transparent py-1 pl-3 pr-7 text-xs font-semibold uppercase tracking-tight text-inherit outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          >
                            {STATUS_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                          </select>
                          {savingStatusId === lead.id
                            ? <Loader2 size={12} aria-hidden="true" className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 animate-spin" />
                            : <ChevronDown size={12} aria-hidden="true" className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 opacity-70" />}
                        </div>
                      </TableCell>
                      <TableCell className="px-6 py-3.5 whitespace-normal" data-label="AI Score">
                        {typeof assessment?.leadScore === 'number' ? (
                          <span className={cn('inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1 text-xs font-bold ring-1 ring-inset', scoreClass(assessment.leadScore))}>
                            {assessment.leadScore}
                            {assessment.priorityTier && (
                              <span className="opacity-70">&middot; {priorityLabel(assessment.priorityTier)}</span>
                            )}
                          </span>
                        ) : (
                          <span className="text-xs text-muted-foreground">Not scored</span>
                        )}
                      </TableCell>
                      <TableCell className="px-6 py-3.5 text-sm whitespace-normal text-muted-foreground" data-label="Created">
                        {fmtDate(lead.createdAt)}
                      </TableCell>
                      <TableCell className="px-6 py-3.5 text-right whitespace-normal" data-label="Actions">
                        <div className="flex items-center justify-end gap-2">
                          <Button asChild variant="outline" size="sm">
                            <Link href={`/leads/${lead.id}`}>Details</Link>
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            className="border-success/20 bg-success-wash text-success hover:bg-success-wash hover:text-success"
                            disabled={convertingId === lead.id}
                            onClick={() => setConfirmTarget({ kind: 'convert', lead })}
                            aria-label={`Convert ${lead.name} to a deal`}
                          >
                            {convertingId === lead.id ? <Loader2 size={14} className="animate-spin" aria-hidden="true" /> : null}
                            Convert
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            className="border-error/20 bg-error-wash text-error hover:bg-error-wash hover:text-error"
                            disabled={deletingId === lead.id}
                            onClick={() => setConfirmTarget({ kind: 'delete', lead })}
                            aria-label={`Delete ${lead.name}`}
                          >
                            {deletingId === lead.id ? (
                              <Loader2 size={14} className="animate-spin" />
                            ) : (
                              <Trash2 size={14} />
                            )}
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}
        <Pagination
          page={currentPage}
          pageCount={pageCount}
          onPageChange={setPage}
          summary={`Showing ${filteredLeads.length ? (currentPage - 1) * LEADS_PER_PAGE + 1 : 0}–${Math.min(currentPage * LEADS_PER_PAGE, filteredLeads.length)} of ${filteredLeads.length} leads`}
        />
      </div>

      <ConfirmDialog
        open={confirmTarget !== null}
        onOpenChange={(open) => { if (!open) setConfirmTarget(null); }}
        title={confirmTarget?.kind === 'delete' ? `Delete ${confirmTarget.lead.name}?` : `Convert ${confirmTarget?.lead.name} to a deal?`}
        description={confirmTarget?.kind === 'delete' ? 'This lead will be permanently deleted.' : 'This creates a deal from the lead.'}
        confirmLabel={confirmTarget?.kind === 'delete' ? 'Delete lead' : 'Convert to deal'}
        destructive={confirmTarget?.kind === 'delete'}
        loading={Boolean(deletingId || convertingId)}
        onConfirm={() => {
          if (!confirmTarget) return;
          return confirmTarget.kind === 'delete'
            ? handleDeleteLead(confirmTarget.lead.id, confirmTarget.lead.name)
            : handleConvertLead(confirmTarget.lead);
        }}
      />

      <Dialog open={showModal} onOpenChange={setShowModal}>
        <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Create New Lead</DialogTitle>
          </DialogHeader>

          <label htmlFor="lead-pdf-upload" className="relative block cursor-pointer overflow-hidden rounded-xl border border-dashed border-primary/25 bg-primary/[0.04] p-5 transition hover:bg-primary/[0.06] focus-within:ring-2 focus-within:ring-ring/50">
            <div className="relative z-10 flex items-center gap-4">
              <div className={cn('flex h-11 w-11 items-center justify-center rounded-lg', isUploading ? 'bg-primary/15' : 'bg-primary/10 text-primary')}>
                {isUploading ? <Loader2 size={20} className="animate-spin text-primary" /> : <Upload size={20} className="text-primary" />}
              </div>
              <div>
                <h4 className="text-sm font-semibold text-foreground">{isUploading ? 'AI is analyzing document...' : 'Populate from PDF'}</h4>
                <p className="text-xs text-muted-foreground">Auto-fill form fields using AI document analysis</p>
              </div>
            </div>
            <input id="lead-pdf-upload" type="file" className="absolute inset-0 h-full w-full cursor-pointer opacity-0" accept=".pdf,application/pdf" onChange={handlePdfUpload} disabled={isUploading} />
          </label>

          <form onSubmit={handleAddLead} className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-1.5">
                <label htmlFor="lead-contact-name" className="text-sm font-medium text-muted-foreground">Contact Name</label>
                <Input
                  id="lead-contact-name"
                  type="text"
                  placeholder="John Doe"
                  value={newLead.name}
                  onChange={(e) => setNewLead({ ...newLead, name: e.target.value })}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="lead-company-name" className="text-sm font-medium text-muted-foreground">Company Name</label>
                <Input
                  id="lead-company-name"
                  type="text"
                  placeholder="Security Ops Inc"
                  value={newLead.company}
                  onChange={(e) => setNewLead({ ...newLead, company: e.target.value })}
                  required
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="lead-email" className="text-sm font-medium text-muted-foreground">Email Address</label>
              <Input
                id="lead-email"
                type="email"
                placeholder="john@securityops.com"
                value={newLead.email}
                onChange={(e) => setNewLead({ ...newLead, email: e.target.value })}
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="lead-phone" className="text-sm font-medium text-muted-foreground">Phone Number</label>
              <Input
                id="lead-phone"
                type="tel"
                inputMode="tel"
                placeholder="+14155551234"
                value={newLead.phone}
                onChange={(e) => setNewLead({ ...newLead, phone: sanitizePhoneIntl(e.target.value) })}
              />
              <p className="text-xs text-muted-foreground">
                Include the country code so the number can be dialed from Sales Calls.
              </p>
            </div>

            <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
              <Button type="button" variant="outline" onClick={() => setShowModal(false)} disabled={savingLead}>
                Cancel
              </Button>
              <Button type="submit" disabled={savingLead || isUploading}>
                {savingLead ? <><Loader2 size={16} className="animate-spin" aria-hidden="true" /> Saving...</> : 'Save Lead'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}
