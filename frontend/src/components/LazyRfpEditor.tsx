'use client';

import dynamic from 'next/dynamic';

// The creation form does not need Tiptap until a document is generated.
const LazyRfpEditor = dynamic(() => import('./RfpEditor'), {
  loading: () => (
    <div role="status" className="flex min-h-80 items-center justify-center rounded-lg border border-border text-sm text-muted-foreground">
      Loading document editor...
    </div>
  ),
});

export default LazyRfpEditor;
