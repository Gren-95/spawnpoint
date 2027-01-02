import { useEffect, useState } from 'react';
import { api } from '../../api/client';
import { getCrossplay, type Crossplay } from '../../api/crossplay';
import { useMetrics } from '../../hooks/useServerSocket';
import type { Server } from '../../stores/serversStore';
import { formatDuration } from '../../utils/formatDuration';
import { parseDbTime } from '../../utils/parseDbTime';
import { StatChart } from './status/StatChart';

interface StatsSample {
  at: number;
  cpuPercent: number;
  ramMb: number;
  playersOnline: number;
}

const REFRESH_MS = 15_000;
const ONE_CORE_PERCENT = 100;
const FEWEST_PLAYERS = 4; // Keeps one player from filling the whole chart.

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-mc-muted">{label}</dt>
      <dd className="text-sm text-gray-200">{value}</dd>
    </div>
  );
}

function Charts({ samples, memoryMb }: { samples: StatsSample[]; memoryMb: number }) {
  const pick = (key: 'cpuPercent' | 'ramMb' | 'playersOnline') => samples.map((sample) => ({ at: sample.at, value: sample[key] }));
  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      <StatChart title="CPU" hint="100% is one core" points={pick('cpuPercent')} lowestTop={ONE_CORE_PERCENT} format={(value) => `${Math.round(value)}%`} />
      <StatChart title="Memory" points={pick('ramMb')} lowestTop={memoryMb} format={(value) => `${Math.round(value)} MB`} />
      <StatChart title="Players online" points={pick('playersOnline')} lowestTop={FEWEST_PLAYERS} format={String} />
    </div>
  );
}

export default function StatusTab({ server }: { server: Server }) {
  const { id, memoryMb, runtime: { status, startedAt, stoppedAt, metrics } } = server;
  const [samples, setSamples] = useState<StatsSample[]>();
  const [lastBackup, setLastBackup] = useState<string>();
  const [crossplay, setCrossplay] = useState<Crossplay>();
  const [now, setNow] = useState(Date.now());
  const [error, setError] = useState('');
  useMetrics(id);

  useEffect(() => {
    // Geyser can start after the server itself, so a problem may show up later.
    const refresh = () => Promise.all([api.get<StatsSample[]>(`/servers/${id}/stats`), getCrossplay(id)])
      .then(([loaded, state]) => { setSamples(loaded); setCrossplay(state); setNow(Date.now()); setError(''); })
      .catch((err: Error) => setError(err.message));
    void refresh();
    const timer = setInterval(refresh, REFRESH_MS);
    return () => clearInterval(timer);
  }, [id, status]);

  useEffect(() => {
    api.get<{ backups: { createdAt: string }[] }>(`/servers/${id}/backups`)
      .then(({ backups }) => setLastBackup(backups[0]?.createdAt ?? ''))
      .catch((err: Error) => setError(err.message));
  }, [id]);

  const isOn = status === 'running' || status === 'starting' || status === 'stopping';
  const hasCharts = samples !== undefined && samples.length > 1;
  const describeBackup = (time: string) => (time ? `${formatDuration(now - parseDbTime(time).getTime())} ago` : 'None yet');

  return (
    <div className="h-full space-y-4 overflow-y-auto p-4 md:p-6">
      {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
      {crossplay?.isOn && crossplay.problem && <p role="alert" className="text-sm text-yellow-400">Bedrock players can't join: {crossplay.problem}</p>}
      <dl className="flex flex-wrap gap-x-8 gap-y-3">
        {status === 'running' && startedAt && <Fact label="Running for" value={formatDuration(now - startedAt)} />}
        {!isOn && stoppedAt && <Fact label="Stopped for" value={formatDuration(now - stoppedAt)} />}
        {status === 'running' && metrics.tps !== null && <Fact label="TPS" value={metrics.tps.toFixed(1)} />}
        {lastBackup !== undefined && <Fact label="Last backup" value={describeBackup(lastBackup)} />}
        {crossplay?.isOn && <Fact label="Bedrock players join at" value={crossplay.address ? `${crossplay.address}, port ${crossplay.port}` : `Port ${crossplay.port}, address shown after a start`} />}
      </dl>
      {hasCharts && <Charts samples={samples} memoryMb={memoryMb} />}
      {samples && !hasCharts && <p className="text-sm text-mc-muted">{isOn ? 'Collecting stats…' : 'The server is off. Start it to see its stats.'}</p>}
    </div>
  );
}
