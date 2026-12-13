"use server";

import { CACHE_TAGS, FamilyCacheTag } from "@/utils/cache/familyCache";
import { getProfile } from "@/utils/supabase/queries";
import { revalidatePath, revalidateTag } from "next/cache";

const VALID_TAGS = new Set<string>(Object.values(CACHE_TAGS));

const RELATED_PATHS = [
  "/dashboard",
  "/dashboard/members",
  "/dashboard/events",
  "/dashboard/stats",
  "/dashboard/kinship",
  "/dashboard/lineage",
] as const;

export async function invalidateFamilyCache(
  tags: FamilyCacheTag[],
): Promise<{ ok: boolean; error?: string }> {
  const profile = await getProfile();
  if (!profile?.is_active) {
    return { ok: false, error: "Unauthorized" };
  }

  const validTags = Array.from(new Set(tags)).filter((tag): tag is FamilyCacheTag =>
    VALID_TAGS.has(tag),
  );

  if (validTags.length === 0) {
    return { ok: true };
  }

  const requiresEditorOrAdmin = validTags.some(
    (tag) => tag !== CACHE_TAGS.EVENTS,
  );
  if (
    requiresEditorOrAdmin &&
    profile.role !== "admin" &&
    profile.role !== "editor"
  ) {
    return { ok: false, error: "Forbidden" };
  }

  for (const tag of validTags) {
    revalidateTag(tag, { expire: 0 });
  }

  for (const path of RELATED_PATHS) {
    revalidatePath(path);
  }

  return { ok: true };
}
