import {
  BranchConfig,
  Gender,
  Person,
  Relationship,
  RelationshipType,
} from "@/types";
import { CustomEventRecord } from "@/utils/eventHelpers";
import { CACHE_TAGS, type FamilyCacheTag } from "@/utils/cache/cacheTags";
import { getSupabase } from "@/utils/supabase/queries";
import { createClient as createSupabaseClient, SupabaseClient } from "@supabase/supabase-js";
import crypto from "crypto";
import { unstable_cache } from "next/cache";

export { CACHE_TAGS, type FamilyCacheTag };

export interface CompactPerson {
  id: string;
  full_name: string;
  gender: Gender;
  birth_year: number | null;
  death_year: number | null;
  death_lunar_year: number | null;
  avatar_url: string | null;
  is_deceased: boolean;
  is_in_law: boolean;
  birth_order: number | null;
  generation: number | null;
  updated_at: string;
}

export interface CompactRelationship {
  id: string;
  type: RelationshipType;
  person_a: string;
  person_b: string;
  note?: string | null;
}

export interface FamilyTreePayload {
  etag: string;
  updatedAt: string;
  persons: CompactPerson[];
  relationships: CompactRelationship[];
  branches: BranchConfig[];
  ancestralRootId: string | null;
}

const BRANCH_EVENT_NAME = "__CONFIG_BRANCHES__";
const BRANCH_IDS = [1, 2, 3, 4] as const;
const DEFAULT_BRANCH_NAMES: Record<number, string> = {
  1: "Cành 1",
  2: "Cành 2",
  3: "Cành 3",
  4: "Cành 4",
};

const CACHE_REVALIDATE_SECONDS = 300;

let cachedServiceRoleClient: SupabaseClient | null = null;

function hasServiceRoleConfig(): boolean {
  return Boolean(
    (process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL) &&
      process.env.SUPABASE_SERVICE_ROLE_KEY,
  );
}

/**
 * Tạo (hoặc tái sử dụng singleton) Supabase service-role client (không gắn cookie phiên)
 * để dùng trong `unstable_cache` khi biến môi trường `SUPABASE_SERVICE_ROLE_KEY` được cấu hình.
 */
function getServiceRoleClient(): SupabaseClient | null {
  if (cachedServiceRoleClient) {
    return cachedServiceRoleClient;
  }

  const supabaseUrl =
    process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceKey) {
    return null;
  }

  cachedServiceRoleClient = createSupabaseClient(supabaseUrl, serviceKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  return cachedServiceRoleClient;
}

function parseBranchConfigs(content?: string | null): BranchConfig[] {
  if (content) {
    try {
      const parsed = JSON.parse(content) as BranchConfig[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        const branchMap = new Map(parsed.map((b) => [b.id, b]));
        return BRANCH_IDS.map((i) => {
          const existing = branchMap.get(i);
          return {
            id: i,
            name: existing?.name || DEFAULT_BRANCH_NAMES[i] || `Cành ${i}`,
            headId: existing?.headId || null,
            description: existing?.description || "",
          };
        });
      }
    } catch (err) {
      console.error("Error parsing branch configs:", err);
    }
  }

  return BRANCH_IDS.map((i) => ({
    id: i,
    name: DEFAULT_BRANCH_NAMES[i] || `Cành ${i}`,
    headId: null,
  }));
}

