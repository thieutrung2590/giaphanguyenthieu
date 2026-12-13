import { MouseEvent, useCallback, useRef, useState } from "react";

const MIN_SCALE = 0.2;
const MAX_SCALE = 2;

export function usePanZoom(
  containerRef: React.RefObject<HTMLDivElement | null>,
) {
  const [isPressed, setIsPressed] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const hasDraggedRef = useRef(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [scrollStart, setScrollStart] = useState({ left: 0, top: 0 });
  const [scale, setScale] = useState(1);

  const handleZoomIn = useCallback(() => {
    setScale((s) => Math.min(Number((s + 0.1).toFixed(2)), MAX_SCALE));
  }, []);

  const handleZoomOut = useCallback(() => {
    setScale((s) => Math.max(Number((s - 0.1).toFixed(2)), MIN_SCALE));
  }, []);

  const handleResetZoom = useCallback(() => {
    setScale(1);
  }, []);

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

      setScale(clampedScale);

      requestAnimationFrame(() => {
        const container = containerRef.current;
        if (!container) return;
        container.scrollLeft = Math.max(
          0,
          (container.scrollWidth - container.clientWidth) / 2,
        );
        container.scrollTop = 0;
      });
    },
    [containerRef],
  );

  const handleMouseDown = (e: MouseEvent<HTMLElement>) => {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement | null;
    if (
      target?.closest(
        'button, input, textarea, select, [data-no-pan="true"]',
      )
    ) {
      return;
    }

    setIsPressed(true);
    hasDraggedRef.current = false;
    setDragStart({ x: e.pageX, y: e.pageY });
    if (containerRef.current) {
      setScrollStart({
        left: containerRef.current.scrollLeft,
        top: containerRef.current.scrollTop,
      });
    }
  };

  const handleMouseMove = (e: MouseEvent<HTMLElement>) => {
    if (!isPressed || !containerRef.current) return;

    const dx = e.pageX - dragStart.x;
    const dy = e.pageY - dragStart.y;

    if (!hasDraggedRef.current && (Math.abs(dx) > 5 || Math.abs(dy) > 5)) {
      setIsDragging(true);
      hasDraggedRef.current = true;
    }

    if (hasDraggedRef.current) {
      e.preventDefault();
      containerRef.current.scrollLeft = scrollStart.left - dx;
      containerRef.current.scrollTop = scrollStart.top - dy;
    }
  };

  const handleMouseUpOrLeave = () => {
    setIsPressed(false);
    setIsDragging(false);
  };

  const handleClickCapture = (e: MouseEvent<HTMLElement>) => {
    if (hasDraggedRef.current) {
      e.stopPropagation();
      e.preventDefault();
      hasDraggedRef.current = false;
    }
  };

  const handleWheel = useCallback((e: WheelEvent) => {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    const rawDelta = -e.deltaY * 0.0018;
    const step = Math.max(-0.15, Math.min(0.15, rawDelta));
    setScale((s) =>
      Math.min(MAX_SCALE, Math.max(MIN_SCALE, Number((s + step).toFixed(2)))),
    );
  }, []);

  return {
    scale,
    setScale,
    isPressed,
    isDragging,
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
