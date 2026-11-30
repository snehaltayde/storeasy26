"use client";

import { useState } from "react";
import { AlertTriangle, Clock } from "lucide-react";
import { Banner, Button, Input } from "../fields/parts";
import { isoToLocalInput } from "@/lib/admin/schedule";
import { SCHEDULE_WORDS, pickTime, scheduleErrorOf, scheduleRequest, MIN_AHEAD_MS, MAX_AHEAD_MS } from "./scheduleModel";

// Phase 10 line 1 (PUB-07): Publish later. A date and time in the founder's
// own time, read back in plain words, then schedulePublish for `items`
// ([{ id, revision, draftHash }], the set Publish would send). Only rendered
// for someone who may publish: the hosts leave it out for staff and support.
//   call         documentsApi.call
//   onScheduled({ setId, at, documents }), onCancel(), onReload(), onCancelOther(setId)
//   nowMs        for tests
//   blocked   words for why nothing can be scheduled yet (e.g. nothing ticked):
//             shown above the buttons, and Schedule stays off
export function SchedulePickerView({ value, check, busy = false, error = null, blocked = null, onChange, onSchedule, onCancel, onReload, onCancelOther, nowMs = null }) {
  const now = nowMs ?? Date.now();
  const bad = Boolean(value && check?.error);
  return (
    <div
      className="space-y-3 rounded-md border border-border bg-muted/40 p-3"
      role="group"
      aria-labelledby="schedule-title"
      data-schedule-picker=""
      onKeyDown={(e) => {
        if (e.key === "Enter" && e.target?.id === "schedule-at" && check?.iso && !busy && !blocked) {
          e.preventDefault();
          onSchedule?.();
        }
      }}
    >
      <p id="schedule-title" className="flex items-center gap-2 text-sm font-medium text-foreground">
        <Clock aria-hidden className="size-4 text-info" />
        {SCHEDULE_WORDS.when}
      </p>
      <div className="space-y-1.5">
        <label className="block text-[0.8125rem] font-medium text-foreground" htmlFor="schedule-at">
          {SCHEDULE_WORDS.pickTime}
        </label>
        <Input
          id="schedule-at"
          type="datetime-local"
          className="w-full sm:w-64"
          value={value}
          min={isoToLocalInput(new Date(now + MIN_AHEAD_MS).toISOString())}
          max={isoToLocalInput(new Date(now + MAX_AHEAD_MS).toISOString())}
          onChange={(e) => onChange?.(e.target.value)}
          invalid={bad}
          aria-describedby="schedule-words"
        />
        <p id="schedule-words" aria-live="polite" className={bad ? "text-[0.8125rem] text-destructive" : "text-[0.8125rem] text-muted-foreground"} data-schedule-words="">
          {value ? check?.error || check?.words : SCHEDULE_WORDS.needTime}
        </p>
      </div>
      {blocked && !error && (
        <p className="text-[0.8125rem] font-medium text-warning-text" data-schedule-blocked="">
          {blocked}
        </p>
      )}
      {error && (
        <Banner
          tone="warning"
          icon={AlertTriangle}
          wrapActions
          title={error.words}
          actions={
            error.reload ? (
              <Button size="sm" onClick={onReload}>{SCHEDULE_WORDS.reload}</Button>
            ) : error.cancelSetId ? (
              <Button size="sm" onClick={() => onCancelOther?.(error.cancelSetId)}>{SCHEDULE_WORDS.cancelSchedule}</Button>
            ) : null
          }
        />
      )}
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button size="sm" variant="ghost" onClick={onCancel} disabled={busy}>
          {SCHEDULE_WORDS.back}
        </Button>
        <Button size="sm" variant="primary" busy={busy} disabled={!check?.iso || busy || Boolean(blocked)} onClick={onSchedule} data-schedule-confirm="">
          {busy ? SCHEDULE_WORDS.scheduling : SCHEDULE_WORDS.schedule}
        </Button>
      </div>
    </div>
  );
}

export default function SchedulePicker({ items = [], call, onScheduled, onCancel, onReload, nowMs = null }) {
  const [value, setValue] = useState(() => isoToLocalInput(new Date((nowMs ?? Date.now()) + 60 * 60_000).toISOString()));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const check = pickTime(value, { nowMs: nowMs ?? Date.now() });
  const schedule = async () => {
    if (!check.iso || !items.length) return;
    setBusy(true);
    setError(null);
    const r = await call("schedulePublish", scheduleRequest(items, check.iso));
    setBusy(false);
    if (r?.ok) onScheduled?.(r.data.schedule);
    else setError(scheduleErrorOf(r));
  };
  const cancelOther = async (setId) => {
    setBusy(true);
    const r = await call("cancelSchedule", { setId });
    setBusy(false);
    setError(r?.ok ? null : scheduleErrorOf(r));
  };
  return (
    <SchedulePickerView
      value={value}
      check={check}
      busy={busy}
      error={error}
      onChange={setValue}
      onSchedule={schedule}
      onCancel={onCancel}
      onReload={onReload || (() => typeof window !== "undefined" && window.location.reload())}
      onCancelOther={cancelOther}
      nowMs={nowMs}
    />
  );
}

export { MIN_AHEAD_MS };
