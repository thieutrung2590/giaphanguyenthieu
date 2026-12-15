export default function Loading() {
  return (
    <main
      aria-busy="true"
      aria-label="Đang tải trang chính"
      className="flex-1 flex flex-col p-4 sm:p-8 max-w-7xl mx-auto w-full animate-fade-in-subtle"
    >
      {/* Skeleton: Ngày Âm-Dương & Sự kiện 30 ngày tới */}
      <div className="relative overflow-hidden rounded-3xl bg-white border border-stone-200/60 shadow-sm mb-10">
        <div className="absolute top-0 right-0 w-64 h-64 bg-amber-50/60 rounded-full blur-3xl -translate-y-1/2 translate-x-1/2 pointer-events-none" />

        <div className="relative p-6 sm:p-8 flex flex-col md:flex-row gap-6 sm:gap-8 items-center animate-pulse">
          {/* Cột ngày */}
          <div className="md:w-[35%] w-full flex flex-col items-center md:items-start gap-4 md:border-r border-stone-100 md:pr-8">
            <div className="size-16 rounded-2xl bg-amber-50 border border-amber-100/80" />
            <div className="space-y-3 w-full flex flex-col items-center md:items-start">
              <div className="h-7 w-48 rounded-lg bg-stone-200/80" />
              <div className="h-8 w-44 rounded-full bg-amber-50/90 border border-amber-100/70" />
              <div className="h-4 w-32 rounded-md bg-stone-100" />
            </div>
          </div>

          {/* Cột sự kiện */}
          <div className="md:w-[65%] w-full flex-1 space-y-4">
            <div className="flex items-center justify-between">
              <div className="h-4 w-48 rounded-md bg-stone-200/80" />
              <div className="size-5 rounded-full bg-stone-100" />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {[0, 1, 2, 3].map((idx) => (
                <div
                  key={idx}
                  className="flex items-center gap-3.5 p-3 rounded-2xl bg-stone-50/80 border border-stone-100/80"
                >
                  <div className="size-10 rounded-xl bg-amber-100/60 shrink-0" />
                  <div className="flex-1 space-y-2">
                    <div className="h-4 w-3/4 rounded bg-stone-200/80" />
                    <div className="h-3 w-1/2 rounded bg-stone-100" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Skeleton: Lưới 6 ô chức năng */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6 animate-pulse">
        {[0, 1, 2, 3, 4, 5].map((idx) => (
          <div
            key={idx}
            className="flex flex-col p-6 rounded-2xl bg-white border border-stone-200/60 shadow-sm"
          >
            <div className="size-14 rounded-xl bg-amber-50/90 border border-amber-100/60 mb-5" />
            <div className="h-5 w-40 rounded-md bg-stone-200/80 mb-3" />
            <div className="space-y-2">
              <div className="h-3.5 w-full rounded bg-stone-100" />
              <div className="h-3.5 w-4/5 rounded bg-stone-100" />
            </div>
          </div>
        ))}
      </div>
    </main>
  );
}
