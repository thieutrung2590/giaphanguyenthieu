import { getCachedFamilyTreePayload } from "@/utils/cache/familyCache";
import { getProfile, getUser } from "@/utils/supabase/queries";
import { NextRequest, NextResponse } from "next/server";

function normalizeEtag(raw: string): string {
  return raw
    .trim()
    .replace(/^W\//i, "")
    .replace(/^"+|"+$/g, "");
}

function matchesIfNoneMatch(headerValue: string | null, etag: string): boolean {
  if (!headerValue) return false;
  if (headerValue.trim() === "*") return true;

  const normalizedTarget = normalizeEtag(etag);
  return headerValue
    .split(",")
    .map(normalizeEtag)
    .some((candidate) => candidate === normalizedTarget);
}

export async function GET(request: NextRequest) {
  try {
    const user = await getUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const profile = await getProfile(user.id);
    if (!profile?.is_active) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const payload = await getCachedFamilyTreePayload();
    const formattedEtag = `"${payload.etag}"`;

    const ifNoneMatch = request.headers.get("if-none-match");
    if (matchesIfNoneMatch(ifNoneMatch, payload.etag)) {
      return new NextResponse(null, {
        status: 304,
        headers: {
          ETag: formattedEtag,
          "Cache-Control": "private, no-cache",
        },
      });
    }

    return NextResponse.json(payload, {
      headers: {
        ETag: formattedEtag,
        "Cache-Control": "private, no-cache",
      },
    });
  } catch (error) {
    console.error("Error in GET /api/family-data:", error);
    return NextResponse.json(
      { error: "Không thể tải dữ liệu gia phả." },
      { status: 500 },
    );
  }
}
