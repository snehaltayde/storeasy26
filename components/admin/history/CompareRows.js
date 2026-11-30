"use client";

import { AlertTriangle, Check } from "lucide-react";
import { SkeletonText } from "../editor/fields/parts";
import { HISTORY_WORDS } from "./historyModel";

// Phase 10 line 2: what restoring a version would change, from
// compareViewOf(): { status: "loading" | "rows" | "same" | "pruned" | "error",
// title, rows (words), words }. The rows are the founder's own sentences
// ("Hero added", "Name: back to Shopify's"), one per line on a short rule.
export default function CompareRows({ view }) {
  if (!view || view.status === "loading") return <SkeletonText lines={3} className="py-1" />;
  if (view.status === "rows") {
    return (
      <div className="space-y-2" data-history-compare="rows">
        <p className="text-[13px] font-medium text-foreground">{view.title}</p>
        <ul className="space-y-1 text-[13px] text-foreground">
          {view.rows.map((w, i) => (
            <li key={i} className="flex gap-2.5">
              <span aria-hidden className="mt-[0.55rem] h-px w-2.5 shrink-0 bg-muted-foreground" />
              <span className="min-w-0 break-words">{w}</span>
            </li>
          ))}
        </ul>
      </div>
    );
  }
  const same = view.status === "same";
  const Icon = same ? Check : AlertTriangle;
  return (
    <p className={same ? "flex items-start gap-2 text-[13px] text-muted-foreground" : "flex items-start gap-2 text-[13px] text-destructive"} data-history-compare={view.status}>
      <Icon aria-hidden className={same ? "mt-0.5 size-4 shrink-0 text-success" : "mt-0.5 size-4 shrink-0"} />
      <span>{view.words || HISTORY_WORDS.compareFailed}</span>
    </p>
  );
}
