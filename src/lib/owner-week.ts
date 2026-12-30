import "server-only";
import { isOwnerAuthenticated } from "@/app/owner-guide/auth";
import { getOwnerBillingClient } from "./owner-billing";
import type { OwnerWeek, WeeklyActivity } from "./owner-week-types";
import { readOwnerWeek } from "./weekly-data";

export async function getOwnerWeek(): Promise<OwnerWeek | null> {
  if (!(await isOwnerAuthenticated())) throw new Error("Owner sign-in required");

  const now = new Date();
  try {
    const client = getOwnerBillingClient();
    if (!client) return null;

    const { data, error } = await client.from("owner_weekly_reports")
      .select("source,as_of,updated_at,payload")
      .in("source", ["activity", "membership"])
      .abortSignal(AbortSignal.timeout(6500));

    if (error) {
      // The guide is usable before the table is deployed. Other failures may be temporary.
      if (error.code === "42P01" || error.code === "PGRST205") return null;
      return readOwnerWeek([], now);
    }
    return data?.length ? readOwnerWeek(data, now) : null;
  } catch {
    return readOwnerWeek([], now);
  }
}

export async function getWeeklyDetails(displayDate: string, updatedAt: string): Promise<WeeklyActivity | null> {
  // Always authenticate the signed-in report again and only disclose the displayed snapshot.
  const week = await getOwnerWeek();
  if (!week || week.updated !== displayDate || week.activityUpdatedAt !== updatedAt) return null;
  return week.activity;
}
