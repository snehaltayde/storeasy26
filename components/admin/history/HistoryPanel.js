"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Badge, Banner, Button, SkeletonText } from "../editor/fields/parts";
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

const ROW = "w-full rounded-md px-2 py-1.5 text-left outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring";

export function HistoryPanelView({ documentId = null, list, rows, selectedKey = null, base = "draft", compare = null, canRestore = false, confirming = false, busy = false, outcome = null, on = {} }) {
  const footer = (
    <p className="border-t border-border pt-2 text-xs text-muted-foreground" data-history-footer="">
      {HISTORY_WORDS.footer}
    </p>
  );
  if (!list || list.status === "loading") {
    return (
      <section aria-label={HISTORY_WORDS.title} aria-busy="true" className="space-y-3" data-history={documentId || ""} data-history-state="loading">
        <SkeletonText lines={4} />
        {footer}
      </section>
    );
  }
  if (list.status === "error") {
    return (
      <section aria-label={HISTORY_WORDS.title} className="space-y-3" data-history={documentId || ""} data-history-state="error">
        <Banner
          tone="danger"
          actions={
            <Button size="sm" onClick={on.retry} data-read-control="" data-history-retry="">
              {HISTORY_WORDS.tryAgain}
            </Button>
          }
        >
          {list.message || HISTORY_WORDS.loadFailed}
        </Banner>
        {footer}
      </section>
    );
  }
  const selected = rows.find((r) => r.key === selectedKey) || null;
  return (
    <section aria-label={HISTORY_WORDS.title} className="space-y-3" data-history={documentId || ""} data-history-state={rows.length ? "ready" : "empty"}>
      {outcome && (
        <Banner
          tone={outcome.kind === "ok" ? "success" : outcome.kind === "conflict" ? "warning" : "danger"}
          title={outcome.title || null}
          actions={
            outcome.kind === "conflict" || outcome.kind === "pruned" ? (
              <Button size="sm" onClick={outcome.kind === "conflict" ? on.reloadPage : on.retry} data-read-control="" data-history-reload="">
                {HISTORY_WORDS.reload}
              </Button>
            ) : null
          }
        >
          <span data-history-outcome={outcome.kind}>{outcome.words}</span>
        </Banner>
      )}
      {rows.length === 0 ? (
        <p className="text-[13px] text-muted-foreground" data-history-empty="">
          {HISTORY_WORDS.empty}
        </p>
      ) : (
        <ul className="space-y-0.5" data-history-list="">
          {rows.map((r) => {
            const open = r.key === selectedKey;
            return (
              <li key={r.key} data-history-row={r.type} data-history-kind={r.kind}>
                <button type="button" className={cn(ROW, open && "bg-muted")} aria-pressed={r.restorable ? open : undefined} onClick={() => on.select?.(r)} data-read-control="">
                  <span className="flex flex-wrap items-center gap-2 text-[13px] font-medium text-foreground">
                    {r.title}
                    {r.live && (
                      <Badge tone="success" data-history-live="">
                        {HISTORY_WORDS.liveNow}
                      </Badge>
                    )}
                  </span>
                  <span className="block text-xs text-muted-foreground">{[r.by, [r.when, r.ago].filter(Boolean).join(", ")].filter(Boolean).join(" · ")}</span>
                  {r.note && <span className="block text-xs text-muted-foreground">{r.note}</span>}
                </button>
                {open && (
                  <div className="space-y-2 px-2 pt-1 pb-2" data-history-detail="">
                    {!r.restorable ? (
                      <p className="text-xs text-muted-foreground">{HISTORY_WORDS.notRestorable}</p>
                    ) : (
                      <>
                        <label className="flex items-center gap-2 text-xs text-muted-foreground">
                          <Switch checked={base === "live"} onCheckedChange={(v) => on.base?.(v ? "live" : "draft")} data-read-control="" data-history-base="" aria-label={HISTORY_WORDS.compareWithLive} />
                          {HISTORY_WORDS.compareWithLive}
                        </label>
                        <CompareRows view={compare} />
                        {canRestore &&
                          (confirming ? (
                            <RestoreConfirm busy={busy} onConfirm={() => on.confirm?.(r)} onCancel={on.cancel} />
                          ) : (
                            <Button size="sm" onClick={() => on.restore?.(r)} disabled={busy} data-history-restore="">
                              {HISTORY_WORDS.restore}
                            </Button>
                          ))}
                      </>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {selected == null && rows.length > 0 && <p className="text-xs text-muted-foreground">{HISTORY_WORDS.pick}</p>}
      {list.more && (
        <Button size="sm" variant="ghost" busy={list.older === true} onClick={on.older} data-read-control="" data-history-older="">
          {HISTORY_WORDS.showOlder}
        </Button>
      )}
      {footer}
    </section>
  );
}

export default function HistoryPanel({ documentId, call, canRestore = false, onRestore, timeZone }) {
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

  return <HistoryPanelView documentId={documentId} list={list} rows={rows} selectedKey={selectedKey} base={base} compare={compare} canRestore={canRestore && Boolean(onRestore)} confirming={confirming} busy={busy} outcome={outcome} on={on} />;
}
