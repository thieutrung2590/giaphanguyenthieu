"use client";

import { CheckCircle2 } from "lucide-react";
import Image from "next/image";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

interface AuthTransitionOverlayProps {
  visible: boolean;
  title: string;
  subtitle?: string;
  variant?: "loading" | "success";
  onCancel?: () => void;
}

const DEFAULT_SUBTITLE =
  "Đang chuẩn bị dữ liệu Gia Phả Dòng họ Nguyễn Thiệu...";
const STALL_TIMEOUT_MS = 10_000;

function AuthTransitionOverlayContent({
  title,
  subtitle = DEFAULT_SUBTITLE,
  variant = "loading",
  onCancel,
}: Omit<AuthTransitionOverlayProps, "visible">) {
  const [isTimedOut, setIsTimedOut] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setIsTimedOut(true);
    }, STALL_TIMEOUT_MS);

    return () => window.clearTimeout(timer);
  }, []);

  if (typeof document === "undefined") return null;

  const handleClose = () => {
    if (onCancel) {
      onCancel();
      return;
    }
    window.location.reload();
  };

  return createPortal(
    <div
      role="status"
      aria-live="polite"
      aria-busy={variant === "loading"}
      className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-[#fafaf9]/92 backdrop-blur-md animate-overlay-in"
    >
      <div className="w-full max-w-sm bg-white border border-amber-200/70 rounded-3xl shadow-xl p-7 sm:p-8 text-center relative overflow-hidden">
        <div className="absolute top-0 inset-x-0 h-24 bg-gradient-to-b from-amber-50/70 to-transparent pointer-events-none" />

        <div className="relative z-10 flex flex-col items-center">
          {/* Biểu tượng trung tâm */}
          <div className="relative flex items-center justify-center size-20 mb-5">
            {variant === "loading" ? (
              <span
                aria-hidden="true"
                className="absolute inset-0 rounded-full border-2 border-amber-200/70 border-t-amber-600 animate-spin"
              />
            ) : (
              <span
                aria-hidden="true"
                className="absolute inset-0 rounded-full bg-emerald-50 border-2 border-emerald-200"
              />
            )}

            <div className="relative size-16 rounded-full bg-white shadow-sm ring-1 ring-stone-100 flex items-center justify-center overflow-hidden">
              <Image
                src="/icon.png"
                alt="Gia Phả Nguyễn Thiệu"
                width={48}
                height={48}
                priority
                unoptimized
                className="size-12 object-contain"
              />
            </div>

            {variant === "success" && (
              <span className="absolute -bottom-0.5 -right-0.5 size-7 rounded-full bg-white shadow-sm flex items-center justify-center">
                <CheckCircle2 className="size-6 text-emerald-600" />
              </span>
            )}
          </div>

          <h3 className="text-xl font-serif font-bold text-stone-900 tracking-tight">
            {title}
          </h3>
          <p className="mt-2 text-sm text-stone-500 leading-relaxed">
            {subtitle}
          </p>

          {/* Thanh tiến trình indeterminate */}
          <div className="mt-6 w-full h-1.5 rounded-full bg-amber-100/80 overflow-hidden">
            <div className="h-full w-2/5 rounded-full bg-gradient-to-r from-amber-500 via-amber-600 to-amber-500 animate-progress-slide" />
          </div>

          {isTimedOut && (
            <div className="mt-5 pt-4 border-t border-stone-100 w-full space-y-2.5 animate-fade-in-subtle">
              <p className="text-xs text-stone-500">
                Quá trình chuyển trang mất nhiều thời gian hơn bình thường. Vui
                lòng kiểm tra kết nối mạng hoặc thử lại.
              </p>
              <button
                type="button"
                onClick={handleClose}
                className="inline-flex items-center justify-center px-4 py-1.5 text-xs font-semibold text-stone-700 bg-stone-100 hover:bg-stone-200 rounded-full transition-colors"
              >
                Đóng
              </button>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}

export default function AuthTransitionOverlay({
  visible,
  ...props
}: AuthTransitionOverlayProps) {
  if (!visible) return null;

  return <AuthTransitionOverlayContent {...props} />;
}
