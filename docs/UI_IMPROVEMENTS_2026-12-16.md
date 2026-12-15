# UI improvements — 16-12-2026

1. **Search across the sales pipeline.** Added a shared, labelled search bar to both Board and List views. Search now matches deal titles, lead names, companies, client names and client companies, ignores surrounding spaces, shows matching/total counts, and provides a clear no-results state. Escape and the clear control reset the search.
2. **Readable pipeline view controls on mobile.** Board and List buttons retain visible text on small screens, use larger targets, expose their selected state to assistive technology and show keyboard focus. The existing saved view preference remains in use.
3. **Recoverable pipeline loading errors.** Failed requests show an error with Retry instead of an empty pipeline. A successful retry restores the records. Lead-option failures also have a retry inside the creation dialog; optional client failures do not prevent creating a deal.
4. **Clearer deal creation.** Added associated field labels, required indicators, explanatory text, larger select controls, a “Create deal” action and success feedback. Pending requests disable the form and show “Creating deal…”. Failed saves preserve entries with an inline error. Titles are trimmed and whitespace-only titles are rejected. Creation controls respect the user's permission.
5. **Stage changes for keyboard and touch users.** Each editable board card has a stage menu alongside a dedicated drag handle. Stage changes show progress, prevent overlapping updates and restore the previous stage if saving fails. Read-only users do not receive editing or dragging controls.
6. **Shortcuts to pipeline columns.** Added one shortcut per stage with its matching deal count. Selecting a shortcut scrolls the board to that column, making later stages easier to reach on a phone. Added labelled board/column regions and instructions suited to the user's editing access. Scroll animation respects reduced-motion preferences.
7. **Consistent finance report filters.** Replaced the old dark-theme filter classes with the app's light-theme tokens across the finance dashboard and its payments, outstanding and disputes reports. Controls use consistent sizing and visible labels. Enter applies filters; reversed ranges show an inline error; incomplete and impossible dates cannot submit. Reset also clears invalid typed date text and its validation state. Dates retain DD-MM-YYYY formatting.
8. **Caps Lock hints on password fields.** The shared password input displays and announces “Caps Lock is on” when detected while typing. The hint clears when the field loses focus, and the existing show/hide toggle continues working across pages using this component.
9. **Safer, clearer confirmation dialogs.** Shared confirmations initially focus Cancel and display an action-appropriate icon. Pending actions show a spinner, “Working…” and progress text. Escape and outside clicks cannot dismiss the dialog while the action is in progress.
10. **Discoverable horizontal table scrolling.** Both shared table implementations now display a visible overflow hint and left/right scroll buttons when columns exceed the available width. Controls disable at the corresponding edge, work alongside touch/trackpad scrolling and respect reduced-motion preferences. Tables that fit retain their normal layout.

## Validation

- Frontend TypeScript and production build passed.
- Targeted ESLint passed for all nine changed frontend files.
- Twelve Chromium workflow checks passed against the local production build using mocked API data. Checks covered mobile layouts, search, failed requests/retries, stage updates/rollback, drag handles, read-only permissions, optional-client failures, date validation/reset, horizontal table controls, confirmation focus/pending behavior and Caps Lock feedback. No browser page errors occurred.
- Desktop and mobile screenshots were captured and reviewed locally.
- Unrelated existing local changes were excluded from the release.
- The existing production GitHub Actions workflow runs the backend build/tests and frontend typecheck/build before building images and deploying to the VPS.

Browser workflow checks used fixtures; they did not create, update or delete production records.
