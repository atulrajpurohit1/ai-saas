# Website speed improvements

Measured locally on December 23, 2026, against production builds of the current working tree before and after these five changes.

## Changes

1. **Share branding between the dashboard header and sidebar.** The layout fetches company branding once and passes the company name and logo into the sidebar. This removes one duplicate API request per dashboard page mount without introducing a data cache.
2. **Load command search when opened.** The dashboard loads the command palette on demand. Its Ctrl+K / Command+K shortcut stays in the layout so it works before the search module has downloaded.
3. **Defer the RFP rich text editor.** Both RFP screens use a shared lazy wrapper with a loading placeholder. The creation form downloads Tiptap only after a generated document is ready. Existing document editing loads the editor when its saved content arrives.
4. **Defer proposal Markdown rendering.** The proposals list loads the Markdown renderer when a proposal preview opens, with a loading indicator while the renderer downloads.
5. **Load CSV import dialogs on demand.** Leads and Integrations download and mount the import dialog when requested. Closing and reopening starts the normal upload flow.

## Measurements

Initial JavaScript response bodies, in bytes, collected in headless Chromium using a fresh browser context for each page:

| Page | Before | After | Reduction |
| --- | ---: | ---: | ---: |
| Leads | 903,761 | 858,927 | 5.0% |
| Integrations | 904,244 | 857,185 | 5.2% |
| Proposals | 951,406 | 832,927 | 12.5% |
| New RFP | 1,223,549 | 835,676 | 31.7% |
| Existing RFP editor | 1,220,739 | 1,216,704 | 0.3% |

Branding requests fell from **2 to 1** on every measured page. The existing RFP editing screen still needs the full editor, so its total initial JavaScript changes very little.

Both builds used Next.js 16.2.4, `next build`, and `next start` on localhost. Measurements sum unique Next.js script response bodies before any interaction. API responses used the same deterministic fixtures; third-party requests and speculative route prefetches were blocked in both runs. These are uncompressed application JavaScript sizes, not page-load timing or Lighthouse scores. Live results depend on hosting, API latency, network conditions, and caching. Deferred features download their code on first use.

## Validation

- Baseline and optimized production builds passed, including all 69 static pages.
- TypeScript checking passed.
- ESLint on all changed frontend files passed with zero errors and four existing warnings in unchanged code.
- Browser checks passed for all five routes, with no JavaScript runtime errors.
- Command search passed keyboard opening/toggling, Escape dismissal, search filtering, query reset, and mobile button opening and layout checks.
- CSV import opened successfully on Leads and Integrations, including closing and reopening on Leads.
- Proposal preview rendered Markdown headings and bold text after opening.
- New RFP generation loaded the deferred editor with the generated content and accepted edits.
- Existing RFP content loaded into the editor and accepted edits.
- Browser network checks confirmed deferred JavaScript was requested on interaction and a single branding request was made per page.

Changes are local and ready for deployment.
