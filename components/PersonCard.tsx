"use client";

import { Person } from "@/types";
import Image from "next/image";
import React from "react";
import { useDashboardActions } from "./DashboardContext";
import DefaultAvatar from "./DefaultAvatar";
import { FemaleIcon, MaleIcon } from "./GenderIcons";

interface PersonCardProps {
  person: Person;
}

function PersonCard({ person }: PersonCardProps) {
  const { setMemberModalId } = useDashboardActions();

  const isDeceased = person.is_deceased;

  // Lấy màu cho icon giới tính ở góc phải avatar
  const getGenderStyle = (gender: string) => {
    if (isDeceased) return "bg-stone-200 text-stone-500";
    if (gender === "male") return "bg-sky-100 text-sky-600";
    if (gender === "female") return "bg-rose-100 text-rose-600";
    return "bg-stone-100 text-stone-600";
  };

  return (
    <button
      onClick={() => setMemberModalId(person.id)}
      // XÓA: Hiệu ứng làm mờ (opacity/grayscale) ở thẻ bao ngoài
      className="group block relative bg-white/60 p-2 sm:p-4 rounded-2xl shadow-sm border border-stone-200/60 hover:border-amber-300 hover:shadow-md hover:bg-white/90 transition-all duration-300 overflow-hidden w-full"
    >
      <div className="flex items-center space-x-4 relative z-10">
        <div className="relative">
          {/* VÙNG AVATAR CHÍNH: Chỉ làm xám vùng này */}
          <div
            className={`h-14 w-14 sm:h-16 sm:w-16 rounded-full flex items-center justify-center text-xl font-bold text-white overflow-hidden shrink-0 shadow-lg ring-2 ring-white transition-transform duration-300 group-hover:scale-105
            ${
              isDeceased
                ? "bg-linear-to-br from-stone-300 to-stone-400" // Nền xám nhạt
                : person.gender === "male"
                  ? "bg-linear-to-br from-sky-400 to-sky-700"
                  : person.gender === "female"
                    ? "bg-linear-to-br from-rose-400 to-rose-700"
                    : "bg-linear-to-br from-stone-400 to-stone-600"
            }`}
          >
            {person.avatar_url ? (
              <Image
                unoptimized
                loading="lazy"
                decoding="async"
                src={person.avatar_url}
                alt={person.full_name}
                width={64}
                height={64}
                sizes="64px"
                // Thêm class grayscale để chuyển ảnh thật thành ảnh đen trắng
                className={`h-full w-full object-cover ${isDeceased ? "grayscale" : ""}`}
              />
            ) : (
              <DefaultAvatar gender={person.gender} />
            )}
          </div>

          {/* Icon Giới tính nhỏ ở góc */}
          <div
            className={`absolute bottom-0 right-0 size-5 rounded-full ring-2 ring-white shadow-sm flex items-center justify-center ${getGenderStyle(person.gender)}`}
          >
            {person.gender === "male" ? (
              <MaleIcon className="size-5" />
            ) : person.gender === "female" ? (
              <FemaleIcon className="size-5" />
            ) : null}
          </div>
        </div>

        <div className="flex-1 min-w-0">
          {/* TÊN: Ép luôn màu đen đậm (text-stone-900) */}
          <h3 className="text-base text-left sm:text-lg font-bold text-stone-900 group-hover:text-amber-700 transition-colors truncate mb-1.5">
            {person.full_name}
          </h3>

          {/* NĂM SINH/MẤT: Ép màu đen đậm (text-stone-800) và font-bold */}
          <p className="text-sm font-bold text-stone-800 truncate flex items-center gap-1.5">
            <svg
              className={`size-4 shrink-0 ${isDeceased ? "text-stone-500" : "text-stone-400"}`}
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"
              />
            </svg>
            <span className="truncate">
              {person.birth_year || "..."}
              {isDeceased &&
                ` → ${person.death_lunar_year || person.death_year || "..."}`}
            </span>
          </p>

          {/* CÁC TEM NHÃN (BADGES) */}
          {(isDeceased ||
            person.is_in_law ||
            person.birth_order != null ||
            person.generation != null) && (
            <div className="flex flex-wrap items-center gap-1.5 shrink-0 mt-2">
              {person.is_in_law && (
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] sm:text-[11px] font-bold uppercase tracking-widest shadow-xs border ${
                    isDeceased
                      ? "bg-stone-50 text-stone-600 border-stone-200/60" // Chuyển tem Dâu/Rể thành màu xám nếu đã mất
                      : person.gender === "male"
                        ? "bg-sky-50 text-sky-700 border-sky-200/60"
                        : person.gender === "female"
                          ? "bg-rose-50 text-rose-700 border-rose-200/60"
                          : "bg-stone-50 text-stone-700 border-stone-200/60"
                  }`}
                >
                  {person.gender === "male"
                    ? "Rể"
                    : person.gender === "female"
                      ? "Dâu"
                      : "Khách"}
                </span>
              )}
              {person.birth_order != null && (
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] sm:text-[11px] font-bold border uppercase tracking-widest shadow-xs ${isDeceased ? "bg-stone-50 text-stone-600 border-stone-200/60" : "bg-amber-50 text-amber-700 border-amber-200/60"}`}
                >
                  {person.birth_order === 1
                    ? "Con trưởng"
                    : `Con thứ ${person.birth_order}`}
                </span>
              )}
              {person.generation != null && (
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] sm:text-[11px] font-bold border uppercase tracking-widest shadow-xs ${isDeceased ? "bg-stone-50 text-stone-600 border-stone-200/60" : "bg-emerald-50 text-emerald-700 border-emerald-200/60"}`}
                >
                  Đời thứ {person.generation}
                </span>
              )}
              {isDeceased && (
                <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] sm:text-[11px] font-bold bg-stone-700 text-white uppercase tracking-widest shadow-xs">
                  Đã mất
                </span>
              )}
            </div>
          )}
        </div>
      </div>
    </button>
  );
}

export default React.memo(PersonCard);
