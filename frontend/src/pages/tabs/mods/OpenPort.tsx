import { useState } from 'react';
import { api } from '../../../api/client';
import { useServersStore, type ExtraPort, type Server } from '../../../stores/serversStore';

interface OpenPortProps {
  serverId: string;
  needed: ExtraPort;
}

/** Offers to open the port a mod needs. Nothing is opened without the click. */
export function OpenPort({ serverId, needed }: OpenPortProps) {
  const setServers = useServersStore((s) => s.setServers);
  const [state, setState] = useState<'closed' | 'saving' | 'open'>('closed');
  const [error, setError] = useState('');
  const name = `${needed.protocol.toUpperCase()} port ${needed.port}`;

  async function open() {
    setState('saving');
    setError('');
    try {
      const { extraPorts } = await api.get<Server>(`/servers/${serverId}`);
      await api.patch(`/servers/${serverId}`, { extraPorts: [...extraPorts, needed] });
      setServers(await api.get<Server[]>('/servers'));
      setState('open');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'The port could not be opened');
      setState('closed');
    }
  }

  if (state === 'open') return <p role="status" className="rounded-lg border border-mc-green/30 bg-mc-green/10 px-3 py-2 text-sm text-gray-200">{name} opens at the next start.</p>;
  return (
    <div className="space-y-2 rounded-lg border border-yellow-700/60 bg-yellow-900/20 px-3 py-2 text-sm text-gray-200">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="min-w-0 flex-1 basis-56">Needs {name}. Opens it to your whole network.</p>
        <button type="button" className="btn-primary flex-shrink-0" disabled={state === 'saving'} onClick={open}>{state === 'saving' ? 'Opening…' : `Open port ${needed.port}`}</button>
      </div>
      {error && <p role="alert" className="text-red-300">{error}. Change it in the mod's config, then add the new port in Settings.</p>}
    </div>
  );
}