function computeAncestralRootId(
  persons: CompactPerson[],
  relationships: CompactRelationship[],
): string | null {
  let ancestralRootId: string | null = null;
  const childIds = new Set(
    relationships
      .filter((r) => r.type === "biological_child" || r.type === "adopted_child")
      .map((r) => r.person_b),
  );

  const rootsFallback = persons.filter((p) => !childIds.has(p.id));
  if (rootsFallback.length > 0) {
    const bloodlineGen1 = rootsFallback.filter(
      (p) => p.generation === 1 && !p.is_in_law,
    );
    const anyGen1 = rootsFallback.filter((p) => p.generation === 1);
    const bloodlineRoots = rootsFallback.filter((p) => !p.is_in_law);

    const sortByBirthYear = (a: CompactPerson, b: CompactPerson) => {
      const ya = a.birth_year ?? Infinity;
      const yb = b.birth_year ?? Infinity;
      if (ya !== yb) return ya - yb;
      return (a.birth_order ?? 999) - (b.birth_order ?? 999);
    };

    if (bloodlineGen1.length > 0) {
      ancestralRootId = [...bloodlineGen1].sort(sortByBirthYear)[0].id;
    } else if (anyGen1.length > 0) {
      ancestralRootId = [...anyGen1].sort(sortByBirthYear)[0].id;
    } else if (bloodlineRoots.length > 0) {
      ancestralRootId = [...bloodlineRoots].sort(sortByBirthYear)[0].id;
    } else {
      ancestralRootId = [...rootsFallback].sort(sortByBirthYear)[0].id;
    }
  } else if (persons.length > 0) {
    ancestralRootId = persons[0].id;
  }

  return ancestralRootId;
}

async function fetchFamilyTreePayloadFromClient(
  supabase: SupabaseClient,
): Promise<FamilyTreePayload> {
  const [personsRes, relsRes, branchRes] = await Promise.all([
    supabase
      .from("persons")
      .select(
        "id, full_name, gender, birth_year, death_year, death_lunar_year, avatar_url, is_deceased, is_in_law, birth_order, generation, updated_at",
      )
      .order("birth_year", { ascending: true, nullsFirst: false }),
    supabase
      .from("relationships")
      .select("id, type, person_a, person_b, note"),
    supabase
      .from("custom_events")
      .select("content")
      .eq("name", BRANCH_EVENT_NAME)
      .maybeSingle(),
  ]);

  if (personsRes.error) {
    throw new Error(`Error fetching persons: ${personsRes.error.message}`);
  }
  if (relsRes.error) {
    throw new Error(`Error fetching relationships: ${relsRes.error.message}`);
  }

  const persons = (personsRes.data ?? []) as CompactPerson[];
  const relationships = (relsRes.data ?? []) as CompactRelationship[];
  const branches = parseBranchConfigs(branchRes.data?.content);
  const ancestralRootId = computeAncestralRootId(persons, relationships);

  let maxUpdatedAt = "";
  for (const p of persons) {
    if (p.updated_at && p.updated_at > maxUpdatedAt) {
      maxUpdatedAt = p.updated_at;
    }
  }

  const hashInput = JSON.stringify({
    persons,
    relationships,
    branches,
    ancestralRootId,
    countPersons: persons.length,
    countRels: relationships.length,
    maxUpdatedAt,
  });
  const etag = crypto
    .createHash("sha1")
    .update(hashInput)
    .digest("hex")
    .slice(0, 16);

  return {
    etag,
    updatedAt: maxUpdatedAt || new Date().toISOString(),
    persons,
    relationships,
    branches,
    ancestralRootId,
  };
}

const getCachedFamilyTreePayloadWithService = unstable_cache(
  async () => {
    const serviceClient = getServiceRoleClient();
    if (!serviceClient) {
      throw new Error("Missing SUPABASE_SERVICE_ROLE_KEY");
    }
    return fetchFamilyTreePayloadFromClient(serviceClient);
  },
  ["family-tree-payload-v1"],
  {
    tags: [
      CACHE_TAGS.PERSONS,
      CACHE_TAGS.RELATIONSHIPS,
      CACHE_TAGS.BRANCHES,
    ],
    revalidate: CACHE_REVALIDATE_SECONDS,
  },
);

export async function getCachedFamilyTreePayload(): Promise<FamilyTreePayload> {
  if (hasServiceRoleConfig()) {
    return getCachedFamilyTreePayloadWithService();
  }
  const supabase = await getSupabase();
  return fetchFamilyTreePayloadFromClient(supabase);
}

async function fetchBranchConfigsFromClient(
  supabase: SupabaseClient,
): Promise<BranchConfig[]> {
  try {
    const { data: configEvent } = await supabase
      .from("custom_events")
      .select("content")
      .eq("name", BRANCH_EVENT_NAME)
      .maybeSingle();

    return parseBranchConfigs(configEvent?.content);
  } catch (err) {
    console.error("Error reading branch configs:", err);
    return parseBranchConfigs(null);
  }
}

