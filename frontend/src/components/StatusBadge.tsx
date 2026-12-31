import type { ServerStatus } from '../stores/serversStore';

const colors: Record<ServerStatus, string> = {
  running: 'text-mc-green',
  starting: 'text-yellow-400',
  stopping: 'text-orange-400',
  stopped: 'text-mc-muted',
  crashed: 'text-red-400',
};

const bgColors: Record<ServerStatus, string> = {
  running: 'bg-mc-green/20 text-mc-green',
  starting: 'bg-yellow-500/20 text-yellow-400',
  stopping: 'bg-orange-500/20 text-orange-400',
  stopped: 'bg-mc-raised text-gray-300',
  crashed: 'bg-red-500/20 text-red-300',
};

interface Props {
  status: ServerStatus;
  dot?: boolean;
}

export default function StatusBadge({ status, dot }: Props) {
  if (dot) {
    return (
      <span className={`w-2 h-2 rounded-full shrink-0 ${
        status === 'running' ? 'bg-mc-green' :
        status === 'starting' ? 'bg-yellow-400 animate-pulse' :
        status === 'stopping' ? 'bg-orange-400' :
        status === 'crashed' ? 'bg-red-500' : 'bg-mc-field'
      }`} />
    );
  }

  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium ${bgColors[status]}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${
        status === 'running' ? 'bg-mc-green' :
        status === 'starting' ? 'bg-yellow-400 animate-pulse' :
        status === 'crashed' ? 'bg-red-500' : 'bg-current opacity-60'
      }`} />
      <span className="first-letter:uppercase inline-block">{status}</span>
    </span>
  );
}
