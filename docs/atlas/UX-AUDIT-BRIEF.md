# UX audit brief (for Antigravity)

You are auditing Storeasy's user experience. Your job in this pass is to **find and record UX gaps**. Do not change any code. Claude turns your findings into a ranked backlog and builds the fixes.

## What Storeasy is

A multi-store storefront platform for D2C founders whose catalog lives in Shopify. There are three surfaces:

1. **Platform console** (`/platform`): Storeasy's own operators run every store.
2. **Store admin** (`/admin`): a founder and their team run one store.
3. **Storefront**: what shoppers see.

The owner's goal: it should feel like a finished, enterprise-grade SaaS product. Today it feels unfinished.

## Rules for this pass

- **Findings only.** No code edits, no commits to `main`, no dependency changes, no deploys.
- Work on the **local harness**, never on storeasy.in:
  - `pnpm dev:roles` starts it. Use `http://roles.localhost:3018` for the store and `http://storeasy.localhost:3018` for the platform host. Logins for every role are in `.design-data-roles/roles-seed.json`.
  - If the harness warns that migrations are behind, tell the owner. Do not run `pnpm seed:roles --reset` yourself; it wipes local data.
- Never type real card details. Test orders use `snehal@mediastic.in` and are cancelled afterwards.
- Do not invent facts in findings. If you could not reach a screen, say so.

## What to walk

Use the Feature Atlas as your checklist. Every record names a screen and its actions.

| Surface | Atlas | Status |
|---|---|---|
| Platform console | `docs/atlas/platform.md` | ready: start here |
| Store admin | `docs/atlas/admin.md` | to come |
| Storefront | `docs/atlas/storefront.md` | to come |

For each feature in the atlas:

1. Do the main task as each role that can reach it. For the platform, that is an operator. For the store admin, do it as owner, admin, staff and support. For the storefront, do it as an anonymous shopper and as a signed-in shopper.
2. Do it at **1440px** and at **390px** wide.
3. Try the unhappy paths: empty data, a wrong input, a slow network, pressing Back, double-clicking a button, and opening the same screen in two tabs.
4. Try the keyboard only: Tab order, visible focus, Escape closes dialogs, Enter submits.

## What counts as a finding

Look for anything that would make an enterprise buyer hesitate:

- **Findability:** you could not find the feature, or the menu name did not match what it does.
- **Clarity:** a label, status, error or empty state that does not say what happened or what to do next.
- **Consistency:** the same thing looks or behaves differently on two screens (tables, filters, dialogs, status labels, dates, money, buttons).
- **Efficiency:** too many clicks, no search, no filter, no bulk action, no export, no keyboard shortcut where one is expected.
- **Safety:** a destructive action with no confirmation, no undo, or no record of who did it.
- **Feedback:** nothing visibly happens after an action; no loading state; stale data after a save.
- **Dead ends:** a link to nowhere, a button that does nothing, a message that points to a screen that does not exist.
- **Mobile:** content cut off, sideways scrolling, tap targets too small, dialogs taller than the screen.
- **Accessibility:** poor contrast, colour as the only signal, missing focus, unlabeled controls.
- **Polish:** misaligned elements, jumping layout, placeholder or made-up content, jargon or internal names shown to the user.

The atlas already lists known gaps and possible defects for each feature. Confirm or refute those where you can, and add what the code reading could not see.

## How to record findings

One file per surface: `docs/atlas/ux-findings/platform.md`, `admin.md`, `storefront.md`. One entry per finding, in this exact shape:

```markdown
### <short title>
- **Feature:** <atlas record number and name, e.g. 2.5 Suspend and resume a store>
- **Screen:** <URL path>
- **Role:** <operator | owner | admin | staff | support | shopper | signed-in shopper>
- **Width:** <1440 | 390 | both>
- **Steps:** <numbered steps to see it>
- **What happens:** <what you saw>
- **What should happen:** <what a finished product would do>
- **Type:** <findability | clarity | consistency | efficiency | safety | feedback | dead end | mobile | accessibility | polish>
- **Severity:** <blocker | major | minor>
- **Screenshot:** <docs/atlas/ux-findings/img/<name>.png, or "none">
```

Severity:
- **blocker:** the task cannot be completed, or data or money could be lost.
- **major:** the task can be completed, but most people would struggle or lose trust.
- **minor:** a rough edge.

Save screenshots in `docs/atlas/ux-findings/img/`. Keep each under 500 KB.

At the top of each findings file, add a short summary: how many findings by severity, and the five you think matter most.

## When you finish a surface

Commit only the findings files and screenshots, on a branch named `ux-audit/<surface>`. Do not merge it. Tell the owner it is ready, and Claude will review it and merge it into the backlog.
