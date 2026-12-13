import { Person, Relationship } from "@/types";

export interface SpouseData {
  person: Person;
  note?: string | null;
}

export interface AdjacencyLists {
  spousesByPersonId: Map<string, SpouseData[]>;
  childrenByPersonId: Map<string, Person[]>;
}

export interface TreeFilterOptions {
  hideDaughtersInLaw: boolean;
  hideSonsInLaw: boolean;
  hideDaughters: boolean;
  hideSons: boolean;
  hideMales: boolean;
  hideFemales: boolean;
}

export interface HiddenBranchStats {
  hiddenSpousesCount: number;
  hiddenDaughtersCount: number;
  totalHiddenCount: number;
}

export interface InteractiveTreeOptions {
  maleOnlyMode: boolean;
  isDirectExpanded: boolean;
  isRevealedLeaf?: boolean;
}

/**
 * Xây dựng danh sách kề (adjacency lists) cho vợ/chồng và con cái từ dữ liệu thô.
 * Giúp tối ưu truy vấn từ O(N) xuống O(1).
 */
export function buildAdjacencyLists(
  relationships: Relationship[],
  personsMap: Map<string, Person>,
): AdjacencyLists {
  const spouses = new Map<string, SpouseData[]>();
  const children = new Map<string, Person[]>();

  relationships.forEach((r) => {
    if (r.type === "marriage") {
      if (!spouses.has(r.person_a)) spouses.set(r.person_a, []);
      if (!spouses.has(r.person_b)) spouses.set(r.person_b, []);

      const pB = personsMap.get(r.person_b);
      if (pB) spouses.get(r.person_a)!.push({ person: pB, note: r.note });

      const pA = personsMap.get(r.person_a);
      if (pA) spouses.get(r.person_b)!.push({ person: pA, note: r.note });
    } else if (r.type === "biological_child" || r.type === "adopted_child") {
      if (!children.has(r.person_a)) children.set(r.person_a, []);
      const child = personsMap.get(r.person_b);
      if (child) children.get(r.person_a)!.push(child);
    }
  });

  // Sắp xếp con cái theo thứ tự sinh hoặc năm sinh
  children.forEach((childArray) => {
    childArray.sort((a, b) => {
      const aOrder = a.birth_order ?? Infinity;
      const bOrder = b.birth_order ?? Infinity;
      if (aOrder !== bOrder) return aOrder - bOrder;
      const aYear = a.birth_year ?? Infinity;
      const bYear = b.birth_year ?? Infinity;
      return aYear - bYear;
    });
  });

  return { spousesByPersonId: spouses, childrenByPersonId: children };
}

/**
 * Lấy dữ liệu của một node trong cây (vợ chồng, con cái) đã qua bộ lọc.
 */
export function getFilteredTreeData(
  personId: string,
  personsMap: Map<string, Person>,
  adj: AdjacencyLists,
  filters: TreeFilterOptions,
) {
  const {
    hideDaughtersInLaw,
    hideSonsInLaw,
    hideDaughters,
    hideSons,
    hideMales,
    hideFemales,
  } = filters;

  let spousesList = adj.spousesByPersonId.get(personId) || [];
  spousesList = spousesList.filter((s) => {
    if (hideDaughtersInLaw && s.person.gender === "female") return false;
    if (hideSonsInLaw && s.person.gender === "male") return false;
    if (hideMales && s.person.gender === "male") return false;
    if (hideFemales && s.person.gender === "female") return false;
    return true;
  });

  let childrenList = adj.childrenByPersonId.get(personId) || [];
  childrenList = childrenList.filter((c) => {
    if (hideDaughters && c.gender === "female") return false;
    if (hideSons && c.gender === "male") return false;
    if (hideMales && c.gender === "male") return false;
    if (hideFemales && c.gender === "female") return false;
    return true;
  });

  return {
    person: personsMap.get(personId)!,
    spouses: spousesList,
    children: childrenList,
  };
}

