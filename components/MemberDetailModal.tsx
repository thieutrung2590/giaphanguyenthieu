"use client";

import { Person } from "@/types";
import { AlertCircle, ArrowLeft, Edit2, ExternalLink, X } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { useDashboardActions, useDashboardModal } from "./DashboardContext";
import { useUser } from "./UserProvider";

const MemberDetailContent = dynamic(
  () => import("@/components/MemberDetailContent"),
  {
    ssr: false,
    loading: () => (
      <div className="flex-1 min-h-[360px] flex items-center justify-center flex-col gap-3 p-8">
        <div className="size-8 border-4 border-amber-600 border-t-transparent rounded-full animate-spin" />
        <p className="text-stone-500 text-sm font-medium">
          Đang tải chi tiết hồ sơ...
        </p>
      </div>
    ),
  },
);

const MemberForm = dynamic(() => import("@/components/MemberForm"), {
  ssr: false,
  loading: () => (
    <div className="flex-1 min-h-[360px] flex items-center justify-center flex-col gap-3 p-8">
      <div className="size-8 border-4 border-amber-600 border-t-transparent rounded-full animate-spin" />
      <p className="text-stone-500 text-sm font-medium">
        Đang tải biểu mẫu...
      </p>
    </div>
  ),
});

interface CachedDetailEntry {
  person: Person;
  privateData: Record<string, unknown> | null;
}