const getCachedBranchConfigsWithService = unstable_cache(
  async () => {
    const serviceClient = getServiceRoleClient();
    if (!serviceClient) {
      throw new Error("Missing SUPABASE_SERVICE_ROLE_KEY");
    }
    return fetchBranchConfigsFromClient(serviceClient);
  },
  ["family-branch-configs-v1"],
  {
    tags: [CACHE_TAGS.BRANCHES],
    revalidate: CACHE_REVALIDATE_SECONDS,
  },
);

export async function getCachedBranchConfigs(): Promise<BranchConfig[]> {
  if (hasServiceRoleConfig()) {
    return getCachedBranchConfigsWithService();
  }
  const supabase = await getSupabase();
  return fetchBranchConfigsFromClient(supabase);
}

export interface EventsPayloadPerson {
  id: string;
  full_name: string;
  birth_year: number | null;
  birth_month: number | null;
  birth_day: number | null;
  death_year: number | null;
  death_month: number | null;
  death_day: number | null;
  death_lunar_year: number | null;
  death_lunar_month: number | null;
  death_lunar_day: number | null;
  is_deceased: boolean;
}

export interface EventsPayload {
  persons: EventsPayloadPerson[];
  customEvents: CustomEventRecord[];
}

async function fetchEventsPayloadFromClient(
  supabase: SupabaseClient,
): Promise<EventsPayload> {
  const [personsRes, customEventsRes] = await Promise.all([
    supabase
      .from("persons")
      .select(
        "id, full_name, birth_year, birth_month, birth_day, death_year, death_month, death_day, death_lunar_year, death_lunar_month, death_lunar_day, is_deceased",
      ),
    supabase
      .from("custom_events")
      .select(
        "id, name, content, event_date, location, created_by, lunar_day, lunar_month, lunar_year, is_leap_month",
      )
      .neq("name", BRANCH_EVENT_NAME),
  ]);

  if (personsRes.error) {
    console.error("Lỗi tải dữ liệu persons:", personsRes.error.message);
  }
  if (customEventsRes.error) {
    console.error(
      "Lỗi tải dữ liệu custom_events:",
      customEventsRes.error.message,
    );
  }

  return {
    persons: (personsRes.data ?? []) as EventsPayloadPerson[],
    customEvents: (customEventsRes.data ?? []) as CustomEventRecord[],
  };
}

const getCachedEventsPayloadWithService = unstable_cache(
  async () => {
    const serviceClient = getServiceRoleClient();
    if (!serviceClient) {
      throw new Error("Missing SUPABASE_SERVICE_ROLE_KEY");
    }
    return fetchEventsPayloadFromClient(serviceClient);
  },
  ["family-events-payload-v1"],
  {
    tags: [CACHE_TAGS.PERSONS, CACHE_TAGS.EVENTS],
    revalidate: CACHE_REVALIDATE_SECONDS,
  },
);

export async function getCachedEventsPayload(): Promise<EventsPayload> {
  if (hasServiceRoleConfig()) {
    return getCachedEventsPayloadWithService();
  }
  const supabase = await getSupabase();
  return fetchEventsPayloadFromClient(supabase);
}

export interface StatsPayload {
  persons: Person[];
  relationships: Relationship[];
}

