'use client';

import React, { useEffect, useState } from 'react';
import DashboardLayout from '@/components/DashboardLayout';
import PageHeader from '@/components/PageHeader';
import LoadingState from '@/components/LoadingState';
import EmptyState from '@/components/EmptyState';
import ErrorState from '@/components/ErrorState';
import SearchField from '@/components/SearchField';
import Pagination from '@/components/Pagination';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import api from '@/lib/api';
import { getApiErrorMessage } from '@/lib/api-error';
import { cn } from '@/lib/utils';
import { formatEnumLabel, formatDateTime as fmtDateTime } from '@/lib/format';
import { Clock, RefreshCw, ScrollText } from 'lucide-react';

interface AuditLog {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  details: string;
  createdAt: string;
}

export default function AuditLogsPage() {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [action, setAction] = useState('');
  const [entity, setEntity] = useState('');
  const [page, setPage] = useState(1);
  const [selectedLog, setSelectedLog] = useState<AuditLog | null>(null);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);

  const fetchLogs = async () => {
    setLoading(true);
    try {
      const res = await api.get('audit');
      setLogs(Array.isArray(res.data) ? res.data : []);
      setError('');
      setUpdatedAt(new Date().toISOString());
    } catch (err) {
      console.error(err);
      setError(getApiErrorMessage(err, 'Could not load activity logs.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLogs();
  }, []);

  const actions = [...new Set(logs.map((log) => log.action))].sort();
  const entities = [...new Set(logs.map((log) => log.entityType))].sort();
  const query = search.trim().toLowerCase();
  const filtered = logs.filter(
    (log) =>
      (!action || log.action === action) &&
      (!entity || log.entityType === entity) &&
      (!query ||
        [
          log.action,
          formatEnumLabel(log.action),
          log.entityType,
          formatEnumLabel(log.entityType),
          log.entityId,
          log.details,
        ].some((value) => value?.toLowerCase().includes(query))),
  );
  const pageCount = Math.max(1, Math.ceil(filtered.length / 20));
  const currentPage = Math.min(page, pageCount);
  const start = (currentPage - 1) * 20;
  const visibleLogs = filtered.slice(start, start + 20);
  const hasFilters = Boolean(search || action || entity);
  const resetFilters = () => {
    setSearch('');
    setAction('');
    setEntity('');
    setPage(1);
  };

  const getActionColor = (action: string) => {
    switch (action.toUpperCase()) {
      case 'CREATE':
        return 'text-success';
      case 'UPDATE':
        return 'text-info';
      case 'DELETE':
        return 'text-error';
      case 'EXPORT':
        return 'text-primary';
      default:
        return 'text-muted-foreground';
    }
  };

  return (
    <DashboardLayout>
      <PageHeader
        title="Audit Logs"
        description="Review the latest 100 recorded actions across your workspace."
        actions={
          <Button
            type="button"
            variant="outline"
            onClick={fetchLogs}
            disabled={loading}
            aria-busy={loading}
          >
            <RefreshCw
              size={16}
              className={
                loading ? 'animate-spin motion-reduce:animate-none' : ''
              }
              aria-hidden="true"
            />
            {loading ? 'Refreshing...' : 'Refresh activity'}
          </Button>
        }
      />

      <div className="mb-4 space-y-3 rounded-lg border border-border bg-card p-4">
        <div className="grid gap-4 md:grid-cols-[2fr_1fr_1fr]">
          <SearchField
            label="Search activity"
            placeholder="Search details, records or actions..."
            value={search}
            onChange={(value) => {
              setSearch(value);
              setPage(1);
            }}
          />
          <div className="block space-y-1">
            <label htmlFor="audit-action" className="text-eyebrow">
              Action type
            </label>
            <select
              id="audit-action"
              value={action}
              onChange={(event) => {
                setAction(event.target.value);
                setPage(1);
              }}
              className="h-10 w-full rounded-md border border-input bg-card px-3 text-base text-foreground md:text-sm"
            >
              <option value="">All actions</option>
              {actions.map((value) => (
                <option key={value} value={value}>
                  {formatEnumLabel(value)}
                </option>
              ))}
            </select>
          </div>
          <div className="block space-y-1">
            <label htmlFor="audit-record" className="text-eyebrow">
              Record type
            </label>
            <select
              id="audit-record"
              value={entity}
              onChange={(event) => {
                setEntity(event.target.value);
                setPage(1);
              }}
              className="h-10 w-full rounded-md border border-input bg-card px-3 text-base text-foreground md:text-sm"
            >
              <option value="">All records</option>
              {entities.map((value) => (
                <option key={value} value={value}>
                  {formatEnumLabel(value)}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 text-xs text-muted-foreground">
          <p role="status">
            {loading
              ? 'Refreshing activity...'
              : `${filtered.length} of ${logs.length} loaded activities${updatedAt ? ` · Updated ${fmtDateTime(updatedAt)}` : ''}`}
          </p>
          {hasFilters && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={resetFilters}
            >
              Clear filters
            </Button>
          )}
        </div>
      </div>

      <div className="overflow-hidden rounded-[var(--radius-lg)] border border-border bg-card shadow-sm">
        {loading ? (
          <LoadingState label="Loading activity..." />
        ) : error ? (
          <div className="p-4">
            <ErrorState message={error} onRetry={fetchLogs} />
          </div>
        ) : logs.length === 0 ? (
          <EmptyState
            icon={ScrollText}
            title="No activity yet"
            description="System and user actions will appear here as they happen."
          />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={ScrollText}
            title="No matching activity"
            description="Try another search or clear the filters to see the loaded activity."
            action={
              <Button type="button" variant="outline" onClick={resetFilters}>
                Clear filters
              </Button>
            }
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <Table className="responsive-table">
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="px-6 py-3 text-xs uppercase tracking-wider text-muted-foreground">
                      Action
                    </TableHead>
                    <TableHead className="px-6 py-3 text-xs uppercase tracking-wider text-muted-foreground">
                      Entity
                    </TableHead>
                    <TableHead className="px-6 py-3 text-xs uppercase tracking-wider text-muted-foreground">
                      Details
                    </TableHead>
                    <TableHead className="px-6 py-3 text-xs uppercase tracking-wider text-muted-foreground">
                      Timestamp
                    </TableHead>
                    <TableHead className="px-6 py-3">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {visibleLogs.map((log) => (
                    <TableRow key={log.id}>
                      <TableCell className="px-6 py-3.5" data-label="Action">
                        <span
                          className={cn(
                            'text-xs font-bold uppercase tracking-wide',
                            getActionColor(log.action),
                          )}
                        >
                          {formatEnumLabel(log.action)}
                        </span>
                      </TableCell>
                      <TableCell className="px-6 py-3.5" data-label="Entity">
                        <div className="flex flex-col">
                          <span className="text-sm font-semibold text-foreground">
                            {formatEnumLabel(log.entityType)}
                          </span>
                          <span className="break-all font-mono text-[10px] text-muted-foreground">
                            {log.entityId}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell
                        className="px-6 py-3.5 text-sm text-foreground md:max-w-xs"
                        data-label="Details"
                      >
                        <p className="line-clamp-2 break-words [overflow-wrap:anywhere]">
                          {log.details || 'No additional details'}
                        </p>
                      </TableCell>
                      <TableCell className="px-6 py-3.5" data-label="Timestamp">
                        <div className="flex items-center gap-2 text-xs text-muted-foreground">
                          <Clock size={12} aria-hidden="true" />
                          {fmtDateTime(log.createdAt)}
                        </div>
                      </TableCell>
                      <TableCell className="px-6 py-3.5" data-label="Actions">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="min-h-11"
                          onClick={() => setSelectedLog(log)}
                          aria-label={`View activity details for ${formatEnumLabel(log.action)} ${formatEnumLabel(log.entityType)} ${fmtDateTime(log.createdAt)}`}
                        >
                          View details
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <Pagination
              page={currentPage}
              pageCount={pageCount}
              onPageChange={setPage}
              summary={`Showing ${start + 1}-${Math.min(start + 20, filtered.length)} of ${filtered.length} activities`}
            />
          </>
        )}
      </div>
      <Dialog
        open={Boolean(selectedLog)}
        onOpenChange={(open) => {
          if (!open) setSelectedLog(null);
        }}
      >
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Activity details</DialogTitle>
            <DialogDescription>
              Full details of the recorded workspace action.
            </DialogDescription>
          </DialogHeader>
          {selectedLog && (
            <dl className="min-w-0 space-y-4 text-sm">
              <div>
                <dt className="text-eyebrow">Action</dt>
                <dd
                  className={cn(
                    'mt-1 font-semibold',
                    getActionColor(selectedLog.action),
                  )}
                >
                  {formatEnumLabel(selectedLog.action)}
                </dd>
              </div>
              <div>
                <dt className="text-eyebrow">Record</dt>
                <dd className="mt-1 break-all">
                  {formatEnumLabel(selectedLog.entityType)}
                  {selectedLog.entityId && (
                    <span className="mt-1 block font-mono text-xs text-muted-foreground">
                      {selectedLog.entityId}
                    </span>
                  )}
                </dd>
              </div>
              <div>
                <dt className="text-eyebrow">Recorded at</dt>
                <dd className="mt-1">{fmtDateTime(selectedLog.createdAt)}</dd>
              </div>
              <div>
                <dt className="text-eyebrow">Details</dt>
                <dd className="mt-2 whitespace-pre-wrap rounded-md border border-border bg-muted p-3 leading-6 [overflow-wrap:anywhere]">
                  {selectedLog.details || 'No additional details'}
                </dd>
              </div>
            </dl>
          )}
          <DialogFooter sticky showCloseButton />
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}
