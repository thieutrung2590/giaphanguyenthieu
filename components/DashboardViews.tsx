"use client";

import { setBranchHead } from "@/app/actions/branch";
import BranchBanner from "@/components/BranchBanner";
import BranchNavBar from "@/components/BranchNavBar";
import {
  useDashboardActions,
  useDashboardView,
} from "@/components/DashboardContext";
import DashboardMemberList from "@/components/DashboardMemberList";
import RootSelector from "@/components/RootSelector";
import { BranchConfig, Person, Relationship } from "@/types";
import { notifyFamilyDataMutated } from "@/utils/cache/clientFamilyCache";
import { buildAdjacencyLists, getBranchMemberIds } from "@/utils/treeHelpers";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";

const FamilyTree = dynamic(() => import("@/components/FamilyTree"), {
  ssr: false,
  loading: () => (
    <div className="flex items-center justify-center h-full p-8 text-stone-500">
      Đang tải sơ đồ gia phả...
    </div>
  ),
});

const MindmapTree = dynamic(() => import("@/components/MindmapTree"), {
  ssr: false,
  loading: () => (
    <div className="flex items-center justify-center h-full p-8 text-stone-500">
      Đang tải sơ đồ tư duy...
    </div>
  ),
});

const BranchEmptyState = dynamic(
  () => import("@/components/BranchEmptyState"),
  { ssr: false },
);

const BranchSettingsModal = dynamic(
  () => import("@/components/BranchSettingsModal"),
  { ssr: false },
);

const ChangeBranchHeadModal = dynamic(
  () => import("@/components/ChangeBranchHeadModal"),
  { ssr: false },
);

const LinkBranchModal = dynamic(() => import("@/components/LinkBranchModal"), {
  ssr: false,
});

interface DashboardViewsProps {
  persons: Person[];
  relationships: Relationship[];
  branches?: BranchConfig[];
  canEdit?: boolean;
  ancestralRootId?: string | null;
}

