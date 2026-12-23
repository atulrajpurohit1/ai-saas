'use client';

import { formatDate as fmtDate } from '@/lib/format';
import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import DashboardLayout from '@/components/DashboardLayout';
import PageHeader from '@/components/PageHeader';
import LoadingState from '@/components/LoadingState';
import EmptyState from '@/components/EmptyState';
import ErrorState from '@/components/ErrorState';
import BranchSelect, { BranchBadge } from '@/components/BranchSelect';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import SearchField from '@/components/SearchField';
import OverviewFilters from '@/components/OverviewFilters';
import Pagination from '@/components/Pagination';
import api from '@/lib/api';
import { cn } from '@/lib/utils';
import { branchParams, BranchSummary } from '@/lib/branches';
import { FieldAccessMap, getEffectiveFieldPermissions } from '@/lib/field-permissions';
import { useNewIntent } from '@/hooks/useNewIntent';
import { getApiErrorMessage } from '@/lib/api-error';
import { sanitizePhone, validateEmail, validatePhone } from '@/lib/validation';
import { Plus, Search, ShieldCheck, Edit2, Phone, Mail, KeyRound, FileCheck2, UserX, UserCheck, Loader2, Trash2 } from 'lucide-react';

interface Guard {
  id: string;
  name: string;
  phone?: string;
  email?: string;
  salary?: number | null;
  bankDetails?: string | null;
  documents?: string | null;
  personalNotes?: string | null;
  branchId?: string | null;
  branch?: BranchSummary | null;
  createdAt: string;
  deactivatedAt?: string | null;
  /** False when no portal password has been set, so the guard cannot log in. */
  canSignIn?: boolean;
  availability?: {
    status: string;
  };
}

const fieldInputClass =
  'min-h-24 w-full resize-y rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-xs outline-none transition focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-60';

