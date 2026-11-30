"use client";

import { SkeletonText } from "../editor/fields/parts";
import { HISTORY_WORDS } from "./historyModel";

// Phase 10 line 2: what restoring a version would change, from
// compareViewOf(): { status: "loading" | "rows" | "same" | "pruned" | "error",
// title, rows (words), words }.
export default function CompareRows({ view }) {
  if (!view || view.status === "loading") return <SkeletonText lines={3} className="py-1" />;
  if (view.status === "rows") {
    return (
      <div className="space-y-1.5" data-history-compare="rows">
        <p className="text-[13px] font-medium text-foreground">{view.title}</p>
        <ul className="list-disc space-y-0.5 pl-5 text-[13px] text-muted-foreground">
          {view.rows.map((w, i) => (
            <li key={i}>{w}</li>
          ))}
        </ul>
      </div>
    );
  }
  return (
    <p className={view.status === "same" ? "text-[13px] text-muted-foreground" : "text-[13px] text-destructive"} data-history-compare={view.status}>
      {view.words || HISTORY_WORDS.compareFailed}
    </p>
  );
}
