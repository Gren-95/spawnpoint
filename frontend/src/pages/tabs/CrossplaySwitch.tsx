import { useEffect, useState } from 'react';
import { api } from '../../api/client';
import { getCrossplay, getCrossplaySupport, switchCrossplay, type Crossplay, type CrossplaySupport } from '../../api/crossplay';
import { Switch } from '../../components/ui/Switch';
import { useServersStore, type ExtraPort, type Server } from '../../stores/serversStore';

interface CrossplaySwitchProps {
  server: Server;
  onPortsChange: (ports: ExtraPort[]) => void; // The form around it would close the port again with its old list.
}

const messageOf = (err: unknown) => (err instanceof Error ? err.message : 'Something went wrong');

export function CrossplaySwitch({ server: { id, mcVersion, runtime }, onPortsChange }: CrossplaySwitchProps) {
  const setServers = useServersStore((s) => s.setServers);
  const [crossplay, setCrossplay] = useState<Crossplay>();
  const [support, setSupport] = useState<CrossplaySupport>();
  const [isSaving, setIsSaving] = useState(false);
  const [needsRestart, setNeedsRestart] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    getCrossplay(id).then(setCrossplay).catch((err) => setError(messageOf(err)));
    getCrossplaySupport(id).then(setSupport).catch((err) => setError(messageOf(err)));
  }, [id, mcVersion]);

  async function change(isOn: boolean) {
    setIsSaving(true);
    setError('');
    try {
      setCrossplay(await switchCrossplay(id, isOn));
      const servers = await api.get<Server[]>('/servers');
      setServers(servers);
      onPortsChange(servers.find((server) => server.id === id)?.extraPorts ?? []);
      setNeedsRestart(runtime.status !== 'stopped' && runtime.status !== 'crashed');
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setIsSaving(false);
    }
  }

  const isOn = crossplay?.isOn ?? false;
  const canChange = crossplay !== undefined && (isOn || (support !== undefined && !support.reason));
  return (
    <div className="space-y-2 text-sm text-gray-300">
      <div className="flex items-center gap-3">
        <Switch label="Let Bedrock players join" checked={isOn} onChange={change} disabled={isSaving || !canChange} />
        {isSaving ? 'Saving…' : isOn ? `On, port ${crossplay?.port}` : 'Off'}
      </div>
      {support?.reason && <p className="text-xs text-mc-muted">{support.reason}</p>}
      {!support?.reason && !isOn && (
        <p className="text-xs text-mc-muted">
          Installs Geyser and Floodgate{support?.needsViaVersion && ', and ViaVersion because this server is not on the newest Minecraft'}. Turns off signed chat, and opens a port to your whole network.
        </p>
      )}
      <p role="status" className="text-xs text-mc-green empty:hidden">{needsRestart && 'Restart the server to use this.'}</p>
      {error && <p role="alert" className="text-xs text-red-400">{error}</p>}
    </div>
  );
}
