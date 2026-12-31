import { useEffect, useState } from 'react';
import { Loader2, Trash2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { api } from '../../api/client';
import { Switch } from '../../components/ui/Switch';
import { useServersStore, type Server } from '../../stores/serversStore';

const BYTES_PER_MB = 1024 ** 2;

interface BackupSummary {
  count: number;
  megabytes: number;
}

export function DeleteServer({ server }: { server: Server }) {
  const setServers = useServersStore((state) => state.setServers);
  const navigate = useNavigate();
  const [isConfirming, setIsConfirming] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [withBackups, setWithBackups] = useState(false);
  const [backups, setBackups] = useState<BackupSummary>();
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isConfirming) return;
    setBackups(undefined);
    api.get<{ backups: { sizeBytes: number }[] }>(`/servers/${server.id}/backups`)
      .then(({ backups: list }) => setBackups({
        count: list.length, megabytes: list.reduce((sum, { sizeBytes }) => sum + sizeBytes, 0) / BYTES_PER_MB,
      }))
      .catch(() => setError('Could not check for backups. If there are any, they will be kept.'));
  }, [isConfirming, server.id]);

  function close() {
    setIsConfirming(false);
    setWithBackups(false);
    setError('');
  }

  async function remove() {
    setIsDeleting(true);
    setError('');
    try {
      await api.delete(`/servers/${server.id}?wipe=true&backups=${withBackups}`);
      setServers(await api.get<Server[]>('/servers'));
      navigate('/');
    } catch (err) {
      setError((err as Error).message);
      setIsDeleting(false);
    }
  }

  if (!isConfirming) {
    return (
      <div className="flex items-center justify-between gap-4">
        <div>
          <p className="text-sm text-gray-300">Delete this server</p>
          <p className="mt-0.5 text-xs text-gray-400">Permanently removes all files, worlds, and configuration.</p>
        </div>
        <button type="button" onClick={() => setIsConfirming(true)} className="btn-danger flex-shrink-0 text-sm"><Trash2 size={13} /> Delete</button>
      </div>
    );
  }

  return (
    <div className="space-y-3 rounded-md border border-red-800/50 bg-red-950/20 p-4">
      <p className="text-sm text-red-300">Delete <span className="font-semibold">{server.name}</span>? This cannot be undone.</p>
      {backups !== undefined && backups.count > 0 && (
        <div className="flex items-start gap-3">
          <Switch label="Delete its backups too" checked={withBackups} onChange={setWithBackups} disabled={isDeleting} />
          <div className="text-sm text-gray-300">
            Delete its backups too ({backups.count}, {backups.megabytes.toFixed(1)} MB)
            <p className="mt-0.5 text-xs text-gray-400">
              {withBackups
                ? 'You will not be able to bring this server back.'
                : 'They stay in the backups folder on disk, but Spawnpoint will not list them. To use one, import it as a new server.'}
            </p>
          </div>
        </div>
      )}
      {error && <p role="alert" className="text-xs text-red-400">{error}</p>}
      <div className="flex gap-2">
        <button type="button" className="btn-ghost text-sm" onClick={close} disabled={isDeleting}>Cancel</button>
        <button type="button" className="btn-danger text-sm" onClick={remove} disabled={isDeleting || (!backups && !error)}>
          {isDeleting ? <><Loader2 size={13} className="animate-spin" /> Deleting…</> : 'Yes, delete'}
        </button>
      </div>
    </div>
  );
}
