import { ChevronRight, type LucideIcon } from 'lucide-react';

const TONES = {
  emerald: { card: 'hover:border-emerald-500/40', icon: 'bg-emerald-500/10 text-emerald-400 group-hover:group-enabled:bg-emerald-500/20', title: 'group-hover:group-enabled:text-emerald-400' },
  orange: { card: 'enabled:hover:border-orange-500/40', icon: 'bg-orange-500/10 text-orange-400 group-hover:group-enabled:bg-orange-500/20', title: 'group-hover:group-enabled:text-orange-400' },
  blue: { card: 'hover:border-blue-400/40', icon: 'bg-blue-500/10 text-blue-400 group-hover:group-enabled:bg-blue-500/20', title: 'group-hover:group-enabled:text-blue-400' },
  slate: { card: 'hover:border-slate-500/40', icon: 'bg-slate-500/10 text-slate-400 group-hover:group-enabled:bg-slate-500/20', title: 'group-hover:group-enabled:text-slate-300' },
};

interface SourceCardProps {
  title: string;
  description: string;
  Icon: LucideIcon;
  tone: keyof typeof TONES;
  isWide?: boolean; // A row on every screen. Others are a row on phones and a tile on wider screens.
  isLocked?: boolean;
  onClick: () => void;
}

export function SourceCard({ title, description, Icon, tone, isWide, isLocked, onClick }: SourceCardProps) {
  const look = TONES[tone];
  return (
    <button
      type="button" onClick={onClick} disabled={isLocked}
      className={`card group flex w-full items-center gap-4 p-4 text-left transition-colors duration-200 disabled:cursor-not-allowed ${look.card} ${isWide ? '' : 'md:flex-col md:items-start md:gap-3'}`}
    >
      <span className={`shrink-0 rounded-md p-2 transition-colors duration-200 ${look.icon} ${isLocked ? 'opacity-50' : ''}`}><Icon size={17} aria-hidden /></span>
      <span className="min-w-0 flex-1">
        <span className={`flex items-center gap-2 text-sm font-semibold transition-colors duration-200 ${isLocked ? 'text-gray-400' : 'text-gray-200'} ${look.title}`}>
          {title}
          {isLocked && <span className="rounded-sm border border-mc-border px-1 py-px text-xs font-normal leading-none text-gray-400">locked</span>}
        </span>
        <span className="mt-1 block text-xs leading-relaxed text-gray-400">{description}</span>
      </span>
      {!isLocked && <ChevronRight size={16} aria-hidden className={`shrink-0 text-mc-muted ${isWide ? '' : 'md:hidden'}`} />}
    </button>
  );
}
