"use client";

import { DashboardProvider } from "@/components/DashboardContext";
import DashboardViews from "@/components/DashboardViews";
import MemberDetailModal from "@/components/MemberDetailModal";
import ViewToggle, { ViewMode } from "@/components/ViewToggle";
import { Person } from "@/types";
import {
  CachedFamilySnapshot,
  FAMILY_DATA_MUTATED_EVENT,
  fetchFamilyDataWithCache,
  hydrateCompactPersons,
  hydrateCompactRelationships,
  readCachedFamilyData,
} from "@/utils/cache/clientFamilyCache";
import { AlertCircle, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

interface MembersPageClientShellProps {
  canEdit: boolean;
  initialView?: ViewMode;
  initialRootId?: string | null;
  initialBranch?: number | null;
}

export default function MembersPageClientShell({
  canEdit,
  initialView,
  initialRootId,
  initialBranch,
}: MembersPageClientShellProps) {
  const [snapshot, setSnapshot] = useState<CachedFamilySnapshot | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const snapshotRef = useRef<CachedFamilySnapshot | null>(null);

  useEffect(() => {
    snapshotRef.current = snapshot;
  }, [snapshot]);

  const loadFromNetwork = useCallback(async (force = false) => {
    try {
      const result = await fetchFamilyDataWithCache(force ? { force: true } : undefined);
      if (result?.snapshot) {
        setSnapshot((prev) => {
          if (
            prev &&
            result.notModified &&
            prev.etag === result.snapshot.etag
          ) {
            return prev;
          }
          return result.snapshot;
        });
        setError(null);
      } else if (!snapshotRef.current) {
        setError("Không thể tải dữ liệu gia phả. Vui lòng thử lại.");
      }
    } catch (err) {
      console.error("Failed to fetch family data:", err);
      if (!snapshotRef.current) {
        setError("Đã xảy ra lỗi kết nối khi tải dữ liệu gia phả.");
      }
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    const init = async () => {
      // 1. Đọc ngay từ IndexedDB cache để dựng UI tức thì (< 50ms)
      try {
        const cached = await readCachedFamilyData();
        if (!cancelled && cached) {
          snapshotRef.current = cached;
          setSnapshot(cached);
          setIsLoading(false);
        }
      } catch {
        // Bỏ qua lỗi đọc IndexedDB (VD: chế độ ẩn danh)
      }

      // 2. Song song xác thực ETag / đồng bộ ngầm từ server
      if (!cancelled) {
        await loadFromNetwork(false);
      }
    };

    void init();

    const handleMutated = () => {
      void loadFromNetwork(true);
    };

    window.addEventListener(FAMILY_DATA_MUTATED_EVENT, handleMutated);
    return () => {
      cancelled = true;
      window.removeEventListener(FAMILY_DATA_MUTATED_EVENT, handleMutated);
    };
  }, [loadFromNetwork]);

  const persons = useMemo(
    () => (snapshot ? hydrateCompactPersons(snapshot.persons) : []),
    [snapshot],
  );

  const relationships = useMemo(
    () =>
      snapshot ? hydrateCompactRelationships(snapshot.relationships) : [],
    [snapshot],
  );

  const personsMap = useMemo(
    () => new Map<string, Person>(persons.map((p) => [p.id, p])),
    [persons],
  );

  if (isLoading && !snapshot) {
    return (
      <div className="flex-1 bg-stone-50/50 flex flex-col">
        {/* ViewToggle skeleton */}
        <div className="w-64 h-10 bg-stone-200/70 rounded-full mx-auto mt-2 mb-1 animate-pulse" />
        {/* BranchNavBar skeleton */}
        <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 pt-2 pb-1 flex items-center gap-2 overflow-hidden">
          <div className="h-8 w-32 rounded-full bg-stone-200/70 animate-pulse shrink-0" />
          <div className="h-8 w-24 rounded-full bg-stone-200/60 animate-pulse shrink-0" />
          <div className="h-8 w-24 rounded-full bg-stone-200/60 animate-pulse shrink-0" />
          <div className="h-8 w-24 rounded-full bg-stone-200/60 animate-pulse shrink-0" />
        </div>
        {/* Toolbar & content skeleton */}
        <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-4">
          <div className="h-14 rounded-2xl bg-white/80 border border-stone-200/60 animate-pulse" />
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className="h-28 rounded-2xl bg-white/80 border border-stone-200/60 animate-pulse"
              />
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (!snapshot && error) {
    return (
      <div className="flex-1 bg-stone-50/50 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white rounded-2xl border border-stone-200 shadow-sm p-6 text-center space-y-4">
          <div className="size-12 rounded-full bg-rose-50 text-rose-500 flex items-center justify-center mx-auto">
            <AlertCircle className="size-6" />
          </div>
          <div className="space-y-1">
            <h2 className="text-lg font-serif font-bold text-stone-800">
              Chưa thể tải dữ liệu gia phả
            </h2>
            <p className="text-sm text-stone-500">{error}</p>
          </div>
          <button
            type="button"
            onClick={() => {
              setIsLoading(true);
              setError(null);
              void loadFromNetwork(true);
            }}
            className="btn-primary mx-auto"
          >
            <RefreshCw className="size-4" />
            Thử lại
          </button>
        </div>
      </div>
    );
  }

  if (!snapshot) return null;

  return (
    <DashboardProvider
      initialView={initialView}
      initialRootId={initialRootId}
      initialBranch={initialBranch}
    >
      <ViewToggle />
      <DashboardViews
        persons={persons}
        relationships={relationships}
        branches={snapshot.branches}
        canEdit={canEdit}
        ancestralRootId={snapshot.ancestralRootId}
      />
      <MemberDetailModal personsMap={personsMap} />
    </DashboardProvider>
  );
}
