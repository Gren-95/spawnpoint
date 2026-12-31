import { useEffect, useRef, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { Menu } from 'lucide-react';
import { PageErrorBoundary } from '../PageErrorBoundary';
import Sidebar from './Sidebar';

export default function Layout() {
  const { pathname } = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const drawer = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!sidebarOpen) return;
    const close = () => setSidebarOpen(false);
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') close(); };
    const desktop = window.matchMedia('(min-width: 768px)');
    drawer.current!.focus();
    document.addEventListener('keydown', closeOnEscape);
    desktop.addEventListener('change', close);
    return () => {
      document.removeEventListener('keydown', closeOnEscape);
      desktop.removeEventListener('change', close);
      menuButton.current!.focus();
    };
  }, [sidebarOpen]);

  return (
    <div className="flex h-dvh overflow-hidden bg-mc-dark">
      <button
        type="button" onClick={() => content.current!.focus()}
        className="btn-primary sr-only z-50 focus-visible:not-sr-only focus-visible:absolute focus-visible:left-2 focus-visible:top-2 focus-visible:px-3 focus-visible:py-1.5"
      >
        Skip to content
      </button>

      {/* Mobile backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-20 bg-black/60 md:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar, drawer on mobile, always visible on md+ */}
      <div ref={drawer} tabIndex={-1} className={`
        outline-none fixed inset-y-0 left-0 z-30 transition-[transform,visibility] duration-200
        md:static md:translate-x-0 md:z-auto
        ${sidebarOpen ? 'translate-x-0' : '-translate-x-full max-md:invisible'}
      `}>
        <Sidebar onClose={() => setSidebarOpen(false)} />
      </div>

      {/* Main content */}
      <main inert={sidebarOpen} className="flex min-w-0 flex-1 flex-col">
        {/* Mobile top bar */}
        <div className="flex shrink-0 items-center gap-1 border-b border-mc-border bg-mc-panel px-1 md:hidden">
          <button ref={menuButton} onClick={() => setSidebarOpen(true)} aria-label="Open menu" className="flex h-11 w-11 items-center justify-center text-gray-300 hover:text-white">
            <Menu size={20} aria-hidden />
          </button>
          <img src="/favicon.svg" alt="" className="w-5 h-5" />
          <span className="font-bold text-mc-green ml-1 text-sm tracking-tight">Spawnpoint</span>
        </div>
        <div ref={content} tabIndex={-1} className="min-h-0 flex-1 overflow-auto outline-none"><PageErrorBoundary path={pathname}><Outlet /></PageErrorBoundary></div>
      </main>
    </div>
  );
}
