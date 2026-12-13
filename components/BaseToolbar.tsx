"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Filter } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useDashboard } from "./DashboardContext";
import ExportButton from "./ExportButton";

export interface BaseToolbarProps {
  hideDaughtersInLaw: boolean;
  setHideDaughtersInLaw: (val: boolean) => void;
  hideSonsInLaw: boolean;
  setHideSonsInLaw: (val: boolean) => void;
  hideDaughters: boolean;
  setHideDaughters: (val: boolean) => void;
  hideSons: boolean;
  setHideSons: (val: boolean) => void;
  hideMales: boolean;
  setHideMales: (val: boolean) => void;
  hideFemales: boolean;
  setHideFemales: (val: boolean) => void;
  canEdit?: boolean;
  hideAvatarOption?: boolean;
  inline?: boolean;
  children?: React.ReactNode;
}

export default function BaseToolbar({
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
  hideAvatarOption = false,
  inline = false,
  children,
}: BaseToolbarProps) {
  const { showAvatar, setShowAvatar } = useDashboard();
  const [showFilters, setShowFilters] = useState(false);
  const filtersRef = useRef<HTMLDivElement>(null);
  const [mounted, setMounted] = useState(false);

  const activeFilterCount = [
    hideDaughtersInLaw,
    hideSonsInLaw,
    hideDaughters,
    hideSons,
    hideMales,
    hideFemales,
  ].filter(Boolean).length;

  useEffect(() => {
    const timer = setTimeout(() => setMounted(true), 0);

    const handleClickOutside = (event: MouseEvent) => {
      if (
        filtersRef.current &&
        !filtersRef.current.contains(event.target as Node)
      ) {
        setShowFilters(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  const toolbarContent = (
    <div
      className="flex flex-wrap justify-center items-center gap-2"
      ref={filtersRef}
    >
      {/* Custom Controls (Mode, Density, Zoom, Expand/Collapse) */}
      {children}

      {/* Filters */}
      <div className="relative">
        <button
          type="button"
          onClick={() => setShowFilters(!showFilters)}
          className={`flex items-center gap-1.5 px-3 sm:px-3.5 h-9 sm:h-10 rounded-full font-semibold text-xs sm:text-sm shadow-sm border transition-all duration-200 ${
            showFilters || activeFilterCount > 0
              ? "bg-amber-100/90 text-amber-800 border-amber-200"
              : "bg-white/85 text-stone-600 border-stone-200/70 hover:bg-white hover:text-stone-900 hover:shadow-md backdrop-blur-md"
          }`}
        >
          <Filter className="size-3.5 sm:size-4 shrink-0" />
          <span className={activeFilterCount > 0 ? "inline" : "hidden sm:inline"}>
            {activeFilterCount > 0 ? `Lọc (${activeFilterCount})` : "Hiển thị"}
          </span>
        </button>

        <AnimatePresence>
          {showFilters && (
            <motion.div
              initial={{ opacity: 0, y: 10, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.95 }}
              transition={{ duration: 0.15, ease: "easeOut" }}
              className="absolute top-full right-0 mt-2 w-48 bg-white/95 backdrop-blur-xl shadow-xl border border-stone-200/60 rounded-2xl p-4 flex flex-col gap-3 z-50"
            >
              {!hideAvatarOption && (
                <>
                  <div className="text-xs font-bold text-stone-400 uppercase tracking-wider mb-1">
                    HIỂN THỊ
                  </div>
                  <label className="flex items-center gap-2 text-sm text-stone-600 cursor-pointer hover:text-stone-900 transition-colors select-none">
                    <input
                      type="checkbox"
                      checked={!showAvatar}
                      onChange={(e) => setShowAvatar(!e.target.checked)}
                      className="rounded text-amber-600 focus:ring-amber-500 cursor-pointer size-4"
                    />
                    Tối giản
                  </label>
                  <div className="h-px w-full bg-stone-100 my-1" />
                </>
              )}

              <div className="text-xs font-bold text-stone-400 uppercase tracking-wider mb-1">
                LỌC DỮ LIỆU
              </div>
              <label className="flex items-center gap-2 text-sm text-stone-600 cursor-pointer hover:text-stone-900 transition-colors select-none">
                <input
                  type="checkbox"
                  checked={hideDaughtersInLaw}
                  onChange={(e) => setHideDaughtersInLaw(e.target.checked)}
                  className="rounded text-amber-600 focus:ring-amber-500 cursor-pointer size-4"
                />
                Ẩn dâu
              </label>
              <label className="flex items-center gap-2 text-sm text-stone-600 cursor-pointer hover:text-stone-900 transition-colors select-none">
                <input
                  type="checkbox"
                  checked={hideSonsInLaw}
                  onChange={(e) => setHideSonsInLaw(e.target.checked)}
                  className="rounded text-amber-600 focus:ring-amber-500 cursor-pointer size-4"
                />
                Ẩn rể
              </label>
              <label className="flex items-center gap-2 text-sm text-stone-600 cursor-pointer hover:text-stone-900 transition-colors select-none">
                <input
                  type="checkbox"
                  checked={hideDaughters}
                  onChange={(e) => setHideDaughters(e.target.checked)}
                  className="rounded text-amber-600 focus:ring-amber-500 cursor-pointer size-4"
                />
                Ẩn con gái
              </label>
              <label className="flex items-center gap-2 text-sm text-stone-600 cursor-pointer hover:text-stone-900 transition-colors select-none">
                <input
                  type="checkbox"
                  checked={hideSons}
                  onChange={(e) => setHideSons(e.target.checked)}
                  className="rounded text-amber-600 focus:ring-amber-500 cursor-pointer size-4"
                />
                Ẩn con trai
              </label>
              <label className="flex items-center gap-2 text-sm text-stone-600 cursor-pointer hover:text-stone-900 transition-colors select-none">
                <input
                  type="checkbox"
                  checked={hideMales}
                  onChange={(e) => setHideMales(e.target.checked)}
                  className="rounded text-amber-600 focus:ring-amber-500 cursor-pointer size-4"
                />
                Ẩn nam
              </label>
              <label className="flex items-center gap-2 text-sm text-stone-600 cursor-pointer hover:text-stone-900 transition-colors select-none">
                <input
                  type="checkbox"
                  checked={hideFemales}
                  onChange={(e) => setHideFemales(e.target.checked)}
                  className="rounded text-amber-600 focus:ring-amber-500 cursor-pointer size-4"
                />
                Ẩn nữ
              </label>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Export Button */}
      {canEdit && <ExportButton />}
    </div>
  );

  if (inline) {
    return toolbarContent;
  }

  if (!mounted) return null;

  const portalNode =
    typeof document !== "undefined"
      ? document.getElementById("tree-toolbar-portal")
      : null;
  if (!portalNode) return null;

  return createPortal(toolbarContent, portalNode);
}
