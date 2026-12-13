"use client";

import { BranchConfig, Person, Relationship } from "@/types";
import { CACHE_TAGS, type FamilyCacheTag } from "@/utils/cache/cacheTags";
import type {
  CompactPerson,
  CompactRelationship,
  FamilyTreePayload,
} from "@/utils/cache/familyCache";

export { CACHE_TAGS, type FamilyCacheTag };

export const FAMILY_DATA_MUTATED_EVENT = "giapha:data-mutated";

export interface CachedFamilySnapshot {
  etag: string;
  fetchedAt: number;
  updatedAt: string;
  persons: CompactPerson[];
  relationships: CompactRelationship[];
  branches: BranchConfig[];
  ancestralRootId: string | null;
}

const DB_NAME = "giapha_cache_v1";
const DB_VERSION = 1;
const STORE_NAME = "snapshots";
const SNAPSHOT_KEY = "family_tree";
const IDLE_PREFETCH_COOLDOWN_MS = 60_000;

export type FetchFamilyDataResult = {
  snapshot: CachedFamilySnapshot;
  fromCache: boolean;
  notModified: boolean;
} | null;

let lastIdlePrefetchAt = 0;
let fetchSeq = 0;
let inFlightNormalFetch: Promise<FetchFamilyDataResult> | null = null;
let latestForceFetch: Promise<FetchFamilyDataResult> | null = null;

export function hydrateCompactPersons(items: CompactPerson[]): Person[] {
  return items.map((item) => ({
    id: item.id,
    full_name: item.full_name,
    gender: item.gender,
    birth_year: item.birth_year,
    birth_month: null,
    birth_day: null,
    death_year: item.death_year,
    death_month: null,
    death_day: null,
    avatar_url: item.avatar_url,
    note: null,
    created_at: item.updated_at || "",
    updated_at: item.updated_at || "",
    death_lunar_year: item.death_lunar_year,
    death_lunar_month: null,
    death_lunar_day: null,
    is_deceased: item.is_deceased,
    is_in_law: item.is_in_law,
    birth_order: item.birth_order,
    generation: item.generation,
    other_names: null,
  }));
}

export function hydrateCompactRelationships(
  items: CompactRelationship[],
): Relationship[] {
  return items.map((item) => ({
    id: item.id,
    type: item.type,
    person_a: item.person_a,
    person_b: item.person_b,
    note: item.note ?? null,
    created_at: "",
    updated_at: "",
  }));
}

function openCacheDb(): Promise<IDBDatabase | null> {
  if (typeof window === "undefined" || typeof indexedDB === "undefined") {
    return Promise.resolve(null);
  }

  return new Promise((resolve) => {
    try {
      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = () => {
        try {
          const db = request.result;
          if (!db.objectStoreNames.contains(STORE_NAME)) {
            db.createObjectStore(STORE_NAME);
          }
        } catch {
          // Ignore upgrade errors in restricted browser contexts
        }
      };

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
      request.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function readCachedFamilyData(): Promise<CachedFamilySnapshot | null> {
  try {
    const db = await openCacheDb();
    if (!db) return null;

    return await new Promise<CachedFamilySnapshot | null>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, "readonly");
        const store = tx.objectStore(STORE_NAME);
        const req = store.get(SNAPSHOT_KEY);

        req.onsuccess = () => {
          const result = req.result as CachedFamilySnapshot | undefined;
          if (
            result &&
            Array.isArray(result.persons) &&
            Array.isArray(result.relationships) &&
            Array.isArray(result.branches)
          ) {
            resolve(result);
          } else {
            resolve(null);
          }
        };
        req.onerror = () => resolve(null);
        tx.oncomplete = () => db.close();
        tx.onerror = () => {
          db.close();
          resolve(null);
        };
      } catch {
        db.close();
        resolve(null);
      }
    });
  } catch {
    return null;
  }
}

export async function writeCachedFamilyData(
  snapshot: CachedFamilySnapshot,
): Promise<void> {
  try {
    const db = await openCacheDb();
    if (!db) return;

    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, "readwrite");
        const store = tx.objectStore(STORE_NAME);
        store.put(snapshot, SNAPSHOT_KEY);

        tx.oncomplete = () => {
          db.close();
          resolve();
        };
        tx.onerror = () => {
          db.close();
          resolve();
        };
        tx.onabort = () => {
          db.close();
          resolve();
        };
      } catch {
        db.close();
        resolve();
      }
    });
  } catch {
    // Ignore IndexedDB write failures (e.g. private browsing quota)
  }
}

