import { redirect } from "next/navigation";

// Phase 10 line 1: publishing happens where each thing is edited; what is
// waiting, scheduled and recently published is the Dashboard's Publishing
// card. The old address lands there.
export const dynamic = "force-dynamic";

export default function AdminReleasesPage() {
  redirect("/admin/dashboard#publishing");
}
