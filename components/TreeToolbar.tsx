"use client";

import { Maximize2, Scan, X, ZoomIn, ZoomOut } from "lucide-react";
import BaseToolbar, { BaseToolbarProps } from "./BaseToolbar";
import {
  TreeDensity,
  useDashboardActions,
  useDashboardView,
} from "./DashboardContext";

interface TreeToolbarProps extends BaseToolbarProps {
  scale: number;
  handleZoomIn: () => void;
  handleZoomOut: () => void;
  handleResetZoom: () => void;
  handleFitToScreen?: () => void;
  maleOnlyMode: boolean;
  onToggleMaleOnlyMode: (val: boolean) => void;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
}

const DENSITY_OPTIONS: { id: TreeDensity; label: string }[] = [
  { id: "compact", label: "Gọn" },
  { id: "minimal", label: "Siêu gọn" },
  { id: "standard", label: "Chi tiết" },
];

export default function TreeToolbar({
  scale,
  handleZoomIn,
  handleZoomOut,
  handleResetZoom,
  handleFitToScreen,
  maleOnlyMode,
  onToggleMaleOnlyMode,
  isFullscreen,
  onToggleFullscreen,
  ...baseProps
}: TreeToolbarProps) {
  const { treeDensity } = useDashboardView();
  const { setTreeDensity } = useDashboardActions();

  return (
    <BaseToolbar {...baseProps} hideAvatarOption>
      {/* Chế độ hiển thị: Chỉ Nam / Đầy đủ */}
      <div
        className="flex items-center bg-white/85 backdrop-blur-md shadow-sm border border-stone-200/70 rounded-full p-0.5 h-9 sm:h-10"
        role="group"
        aria-label="Chế độ hiển thị gia phả"
      >
        <button
          type="button"
          onClick={() => onToggleMaleOnlyMode(true)}
          className={`px-2.5 sm:px-3 h-full rounded-full text-xs font-semibold transition-all ${
            maleOnlyMode
              ? "bg-amber-600 text-white shadow-xs"
              : "text-stone-600 hover:text-stone-900"
          }`}
          title="Mặc định trục huyết thống Nam (bấm vào từng thành viên để xem vợ và con trực tiếp)"
        >
          Chỉ Nam
        </button>
        <button
          type="button"
          onClick={() => onToggleMaleOnlyMode(false)}
          className={`px-2.5 sm:px-3 h-full rounded-full text-xs font-semibold transition-all ${
            !maleOnlyMode
              ? "bg-stone-800 text-white shadow-xs"
              : "text-stone-600 hover:text-stone-900"
          }`}
          title="Hiển thị đầy đủ cả họ"
        >
          Đầy đủ
        </button>
      </div>

      {/* Bộ chọn mật độ: Gọn / Siêu gọn / Chi tiết */}
      <div
        className="flex items-center bg-white/85 backdrop-blur-md shadow-sm border border-stone-200/70 rounded-full p-0.5 h-9 sm:h-10"
        role="group"
        aria-label="Mật độ thẻ"
      >
        {DENSITY_OPTIONS.map((option) => {
          const active = treeDensity === option.id;
          return (
            <button
              key={option.id}
              type="button"
              onClick={() => setTreeDensity(option.id)}
              className={`px-2 sm:px-2.5 h-full rounded-full text-xs font-semibold transition-all ${
                active
                  ? "bg-amber-100 text-amber-900 shadow-2xs"
                  : "text-stone-600 hover:text-stone-900"
              }`}
            >
              {option.label}
            </button>
          );
        })}
      </div>

      {/* Zoom Controls + Fit + Fullscreen */}
      <div className="flex items-center bg-white/85 backdrop-blur-md shadow-sm border border-stone-200/70 rounded-full overflow-hidden h-9 sm:h-10">
        <button
          type="button"
          onClick={handleZoomOut}
          className="px-2.5 h-full hover:bg-stone-100/70 text-stone-600 transition-colors disabled:opacity-40"
          title="Thu nhỏ"
          disabled={scale <= 0.2}
        >
          <ZoomOut className="size-3.5 sm:size-4" />
        </button>
        <button
          type="button"
          onClick={handleResetZoom}
          className="px-2 h-full hover:bg-stone-100/70 text-stone-700 transition-colors text-xs font-semibold min-w-[46px] text-center border-x border-stone-200/60"
          title="Đặt lại 100%"
        >
          {Math.round(scale * 100)}%
        </button>
        <button
          type="button"
          onClick={handleZoomIn}
          className="px-2.5 h-full hover:bg-stone-100/70 text-stone-600 transition-colors disabled:opacity-40"
          title="Phóng to"
          disabled={scale >= 2}
        >
          <ZoomIn className="size-3.5 sm:size-4" />
        </button>
        {handleFitToScreen && (
          <button
            type="button"
            onClick={handleFitToScreen}
            className="px-2.5 h-full hover:bg-stone-100/70 text-stone-600 hover:text-amber-700 transition-colors border-l border-stone-200/60"
            title="Vừa màn hình"
          >
            <Scan className="size-3.5 sm:size-4" />
          </button>
        )}
        <button
          type="button"
          onClick={onToggleFullscreen}
          className={`px-2.5 h-full transition-colors border-l border-stone-200/60 ${
            isFullscreen
              ? "bg-amber-50 text-amber-800 hover:bg-amber-100"
              : "hover:bg-stone-100/70 text-stone-600 hover:text-amber-700"
          }`}
          title={isFullscreen ? "Thoát toàn màn hình (Esc)" : "Toàn màn hình"}
        >
          {isFullscreen ? (
            <X className="size-3.5 sm:size-4" />
          ) : (
            <Maximize2 className="size-3.5 sm:size-4" />
          )}
        </button>
      </div>
    </BaseToolbar>
  );
}