export async function clearClientFamilyCache(): Promise<void> {
  fetchSeq += 1;
  inFlightNormalFetch = null;

  try {
    const db = await openCacheDb();
    if (!db) return;

    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, "readwrite");
        const store = tx.objectStore(STORE_NAME);
        store.delete(SNAPSHOT_KEY);

        tx.oncomplete = () => {
          db.close();
          resolve();
        };
        tx.onerror = () => {
          db.close();
          resolve();
        };
        tx.onabort = () => {
          db.close();
          resolve();
        };
      } catch {
        db.close();
        resolve();
      }
    });
  } catch {
    // Ignore IndexedDB delete failures
  }
}

export function notifyFamilyDataMutated(): void {
  void clearClientFamilyCache();
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(FAMILY_DATA_MUTATED_EVENT));
  }
}

async function executeFamilyDataFetch(
  force: boolean,
  mySeq: number,
): Promise<FetchFamilyDataResult> {
  const cached = force ? null : await readCachedFamilyData();
  if (mySeq < fetchSeq) {
    if (latestForceFetch) return latestForceFetch;
    const newer = await readCachedFamilyData();
    return newer ? { snapshot: newer, fromCache: true, notModified: false } : null;
  }

  try {
    const headers: Record<string, string> = {};
    if (!force && cached?.etag) {
      headers["If-None-Match"] = cached.etag;
    }

    const res = await fetch("/api/family-data", {
      credentials: "same-origin",
      cache: "no-store",
      headers,
    });

    if (mySeq < fetchSeq) {
      if (latestForceFetch) return latestForceFetch;
      const newer = await readCachedFamilyData();
      return newer ? { snapshot: newer, fromCache: true, notModified: false } : null;
    }

    if (res.status === 401 || res.status === 403) {
      void clearClientFamilyCache();
      return null;
    }

    if (res.status === 304 && cached) {
      const updatedSnapshot: CachedFamilySnapshot = {
        ...cached,
        fetchedAt: Date.now(),
      };
      if (mySeq === fetchSeq) {
        void writeCachedFamilyData(updatedSnapshot);
      }
      return {
        snapshot: updatedSnapshot,
        fromCache: true,
        notModified: true,
      };
    }

    if (res.ok) {
      const payload = (await res.json()) as FamilyTreePayload;
      if (mySeq < fetchSeq) {
        if (latestForceFetch) return latestForceFetch;
        const newer = await readCachedFamilyData();
        return newer ? { snapshot: newer, fromCache: true, notModified: false } : null;
      }

      const snapshot: CachedFamilySnapshot = {
        etag: payload.etag,
        fetchedAt: Date.now(),
        updatedAt: payload.updatedAt,
        persons: payload.persons,
        relationships: payload.relationships,
        branches: payload.branches,
        ancestralRootId: payload.ancestralRootId,
      };
      void writeCachedFamilyData(snapshot);
      return {
        snapshot,
        fromCache: false,
        notModified: false,
      };
    }

    if (cached) {
      return {
        snapshot: cached,
        fromCache: true,
        notModified: false,
      };
    }

    return null;
  } catch {
    if (mySeq < fetchSeq && latestForceFetch) {
      return latestForceFetch;
    }
    if (cached) {
      return {
        snapshot: cached,
        fromCache: true,
        notModified: false,
      };
    }
    return null;
  }
}

export async function fetchFamilyDataWithCache(options?: {
  force?: boolean;
}): Promise<FetchFamilyDataResult> {
  const force = Boolean(options?.force);

  if (!force && inFlightNormalFetch) {
    return inFlightNormalFetch;
  }

  const mySeq = ++fetchSeq;

  if (!force) {
    const promise = executeFamilyDataFetch(false, mySeq).finally(() => {
      if (inFlightNormalFetch === promise) {
        inFlightNormalFetch = null;
      }
    });
    inFlightNormalFetch = promise;
    return promise;
  }

  const forcePromise = executeFamilyDataFetch(true, mySeq).finally(() => {
    if (latestForceFetch === forcePromise) {
      latestForceFetch = null;
    }
  });
  latestForceFetch = forcePromise;
  return forcePromise;
}

export function prefetchFamilyDataInIdle(): void {
  if (typeof window === "undefined") return;

  const now = Date.now();
  if (now - lastIdlePrefetchAt < IDLE_PREFETCH_COOLDOWN_MS) {
    return;
  }
  lastIdlePrefetchAt = now;

  const runPrefetch = () => {
    void fetchFamilyDataWithCache();
  };

  if (typeof window.requestIdleCallback === "function") {
    window.requestIdleCallback(runPrefetch, { timeout: 2000 });
  } else {
    window.setTimeout(runPrefetch, 800);
  }
}