async function fetchStatsPayloadFromClient(
  supabase: SupabaseClient,
): Promise<StatsPayload> {
  const [personsRes, relsRes] = await Promise.all([
    supabase
      .from("persons")
      .select(
        "id, gender, birth_year, birth_month, birth_day, is_in_law, is_deceased, birth_order, generation",
      ),
    supabase.from("relationships").select("id, type, person_a, person_b"),
  ]);

  if (personsRes.error) {
    console.error("Error fetching stats persons:", personsRes.error.message);
  }
  if (relsRes.error) {
    console.error("Error fetching stats relationships:", relsRes.error.message);
  }

  const persons: Person[] = (personsRes.data ?? []).map((p) => ({
    id: p.id,
    full_name: "",
    gender: p.gender as Gender,
    birth_year: p.birth_year ?? null,
    birth_month: p.birth_month ?? null,
    birth_day: p.birth_day ?? null,
    death_year: null,
    death_month: null,
    death_day: null,
    avatar_url: null,
    note: null,
    created_at: "",
    updated_at: "",
    death_lunar_year: null,
    death_lunar_month: null,
    death_lunar_day: null,
    is_deceased: Boolean(p.is_deceased),
    is_in_law: Boolean(p.is_in_law),
    birth_order: p.birth_order ?? null,
    generation: p.generation ?? null,
    other_names: null,
  }));

  const relationships: Relationship[] = (relsRes.data ?? []).map((r) => ({
    id: r.id,
    type: r.type as RelationshipType,
    person_a: r.person_a,
    person_b: r.person_b,
    note: null,
    created_at: "",
    updated_at: "",
  }));

  return { persons, relationships };
}

const getCachedStatsPayloadWithService = unstable_cache(
  async () => {
    const serviceClient = getServiceRoleClient();
    if (!serviceClient) {
      throw new Error("Missing SUPABASE_SERVICE_ROLE_KEY");
    }
    return fetchStatsPayloadFromClient(serviceClient);
  },
  ["family-stats-payload-v1"],
  {
    tags: [CACHE_TAGS.PERSONS, CACHE_TAGS.RELATIONSHIPS],
    revalidate: CACHE_REVALIDATE_SECONDS,
  },
);

export async function getCachedStatsPayload(): Promise<StatsPayload> {
  if (hasServiceRoleConfig()) {
    return getCachedStatsPayloadWithService();
  }
  const supabase = await getSupabase();
  return fetchStatsPayloadFromClient(supabase);
}

export interface KinshipPersonNode {
  id: string;
  full_name: string;
  gender: Gender;
  birth_year: number | null;
  birth_order: number | null;
  generation: number | null;
  is_in_law: boolean;
  avatar_url: string | null;
}

export interface KinshipRelEdge {
  type: RelationshipType;
  person_a: string;
  person_b: string;
}

export interface KinshipPayload {
  persons: KinshipPersonNode[];
  relationships: KinshipRelEdge[];
}

async function fetchKinshipPayloadFromClient(
  supabase: SupabaseClient,
): Promise<KinshipPayload> {
  const [personsRes, relsRes] = await Promise.all([
    supabase
      .from("persons")
      .select(
        "id, full_name, gender, birth_year, birth_order, generation, is_in_law, avatar_url",
      )
      .order("birth_year", { ascending: true, nullsFirst: false }),
    supabase.from("relationships").select("type, person_a, person_b"),
  ]);

  if (personsRes.error) {
    console.error("Error fetching kinship persons:", personsRes.error.message);
  }
  if (relsRes.error) {
    console.error("Error fetching kinship relationships:", relsRes.error.message);
  }

  return {
    persons: (personsRes.data ?? []) as KinshipPersonNode[],
    relationships: (relsRes.data ?? []) as KinshipRelEdge[],
  };
}

const getCachedKinshipPayloadWithService = unstable_cache(
  async () => {
    const serviceClient = getServiceRoleClient();
    if (!serviceClient) {
      throw new Error("Missing SUPABASE_SERVICE_ROLE_KEY");
    }
    return fetchKinshipPayloadFromClient(serviceClient);
  },
  ["family-kinship-payload-v1"],
  {
    tags: [CACHE_TAGS.PERSONS, CACHE_TAGS.RELATIONSHIPS],
    revalidate: CACHE_REVALIDATE_SECONDS,
  },
);

export async function getCachedKinshipPayload(): Promise<KinshipPayload> {
  if (hasServiceRoleConfig()) {
    return getCachedKinshipPayloadWithService();
  }
  const supabase = await getSupabase();
  return fetchKinshipPayloadFromClient(supabase);
}

export interface HistoryListItem {
  id: string;
  title: string;
  content: string;
  event_date: string | null;
}

export interface HistoryListResult {
  histories: HistoryListItem[];
  error: { message: string } | null;
}

