'use client';

import { formatDate as fmtDate, formatEnumLabel } from '@/lib/format';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import DashboardLayout from '@/components/DashboardLayout';
import PageHeader from '@/components/PageHeader';
import EmptyState from '@/components/EmptyState';
import ErrorState from '@/components/ErrorState';
import ConfirmDialog from '@/components/ConfirmDialog';
import Pagination from '@/components/Pagination';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import api from '@/lib/api';
import { getApiErrorMessage } from '@/lib/api-error';
import { buildSpreadsheetCsv, downloadTextFile } from '@/lib/csv';
import { cn } from '@/lib/utils';
import { sanitizePhoneIntl, validateEmail } from '@/lib/validation';
import { useNewIntent } from '@/hooks/useNewIntent';
import { Plus, Search, User, Upload, Loader2, Users, Trash2, FileUp, X, ChevronDown, ArrowDownUp, Mail, Phone, Sparkles, MessageCircle, UserPlus, CheckCircle2, FileText, AlertCircle, Download } from 'lucide-react';
import { toast } from 'sonner';

const LeadImportDialog = dynamic(() => import('@/components/LeadImportDialog'));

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
type LeadFormField = 'name' | 'company' | 'email';
type LeadFormErrors = Partial<Record<LeadFormField, string>>;

function SearchMatch({ text, query }: { text: string; query: string }) {
  const term = query.trim().toLocaleLowerCase();
  if (!term) return <>{text}</>;
  const parts: React.ReactNode[] = [];
  const searchable = text.toLocaleLowerCase();
  let start = 0;
  let index = searchable.indexOf(term);
  while (index !== -1) {
    parts.push(text.slice(start, index));
    parts.push(<mark key={index} className="rounded-sm bg-warning-wash px-0.5 text-foreground ring-1 ring-inset ring-warning/25">{text.slice(index, index + term.length)}</mark>);
    start = index + term.length;
    index = searchable.indexOf(term, start);
  }
  parts.push(text.slice(start));
  return <>{parts}</>;
}

