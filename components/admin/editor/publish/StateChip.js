import { Badge } from "../fields/parts";
import { stateOf } from "./scheduleModel";

// Phase 10 line 1: a document's publishing state, the same words in Studio,
// the editor, Themes, Catalog and the Dashboard: Live · Changes not published
// · Not published yet · Offline · Scheduled for <time>. A read: every role
// sees it. doc null while it loads ("Checking…").
export function StateChip({ doc, timeZone, className = "" }) {
  const s = stateOf(doc, { timeZone });
  return (
    <Badge tone={s.tone} className={className} data-state-chip={s.key}>
      {s.label}
    </Badge>
  );
}

export default StateChip;
