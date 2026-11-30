"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { ArrowLeft, CircleDashed, CircleDot, CircleOff, Clock, History as HistoryIcon, Info, RotateCcw, Undo2 } from "lucide-react";
import { Badge, Banner, Button } from "../editor/fields/parts";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/components/ui/utils";
import CompareRows from "./CompareRows";
import RestoreConfirm from "./RestoreConfirm";
import { HISTORY_WORDS, historyRows, cursorOf, mergePages, compareViewOf, restoreOutcomeOf } from "./historyModel";

// Phase 10 line 2: one document's History (the Editor's History tab and the
// Studio's HistoryRail). Reads: listHistory (50 a page, Show older) and
// compareVersion (storefront.read), so support sees and compares. Restore as
// draft is rendered only with canRestore (storefront.write): support's DOM
// has no Restore at all, and the server answers 403 anyway.
//   documentId          the document whose history this is
//   call(op, args)      documentsApi call() (the host's, read-only for support)
//   canRestore          storefront.write
//   onRestore(versionId) the open store's restoreVersion (draft only); resolves
//                       to documentsApi's answer. The store adopts the new
//                       draft, so the host's chip changes by itself.
//   timeZone            for the times (optional)
//   layout              "split" (the Editor: the list beside the selected
//                       version, stacked below 768px) or "stack" (the Studio
//                       rail: the selected version opens under its row)
//
// Design (docs/UI.md "History"): a timeline, newest first, one glyph per kind
// on a hairline spine; the live version's glyph is the success dot with a
// halo. Events (taken offline, undone, published on schedule) are quieter
// rows marked "Not a version". Keyboard: arrows, Home and End move through
// the rows (one tab stop), Enter or Space opens one; Escape leaves the
// restore confirm.

// the glyph on the spine for each kind (versions) and each event
const EVENT_GLYPH = { offline: CircleOff, undone: Undo2, scheduled: Clock };
function Node({ row }) {
  const box = "absolute left-0 top-[7px] flex size-5 items-center justify-center rounded-full bg-background";
  if (row.type === "event") {
    const G = EVENT_GLYPH[row.kind] || CircleOff;
    return (
      <span aria-hidden className={cn(box, "text-muted-foreground")} data-history-node={row.kind}>
        <G className="size-3.5" />
      </span>
    );
  }
  if (row.kind === "published") {
    return (
      <span aria-hidden className={box} data-history-node="published">
        <span className={cn("size-2.5 rounded-full", row.live ? "bg-success ring-[3px] ring-success/25" : "bg-foreground/70")} />
      </span>
    );
  }
  const G = row.kind === "undo_saved" ? CircleDot : row.kind === "migrated" ? CircleDashed : null;
  return (
    <span aria-hidden className={cn(box, "text-muted-foreground")} data-history-node={row.kind}>
      {G ? <G className="size-3.5" /> : <span className="size-2 rounded-full border-[1.5px] border-current" />}
    </span>
  );
}

function LiveBadge() {
  return (
    <Badge tone="success" className="gap-1" data-history-live="">
      <span aria-hidden className="size-1.5 rounded-full bg-current" />
      {HISTORY_WORDS.liveNow}
    </Badge>
  );
}

// "Asha Rao, Tue 1 Dec, 10:00, 5 minutes ago"
function Meta({ row, className = "" }) {
  return (
    <span className={cn("block text-xs text-muted-foreground", className)}>
      {row.by && <span>{row.by}, </span>}
      <span className="whitespace-nowrap">
        <time dateTime={row.createdAt || undefined}>{row.when}</time>
        {row.ago && <span>, {row.ago}</span>}
      </span>
    </span>
  );
}

const TIMELINE_ROW = "relative pl-7 before:absolute before:left-[9.5px] before:top-0 before:bottom-0 before:w-px before:bg-border first:before:top-4 last:before:bottom-auto last:before:h-4";
const ROW_BUTTON = "w-full rounded-md px-2.5 py-2 text-left outline-none transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none pointer-coarse:py-2.5";

function ListSkeleton() {
  return (
    <ul aria-hidden className="space-y-1" data-history-skeleton="">
      {[0, 1, 2, 3].map((i) => (
        <li key={i} className={TIMELINE_ROW}>
          <span className="absolute left-[5px] top-[11px] size-2.5 rounded-full bg-muted" />
          <div className="space-y-1.5 px-2.5 py-2">
            <Skeleton className="h-3.5 w-28" />
            <Skeleton className="h-3 w-44 max-w-full" />
          </div>
        </li>
      ))}
    </ul>
  );
}

