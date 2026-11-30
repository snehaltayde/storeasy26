"use client";

import { useCallback } from "react";
import HistoryPanel from "../history/HistoryPanel";

// Phase 10 line 2: the Studio rail's History tab. It shows the history of
// `targetId`: the open document, or doc_design when the rail's Design tab was
// the one in use (Studio.js historyTarget). Restore as draft goes through the
// store that holds the document in this session (so it adopts the new draft
// and the chip changes); with none open (the design while its tab is shut) it
// reads the document's revision first and restores on the server, and the
// Design tab's own store reads the fresh draft when it opens.
// Without storefront.write (support) there is no Restore at all.
export default function HistoryRail({ studio, targetId, onRestored }) {
  const canRestore = studio?.can?.write === true;
  const api = studio?.api;
  const call = useCallback((op, args, extra) => api.call(op, args, extra), [api]);
  const restore = useCallback(
    async (versionId) => {
      const held = (studio.stores?.() || []).find((s) => s?.getState?.().id === targetId && !s.readOnly);
      let r;
      if (held) r = await held.restoreVersion(versionId);
      else {
        const g = await api.call("getDocument", targetId);
        if (!g?.ok) return g;
        r = await api.call("restoreVersion", { id: targetId, versionId }, { revision: g.data.document.revision });
      }
      if (r?.ok) onRestored?.();
      return r;
    },
    [studio, api, targetId, onRestored],
  );
  if (!targetId || !api) return null;
  return <HistoryPanel key={targetId} documentId={targetId} call={call} canRestore={canRestore} onRestore={canRestore ? restore : undefined} />;
}
