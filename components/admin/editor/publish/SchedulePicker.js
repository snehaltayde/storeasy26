"use client";

import { useState } from "react";
import { Banner, Button, Input } from "../fields/parts";
import { isoToLocalInput } from "@/lib/admin/schedule";
import { SCHEDULE_WORDS, pickTime, scheduleErrorOf, scheduleRequest, MIN_AHEAD_MS } from "./scheduleModel";

// Phase 10 line 1 (PUB-07): Publish later. A date and time in the founder's
// own time, read back in plain words, then schedulePublish for `items`
// ([{ id, revision, draftHash }], the set Publish would send). Only rendered
// for someone who may publish: the hosts leave it out for staff and support.
//   call         documentsApi.call
//   onScheduled({ setId, at, documents }), onCancel(), onReload(), onCancelOther(setId)
//   nowMs        for tests
export function SchedulePickerView({ value, check, busy = false, error = null, onChange, onSchedule, onCancel, onReload, onCancelOther }) {
  return (
    <div className="space-y-2 rounded-md border border-border p-3" data-schedule-picker="">
      <label className="block text-[13px] font-medium text-foreground" htmlFor="schedule-at">
        {SCHEDULE_WORDS.pickTime}
      </label>
      <Input id="schedule-at" type="datetime-local" value={value} onChange={(e) => onChange?.(e.target.value)} invalid={Boolean(value && check?.error)} />
      {value && <p className={check?.error ? "text-[13px] text-destructive" : "text-[13px] text-muted-foreground"} data-schedule-words="">{check?.error || check?.words}</p>}
      {error && (
        <Banner
          tone="warning"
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
      <div className="flex justify-end gap-2">
        <Button size="sm" onClick={onCancel} disabled={busy}>
          Cancel
        </Button>
        <Button size="sm" variant="primary" busy={busy} disabled={!check?.iso || busy} onClick={onSchedule} data-schedule-confirm="">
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
    />
  );
}

export { MIN_AHEAD_MS };
