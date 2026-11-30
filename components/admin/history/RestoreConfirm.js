"use client";

import { useEffect, useId, useRef } from "react";
import { Button } from "../editor/fields/parts";
import { HISTORY_WORDS } from "./historyModel";

// Phase 10 line 2: the confirm before Restore as draft, a panel in place (as
// Take offline's is). Only rendered for someone who may write the draft.
// Focus moves into it when it opens; Escape cancels (HistoryPanelView puts
// focus back on Restore).
export default function RestoreConfirm({ busy = false, onConfirm, onCancel }) {
  const ref = useRef(null);
  const id = useId();
  useEffect(() => {
    ref.current?.focus();
  }, []);
  return (
    <div
      ref={ref}
      tabIndex={-1}
      role="group"
      aria-labelledby={`${id}-t`}
      aria-describedby={`${id}-d`}
      onKeyDown={(e) => {
        if (e.key === "Escape" && !busy) {
          e.stopPropagation();
          onCancel?.();
        }
      }}
      className="space-y-2 rounded-md border border-l-4 border-border border-l-warning bg-muted/40 p-3 text-[13px] outline-none focus-visible:ring-2 focus-visible:ring-ring"
      data-history-confirm=""
    >
      <p id={`${id}-t`} className="font-medium text-foreground">
        {HISTORY_WORDS.confirmTitle}
      </p>
      <p id={`${id}-d`} className="text-muted-foreground">
        {HISTORY_WORDS.confirm}
      </p>
      <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row">
        <Button size="sm" variant="ghost" onClick={onCancel} disabled={busy}>
          {HISTORY_WORDS.cancel}
        </Button>
        <Button size="sm" variant="primary" busy={busy} onClick={onConfirm} data-history-restore-confirm="">
          {HISTORY_WORDS.confirmYes}
        </Button>
      </div>
    </div>
  );
}
