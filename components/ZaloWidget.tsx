// components/ZaloWidget.tsx
import Link from "next/link";

export default function ZaloWidget() {
  // Thay thế bằng link nhóm Zalo thực tế của dòng họ
  const zaloGroupLink = "https://zalo.me/g/plybyq260"; 

  return (
    <div className="fixed bottom-5 right-4 sm:right-6 z-40">
      <div className="relative group">
        {/* Tooltip gợi ý nằm bên trái nút Zalo, chỉ hiện khi hover */}
        <span className="hidden md:block absolute right-full mr-3 top-1/2 -translate-y-1/2 whitespace-nowrap bg-white text-stone-700 text-sm font-medium px-3 py-1.5 rounded-lg shadow-md border border-stone-200/80 opacity-0 pointer-events-none group-hover:opacity-100 transition-opacity duration-200">
          Tham gia nhóm Zalo
        </span>

        <Link
          href={zaloGroupLink}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Tham gia nhóm Zalo"
          className="relative flex items-center justify-center size-12 sm:size-13 bg-[#0068FF] rounded-full shadow-lg hover:scale-105 transition-transform duration-300"
        >
          {/* Hiệu ứng sóng tỏa ra xung quanh */}
          <span className="absolute inset-0 rounded-full bg-[#0068FF] animate-ping opacity-60 group-hover:hidden"></span>
          
          {/* Text Zalo hiển thị ở giữa */}
          <span className="relative text-white font-bold text-base sm:text-lg select-none">
            Zalo
          </span>
        </Link>
      </div>
    </div>
  );
}
