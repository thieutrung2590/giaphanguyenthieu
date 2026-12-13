"use client";

import { Person } from "@/types";
import { HiddenBranchStats, SpouseData } from "@/utils/treeHelpers";
import { Eye } from "lucide-react";
import Image from "next/image";
import React from "react";
import { TreeDensity } from "./DashboardContext";
import DefaultAvatar from "./DefaultAvatar";

interface FamilyNodeCardProps {
  person: Person;
  spouses?: SpouseData[];
  level: number;
  density?: TreeDensity;
  isBranchExpandedRoot?: boolean;
  isInsideExpandedBranch?: boolean;
  hiddenStats?: HiddenBranchStats | null;
  depthCutChildrenCount?: number;
  onToggleBranch?: (personId: string) => void;
  onOpenDetail?: (personId: string) => void;
  onExpandDepth?: () => void;
}

function formatPersonYears(person: Person): string {
  const birthYear = person.birth_year;
  const deathYear = person.death_lunar_year || person.death_year;

  if (birthYear) {
    if (deathYear) return `${birthYear} - ${deathYear}`;
    if (person.is_deceased) return `${birthYear} - ?`;
    return `${birthYear}`;
  }
  if (deathYear) return `? - ${deathYear}`;
  return "";
}

function getAvatarBgClass(person: Person): string {
  if (person.is_deceased) return "bg-linear-to-br from-stone-300 to-stone-400";
  if (person.gender === "male") return "bg-linear-to-br from-sky-400 to-sky-700";
  if (person.gender === "female") {
    return "bg-linear-to-br from-rose-400 to-rose-700";
  }
  return "bg-linear-to-br from-stone-400 to-stone-600";
}

function getBarColorClass(person: Person): string {
  if (person.is_deceased) return "bg-stone-400";
  if (person.gender === "male") return "bg-sky-500";
  if (person.gender === "female") return "bg-rose-400";
  return "bg-stone-400";
}

function buildHiddenTooltip(stats: HiddenBranchStats): string {
  const parts: string[] = [];
  if (stats.hiddenSpousesCount > 0) {
    parts.push(`${stats.hiddenSpousesCount} vợ/chồng`);
  }
  if (stats.hiddenDaughtersCount > 0) {
    parts.push(`${stats.hiddenDaughtersCount} con gái`);
  }
  return parts.length > 0
    ? `Bấm để hiện ${parts.join(", ")}`
    : `Bấm để mở ${stats.totalHiddenCount} thành viên đang ẩn`;
}

