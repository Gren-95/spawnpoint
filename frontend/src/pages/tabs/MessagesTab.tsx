import { useState, useEffect } from 'react';
import { Plus, Trash2, X, MessageSquare, Clock, Pencil } from 'lucide-react';
import { api } from '../../api/client';
import { Select } from '../../components/ui/Select';
import { Switch } from '../../components/ui/Switch';

interface ServerMessage {
  id: string;
  type: 'join' | 'timed';
  content: string;
  intervalMinutes: number | null;
  enabled: boolean;
  createdAt: string;
}

const INTERVAL_OPTIONS = [
  { label: '5 min', value: 5 },
  { label: '10 min', value: 10 },
  { label: '15 min', value: 15 },
  { label: '30 min', value: 30 },
  { label: '1 hour', value: 60 },
  { label: '2 hours', value: 120 },
  { label: '6 hours', value: 360 },
];

const describeError = (err: unknown) => (err instanceof Error ? err.message : "Couldn't save the change");

function ErrorLine({ text }: { text: string }) {
  return text ? <p role="alert" className="mt-2 text-xs text-red-400">{text}</p> : null;
}

function AddForm({ type, serverId, onAdded }: {
  type: 'join' | 'timed';
  serverId: string;
  onAdded: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [content, setContent] = useState('');
  const [intervalMinutes, setIntervalMinutes] = useState(30);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function submit() {
    if (!content.trim()) return;
    setSaving(true);
    setError('');
    try {
      await api.post(`/servers/${serverId}/messages`, {
        type,
        content: content.trim(),
        ...(type === 'timed' ? { intervalMinutes } : {}),
      });
      setContent('');
      setOpen(false);
      onAdded();
    } catch (err: unknown) {
      setError(describeError(err));
    }
    setSaving(false);
  }

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="btn-ghost text-xs w-full justify-center border border-dashed border-mc-border hover:border-mc-green/50 hover:text-mc-green mt-2 py-2 transition-colors"
      >
        <Plus size={12} /> Add {type === 'join' ? 'login' : 'timed'} message
      </button>
    );
  }

  return (
    <div className="card p-3.5 mt-2 space-y-3 border-mc-green/20">
      <textarea
        aria-label="Message"
        className="input w-full font-mono text-xs resize-none"
        rows={3}
        placeholder={type === 'join' ? 'Welcome to the server!\nPlease read the rules.' : 'Remember to vote at vote.example.com!'}
        value={content}
        onChange={(e) => setContent(e.target.value)}
        autoFocus
      />
      {type === 'timed' && (
        <div className="flex items-center gap-2">
          <span className="text-xs text-mc-muted">Repeat every</span>
          <Select label="Repeat every" className="input text-xs py-1.5" value={intervalMinutes} options={INTERVAL_OPTIONS} onChange={setIntervalMinutes} />
        </div>
      )}
      <div className="flex gap-2">
        <button onClick={submit} className="btn-primary text-xs" disabled={saving || !content.trim()}>
          {saving ? 'Saving…' : 'Save'}
        </button>
        <button onClick={() => { setOpen(false); setContent(''); }} className="btn-ghost text-xs">
          Cancel
        </button>
      </div>
      <ErrorLine text={error} />
    </div>
  );
}

