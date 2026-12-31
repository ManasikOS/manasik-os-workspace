# Departure Groups: UI/UX audit and premium playbook

Date: 31 December 2026. Branch: `fix/refining-ui` (with its uncommitted changes).

## How far this goes

- **Seen running:** list, filter menu, row menu, Overview, Pilgrims, Flights, Hotels, Transport, Payments, Documents, Readiness, Guide, Activity, Add Booking sheet, create step 1, Overview on a phone width. Nothing was saved or submitted.
- **Read in code:** button, dialog, sheet, menu, popover, tooltip and toast primitives, design tokens, confirm dialog, payment dialog, form field, KPI card. The rest of the module was pattern-searched, not read line by line.
- **Not checked:** most individual dialogs, the Agent tab, ID Card Studio, CSV import, the drawers, dark mode, screen readers.
- "Neuroscience" below means established perception, memory and HCI findings. They explain why something is likely to matter. They are not measurements of your users. Watching two or three staff do real tasks would beat any of it.

## Verdict

The base is strong. It does not feel generic because of colour or spacing. What would make it feel unfinished to an expert is that **the screen sometimes disagrees with itself**. Premium software is mostly trust: one truth, stated once, that matches reality.

Keep these:

- The confirm dialog: states consequences, needs the group code for irreversible actions, stays open on failure, honest timeout message (`components/confirm-action-dialog.tsx`).
- Payment dialog shows the balance after payment before you commit.
- Action queue sorted by urgency, each row with its own destination.
- Boarding-pass flight card. This is your signature: it could only belong to a travel product.
- One `ToneBadge`, shared tokens, tabular numbers, labels that do not rely on colour alone.

## P0: trust and correctness

| # | What you see | Why it matters | Change |
|---|---|---|---|
| 1 | A group that "Departed 29 days ago" is still **Selling**, **Preparing**, shows "32 seats available" and offers **Add Booking** as the main button. Forecasts still ask you to set a decision date. | The most prominent control is read as the recommended action. Contradicting labels make people stop trusting all labels. | Derive the screen from the travel date. After departure: main action becomes "Mark departed / completed", sales controls go away, forecasts hide. |
| 2 | Overview says **14 blockers**, Readiness says **Blockers 2**, the queue says **17 open issues**, forecasts say **13 still to clear**. | People cannot tell which number to act on, so they recount by hand. | One definition per word. "Blocker" means one thing everywhere; other counts get different nouns. |
| 3 | "Copilot reviewed 27 Sept · **Next check 06 Oct**", read on 31 Dec. | A promise visibly broken. The worst possible signal for an AI feature. | If the next check is past, say "Review is overdue" with a "Review now" action. |
| 4 | Flights: header says Tickets **0 / 8**, the card says Tickets issued **0 / 0**, seats held 0, capacity 0, status **Confirmed**. | Same as 2. | One source for ticket counts; "Confirmed" should not show over zero seats without a warning. |

## P1: the big usability wins

**5. The most useful column is off screen.** At 1440px the table shows about 1,115px of 1,683px. Readiness is cut and **Primary Blocker**, Guide and the row menu are hidden. Scrolling right also loses the group name. People scan left to right and rarely hunt sideways for what they do not know exists.
Change: pin the name column left and the menu right (only `pin: "right"` exists in `data-table.tsx`), merge Journey into Group Info, merge Sales and Operations status, move Blocker next to the name.

**6. Disabled buttons cannot explain themselves.** `departure-group-detail.tsx:534` puts the reason in `title` on a disabled button, but `button.tsx:7` sets `disabled:pointer-events-none`, so the tooltip never appears. The module uses the `Tooltip` component zero times.
Change: keep the button focusable (`aria-disabled`), show the reason in a Tooltip or as text beside it. Same for any greyed Save or Add.

**7. Typed work can vanish.** From the code (not tested live): most dialogs close on Escape or an outside click with no check, then reset on reopen. Only a handful of forms guard unsaved changes (the customise-traveller dialog does it well). Payment and most dialogs can also be closed while saving.
Change: build one rule into `Dialog`/`Sheet`: a `dirty` prop asks before discarding, a `busy` prop blocks dismissal.

**8. No way back from routine actions.** Only two uses of Undo, although your toast already supports an action button.
Change: Undo for reversible things (room assignment, close sales, reminders). Keep typed confirmation only for irreversible ones. Too many confirm dialogs train people to click through them.