function LeadListLoading() {
  return (
    <div role="status" aria-live="polite" aria-busy="true" className="p-4 sm:p-5">
      <p className="mb-4 flex items-center gap-2 text-sm font-medium text-muted-foreground"><Loader2 size={16} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />Loading your leads…</p>
      <div aria-hidden="true" className="space-y-3 animate-pulse motion-reduce:animate-none">
        {Array.from({ length: 5 }, (_, index) => (
          <div key={index} className="grid gap-3 rounded-xl border border-border/70 p-4 sm:grid-cols-[2fr_2fr_1fr_1fr] sm:items-center">
            <div className="flex items-center gap-3"><div className="size-9 shrink-0 rounded-lg bg-muted" /><div className="w-full space-y-2"><div className="h-3 w-3/4 rounded bg-muted" /><div className="h-2.5 w-1/2 rounded bg-muted" /></div></div>
            <div className="h-3 w-3/4 rounded bg-muted" /><div className="h-6 w-20 rounded-full bg-muted" /><div className="h-3 w-16 rounded bg-muted" />
          </div>
        ))}
      </div>
    </div>
  );
}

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
  const [formErrors, setFormErrors] = useState<LeadFormErrors>({});
  const [saveError, setSaveError] = useState('');
  const formRef = useRef<HTMLFormElement>(null);
  const [pdfFeedback, setPdfFeedback] = useState<{ name: string; state: 'loading' | 'success' | 'error'; message: string } | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [confirmTarget, setConfirmTarget] = useState<{ kind: 'delete' | 'convert'; lead: Lead } | null>(null);
  const [convertingId, setConvertingId] = useState<string | null>(null);

  const handlePdfUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    if (!file.name.toLowerCase().endsWith('.pdf') || (file.type && file.type !== 'application/pdf')) {
      setPdfFeedback({ name: file.name, state: 'error', message: 'Please choose a PDF document. Your existing entries have been kept.' });
      return;
    }

    setIsUploading(true);
    setPdfFeedback({ name: file.name, state: 'loading', message: 'Reading your PDF. Please wait before editing the form.' });
    setSaveError('');
    const formData = new FormData();
    formData.append('file', file);

    try {
      const res = await api.post('leads/analyze-pdf', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      const { name, company, email } = res.data;
      setNewLead({
        name: typeof name === 'string' && name !== 'Unknown' ? name : '',
        company: typeof company === 'string' && company !== 'Unknown' ? company : '',
        email: email || '',
        phone: '',
      });
      setFormErrors({});
      setPdfFeedback({ name: file.name, state: 'success', message: 'PDF checked. Review the details below and fill in anything missing before saving.' });
    } catch (err) {
      console.error('PDF Analysis Error:', err);
      setPdfFeedback({ name: file.name, state: 'error', message: `${getApiErrorMessage(err, 'Could not read this PDF.')} Your existing entries have been kept. Try again or enter the details by hand.` });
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
    if (savingLead || isUploading) return;
    const errors: LeadFormErrors = {};
    if (!newLead.name.trim()) errors.name = 'Enter the contact’s name.';
    if (!newLead.company.trim()) errors.company = 'Enter the company name.';
    const emailError = validateEmail(newLead.email);
    if (emailError) errors.email = emailError;
    setFormErrors(errors);
    setSaveError('');
    if (Object.keys(errors).length) {
      window.requestAnimationFrame(() => formRef.current?.querySelector<HTMLInputElement>('[aria-invalid="true"]')?.focus());
      return;
    }
    setSavingLead(true);
    try {
      await api.post('leads', Object.fromEntries(Object.entries(newLead).map(([key, value]) => [key, value.trim()])));
      setShowModal(false);
      setNewLead({ name: '', email: '', phone: '', company: '' });
      setPdfFeedback(null);
      setFormErrors({});
      toast.success('Lead created.');
      await fetchLeads();
    } catch (err) {
      setSaveError(getApiErrorMessage(err, 'Could not save this lead. Please try again.'));
    } finally {
      setSavingLead(false);
    }
  };

  const updateLeadField = (field: keyof typeof newLead, value: string) => {
    setNewLead((current) => ({ ...current, [field]: value }));
    setFormErrors((current) => ({ ...current, [field]: undefined }));
    setSaveError('');
  };

  const statusCounts = useMemo(() => STATUS_OPTIONS.map((option) => ({
    ...option,
    count: leads.filter((lead) => lead.status === option.value).length,
  })), [leads]);
  const overviewCards = [
    { label: 'Total leads', value: leads.length, detail: 'All contacts in your list', icon: Users, tone: 'bg-primary/10 text-primary' },
    { label: 'New leads', value: leads.filter((lead) => lead.status === 'new').length, detail: 'Ready for a first conversation', icon: UserPlus, tone: 'bg-info-wash text-info' },
    { label: 'Responded', value: leads.filter((lead) => lead.status === 'responded').length, detail: 'Contacts who have replied', icon: MessageCircle, tone: 'bg-success-wash text-success' },
    { label: 'High-scoring leads', value: leads.filter((lead) => (lead.salesAssessments?.[0]?.leadScore ?? -1) >= 75).length, detail: 'Latest AI score of 75 or above', icon: Sparkles, tone: 'bg-warning-wash text-warning' },
  ];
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
  const pageCount = Math.ceil(filteredLeads.length / pageSize);
  const currentPage = Math.min(page, Math.max(pageCount, 1));
  const visibleLeads = filteredLeads.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const clearFilters = () => { setSearchQuery(''); setStatusFilter('all'); setPage(1); };
  const exportLeads = () => {
    if (loading || loadError || filteredLeads.length === 0) return;
    const csv = buildSpreadsheetCsv(
      ['Name', 'Company', 'Email', 'Phone', 'Status', 'Created date'],
      filteredLeads.map((lead) => [lead.name, lead.company, lead.email, lead.phone, formatEnumLabel(lead.status), fmtDate(lead.createdAt)]),
    );
    downloadTextFile(`leads-${new Date().toISOString().slice(0, 10)}.csv`, `\uFEFF${csv}`);
    toast.success(`Exported ${filteredLeads.length} ${filteredLeads.length === 1 ? 'lead' : 'leads'}.`);
  };

  return (
    <DashboardLayout requiredModule="LEAD_GEN">
      <PageHeader
        title="Leads"
        description="Find, qualify, and follow up with every opportunity."
        icon={Users}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={exportLeads} disabled={loading || Boolean(loadError) || filteredLeads.length === 0} title="Download all leads matching the current search and status filter">
              <Download size={16} />
              Export leads
            </Button>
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

      {!loadError && (
        <section aria-label="Lead overview" className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {overviewCards.map(({ label, value, detail, icon: Icon, tone }) => (
            <div key={label} className="min-w-0 rounded-2xl border border-border bg-card p-4 shadow-sm sm:p-5">
              <div className="mb-3 flex items-start justify-between gap-2"><p className="text-xs font-semibold leading-5 text-muted-foreground sm:text-sm">{label}</p><span className={cn('flex size-8 shrink-0 items-center justify-center rounded-lg', tone)}><Icon size={16} aria-hidden="true" /></span></div>
              {loading ? <div className="my-1 h-8 w-12 animate-pulse rounded bg-muted motion-reduce:animate-none" aria-label="Loading count" /> : <p className="text-3xl font-bold tracking-tight text-foreground tabular-nums">{value}</p>}
              <p className="mt-2 text-xs leading-5 text-muted-foreground">{detail}</p>
            </div>
          ))}
        </section>
      )}

      {showImport && <LeadImportDialog
        open={showImport}
        onOpenChange={setShowImport}
        onImported={fetchLeads}
      />}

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
          {hasActiveFilters && (
            <div className="mt-3 flex flex-wrap items-center gap-2" role="group" aria-label="Active lead filters">
              <span className="text-xs font-medium text-muted-foreground">Filtered by:</span>
              {searchQuery.trim() && <button type="button" onClick={() => { setSearchQuery(''); setPage(1); }} aria-label={`Remove search filter: ${searchQuery.trim()}`} className="inline-flex min-h-10 max-w-full items-center gap-2 rounded-lg border border-border bg-muted/60 px-3 text-xs font-medium text-foreground hover:bg-muted focus-visible:outline-2 focus-visible:outline-primary"><span className="truncate">Search: {searchQuery.trim()}</span><X size={13} className="shrink-0" aria-hidden="true" /></button>}
              {statusFilter !== 'all' && <button type="button" onClick={() => { setStatusFilter('all'); setPage(1); }} aria-label="Remove status filter" className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-border bg-muted/60 px-3 text-xs font-medium text-foreground hover:bg-muted focus-visible:outline-2 focus-visible:outline-primary">Status: {STATUS_OPTIONS.find((option) => option.value === statusFilter)?.label}<X size={13} aria-hidden="true" /></button>}
            </div>
          )}
        </div>

        {loading ? (
          <LeadListLoading />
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
            <Table className="responsive-table lead-directory-table">
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="px-6 py-3 text-xs uppercase tracking-wider text-muted-foreground">Lead</TableHead>
                  <TableHead className="px-6 py-3 text-xs uppercase tracking-wider text-muted-foreground">Contact</TableHead>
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
                      <TableCell className="px-6 py-3.5 whitespace-normal md:min-w-44" data-label="Lead">
                        <div className="flex items-center gap-3">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/8 text-primary">
                            <User size={16} />
                          </div>
                          <div className="min-w-0">
                            <Link href={`/leads/${lead.id}`} className="block truncate rounded-sm font-semibold text-foreground transition hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50">
                              <SearchMatch text={lead.name} query={searchQuery} />
                            </Link>
                            {showCompanyLine && (
                              <div className="truncate text-xs text-muted-foreground" title={lead.company}><SearchMatch text={lead.company} query={searchQuery} /></div>
                            )}
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="max-w-64 px-6 py-3.5 text-sm whitespace-normal md:min-w-56" data-label="Contact">
                        <div className="space-y-1">
                        {lead.email ? (
                          <a
                            href={`mailto:${lead.email}`}
                            className="flex min-h-9 items-center gap-2 rounded-sm text-foreground underline-offset-2 transition-colors hover:text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                          >
                            <Mail size={14} className="shrink-0 text-muted-foreground" aria-hidden="true" /><span className="min-w-0 break-all"><SearchMatch text={lead.email} query={searchQuery} /></span>
                          </a>
                        ) : (
                          <span className="block text-xs text-muted-foreground">No email added</span>
                        )}
                        {lead.phone ? <a href={`tel:${lead.phone.replace(/[^+\d]/g, '')}`} className="flex min-h-9 items-center gap-2 rounded-sm text-foreground underline-offset-2 hover:text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"><Phone size={14} className="shrink-0 text-muted-foreground" aria-hidden="true" /><span className="min-w-0 break-all tabular-nums md:whitespace-nowrap"><SearchMatch text={lead.phone} query={searchQuery} /></span></a> : <span className="block text-xs text-muted-foreground">No phone added</span>}
                        </div>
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
                      <TableCell className="px-6 py-3.5 whitespace-normal md:min-w-44" data-label="AI Score">
                        {typeof assessment?.leadScore === 'number' ? (
                          <div className="min-w-0 space-y-2">
                          <span className={cn('inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1 text-xs font-bold ring-1 ring-inset', scoreClass(assessment.leadScore))}>
                            {assessment.leadScore}<span className="font-medium opacity-70">/ 100</span>
                            {assessment.priorityTier && (
                              <span className="opacity-70">&middot; {priorityLabel(assessment.priorityTier)}</span>
                            )}
                          </span>
                          <div role="meter" aria-label={`AI lead score for ${lead.name}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, Math.max(0, assessment.leadScore))} aria-valuetext={`${assessment.leadScore} out of 100`} className="h-1.5 w-full max-w-36 overflow-hidden rounded-full bg-muted"><div className={cn('h-full rounded-full', assessment.leadScore >= 75 ? 'bg-success' : assessment.leadScore >= 50 ? 'bg-warning' : 'bg-error')} style={{ width: `${Math.min(100, Math.max(0, assessment.leadScore))}%` }} /></div>
                          {assessment.recommendedNextAction && <p title={assessment.recommendedNextAction} className="max-w-48 text-xs leading-5 whitespace-normal text-muted-foreground"><span className="font-semibold text-foreground">Next: </span>{assessment.recommendedNextAction}</p>}
                          </div>
                        ) : (
                          <span className="text-xs text-muted-foreground">Not scored</span>
                        )}
                      </TableCell>
                      <TableCell className="px-6 py-3.5 text-sm whitespace-normal text-muted-foreground" data-label="Created">
                        <span className="whitespace-nowrap">{fmtDate(lead.createdAt)}</span>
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
        {!loading && !loadError && filteredLeads.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-muted/20 px-4 py-3">
            <p role="status" className="text-xs text-muted-foreground tabular-nums">Showing <strong className="text-foreground">{(currentPage - 1) * pageSize + 1}–{Math.min(currentPage * pageSize, filteredLeads.length)}</strong> of {filteredLeads.length} leads</p>
            <label className="flex min-h-11 items-center gap-2 text-xs font-medium text-muted-foreground">Leads per page<select value={pageSize} onChange={(event) => { setPageSize(Number(event.target.value)); setPage(1); }} className="h-11 rounded-lg border border-border bg-card px-3 text-base text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm">{[10, 25, 50].map((size) => <option key={size} value={size}>{size}</option>)}</select></label>
          </div>
        )}
        {!loading && !loadError && <Pagination
          page={currentPage}
          pageCount={pageCount}
          onPageChange={setPage}
        />}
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

      <Dialog open={showModal} onOpenChange={(open) => { if (!savingLead && !isUploading) { setShowModal(open); setFormErrors({}); setSaveError(''); } }}>
        <DialogContent showCloseButton={!savingLead && !isUploading} className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-lg" onEscapeKeyDown={(event) => { if (savingLead || isUploading) event.preventDefault(); }} onPointerDownOutside={(event) => { if (savingLead || isUploading) event.preventDefault(); }}>
          <DialogHeader>
            <DialogTitle>Create New Lead</DialogTitle>
            <DialogDescription>Add a contact by hand or fill in details from a PDF. Fields marked “Required” must be completed.</DialogDescription>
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
            <input id="lead-pdf-upload" type="file" className="absolute inset-0 h-full w-full cursor-pointer opacity-0" accept=".pdf,application/pdf" onChange={handlePdfUpload} disabled={isUploading || savingLead} aria-label="Choose a PDF to fill in lead details" aria-describedby={pdfFeedback ? 'lead-pdf-feedback' : undefined} />
          </label>

          {pdfFeedback && (
            <div id="lead-pdf-feedback" role={pdfFeedback.state === 'error' ? 'alert' : 'status'} className={cn('flex min-w-0 items-start gap-2 rounded-lg border p-3 text-xs leading-5', pdfFeedback.state === 'error' ? 'border-error/20 bg-error-wash text-error' : pdfFeedback.state === 'success' ? 'border-success/20 bg-success-wash text-foreground' : 'border-border bg-muted/50 text-muted-foreground')}>
              {pdfFeedback.state === 'loading' ? <Loader2 size={16} className="mt-0.5 shrink-0 animate-spin motion-reduce:animate-none" aria-hidden="true" /> : pdfFeedback.state === 'success' ? <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-success" aria-hidden="true" /> : <AlertCircle size={16} className="mt-0.5 shrink-0" aria-hidden="true" />}
              <div className="min-w-0"><p className="flex items-center gap-1.5 font-semibold"><FileText size={13} className="shrink-0" aria-hidden="true" /><span className="break-all">{pdfFeedback.name}</span></p><p>{pdfFeedback.message}</p></div>
            </div>
          )}

          <form ref={formRef} onSubmit={handleAddLead} noValidate className="space-y-4" aria-busy={savingLead || isUploading}>
            {saveError && <ErrorState message={saveError} />}
            <fieldset disabled={savingLead || isUploading} className="min-w-0 space-y-4 disabled:opacity-60">
            <legend className="sr-only">Lead contact details</legend>
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-1.5">
                <label htmlFor="lead-contact-name" className="flex flex-wrap items-center justify-between gap-1 text-sm font-medium text-foreground">Contact Name <span className="text-xs font-normal text-muted-foreground">Required</span></label>
                <Input
                  id="lead-contact-name"
                  type="text"
                  placeholder="John Doe"
                  value={newLead.name}
                  autoComplete="name"
                  onChange={(e) => updateLeadField('name', e.target.value)}
                  aria-invalid={Boolean(formErrors.name)}
                  aria-describedby={formErrors.name ? 'lead-name-error' : undefined}
                  required
                />
                {formErrors.name && <p id="lead-name-error" role="alert" className="text-xs text-error">{formErrors.name}</p>}
              </div>
              <div className="space-y-1.5">
                <label htmlFor="lead-company-name" className="flex flex-wrap items-center justify-between gap-1 text-sm font-medium text-foreground">Company Name <span className="text-xs font-normal text-muted-foreground">Required</span></label>
                <Input
                  id="lead-company-name"
                  type="text"
                  placeholder="Security Ops Inc"
                  value={newLead.company}
                  autoComplete="organization"
                  onChange={(e) => updateLeadField('company', e.target.value)}
                  aria-invalid={Boolean(formErrors.company)}
                  aria-describedby={formErrors.company ? 'lead-company-error' : undefined}
                  required
                />
                {formErrors.company && <p id="lead-company-error" role="alert" className="text-xs text-error">{formErrors.company}</p>}
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="lead-email" className="flex items-center justify-between gap-1 text-sm font-medium text-foreground">Email Address <span className="text-xs font-normal text-muted-foreground">Optional</span></label>
              <Input
                id="lead-email"
                type="email"
                placeholder="john@securityops.com"
                value={newLead.email}
                autoComplete="email"
                onChange={(e) => updateLeadField('email', e.target.value)}
                aria-invalid={Boolean(formErrors.email)}
                aria-describedby={formErrors.email ? 'lead-email-error' : undefined}
              />
              {formErrors.email && <p id="lead-email-error" role="alert" className="text-xs text-error">{formErrors.email}</p>}
            </div>

            <div className="space-y-1.5">
              <label htmlFor="lead-phone" className="flex items-center justify-between gap-1 text-sm font-medium text-foreground">Phone Number <span className="text-xs font-normal text-muted-foreground">Optional</span></label>
              <Input
                id="lead-phone"
                type="tel"
                inputMode="tel"
                placeholder="+14155551234"
                value={newLead.phone}
                autoComplete="tel"
                onChange={(e) => updateLeadField('phone', sanitizePhoneIntl(e.target.value))}
                aria-describedby="lead-phone-hint"
              />
              <p id="lead-phone-hint" className="text-xs text-muted-foreground">
                Include the country code so the number can be dialed from Sales Calls.
              </p>
            </div>
            </fieldset>

            <DialogFooter sticky className="mt-6">
              <Button type="button" variant="outline" onClick={() => { setShowModal(false); setFormErrors({}); setSaveError(''); }} disabled={savingLead || isUploading}>
                Cancel
              </Button>
              <Button type="submit" disabled={savingLead || isUploading} aria-busy={savingLead}>
                {savingLead ? <><Loader2 size={16} className="animate-spin" aria-hidden="true" /> Saving...</> : 'Save Lead'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}
