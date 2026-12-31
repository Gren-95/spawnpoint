import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

interface ScrollableTabsProps {
  label: string; // Read out by screen readers.
  activeKey: string;
  children: ReactNode; // The active tab must have aria-current.
}

const SIDES = [
  { side: 'left', direction: -1, Icon: ChevronLeft, look: 'left-0 md:justify-start bg-linear-to-r' },
  { side: 'right', direction: 1, Icon: ChevronRight, look: 'right-0 md:justify-end bg-linear-to-l' },
] as const;

/** A row of tabs that shows an arrow on each side that has more. */
export function ScrollableTabs({ label, activeKey, children }: ScrollableTabsProps) {
  const row = useRef<HTMLElement>(null);
  const [hasMore, setHasMore] = useState({ left: false, right: false });

  function measure() {
    const { scrollLeft, clientWidth, scrollWidth } = row.current!;
    setHasMore({ left: scrollLeft > 1, right: scrollLeft + clientWidth < scrollWidth - 1 });
  }

  useEffect(() => {
    const observer = new ResizeObserver(measure);
    observer.observe(row.current!);
    for (const tab of row.current!.children) observer.observe(tab);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const nav = row.current!;
    const tab = nav.querySelector<HTMLElement>('[aria-current]');
    if (tab) nav.scrollLeft = tab.offsetLeft - (nav.clientWidth - tab.offsetWidth) / 2;
  }, [activeKey]);

  return (
    <div className="relative min-w-0 flex-1">
      <nav ref={row} aria-label={label} onScroll={measure} className="relative flex gap-0.5 overflow-x-auto scrollbar-none">{children}</nav>
      {SIDES.map(({ side, direction, Icon, look }) => hasMore[side] && (
        // The keyboard reaches every tab without these.
        <button
          key={side} type="button" tabIndex={-1} aria-hidden
          onClick={() => row.current!.scrollBy({ left: direction * row.current!.clientWidth * 0.7, behavior: 'smooth' })}
          className={`absolute inset-y-0 flex w-11 items-center from-mc-panel via-mc-panel/90 to-transparent text-gray-200 ${look}`}
        >
          <Icon size={16} />
        </button>
      ))}
    </div>
  );
}
