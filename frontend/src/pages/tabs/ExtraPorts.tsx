import { Plus, X } from 'lucide-react';
import { NumberInput } from '../../components/ui/NumberInput';
import { Select } from '../../components/ui/Select';
import type { ExtraPort } from '../../stores/serversStore';

const FIRST_SUGGESTION = 8100;
const PROTOCOLS: { value: ExtraPort['protocol']; label: string }[] = [{ value: 'tcp', label: 'TCP' }, { value: 'udp', label: 'UDP' }];

interface ExtraPortsProps {
  ports: ExtraPort[];
  onChange: (ports: ExtraPort[]) => void;
}

export function ExtraPorts({ ports, onChange }: ExtraPortsProps) {
  const change = (index: number, patch: Partial<ExtraPort>) => onChange(ports.map((entry, i) => (i === index ? { ...entry, ...patch } : entry)));

  function add() {
    let port = FIRST_SUGGESTION;
    while (ports.some((entry) => entry.port === port)) port++;
    onChange([...ports, { port, protocol: 'tcp' }]);
  }

  return (
    <div className="space-y-2">
      {ports.map(({ port, protocol }, index) => (
        <div key={index} className="flex items-center gap-2">
          <div className="min-w-0 flex-1"><NumberInput label={`extra port ${index + 1}`} min={1} max={65535} value={port} onChange={(value) => change(index, { port: value })} /></div>
          <Select label={`Type of extra port ${index + 1}`} className="input w-24" value={protocol} options={PROTOCOLS} onChange={(value) => change(index, { protocol: value })} />
          <button type="button" className="btn-ghost flex-shrink-0 px-2" aria-label={`Remove port ${port}`} onClick={() => onChange(ports.filter((_, i) => i !== index))}><X size={13} aria-hidden /></button>
        </div>
      ))}
      <button type="button" className="btn-ghost flex items-center gap-2 text-sm" onClick={add}><Plus size={13} aria-hidden /> Add port</button>
    </div>
  );
}
