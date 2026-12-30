export type ScanVersion = {
  platform: 'ios' | 'android' | 'unknown';
  version: string;
  build: string;
  opens: number;
  completed: number;
  failed: number;
};

export type WeeklyActivity = {
  meals: number;
  previousMeals: number;
  setupsStarted: number;
  setupsFinished: number;
  paywallVisits: number;
  purchases: number;
  attempts: number;
  completed: number;
  failed: number;
  saved: number;
  versionedSaves?: number;
  retries: number;
  averageSeconds: number | null;
  flagged: number;
  corrected: number;
  abandoned: number;
  opens: number;
  remindersOpened: number;
  iosSaves: number;
  androidSaves: number;
  versions: ScanVersion[];
};

export type MembershipSnapshot = {
  asOf: string;
  active: number;
  renewing: number;
  ending: number;
  billingIssue: number;
};

export type OwnerReportRow = {
  source: string;
  as_of: string;
  updated_at: string;
  payload: unknown;
};

export type OwnerWeek = {
  start: string;
  end: string;
  updated: string;
  today: string;
  activity: WeeklyActivity | null;
  activityUpdatedAt: string | null;
  activityDelayed: boolean;
  membership: MembershipSnapshot | null;
};