/**
 * Lấy dữ liệu node cho chế độ tương tác Trục Nam / Bung 1 cấp (vợ & con trực tiếp).
 * - Nếu tắt chế độ chỉ Nam (`!maleOnlyMode`): trả về đầy đủ theo `filters`.
 * - Nếu node đang được bấm bung (`isDirectExpanded`): trả về đầy đủ vợ/chồng và tất cả con trực tiếp.
 * - Nếu là con gái vừa hiện ra nhờ cha đang bung (`isRevealedLeaf`): giữ làm lá, không bung chồng hay cháu ngoại.
 * - Mặc định trục Nam: ẩn vợ/chồng và chỉ giữ con trai trực tiếp.
 */
export function getInteractiveTreeData(
  personId: string,
  personsMap: Map<string, Person>,
  adj: AdjacencyLists,
  filters: TreeFilterOptions,
  options: InteractiveTreeOptions,
) {
  const data = getFilteredTreeData(personId, personsMap, adj, filters);
  if (!options.maleOnlyMode) {
    return data;
  }
  if (options.isDirectExpanded) {
    return data;
  }
  if (options.isRevealedLeaf) {
    return {
      person: data.person,
      spouses: [],
      children: [],
    };
  }
  return {
    person: data.person,
    spouses: [],
    children: data.children.filter((c) => c.gender === "male"),
  };
}

/**
 * Tính thống kê số thành viên trực tiếp bị ẩn tại mỗi node ở chế độ Trục Nam
 * (vợ/chồng trực tiếp và con không phải nam trực tiếp), độ phức tạp O(N).
 */
export function computeHiddenBranchStatsMap(
  roots: Person[],
  personsMap: Map<string, Person>,
  adj: AdjacencyLists,
  filters: TreeFilterOptions,
): Map<string, HiddenBranchStats> {
  const statsMap = new Map<string, HiddenBranchStats>();
  const allReachableNodes = new Set<string>();

  // Thu thập toàn bộ node có thể duyệt tới từ roots (theo cây đầy đủ đã qua filters)
  const collectQueue: string[] = roots.map((r) => r.id);
  while (collectQueue.length > 0) {
    const currId = collectQueue.shift()!;
    if (allReachableNodes.has(currId) || !personsMap.has(currId)) continue;
    allReachableNodes.add(currId);

    const directData = getFilteredTreeData(currId, personsMap, adj, filters);
    const hiddenSpousesCount = new Set(
      directData.spouses.map((s) => s.person.id),
    ).size;
    const hiddenDaughtersCount = directData.children.filter(
      (c) => c.gender !== "male",
    ).length;

    statsMap.set(currId, {
      hiddenSpousesCount,
      hiddenDaughtersCount,
      totalHiddenCount: hiddenSpousesCount + hiddenDaughtersCount,
    });

    for (const child of directData.children) {
      if (!allReachableNodes.has(child.id)) {
        collectQueue.push(child.id);
      }
    }
  }

  return statsMap;
}

/**
 * Lấy toàn bộ ID của các thành viên thuộc về một Cành (từ người đầu cành duyệt xuống con cháu và vợ/chồng)
 */
export function getBranchMemberIds(
  headId: string,
  adj: AdjacencyLists,
): Set<string> {
  const memberIds = new Set<string>();
  const queue: string[] = [headId];

  while (queue.length > 0) {
    const currentId = queue.shift()!;
    if (memberIds.has(currentId)) continue;
    memberIds.add(currentId);

    // Thêm vợ/chồng của thành viên này
    const spouses = adj.spousesByPersonId.get(currentId) || [];
    for (const s of spouses) {
      if (!memberIds.has(s.person.id)) {
        memberIds.add(s.person.id);
      }
    }

    // Thêm các con của thành viên này vào hàng đợi duyệt tiếp
    const children = adj.childrenByPersonId.get(currentId) || [];
    for (const c of children) {
      if (!memberIds.has(c.id)) {
        queue.push(c.id);
      }
    }
  }

  return memberIds;
}