export default function MemberDetailModal({
  personsMap,
}: {
  personsMap?: Map<string, Person>;
}) {
  const { memberModalId: memberId, showCreateMember } = useDashboardModal();
  const { setMemberModalId, setShowCreateMember } = useDashboardActions();
  const { isAdmin, isEditor: canEdit, supabase } = useUser();
  const router = useRouter();
  const isOpen = !!(memberId || showCreateMember);
  const [isEditing, setIsEditing] = useState(false);

  const [loading, setLoading] = useState(false);
  const [isDetailLoaded, setIsDetailLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [person, setPerson] = useState<Person | null>(null);
  const [privateData, setPrivateData] = useState<Record<
    string,
    unknown
  > | null>(null);

  const detailCacheRef = useRef<Map<string, CachedDetailEntry>>(new Map());
  const personsMapRef = useRef<Map<string, Person> | undefined>(personsMap);
  useEffect(() => {
    personsMapRef.current = personsMap;
  }, [personsMap]);

  const closeModal = () => {
    setMemberModalId(null);
    setShowCreateMember(false);
    setIsEditing(false);
  };

  const fetchData = useCallback(
    async (id: string, signal?: AbortSignal, bypassCache = false) => {
      if (!bypassCache) {
        const cached = detailCacheRef.current.get(id);
        if (cached) {
          setPerson(cached.person);
          setPrivateData(cached.privateData);
          setIsDetailLoaded(true);
          setLoading(false);
          setError(null);
          return;
        }
      }

      const previewPerson = personsMapRef.current?.get(id) ?? null;
      if (previewPerson) {
        setPerson(previewPerson);
        setPrivateData(null);
        setIsDetailLoaded(false);
        setLoading(false);
      } else {
        setLoading(true);
        setIsDetailLoaded(false);
      }
      setError(null);

      try {
        const canFetchPrivate = isAdmin || canEdit;

        const [personRes, privRes] = await Promise.all([
          supabase.from("persons").select("*").eq("id", id).single(),
          canFetchPrivate
            ? supabase
                .from("person_details_private")
                .select("*")
                .eq("person_id", id)
                .maybeSingle()
            : Promise.resolve({ data: null, error: null }),
        ]);

        if (signal?.aborted) return;

        if (personRes.error || !personRes.data) {
          throw new Error("Không thể tải thông tin thành viên.");
        }

        const loadedPerson = personRes.data as Person;
        const loadedPrivate = canFetchPrivate
          ? ((privRes.data as Record<string, unknown> | null) || {})
          : null;

        detailCacheRef.current.set(id, {
          person: loadedPerson,
          privateData: loadedPrivate,
        });

        setPerson(loadedPerson);
        setPrivateData(loadedPrivate);
        setIsDetailLoaded(true);
      } catch (err) {
        if (signal?.aborted) return;
        console.error("Error fetching member details:", err);
        setError(
          err instanceof Error ? err.message : "Đã xảy ra lỗi hệ thống.",
        );
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [isAdmin, canEdit, supabase],
  );

  useEffect(() => {
    const abortController = new AbortController();

    if (memberId) {
      queueMicrotask(() => setIsEditing(false)); // luôn về dạng view mode khi mở
      queueMicrotask(() => fetchData(memberId, abortController.signal));
    } else if (showCreateMember) {
      queueMicrotask(() => {
        setIsEditing(false);
        setPerson(null);
        setPrivateData(null);
        setIsDetailLoaded(false);
        setError(null);
        setLoading(false);
      });
    }

    return () => {
      abortController.abort();
    };
  }, [memberId, showCreateMember, fetchData]);

  // Prevent background scrolling when modal is open
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "unset";
    }
    return () => {
      document.body.style.overflow = "unset";
    };
  }, [isOpen]);

  // Called by MemberForm after a successful save
  const handleEditSuccess = (savedPersonId: string) => {
    detailCacheRef.current.delete(savedPersonId);
    setIsEditing(false);
    setPerson(null);
    setPrivateData(null);
    setIsDetailLoaded(false);
    fetchData(savedPersonId, undefined, true);
    router.refresh();
  };

  // Called by MemberForm after a successful CREATE
  const handleCreateSuccess = (savedPersonId: string) => {
    detailCacheRef.current.delete(savedPersonId);
    setShowCreateMember(false);
    setMemberModalId(savedPersonId);
    router.refresh();
  };

  const formInitialData =
    person && isDetailLoaded ? { ...person, ...(privateData ?? {}) } : undefined;

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-100 flex items-center justify-center p-4 sm:p-6 bg-stone-900/40 backdrop-blur-sm transition-opacity duration-200">
      {!isEditing && !showCreateMember && (
        <div
          className="absolute inset-0 cursor-pointer"
          onClick={closeModal}
        />
      )}

      <div className="relative bg-white/95 backdrop-blur-2xl rounded-3xl shadow-2xl w-full max-w-4xl max-h-[90vh] overflow-hidden flex flex-col border border-stone-200 transition-all duration-200">
        {/* Sticky Header Actions */}
        <div className="absolute top-4 right-4 sm:top-5 sm:right-5 z-20 flex items-center gap-2">
          {isEditing ? (
            <button
              onClick={() => setIsEditing(false)}
              className="flex items-center gap-1.5 px-4 py-2 bg-stone-100/80 text-stone-700 rounded-full hover:bg-stone-200 font-semibold text-sm shadow-sm border border-stone-200/50 transition-colors"
            >
              <ArrowLeft className="size-4" />
              <span className="hidden sm:inline">Quay lại</span>
            </button>
          ) : (
            /* MỞ KHÓA NÚT CHỈNH SỬA CHO CẢ ADMIN VÀ EDITOR */
            (isAdmin || canEdit) &&
            person && (
              <>
                <Link
                  href={`/dashboard/members/${person.id}`}
                  className="flex items-center gap-1.5 px-4 py-2 bg-amber-100/80 text-amber-800 rounded-full hover:bg-amber-200 font-semibold text-sm shadow-sm border border-amber-200/50 transition-colors"
                >
                  <ExternalLink className="size-4" />
                  <span className="hidden sm:inline">Xem</span>
                </Link>
                {isDetailLoaded && (
                  <button
                    onClick={() => setIsEditing(true)}
                    className="flex items-center gap-1.5 px-4 py-2 bg-amber-100/80 text-amber-800 rounded-full hover:bg-amber-200 font-semibold text-sm shadow-sm border border-amber-200/50 transition-colors"
                  >
                    <Edit2 className="size-4" />
                    <span className="hidden sm:inline">Chỉnh sửa</span>
                  </button>
                )}
              </>
            )
          )}
          <button
            onClick={closeModal}
            className="size-10 flex items-center justify-center bg-stone-100/80 text-stone-600 rounded-full hover:bg-stone-200 hover:text-stone-900 shadow-sm border border-stone-200/50 transition-colors"
            aria-label="Đóng"
          >
            <X className="size-5" />
          </button>
        </div>

        {loading ? (
          <div className="flex-1 min-h-[500px] flex items-center justify-center flex-col gap-4">
            <div className="size-10 border-4 border-amber-600 border-t-transparent rounded-full animate-spin"></div>
            <p className="text-stone-500 font-medium">Đang tải...</p>
          </div>
        ) : error ? (
          <div className="flex-1 min-h-[400px] flex items-center justify-center flex-col gap-4 p-8 text-center">
            <div className="w-16 h-16 bg-red-50 text-red-500 rounded-full flex items-center justify-center mb-2 shadow-inner">
              <AlertCircle className="size-8" />
            </div>
            <p className="text-red-600 font-medium text-lg">{error}</p>
            <button
              onClick={closeModal}
              className="mt-2 px-6 py-2.5 bg-stone-100 hover:bg-stone-200 text-stone-700 font-semibold rounded-full transition-colors"
            >
              Đóng
            </button>
          </div>
        ) : isEditing && formInitialData ? (
          /* ── EDIT MODE ── */
          <div className="flex-1 overflow-y-auto custom-scrollbar px-4 sm:px-8 pt-16 pb-8">
            <h2 className="text-xl font-serif font-bold text-stone-800 mb-6">
              Chỉnh sửa thành viên
            </h2>
            <MemberForm
              initialData={formInitialData as Person}
              isEditing={true}
              canEditPrivate={isAdmin || canEdit}
              onSuccess={handleEditSuccess}
              onCancel={() => setIsEditing(false)}
            />
          </div>
        ) : showCreateMember ? (
          /* ── CREATE MODE ── */
          <div className="flex-1 overflow-y-auto custom-scrollbar px-4 sm:px-8 pt-16 pb-8">
            <h2 className="text-xl font-serif font-bold text-stone-800 mb-6">
              Thêm thành viên mới
            </h2>
            <MemberForm
              canEditPrivate={isAdmin || canEdit}
              onSuccess={handleCreateSuccess}
              onCancel={closeModal}
            />
          </div>
        ) : person ? (
          /* ── DETAIL MODE ── */
          <div className="flex-1 overflow-y-auto custom-scrollbar">
            <MemberDetailContent
              person={person}
              privateData={privateData}
              isAdmin={isAdmin}
              canEdit={canEdit}
              canViewPrivate={isAdmin || canEdit}
            />
          </div>
        ) : null}
      </div>
    </div>
  );
}
