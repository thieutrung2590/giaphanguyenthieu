import { MouseEvent, useCallback, useEffect, useRef, useState } from "react";

const MIN_SCALE = 0.2;
const MAX_SCALE = 2;

export function usePanZoom(
  containerRef: React.RefObject<HTMLDivElement | null>,
  exportRef?: React.RefObject<HTMLDivElement | null>,
  sizerRef?: React.RefObject<HTMLDivElement | null>,
) {
  const [scale, setScale] = useState(1);
  const scaleRef = useRef(1);

  const isPressedRef = useRef(false);
  const isDraggingRef = useRef(false);
  const hasDraggedRef = useRef(false);
  const dragStartRef = useRef({ x: 0, y: 0 });
  const scrollStartRef = useRef({ left: 0, top: 0 });

  const panRafRef = useRef<number | null>(null);
  const pendingScrollRef = useRef<{ left: number; top: number } | null>(null);
  const zoomRafRef = useRef<number | null>(null);
  const scaleSyncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (panRafRef.current !== null) cancelAnimationFrame(panRafRef.current);
      if (zoomRafRef.current !== null) cancelAnimationFrame(zoomRafRef.current);
      if (scaleSyncTimerRef.current !== null) {
        clearTimeout(scaleSyncTimerRef.current);
      }
    };
  }, []);

  const applyScaleToDom = useCallback(
    (nextScale: number) => {
      if (!exportRef) return;
      const exportEl = exportRef.current;
      if (!exportEl) return;

      exportEl.style.transform = `scale(${nextScale})`;

      if (sizerRef && sizerRef.current) {
        const sizerEl = sizerRef.current;
        const w = exportEl.offsetWidth;
        const h = exportEl.offsetHeight;
        if (w > 0 && h > 0) {
          sizerEl.style.width = `${w * nextScale}px`;
          sizerEl.style.height = `${h * nextScale}px`;
          sizerEl.style.overflow = "hidden";
        }
      }
    },
    [exportRef, sizerRef],
  );

  const commitScale = useCallback(
    (rawScale: number, debounceStateSync: boolean) => {
      const clamped = Number(
        Math.min(MAX_SCALE, Math.max(MIN_SCALE, rawScale)).toFixed(2),
      );
      scaleRef.current = clamped;

      if (zoomRafRef.current !== null) {
        cancelAnimationFrame(zoomRafRef.current);
      }
      zoomRafRef.current = requestAnimationFrame(() => {
        zoomRafRef.current = null;
        applyScaleToDom(clamped);
      });

      if (scaleSyncTimerRef.current !== null) {
        clearTimeout(scaleSyncTimerRef.current);
        scaleSyncTimerRef.current = null;
      }

      if (debounceStateSync) {
        scaleSyncTimerRef.current = setTimeout(() => {
          scaleSyncTimerRef.current = null;
          setScale(scaleRef.current);
        }, 60);
      } else {
        setScale(clamped);
      }
    },
    [applyScaleToDom],
  );

  const handleZoomIn = useCallback(() => {
    commitScale(scaleRef.current + 0.1, false);
  }, [commitScale]);

  const handleZoomOut = useCallback(() => {
    commitScale(scaleRef.current - 0.1, false);
  }, [commitScale]);

  const handleResetZoom = useCallback(() => {
    commitScale(1, false);
  }, [commitScale]);

  const fitToContainer = useCallback(
    (contentWidth: number, contentHeight: number) => {
      const el = containerRef.current;
      if (!el || contentWidth <= 0 || contentHeight <= 0) return;

      const availableWidth = Math.max(el.clientWidth - 32, 120);
      const availableHeight = Math.max(el.clientHeight - 32, 120);
      const rawScale = Math.min(
        availableWidth / contentWidth,
        availableHeight / contentHeight,
      );
      const clampedScale = Number(
        Math.min(Math.max(rawScale, 0.25), 1).toFixed(2),
      );

      if (zoomRafRef.current !== null) {
        cancelAnimationFrame(zoomRafRef.current);
        zoomRafRef.current = null;
      }
      if (scaleSyncTimerRef.current !== null) {
        clearTimeout(scaleSyncTimerRef.current);
        scaleSyncTimerRef.current = null;
      }

      scaleRef.current = clampedScale;
      setScale(clampedScale);

      zoomRafRef.current = requestAnimationFrame(() => {
        zoomRafRef.current = null;
        applyScaleToDom(clampedScale);
        const container = containerRef.current;
        if (!container) return;
        container.scrollLeft = Math.max(
          0,
          (container.scrollWidth - container.clientWidth) / 2,
        );
        container.scrollTop = 0;
      });
    },
    [containerRef, applyScaleToDom],
  );

  const handleMouseDown = useCallback(
    (e: MouseEvent<HTMLElement>) => {
      if (e.button !== 0) return;
      const target = e.target as HTMLElement | null;
      if (
        target?.closest(
          'button, input, textarea, select, [data-no-pan="true"]',
        )
      ) {
        return;
      }

      const container = containerRef.current;
      if (!container) return;

      isPressedRef.current = true;
      isDraggingRef.current = false;
      hasDraggedRef.current = false;
      dragStartRef.current = { x: e.pageX, y: e.pageY };
      scrollStartRef.current = {
        left: container.scrollLeft,
        top: container.scrollTop,
      };

      container.classList.remove("cursor-grab");
      container.classList.add("cursor-grabbing");
    },
    [containerRef],
  );

  const handleMouseMove = useCallback(
    (e: MouseEvent<HTMLElement>) => {
      if (!isPressedRef.current || !containerRef.current) return;

      const dx = e.pageX - dragStartRef.current.x;
      const dy = e.pageY - dragStartRef.current.y;

      if (!hasDraggedRef.current && (Math.abs(dx) > 5 || Math.abs(dy) > 5)) {
        isDraggingRef.current = true;
        hasDraggedRef.current = true;
        if (exportRef && exportRef.current) {
          exportRef.current.classList.add("opacity-90");
        }
      }

      if (hasDraggedRef.current) {
        e.preventDefault();
        pendingScrollRef.current = {
          left: scrollStartRef.current.left - dx,
          top: scrollStartRef.current.top - dy,
        };

        if (panRafRef.current === null) {
          panRafRef.current = requestAnimationFrame(() => {
            panRafRef.current = null;
            const container = containerRef.current;
            const pending = pendingScrollRef.current;
            if (container && pending) {
              container.scrollLeft = pending.left;
              container.scrollTop = pending.top;
            }
          });
        }
      }
    },
    [containerRef, exportRef],
  );

  const handleMouseUpOrLeave = useCallback(() => {
    if (!isPressedRef.current && !isDraggingRef.current) return;

    isPressedRef.current = false;
    isDraggingRef.current = false;

    if (panRafRef.current !== null) {
      cancelAnimationFrame(panRafRef.current);
      panRafRef.current = null;
    }
    if (containerRef.current && pendingScrollRef.current) {
      containerRef.current.scrollLeft = pendingScrollRef.current.left;
      containerRef.current.scrollTop = pendingScrollRef.current.top;
    }
    pendingScrollRef.current = null;

    const container = containerRef.current;
    if (container) {
      container.classList.remove("cursor-grabbing");
      container.classList.add("cursor-grab");
    }
    if (exportRef && exportRef.current) {
      exportRef.current.classList.remove("opacity-90");
    }
  }, [containerRef, exportRef]);

  const handleClickCapture = useCallback((e: MouseEvent<HTMLElement>) => {
    if (hasDraggedRef.current) {
      e.stopPropagation();
      e.preventDefault();
      hasDraggedRef.current = false;
    }
  }, []);

  const handleWheel = useCallback(
    (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const rawDelta = -e.deltaY * 0.0018;
      const step = Math.max(-0.15, Math.min(0.15, rawDelta));
      commitScale(scaleRef.current + step, true);
    },
    [commitScale],
  );

  return {
    scale,
    scaleRef,
    fitToContainer,
    handlers: {
      handleMouseDown,
      handleMouseMove,
      handleMouseUpOrLeave,
      handleClickCapture,
      handleZoomIn,
      handleZoomOut,
      handleResetZoom,
      handleWheel,
    },
  };
}