export default function GuardsPage() {
  const [guards, setGuards] = useState<Guard[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showModal, setShowModal] = useState(false);
  // Blocks a second submit while the first is in flight. Double-clicking "Add
  // Guard" was creating the same guard twice.
  const [saving, setSaving] = useState(false);
  const [isEditing, setIsEditing] = useState<string | null>(null);
  const [selectedBranchId, setSelectedBranchId] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('active');
  const [sortBy, setSortBy] = useState('name');
  const [page, setPage] = useState(1);
  const [fieldAccess, setFieldAccess] = useState<FieldAccessMap>({});
  const [formData, setFormData] = useState({
    name: '',
    phone: '',
    email: '',
    password: '',
    branch_id: '',
    salary: '',
    bank_details: '',
    documents: '',
    personal_notes: '',
  });

  const fetchGuards = async () => {
    setError(null);
    setLoading(true);
    try {
      const res = await api.get('v2/guards', { params: branchParams(selectedBranchId) });
      setGuards(res.data);
    } catch (err: unknown) {
      console.error('Fetch Guards Error:', err);
      setError(getApiErrorMessage(err, 'Could not load guards.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchGuards();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedBranchId]);

  useEffect(() => {
    getEffectiveFieldPermissions('guard')
      .then(setFieldAccess)
      .catch((err) => console.error('Failed to load guard field permissions', err));
  }, []);

  const resetForm = () => {
    setFormData({
      name: '',
      phone: '',
      email: '',
      password: '',
      branch_id: selectedBranchId,
      salary: '',
      bank_details: '',
      documents: '',
      personal_notes: '',
    });
    setIsEditing(null);
  };

  useNewIntent(() => {
    resetForm();
    setShowModal(true);
  });

  const canViewField = (field: string) => fieldAccess[field]?.canView !== false;
  const canEditField = (field: string) => fieldAccess[field]?.canEdit !== false;
  const showSalary = canViewField('salary');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    // Client-side validation before the round-trip: a clear message beats the
    // server's generic rejection. Phone is already digit-capped on input, so
    // this only catches a half-typed number.
    const emailError = validateEmail(formData.email);
    if (emailError) {
      alert(emailError);
      return;
    }
    const phoneError = validatePhone(formData.phone);
    if (phoneError) {
      alert(phoneError);
      return;
    }
    // Guard against a double submit (double-click, Enter + click): without it
    // the POST fired twice and created two identical guards.
    if (saving) return;
    setSaving(true);
    try {
      const payload = {
        name: formData.name.trim(),
        phone: formData.phone.trim() || undefined,
        email: formData.email.trim() || undefined,
        ...(formData.password ? { password: formData.password } : {}),
        branch_id: formData.branch_id || null,
        ...(canEditField('salary') && formData.salary.trim() !== ''
          ? { salary: Number(formData.salary) }
          : {}),
        ...(canEditField('bank_details')
          ? { bank_details: formData.bank_details.trim() || null }
          : {}),
        ...(canEditField('documents')
          ? { documents: formData.documents.trim() || null }
          : {}),
        ...(canEditField('personal_notes')
          ? { personal_notes: formData.personal_notes.trim() || null }
          : {}),
      };

      if (isEditing) {
        await api.put(`v2/guards/${isEditing}`, payload);
      } else {
        await api.post('v2/guards', payload);
      }
      setShowModal(false);
      resetForm();
      fetchGuards();
    } catch (err) {
      console.error(err);
      alert('An error occurred while saving the guard.');
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (guard: Guard) => {
    setFormData({
      name: guard.name,
      phone: guard.phone || '',
      email: guard.email || '',
      password: '',
      branch_id: guard.branchId || '',
      salary: guard.salary === null || guard.salary === undefined ? '' : String(guard.salary),
      bank_details: guard.bankDetails || '',
      documents: guard.documents || '',
      personal_notes: guard.personalNotes || '',
    });
    setIsEditing(guard.id);
    setShowModal(true);
  };

  const toggleAvailability = async (guardId: string, currentStatus: string) => {
    const newStatus = currentStatus === 'available' ? 'unavailable' : 'available';
    try {
      await api.put(`v2/guards/${guardId}/availability`, { status: newStatus });
      fetchGuards();
    } catch (err) {
      console.error('Toggle Availability Error:', err);
      alert('Failed to update availability.');
    }
  };

  const setDeactivated = async (guard: Guard, deactivate: boolean) => {
    const message = deactivate
      ? `Deactivate ${guard.name}? They won't be able to sign in to the guard portal or be assigned shifts. ` +
        `They still count toward this month's bill and stop counting from next month.`
      : `Reactivate ${guard.name}? They'll be able to sign in and be assigned shifts again, and will count toward billing.`;
    if (!window.confirm(message)) return;

    try {
      await api.post(`v2/guards/${guard.id}/${deactivate ? 'deactivate' : 'reactivate'}`);
      fetchGuards();
    } catch (err) {
      console.error('Guard status change error:', err);
      alert(getApiErrorMessage(err, `Failed to ${deactivate ? 'deactivate' : 'reactivate'} guard.`));
    }
  };

  const deleteGuard = async (guard: Guard) => {
    // Delete is for removing a record that should not exist (a duplicate, a
    // test entry) -- distinct from Deactivate, which off-boards a real guard
    // while keeping their history. The server refuses to delete a guard with
    // any activity, so this stays safe even if the warning is ignored.
    if (
      !window.confirm(
        `Permanently delete ${guard.name}? This cannot be undone. ` +
          `Use Deactivate instead if they actually worked here — delete is ` +
          `only for duplicates or mistakes.`,
      )
    )
      return;

    try {
      await api.delete(`v2/guards/${guard.id}`);
      fetchGuards();
    } catch (err) {
      console.error('Guard delete error:', err);
      alert(getApiErrorMessage(err, 'Failed to delete guard.'));
    }
  };

  const activeGuards = guards.filter((guard) => !guard.deactivatedAt);
  const guardOverview = [
    { key: 'active', label: 'Active guards', count: activeGuards.length, detail: 'Your current team', icon: ShieldCheck },
    { key: 'available', label: 'Available', count: activeGuards.filter((guard) => (guard.availability?.status || 'available') === 'available').length, detail: 'Marked as available', icon: UserCheck },
    { key: 'unavailable', label: 'Unavailable', count: activeGuards.filter((guard) => (guard.availability?.status || 'available') !== 'available').length, detail: 'Marked as unavailable', icon: UserX },
    { key: 'needs-access', label: 'Needs portal access', count: activeGuards.filter((guard) => !guard.canSignIn).length, detail: 'No portal password set', icon: KeyRound },
    { key: 'deactivated', label: 'Deactivated', count: guards.length - activeGuards.length, detail: 'Previous team members', icon: FileCheck2 },
  ];
  const filteredGuards = useMemo(() => {
    const query = searchQuery.trim().toLocaleLowerCase();
    return guards.filter((guard) => {
      const available = (guard.availability?.status || 'available') === 'available';
      const matchesStatus = statusFilter === 'deactivated' ? Boolean(guard.deactivatedAt) : !guard.deactivatedAt &&
        (statusFilter === 'active' || (statusFilter === 'available' && available) ||
          (statusFilter === 'unavailable' && !available) || (statusFilter === 'needs-access' && !guard.canSignIn));
      return matchesStatus && (!query || [guard.name, guard.phone, guard.email, guard.branch?.name].some((value) => value?.toLocaleLowerCase().includes(query)));
    }).sort((a, b) => sortBy === 'newest' ? Date.parse(b.createdAt) - Date.parse(a.createdAt) : a.name.localeCompare(b.name));
  }, [guards, searchQuery, statusFilter, sortBy]);
  const currentPage = Math.min(page, Math.max(1, Math.ceil(filteredGuards.length / 15)));
  const visibleGuards = filteredGuards.slice((currentPage - 1) * 15, currentPage * 15);
  const clearFilters = () => { setSearchQuery(''); setStatusFilter('active'); setPage(1); };

  return (
    <DashboardLayout requiredModule="GUARD_TOUR">
      <PageHeader
        title="Guards"
        description="Manage your security personnel and assignments."
        actions={
          <Button
            onClick={() => {
              resetForm();
              setShowModal(true);
            }}
          >
            <Plus size={16} />
            Add New Guard
          </Button>
        }
      />

      {!loading && !error && guards.length > 0 && <OverviewFilters label="Guard team overview" items={guardOverview} value={statusFilter} onChange={(value) => { setStatusFilter(value); setPage(1); }} />}

      <div className="overflow-hidden rounded-[var(--radius-lg)] border border-border bg-card shadow-sm">
        <div className="border-b border-border p-4">
          <div className="grid items-end gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_200px_200px]">
            <SearchField
              value={searchQuery}
              onChange={(value) => { setSearchQuery(value); setPage(1); }}
              label="Search guards"
              placeholder="Search name, email, phone, or branch"
              className="w-full"
            />
            <BranchSelect value={selectedBranchId} onChange={(value) => { setSelectedBranchId(value); setPage(1); }} label="Filter Branch" />
            <label className="block space-y-1"><span className="text-eyebrow">Sort guards</span>
              <select value={sortBy} onChange={(event) => { setSortBy(event.target.value); setPage(1); }} className="h-10 w-full rounded-lg border border-input bg-card px-3 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <option value="name">Name A to Z</option><option value="newest">Newest first</option>
              </select>
            </label>
          </div>
          {!loading && !error && <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
            <p role="status">Showing {filteredGuards.length} of {guards.length} guards</p>
            {(searchQuery.trim() || statusFilter !== 'active') && <Button variant="ghost" size="sm" onClick={clearFilters}>Clear filters</Button>}
          </div>}
        </div>

        {loading ? (
          <LoadingState label="Loading guards..." />
        ) : error ? (
          <div className="p-4">
            <ErrorState message={error} onRetry={fetchGuards} />
          </div>
        ) : guards.length === 0 ? (
          <EmptyState
            icon={ShieldCheck}
            title="No guards yet"
            description="Add your security personnel so you can assign them to sites and shifts."
            action={
              <Button
                onClick={() => {
                  resetForm();
                  setShowModal(true);
                }}
              >
                <Plus size={16} />
                Add New Guard
              </Button>
            }
          />
        ) : filteredGuards.length === 0 ? (
          <EmptyState
            icon={Search}
            title="No matching guards"
            description="Try a different search or choose another guard status above."
            action={(searchQuery.trim() || statusFilter !== 'active') ? <Button variant="outline" onClick={clearFilters}>Clear filters</Button> : undefined}
          />
        ) : (
          <div className="overflow-x-auto">
            <Table className="responsive-table">
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="px-6 py-3 text-xs uppercase tracking-wider text-muted-foreground">Guard</TableHead>
                  <TableHead className="px-6 py-3 text-xs uppercase tracking-wider text-muted-foreground">Contact</TableHead>
                  <TableHead className="px-6 py-3 text-xs uppercase tracking-wider text-muted-foreground">Portal access</TableHead>
                  {showSalary && (
                    <TableHead className="px-6 py-3 text-xs uppercase tracking-wider text-muted-foreground">Salary</TableHead>
                  )}
                  <TableHead className="px-6 py-3 text-xs uppercase tracking-wider text-muted-foreground">Branch</TableHead>
                  <TableHead className="px-6 py-3 text-xs uppercase tracking-wider text-muted-foreground">Availability</TableHead>
                  <TableHead className="px-6 py-3 text-xs uppercase tracking-wider text-muted-foreground">Date Added</TableHead>
                  <TableHead className="px-6 py-3" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {visibleGuards.map((guard) => {
                  const availability = guard.availability?.status || 'available';
                  return (
                    <TableRow key={guard.id}>
                      <TableCell className="px-6 py-3.5 whitespace-normal" data-label="Guard">
                        <div className="flex items-center gap-3">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/8 text-primary">
                            <ShieldCheck size={16} />
                          </div>
                          <span className="font-semibold text-foreground">{guard.name}</span>
                        </div>
                      </TableCell>
                      <TableCell className="px-6 py-3.5 whitespace-normal" data-label="Contact">
                        <div className="flex items-center gap-2 text-sm text-muted-foreground">
                          <Phone size={14} aria-hidden="true" />
                          <span>{guard.phone || 'No phone'}</span>
                        </div>
                        {guard.email && (
                          <div className="mt-1 flex items-center gap-2 text-sm text-muted-foreground">
                            <Mail size={14} aria-hidden="true" />
                            <span>{guard.email}</span>
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="px-6 py-3.5 whitespace-normal" data-label="Portal access">
                        {guard.canSignIn ? (
                          <span
                            className="inline-flex w-fit items-center gap-1.5 rounded-full bg-success-wash px-2.5 py-0.5 text-xs font-semibold text-success"
                            title="A portal password is set. The guard can sign in to the guard app."
                          >
                            <KeyRound size={12} aria-hidden="true" />
                            Ready
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleEdit(guard)}
                            className="inline-flex w-fit items-center gap-1.5 rounded-full bg-warning-wash px-2.5 py-0.5 text-xs font-semibold text-warning transition hover:brightness-95 focus-visible:ring-2 focus-visible:ring-ring"
                            title="This guard cannot sign in. Click to set a portal password."
                          >
                            <KeyRound size={12} aria-hidden="true" />
                            No password set
                          </button>
                        )}
                      </TableCell>
                      {showSalary && (
                        <TableCell className="px-6 py-3.5 text-sm font-semibold text-foreground whitespace-normal" data-label="Salary">
                          {guard.salary === null || guard.salary === undefined
                            ? 'Not set'
                            : new Intl.NumberFormat(undefined, {
                                style: 'currency',
                                currency: 'USD',
                                maximumFractionDigits: 0,
                              }).format(guard.salary)}
                        </TableCell>
                      )}
                      <TableCell className="px-6 py-3.5 whitespace-normal" data-label="Branch">
                        <BranchBadge branch={guard.branch} />
                      </TableCell>
                      <TableCell className="px-6 py-3.5 whitespace-normal" data-label="Availability">
                        {guard.deactivatedAt ? (
                          <span
                            className="inline-flex w-fit items-center rounded-full bg-muted px-2.5 py-0.5 text-xs font-semibold text-muted-foreground"
                            title={`Deactivated ${fmtDate(guard.deactivatedAt)}`}
                          >
                            Deactivated
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => toggleAvailability(guard.id, availability)}
                            className={cn(
                              'inline-flex w-fit items-center rounded-full px-2.5 py-0.5 text-xs font-semibold transition hover:brightness-95 focus-visible:ring-2 focus-visible:ring-ring',
                              availability === 'available'
                                ? 'bg-success-wash text-success'
                                : 'bg-error-wash text-error',
                            )}
                          >
                            {availability === 'available' ? 'Available' : 'Unavailable'}
                          </button>
                        )}
                      </TableCell>
                      <TableCell className="px-6 py-3.5 text-sm text-muted-foreground whitespace-normal" data-label="Date Added">
                        {fmtDate(guard.createdAt)}
                      </TableCell>
                      <TableCell className="px-6 py-3.5 text-right whitespace-normal" data-label="Actions">
                        <div className="flex items-center justify-end gap-2">
                          <Button asChild variant="outline" size="sm">
                            <Link
                              href={`/guards/compliance?search=${encodeURIComponent(guard.name)}`}
                              title="View compliance records"
                            >
                              <FileCheck2 size={14} />
                              Compliance
                            </Link>
                          </Button>
                          <Button
                            variant="outline"
                            size="icon-sm"
                            onClick={() => handleEdit(guard)}
                            aria-label={`Edit ${guard.name}`}
                            title="Edit guard"
                          >
                            <Edit2 size={14} />
                          </Button>
                          <Button
                            variant="outline"
                            size="icon-sm"
                            onClick={() => setDeactivated(guard, !guard.deactivatedAt)}
                            aria-label={`${guard.deactivatedAt ? 'Reactivate' : 'Deactivate'} ${guard.name}`}
                            title={guard.deactivatedAt ? 'Reactivate guard' : 'Deactivate guard (left the company)'}
                          >
                            {guard.deactivatedAt ? <UserCheck size={14} /> : <UserX size={14} />}
                          </Button>
                          <Button
                            variant="outline"
                            size="icon-sm"
                            onClick={() => deleteGuard(guard)}
                            aria-label={`Delete ${guard.name}`}
                            title="Delete guard (duplicates or mistakes only)"
                            className="border-error/20 text-error hover:bg-error-wash hover:text-error"
                          >
                            <Trash2 size={14} />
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
      </div>

      {!loading && !error && <Pagination page={currentPage} pageCount={Math.ceil(filteredGuards.length / 15)} onPageChange={setPage} summary={`Showing ${(currentPage - 1) * 15 + 1}-${Math.min(currentPage * 15, filteredGuards.length)} of ${filteredGuards.length} guards`} />}

      <Dialog open={showModal} onOpenChange={setShowModal}>
        <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{isEditing ? 'Edit Guard' : 'Add New Guard'}</DialogTitle>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-muted-foreground">Full Name</label>
              <Input
                type="text"
                placeholder="e.g. Michael Smith"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                required
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-sm font-medium text-muted-foreground">Phone Number</label>
              <Input
                type="tel"
                inputMode="numeric"
                placeholder="e.g. 5550000000"
                value={formData.phone}
                onChange={(e) => setFormData({ ...formData, phone: sanitizePhone(e.target.value) })}
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-sm font-medium text-muted-foreground">Email Address</label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" size={16} />
                <Input
                  type="email"
                  className="pl-9"
                  placeholder="guard@example.com"
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-sm font-medium text-muted-foreground">Portal Password</label>
              <div className="relative">
                <KeyRound className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" size={16} />
                <Input
                  type="password"
                  minLength={6}
                  className="pl-9"
                  placeholder={isEditing ? 'Leave blank to keep current password' : 'Set guard portal password'}
                  value={formData.password}
                  onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                  required={!isEditing}
                />
              </div>
              <p className="text-xs text-muted-foreground">
                Required for the guard to sign in to the guard portal (at least 6 characters). Share it with them
                directly.
                {isEditing && ' Leave blank to keep the current one.'}
              </p>
            </div>

            <BranchSelect
              value={formData.branch_id}
              onChange={(branchId) => setFormData({ ...formData, branch_id: branchId })}
              includeAll={false}
            />

            {(canViewField('salary') ||
              canViewField('bank_details') ||
              canViewField('documents') ||
              canViewField('personal_notes')) && (
              <div className="grid gap-4 border-t border-border pt-4 sm:grid-cols-2">
                {canViewField('salary') && (
                  <div className="space-y-1.5">
                    <label className="text-sm font-medium text-muted-foreground">Salary</label>
                    <Input
                      type="number"
                      min="0"
                      step="0.01"
                      disabled={!canEditField('salary')}
                      placeholder="e.g. 52000"
                      value={formData.salary}
                      onChange={(e) => setFormData({ ...formData, salary: e.target.value })}
                    />
                  </div>
                )}

                {canViewField('bank_details') && (
                  <div className="space-y-1.5">
                    <label className="text-sm font-medium text-muted-foreground">Bank Details</label>
                    <textarea
                      disabled={!canEditField('bank_details')}
                      className={fieldInputClass}
                      placeholder="Payroll bank details"
                      value={formData.bank_details}
                      onChange={(e) => setFormData({ ...formData, bank_details: e.target.value })}
                    />
                  </div>
                )}

                {canViewField('documents') && (
                  <div className="space-y-1.5">
                    <label className="text-sm font-medium text-muted-foreground">Documents</label>
                    <textarea
                      disabled={!canEditField('documents')}
                      className={fieldInputClass}
                      placeholder="Private document notes or links"
                      value={formData.documents}
                      onChange={(e) => setFormData({ ...formData, documents: e.target.value })}
                    />
                  </div>
                )}

                {canViewField('personal_notes') && (
                  <div className="space-y-1.5">
                    <label className="text-sm font-medium text-muted-foreground">Personal Notes</label>
                    <textarea
                      disabled={!canEditField('personal_notes')}
                      className={fieldInputClass}
                      placeholder="Internal personal notes"
                      value={formData.personal_notes}
                      onChange={(e) => setFormData({ ...formData, personal_notes: e.target.value })}
                    />
                  </div>
                )}
              </div>
            )}

            <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
              <Button type="button" variant="outline" onClick={() => setShowModal(false)} disabled={saving}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving && <Loader2 size={16} className="animate-spin" />}
                {isEditing ? 'Save Changes' : 'Add Guard'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}
