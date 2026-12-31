import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

interface SettingsSectionProps {
  title: string;
  description: string;
  icon: LucideIcon;
  children: ReactNode;
}

export function SettingsSection({ title, description, icon: Icon, children }: SettingsSectionProps) {
  return (
    <section>
      <div className="mb-4 flex items-center gap-2">
        <Icon size={14} className="text-mc-muted" />
        <h2 className="text-sm font-semibold text-gray-200">{title}</h2>
      </div>
      <div className="card space-y-4 p-4">
        <p className="text-xs leading-relaxed text-gray-400">{description}</p>
        {children}
      </div>
    </section>
  );
}
