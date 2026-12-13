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
  buildAdjacencyLists,
  computeHiddenBranchStatsMap,
  getInteractiveTreeData,
  HiddenBranchStats,
  TreeFilterOptions,
} from "@/utils/treeHelpers";
import { X } from "lucide-react";
import { useDashboard } from "./DashboardContext";
import FamilyNodeCard from "./FamilyNodeCard";
import TreeToolbar from "./TreeToolbar";

export default function FamilyTree({
  personsMap,
  relationships,
  roots,
  canEdit,
}: {
  personsMap: Map<string, Person>;
  relationships: Relationship[];
  roots: Person[];
  canEdit?: boolean;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const sizerRef = useRef<HTMLDivElement>(null);
  const exportRef = useRef<HTMLDivElement>(null);
  const scaleRef = useRef(1);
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
  const [naturalSize, setNaturalSize] = useState({ width: 0, height: 0 });

  const { treeDensity, setMemberModalId } = useDashboard();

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
    isPressed,
    isDragging,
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
  } = usePanZoom(containerRef);

  // Đo kích thước tự nhiên (unscaled) của #export-container để sizer bọc ngoài luôn khớp khi zoom
  useEffect(() => {
    const el = exportRef.current;
    if (!el) return;

    const updateSize = () => {
      const width = el.offsetWidth;
      const height = el.offsetHeight;
      setNaturalSize((prev) =>
        prev.width === width && prev.height === height
          ? prev
          : { width, height },
      );
    };

    updateSize();

    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(updateSize);
    observer.observe(el);

    return () => observer.disconnect();
  }, [
    roots,
    treeDensity,
    maleOnlyMode,
    expandedBranchId,
    hideDaughtersInLaw,
    hideSonsInLaw,
    hideDaughters,
    hideSons,
    hideMales,
    hideFemales,
  ]);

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

  useEffect(() => {
    scaleRef.current = scale;
  }, [scale]);

  // Neo vị trí cuộn chống giật sau khi bung/thu nhánh hoặc chuyển chế độ
  useLayoutEffect(() => {
    const anchor = anchorRef.current;
    const container = containerRef.current;
    if (!anchor || !container) return;
    anchorRef.current = null;

    if (sizerRef.current && exportRef.current) {
      const w = exportRef.current.offsetWidth;
      const h = exportRef.current.offsetHeight;
      if (w > 0 && h > 0) {
        sizerRef.current.style.width = `${w * scaleRef.current}px`;
        sizerRef.current.style.height = `${h * scaleRef.current}px`;
      }
    }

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
  }, [expandedBranchId, maleOnlyMode]);

  const adj = useMemo(
    () => buildAdjacencyLists(relationships, personsMap),
    [relationships, personsMap],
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
      }
    },
    [captureAnchor, expandedBranchId, roots, setExpandedBranchId],
  );

  const handleFitToScreen = useCallback(() => {
    if (exportRef.current) {
      fitToContainer(
        exportRef.current.offsetWidth,
        exportRef.current.offsetHeight,
      );
    } else if (naturalSize.width > 0 && naturalSize.height > 0) {
      fitToContainer(naturalSize.width, naturalSize.height);
    }
  }, [fitToContainer, naturalSize.width, naturalSize.height]);

  const expandedPerson =
    maleOnlyMode && expandedBranchId ? personsMap.get(expandedBranchId) : null;

  // Render đệ quy node với cycle guard (chỉ bung 1 cấp vợ & con trực tiếp)
  const renderTreeNode = (
    personId: string,
    visited: Set<string> = new Set(),
    level: number = 0,
    isRevealedDaughter: boolean = false,
  ): React.ReactNode => {
    if (visited.has(personId)) return null;
    visited.add(personId);

    const isDirectExpanded = maleOnlyMode && expandedBranchId === personId;
    const isRevealedLeaf =
      maleOnlyMode && isRevealedDaughter && !isDirectExpanded;

    const data = getInteractiveTreeData(personId, personsMap, adj, filters, {
      maleOnlyMode,
      isDirectExpanded,
      isRevealedLeaf,
    });
    if (!data.person) return null;

    const hiddenStats =
      maleOnlyMode && !isRevealedLeaf
        ? (hiddenStatsMap.get(personId) ?? null)
        : null;

    return (
      <li data-expanded-branch={isDirectExpanded ? "true" : undefined}>
        <div
          className="node-container inline-flex flex-col items-center"
          data-level={level}
          data-person-id={personId}
        >
          <FamilyNodeCard
            person={data.person}
            spouses={data.spouses}
            level={level}
            density={treeDensity}
            isBranchExpandedRoot={isDirectExpanded}
            isInsideExpandedBranch={isRevealedLeaf}
            hiddenStats={hiddenStats}
            onToggleBranch={maleOnlyMode ? handleToggleBranch : undefined}
            onOpenDetail={setMemberModalId}
          />
        </div>

        {data.children.length > 0 && (
          <ul>
            {data.children.map((child) => {
              const childIsRevealedDaughter =
                maleOnlyMode && isDirectExpanded && child.gender !== "male";
              return (
                <React.Fragment key={child.id}>
                  {renderTreeNode(
                    child.id,
                    new Set(visited),
                    level + 1,
                    childIsRevealedDaughter,
                  )}
                </React.Fragment>
              );
            })}
          </ul>
        )}
      </li>
    );
  };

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
    onToggleFullscreen: () => setIsFullscreen((prev) => !prev),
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
          : "w-full h-[calc(100vh-215px)] min-h-[500px] relative border-t border-stone-200/70 flex flex-col"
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
        {maleOnlyMode && (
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
        )}

        <div
          ref={containerRef}
          className={`w-full h-full overflow-auto bg-stone-50 custom-scrollbar ${isPressed ? "cursor-grabbing" : "cursor-grab"}`}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUpOrLeave}
          onMouseLeave={handleMouseUpOrLeave}
          onClickCapture={handleClickCapture}
          onDragStart={(e) => e.preventDefault()}
        >
          <style
            dangerouslySetInnerHTML={{
              __html: `
                .css-tree {
                  --tree-v-gap: 16px;
                  --tree-h-pad: 4px;
                  --tree-line-radius: 8px;
                }
                .css-tree[data-density="compact"] {
                  --tree-v-gap: 16px;
                  --tree-h-pad: 4px;
                  --tree-line-radius: 8px;
                }
                .css-tree[data-density="minimal"] {
                  --tree-v-gap: 12px;
                  --tree-h-pad: 3px;
                  --tree-line-radius: 6px;
                }
                .css-tree[data-density="standard"] {
                  --tree-v-gap: 22px;
                  --tree-h-pad: 6px;
                  --tree-line-radius: 10px;
                }

                .css-tree ul {
                  padding-top: var(--tree-v-gap);
                  position: relative;
                  display: flex;
                  justify-content: center;
                  padding-left: 0;
                  user-select: none;
                }

                .css-tree li {
                  text-align: center;
                  list-style-type: none;
                  position: relative;
                  padding: var(--tree-v-gap) var(--tree-h-pad) 0 var(--tree-h-pad);
                }

                /* Đường nối giữa các node */
                .css-tree li::before,
                .css-tree li::after {
                  content: '';
                  position: absolute;
                  top: 0;
                  right: 50%;
                  border-top: 1.5px solid #d6d3d1;
                  width: 50%;
                  height: var(--tree-v-gap);
                }
                .css-tree li::after {
                  right: auto;
                  left: 50%;
                  border-left: 1.5px solid #d6d3d1;
                }

                .css-tree li:only-child::after {
                  display: none;
                }
                .css-tree li:only-child::before {
                  content: '';
                  position: absolute;
                  top: 0;
                  left: 50%;
                  border-left: 1.5px solid #d6d3d1;
                  width: 0;
                  height: var(--tree-v-gap);
                }

                .css-tree ul:first-child > li {
                  padding-top: 0;
                }
                .css-tree ul:first-child > li::before {
                  display: none;
                }

                .css-tree li:first-child::before,
                .css-tree li:last-child::after {
                  border: 0 none;
                }

                .css-tree li:last-child::before {
                  border-right: 1.5px solid #d6d3d1;
                  border-radius: 0 var(--tree-line-radius) 0 0;
                }
                .css-tree li:first-child::after {
                  border-radius: var(--tree-line-radius) 0 0 0;
                }

                .css-tree ul ul::before {
                  content: '';
                  position: absolute;
                  top: 0;
                  left: 50%;
                  border-left: 1.5px solid #d6d3d1;
                  width: 0;
                  height: var(--tree-v-gap);
                }

                /* Nhấn màu đường nối đúng 1 tầng từ người đang bấm xuống hàng con trực tiếp */
                .css-tree li[data-expanded-branch="true"] > ul::before,
                .css-tree li[data-expanded-branch="true"] > ul > li::before,
                .css-tree li[data-expanded-branch="true"] > ul > li::after {
                  border-color: rgba(245, 158, 11, 0.65);
                }

                .css-tree.exporting .tree-hide-on-export {
                  display: none !important;
                }
              `,
            }}
          />

          {/* Sizer wrapper giữ scrollbox khớp chính xác kích thước sau scale */}
          <div
            ref={sizerRef}
            className={`mx-auto relative ${naturalSize.width ? "overflow-hidden" : ""}`}
            style={{
              width: naturalSize.width
                ? `${naturalSize.width * scale}px`
                : "max-content",
              height: naturalSize.height
                ? `${naturalSize.height * scale}px`
                : "auto",
            }}
          >
            <div
              ref={exportRef}
              id="export-container"
              data-density={treeDensity}
              className={`w-max p-5 pt-11 sm:p-6 sm:pt-11 css-tree transition-opacity duration-200 ${isDragging ? "opacity-90" : ""}`}
              style={{
                transform: `scale(${scale})`,
                transformOrigin: "top left",
              }}
            >
              <ul>
                {roots.map((root) => (
                  <React.Fragment key={root.id}>
                    {renderTreeNode(root.id)}
                  </React.Fragment>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
