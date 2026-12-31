import { useLayoutEffect, useState, type CSSProperties, type RefObject } from 'react';

const GAP = 4;
const EDGE = 8;
const MAX_HEIGHT = 320;
const MIN_WIDTH = 176;

/** Keeps a floating panel beside its anchor, above it when there is more room there. */
export function useAnchoredPosition(anchor: RefObject<HTMLElement | null>, isOpen: boolean): CSSProperties {
  const [style, setStyle] = useState<CSSProperties>({});

  useLayoutEffect(() => {
    if (!isOpen) return;
    function place() {
      const rect = anchor.current?.getBoundingClientRect();
      if (!rect) return;
      const below = window.innerHeight - rect.bottom - GAP - EDGE;
      const above = rect.top - GAP - EDGE;
      const opensUp = below < MAX_HEIGHT && above > below;
      const width = Math.min(Math.max(rect.width, MIN_WIDTH), window.innerWidth - 2 * EDGE);
      setStyle({
        width,
        left: Math.max(EDGE, Math.min(rect.left, window.innerWidth - width - EDGE)),
        maxHeight: Math.min(MAX_HEIGHT, opensUp ? above : below),
        ...(opensUp ? { bottom: window.innerHeight - rect.top + GAP } : { top: rect.bottom + GAP }),
      });
    }
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [anchor, isOpen]);

  return style;
}
