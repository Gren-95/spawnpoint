import { useState } from 'react';
import { AlertTriangle, Play, RotateCw, Square, X } from 'lucide-react';
import { api } from '../../api/client';
import { useServersStore, type Server } from '../../stores/serversStore';
import { countPlayers, pickTargets, runBulkAction, type BulkAction, type BulkFailure } from '../../utils/bulkActions';

const ACTIONS = [
  { action: 'start', label: 'Start', Icon: Play },
  { action: 'restart', label: 'Restart', Icon: RotateCw },
  { action: 'stop', label: 'Stop', Icon: Square },
] as const;

const count = (amount: number, noun: string) => `${amount} ${noun}${amount === 1 ? '' : 's'}`;

interface Question {
  action: BulkAction;
  targets: Server[];
  players: number;
}

/** Acts on the selected servers while selecting, and on all of them otherwise. */
export function BulkActions({ servers, isSelecting }: { servers: Server[]; isSelecting: boolean }) {
  const setServers = useServersStore((state) => state.setServers);
  const [isBusy, setIsBusy] = useState(false);
  const [question, setQuestion] = useState<Question>();
  const [failures, setFailures] = useState<BulkFailure[]>([]);

  async function refresh(): Promise<Server[]> {
    const fresh = await api.get<Server[]>('/servers');
    setServers(fresh);
    return fresh;
  }

  async function run(action: BulkAction, targets: Server[]) {
    setQuestion(undefined);
    const done = runBulkAction(targets, ({ id }) => api.post(`/servers/${id}/${action}`));
    await refresh(); // Shows them starting or stopping, which can take a while.
    setFailures(await done);
    await refresh();
  }

  async function guard(work: () => Promise<void>) {
    setIsBusy(true);
    setFailures([]);
    try {
      await work();
    } catch (err) {
      setFailures([{ name: 'Spawnpoint', reason: (err as Error).message }]);
    } finally {
      setIsBusy(false);
    }
  }

  const ask = (action: BulkAction) => guard(async () => {
    const ids = new Set(servers.map(({ id }) => id));
    const targets = pickTargets(action, (await refresh()).filter(({ id }) => ids.has(id))); // The page may not know about new players yet.
    const players = countPlayers(targets);
    if (action !== 'start' && players > 0) setQuestion({ action, targets, players });
    else await run(action, targets);
  });

  return (
    <div className={`flex flex-wrap items-center gap-2 max-md:w-full md:contents ${isSelecting ? 'max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:z-10 max-md:border-t max-md:border-mc-border max-md:bg-mc-panel max-md:p-3' : ''}`}>
      {ACTIONS.map(({ action, label, Icon }) => {
        const amount = pickTargets(action, servers).length;
        if (!isSelecting && amount === 0) return null;
        return (
          <button key={action} type="button" className="btn-ghost text-xs max-md:flex-1 max-md:gap-1 max-md:whitespace-nowrap max-md:px-1" onClick={() => ask(action)} disabled={isBusy || amount === 0 || question !== undefined}>
            <Icon size={12} className="max-sm:hidden" aria-hidden /> {label} {isSelecting ? `(${amount})` : 'all'}
          </button>
        );
      })}
      {question && (
        <div role="alertdialog" aria-label="Players are online" className="flex w-full flex-wrap items-center gap-3 rounded-lg border border-yellow-700/60 bg-yellow-900/20 px-4 py-3 text-sm text-yellow-200">
          <AlertTriangle size={16} className="flex-shrink-0" aria-hidden />
          <p className="flex-1 max-md:basis-3/4">
            {question.action === 'stop' ? 'Stop' : 'Restart'} {count(question.targets.length, 'server')}? {count(question.players, 'player')} online will be disconnected.
          </p>
          <button type="button" autoFocus className="btn-ghost text-sm max-md:flex-1" onClick={() => setQuestion(undefined)}>Cancel</button>
          <button type="button" className="btn-danger text-sm max-md:flex-1" onClick={() => guard(() => run(question.action, question.targets))}>Yes, {question.action}</button>
        </div>
      )}
      {failures.length > 0 && (
        <div role="alert" className="flex w-full items-start gap-3 rounded-lg border border-red-800/60 bg-red-900/20 px-4 py-3 text-sm text-red-300">
          <AlertTriangle size={16} className="mt-0.5 flex-shrink-0" aria-hidden />
          <ul className="flex-1 space-y-1">
            {failures.map(({ name, reason }, i) => <li key={i}><span className="font-semibold">{name}</span>: {reason}</li>)}
          </ul>
          <button type="button" aria-label="Dismiss" className="-m-3 p-3" onClick={() => setFailures([])}><X size={16} /></button>
        </div>
      )}
    </div>
  );
}
