export const CACHE_TAGS = {
  PERSONS: "family:persons",
  RELATIONSHIPS: "family:relationships",
  BRANCHES: "family:branches",
  EVENTS: "family:events",
  HISTORY: "family:history",
  DONATIONS: "family:donations",
  PHOTOS: "family:photos",
} as const;

export type FamilyCacheTag = (typeof CACHE_TAGS)[keyof typeof CACHE_TAGS];
