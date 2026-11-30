"use client";

import { Button } from "../editor/fields/parts";
import { HISTORY_WORDS } from "./historyModel";

// Phase 10 line 2: the confirm before Restore as draft, a panel in place (as
// Take offline's is). Only rendered for someone who may write the draft.
export default function RestoreConfirm({ busy = false, onConfirm, onCancel }) {
  return (
    <div className="space-y-2 rounded-md border border-border bg-muted/40 p-2.5 text-[13px]" data-history-confirm="">
      <p className="font-medium text-foreground">{HISTORY_WORDS.confirmTitle}</p>
      <p className="text-muted-foreground">{HISTORY_WORDS.confirm}</p>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="primary" busy={busy} onClick={onConfirm} data-history-restore-confirm="">
          {HISTORY_WORDS.confirmYes}
        </Button>
        <Button size="sm" onClick={onCancel} disabled={busy}>
          {HISTORY_WORDS.cancel}
        </Button>
      </div>
    </div>
  );
}