// the selected row's side: what restoring it would change, and Restore
function Detail({ row, layout, base, compare, canRestore, confirming, busy, on, headingRef, restoreRef }) {
  const split = layout === "split";
  // a version pruned since the list was read: nothing to compare or restore
  const gone = compare?.status === "pruned";
  return (
    <div className={cn("space-y-3", split ? "p-4 md:p-5" : "px-2.5 pt-1 pb-3")} aria-busy={compare?.status === "loading" || undefined} data-history-detail="">
      {split && (
        <header className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 ref={headingRef} tabIndex={-1} className="text-base font-semibold text-foreground outline-none">
              {row.title}
            </h3>
            {row.live && <LiveBadge />}
          </div>
          <Meta row={row} />
          {row.note && <p className="text-[13px] text-foreground">{row.note}</p>}
        </header>
      )}
      {!row.restorable ? (
        <p className="flex items-start gap-2 text-[13px] text-muted-foreground" data-history-record="">
          <Info aria-hidden className="mt-0.5 size-4 shrink-0" />
          {HISTORY_WORDS.notRestorable}
        </p>
      ) : (
        <>
          {!gone && (
          <label className="flex w-fit cursor-pointer items-center gap-2 text-[13px] text-foreground">
            <Switch checked={base === "live"} onCheckedChange={(v) => on.base?.(v ? "live" : "draft")} data-read-control="" data-history-base="" aria-label={HISTORY_WORDS.compareWithLive} />
            {HISTORY_WORDS.compareWithLive}
          </label>
          )}
          <div className="rounded-md border border-border bg-card p-3">
            <CompareRows view={compare} />
          </div>
          {gone && (
            <Button size="sm" onClick={on.retry} data-read-control="" data-history-reload="">
              {HISTORY_WORDS.reload}
            </Button>
          )}
          {canRestore && !gone &&
            (confirming ? (
              <RestoreConfirm busy={busy} onConfirm={() => on.confirm?.(row)} onCancel={on.cancel} />
            ) : (
              <Button ref={restoreRef} size="sm" icon={<RotateCcw aria-hidden />} onClick={() => on.restore?.(row)} disabled={busy} data-history-restore="">
                {HISTORY_WORDS.restore}
              </Button>
            ))}
        </>
      )}
      {split && (
        <Button size="sm" variant="ghost" className="md:hidden" icon={<ArrowLeft aria-hidden />} onClick={on.backToList} data-read-control="" data-history-back="">
          {HISTORY_WORDS.backToList}
        </Button>
      )}
    </div>
  );
}

