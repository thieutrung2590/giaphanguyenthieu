"use client";

import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { usePanZoom } from "@/hooks/usePanZoom";
import { Person, Relationship } from "@/types";
import {
  AdjacencyLists,
  buildAdjacencyLists,
  computeHiddenBranchStatsMap,
  getFilteredTreeData,
  getInteractiveTreeData,
  HiddenBranchStats,
  SpouseData,
  TreeFilterOptions,
} from "@/utils/treeHelpers";
import { X } from "lucide-react";
import {
  TreeDensity,
  useDashboardActions,
  useDashboardView,
} from "./DashboardContext";
import FamilyNodeCard from "./FamilyNodeCard";
import TreeToolbar from "./TreeToolbar";
import "./family-tree.css";

type DepthLimit = 5 | 7 | 10 | null;

const DEPTH_OPTIONS: { value: DepthLimit; label: string }[] = [
  { value: 5, label: "5 đời" },
  { value: 7, label: "7 đời" },
  { value: 10, label: "10 đời" },
  { value: null, label: "Tất cả" },
];

interface TreeNodeData {
  person: Person;
  spouses: SpouseData[];
  level: number;
  isDirectExpanded: boolean;
  isRevealedLeaf: boolean;
  hiddenStats: HiddenBranchStats | null;
  depthCutChildrenCount: number;
  children: TreeNodeData[];
}

const FamilyTreeNode = React.memo(function FamilyTreeNode({
  node,
  density,
  onToggleBranch,
  onOpenDetail,
  onExpandDepth,
}: {
  node: TreeNodeData;
  density: TreeDensity;
  onToggleBranch?: (personId: string) => void;
  onOpenDetail: (personId: string) => void;
  onExpandDepth: () => void;
}) {
  return (
    <li data-expanded-branch={node.isDirectExpanded ? "true" : undefined}>
      <div
        className="node-container inline-flex flex-col items-center"
        data-level={node.level}
        data-person-id={node.person.id}
      >
        <FamilyNodeCard
          person={node.person}
          spouses={node.spouses}
          level={node.level}
          density={density}
          isBranchExpandedRoot={node.isDirectExpanded}
          isInsideExpandedBranch={node.isRevealedLeaf}
          hiddenStats={node.hiddenStats}
          depthCutChildrenCount={node.depthCutChildrenCount}
          onToggleBranch={onToggleBranch}
          onOpenDetail={onOpenDetail}
          onExpandDepth={onExpandDepth}
        />
      </div>

      {node.children.length > 0 && (
        <ul>
          {node.children.map((child) => (
            <FamilyTreeNode
              key={child.person.id}
              node={child}
              density={density}
              onToggleBranch={onToggleBranch}
              onOpenDetail={onOpenDetail}
              onExpandDepth={onExpandDepth}
            />
          ))}
        </ul>
      )}
    </li>
  );
});

const MemoizedTreeCanvas = React.memo(function MemoizedTreeCanvas({
  treeRoots,
  density,
  onToggleBranch,
  onOpenDetail,
  onExpandDepth,
}: {
  treeRoots: TreeNodeData[];
  density: TreeDensity;
  onToggleBranch?: (personId: string) => void;
  onOpenDetail: (personId: string) => void;
  onExpandDepth: () => void;
}) {
  return (
    <ul>
      {treeRoots.map((rootNode) => (
        <FamilyTreeNode
          key={rootNode.person.id}
          node={rootNode}
          density={density}
          onToggleBranch={onToggleBranch}
          onOpenDetail={onOpenDetail}
          onExpandDepth={onExpandDepth}
        />
      ))}
    </ul>
  );
});

