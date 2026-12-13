"use server";

import { getBranchConfigs, saveBranchConfigs } from "@/app/actions/branch";
import { CACHE_TAGS } from "@/utils/cache/familyCache";
import { getProfile, getSupabase } from "@/utils/supabase/queries";
import { revalidatePath, revalidateTag } from "next/cache";

export async function deleteMemberProfile(memberId: string) {
  const profile = await getProfile();
  const supabase = await getSupabase();

  if (profile?.role !== "admin" && profile?.role !== "editor") {
    return {
      error: "Từ chối truy cập. Chỉ Admin hoặc Editor mới có quyền xoá hồ sơ.",
    };
  }

  // 2. Check for existing relationships
  const { data: relationships, error: relationshipError } = await supabase
    .from("relationships")
    .select("id")
    .or(`person_a.eq.${memberId},person_b.eq.${memberId}`)
    .limit(1);

  if (relationshipError) {
    console.error("Error checking relationships:", relationshipError);
    return { error: "Lỗi kiểm tra mối quan hệ gia đình." };
  }

  if (relationships && relationships.length > 0) {
    return {
      error:
        "Không thể xoá. Vui lòng xoá hết các mối quan hệ gia đình của người này trước.",
    };
  }

  // 3. Clear branch head if this member is a head of any branch
  try {
    const branches = await getBranchConfigs();
    const updatedBranches = branches.map((b) =>
      b.headId === memberId ? { ...b, headId: null } : b,
    );
    const hasChanged = updatedBranches.some(
      (b, idx) => b.headId !== branches[idx].headId,
    );
    if (hasChanged) {
      await saveBranchConfigs(updatedBranches);
    }
  } catch (branchErr) {
    console.error("Error clearing branch head on member delete:", branchErr);
  }

  // 4. Delete the member
  const { error: deleteError } = await supabase
    .from("persons")
    .delete()
    .eq("id", memberId);

  if (deleteError) {
    console.error("Error deleting person:", deleteError);
    return { error: "Đã xảy ra lỗi khi xoá hồ sơ." };
  }

  // 5. Revalidate and return success
  revalidateTag(CACHE_TAGS.PERSONS, { expire: 0 });
  revalidateTag(CACHE_TAGS.RELATIONSHIPS, { expire: 0 });
  revalidateTag(CACHE_TAGS.BRANCHES, { expire: 0 });
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/members");
  revalidatePath("/dashboard/events");
  revalidatePath("/dashboard/stats");
  revalidatePath("/dashboard/kinship");
  revalidatePath("/dashboard/lineage");
  return { success: true };
}