export function HistoryPanelView({ documentId = null, list, rows, selectedKey = null, base = "draft", compare = null, canRestore = false, confirming = false, busy = false, outcome = null, layout = "split", on = {} }) {
  const split = layout === "split";
  const uid = useId();
  const listRef = useRef(null);
  const headingRef = useRef(null);
  const restoreRef = useRef(null);
  const outcomeRef = useRef(null);
  const wantFocus = useRef(false);
  const wasConfirming = useRef(confirming);

  // a phone stacks the compare under the list: take the reader there
  useEffect(() => {
    if (!wantFocus.current || !selectedKey) return;
    wantFocus.current = false;
    if (split && typeof window !== "undefined" && window.matchMedia?.("(max-width: 767px)").matches) {
      const h = headingRef.current;
      h?.closest("[data-history-pane]")?.scrollIntoView({ block: "start" });
      h?.focus({ preventScroll: true });
    }
  }, [selectedKey, split]);
  // Cancel (or Escape) in the confirm puts focus back on Restore
  useEffect(() => {
    if (wasConfirming.current && !confirming && !outcome) restoreRef.current?.focus();
    wasConfirming.current = confirming;
  }, [confirming, outcome]);
  // a restore's answer is read out where focus lands
  const listStatus = list?.status;
  useEffect(() => {
    if (outcome && listStatus === "ready") outcomeRef.current?.focus();
  }, [outcome, listStatus]);

  const rowButtons = () => [...(listRef.current?.querySelectorAll("button[data-history-key]") || [])];
  const onListKey = (e) => {
    if (!e.target?.matches?.("button[data-history-key]")) return;
    const all = rowButtons();
    const i = all.indexOf(e.target);
    const to = e.key === "ArrowDown" ? i + 1 : e.key === "ArrowUp" ? i - 1 : e.key === "Home" ? 0 : e.key === "End" ? all.length - 1 : null;
    if (to == null || i < 0) return;
    e.preventDefault();
    const next = all[Math.max(0, Math.min(all.length - 1, to))];
    for (const b of all) b.tabIndex = b === next ? 0 : -1;
    next?.focus();
  };
  const backToList = () => {
    const b = rowButtons().find((x) => x.dataset.historyKey === selectedKey);
    b?.focus();
    on.backToList?.();
  };

  const footer = (
    <p className="text-xs text-muted-foreground" data-history-footer="">
      {HISTORY_WORDS.footer}
    </p>
  );
  const shell = (state, children, busyNow = false) => (
    <section aria-label={HISTORY_WORDS.title} aria-busy={busyNow || undefined} className={cn(split ? "flex min-h-0 flex-col gap-3" : "space-y-3")} data-history={documentId || ""} data-history-state={state} data-history-layout={layout}>
      {children}
    </section>
  );

  if (!list || list.status === "loading") {
    return shell(
      "loading",
      split ? (
        <div className="grid min-h-0 flex-1 gap-4 md:grid-cols-[20rem_minmax(0,1fr)]">
          <div className="space-y-3">
            <ListSkeleton />
            {footer}
          </div>
          <div aria-hidden className="hidden space-y-3 rounded-card border border-border bg-card p-5 md:block">
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-3 w-56" />
            <Skeleton className="h-24 w-full" />
          </div>
        </div>
      ) : (
        <>
          <ListSkeleton />
          {footer}
        </>
      ),
      true,
    );
  }
  if (list.status === "error") {
    return shell(
      "error",
      <>
        <Banner
          tone="danger"
          wrapActions
          actions={
            <Button size="sm" onClick={on.retry} data-read-control="" data-history-retry="">
              {HISTORY_WORDS.tryAgain}
            </Button>
          }
        >
          {list.message || HISTORY_WORDS.loadFailed}
        </Banner>
        {footer}
      </>,
    );
  }

  const selected = rows.find((r) => r.key === selectedKey) || null;
  const tabStop = selected?.key || rows[0]?.key;
  const detailId = `${uid}-detail`;
  const detail = (r) => <Detail row={r} layout={layout} base={base} compare={compare} canRestore={canRestore} confirming={confirming} busy={busy} on={{ ...on, backToList }} headingRef={headingRef} restoreRef={restoreRef} />;

  const outcomeBanner = outcome && (
    <div ref={outcomeRef} tabIndex={-1} className="rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring">
      <Banner
        tone={outcome.kind === "ok" ? "success" : outcome.kind === "conflict" ? "warning" : "danger"}
        title={outcome.title || null}
        wrapActions
        actions={
          outcome.kind === "conflict" || outcome.kind === "pruned" ? (
            <Button size="sm" onClick={outcome.kind === "conflict" ? on.reloadPage : on.retry} data-read-control="" data-history-reload="">
              {HISTORY_WORDS.reload}
            </Button>
          ) : null
        }
      >
        <span role="status" data-history-outcome={outcome.kind}>
          {outcome.words}
        </span>
      </Banner>
    </div>
  );

  const listEl =
    rows.length === 0 ? (
      <div className="flex items-start gap-3 rounded-card border border-dashed border-border p-4 text-[13px] text-muted-foreground" data-history-empty="">
        <HistoryIcon aria-hidden className="mt-0.5 size-4 shrink-0" />
        <p>{HISTORY_WORDS.empty}</p>
      </div>
    ) : (
      <ul ref={listRef} aria-label={HISTORY_WORDS.listLabel} onKeyDown={onListKey} data-history-list="">
        {rows.map((r) => {
          const open = r.key === selectedKey;
          const event = r.type === "event";
          return (
            <li key={r.key} className={TIMELINE_ROW} data-history-row={r.type} data-history-kind={r.kind}>
              <Node row={r} />
              <button
                type="button"
                tabIndex={r.key === tabStop ? 0 : -1}
                className={cn(ROW_BUTTON, open && "bg-muted shadow-[inset_2px_0_0_var(--primary)]")}
                aria-pressed={open}
                aria-controls={split && open ? detailId : undefined}
                onClick={() => {
                  wantFocus.current = !open;
                  on.select?.(r);
                }}
                data-history-key={r.key}
                data-read-control=""
              >
                <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className={cn("text-[13px] font-medium", event ? "text-muted-foreground" : "text-foreground")}>{r.title}</span>
                  {r.live && <LiveBadge />}
                  {event && (
                    <span className="rounded-full border border-dashed border-border px-1.5 text-[11px] leading-4 text-muted-foreground" data-history-event-tag="">
                      {HISTORY_WORDS.eventTag}
                    </span>
                  )}
                </span>
                <Meta row={r} className="mt-0.5" />
                {r.note && <span className="mt-0.5 block text-xs text-foreground/80">{r.note}</span>}
              </button>
              {!split && open && detail(r)}
            </li>
          );
        })}
      </ul>
    );

  const older = list.more && (
    <Button size="sm" variant="outline" className="w-full" busy={list.older === true} onClick={on.older} data-read-control="" data-history-older="">
      {HISTORY_WORDS.showOlder}
    </Button>
  );

  if (!split) {
    return shell(
      rows.length ? "ready" : "empty",
      <>
        {outcomeBanner}
        {listEl}
        {selected == null && rows.length > 0 && <p className="text-xs text-muted-foreground">{HISTORY_WORDS.pick}</p>}
        {older}
        <div className="border-t border-border pt-2">{footer}</div>
      </>,
    );
  }

  return shell(
    rows.length ? "ready" : "empty",
    <>
      {outcomeBanner}
      <div className="grid min-h-0 flex-1 gap-4 md:grid-cols-[20rem_minmax(0,1fr)]">
        <div className="flex min-h-0 flex-col gap-3 md:overflow-y-auto md:pr-1">
          {listEl}
          {older}
          <div className="border-t border-border pt-2">{footer}</div>
        </div>
        <div id={detailId} className={cn("min-h-0 scroll-mt-20 rounded-card border border-border bg-card shadow-card md:max-h-full md:self-start md:overflow-y-auto", !selected && "hidden md:block")} data-history-pane="">
          {selected ? (
            detail(selected)
          ) : rows.length > 0 ? (
            <p className="flex items-start gap-2 p-5 text-[13px] text-muted-foreground">
              <HistoryIcon aria-hidden className="mt-0.5 size-4 shrink-0" />
              {HISTORY_WORDS.pick}
            </p>
          ) : null}
        </div>
      </div>
    </>,
  );
}