export default function FamilyTree({
  personsMap,
  relationships,
  roots,
  canEdit,
  adj: providedAdj,
}: {
  personsMap: Map<string, Person>;
  relationships: Relationship[];
  roots: Person[];
  canEdit?: boolean;
  adj?: AdjacencyLists;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const sizerRef = useRef<HTMLDivElement>(null);
  const exportRef = useRef<HTMLDivElement>(null);
  const anchorRef = useRef<{
    personId: string;
    prevLeft: number;
    prevTop: number;
  } | null>(null);

  const [hideDaughtersInLaw, setHideDaughtersInLaw] = useState(false);
  const [hideSonsInLaw, setHideSonsInLaw] = useState(false);
  const [hideDaughters, setHideDaughters] = useState(false);
  const [hideSons, setHideSons] = useState(false);
  const [hideMales, setHideMales] = useState(false);
  const [hideFemales, setHideFemales] = useState(false);

  const [maleOnlyMode, setMaleOnlyMode] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [maxDepth, setMaxDepth] = useState<DepthLimit>(null);
  const [isDepthHintDismissed, setIsDepthHintDismissed] = useState(false);

  const { treeDensity } = useDashboardView();
  const { setMemberModalId } = useDashboardActions();

  // Tự động reset nhánh đang bung về null khi đổi roots (không cần setState trong useEffect)
  const rootsKey = useMemo(() => roots.map((r) => r.id).join(","), [roots]);
  const [expandedBranchState, setExpandedBranchState] = useState<{
    rootsKey: string;
    branchId: string | null;
  }>({ rootsKey: "", branchId: null });

  const expandedBranchId =
    expandedBranchState.rootsKey === rootsKey
      ? expandedBranchState.branchId
      : null;

  const setExpandedBranchId = useCallback(
    (updater: string | null | ((prev: string | null) => string | null)) => {
      setExpandedBranchState((prev) => {
        const currentBranchId =
          prev.rootsKey === rootsKey ? prev.branchId : null;
        const nextBranchId =
          typeof updater === "function" ? updater(currentBranchId) : updater;
        return { rootsKey, branchId: nextBranchId };
      });
    },
    [rootsKey],
  );

  const {
    scale,
    scaleRef,
    fitToContainer,
    handlers: {
      handleMouseDown,
      handleMouseMove,
      handleMouseUpOrLeave,
      handleClickCapture,
      handleZoomIn,
      handleZoomOut,
      handleResetZoom,
      handleWheel,
    },
  } = usePanZoom(containerRef, exportRef, sizerRef);

  const adj = useMemo(
    () => providedAdj ?? buildAdjacencyLists(relationships, personsMap),
    [providedAdj, relationships, personsMap],
  );

  const filters: TreeFilterOptions = useMemo(
    () => ({
      hideDaughtersInLaw,
      hideSonsInLaw,
      hideDaughters,
      hideSons,
      hideMales,
      hideFemales,
    }),
    [
      hideDaughtersInLaw,
      hideSonsInLaw,
      hideDaughters,
      hideSons,
      hideMales,
      hideFemales,
    ],
  );

  const hiddenStatsMap = useMemo(() => {
    if (!maleOnlyMode) return new Map<string, HiddenBranchStats>();
    return computeHiddenBranchStatsMap(roots, personsMap, adj, filters);
  }, [maleOnlyMode, roots, personsMap, adj, filters]);

  // Xây dựng cấu trúc cây đã chuẩn hóa trong useMemo (1 Set backtracking, không clone Set)
  const effectiveMaxDepth = maleOnlyMode ? null : maxDepth;

  const { treeRoots, fullTreeNodeCount } = useMemo(() => {
    const countSubtree = (
      personId: string,
      activePath: Set<string>,
    ): number => {
      if (activePath.has(personId) || !personsMap.has(personId)) return 0;
      activePath.add(personId);
      const data = getFilteredTreeData(personId, personsMap, adj, filters);
      let count = 1;
      for (const child of data.children) {
        count += countSubtree(child.id, activePath);
      }
      activePath.delete(personId);
      return count;
    };

    const buildTreeNode = (
      personId: string,
      activePath: Set<string>,
      level: number,
      isRevealedDaughter: boolean,
    ): { node: TreeNodeData; count: number } | null => {
      if (activePath.has(personId) || !personsMap.has(personId)) return null;

      const isDirectExpanded = maleOnlyMode && expandedBranchId === personId;
      const isRevealedLeaf =
        maleOnlyMode && isRevealedDaughter && !isDirectExpanded;

      const data = getInteractiveTreeData(personId, personsMap, adj, filters, {
        maleOnlyMode,
        isDirectExpanded,
        isRevealedLeaf,
      });
      if (!data.person) return null;

      activePath.add(personId);
      let subtreeCount = 1;

      const hiddenStats =
        maleOnlyMode && !isRevealedLeaf
          ? (hiddenStatsMap.get(personId) ?? null)
          : null;

      const isAtDepthBoundary =
        effectiveMaxDepth !== null &&
        level + 1 >= effectiveMaxDepth &&
        data.children.length > 0;

      let depthCutChildrenCount = 0;
      const children: TreeNodeData[] = [];

      if (isAtDepthBoundary) {
        for (const child of data.children) {
          depthCutChildrenCount += countSubtree(child.id, activePath);
        }
        subtreeCount += depthCutChildrenCount;
      } else {
        for (const child of data.children) {
          const childIsRevealedDaughter =
            maleOnlyMode && isDirectExpanded && child.gender !== "male";
          const built = buildTreeNode(
            child.id,
            activePath,
            level + 1,
            childIsRevealedDaughter,
          );
          if (built) {
            children.push(built.node);
            subtreeCount += built.count;
          }
        }
      }

      activePath.delete(personId);

      return {
        node: {
          person: data.person,
          spouses: data.spouses,
          level,
          isDirectExpanded,
          isRevealedLeaf,
          hiddenStats,
          depthCutChildrenCount,
          children,
        },
        count: subtreeCount,
      };
    };

    const activePath = new Set<string>();
    const builtRoots: TreeNodeData[] = [];
    let totalCount = 0;
    for (const root of roots) {
      const built = buildTreeNode(root.id, activePath, 0, false);
      if (built) {
        builtRoots.push(built.node);
        totalCount += built.count;
      }
    }

    return {
      treeRoots: builtRoots,
      fullTreeNodeCount: totalCount,
    };
  }, [
    roots,
    personsMap,
    adj,
    filters,
    maleOnlyMode,
    expandedBranchId,
    hiddenStatsMap,
    effectiveMaxDepth,
  ]);

  // Cập nhật trực tiếp kích thước sizerRef & transform trong ResizeObserver (không setState gây re-render)
  const syncSizerDimensions = useCallback(() => {
    const el = exportRef.current;
    const sizer = sizerRef.current;
    if (!el || !sizer) return;

    const currentScale = scaleRef.current;
    el.style.transform = `scale(${currentScale})`;

    const width = el.offsetWidth;
    const height = el.offsetHeight;
    if (width > 0 && height > 0) {
      sizer.style.width = `${width * currentScale}px`;
      sizer.style.height = `${height * currentScale}px`;
      sizer.style.overflow = "hidden";
    }
  }, [scaleRef]);

  useEffect(() => {
    const el = exportRef.current;
    if (!el) return;

    syncSizerDimensions();

    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(syncSizerDimensions);
    observer.observe(el);

    return () => observer.disconnect();
  }, [syncSizerDimensions]);

  useLayoutEffect(() => {
    syncSizerDimensions();
  }, [treeRoots, treeDensity, syncSizerDimensions]);

  // Căn giữa ngang khi khởi tạo hoặc đổi gốc cây
  useEffect(() => {
    const rafId = requestAnimationFrame(() => {
      if (containerRef.current) {
        const el = containerRef.current;
        el.scrollLeft = Math.max(0, (el.scrollWidth - el.clientWidth) / 2);
      }
    });
    return () => cancelAnimationFrame(rafId);
  }, [rootsKey]);

  // Gắn Ctrl/Meta + Wheel zoom với passive: false
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    el.addEventListener("wheel", handleWheel, { passive: false });
    return () => {
      el.removeEventListener("wheel", handleWheel);
    };
  }, [handleWheel]);

  // Thoát toàn màn hình bằng phím Escape
  useEffect(() => {
    if (!isFullscreen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsFullscreen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isFullscreen]);

  // Neo vị trí cuộn chống giật sau khi bung/thu nhánh, chuyển chế độ hoặc đổi độ sâu
  useLayoutEffect(() => {
    const anchor = anchorRef.current;
    const container = containerRef.current;
    if (!anchor || !container) return;
    anchorRef.current = null;

    syncSizerDimensions();

    const escapedId =
      typeof CSS !== "undefined" && typeof CSS.escape === "function"
        ? CSS.escape(anchor.personId)
        : anchor.personId.replace(/"/g, '\\"');
    const el = container.querySelector(`[data-person-id="${escapedId}"]`);
    if (!el) return;

    const rect = el.getBoundingClientRect();
    const deltaX = rect.left - anchor.prevLeft;
    const deltaY = rect.top - anchor.prevTop;
    container.scrollLeft += deltaX;
    container.scrollTop += deltaY;
  }, [expandedBranchId, maleOnlyMode, maxDepth, syncSizerDimensions]);

  const captureAnchor = useCallback((personId: string) => {
    if (!containerRef.current) return;
    const escapedId =
      typeof CSS !== "undefined" && typeof CSS.escape === "function"
        ? CSS.escape(personId)
        : personId.replace(/"/g, '\\"');
    const el = containerRef.current.querySelector(
      `[data-person-id="${escapedId}"]`,
    );
    if (el) {
      const rect = el.getBoundingClientRect();
      anchorRef.current = {
        personId,
        prevLeft: rect.left,
        prevTop: rect.top,
      };
    }
  }, []);

  const handleToggleBranch = useCallback(
    (personId: string) => {
      captureAnchor(personId);
      setExpandedBranchId((prev) => (prev === personId ? null : personId));
    },
    [captureAnchor, setExpandedBranchId],
  );

  const handleToggleMaleOnlyMode = useCallback(
    (next: boolean) => {
      const targetAnchor = expandedBranchId ?? roots[0]?.id;
      if (targetAnchor) {
        captureAnchor(targetAnchor);
      }
      setMaleOnlyMode(next);
      if (!next) {
        setExpandedBranchId(null);
      } else {
        setMaxDepth(null);
      }
    },
    [captureAnchor, expandedBranchId, roots, setExpandedBranchId],
  );

  const handleExpandDepth = useCallback(() => {
    setMaxDepth((prev) => {
      if (prev === 5) return 7;
      if (prev === 7) return 10;
      return null;
    });
  }, []);

  const handleFitToScreen = useCallback(() => {
    if (exportRef.current) {
      fitToContainer(
        exportRef.current.offsetWidth,
        exportRef.current.offsetHeight,
      );
    }
  }, [fitToContainer]);

  const handleToggleFullscreen = useCallback(() => {
    setIsFullscreen((prev) => !prev);
  }, []);

  const expandedPerson =
    maleOnlyMode && expandedBranchId ? personsMap.get(expandedBranchId) : null;

  const showDepthSuggestionBar =
    !maleOnlyMode &&
    (maxDepth !== null || (fullTreeNodeCount > 200 && !isDepthHintDismissed));

  if (roots.length === 0) {
    return (
      <div className="text-center p-10 text-stone-500">
        Không tìm thấy dữ liệu.
      </div>
    );
  }

  const toolbarProps = {
    scale,
    handleZoomIn,
    handleZoomOut,
    handleResetZoom,
    handleFitToScreen,
    maleOnlyMode,
    onToggleMaleOnlyMode: handleToggleMaleOnlyMode,
    isFullscreen,
    onToggleFullscreen: handleToggleFullscreen,
    hideDaughtersInLaw,
    setHideDaughtersInLaw,
    hideSonsInLaw,
    setHideSonsInLaw,
    hideDaughters,
    setHideDaughters,
    hideSons,
    setHideSons,
    hideMales,
    setHideMales,
    hideFemales,
    setHideFemales,
    canEdit,
  };

  return (
    <div
      className={
        isFullscreen
          ? "fixed inset-0 z-50 bg-stone-50 flex flex-col"
          : "w-full h-[calc(100vh-140px)] min-h-[520px] relative flex flex-col"
      }
    >
      {isFullscreen ? (
        <div className="bg-white/95 backdrop-blur-md border-b border-stone-200/80 px-3 sm:px-5 py-2 flex items-center justify-between gap-2 shrink-0 z-30">
          <div className="hidden md:flex items-center gap-2 text-xs font-semibold text-stone-600">
            <span>Sơ đồ cây gia phả</span>
            <span className="text-stone-300">•</span>
            <span className="text-stone-400 font-normal">
              Nhấn Esc để thoát toàn màn hình
            </span>
          </div>
          <div className="flex-1 md:flex-initial flex justify-center md:justify-end">
            <TreeToolbar {...toolbarProps} inline />
          </div>
        </div>
      ) : (
        <TreeToolbar {...toolbarProps} />
      )}

      {/* Khu vực khung nhìn chính */}
      <div className="relative flex-1 min-h-0">
        {/* Thanh trạng thái gọn góc trên trái canvas */}
        {maleOnlyMode ? (
          <div className="tree-hide-on-export absolute top-2.5 left-3 z-20 pointer-events-none max-w-[calc(100%-24px)]">
            {expandedPerson ? (
              <div className="pointer-events-auto inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-50/95 border border-amber-300/80 text-amber-900 text-xs font-medium shadow-sm backdrop-blur-sm">
                <span className="truncate max-w-[200px] sm:max-w-xs">
                  Đang mở vợ &amp; con:{" "}
                  <strong className="font-bold">
                    {expandedPerson.full_name}
                  </strong>
                </span>
                <button
                  type="button"
                  onClick={() => handleToggleBranch(expandedPerson.id)}
                  className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-semibold transition-colors shrink-0"
                >
                  <span>Thu gọn</span>
                  <X className="size-3" />
                </button>
              </div>
            ) : (
              <div className="inline-flex items-center px-2.5 py-1 rounded-full bg-white/85 border border-stone-200/70 text-stone-500 text-[11px] font-medium shadow-2xs backdrop-blur-sm">
                <span className="truncate">
                  Trục Nam (tất cả các đời) • Bấm vào thành viên để xem vợ &amp;
                  con
                </span>
              </div>
            )}
          </div>
        ) : showDepthSuggestionBar ? (
          <div className="tree-hide-on-export absolute top-2.5 left-3 z-20 pointer-events-none max-w-[calc(100%-24px)]">
            <div className="pointer-events-auto inline-flex flex-wrap items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/95 border border-stone-200/80 text-stone-700 text-[11px] font-medium shadow-sm backdrop-blur-sm">
              <span className="text-stone-500 hidden sm:inline">
                {maxDepth !== null
                  ? `Đang giới hạn ${maxDepth} đời:`
                  : `Cây lớn (${fullTreeNodeCount} thẻ):`}
              </span>
              {DEPTH_OPTIONS.map((opt) => {
                const isActive = maxDepth === opt.value;
                return (
                  <button
                    key={opt.label}
                    type="button"
                    onClick={() => setMaxDepth(opt.value)}
                    className={`px-2 py-0.5 rounded-full text-[11px] font-semibold transition-colors ${
                      isActive
                        ? "bg-amber-600 text-white shadow-2xs"
                        : "bg-stone-100 hover:bg-stone-200 text-stone-700"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
              {maxDepth === null && (
                <button
                  type="button"
                  onClick={() => setIsDepthHintDismissed(true)}
                  title="Đóng gợi ý"
                  aria-label="Đóng gợi ý giới hạn đời"
                  className="ml-0.5 p-0.5 rounded-full text-stone-400 hover:text-stone-700 hover:bg-stone-100 transition-colors"
                >
                  <X className="size-3.5" />
                </button>
              )}
            </div>
          </div>
        ) : null}

        <div
          ref={containerRef}
          className="w-full h-full overflow-auto bg-stone-50 custom-scrollbar cursor-grab"
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUpOrLeave}
          onMouseLeave={handleMouseUpOrLeave}
          onClickCapture={handleClickCapture}
          onDragStart={(e) => e.preventDefault()}
        >
          {/* Sizer wrapper giữ scrollbox khớp chính xác kích thước sau scale */}
          <div ref={sizerRef} className="mx-auto relative">
            <div
              ref={exportRef}
              id="export-container"
              data-density={treeDensity}
              className="w-max p-5 pt-11 sm:p-6 sm:pt-11 css-tree css-tree-canvas transition-opacity duration-200"
              style={{
                transformOrigin: "top left",
              }}
            >
              <MemoizedTreeCanvas
                treeRoots={treeRoots}
                density={treeDensity}
                onToggleBranch={maleOnlyMode ? handleToggleBranch : undefined}
                onOpenDetail={setMemberModalId}
                onExpandDepth={handleExpandDepth}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
