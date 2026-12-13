import { Profile } from "@/types";
import { createClient } from "@/utils/supabase/server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";

// Hàm này được cache lại để đảm bảo chỉ tạo 1 Supabase Client duy nhất cho mỗi request
export const getSupabase = cache(async () => {
  const cookieStore = await cookies();
  return createClient(cookieStore);
});

export const getUser = cache(async () => {
  const supabase = await getSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return user;
});

const getProfileById = cache(async (id: string) => {
  const supabase = await getSupabase();
  const { data: profile, error } = await supabase
    .from("profiles")
    .select("id, role, is_active, created_at, updated_at")
    .eq("id", id)
    .single();

  if (error && (error.code === "PGRST205" || error.code === "42P01")) {
    redirect("/setup");
  }

  return profile as Profile | null;
});

export const getProfile = cache(async (userId?: string) => {
  let id = userId;
  if (!id) {
    const user = await getUser();
    if (!user) return null;
    id = user.id;
  }

  return getProfileById(id);
});

export const getIsAdmin = cache(async () => {
  const profile = await getProfile();
  return profile?.role === "admin";
});
