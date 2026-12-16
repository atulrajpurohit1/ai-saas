# 10 interface improvements

- **A clearer shift calendar:** The calendar now displays the month and year, such as "December 2026," instead of showing a date that could be mistaken for one day. Larger arrow and Today buttons make moving between months easier.
- **An easier schedule on phones:** On smaller screens, shifts now appear in a readable list grouped by day. Each card shows the location, start and end times, shift status, and assigned guards, without squeezing everything into seven small calendar columns.
- **Open every shift on busy days:** The calendar's "more" text is now a working "View all" button. It opens all shifts for that day, including those previously hidden, with their times and assigned guard names.
- **Staffing gaps are easier to spot:** The calendar shows how many shifts in the displayed month still need guards. Those shifts are highlighted in red, and their details say how many more guards are needed. Staff who can assign guards can open the assignment form directly. Cancelled and completed shifts are excluded from these warnings.
- **Jump directly to a page:** Longer lists now have a "Go to page" box. Users can enter a page number and press Go or Enter, saving repeated clicks through the list. Page numbers outside the available range cannot be selected.
- **Clearer guidance for wide tables:** Subtle shadows show when columns continue beyond the visible area. The message beneath the table changes as users scroll, explaining whether more columns are on the left, right, or both sides.
- **More readable pop-ups:** Pop-up headings have better line spacing and room beside the close button. Confirmation, welcome, and plan selection pop-ups keep their bottom action buttons in view when their content needs scrolling. Buttons are also easier to tap on phones.
- **Easier sign-in and account forms:** Clicking a field label now selects the correct input. Text inside these fields is larger on phones, making it easier to read and helping prevent unwanted zooming. The sign-in and registration buttons also explain when a request is in progress.
- **Password help while typing:** Registration and password reset now explain the minimum password length before submission. A confirmation message appears when the password is long enough, and the repeat-password field immediately shows whether the two entries match.
- **Easier page search:** The page search pop-up now has a clearly labelled Close button that works on phones. On larger screens, a short guide explains how to move through results with the arrow keys, open a result with Enter, and close search with Escape.

## Checks completed

The production build, TypeScript check, and lint checks for the changed files passed. Eleven browser checks passed using sample data, covering desktop and mobile layouts, a 320-pixel phone screen, busy calendar days, guard assignment navigation and permissions, page jumps, table scrolling, long pop-up titles on short phone screens, form labels, and password feedback. These checks did not create or change customer records.
