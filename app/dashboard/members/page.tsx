import MembersPageClientShell from "@/components/MembersPageClientShell";
import { ViewMode } from "@/components/ViewToggle";
import { getProfile } from "@/utils/supabase/queries";

interface PageProps {
  searchParams: Promise<{ view?: string; rootId?: string; branch?: string }>;
}

export default async function FamilyTreePage({ searchParams }: PageProps) {
  const [{ rootId, view, branch }, profile] = await Promise.all([
    searchParams,
    getProfile(),
  ]);

  const parsedBranch = branch ? parseInt(branch, 10) : null;
  const initialBranch =
    parsedBranch !== null && !Number.isNaN(parsedBranch) ? parsedBranch : null;
  const canEdit = profile?.role === "admin" || profile?.role === "editor";

  return (
    <MembersPageClientShell
      canEdit={canEdit}
      initialView={view as ViewMode | undefined}
      initialRootId={rootId ?? null}
      initialBranch={initialBranch}
    />
  );
}
