'use client';

import { formatDate as fmtDate } from '@/lib/format';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import DashboardLayout from '@/components/DashboardLayout';
import PageHeader from '@/components/PageHeader';
import LoadingState from '@/components/LoadingState';
import EmptyState from '@/components/EmptyState';
import ErrorState from '@/components/ErrorState';
import ConfirmDialog from '@/components/ConfirmDialog';
import BranchSelect, { BranchBadge } from '@/components/BranchSelect';
import InsuranceAdvisoryBanner from '@/components/InsuranceAdvisoryBanner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import SearchField from '@/components/SearchField';
import Pagination from '@/components/Pagination';
import api from '@/lib/api';
import { getApiErrorMessage } from '@/lib/api-error';
import { sanitizePhone, validateEmail, validatePhone } from '@/lib/validation';
import { branchParams, BranchSummary } from '@/lib/branches';
import { FieldAccessMap, getEffectiveFieldPermissions } from '@/lib/field-permissions';
import { useNewIntent } from '@/hooks/useNewIntent';
import { Plus, Search, User, Mail, Phone, Building, Edit2, Folder, FileText, Download, Trash2, Loader2, Users } from 'lucide-react';

interface Client {
  id: string;
  name: string;
  companyName: string;
  email: string;
  phone: string;
  billingNotes?: string | null;
  internalNotes?: string | null;
  reportEmailEnabled?: boolean;
  reportEmailMode?: 'MANUAL' | 'AUTOMATIC';
  reportEmailCc?: string | null;
  branchId?: string | null;
  branch?: BranchSummary | null;
  createdAt: string;
  users: { email: string }[];
}

interface SharedDocument {
  id: string;
  name: string;
  url: string;
  description?: string;
  createdAt: string;
}

const fieldInputClass =
  'min-h-24 w-full resize-y rounded-md border border-input bg-transparent px-3 py-2 text-base sm:text-sm shadow-xs outline-none transition focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-60';
const selectClass = 'h-11 w-full rounded-lg border border-input bg-card px-3 text-base text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm';
const CLIENTS_PER_PAGE = 10;
type PortalFilter = 'all' | 'active' | 'not-enabled';
type ClientSort = 'name' | 'company' | 'newest';