function MessageCard({ msg, serverId, onUpdated, onDeleted }: {
  msg: ServerMessage;
  serverId: string;
  onUpdated: () => void;
  onDeleted: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [content, setContent] = useState(msg.content);
  const [intervalMinutes, setIntervalMinutes] = useState(msg.intervalMinutes ?? 30);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState('');

  async function save() {
    setSaving(true);
    setError('');
    try {
      await api.patch(`/servers/${serverId}/messages/${msg.id}`, {
        content,
        ...(msg.type === 'timed' ? { intervalMinutes } : {}),
      });
      setEditing(false);
      onUpdated();
    } catch (err: unknown) {
      setError(describeError(err));
    }
    setSaving(false);
  }

  async function toggle() {
    setError('');
    await api.patch(`/servers/${serverId}/messages/${msg.id}`, { enabled: !msg.enabled }).then(onUpdated, (err) => setError(describeError(err)));
  }

  async function remove() {
    if (!confirmDelete) { setConfirmDelete(true); return; }
    setError('');
    await api.delete(`/servers/${serverId}/messages/${msg.id}`).then(onDeleted, (err) => setError(describeError(err)));
  }

  return (
    <div className={`card p-3.5 transition-opacity ${!msg.enabled ? 'opacity-70' : ''}`}>
      <div className="flex flex-wrap items-start justify-end gap-2 md:flex-nowrap md:justify-between">
        <div className="min-w-0 flex-1 max-md:basis-full">
          {editing ? (
            <textarea
              aria-label="Message"
              className="input w-full font-mono text-xs resize-none"
              rows={3}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              autoFocus
            />
          ) : (
            <pre className="font-mono text-xs text-gray-300 whitespace-pre-wrap wrap-break-word">
              {msg.content}
            </pre>
          )}
          {msg.type === 'timed' && (
            <div className="mt-2">
              {editing ? (
                <div className="flex items-center gap-2">
                  <span className="text-xs text-mc-muted">Repeat every</span>
                  <Select label="Repeat every" className="input text-xs py-1" value={intervalMinutes} options={INTERVAL_OPTIONS} onChange={setIntervalMinutes} />
                </div>
              ) : (
                <span className="text-xs text-mc-muted flex items-center gap-1">
                  <Clock size={10} />
                  Every {INTERVAL_OPTIONS.find(o => o.value === msg.intervalMinutes)?.label ?? `${msg.intervalMinutes} min`}
                </span>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {!editing && (
            <button onClick={() => setEditing(true)} className="text-mc-muted hover:text-gray-300 p-1.5 transition-colors" title="Edit">
              <Pencil size={12} />
            </button>
          )}
          <Switch label="Message enabled" checked={msg.enabled} onChange={toggle} />
          {confirmDelete ? (
            <div className="flex items-center gap-1">
              <button onClick={remove} className="text-xs text-red-400 hover:text-red-300 px-1.5 py-0.5 rounded-sm border border-red-700/50 hover:bg-red-900/30 transition-colors">
                Delete
              </button>
              <button aria-label="Cancel" onClick={() => setConfirmDelete(false)} className="text-mc-muted hover:text-gray-300 p-1 transition-colors">
                <X size={11} />
              </button>
            </div>
          ) : (
            <button onClick={remove} className="text-mc-muted hover:text-red-400 p-1.5 transition-colors" title="Delete">
              <Trash2 size={12} />
            </button>
          )}
        </div>
      </div>

      <ErrorLine text={error} />
      {editing && (
        <div className="flex gap-2 mt-3 pt-2 border-t border-mc-border/40">
          <button onClick={save} className="btn-primary text-xs" disabled={saving}>
            {saving ? 'Saving…' : 'Save'}
          </button>
          <button onClick={() => { setEditing(false); setContent(msg.content); setIntervalMinutes(msg.intervalMinutes ?? 30); }} className="btn-ghost text-xs">
            Cancel
          </button>
        </div>
      )}
    </div>
  );
}

export default function MessagesTab({ serverId }: { serverId: string }) {
  const [messages, setMessages] = useState<ServerMessage[]>([]);
  const [loading, setLoading] = useState(true);

  async function load() {
    try {
      const data = await api.get<ServerMessage[]>(`/servers/${serverId}/messages`);
      setMessages(data);
    } catch { /* ignore */ }
    setLoading(false);
  }

  useEffect(() => { load(); }, [serverId]);

  const joinMsgs = messages.filter((m) => m.type === 'join');
  const timedMsgs = messages.filter((m) => m.type === 'timed');

  if (loading) return <div className="p-6 text-mc-muted text-sm">Loading…</div>;

  return (
    <div className="p-4 space-y-6 max-w-2xl">
      {/* Login messages */}
      <div className="card overflow-visible">
        <div className="p-4 border-b border-mc-border/40">
          <div className="flex items-center gap-2 mb-0.5">
            <MessageSquare size={14} className="text-mc-green" />
            <h2 className="text-sm font-medium text-gray-200">Login Messages</h2>
            {joinMsgs.length > 0 && (
              <span className="text-xs bg-mc-green/20 text-mc-green px-1.5 py-0.5 rounded-sm ml-auto">{joinMsgs.length}</span>
            )}
          </div>
          <p className="text-xs text-mc-muted leading-relaxed">
            Sent privately to players when they join.
          </p>
        </div>
        <div className="p-4 space-y-2">
          {joinMsgs.length === 0 && (
            <div className="text-xs text-mc-muted italic py-2">No login messages yet.</div>
          )}
          {joinMsgs.map((m) => (
            <MessageCard key={m.id} msg={m} serverId={serverId} onUpdated={load} onDeleted={load} />
          ))}
          <AddForm type="join" serverId={serverId} onAdded={load} />
        </div>
      </div>

      {/* Timed messages */}
      <div className="card overflow-visible">
        <div className="p-4 border-b border-mc-border/40">
          <div className="flex items-center gap-2 mb-0.5">
            <Clock size={14} className="text-blue-400" />
            <h2 className="text-sm font-medium text-gray-200">Timed Messages</h2>
            {timedMsgs.length > 0 && (
              <span className="text-xs bg-blue-900/30 text-blue-300 border border-blue-700/30 px-1.5 py-0.5 rounded-sm ml-auto">{timedMsgs.length}</span>
            )}
          </div>
          <p className="text-xs text-mc-muted leading-relaxed">
            Sent to everyone at a set interval.
          </p>
        </div>
        <div className="p-4 space-y-2">
          {timedMsgs.length === 0 && (
            <div className="text-xs text-mc-muted italic py-2">No timed messages yet.</div>
          )}
          {timedMsgs.map((m) => (
            <MessageCard key={m.id} msg={m} serverId={serverId} onUpdated={load} onDeleted={load} />
          ))}
          <AddForm type="timed" serverId={serverId} onAdded={load} />
        </div>
      </div>
    </div>
  );
}
