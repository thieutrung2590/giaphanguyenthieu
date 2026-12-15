"use client";

import AuthTransitionOverlay from "@/components/AuthTransitionOverlay";
import { prefetchFamilyDataInIdle } from "@/utils/cache/clientFamilyCache";
import { ArrowRight, Loader2 } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type MouseEvent } from "react";

type NavMode = "idle" | "login" | "dashboard";

function hasSupabaseSessionCookie(): boolean {
  if (typeof document === "undefined") return false;
  return document.cookie.split(";").some((c) => {
    const name = c.trim().split("=")[0];
    return name.startsWith("sb-") && name.includes("auth-token");
  });
}

export default function LandingLoginButton() {
  const router = useRouter();
  const pathname = usePathname();
  const [navState, setNavState] = useState<{
    mode: NavMode;
    originPath: string;
  }>({ mode: "idle", originPath: pathname });

  const activeMode: NavMode =
    navState.originPath === pathname ? navState.mode : "idle";
  const isNavigating = activeMode !== "idle";

  useEffect(() => {
    const handlePageShow = () => {
      setNavState((prev) =>
        prev.mode === "idle" ? prev : { mode: "idle", originPath: pathname },
      );
    };

    window.addEventListener("pageshow", handlePageShow);
    return () => window.removeEventListener("pageshow", handlePageShow);
  }, [pathname]);

  const handleClick = (e: MouseEvent<HTMLAnchorElement>) => {
    if (
      e.metaKey ||
      e.ctrlKey ||
      e.shiftKey ||
      e.altKey ||
      e.button !== 0
    ) {
      return;
    }

    e.preventDefault();
    if (isNavigating) return;

    if (hasSupabaseSessionCookie()) {
      setNavState({ mode: "dashboard", originPath: pathname });
      prefetchFamilyDataInIdle();
      router.push("/dashboard");
    } else {
      setNavState({ mode: "login", originPath: pathname });
      router.push("/login");
    }
  };

  const overlayTitle =
    activeMode === "dashboard"
      ? "Đang vào trang chính..."
      : "Đang mở trang đăng nhập...";
  const overlaySubtitle =
    activeMode === "dashboard"
      ? "Đã nhận diện phiên đăng nhập, đang mở bảng điều khiển gia phả..."
      : "Vui lòng đợi trong giây lát...";

  return (
    <>
      <Link
        href="/login"
        onClick={handleClick}
        aria-busy={isNavigating}
        className="group inline-flex items-center justify-center gap-2 px-8 py-4 sm:px-10 sm:py-5 text-base sm:text-lg font-bold text-white bg-stone-900 border border-stone-800 hover:bg-stone-800 hover:border-stone-700 rounded-2xl shadow-xl shadow-stone-900/10 hover:shadow-2xl hover:shadow-stone-900/20 transition-all duration-300 hover:-translate-y-1 active:translate-y-0 w-full sm:w-auto overflow-hidden relative"
      >
        <span className="relative z-10 flex items-center gap-3">
          {isNavigating ? (
            <>
              <Loader2 className="w-5 h-5 animate-spin" />
              {activeMode === "dashboard"
                ? "Đang vào trang chính..."
                : "Đang mở đăng nhập..."}
            </>
          ) : (
            <>
              Đăng nhập để xem thông tin
              <ArrowRight className="w-5 h-5 group-hover:translate-x-1.5 transition-transform" />
            </>
          )}
        </span>
      </Link>

      <AuthTransitionOverlay
        visible={isNavigating}
        title={overlayTitle}
        subtitle={overlaySubtitle}
        variant="loading"
        onCancel={() => setNavState({ mode: "idle", originPath: pathname })}
      />
    </>
  );
}
