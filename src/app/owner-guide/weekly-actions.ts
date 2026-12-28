"use server";

import { getWeeklyDetails } from "@/lib/owner-week";

export async function loadWeeklyDetails(displayDate: string) {
  try {
    return await getWeeklyDetails(displayDate);
  } catch {
    return null;
  }
}
