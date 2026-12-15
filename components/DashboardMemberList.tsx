"use client";

import PersonCard from "@/components/PersonCard";
import { Person, Relationship } from "@/types";
import { ArrowUpDown, Filter, Plus, Search } from "lucide-react";
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { useDashboardActions } from "./DashboardContext";

const INITIAL_VISIBLE_GENERATIONS = 3;
const GENERATION_BATCH_SIZE = 2;
const INITIAL_VISIBLE_FLAT = 60;
const FLAT_BATCH_SIZE = 60;

interface FamilyGroupRenderData {
  key: string;
  label: string | null;
  coupleGroups: Person[][];
}

interface GenerationSectionData {
  gen: number;
  families: FamilyGroupRenderData[];
  totalFamilies: number;
}

export default function DashboardMemberList({
  initialPersons,
  relationships = [],
  canEdit = false,
}: {
  initialPersons: Person[];
  relationships?: Relationship[];
  canEdit?: boolean;
}) {
  const { setShowCreateMember } = useDashboardActions();
  const [searchTerm, setSearchTerm] = useState("");
  const deferredSearchTerm = useDeferredValue(searchTerm);
  const [sortOption, setSortOption] = useState("generation_asc");
  const [filterOption, setFilterOption] = useState("all");

  const sentinelRef = useRef<HTMLDivElement>(null);

  const personMap = useMemo(() => {
    const map = new Map<string, Person>();
    for (const p of initialPersons) {
      map.set(p.id, p);
    }
    return map;
  }, [initialPersons]);

  const filteredPersons = useMemo(() => {
    const query = deferredSearchTerm.trim().toLowerCase();
    return initialPersons.filter((person) => {
      const matchesSearch =
        !query || (person.full_name || "").toLowerCase().includes(query);

      let matchesFilter = true;
      switch (filterOption) {
        case "male":
          matchesFilter = person.gender === "male";
          break;
        case "female":
          matchesFilter = person.gender === "female";
          break;
        case "in_law_female":
          matchesFilter = person.gender === "female" && person.is_in_law;
          break;
        case "in_law_male":
          matchesFilter = person.gender === "male" && person.is_in_law;
          break;
        case "deceased":
          matchesFilter = person.is_deceased;
          break;
        case "first_child":
          matchesFilter = person.birth_order === 1;
          break;
        case "all":
        default:
          matchesFilter = true;
          break;
      }

      return matchesSearch && matchesFilter;
    });
  }, [initialPersons, deferredSearchTerm, filterOption]);

  const { parentsOf, spousesOf } = useMemo(() => {
    const pOf = new Map<string, string[]>();
    const sOf = new Map<string, string[]>();

    relationships?.forEach((rel) => {
      if (rel.type === "biological_child" || rel.type === "adopted_child") {
        const parentId = rel.person_a;
        const childId = rel.person_b;
        if (!pOf.has(childId)) pOf.set(childId, []);
        pOf.get(childId)!.push(parentId);
      } else if (rel.type === "marriage") {
        const p1 = rel.person_a;
        const p2 = rel.person_b;
        if (!sOf.has(p1)) sOf.set(p1, []);
        if (!sOf.has(p2)) sOf.set(p2, []);
        sOf.get(p1)!.push(p2);
        sOf.get(p2)!.push(p1);
      }
    });

    return { parentsOf: pOf, spousesOf: sOf };
  }, [relationships]);

  const isGenerationSort = sortOption.includes("generation");

  const sortedFlatPersons = useMemo(() => {
    if (isGenerationSort) return [] as Person[];

    return [...filteredPersons].sort((a, b) => {
      switch (sortOption) {
        case "birth_asc":
          return (a.birth_year || 9999) - (b.birth_year || 9999);
        case "birth_desc":
          return (b.birth_year || 0) - (a.birth_year || 0);
        case "name_asc":
          return (a.full_name || "").localeCompare(b.full_name || "", "vi");
        case "name_desc":
          return (b.full_name || "").localeCompare(a.full_name || "", "vi");
        case "updated_desc":
          return (
            new Date(b.updated_at || 0).getTime() -
            new Date(a.updated_at || 0).getTime()
          );
        case "updated_asc":
          return (
            new Date(a.updated_at || 0).getTime() -
            new Date(b.updated_at || 0).getTime()
          );
        default:
          return 0;
      }
    });
  }, [filteredPersons, sortOption, isGenerationSort]);

  const generationSections = useMemo<GenerationSectionData[]>(() => {
    if (!isGenerationSort || filteredPersons.length === 0) return [];

    // 1. Determine "Family Groups"
    const getGroupId = (personId: string) => {
      const parents = parentsOf.get(personId) || [];
      if (parents.length > 0) {
        return "parents_" + [...parents].sort().join("_");
      }

      const spouses = spousesOf.get(personId) || [];
      if (spouses.length > 0) {
        const allPartners = [personId, ...spouses].sort();
        for (const p of allPartners) {
          const pt = parentsOf.get(p);
          if (pt && pt.length > 0) {
            return "parents_" + [...pt].sort().join("_");
          }
        }
        return "spouses_" + allPartners[0];
      }

      return "individual_" + personId;
    };

    const families = new Map<string, Person[]>();
    for (const p of filteredPersons) {
      const groupId = getGroupId(p.id);
      if (!families.has(groupId)) families.set(groupId, []);
      families.get(groupId)!.push(p);
    }

    const getFamilyScore = (members: Person[]) => {
      const coreMember = members.find((m) => !m.is_in_law) || members[0];
      const parents = parentsOf.get(coreMember.id) || [];
      let parentBirthOrder = 999;
      if (parents.length > 0) {
        const p1 = personMap.get(parents[0]);
        if (p1) parentBirthOrder = p1.birth_order || 999;
      }

      return {
        parentBirthOrder,
        ownBirthOrder: coreMember.birth_order || 999,
        birthYear: coreMember.birth_year || 9999,
      };
    };

    const sortedGroups = Array.from(families.entries()).sort((a, b) => {
      const scoreA = getFamilyScore(a[1]);
      const scoreB = getFamilyScore(b[1]);

      if (scoreA.parentBirthOrder !== scoreB.parentBirthOrder) {
        return scoreA.parentBirthOrder - scoreB.parentBirthOrder;
      }
      if (scoreA.ownBirthOrder !== scoreB.ownBirthOrder) {
        return scoreA.ownBirthOrder - scoreB.ownBirthOrder;
      }
      return scoreA.birthYear - scoreB.birthYear;
    });

    const finalSorted: Array<Person & { _familyId?: string }> = [];
    for (const [groupId, members] of sortedGroups) {
      const membersSet = new Set(members.map((m) => m.id));
      const getBloodlineRef = (p: Person) => {
        if (!p.is_in_law) return p;
        const spIds = spousesOf.get(p.id) || [];
        for (const spId of spIds) {
          if (membersSet.has(spId)) {
            const spObj = personMap.get(spId);
            if (spObj && !spObj.is_in_law) return spObj;
          }
        }
        return p;
      };

      members.sort((a, b) => {
        const refA = getBloodlineRef(a);
        const refB = getBloodlineRef(b);

        if (refA.id !== refB.id) {
          if ((refA.birth_order || 999) !== (refB.birth_order || 999)) {
            return (refA.birth_order || 999) - (refB.birth_order || 999);
          }
          return (refA.birth_year || 9999) - (refB.birth_year || 9999);
        }

        if (a.is_in_law !== b.is_in_law) {
          return a.is_in_law ? 1 : -1;
        }

        return (a.birth_year || 9999) - (b.birth_year || 9999);
      });

      for (const m of members) {
        finalSorted.push({ ...m, _familyId: groupId });
      }
    }

    // Group by generation
    const byGeneration = new Map<
      number,
      Array<Person & { _familyId?: string }>
    >();
    for (const person of finalSorted) {
      const gen = person.generation || 0;
      if (!byGeneration.has(gen)) byGeneration.set(gen, []);
      byGeneration.get(gen)!.push(person);
    }

    const sortedGens = Array.from(byGeneration.entries()).sort(
      ([genA], [genB]) => {
        if (genA === 0 && genB === 0) return 0;
        if (genA === 0) return 1;
        if (genB === 0) return -1;
        return sortOption === "generation_desc" ? genB - genA : genA - genB;
      },
    );

    return sortedGens.map(([gen, genPersons]) => {
      const familiesMap = new Map<string, Person[]>();
      for (const p of genPersons) {
        const fid = (p as Person & { _familyId?: string })._familyId || "unknown";
        if (!familiesMap.has(fid)) familiesMap.set(fid, []);
        familiesMap.get(fid)!.push(p);
      }

      const familyEntries = Array.from(familiesMap.entries());
      const renderedFamilies: FamilyGroupRenderData[] = familyEntries.map(
        ([fid, famPersons], idx) => {
          const firstBloodline =
            famPersons.find((p) => !p.is_in_law) || famPersons[0];
          const parentIds = parentsOf.get(firstBloodline.id) || [];
          const parentNames = parentIds
            .map((id) => personMap.get(id)?.full_name)
            .filter(Boolean)
            .join(" & ");

          const label = parentNames
            ? `Con của: ${parentNames}`
            : familyEntries.length > 1
              ? `Gia đình ${idx + 1}`
              : null;

          // Build O(1) lookup within famPersons
          const famPersonById = new Map<string, Person>(
            famPersons.map((m) => [m.id, m]),
          );
          const coupleGroups: Person[][] = [];
          const placed = new Set<string>();

          for (const p of famPersons) {
            if (placed.has(p.id)) continue;
            const group = [p];
            placed.add(p.id);

            const queue = [p.id];
            while (queue.length > 0) {
              const curr = queue.shift()!;
              const spIds = spousesOf.get(curr) || [];
              for (const spId of spIds) {
                if (!placed.has(spId)) {
                  const spObj = famPersonById.get(spId);
                  if (spObj) {
                    group.push(spObj);
                    placed.add(spId);
                    queue.push(spId);
                  }
                }
              }
            }

            group.sort((a, b) => {
              if (a.is_in_law !== b.is_in_law) return a.is_in_law ? 1 : -1;
              return (a.birth_year || 9999) - (b.birth_year || 9999);
            });

            coupleGroups.push(group);
          }

          return {
            key: `${gen}-${fid}-${idx}`,
            label,
            coupleGroups,
          };
        },
      );

      return {
        gen,
        families: renderedFamilies,
        totalFamilies: renderedFamilies.length,
      };
    });
  }, [
    isGenerationSort,
    filteredPersons,
    parentsOf,
    spousesOf,
    personMap,
    sortOption,
  ]);

  // Progressive rendering limits (automatically reset when filter/search/sort changes)
  const listResetKey = `${deferredSearchTerm}|${filterOption}|${sortOption}|${initialPersons.length}`;

  const [genLimitState, setGenLimitState] = useState({
    key: listResetKey,
    limit: INITIAL_VISIBLE_GENERATIONS,
  });
  const visibleGenCount =
    genLimitState.key === listResetKey
      ? genLimitState.limit
      : INITIAL_VISIBLE_GENERATIONS;

  const [flatLimitState, setFlatLimitState] = useState({
    key: listResetKey,
    limit: INITIAL_VISIBLE_FLAT,
  });
  const visibleFlatCount =
    flatLimitState.key === listResetKey
      ? flatLimitState.limit
      : INITIAL_VISIBLE_FLAT;

  const hasMoreItems = isGenerationSort
    ? visibleGenCount < generationSections.length
    : visibleFlatCount < sortedFlatPersons.length;

  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel || !hasMoreItems) return;
    if (typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          if (isGenerationSort) {
            setGenLimitState((prev) => {
              const curr =
                prev.key === listResetKey
                  ? prev.limit
                  : INITIAL_VISIBLE_GENERATIONS;
              return {
                key: listResetKey,
                limit: Math.min(
                  curr + GENERATION_BATCH_SIZE,
                  generationSections.length,
                ),
              };
            });
          } else {
            setFlatLimitState((prev) => {
              const curr =
                prev.key === listResetKey ? prev.limit : INITIAL_VISIBLE_FLAT;
              return {
                key: listResetKey,
                limit: Math.min(
                  curr + FLAT_BATCH_SIZE,
                  sortedFlatPersons.length,
                ),
              };
            });
          }
        }
      },
      { rootMargin: "320px 0px" },
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [
    hasMoreItems,
    isGenerationSort,
    listResetKey,
    generationSections.length,
    sortedFlatPersons.length,
  ]);

  const visibleSections = isGenerationSort
    ? generationSections.slice(0, visibleGenCount)
    : [];
  const visibleFlatPersons = !isGenerationSort
    ? sortedFlatPersons.slice(0, visibleFlatCount)
    : [];

  return (
    <>
      <div className="mb-8 relative">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white/60 backdrop-blur-xl p-4 sm:p-5 rounded-2xl shadow-sm border border-stone-200/60 transition-all duration-300 relative z-10 w-full">
          <div className="flex flex-col sm:flex-row gap-4 w-full sm:w-auto flex-1">
            <div className="relative flex-1 max-w-sm group">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-stone-400 group-focus-within:text-amber-500 transition-colors" />
              <input
                type="text"
                placeholder="Tìm kiếm thành viên..."
                className="bg-white/90 text-stone-900 w-full pl-10 pr-4 py-2.5 rounded-xl border border-stone-200/80 shadow-sm placeholder-stone-400 focus:outline-none focus:border-amber-400 focus:ring-2 focus:ring-amber-500/20 transition-all"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
            <div className="flex flex-col sm:flex-row gap-2 sm:gap-3 w-full sm:w-auto items-center">
              <div className="relative w-full sm:w-auto">
                <Filter className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-stone-400 pointer-events-none" />
                <select
                  className="appearance-none bg-white/90 text-stone-700 w-full sm:w-40 pl-9 pr-8 py-2.5 rounded-xl border border-stone-200/80 shadow-sm focus:outline-none focus:border-amber-400 focus:ring-2 focus:ring-amber-500/20 hover:border-amber-300 font-medium text-sm transition-all focus:bg-white"
                  value={filterOption}
                  onChange={(e) => setFilterOption(e.target.value)}
                >
                  <option value="all">Tất cả</option>
                  <option value="male">Nam</option>
                  <option value="female">Nữ</option>
                  <option value="in_law_female">Dâu</option>
                  <option value="in_law_male">Rể</option>
                  <option value="deceased">Đã mất</option>
                  <option value="first_child">Con trưởng</option>
                </select>
                <div className="absolute inset-y-0 right-0 flex items-center px-2 pointer-events-none">
                  <svg
                    className="size-4 text-stone-400"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="2"
                      d="M19 9l-7 7-7-7"
                    ></path>
                  </svg>
                </div>
              </div>

              <div className="relative w-full sm:w-auto">
                <ArrowUpDown className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-stone-400 pointer-events-none" />
                <select
                  className="appearance-none bg-white/90 text-stone-700 w-full sm:w-52 pl-9 pr-8 py-2.5 rounded-xl border border-stone-200/80 shadow-sm focus:outline-none focus:border-amber-400 focus:ring-2 focus:ring-amber-500/20 hover:border-amber-300 font-medium text-sm transition-all focus:bg-white"
                  value={sortOption}
                  onChange={(e) => setSortOption(e.target.value)}
                >
                  <option value="birth_asc">Năm sinh (Tăng dần)</option>
                  <option value="birth_desc">Năm sinh (Giảm dần)</option>
                  <option value="name_asc">Tên (A-Z)</option>
                  <option value="name_desc">Tên (Z-A)</option>
                  <option value="updated_desc">Cập nhật (Mới nhất)</option>
                  <option value="updated_asc">Cập nhật (Cũ nhất)</option>
                  <option value="generation_asc">Theo thế hệ (Tăng dần)</option>
                  <option value="generation_desc">
                    Theo thế hệ (Giảm dần)
                  </option>
                </select>
                <div className="absolute inset-y-0 right-0 flex items-center px-2 pointer-events-none">
                  <svg
                    className="size-4 text-stone-400"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="2"
                      d="M19 9l-7 7-7-7"
                    ></path>
                  </svg>
                </div>
              </div>
            </div>
          </div>
          {canEdit && (
            <button
              onClick={() => setShowCreateMember(true)}
              className="btn-primary"
            >
              <Plus className="size-4" strokeWidth={2.5} />
              Thêm thành viên
            </button>
          )}
        </div>
      </div>

      {filteredPersons.length > 0 ? (
        <>
          {isGenerationSort ? (
            <div className="space-y-12">
              {visibleSections.map((section) => (
                <div key={section.gen} className="space-y-6">
                  <div className="flex items-center gap-3">
                    <div className="h-px flex-1 bg-stone-200"></div>
                    <h3 className="text-lg font-serif font-bold text-amber-800 bg-amber-50 px-4 py-1.5 rounded-full border border-amber-200/50 shadow-sm">
                      {section.gen === 0
                        ? "Chưa xác định đời"
                        : `Đời thứ ${section.gen}`}
                    </h3>
                    <div className="h-px flex-1 bg-stone-200"></div>
                  </div>
                  <div className="space-y-8">
                    {section.families.map((fam) => (
                      <div
                        key={fam.key}
                        className="pt-4 pb-1 px-0.5 [content-visibility:auto] [contain-intrinsic-size:1px_180px]"
                      >
                        <div className="relative bg-white border border-stone-300 rounded-[2.5rem] p-5 sm:p-8 shadow-sm">
                          {fam.label && (
                            <div
                              title={fam.label}
                              className="absolute -top-3 left-6 sm:left-8 max-w-[calc(100%-3rem)] truncate px-3 py-0.5 bg-stone-100 text-xs font-bold text-stone-600 uppercase tracking-widest border border-stone-300 rounded-full shadow-sm z-20"
                            >
                              {fam.label}
                            </div>
                          )}
                        <div
                          className={`grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-10 ${section.totalFamilies > 1 ? "pt-2" : ""}`}
                        >
                          {fam.coupleGroups.map((group, gIdx) => {
                            const isCouple = group.length > 1;
                            const colSpanClass =
                              group.length === 2
                                ? "md:col-span-2"
                                : group.length >= 3
                                  ? "md:col-span-2 lg:col-span-3"
                                  : "col-span-1";
                            const innerGridClass =
                              group.length === 2
                                ? "md:grid-cols-2"
                                : group.length >= 3
                                  ? "md:grid-cols-2 lg:grid-cols-3"
                                  : "grid-cols-1";

                            return (
                              <div
                                key={gIdx}
                                className={`relative ${colSpanClass}`}
                              >
                                {isCouple && (
                                  <>
                                    {/* Desktop & Tablet background */}
                                    <div className="hidden sm:block absolute -inset-3 lg:-inset-4 bg-amber-50/70 border border-amber-200/80 rounded-4xl shadow-[0_2px_8px_-4px_rgba(0,0,0,0.05)] z-0"></div>
                                    {/* Mobile background */}
                                    <div className="sm:hidden absolute -inset-2 bg-amber-50/70 border border-amber-200/80 rounded-3xl shadow-[0_2px_8px_-4px_rgba(0,0,0,0.05)] z-0"></div>
                                  </>
                                )}
                                <div
                                  className={`relative z-10 grid grid-cols-1 ${innerGridClass} gap-y-6 lg:gap-x-6 h-full`}
                                >
                                  {group.map((person, pIdx) => (
                                    <div
                                      key={person.id}
                                      className="relative h-full flex flex-col"
                                    >
                                      <PersonCard person={person} />
                                      {/* Visual link between spouses (desktop >= md) */}
                                      {isCouple && pIdx < group.length - 1 && (
                                        <div className="hidden md:block absolute top-[50%] -right-3 w-6 h-0.5 bg-amber-300 z-10 translate-x-1/2"></div>
                                      )}
                                      {/* Visual link between spouses (mobile < md) */}
                                      {isCouple && pIdx < group.length - 1 && (
                                        <div className="md:hidden absolute -bottom-6 left-1/2 w-0.5 h-6 bg-amber-300 z-10 -translate-x-1/2"></div>
                                      )}
                                    </div>
                                  ))}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {visibleFlatPersons.map((person) => (
                <PersonCard key={person.id} person={person} />
              ))}
            </div>
          )}

          {hasMoreItems && (
            <div
              ref={sentinelRef}
              className="mt-8 flex flex-col items-center justify-center gap-3 py-4"
            >
              <button
                type="button"
                onClick={() => {
                  if (isGenerationSort) {
                    setGenLimitState({
                      key: listResetKey,
                      limit: generationSections.length,
                    });
                  } else {
                    setFlatLimitState({
                      key: listResetKey,
                      limit: sortedFlatPersons.length,
                    });
                  }
                }}
                className="px-5 py-2 rounded-full bg-white hover:bg-amber-50 text-stone-700 hover:text-amber-800 border border-stone-200/80 hover:border-amber-300 text-sm font-semibold shadow-sm transition-colors"
              >
                {isGenerationSort
                  ? `Hiển thị tất cả (còn ${generationSections.length - visibleGenCount} đời)`
                  : `Hiển thị tất cả (còn ${sortedFlatPersons.length - visibleFlatCount} thành viên)`}
              </button>
            </div>
          )}
        </>
      ) : (
        <div className="text-center py-12 text-stone-400 italic">
          {initialPersons.length > 0
            ? "Không tìm thấy thành viên phù hợp."
            : "Chưa có thành viên nào. Hãy thêm thành viên đầu tiên."}
        </div>
      )}
    </>
  );
}