async function fetchHistoryListFromClient(
  supabase: SupabaseClient,
): Promise<HistoryListResult> {
  const { data, error } = await supabase
    .from("family_history")
    .select("id, title, content, event_date")
    .order("event_date", { ascending: false, nullsFirst: false });

  return {
    histories: (data ?? []) as HistoryListItem[],
    error: error ? { message: error.message } : null,
  };
}

const getCachedHistoryListWithService = unstable_cache(
  async () => {
    const serviceClient = getServiceRoleClient();
    if (!serviceClient) {
      throw new Error("Missing SUPABASE_SERVICE_ROLE_KEY");
    }
    return fetchHistoryListFromClient(serviceClient);
  },
  ["family-history-list-v1"],
  {
    tags: [CACHE_TAGS.HISTORY],
    revalidate: CACHE_REVALIDATE_SECONDS,
  },
);

export async function getCachedHistoryList(): Promise<HistoryListResult> {
  if (hasServiceRoleConfig()) {
    return getCachedHistoryListWithService();
  }
  const supabase = await getSupabase();
  return fetchHistoryListFromClient(supabase);
}

export interface DonationRecord {
  id: string;
  donor_name: string;
  amount: number;
  donation_date: string;
  note: string | null;
}

export interface ExpenseRecord {
  id: string;
  description: string;
  amount: number;
  expense_date: string;
  note: string | null;
}

export interface DonationsDataResult {
  donations: DonationRecord[];
  expenses: ExpenseRecord[];
}

async function fetchDonationsDataFromClient(
  supabase: SupabaseClient,
): Promise<DonationsDataResult> {
  const [{ data: donations }, { data: expenses }] = await Promise.all([
    supabase
      .from("donations")
      .select("id, donor_name, amount, donation_date, note")
      .order("donation_date", { ascending: false }),
    supabase
      .from("expenses")
      .select("id, description, amount, expense_date, note")
      .order("expense_date", { ascending: false }),
  ]);

  return {
    donations: (donations ?? []) as DonationRecord[],
    expenses: (expenses ?? []) as ExpenseRecord[],
  };
}

const getCachedDonationsDataWithService = unstable_cache(
  async () => {
    const serviceClient = getServiceRoleClient();
    if (!serviceClient) {
      throw new Error("Missing SUPABASE_SERVICE_ROLE_KEY");
    }
    return fetchDonationsDataFromClient(serviceClient);
  },
  ["family-donations-data-v1"],
  {
    tags: [CACHE_TAGS.DONATIONS],
    revalidate: CACHE_REVALIDATE_SECONDS,
  },
);

export async function getCachedDonationsData(): Promise<DonationsDataResult> {
  if (hasServiceRoleConfig()) {
    return getCachedDonationsDataWithService();
  }
  const supabase = await getSupabase();
  return fetchDonationsDataFromClient(supabase);
}

export interface PhotoRecord {
  id: string;
  title?: string;
  url: string;
  uploader_email?: string;
  created_at?: string;
}

export interface PhotosListResult {
  photos: PhotoRecord[];
  error: { message: string } | null;
}

async function fetchPhotosListFromClient(
  supabase: SupabaseClient,
): Promise<PhotosListResult> {
  const { data, error } = await supabase
    .from("photos")
    .select("id, title, url, uploader_email, created_at")
    .order("created_at", { ascending: false });

  return {
    photos: (data ?? []) as PhotoRecord[],
    error: error ? { message: error.message } : null,
  };
}

const getCachedPhotosListWithService = unstable_cache(
  async () => {
    const serviceClient = getServiceRoleClient();
    if (!serviceClient) {
      throw new Error("Missing SUPABASE_SERVICE_ROLE_KEY");
    }
    return fetchPhotosListFromClient(serviceClient);
  },
  ["family-photos-list-v1"],
  {
    tags: [CACHE_TAGS.PHOTOS],
    revalidate: CACHE_REVALIDATE_SECONDS,
  },
);

export async function getCachedPhotosList(): Promise<PhotosListResult> {
  if (hasServiceRoleConfig()) {
    return getCachedPhotosListWithService();
  }
  const supabase = await getSupabase();
  return fetchPhotosListFromClient(supabase);
}
