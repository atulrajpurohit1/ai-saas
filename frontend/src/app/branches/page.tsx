'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import DashboardLayout from '@/components/DashboardLayout';
import PageHeader from '@/components/PageHeader';
import EmptyState from '@/components/EmptyState';
import LoadingState from '@/components/LoadingState';
import ErrorState from '@/components/ErrorState';
import ConfirmDialog from '@/components/ConfirmDialog';
import SearchField from '@/components/SearchField';
import StatusBadge from '@/components/StatusBadge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { getApiErrorMessage } from '@/lib/api-error';
import { Branch, createBranch, getBranches, updateBranch } from '@/lib/branches';
import { useNewIntent } from '@/hooks/useNewIntent';
import { useAuth } from '@/context/AuthContext';
import { ArrowRight, GitBranch, Loader2, MapPin, Plus, Power, RefreshCw } from 'lucide-react';

export default function BranchesPage() {
  // Creating, renaming and activating branches is an admin action. Everyone
  // else who can reach this page sees it read-only -- the API enforces the
  // same with branches.manage, so this only keeps a button off the screen
  // that would 403 if pressed.
  const { can, user } = useAuth();
  const canManage = Boolean(user?.isSuperAdmin && can('branches.manage'));
  const [branches, setBranches] = useState<Branch[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [loadError, setLoadError] = useState('');
  const [pendingStatus, setPendingStatus] = useState<Branch | null>(null);
  const [formData, setFormData] = useState({ name: '', location: '' });
  const [togglingId, setTogglingId] = useState('');

  const query = searchQuery.trim().toLowerCase();
  const filteredBranches = branches.filter((branch) =>
    (statusFilter === 'all' || branch.status === statusFilter) &&
    (!query || branch.name.toLowerCase().includes(query) || branch.location.toLowerCase().includes(query)),
  );
  const activeCount = branches.filter((branch) => branch.status === 'active').length;

  const fetchBranches = async () => {
    setLoading(true);
    setLoadError('');
    try {
      setBranches(await getBranches());
    } catch (err) {
      setLoadError(getApiErrorMessage(err, 'Could not load branches.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBranches();
  }, []);

  useNewIntent(() => { if (canManage) setShowModal(true); });

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    try {
      await createBranch({
        name: formData.name.trim(),
        location: formData.location.trim(),
        status: 'active',
      });
      setFormData({ name: '', location: '' });
      setShowModal(false);
      toast.success('Branch created.');
      void fetchBranches();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Could not create branch.'));
    } finally {
      setSaving(false);
    }
  };

  const toggleStatus = async (branch: Branch) => {
    const status = branch.status === 'active' ? 'inactive' : 'active';
    setTogglingId(branch.id);
    try {
      await updateBranch(branch.id, { status });
      setBranches((current) => current.map((item) => item.id === branch.id ? { ...item, status } : item));
      toast.success(`Branch ${status === 'active' ? 'activated' : 'deactivated'}.`);
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Could not update branch.'));
    } finally {
      setTogglingId('');
      setPendingStatus(null);
    }
  };

  return (
    <DashboardLayout requiredPermissions="branches.view">
      <PageHeader
        title="Branches"
        description="Manage regions, locations, and branch-level operating access."
        actions={
          <>
            <Button variant="outline" onClick={() => void fetchBranches()} disabled={loading}>
              <RefreshCw size={16} className={loading ? 'animate-spin' : ''} /> Refresh
            </Button>
            {canManage && <Button onClick={() => setShowModal(true)}><Plus size={16} /> Create Branch</Button>}
          </>
        }
      />

      <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
        <div className="space-y-4 border-b border-border p-4 sm:p-6">
          <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted-foreground" aria-live="polite">
            <span><strong className="text-foreground">{branches.length}</strong> total</span>
            <span><strong className="text-success">{activeCount}</strong> active</span>
            <span><strong className="text-foreground">{branches.length - activeCount}</strong> inactive</span>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <SearchField value={searchQuery} onChange={setSearchQuery} placeholder="Search branches or locations" className="w-full sm:max-w-sm" />
            <label className="block space-y-1 sm:w-44">
              <span className="text-eyebrow">Status</span>
              <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as typeof statusFilter)} className="h-10 w-full rounded-md border border-input bg-card px-3 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <option value="all">All statuses</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </label>
          </div>
          {(searchQuery || statusFilter !== 'all') && <p className="text-xs text-muted-foreground">Showing {filteredBranches.length} of {branches.length} branches</p>}
        </div>

        {loadError && <div className="p-4 sm:p-6"><ErrorState message={loadError} onRetry={() => void fetchBranches()} /></div>}
        {loading ? (
          <LoadingState label="Loading branches..." />
        ) : loadError ? null : filteredBranches.length === 0 ? (
          <EmptyState
            icon={GitBranch}
            title={branches.length === 0 ? 'No branches yet' : 'No matching branches'}
            description={
              branches.length === 0
                ? canManage
                  ? 'Use the "Create Branch" button to add your first branch.'
                  : 'No branches have been set up yet.'
                : 'Try another search term or status.'
            }
            action={branches.length > 0 ? <Button variant="outline" onClick={() => { setSearchQuery(''); setStatusFilter('all'); }}>Clear filters</Button> : undefined}
          />
        ) : (
          <div className="grid gap-4 p-4 sm:grid-cols-2 sm:p-6 xl:grid-cols-3">
            {filteredBranches.map((branch) => (
              <div key={branch.id} className="rounded-2xl border border-border bg-background p-5 transition-shadow hover:shadow-md">
                <div className="mb-5 flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-start gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-info-wash text-info">
                      <GitBranch size={20} />
                    </div>
                    <div className="min-w-0">
                      <h3 className="break-words text-base font-semibold text-foreground">{branch.name}</h3>
                      <p className="mt-1 flex items-start gap-1.5 break-words text-sm text-muted-foreground">
                        <MapPin size={14} />
                        {branch.location}
                      </p>
                    </div>
                  </div>
                  <StatusBadge status={branch.status} />
                </div>

                <div className="mb-5 grid grid-cols-3 gap-2 text-center">
                  <Metric label="Clients" value={branch._count?.clients ?? 0} />
                  <Metric label="Sites" value={branch._count?.sites ?? 0} />
                  <Metric label="Guards" value={branch._count?.guards ?? 0} />
                </div>

                <div className="flex items-center gap-2">
                  {canManage && (
                    <Button
                      variant="outline"
                      className="flex-1"
                      onClick={() => branch.status === 'active' ? setPendingStatus(branch) : void toggleStatus(branch)}
                      disabled={Boolean(togglingId)}
                      aria-label={`${branch.status === 'active' ? 'Deactivate' : 'Activate'} ${branch.name}`}
                    >
                      {togglingId === branch.id ? <Loader2 size={16} className="animate-spin" /> : <Power size={16} />}
                      {branch.status === 'active' ? 'Deactivate' : 'Activate'}
                    </Button>
                  )}
                  <Button asChild variant="secondary" className="flex-1">
                    <Link href={`/branches/${branch.id}`}>
                      Details
                      <ArrowRight size={16} />
                    </Link>
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(pendingStatus)}
        onOpenChange={(open) => { if (!open) setPendingStatus(null); }}
        title={`Deactivate ${pendingStatus?.name ?? 'branch'}?`}
        description="The branch will be marked inactive. Its existing records will remain available."
        confirmLabel="Deactivate branch"
        destructive
        loading={Boolean(togglingId)}
        onConfirm={() => { if (pendingStatus) void toggleStatus(pendingStatus); }}
      />

      <Dialog open={showModal} onOpenChange={saving ? undefined : setShowModal}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Create Branch</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="new-branch-name" className="text-sm font-medium text-muted-foreground">Branch Name</label>
              <Input
                id="new-branch-name"
                value={formData.name}
                onChange={(event) => setFormData({ ...formData, name: event.target.value })}
                placeholder="Tampa Branch"
                required
                maxLength={120}
                disabled={saving}
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="new-branch-location" className="text-sm font-medium text-muted-foreground">Location</label>
              <Input
                id="new-branch-location"
                value={formData.location}
                onChange={(event) => setFormData({ ...formData, location: event.target.value })}
                placeholder="Tampa, FL"
                required
                maxLength={200}
                disabled={saving}
              />
            </div>
            <div className="mt-6 flex flex-col-reverse gap-3 border-t border-border pt-6 sm:flex-row sm:justify-end">
              <Button type="button" variant="outline" onClick={() => setShowModal(false)} disabled={saving}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving || !formData.name.trim() || !formData.location.trim()}>
                {saving && <Loader2 size={16} className="animate-spin" />}
                Create
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}

function Metric({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg border border-border bg-muted px-3 py-2">
      <div className="text-lg font-semibold text-foreground">{value}</div>
      <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{label}</div>
    </div>
  );
}