function FamilyNodeCard({
  person,
  spouses = [],
  density = "compact",
  isBranchExpandedRoot = false,
  isInsideExpandedBranch = false,
  hiddenStats = null,
  depthCutChildrenCount = 0,
  onToggleBranch,
  onOpenDetail,
  onExpandDepth,
}: FamilyNodeCardProps) {
  const openDetail = (personId: string) => {
    onOpenDetail?.(personId);
  };

  const hiddenTotal = hiddenStats?.totalHiddenCount ?? 0;
  const canExpand =
    !isInsideExpandedBranch &&
    !isBranchExpandedRoot &&
    hiddenTotal > 0 &&
    !!onToggleBranch;

  const showProfileButton = canExpand || isBranchExpandedRoot;
  const yearsDisplay = formatPersonYears(person);
  const cardTitle =
    canExpand && hiddenStats
      ? `${person.full_name} — ${buildHiddenTooltip(hiddenStats)}`
      : isBranchExpandedRoot
        ? `${person.full_name} — Bấm để thu gọn về chỉ Nam`
        : person.full_name;

  const handleMainClick = () => {
    if ((canExpand || isBranchExpandedRoot) && onToggleBranch) {
      onToggleBranch(person.id);
    } else {
      openDetail(person.id);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      handleMainClick();
    }
  };

  const cardRingClasses = isBranchExpandedRoot
    ? "ring-2 ring-amber-400 border-amber-300 shadow-md"
    : canExpand
      ? "border-stone-200/90 hover:border-amber-300 hover:shadow-md"
      : "border-stone-200/80 hover:border-amber-300/80 hover:shadow-md";

  const renderAvatar = (
    target: Person,
    sizeClass: string,
    imgSize: number,
  ) => (
    <div
      className={`${sizeClass} rounded-full flex items-center justify-center text-white overflow-hidden shrink-0 ring-1 ring-white shadow-xs ${getAvatarBgClass(target)}`}
    >
      {target.avatar_url ? (
        <Image
          unoptimized
          loading="lazy"
          decoding="async"
          src={target.avatar_url}
          alt={target.full_name}
          width={imgSize}
          height={imgSize}
          className={`w-full h-full object-cover ${target.is_deceased ? "grayscale" : ""}`}
        />
      ) : (
        <DefaultAvatar gender={target.gender} />
      )}
    </div>
  );

  const renderIndicators = () => (
    <>
      {showProfileButton && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            openDetail(person.id);
          }}
          title="Xem hồ sơ chi tiết"
          aria-label={`Xem hồ sơ ${person.full_name}`}
          className="tree-hide-on-export absolute top-1 right-1 z-20 size-5 rounded-full bg-white/95 hover:bg-amber-50 border border-stone-200/80 hover:border-amber-300 text-stone-500 hover:text-amber-700 flex items-center justify-center shadow-2xs transition-colors"
        >
          <Eye className="size-3.5" />
        </button>
      )}

      {canExpand && hiddenStats && (
        <span
          title={buildHiddenTooltip(hiddenStats)}
          className="tree-hide-on-export absolute -bottom-2.5 left-1/2 -translate-x-1/2 z-20 inline-flex items-center gap-0.5 whitespace-nowrap bg-amber-50 text-amber-800 border border-amber-200/80 text-[9.5px] font-semibold px-1.5 py-0.5 rounded-full shadow-2xs pointer-events-none"
        >
          {hiddenStats.hiddenSpousesCount > 0
            ? `💍 +${hiddenStats.totalHiddenCount}`
            : `+${hiddenStats.totalHiddenCount}`}
        </span>
      )}

      {isBranchExpandedRoot && (
        <span className="tree-hide-on-export absolute -bottom-2.5 left-1/2 -translate-x-1/2 z-20 inline-flex items-center whitespace-nowrap bg-amber-600 text-white text-[9.5px] font-semibold px-2 py-0.5 rounded-full shadow-xs pointer-events-none">
          Thu gọn
        </span>
      )}

      {depthCutChildrenCount > 0 && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onExpandDepth?.();
          }}
          onKeyDown={(e) => e.stopPropagation()}
          title={`Đang ẩn ${depthCutChildrenCount} con cháu theo giới hạn số đời — Bấm để mở rộng thêm`}
          className="tree-hide-on-export absolute -bottom-3 left-1/2 -translate-x-1/2 z-20 inline-flex items-center whitespace-nowrap bg-stone-100 hover:bg-amber-100 text-stone-700 hover:text-amber-800 border border-stone-300/80 hover:border-amber-300 text-[9.5px] font-semibold px-2 py-0.5 rounded-full shadow-2xs transition-colors"
        >
          + {depthCutChildrenCount} con cháu
        </button>
      )}
    </>
  );

  if (density === "minimal") {
    return (
      <div
        role="button"
        tabIndex={0}
        onClick={handleMainClick}
        onKeyDown={handleKeyDown}
        className={`group relative w-[118px] sm:w-[128px] bg-white rounded-xl border shadow-xs transition-all duration-200 cursor-pointer select-none ${cardRingClasses}`}
        title={cardTitle}
      >
        <div className="overflow-hidden rounded-[11px]">
          {/* Người chính */}
          <div className="flex items-stretch">
            <div
              className={`w-[3px] shrink-0 ${getBarColorClass(person)}`}
              aria-hidden="true"
            />
            <div
              className={`flex-1 min-w-0 px-2 py-1.5 text-left ${showProfileButton ? "pr-6" : ""}`}
            >
              <div className="text-[11px] font-semibold leading-tight text-stone-900 line-clamp-2 group-hover:text-amber-800 transition-colors">
                {person.full_name}
              </div>
              {yearsDisplay && (
                <div className="text-[9px] font-medium text-stone-500 mt-0.5 truncate">
                  {yearsDisplay}
                </div>
              )}
            </div>
          </div>

          {/* Vợ/Chồng xếp chồng gọn */}
          {spouses.length > 0 && (
            <div className="border-t border-stone-100 bg-stone-50/75">
              {spouses.map((spouse, idx) => {
                const spouseYears = formatPersonYears(spouse.person);
                return (
                  <button
                    key={spouse.person.id}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      openDetail(spouse.person.id);
                    }}
                    title={spouse.person.full_name}
                    className={`w-full flex items-stretch text-left hover:bg-amber-50/60 transition-colors ${idx > 0 ? "border-t border-stone-100/80" : ""}`}
                  >
                    <div
                      className={`w-[3px] shrink-0 ${getBarColorClass(spouse.person)}`}
                      aria-hidden="true"
                    />
                    <div className="flex-1 min-w-0 px-2 py-1 flex items-center gap-1">
                      <span className="text-[9px] shrink-0 leading-none text-stone-500">
                        {idx === 0 ? "💍" : "+"}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="text-[10px] font-semibold text-stone-700 truncate leading-tight">
                          {spouse.person.full_name}
                        </div>
                        {spouseYears && (
                          <div className="text-[8.5px] text-stone-400 truncate leading-tight">
                            {spouseYears}
                          </div>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {renderIndicators()}
      </div>
    );
  }

  if (density === "standard") {
    return (
      <div
        role="button"
        tabIndex={0}
        onClick={handleMainClick}
        onKeyDown={handleKeyDown}
        className={`group relative bg-white rounded-2xl border shadow-sm transition-all duration-200 cursor-pointer select-none ${cardRingClasses}`}
        title={cardTitle}
      >
        <div className="flex items-stretch overflow-hidden rounded-[15px]">
          {/* Người chính */}
          <div className="w-22 sm:w-26 py-2.5 px-2 flex flex-col items-center text-center">
            <div className="mb-1.5 transition-transform duration-200 group-hover:scale-105">
              {renderAvatar(person, "size-10 sm:size-12", 48)}
            </div>
            <div
              className="text-[11px] sm:text-xs font-bold leading-tight text-stone-900 line-clamp-2 group-hover:text-amber-800 transition-colors"
              title={person.full_name}
            >
              {person.full_name}
            </div>
            {yearsDisplay && (
              <div className="text-[9px] sm:text-[10px] font-semibold text-stone-500 mt-0.5 leading-none">
                ({yearsDisplay})
              </div>
            )}
            {person.generation != null && (
              <span className="mt-1 text-[8.5px] font-semibold text-amber-700/90 bg-amber-50 border border-amber-200/60 px-1.5 py-[1px] rounded-full leading-tight">
                Đ{person.generation}
              </span>
            )}
          </div>

          {/* Vợ/Chồng xếp ngang gọn trong cùng khung */}
          {spouses.map((spouse, idx) => {
            const spouseYears = formatPersonYears(spouse.person);
            return (
              <button
                key={spouse.person.id}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  openDetail(spouse.person.id);
                }}
                title={spouse.note || spouse.person.full_name}
                className="relative w-22 sm:w-26 py-2.5 px-2 flex flex-col items-center text-center border-l border-stone-100 bg-stone-50/50 hover:bg-amber-50/50 transition-colors"
              >
                <span
                  className="absolute top-5 -left-2.5 size-5 rounded-full bg-white border border-stone-200/80 shadow-2xs flex items-center justify-center text-[10px] text-stone-600 z-10 pointer-events-none"
                  aria-hidden="true"
                >
                  {idx === 0 ? "💍" : "+"}
                </span>
                <div className="mb-1.5">
                  {renderAvatar(spouse.person, "size-10 sm:size-12", 48)}
                </div>
                <div className="text-[11px] sm:text-xs font-bold leading-tight text-stone-800 line-clamp-2">
                  {spouse.person.full_name}
                </div>
                {spouseYears && (
                  <div className="text-[9px] sm:text-[10px] font-semibold text-stone-500 mt-0.5 leading-none">
                    ({spouseYears})
                  </div>
                )}
              </button>
            );
          })}
        </div>

        {renderIndicators()}
      </div>
    );
  }

  // Default: "compact"
  const compactWidthClass =
    spouses.length > 0
      ? "w-[146px] sm:w-[158px]"
      : "w-[136px] sm:w-[148px]";

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={handleMainClick}
      onKeyDown={handleKeyDown}
      className={`group relative ${compactWidthClass} bg-white rounded-xl border shadow-xs transition-all duration-200 cursor-pointer select-none ${cardRingClasses}`}
      title={cardTitle}
    >
      <div className="overflow-hidden rounded-[11px]">
        {/* Hàng người chính */}
        <div
          className={`px-2 py-1.5 flex items-center gap-2 ${showProfileButton ? "pr-6" : ""}`}
        >
          {renderAvatar(person, "size-7", 28)}
          <div className="min-w-0 flex-1 text-left">
            <div className="text-[11px] font-bold leading-tight line-clamp-2 text-stone-900 group-hover:text-amber-800 transition-colors">
              {person.full_name}
            </div>
            {(yearsDisplay || person.generation != null) && (
              <div className="flex items-center gap-1 mt-0.5 min-w-0">
                {yearsDisplay && (
                  <span className="text-[9.5px] font-medium text-stone-500 truncate leading-tight">
                    {yearsDisplay}
                  </span>
                )}
                {person.generation != null && (
                  <span className="text-[8.5px] font-semibold text-amber-700/85 bg-amber-50 border border-amber-200/60 px-1 rounded leading-tight shrink-0">
                    Đ{person.generation}
                  </span>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Hàng vợ/chồng xếp chồng bên dưới */}
        {spouses.length > 0 && (
          <div className="border-t border-stone-100 bg-stone-50/70">
            {spouses.map((spouse, idx) => {
              const spouseYears = formatPersonYears(spouse.person);
              return (
                <button
                  key={spouse.person.id}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    openDetail(spouse.person.id);
                  }}
                  title={spouse.note || spouse.person.full_name}
                  className={`w-full flex items-center gap-1.5 px-2 py-1 text-left hover:bg-amber-50/60 transition-colors ${idx > 0 ? "border-t border-stone-100/80" : ""}`}
                >
                  <span className="text-[10px] shrink-0 leading-none text-stone-500">
                    {idx === 0 ? "💍" : "+"}
                  </span>
                  {renderAvatar(spouse.person, "size-6", 24)}
                  <div className="min-w-0 flex-1">
                    <div className="text-[10.5px] font-semibold text-stone-700 truncate leading-tight">
                      {spouse.person.full_name}
                    </div>
                    {spouseYears && (
                      <div className="text-[9px] text-stone-400 truncate leading-tight">
                        {spouseYears}
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {renderIndicators()}
    </div>
  );
}

export default React.memo(FamilyNodeCard);
