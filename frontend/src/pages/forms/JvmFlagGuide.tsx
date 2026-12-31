import { AlertTriangle, ChevronRight } from 'lucide-react';
import { Switch } from '../../components/ui/Switch';
import { JVM_FLAGS, findFlagProblems, isFlagOn, setFlag, unavailableReason } from './jvmFlags';

interface JvmFlagGuideProps {
  flags: string;
  javaVersion: string;
  onChange: (flags: string) => void;
}

export function JvmFlagGuide({ flags, javaVersion, onChange }: JvmFlagGuideProps) {
  const problems = findFlagProblems(flags, javaVersion);

  return (
    <div className="mt-2 space-y-2 text-xs">
      {problems.length > 0 && (
        <ul role="status" className="space-y-1 text-yellow-400">
          {problems.map((problem) => (
            <li key={problem} className="flex gap-2"><AlertTriangle size={13} className="mt-px flex-shrink-0" />{problem}</li>
          ))}
        </ul>
      )}
      <details className="group rounded border border-mc-border">
        <summary className="flex cursor-pointer list-none items-center gap-2 rounded px-3 py-2 text-gray-300 hover:text-white focus:outline-none focus-visible:ring-1 focus-visible:ring-mc-green [&::-webkit-details-marker]:hidden">
          <ChevronRight size={13} className="flex-shrink-0 transition-transform group-open:rotate-90" />
          What do these flags do?
        </summary>
        <div className="space-y-3 border-t border-mc-border px-3 py-3">
          <p className="leading-relaxed text-gray-300">
            <strong className="text-white">TL;DR:</strong> leave the defaults alone unless the server stutters. Flags tell Java how to
            manage memory. They cannot fix a slow mod, and a misspelled flag stops the server from starting. If that happens, undo your last change.
          </p>
          <ul className="divide-y divide-mc-border/50">
            {JVM_FLAGS.map((flag) => {
              const isOn = isFlagOn(flags, flag);
              const reason = unavailableReason(flag, javaVersion);
              return (
                <li key={flag.name} className="flex items-start gap-3 py-2.5">
                  <Switch
                    label={flag.title} checked={isOn} disabled={!isOn && reason !== undefined}
                    onChange={(checked) => onChange(setFlag(flags, flag, checked, javaVersion))}
                  />
                  <div className="min-w-0 space-y-0.5 leading-relaxed">
                    <div className="text-sm text-gray-200">{flag.title}</div>
                    <p className="text-gray-400">{flag.summary}</p>
                    <code className="block break-all text-gray-400">{flag.flags[0]}</code>
                    {reason && <p className="text-yellow-400">{reason}</p>}
                  </div>
                </li>
              );
            })}
          </ul>
          <p className="leading-relaxed text-gray-400">
            Set memory with the Memory field, not with -Xmx. Spawnpoint already adds its own G1 tuning, so you do not need to
            paste a long list from a guide. Flags you type yourself win over those. Changes apply the next time the server starts.
          </p>
        </div>
      </details>
    </div>
  );
}