**9. KPI cards look clickable and are not.** `KpiCard` already supports `onSelect`. "2 at-risk groups" should filter to those two. Also reconsider "Upcoming departures: 1 of 3 groups in view", which leads to no action.

**10. Nine saved-view tabs.** More choices mean slower picking, and "At Risk", "Needs attention" and the at-risk KPI overlap.
Change: keep All, Needs attention, Open for sale, Departing soon; the rest become filters.

**11. Primary green fails contrast.** White on `#10b981` is about **2.5:1**; 4.5:1 is the accessibility minimum for this text size. It affects every primary button and green text on tint.
Change: keep the brand green for fills and bars, use a darker token (around `#047857`, about 5.5:1) behind white text and for green text.

**12. Phone width.** The header clips the theme toggle, and the tabs collapse to "Overview" and "More", so nine sections are hidden. Guides will use this on the ground. Make the tab row scroll sideways.

## P2: micro details that separate premium from generic

**Words**
- "1 seats left" (`groups-columns.tsx:372`), "Break-even headcount: 1 seats". Add one plural helper.
- Money appears as `LKR 2.87M`, `LKR 2,870,000.00` and `LKR 0.00` on one tab. Rule: compact in summary tiles, exact in rows and forms, "None" instead of zero.
- "Restricted" in the Passport column and "Supplier TBD · Driver TBD" read as system language. Say "Hidden for your role", "No driver yet".
- "Departure countdown: Departed" repeats itself.

**Colour and hierarchy**
- A status that draws the eye works only if it is rare. The header has four chips and each table row has three or four. Colour only what needs action; show normal states ("Umrah", "Selling", "Planning") as plain text.
- "Collected" is green at 14% collected. Colour should judge the value, not the category.
- Add Booking shows a red outstanding balance before anything is typed. Red at rest teaches people to ignore red.
- Documents tab: four equal header buttons. Pick one main action.

**Controls**
- `button.tsx:7` forces `min-h-10` on every size, so `xs`, `sm` and `icon-sm` cannot be their named size (the close X is taller than it is wide).
- `dropdown-menu.tsx` checkbox item has `focus:bg-inpu/40` (typo), so it gets no focus highlight.
- Payment method is a read-only text box that opens a menu. Use `SelectMenu`.
- The "Full balance" shortcut is commented out (`record-payment-dialog.tsx`, about line 235). Restore it: the commonest amount should be one click.
- Payment error banner has no `role="alert"`; the confirm dialog's does.
- Add Booking button is greyed with no hint of what is missing.

**Density and layout**
- The Action queue banner offers three exits ("Back to action queue", "Back to Needs attention", "Show all records"). Keep one back link and one "show all".
- Transport and Hotels repeat "Not Requested" + "Configure" + "TBD" on every row. Show one summary line with a single "Configure all".
- Dialog titles are `text-xl`, sheet titles `text-2xl`. Choose one.
- 50 uses of 10-11px text in the module. Set 12px as the floor for anything a person must read.

**Motion and feedback**
- Dialogs, sheets, menus and toasts have no reduced-motion handling; only two animations do.
- Dialog (100ms) and sheet (200ms) timing is fine. Do not add more animation.
- Replace the generic route skeleton with one shaped like each page, so nothing jumps on load.

## Why it can read as AI generated, and the fix

| Tell | Replace with |
|---|---|
| Row of four identical stat cards on every page | Only numbers that change a decision, each clickable |
| Tinted pill on every value | Plain text by default, colour for exceptions |
| Cards inside a gradient page, glass blur on every overlay | Fewer containers, solid surfaces, dividers |
| Every section has the same weight | One thing per screen is obviously first |
| Labels that describe the database ("Operational status: Preparing", "Snapshot requirements") | Words your staff say aloud |

Extend the boarding-pass idea: a departure timeline (today, ticketing cutoff, visa cutoff, flight) as the header of a group, a room grid that looks like rooms. Domain shapes are what a template cannot produce.

## Rules for converting the whole product

1. One fact, one number, one name, everywhere.
2. The screen reflects today's date and the record's state. No action that makes no sense now.
3. One primary button per screen, and it is the next step.
4. Colour means "look at this". Normal is neutral.
5. The answer to "what is wrong and what do I do" is visible without scrolling.
6. Every disabled control says why, where a mouse and a keyboard can reach it.
7. Reversible actions get Undo; irreversible ones get a confirmation with consequences.
8. Never lose typed input.
9. Text 12px or more, contrast 4.5:1 or more, plurals and money formatted by shared helpers.
10. Each page has one element that only a travel operator's product would have.

