"use client";

import { useState } from "react";
import { AlertTriangle, Clock } from "lucide-react";
import { Banner, Button } from "../fields/parts";
import { SCHEDULE_WORDS, noticeActionsFor, scheduleErrorOf, scheduleNoticeOf } from "./scheduleModel";

// Phase 10 line 1 (PUB-07): a document's schedule in its own area. Pending:
// "This is scheduled for <time>. Saving new changes stops the schedule…" with
// Cancel schedule. Stale or failed: the reason with Publish now / Schedule
// again / Dismiss (Dismiss cancels it). Staff and support see the words
// only: no control is rendered for them.
//   schedule   getDocument's schedule (or null: nothing renders)
//   access     { canPublish }
//   call       documentsApi.call (cancelSchedule)
//   onChanged()          after a cancel or dismiss (the host reads the document again)
//   onPublishNow(), onScheduleAgain()
export function ScheduledNoticeView({ notice, actions = [], busy = false, error = null, onAction }) {
  if (!notice) return null;
  const label = { cancelSchedule: SCHEDULE_WORDS.cancelSchedule, publishNow: SCHEDULE_WORDS.publishNow, scheduleAgain: SCHEDULE_WORDS.scheduleAgain, dismiss: SCHEDULE_WORDS.dismiss };
  return (
    <div role="status" data-scheduled-notice="" data-tone={notice.tone}>
      <Banner
        tone={notice.tone}
        icon={notice.tone === "warning" ? AlertTriangle : Clock}
        wrapActions
        title={notice.words}
        actions={
          actions.length ? (
            <div className="flex flex-wrap gap-2">
              {actions.map((a) => (
                <Button key={a} size="sm" variant={a === "publishNow" ? "primary" : a === "dismiss" ? "ghost" : "secondary"} busy={busy && (a === "cancelSchedule" || a === "dismiss")} disabled={busy} onClick={() => onAction?.(a)} data-schedule-action={a}>
                  {label[a]}
                </Button>
              ))}
            </div>
          ) : null
        }
      />
      {error && (
        <p role="alert" className="mt-1 text-[0.8125rem] text-destructive">
          {error.words}
        </p>
      )}
    </div>
  );
}

export default function ScheduledNotice({ schedule, access = null, call, onChanged, onPublishNow, onScheduleAgain }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const notice = scheduleNoticeOf(schedule);
  const act = async (a) => {
    if (a === "publishNow") return onPublishNow?.();
    if (a === "scheduleAgain") return onScheduleAgain?.();
    setBusy(true);
    setError(null);
    const r = await call("cancelSchedule", { setId: schedule.setId });
    setBusy(false);
    if (r?.ok) onChanged?.();
    else setError(scheduleErrorOf(r));
  };
  return <ScheduledNoticeView notice={notice} actions={noticeActionsFor(notice, access)} busy={busy} error={error} onAction={act} />;
}
