'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import {
  Loader2,
  MessageSquareText,
  Send,
  Trash2,
  UserCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import { formatDateTime } from '@/lib/format';
import { getApiErrorMessage } from '@/lib/api-error';
import {
  createNote,
  deleteNote,
  getNotes,
  NoteEntityType,
  NoteItem,
} from '@/lib/notes';
import ConfirmDialog from '@/components/ConfirmDialog';
import EmptyState from '@/components/EmptyState';
import ErrorState from '@/components/ErrorState';
import LoadingState from '@/components/LoadingState';
import SearchField from '@/components/SearchField';
import { Button } from '@/components/ui/button';

interface NotesPanelProps {
  entityId: string;
  entityType: NoteEntityType;
  title?: string;
}

export default function NotesPanel({
  entityId,
  entityType,
  title = 'Notes',
}: NotesPanelProps) {
  const [notes, setNotes] = useState<NoteItem[]>([]);
  const [content, setContent] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<NoteItem | null>(null);
  const [loadError, setLoadError] = useState('');
  const [actionError, setActionError] = useState('');
  const [retry, setRetry] = useState(0);
  const composerId = useId();
  const headingId = useId();
  const composerRef = useRef<HTMLTextAreaElement>(null);
  const deleteTriggerRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError('');
    getNotes(entityType, entityId)
      .then((data) => {
        if (active) setNotes(Array.isArray(data) ? data : []);
      })
      .catch((error) => {
        if (active)
          setLoadError(
            getApiErrorMessage(
              error,
              'Could not load notes. Please try again.',
            ),
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [entityId, entityType, retry]);

  const handleAddNote = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving || loading || loadError || !content.trim()) return;
    setSaving(true);
    setActionError('');
    try {
      const note = await createNote({
        content: content.trim(),
        ...(entityType === 'lead'
          ? { leadId: entityId }
          : { dealId: entityId }),
      });
      setNotes((current) => [note, ...current]);
      setContent('');
      setSearch('');
      toast.success('Note added.');
      composerRef.current?.focus();
    } catch (error) {
      setActionError(
        getApiErrorMessage(
          error,
          'Could not add the note. Your draft is still here; please try again.',
        ),
      );
    } finally {
      setSaving(false);
    }
  };

  const closeDelete = () => {
    setPendingDelete(null);
    window.requestAnimationFrame(() => deleteTriggerRef.current?.focus());
  };

  const handleDeleteNote = async () => {
    if (!pendingDelete || deleting) return;
    setDeleting(true);
    setActionError('');
    try {
      await deleteNote(pendingDelete.id);
      setNotes((current) =>
        current.filter((note) => note.id !== pendingDelete.id),
      );
      setPendingDelete(null);
      toast.success('Note deleted.');
      composerRef.current?.focus();
    } catch (error) {
      closeDelete();
      setActionError(
        getApiErrorMessage(
          error,
          'Could not delete the note. It is still in your list; please try again.',
        ),
      );
    } finally {
      setDeleting(false);
    }
  };

  const query = search.trim().toLowerCase();
  const filteredNotes = notes.filter(
    (note) =>
      !query ||
      [note.content, note.createdBy?.name, note.createdBy?.email].some(
        (value) => value?.toLowerCase().includes(query),
      ),
  );

  return (
    <section
      aria-labelledby={headingId}
      className="min-w-0 rounded-lg border border-border bg-card p-4 shadow-sm sm:p-6"
    >
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4">
        <div className="min-w-0">
          <h3
            id={headingId}
            className="flex items-center gap-2 text-section-title"
          >
            <MessageSquareText
              className="shrink-0 text-primary"
              size={20}
              aria-hidden="true"
            />
            {title}
          </h3>
          <p className="mt-1 text-sm leading-6 text-muted-foreground">
            Keep internal updates and next steps for this {entityType}.
          </p>
        </div>
        {!loading && !loadError && (
          <span className="rounded-full bg-muted px-3 py-1 text-xs font-semibold tabular-nums text-muted-foreground">
            {notes.length} {notes.length === 1 ? 'note' : 'notes'}
          </span>
        )}
      </div>

      <form onSubmit={handleAddNote} className="mb-5 space-y-2">
        <label
          htmlFor={composerId}
          className="text-sm font-semibold text-foreground"
        >
          Add an internal note
        </label>
        <textarea
          ref={composerRef}
          id={composerId}
          value={content}
          readOnly={saving}
          onChange={(event) => setContent(event.target.value)}
          onKeyDown={(event) => {
            if (
              event.key === 'Enter' &&
              (event.ctrlKey || event.metaKey) &&
              !event.nativeEvent.isComposing
            ) {
              event.preventDefault();
              event.currentTarget.form?.requestSubmit();
            }
          }}
          aria-describedby={`${composerId}-hint`}
          placeholder="Add context, a follow-up or a next step..."
          rows={4}
          className="min-h-28 w-full resize-y rounded-md border border-input bg-background px-3 py-3 text-base leading-6 text-foreground placeholder:text-muted-foreground outline-none transition focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50 disabled:opacity-60 md:text-sm"
        />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p
            id={`${composerId}-hint`}
            className="text-xs leading-5 text-muted-foreground"
          >
            Internal use only. Press Ctrl+Enter or ⌘+Enter to add.
          </p>
          <Button
            type="submit"
            disabled={
              saving || loading || Boolean(loadError) || !content.trim()
            }
            aria-busy={saving}
            className="min-h-11 w-full sm:w-auto"
          >
            {saving ? (
              <Loader2
                className="animate-spin motion-reduce:animate-none"
                size={16}
                aria-hidden="true"
              />
            ) : (
              <Send size={16} aria-hidden="true" />
            )}
            {saving ? 'Adding...' : 'Add Note'}
          </Button>
        </div>
      </form>

      {actionError && (
        <div className="mb-4">
          <ErrorState message={actionError} />
        </div>
      )}
      {loading ? (
        <LoadingState label="Loading notes..." />
      ) : loadError ? (
        <ErrorState
          message={loadError}
          onRetry={() => setRetry((value) => value + 1)}
        />
      ) : notes.length === 0 ? (
        <EmptyState
          icon={MessageSquareText}
          title="No notes yet"
          description="Add the first update using the note box above."
        />
      ) : (
        <div className="space-y-3">
          <SearchField
            label="Search notes"
            placeholder="Search note text or author..."
            value={search}
            onChange={setSearch}
          />
          <p
            role="status"
            className="text-xs tabular-nums text-muted-foreground"
          >
            Showing {filteredNotes.length} of {notes.length} notes
          </p>
          {filteredNotes.length === 0 ? (
            <EmptyState
              icon={MessageSquareText}
              title="No matching notes"
              description="Try another word or author name."
              action={
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setSearch('')}
                >
                  Clear note search
                </Button>
              }
            />
          ) : (
            <div className="max-h-[32rem] space-y-3 overflow-y-auto overscroll-contain pr-1">
              {filteredNotes.map((note) => (
                <article
                  key={note.id}
                  className="rounded-lg border border-border bg-background p-4"
                >
                  <div className="mb-3 flex items-start justify-between gap-3 border-b border-border/60 pb-3">
                    <div className="min-w-0 text-xs text-muted-foreground">
                      <p className="flex items-start gap-2 font-semibold text-foreground">
                        <UserCircle
                          className="shrink-0 text-primary"
                          size={16}
                          aria-hidden="true"
                        />
                        <span className="[overflow-wrap:anywhere]">
                          {note.createdBy?.name ||
                            note.createdBy?.email ||
                            'Unknown author'}
                        </span>
                      </p>
                      <time
                        dateTime={note.createdAt}
                        className="mt-1 block tabular-nums"
                      >
                        {formatDateTime(note.createdAt)}
                      </time>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-11 shrink-0 text-muted-foreground hover:bg-error-wash hover:text-error"
                      aria-label={`Delete note by ${note.createdBy?.name || note.createdBy?.email || 'unknown author'} from ${formatDateTime(note.createdAt)}`}
                      onClick={(event) => {
                        deleteTriggerRef.current = event.currentTarget;
                        setPendingDelete(note);
                      }}
                    >
                      <Trash2 size={16} aria-hidden="true" />
                    </Button>
                  </div>
                  <p className="whitespace-pre-wrap text-sm leading-7 text-foreground [overflow-wrap:anywhere]">
                    {note.content}
                  </p>
                </article>
              ))}
            </div>
          )}
        </div>
      )}
      <ConfirmDialog
        open={Boolean(pendingDelete)}
        onOpenChange={(open) => {
          if (!open) closeDelete();
        }}
        title="Delete this note?"
        description={
          <>
            <span className="mb-2 block">
              This permanently removes the note. Check the preview before
              continuing.
            </span>
            <span className="block max-h-32 overflow-y-auto whitespace-pre-wrap rounded-md border border-border bg-muted p-3 text-foreground [overflow-wrap:anywhere]">
              {pendingDelete?.content}
            </span>
          </>
        }
        destructive
        confirmLabel="Delete note"
        loading={deleting}
        onConfirm={handleDeleteNote}
      />
    </section>
  );
}