export default function ClientsPage() {
  const [clients, setClients] = useState<Client[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [isEditing, setIsEditing] = useState<string | null>(null);
  const [selectedBranchId, setSelectedBranchId] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [portalFilter, setPortalFilter] = useState<PortalFilter>('all');
  const [sortBy, setSortBy] = useState<ClientSort>('name');
  const [page, setPage] = useState(1);
  const [loadError, setLoadError] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const clientRequest = useRef(0);
  const documentRequest = useRef(0);
  const [fieldAccess, setFieldAccess] = useState<FieldAccessMap>({});
  const [formData, setFormData] = useState({
    name: '',
    companyName: '',
    email: '',
    phone: '',
    branch_id: '',
    billing_notes: '',
    internal_notes: '',
    reportEmailEnabled: false,
    reportEmailMode: 'MANUAL' as 'MANUAL' | 'AUTOMATIC',
    reportEmailCc: '',
  });

  // Document management state
  const [showDocsModal, setShowDocsModal] = useState(false);
  const [selectedClient, setSelectedClient] = useState<Client | null>(null);
  const [documents, setDocuments] = useState<SharedDocument[]>([]);
  const [docLoading, setDocLoading] = useState(false);
  const [newDoc, setNewDoc] = useState({ name: '', url: '', description: '' });
  const [isUploading, setIsUploading] = useState(false);
  const [docError, setDocError] = useState('');
  const [docSaveError, setDocSaveError] = useState('');
  const [documentQuery, setDocumentQuery] = useState('');

  const [createUserTarget, setCreateUserTarget] = useState<Client | null>(null);
  const [creatingUser, setCreatingUser] = useState(false);
  const [newPortalLogin, setNewPortalLogin] = useState<{ email: string; password: string } | null>(null);
  const [removeDocTarget, setRemoveDocTarget] = useState<string | null>(null);
  const [removingDoc, setRemovingDoc] = useState(false);

  const resetForm = () => {
    setSaveError('');
    setFormData({
      name: '',
      companyName: '',
      email: '',
      phone: '',
      branch_id: selectedBranchId,
      billing_notes: '',
      internal_notes: '',
      reportEmailEnabled: false,
      reportEmailMode: 'MANUAL',
      reportEmailCc: '',
    });
    setIsEditing(null);
  };

  const fetchClients = useCallback(async () => {
    const request = ++clientRequest.current;
    setLoading(true);
    setLoadError('');
    try {
      const res = await api.get('clients', { params: branchParams(selectedBranchId) });
      if (request === clientRequest.current) setClients(res.data);
    } catch (err) {
      if (request === clientRequest.current) setLoadError(getApiErrorMessage(err, 'Could not load clients. Please try again.'));
    } finally {
      if (request === clientRequest.current) setLoading(false);
    }
  }, [selectedBranchId]);

  const fetchDocuments = async (clientId: string) => {
    const request = ++documentRequest.current;
    setDocLoading(true);
    setDocError('');
    try {
      const res = await api.get(`documents?clientId=${clientId}`);
      if (request === documentRequest.current) setDocuments(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      if (request === documentRequest.current) setDocError(getApiErrorMessage(err, 'Could not load shared documents.'));
    } finally {
      if (request === documentRequest.current) setDocLoading(false);
    }
  };

  useEffect(() => {
    fetchClients();
    return () => { clientRequest.current += 1; };
  }, [fetchClients]);

  useEffect(() => {
    getEffectiveFieldPermissions('client')
      .then(setFieldAccess)
      .catch((err) => console.error('Failed to load client field permissions', err));
  }, []);

  useNewIntent(() => {
    resetForm();
    setShowModal(true);
  });

  const canViewField = (field: string) => fieldAccess[field]?.canView !== false;
  const canEditField = (field: string) => fieldAccess[field]?.canEdit !== false;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    const validationError = !formData.name.trim() ? 'Enter a contact name.'
      : !formData.email.trim() ? 'Enter an email address.'
      : validateEmail(formData.email) || validatePhone(formData.phone);
    if (validationError) {
      setSaveError(validationError);
      return;
    }
    setSaving(true);
    setSaveError('');
    try {
      const payload = {
        name: formData.name.trim(),
        companyName: formData.companyName.trim(),
        email: formData.email.trim(),
        phone: formData.phone,
        branch_id: formData.branch_id,
        ...(canEditField('billing_notes') ? { billing_notes: formData.billing_notes.trim() || null } : {}),
        ...(canEditField('internal_notes') ? { internal_notes: formData.internal_notes.trim() || null } : {}),
      };

      if (isEditing) {
        await api.put(`clients/${isEditing}`, payload);
      } else {
        await api.post('clients', payload);
      }
      setShowModal(false);
      resetForm();
      fetchClients();
      toast.success(isEditing ? 'Client updated.' : 'Client created.');
    } catch (err) {
      console.error(err);
      setSaveError(getApiErrorMessage(err, 'Could not save this client. Your entries are still here; please try again.'));
    } finally {
      setSaving(false);
    }
  };

  const handleCreateUser = async () => {
    if (!createUserTarget) return;
    setCreatingUser(true);
    try {
      const res = await api.post(`clients/${createUserTarget.id}/create-user`, { email: createUserTarget.email });
      // Held in a dialog the admin dismisses, not a toast that times out: this
      // is the only copy of the password and the only way the client gets into
      // the portal, so losing it off the bottom of the screen strands them.
      setNewPortalLogin({ email: createUserTarget.email, password: res.data.temporaryPassword });
      fetchClients();
    } catch (err) {
      console.error(err);
      toast.error(getApiErrorMessage(err, 'Failed to create user. It may already exist.'));
    } finally {
      setCreatingUser(false);
      setCreateUserTarget(null);
    }
  };

  const handleShareDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedClient || isUploading) return;
    if (!newDoc.name.trim()) {
      setDocSaveError('Enter a document name.');
      return;
    }
    try {
      const url = new URL(newDoc.url.trim());
      if (!['https:', 'http:'].includes(url.protocol)) throw new Error('Invalid protocol');
    } catch {
      setDocSaveError('Enter a full document link starting with https:// or http://.');
      return;
    }
    setIsUploading(true);
    setDocSaveError('');
    try {
      await api.post('documents', {
        name: newDoc.name.trim(),
        url: newDoc.url.trim(),
        description: newDoc.description.trim() || undefined,
        clientId: selectedClient.id,
      });
      setNewDoc({ name: '', url: '', description: '' });
      toast.success('Document shared with the client.');
      fetchDocuments(selectedClient.id);
    } catch (err) {
      console.error(err);
      setDocSaveError(getApiErrorMessage(err, 'Could not share this document. Your entries are still here; please try again.'));
    } finally {
      setIsUploading(false);
    }
  };

  const handleRemoveDocument = async () => {
    if (!removeDocTarget) return;
    setRemovingDoc(true);
    try {
      await api.delete(`documents/${removeDocTarget}`);
      toast.success('Document removed from the client portal.');
      if (selectedClient) fetchDocuments(selectedClient.id);
    } catch (err) {
      console.error(err);
      setDocError(getApiErrorMessage(err, 'Could not remove this document.'));
    } finally {
      setRemovingDoc(false);
      setRemoveDocTarget(null);
    }
  };

  const handleEdit = (client: Client) => {
    setSaveError('');
    setFormData({
      name: client.name,
      companyName: client.companyName || '',
      email: client.email,
      phone: client.phone || '',
      branch_id: client.branchId || '',
      billing_notes: client.billingNotes || '',
      internal_notes: client.internalNotes || '',
      reportEmailEnabled: client.reportEmailEnabled ?? false,
      reportEmailMode: client.reportEmailMode || 'MANUAL',
      reportEmailCc: client.reportEmailCc || '',
    });
    setIsEditing(client.id);
    setShowModal(true);
  };

  const query = searchQuery.trim().toLowerCase();
  const phoneQuery = query.replace(/\D/g, '');
  const searchedClients = clients.filter((client) =>
    !query || [client.name, client.companyName, client.email, client.phone].some((value) => value?.toLowerCase().includes(query))
    || (phoneQuery.length > 0 && /^[+\d\s().-]+$/.test(query) && client.phone?.replace(/\D/g, '').includes(phoneQuery)),
  );
  const activeCount = searchedClients.filter((client) => client.users?.length > 0).length;
  const filteredClients = searchedClients.filter((client) => portalFilter === 'all'
    || (portalFilter === 'active' ? client.users?.length > 0 : !client.users?.length))
    .sort((a, b) => sortBy === 'newest'
      ? new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime() || a.name.localeCompare(b.name)
      : (sortBy === 'company' ? a.companyName || '' : a.name).localeCompare(sortBy === 'company' ? b.companyName || '' : b.name)
        || a.name.localeCompare(b.name));
  const pageCount = Math.max(1, Math.ceil(filteredClients.length / CLIENTS_PER_PAGE));
  const currentPage = Math.min(page, pageCount);
  const pageStart = (currentPage - 1) * CLIENTS_PER_PAGE;
  const visibleClients = filteredClients.slice(pageStart, pageStart + CLIENTS_PER_PAGE);
  const visibleDocuments = documents.filter((doc) => [doc.name, doc.description].some((value) => value?.toLowerCase().includes(documentQuery.trim().toLowerCase())));
  const resetFilters = () => { setSearchQuery(''); setPortalFilter('all'); setSelectedBranchId(''); setPage(1); };

  return (
    <DashboardLayout>
      <PageHeader
        title="Client Management"
        description="Manage your client relationships and contact details."
        actions={
          <Button
            onClick={() => {
              resetForm();
              setShowModal(true);
            }}
          >
            <Plus size={16} />
            Add New Client
          </Button>
        }
      />

      <InsuranceAdvisoryBanner />

      <div className="overflow-hidden rounded-[var(--radius-lg)] border border-border bg-card shadow-sm">
        <div className="border-b border-border p-4">
          <div className="grid items-end gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_220px_180px]">
            <SearchField
              value={searchQuery}
              onChange={(value) => { setSearchQuery(value); setPage(1); }}
              label="Search clients"
              placeholder="Name, company, email or phone"
              className="w-full"
            />
            <BranchSelect value={selectedBranchId} onChange={(value) => { setSelectedBranchId(value); setPage(1); }} label="Filter branch" />
            <div className="space-y-1">
              <label htmlFor="client-sort" className="text-eyebrow block">Sort clients</label>
              <select id="client-sort" className={selectClass} value={sortBy} onChange={(e) => { setSortBy(e.target.value as ClientSort); setPage(1); }}>
                <option value="name">Contact name A–Z</option>
                <option value="company">Company name A–Z</option>
                <option value="newest">Newest first</option>
              </select>
            </div>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-2" role="group" aria-label="Filter by portal access">
            {([
              { value: 'all', label: 'All clients', count: searchedClients.length },
              { value: 'active', label: 'Portal active', count: activeCount },
              { value: 'not-enabled', label: 'Portal not enabled', count: searchedClients.length - activeCount },
            ] as const).map((filter) => (
              <Button key={filter.value} variant={portalFilter === filter.value ? 'default' : 'outline'} className="min-h-11" aria-pressed={portalFilter === filter.value} onClick={() => { setPortalFilter(filter.value); setPage(1); }}>
                {filter.label} {!loading && !loadError && <span className="tabular-nums">({filter.count})</span>}
              </Button>
            ))}
            {(query || portalFilter !== 'all' || selectedBranchId) && <Button variant="ghost" className="min-h-11" onClick={resetFilters}>Clear filters</Button>}
          </div>
          {!loading && !loadError && <p role="status" className="mt-3 text-sm text-muted-foreground">{filteredClients.length ? `Showing ${pageStart + 1}–${Math.min(pageStart + CLIENTS_PER_PAGE, filteredClients.length)} of ${filteredClients.length} matching clients` : '0 matching clients'} · {clients.length} in {selectedBranchId ? 'this branch' : 'all branches'}</p>}
        </div>

        {loading ? (
          <LoadingState label="Loading clients..." />
        ) : loadError ? (
          <div className="p-4"><ErrorState message={loadError} onRetry={fetchClients} /></div>
        ) : clients.length === 0 && !selectedBranchId ? (
          <EmptyState
            icon={Users}
            title="No clients yet"
            description="Add your first client to start sharing documents, proposals, and invoices with them."
            action={
              <Button
                onClick={() => {
                  resetForm();
                  setShowModal(true);
                }}
              >
                <Plus size={16} />
                Add New Client
              </Button>
            }
          />
        ) : filteredClients.length === 0 ? (
          <EmptyState icon={Search} title="No matching clients" description="Try another name, company, email or phone, or clear the filters to see more clients." action={<Button variant="outline" onClick={resetFilters}>Clear filters</Button>} />
        ) : (
          <>
            <Table className="responsive-table client-directory-table">
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="px-6 py-3 text-xs uppercase tracking-wider text-muted-foreground">Client / Company</TableHead>
                  <TableHead className="px-6 py-3 text-xs uppercase tracking-wider text-muted-foreground">Contact</TableHead>
                  <TableHead className="px-6 py-3 text-xs uppercase tracking-wider text-muted-foreground">Branch</TableHead>
                  <TableHead className="px-6 py-3 text-center text-xs uppercase tracking-wider text-muted-foreground">Portal</TableHead>
                  <TableHead className="px-6 py-3 text-right text-xs uppercase tracking-wider text-muted-foreground">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {visibleClients.map((client) => (
                  <TableRow key={client.id}>
                    <TableCell className="px-6 py-3.5 whitespace-normal" data-label="Client">
                      <div className="flex items-center gap-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/8 text-primary">
                          <User size={16} />
                        </div>
                        <div className="min-w-0">
                          <div className="break-words font-semibold text-foreground">{client.name}</div>
                          <div className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                            <Building size={12} className="shrink-0" aria-hidden="true" />
                            <span className="min-w-0 break-words">{client.companyName || 'No company'}</span>
                          </div>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="px-6 py-3.5 whitespace-normal" data-label="Contact">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 text-sm text-muted-foreground">
                          <Mail size={13} aria-hidden="true" />
                          {client.email ? <a href={`mailto:${client.email}`} className="min-w-0 break-all rounded py-1 text-primary underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-ring">{client.email}</a> : <span>No email added</span>}
                        </div>
                        {client.phone && (
                          <div className="flex items-center gap-2 text-sm text-muted-foreground">
                            <Phone size={13} aria-hidden="true" />
                            <a href={`tel:${client.phone.replace(/[^+\d]/g, '')}`} className="break-all rounded py-1 text-primary underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-ring">{client.phone}</a>
                          </div>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="px-6 py-3.5 whitespace-normal" data-label="Branch">
                      <BranchBadge branch={client.branch} />
                    </TableCell>
                    <TableCell className="px-6 py-3.5 text-center whitespace-normal" data-label="Portal">
                      {client.users && client.users.length > 0 ? (
                        <span className="inline-flex items-center rounded-full bg-success-wash px-2.5 py-0.5 text-xs font-semibold text-success">
                          Active
                        </span>
                      ) : (
                        <Button variant="outline" size="sm" className="min-h-11" onClick={() => setCreateUserTarget(client)}>
                          Enable Portal
                        </Button>
                      )}
                    </TableCell>
                    <TableCell className="px-6 py-3.5 text-right whitespace-normal" data-label="Actions">
                      <div className="flex flex-wrap items-center justify-end gap-2">
                        <Button
                          variant="ghost"
                          size="sm"
                          className="min-h-11"
                          onClick={() => {
                            setSelectedClient(client);
                            setDocuments([]);
                            setNewDoc({ name: '', url: '', description: '' });
                            setDocSaveError('');
                            setDocumentQuery('');
                            setShowDocsModal(true);
                            fetchDocuments(client.id);
                          }}
                          aria-label={`Manage documents for ${client.name}`}
                          title="Manage documents"
                        >
                          <Folder size={16} />
                          Documents
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="min-h-11"
                          onClick={() => handleEdit(client)}
                          aria-label={`Edit ${client.name}`}
                          title="Edit client"
                        >
                          <Edit2 size={16} />
                          Edit
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <Pagination page={currentPage} pageCount={pageCount} onPageChange={setPage} summary={`Showing ${pageStart + 1}–${Math.min(pageStart + CLIENTS_PER_PAGE, filteredClients.length)} of ${filteredClients.length} clients`} />
          </>
        )}
      </div>

      {/* Document management */}
      <Dialog open={showDocsModal} onOpenChange={(open) => { if (!isUploading && !removingDoc) { setShowDocsModal(open); if (!open) documentRequest.current += 1; } }}>
        <DialogContent showCloseButton={!isUploading && !removingDoc} className="flex max-h-[calc(100dvh-2rem)] w-full flex-col overflow-hidden p-0 sm:max-w-4xl">
          {selectedClient && (
            <>
              <DialogHeader className="border-b border-border p-5 text-left sm:p-6">
                <DialogTitle>Documents: {selectedClient.name}</DialogTitle>
                <DialogDescription>Share and manage files for this client.</DialogDescription>
              </DialogHeader>

              <div className="min-h-0 flex-1 overflow-y-auto lg:grid lg:grid-cols-2 lg:overflow-hidden">
                <div className="space-y-3 border-b border-border p-5 lg:overflow-y-auto lg:border-b-0 lg:border-r">
                  <h4 className="text-eyebrow mb-2">Shared documents {!docLoading && !docError && `(${documents.length})`}</h4>
                  {documents.length > 0 && <SearchField value={documentQuery} onChange={setDocumentQuery} label="Search documents" placeholder="Document name or description" />}
                  {docLoading ? (
                    <LoadingState label="Loading documents..." />
                  ) : docError ? (
                    <ErrorState message={docError} onRetry={() => fetchDocuments(selectedClient.id)} />
                  ) : documents.length === 0 ? (
                    <EmptyState icon={FileText} title="No documents shared yet" description="Add a document link using the form to share it with this client." />
                  ) : visibleDocuments.length === 0 ? (
                    <EmptyState icon={Search} title="No matching documents" action={<Button variant="outline" onClick={() => setDocumentQuery('')}>Clear document search</Button>} />
                  ) : (
                    visibleDocuments.map((doc) => (
                      <div
                        key={doc.id}
                        className="flex flex-wrap items-start justify-between gap-3 rounded-lg border border-border bg-card p-3"
                      >
                        <div className="flex w-full min-w-0 items-start gap-3">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/8 text-primary">
                            <FileText size={16} />
                          </div>
                          <div className="min-w-0">
                            <div className="break-words text-sm font-semibold text-foreground">{doc.name}</div>
                            {doc.description && <p className="mt-1 whitespace-pre-wrap break-words text-sm text-muted-foreground">{doc.description}</p>}
                            <div className="mt-1 text-xs text-muted-foreground">
                              Shared {fmtDate(doc.createdAt)}
                            </div>
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-1 pl-12">
                          <Button variant="outline" size="sm" className="min-h-11" asChild aria-label={`Open ${doc.name} in a new tab`} title="Open in a new tab">
                            <a href={doc.url} target="_blank" rel="noopener noreferrer">
                              <Download size={15} />
                              Open
                            </a>
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="min-h-11 text-error hover:bg-error-wash hover:text-error"
                            onClick={() => setRemoveDocTarget(doc.id)}
                            aria-label={`Remove ${doc.name}`}
                            title="Remove document"
                          >
                            <Trash2 size={15} />
                            Remove
                          </Button>
                        </div>
                      </div>
                    ))
                  )}
                </div>

                <div className="bg-muted/40 p-5 lg:overflow-y-auto">
                  <h4 className="text-eyebrow mb-4">Share new document</h4>
                  {docSaveError && (
                    <div className="mb-4">
                      <ErrorState message={docSaveError} />
                    </div>
                  )}
                  <form onSubmit={handleShareDocument} aria-busy={isUploading}>
                    <fieldset disabled={isUploading} className="space-y-4">
                      <div className="space-y-1.5">
                        <label htmlFor="client-document-name" className="text-sm font-medium text-muted-foreground">Document name (required)</label>
                        <Input
                          id="client-document-name"
                          type="text"
                          placeholder="e.g. Service Agreement"
                          value={newDoc.name}
                          onChange={(e) => setNewDoc({ ...newDoc, name: e.target.value })}
                          required
                        />
                      </div>
                      <div className="space-y-1.5">
                        <label htmlFor="client-document-url" className="text-sm font-medium text-muted-foreground">File URL / link (required)</label>
                        <Input
                          id="client-document-url"
                          aria-describedby="client-document-help"
                          type="url"
                          className="font-mono"
                          placeholder="https://example.com/file.pdf"
                          value={newDoc.url}
                          onChange={(e) => setNewDoc({ ...newDoc, url: e.target.value })}
                          required
                        />
                        <p id="client-document-help" className="text-xs text-muted-foreground">Paste a full http:// or https:// link the client can access. Sharing a link does not change the file&apos;s access settings.</p>
                      </div>
                      <div className="space-y-1.5">
                        <label htmlFor="client-document-description" className="text-sm font-medium text-muted-foreground">Description (optional)</label>
                        <textarea
                          id="client-document-description"
                          className={fieldInputClass}
                          placeholder="Brief note about this document..."
                          value={newDoc.description}
                          onChange={(e) => setNewDoc({ ...newDoc, description: e.target.value })}
                        />
                      </div>
                      <Button type="submit" disabled={isUploading} className="w-full">
                        {isUploading ? <Loader2 size={16} className="animate-spin" /> : <Plus size={16} />}
                        {isUploading ? 'Sharing document…' : 'Share document'}
                      </Button>
                    </fieldset>
                  </form>
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Create / edit client */}
      <Dialog open={showModal} onOpenChange={(open) => { if (!saving) setShowModal(open); }}>
        <DialogContent showCloseButton={!saving} className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{isEditing ? 'Edit Client' : 'Add New Client'}</DialogTitle>
            <DialogDescription>Enter the client&apos;s contact details. Contact name and email are required.</DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit} aria-busy={saving} className="space-y-4">
            <fieldset disabled={saving} className="min-w-0 space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="client-contact-name" className="text-sm font-medium text-muted-foreground">Contact name (required)</label>
                <Input
                  id="client-contact-name"
                  autoComplete="name"
                  type="text"
                  placeholder="e.g. Robert Fox"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="client-company-name" className="text-sm font-medium text-muted-foreground">Company name</label>
                <Input
                  id="client-company-name"
                  autoComplete="organization"
                  type="text"
                  placeholder="e.g. Acme Corp"
                  value={formData.companyName}
                  onChange={(e) => setFormData({ ...formData, companyName: e.target.value })}
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label htmlFor="client-email" className="text-sm font-medium text-muted-foreground">Email address (required)</label>
                  <Input
                    id="client-email"
                    autoComplete="email"
                    type="email"
                    placeholder="robert@example.com"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="client-phone" className="text-sm font-medium text-muted-foreground">Phone number</label>
                  <Input
                    id="client-phone"
                    autoComplete="tel-national"
                    aria-describedby="client-phone-help"
                    type="tel"
                    inputMode="numeric"
                    placeholder="5550000000"
                    value={formData.phone}
                    onChange={(e) => setFormData({ ...formData, phone: sanitizePhone(e.target.value) })}
                  />
                  <p id="client-phone-help" className="text-xs text-muted-foreground">10 digits, without a country code.</p>
                </div>
              </div>

              <BranchSelect
                value={formData.branch_id}
                onChange={(branchId) => setFormData({ ...formData, branch_id: branchId })}
                includeAll={false}
              />

              {(canViewField('billing_notes') || canViewField('internal_notes')) && (
                <div className="grid gap-4 border-t border-border pt-4 sm:grid-cols-2">
                  {canViewField('billing_notes') && (
                    <div className="space-y-1.5">
                      <label htmlFor="client-billing-notes" className="text-sm font-medium text-muted-foreground">Billing notes</label>
                      <textarea
                        id="client-billing-notes"
                        disabled={!canEditField('billing_notes')}
                        className={fieldInputClass}
                        placeholder="Private billing notes"
                        value={formData.billing_notes}
                        onChange={(e) => setFormData({ ...formData, billing_notes: e.target.value })}
                      />
                    </div>
                  )}

                  {canViewField('internal_notes') && (
                    <div className="space-y-1.5">
                      <label htmlFor="client-internal-notes" className="text-sm font-medium text-muted-foreground">Internal notes</label>
                      <textarea
                        id="client-internal-notes"
                        disabled={!canEditField('internal_notes')}
                        className={fieldInputClass}
                        placeholder="Internal relationship notes"
                        value={formData.internal_notes}
                        onChange={(e) => setFormData({ ...formData, internal_notes: e.target.value })}
                      />
                    </div>
                  )}
                </div>
              )}

              <div className="mt-6 space-y-3 rounded-lg border border-border p-4">
                <div>
                  <p className="text-sm font-semibold text-foreground">
                    Daily service reports
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Email the client an AI-written summary with the report PDF attached.
                  </p>
                </div>

                <label className="flex cursor-pointer items-center gap-2 text-sm text-foreground">
                  <input
                    type="checkbox"
                    checked={formData.reportEmailEnabled}
                    onChange={(e) =>
                      setFormData({ ...formData, reportEmailEnabled: e.target.checked })
                    }
                    className="h-4 w-4 rounded border-border"
                  />
                  Email daily reports to this client
                </label>

                {formData.reportEmailEnabled && (
                  <div className="space-y-3 border-l-2 border-border pl-4">
                    <div className="space-y-1.5">
                      <label htmlFor="client-report-mode" className="text-sm font-medium text-muted-foreground">
                        When to send
                      </label>
                      <select
                        id="client-report-mode"
                        className={selectClass}
                        value={formData.reportEmailMode}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            reportEmailMode: e.target.value as 'MANUAL' | 'AUTOMATIC',
                          })
                        }
                      >
                        <option value="MANUAL">
                          After a supervisor reviews and publishes
                        </option>
                        <option value="AUTOMATIC">
                          Automatically at end of shift
                        </option>
                      </select>
                      <p className="text-xs text-muted-foreground">
                        {formData.reportEmailMode === 'MANUAL'
                          ? 'A supervisor checks the summary before the client sees it.'
                          : 'Sent without review. The client receives whatever the summary says.'}
                      </p>
                    </div>

                    <div className="space-y-1.5">
                      <label htmlFor="client-report-cc" className="text-sm font-medium text-muted-foreground">
                        Copy to (optional)
                      </label>
                      <input
                        id="client-report-cc"
                        type="text"
                        className={selectClass}
                        placeholder="facilities@example.com, ops@example.com"
                        value={formData.reportEmailCc}
                        onChange={(e) =>
                          setFormData({ ...formData, reportEmailCc: e.target.value })
                        }
                      />
                    </div>
                  </div>
                )}
              </div>

            </fieldset>
            {saveError && <ErrorState message={saveError} />}
            <DialogFooter sticky>
              <Button type="button" variant="outline" disabled={saving} onClick={() => setShowModal(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>{saving && <Loader2 size={16} className="animate-spin" />}{saving ? 'Saving client…' : isEditing ? 'Save changes' : 'Add client'}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={createUserTarget !== null}
        onOpenChange={(o) => !o && setCreateUserTarget(null)}
        title="Enable client portal?"
        description={
          createUserTarget
            ? `Create a portal login for ${createUserTarget.email}. A secure temporary password will be generated and shown once.`
            : undefined
        }
        confirmLabel="Create login"
        loading={creatingUser}
        onConfirm={handleCreateUser}
      />

      {/*
        The portal account is created here and nowhere else -- there is no
        client self-signup -- so this password is what the client signs in
        with, shown once and nowhere retrievable afterwards.
      */}
      <Dialog open={newPortalLogin !== null} onOpenChange={(o) => !o && setNewPortalLogin(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Portal login created</DialogTitle>
            <DialogDescription>
              These are the client&apos;s portal credentials — you set them up
              here and share them with the client. The password is shown only
              now; it cannot be retrieved later.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <label className="text-eyebrow">Email (login)</label>
              <code className="block select-all break-all rounded-[var(--radius-sm)] border border-border bg-muted px-3 py-2 font-mono text-sm text-foreground">
                {newPortalLogin?.email}
              </code>
            </div>
            <div className="space-y-1.5">
              <label className="text-eyebrow">Temporary password</label>
              <div className="flex items-center gap-2">
                <code className="flex-1 select-all break-all rounded-[var(--radius-sm)] border border-border bg-muted px-3 py-2 font-mono text-sm text-foreground">
                  {newPortalLogin?.password}
                </code>
                <Button
                  type="button"
                  variant="outline"
                  onClick={async () => {
                    if (!newPortalLogin) return;
                    try {
                      await navigator.clipboard.writeText(newPortalLogin.password);
                      toast.success('Password copied.');
                    } catch {
                      // Clipboard access can be blocked; the code block above
                      // is selectable, so there is still a way to take it.
                      toast.error('Could not copy. Select the password to copy it manually.');
                    }
                  }}
                >
                  Copy
                </Button>
              </div>
            </div>
            <p className="text-xs text-muted-foreground">
              The client signs in at{' '}
              <span className="font-medium text-foreground">/client/login</span>{' '}
              with the email and password above.
            </p>
            <div className="flex justify-end">
              <Button type="button" onClick={() => setNewPortalLogin(null)}>
                Done
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={removeDocTarget !== null}
        onOpenChange={(o) => !o && setRemoveDocTarget(null)}
        title="Remove this document?"
        description="The client will no longer be able to access it from their portal."
        confirmLabel="Remove"
        destructive
        loading={removingDoc}
        onConfirm={handleRemoveDocument}
      />
    </DashboardLayout>
  );
}
