import { getDb } from "@/lib/db";
import { openAppealCount } from "@/lib/game/appeals";
import { loadReviewQueue, loadGroups } from "./queries";

/** What needs the admin's attention: open appeals, review queue, contested groups. */
export async function adminAlerts() {
  const [appeals, review, groups] = await Promise.all([openAppealCount(getDb()), loadReviewQueue(), loadGroups()]);
  const pendingGroups = groups.contested.filter((g) => g.identity.status === "pending").length;
  return { appeals, review: review.length, groups: pendingGroups, total: appeals + review.length + pendingGroups };
}