export default function DashboardViews({
  persons,
  relationships,
  branches = [],
  canEdit = false,
  ancestralRootId,
}: DashboardViewsProps) {
  const router = useRouter();
  const {
    view: currentView,
    rootId: contextRootId,
    branch: contextBranch,
  } = useDashboardView();
  const { setBranch, setRootId } = useDashboardActions();

  const [branchOverrides, setBranchOverrides] = useState<{
    source: BranchConfig[];
    data: BranchConfig[];
  } | null>(null);
  const localBranches =
    branchOverrides?.source === branches ? branchOverrides.data : branches;

  const updateLocalBranches = (
    updater: BranchConfig[] | ((prev: BranchConfig[]) => BranchConfig[]),
  ) => {
    setBranchOverrides((prev) => {
      const current = prev?.source === branches ? prev.data : branches;
      const next = typeof updater === "function" ? updater(current) : updater;
      return { source: branches, data: next };
    });
  };

  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isLinkModalOpen, setIsLinkModalOpen] = useState(false);
  const [isChangeHeadModalOpen, setIsChangeHeadModalOpen] = useState(false);

  // Build persons map
  const personsMap = useMemo(
    () => new Map<string, Person>(persons.map((p) => [p.id, p])),
    [persons],
  );

  // Build adjacency list for relationships
  const adj = useMemo(
    () => buildAdjacencyLists(relationships, personsMap),
    [relationships, personsMap],
  );

  // Active branch (if any)
  const activeBranch = useMemo(
    () => localBranches.find((b) => b.id === contextBranch) || null,
    [localBranches, contextBranch],
  );

  // Compute members belonging to active branch
  const { branchMemberIds, branchHead } = useMemo(() => {
    if (!activeBranch?.headId || !personsMap.has(activeBranch.headId)) {
      return { branchMemberIds: new Set<string>(), branchHead: null };
    }
    const head = personsMap.get(activeBranch.headId)!;
    const memberIds = getBranchMemberIds(head.id, adj);
    return { branchMemberIds: memberIds, branchHead: head };
  }, [activeBranch, personsMap, adj]);

  // Determine display persons based on branch
  const displayPersons = useMemo(() => {
    if (activeBranch && branchHead) {
      return persons.filter((p) => branchMemberIds.has(p.id));
    }
    return persons;
  }, [activeBranch, branchHead, persons, branchMemberIds]);

  // Determine roots for tree views
  const { roots, defaultRootId } = useMemo(() => {
    // 1. Nếu đang xem một Cành cụ thể và cành đó có người đứng đầu:
    if (activeBranch && branchHead) {
      const branchSelectedRootId =
        contextRootId && branchMemberIds.has(contextRootId)
          ? contextRootId
          : branchHead.id;
      const rootPerson =
        personsMap.get(branchSelectedRootId) || branchHead;

      return {
        roots: [rootPerson],
        defaultRootId: branchSelectedRootId,
      };
    }

    // 2. Nếu đang xem TOÀN DÒNG HỌ:
    let finalRootId = contextRootId;

    if (!finalRootId || !personsMap.has(finalRootId)) {
      finalRootId = ancestralRootId || null;
    }

    // Fallback an toàn nếu chưa có ancestralRootId
    if (!finalRootId || !personsMap.has(finalRootId)) {
      const childIds = new Set(
        relationships
          .filter(
            (r) => r.type === "biological_child" || r.type === "adopted_child",
          )
          .map((r) => r.person_b),
      );

      const rootsFallback = persons.filter((p) => !childIds.has(p.id));
      if (rootsFallback.length > 0) {
        const bloodlineGen1 = rootsFallback.filter(
          (p) => p.generation === 1 && !p.is_in_law,
        );
        const anyGen1 = rootsFallback.filter((p) => p.generation === 1);
        const bloodlineRoots = rootsFallback.filter((p) => !p.is_in_law);

        const sortByBirthYear = (a: Person, b: Person) => {
          const ya = a.birth_year ?? Infinity;
          const yb = b.birth_year ?? Infinity;
          if (ya !== yb) return ya - yb;
          return (a.birth_order ?? 999) - (b.birth_order ?? 999);
        };

        if (bloodlineGen1.length > 0) {
          finalRootId = [...bloodlineGen1].sort(sortByBirthYear)[0].id;
        } else if (anyGen1.length > 0) {
          finalRootId = [...anyGen1].sort(sortByBirthYear)[0].id;
        } else if (bloodlineRoots.length > 0) {
          finalRootId = [...bloodlineRoots].sort(sortByBirthYear)[0].id;
        } else {
          finalRootId = [...rootsFallback].sort(sortByBirthYear)[0].id;
        }
      } else if (persons.length > 0) {
        finalRootId = persons[0].id;
      }
    }

    let calculatedRoots: Person[] = [];
    if (finalRootId && personsMap.has(finalRootId)) {
      calculatedRoots = [personsMap.get(finalRootId)!];
    }

    return {
      roots: calculatedRoots,
      defaultRootId: finalRootId,
    };
  }, [
    activeBranch,
    branchHead,
    branchMemberIds,
    contextRootId,
    ancestralRootId,
    personsMap,
    relationships,
    persons,
  ]);

  const activeRootId = defaultRootId;

  // Handler khi gán người có sẵn làm đầu cành
  const handleAssignExistingHead = async (branchId: number, personId: string) => {
    await setBranchHead(branchId, personId);
    updateLocalBranches((prev) =>
      prev.map((b) => (b.id === branchId ? { ...b, headId: personId } : b)),
    );
    notifyFamilyDataMutated();
    router.refresh();
  };

  return (
    <main className="flex-1 bg-stone-50/50 flex flex-col">
      {/* 1. THANH ĐIỀU HƯỚNG 4 CÀNH */}
      <BranchNavBar
        branches={localBranches}
        selectedBranchId={contextBranch}
        onSelectBranch={(bId) => {
          setBranch(bId);
          // Luôn xóa rootId khi đổi cành / đổi tab để Toàn Dòng Họ luôn quay về Cụ Thủy Tổ
          setRootId(null);
        }}
        canEdit={canEdit}
        onOpenSettings={() => setIsSettingsOpen(true)}
      />

      {/* 2. NẾU ĐANG CHỌN CÀNH VÀ CÀNH ĐÃ CÓ DỮ LIỆU: HIỂN THỊ BANNER CÀNH */}
      {activeBranch && branchHead && (
        <BranchBanner
          branch={activeBranch}
          branchHead={branchHead}
          branchMemberCount={branchMemberIds.size}
          relationships={relationships}
          allPersonsMap={personsMap}
          canEdit={canEdit}
          compact={currentView !== "list"}
          onOpenLinkModal={() => setIsLinkModalOpen(true)}
          onOpenChangeHeadModal={() => setIsChangeHeadModalOpen(true)}
          onBackToMainTree={() => {
            setBranch(null);
            setRootId(null);
          }}
        />
      )}

      {/* 3. NẾU ĐANG CHỌN CÀNH NHƯNG CÀNH CHƯA CÓ NGƯỜI ĐẦU CÀNH: HIỂN THỊ EMPTY STATE */}
      {activeBranch && !branchHead ? (
        <div className="flex-1 w-full flex items-center justify-center p-4">
          <BranchEmptyState
            branch={activeBranch}
            allPersons={persons}
            canEdit={canEdit}
            onCreateFirstMember={() =>
              router.push(`/dashboard/members/new?branch=${activeBranch.id}`)
            }
            onAssignExistingMember={(personId) =>
              handleAssignExistingHead(activeBranch.id, personId)
            }
          />
        </div>
      ) : (
        <>
          {/* TOOLBAR VÀ ROOT SELECTOR STICKY NGAY DƯỚI HEADER */}
          {currentView !== "list" && persons.length > 0 && activeRootId && (
            <div className="sticky top-16 z-30 w-full bg-stone-50/95 backdrop-blur-md border-b border-stone-200/70 shadow-2xs">
              <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-1.5 sm:py-2 w-full flex flex-col sm:flex-row flex-wrap items-center sm:justify-between gap-2">
                <RootSelector
                  persons={displayPersons}
                  currentRootId={activeRootId}
                />
                <div
                  id="tree-toolbar-portal"
                  className="flex items-center gap-2 flex-wrap justify-center"
                />
              </div>
            </div>
          )}

          {/* CHẾ ĐỘ DANH SÁCH */}
          {currentView === "list" && (
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 w-full relative z-10">
              <DashboardMemberList
                initialPersons={displayPersons}
                relationships={relationships}
                canEdit={canEdit}
              />
            </div>
          )}

          {/* CHẾ ĐỘ SƠ ĐỒ CÂY & MINDMAP */}
          <div className="flex-1 w-full relative z-10">
            {currentView === "tree" && (
              <FamilyTree
                personsMap={personsMap}
                relationships={relationships}
                roots={roots}
                canEdit={canEdit}
                adj={adj}
              />
            )}
            {currentView === "mindmap" && (
              <MindmapTree
                personsMap={personsMap}
                relationships={relationships}
                roots={roots}
                canEdit={canEdit}
                adj={adj}
              />
            )}
          </div>
        </>
      )}

      {/* MODALS (chỉ mount khi thực sự mở) */}
      {canEdit && isSettingsOpen && (
        <BranchSettingsModal
          isOpen={isSettingsOpen}
          onClose={() => setIsSettingsOpen(false)}
          branches={localBranches}
          allPersons={persons}
          onSaved={(updated) => {
            updateLocalBranches(updated);
            notifyFamilyDataMutated();
            router.refresh();
          }}
        />
      )}

      {canEdit && activeBranch && isChangeHeadModalOpen && (
        <ChangeBranchHeadModal
          isOpen={isChangeHeadModalOpen}
          onClose={() => setIsChangeHeadModalOpen(false)}
          branch={activeBranch}
          allPersons={persons}
          onHeadChanged={(newHeadId) => {
            updateLocalBranches((prev) =>
              prev.map((b) =>
                b.id === activeBranch.id ? { ...b, headId: newHeadId } : b,
              ),
            );
            setRootId(newHeadId);
            notifyFamilyDataMutated();
            router.refresh();
          }}
        />
      )}

      {canEdit && activeBranch && branchHead && isLinkModalOpen && (
        <LinkBranchModal
          isOpen={isLinkModalOpen}
          onClose={() => setIsLinkModalOpen(false)}
          branchName={activeBranch.name}
          branchHead={branchHead}
          branchMemberIds={branchMemberIds}
          allPersons={persons}
          onSuccess={() => {
            notifyFamilyDataMutated();
            router.refresh();
          }}
        />
      )}
    </main>
  );
}
