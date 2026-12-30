"use server";

import { getWeeklyDetails } from "@/lib/owner-week";

export async function loadWeeklyDetails(displayDate: string, updatedAt: string) {
  try {
    return await getWeeklyDetails(displayDate, updatedAt);
  } catch {
    return null;
  }
}