## Suggested order

1. Items 1 to 4 (state and counts).
2. Shared primitives: button sizes, contrast token, dirty/busy dialogs, disabled reasons, focus typo. These fix the whole product at once.
3. Table pinning and column trim, clickable KPIs, fewer tabs.
4. Words, colour restraint, mobile.
5. Then roll the ten rules out module by module.

## Progress

**31 December 2026: items 1 to 4 addressed on screen.**

- Past departure date with no departure recorded now shows "Departure not recorded", blocks Add Booking, and drops sales status, seats left and forecasts.
- "Blocker" counts renamed: Overview shows "critical issues", Readiness shows "Blocked or at risk".
- A past Copilot check reads as due or overdue.
- Flight card says "Seats ticketed"; header says "Travellers ticketed"; a confirmed flight with no seats is flagged.

**Decided the same day:** a past departure can be recorded without "Ready to Depart" if a reason is given; it is kept on the activity trail. On the departure day itself, "Ready to Depart" is still required.

**Still open:** the server accepts a booking on a past-dated group until its departure is recorded.

**Shared components (31 December 2026):**

- Icon buttons are square. Text button sizes are unchanged: `xs` and `sm` still render 40px (about 470 uses). Decided: keep them at 40px.
- Checkbox menu items show focus again.
- Solid buttons use `--primary-solid` and green text uses `--primary-ink`; bars and fills keep the brand green.
- `Button` takes `disabledReason`. Used on the group header button; other greyed buttons still need it.
- `Dialog` and `Sheet` ask before Escape or an outside click drops typed text (`guardTyping`), and take `busy` to block closing while saving. `busy` is wired into departure-group dialogs only. Close and Cancel still close without asking.

**List page (31 December 2026):**

- Name column pinned left, row menu pinned right. Next Blocker sits beside the name.
- Journey is part of the name cell; sales and operations status share one Status column.
- Summary cards filter the list and count all groups. "Upcoming departures" became "Departing in 14 days".
- Tabs are All Groups, Needs attention, My Assigned Groups and Completed. "Ready to Depart" is reached through Filters.


**Phone width (31 December 2026):**

- Header logo is smaller, so the theme button is no longer clipped.
- Below 640px tab rows scroll sideways instead of hiding tabs under "More". Applies to every tab row in the product.
- Summary cards sit two to a row. In list cards the row menu is in the corner and the blocker spans the card.
- Checked at 375px: the list and all eleven group tabs, with no sideways page scroll. Dialogs and sheets were not checked.

**Wording and status colour (31 December 2026):**

- In Departure Groups only warning and danger statuses are tinted; all others are plain text.
- Counts read "1 seat" / "2 seats". Zero headline amounts read "None".
- "Restricted", "TBD" and "snapshot" wording replaced. The departure countdown counts days since departure.
- "Collected" is green only at 100%. Add Booking no longer shows the balance in red.
- Not done: Documents tab header buttons, text below 12px, the Action queue banner, repeated "Configure" rows.

**Dark mode (31 December 2026):** the list and all eleven group tabs have no text below 4.5:1. The discard prompt gained an outline so it separates from the sheet behind it. Other dialogs, sheets and other modules were not checked.

### Remaining items and pickers (31 Dec 2026)

Done: payment method and "Full balance" in Record Payment; Add Booking says what is missing; Visa actions grouped in one menu; smallest text raised to 12px; reduced-motion support; one highlighted "Configure" on Transport; Undo after Close Sales; passport cell separates "Not recorded" from "Hidden for your role". This replaces the "Not done" line in the wording note above.

Decision: no pickers or native selects. Every choose-one list is a dropdown menu with a check mark on the chosen item (`components/ui/select.tsx`, `DropdownMenuItem selected`). Date pickers stay. The searchable combobox was removed; typing a letter jumps to a match.

Not done: a "Configure all" action (no bulk action exists); Undo for anything beyond Close Sales; departure timeline and room grid (new features); page-specific loading skeletons; rollout of the other audit fixes to other modules; the server still accepts a booking on a past-dated group until departure is recorded.