export default function HistoryPanel({ documentId, call, canRestore = false, onRestore, timeZone, layout = "split" }) {
  const [list, setList] = useState({ status: "loading" });
  const [selectedKey, setSelectedKey] = useState(null);
  const [base, setBase] = useState("draft");
  const [compare, setCompare] = useState(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState(null);
  const seq = useRef(0);
  const cmpSeq = useRef(0);

  const load = useCallback(async () => {
    const mine = ++seq.current;
    if (!documentId || !call) return;
    setList({ status: "loading" });
    const r = await call("listHistory", documentId);
    if (mine !== seq.current) return;
    if (r?.ok) setList({ status: "ready", versions: r.data.versions || [], events: r.data.events || [], more: r.data.more === true });
    else setList({ status: "error", message: r?.message || null });
  }, [call, documentId]);

  const runCompare = useCallback(
    async (versionId, b) => {
      const mine = ++cmpSeq.current;
      setCompare({ status: "loading" });
      const r = await call("compareVersion", { id: documentId, versionId, base: b });
      if (mine === cmpSeq.current) setCompare(compareViewOf(r, b));
    },
    [call, documentId],
  );

  useEffect(() => {
    setSelectedKey(null);
    setCompare(null);
    setConfirming(false);
    setOutcome(null);
    load();
  }, [load]);

  const rows = list.status === "ready" ? historyRows(list, { timeZone }) : [];
  const selected = rows.find((r) => r.key === selectedKey) || null;

  const on = {
    retry: () => {
      setOutcome(null);
      setSelectedKey(null);
      setCompare(null);
      load();
    },
    reloadPage: () => typeof window !== "undefined" && window.location.reload(),
    select: (r) => {
      setConfirming(false);
      if (r.key === selectedKey) {
        setSelectedKey(null);
        return;
      }
      setSelectedKey(r.key);
      setCompare(null);
      if (r.restorable) runCompare(r.id, base);
    },
    // a phone's "Back to the list": the list again, the row still marked
    backToList: () => setConfirming(false),
    base: (b) => {
      setBase(b);
      if (selected?.restorable) runCompare(selected.id, b);
    },
    older: async () => {
      if (list.status !== "ready" || list.older) return;
      const before = cursorOf(list.versions);
      if (!before) return;
      setList((l) => ({ ...l, older: true }));
      const mine = seq.current;
      const r = await call("listHistory", { id: documentId, before });
      if (mine !== seq.current) return;
      if (r?.ok) setList((l) => ({ status: "ready", ...mergePages(l, r.data) }));
      else {
        setList((l) => ({ ...l, older: false }));
        setOutcome({ kind: "refused", words: r?.message || HISTORY_WORDS.loadFailed });
      }
    },
    restore: () => {
      setOutcome(null);
      setConfirming(true);
    },
    cancel: () => setConfirming(false),
    confirm: async (r) => {
      if (!canRestore || !onRestore) return;
      setBusy(true);
      let res;
      try {
        res = await onRestore(r.id);
      } catch {
        res = null;
      }
      setBusy(false);
      setConfirming(false);
      const o = restoreOutcomeOf(res);
      setOutcome(o);
      if (o.kind === "ok") {
        // the new draft is this version, and the replaced one is now a row
        await load();
        setSelectedKey(null);
        setCompare(null);
      }
    },
  };

  return <HistoryPanelView documentId={documentId} list={list} rows={rows} selectedKey={selectedKey} base={base} compare={compare} canRestore={canRestore && Boolean(onRestore)} confirming={confirming} busy={busy} outcome={outcome} layout={layout} on={on} />;
}
