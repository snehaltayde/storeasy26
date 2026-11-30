import { StateGlyph } from "@/components/kit/state-glyph";
import { Badge } from "../fields/parts";
import { stateOf } from "./scheduleModel";

// Phase 10 line 1: a document's publishing state, the same words in Studio,
// the editor, Themes, Catalog and the Dashboard: Live · Changes not published
// · Not published yet · Offline · Scheduled for <time>. A read: every role
// sees it. doc null while it loads ("Checking…").
//
// Colour is never the only signal: every state has its own words and its own
// glyph shape (a solid dot, a ringed dot, a dashed ring, a struck ring, a
// clock: components/kit/state-glyph.js), so the chip reads the same in
// greyscale and to a screen reader.
export { StateGlyph };

export function StateChip({ doc, timeZone, className = "" }) {
  const s = stateOf(doc, { timeZone });
  return (
    <Badge tone={s.tone} className={className} data-state-chip={s.key}>
      <StateGlyph state={s.key} />
      {s.label}
    </Badge>
  );
}

export default StateChip;
