# Five visible website improvements

Owner update:

1. **Find proposals faster.** Added a proposal overview with counts for drafts, shared, approved, and rejected proposals. Users can filter by status, search by lead, client, company, or title, and choose the order of results.
2. **Spot RFP deadlines before they are missed.** Added an overview of overdue and upcoming deadlines, clear labels for deadlines due today or within seven days, and filters to find documents that need attention.
3. **See the guard team's status at a glance.** Added quick views for active, available, unavailable, and deactivated guards, plus guards who still need portal access. Search now covers email, phone, and branch as well as name.
4. **Export lead lists in one click.** Added an Export leads button that downloads a spreadsheet-compatible CSV of all leads matching the current search and status filter, including results on other pages.
5. **Make document deletion clearer and safer.** Proposals and RFPs now show a confirmation with the exact document name, an easy Cancel option, and progress feedback while deletion completes. Failed deletions can be retried without losing the document from the screen.

## Verification

- Production build and its TypeScript checks passed, including 69 static pages.
- ESLint reported zero errors on the changed files; one existing effect-dependency warning remains in the proposals page.
- Browser tests used fixture data on a local production server, without changing live customer records.
- Verified search, sorting, filtering, pagination, empty results, and proposal load-error recovery.
- Verified overdue, due-today, and seven-day deadline boundaries; awarded and evaluated RFPs are excluded from active deadline warnings.
- Verified guard status totals, portal-access filters, contact search, and pagination.
- Verified CSV export across pages, filtered exports, empty-export disabling, quoted company names, and spreadsheet-safe text handling.
- Verified cancellation, duplicate-click protection, failure/retry, and successful document deletion, including deletion from a proposal preview.
- Inspected screenshots at desktop and mobile sizes. All four updated screens fit a 390-pixel viewport without horizontal page overflow; no browser runtime errors occurred.

Changes are implemented locally and ready for deployment.
