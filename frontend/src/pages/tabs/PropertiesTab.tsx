import { useState, useEffect } from 'react';
import { Save, Check, Users, Globe, Swords, Cpu, Network, ShieldCheck, Image, Settings2 } from 'lucide-react';
import { api } from '../../api/client';
import { useUnsavedWarning } from '../../hooks/useUnsavedWarning';
import { Select } from '../../components/ui/Select';
import { Switch } from '../../components/ui/Switch';

type PropType = 'boolean' | 'number' | 'select' | 'text';

interface PropMeta {
  description: string;
  type: PropType;
  min?: number;
  max?: number;
  options?: string[];
}

const KNOWN: Record<string, PropMeta> = {
  'max-players':           { description: 'Most players online at once.', type: 'number', min: 1, max: 10000 },
  'view-distance':         { description: 'Chunks players can see. Higher uses more RAM and CPU.', type: 'number', min: 2, max: 32 },
  'simulation-distance':   { description: 'Chunks around players where things move. Lower is faster.', type: 'number', min: 2, max: 32 },
  'difficulty':            { description: 'Game difficulty.', type: 'select', options: ['peaceful', 'easy', 'normal', 'hard'] },
  'gamemode':              { description: 'Default game mode for new players.', type: 'select', options: ['survival', 'creative', 'adventure', 'spectator'] },
  'pvp':                   { description: 'Allow players to attack each other.', type: 'boolean' },
  'online-mode':           { description: 'Check accounts with Mojang. Off lets anyone use any name.', type: 'boolean' },
  'allow-flight':          { description: "Don't kick flying players. Some mods need it.", type: 'boolean' },
  'allow-nether':          { description: 'Allow the Nether.', type: 'boolean' },
  'spawn-monsters':        { description: 'Enable hostile mob spawning.', type: 'boolean' },
  'spawn-animals':         { description: 'Enable passive mob spawning.', type: 'boolean' },
  'spawn-npcs':            { description: 'Enable NPC (villager) spawning.', type: 'boolean' },
  'spawn-protection':      { description: 'Blocks around spawn only ops can change. 0 = off.', type: 'number', min: 0, max: 256 },
  'enable-command-block':  { description: 'Many adventure maps need them.', type: 'boolean' },
  'force-gamemode':        { description: 'Reset the game mode when players join.', type: 'boolean' },
  'hardcore':              { description: 'Players are banned when they die.', type: 'boolean' },
  'white-list':            { description: 'Only listed players can join.', type: 'boolean' },
  'enforce-whitelist':     { description: 'Kick unlisted players when the whitelist is on.', type: 'boolean' },
  'server-name':           { description: 'Shown in the server list. No semicolons.', type: 'text' },
  'allow-list':            { description: 'Only players on the allowlist can join.', type: 'boolean' },
  'allow-cheats':          { description: 'Allow operators to use cheat commands.', type: 'boolean' },
  'default-player-permission-level': { description: 'What new players may do.', type: 'select', options: ['visitor', 'member', 'operator'] },
  'texturepack-required':  { description: 'Players must use the texture pack of the world.', type: 'boolean' },
  'tick-distance':         { description: 'Chunks around players where things move. Lower is faster.', type: 'number', min: 4, max: 12 },
  'motd':                  { description: 'Shown in the server list.', type: 'text' },
  'level-name':            { description: 'Name of the world folder.', type: 'text' },
  'level-seed':            { description: 'Empty = random.', type: 'text' },
  'level-type':            { description: 'World generator type.', type: 'select', options: ['minecraft:normal', 'minecraft:flat', 'minecraft:large_biomes', 'minecraft:amplified', 'minecraft:single_biome_surface'] },
  'max-world-size':        { description: 'Largest world radius in blocks.', type: 'number', min: 1, max: 29999984 },
  'max-tick-time':         { description: 'Stops the server when one tick takes longer (ms). -1 = off.', type: 'number', min: -1 },
  'network-compression-threshold': { description: 'Compress packets above this many bytes. -1 = off, 0 = all.', type: 'number', min: -1 },
  'op-permission-level':   { description: 'Permission level granted to operators (1 to 4).', type: 'number', min: 1, max: 4 },
  'function-permission-level': { description: 'Permission level for functions (1 to 4).', type: 'number', min: 1, max: 4 },
  'player-idle-timeout':   { description: 'Kick after this many idle minutes. 0 = never.', type: 'number', min: 0 },
  'rate-limit':            { description: 'Packets per second per player. 0 = no limit.', type: 'number', min: 0 },
  'server-port':           { description: 'TCP port the server listens on.', type: 'number', min: 1, max: 65535 },
  'server-ip':             { description: 'Listen on one IP address. Empty = all.', type: 'text' },
  'resource-pack':         { description: 'Address of a resource pack to offer.', type: 'text' },
  'resource-pack-prompt':  { description: 'Shown when offering the resource pack.', type: 'text' },
  'require-resource-pack': { description: 'Kick players who decline the resource pack.', type: 'boolean' },
  'sync-chunk-writes':     { description: 'Safer, but can be slower.', type: 'boolean' },
  'use-native-transport':  { description: 'Faster networking on Linux.', type: 'boolean' },
  'enable-rcon':           { description: 'Spawnpoint needs this. Keep it on.', type: 'boolean' },
  'enable-jmx-monitoring': { description: 'For monitoring tools.', type: 'boolean' },
  'enforce-secure-profile': { description: 'Only allow players with a Mojang-signed key.', type: 'boolean' },
  'log-ips':               { description: 'Log player IP addresses.', type: 'boolean' },
  'generate-structures':   { description: 'Create villages, dungeons and so on.', type: 'boolean' },
};

// Groups define display order and visual sections
const GROUPS: { label: string; icon: React.ElementType; keys: string[] }[] = [
  {
    label: 'Players',
    icon: Users,
    keys: ['motd', 'server-name', 'max-players', 'online-mode', 'white-list', 'allow-list', 'default-player-permission-level', 'enforce-whitelist', 'player-idle-timeout', 'op-permission-level', 'function-permission-level'],
  },
  {
    label: 'World',
    icon: Globe,
    keys: ['level-name', 'level-seed', 'level-type', 'allow-nether', 'max-world-size', 'generate-structures'],
  },
  {
    label: 'Gameplay',
    icon: Swords,
    keys: ['difficulty', 'allow-cheats', 'gamemode', 'force-gamemode', 'pvp', 'hardcore', 'allow-flight', 'spawn-monsters', 'spawn-animals', 'spawn-npcs', 'spawn-protection', 'enable-command-block'],
  },
  {
    label: 'Performance',
    icon: Cpu,
    keys: ['view-distance', 'simulation-distance', 'tick-distance', 'max-tick-time', 'sync-chunk-writes', 'use-native-transport'],
  },
  {
    label: 'Network',
    icon: Network,
    keys: ['server-port', 'server-ip', 'network-compression-threshold', 'rate-limit'],
  },
  {
    label: 'Security',
    icon: ShieldCheck,
    keys: ['enable-rcon', 'enforce-secure-profile', 'log-ips', 'enable-jmx-monitoring'],
  },
  {
    label: 'Resource Pack',
    icon: Image,
    keys: ['texturepack-required', 'resource-pack', 'resource-pack-prompt', 'require-resource-pack'],
  },
];

function validate(key: string, value: string): string {
  const meta = KNOWN[key];
  if (!meta) return '';
  if (meta.type === 'number') {
    const n = Number(value);
    if (isNaN(n) || !Number.isInteger(n)) return 'Must be a whole number';
    if (meta.min !== undefined && n < meta.min) return `Minimum is ${meta.min}`;
    if (meta.max !== undefined && n > meta.max) return `Maximum is ${meta.max}`;
  }
  if (meta.type === 'boolean' && value !== 'true' && value !== 'false') return 'Must be true or false';
  if (meta.type === 'select' && meta.options && !meta.options.includes(value)) return `Must be one of: ${meta.options.join(', ')}`;
  return '';
}

function PropRow({ propKey, value, onChange }: {
  propKey: string;
  value: string;
  onChange: (v: string) => void;
}) {
  const meta = KNOWN[propKey];
  const error = validate(propKey, value);

  return (
    <div className="grid gap-x-6 gap-y-2 py-2.5 md:grid-cols-2 md:gap-y-1 border-b border-mc-border/30 last:border-0 items-start">
      {/* Left: key + description */}
      <div>
        <label htmlFor={meta?.type === 'boolean' || meta?.type === 'select' ? undefined : propKey} className="text-xs text-gray-300 font-mono block" title={propKey}>{propKey}</label>
        {meta && <p className="text-xs text-mc-muted mt-0.5 leading-snug">{meta.description}</p>}
      </div>

      {/* Right: control */}
      <div>
        {meta?.type === 'boolean' ? (
          <Switch label={propKey} checked={value === 'true'} onChange={checked => onChange(String(checked))} />
        ) : meta?.type === 'select' ? (
          <Select
            label={propKey} className="input text-xs py-1.5" value={value} onChange={onChange}
            options={meta.options!.map(option => ({ value: option, label: option }))}
          />
        ) : (
          <input
            id={propKey} aria-invalid={error !== ''}
            className={`input w-full ${error ? 'border-red-400' : ''}`}
            value={value}
            onChange={e => onChange(e.target.value)}
          />
        )}
        {error && <p role="alert" className="text-xs text-red-400 mt-1">{error}</p>}
      </div>
    </div>
  );
}

function GroupSection({ group, props, onChange }: {
  group: typeof GROUPS[0];
  props: Record<string, string>;
  onChange: (key: string, v: string) => void;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const Icon = group.icon;
  const presentKeys = group.keys.filter(k => k in props);
  if (presentKeys.length === 0) return null;

  return (
    <div className="card overflow-hidden">
      <button
        type="button"
        onClick={() => setCollapsed(c => !c)}
        className="w-full flex items-center gap-2.5 px-4 py-3 hover:bg-mc-panel/30 transition-colors"
      >
        <Icon size={13} className="text-mc-muted shrink-0" />
        <span className="text-sm font-medium text-gray-300">{group.label}</span>
        <span className="text-xs text-mc-muted ml-auto">{collapsed ? `${presentKeys.length} props` : ''}</span>
        <svg
          className={`w-3 h-3 text-mc-muted transition-transform shrink-0 ${collapsed ? '-rotate-90' : ''}`}
          fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {!collapsed && (
        <div className="px-4 pb-3">
          {presentKeys.map(key => (
            <PropRow key={key} propKey={key} value={props[key]} onChange={(v) => onChange(key, v)} />
          ))}
        </div>
      )}
    </div>
  );
}

export default function PropertiesTab({ serverId }: { serverId: string }) {
  const [props, setProps] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  useUnsavedWarning(isDirty);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get<Record<string, string>>(`/servers/${serverId}/files/properties`)
      .then(setProps)
      .catch(() => setError("Couldn't load server.properties"))
      .finally(() => setLoading(false));
  }, [serverId]);

  async function save() {
    setSaving(true);
    setError('');
    try {
      await api.put(`/servers/${serverId}/files/properties`, props);
      setIsDirty(false);
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  }

  function onChange(key: string, v: string) {
    setProps(p => ({ ...p, [key]: v }));
    setIsDirty(true);
  }

  if (loading) return <div className="p-6 text-mc-muted">Loading…</div>;

  if (Object.keys(props).length === 0) {
    return (
      <div className="p-6 flex flex-col items-center gap-2 text-center">
        <Settings2 size={32} className="text-mc-muted opacity-30" />
        <p className="text-mc-muted text-sm">No server.properties found.</p>
        <p className="text-xs text-mc-muted">Start the server once to generate it.</p>
      </div>
    );
  }

  const knownGroupKeys = new Set(GROUPS.flatMap(g => g.keys));
  const ungroupedKnown = Object.keys(props).filter(k => k in KNOWN && !knownGroupKeys.has(k)).sort();
  const unknownEntries = Object.entries(props).filter(([k]) => !(k in KNOWN)).sort(([a], [b]) => a.localeCompare(b));
  const hasErrors = Object.entries(props).some(([k, v]) => validate(k, v));

  return (
    <div className="flex flex-col h-full">
      {/* Toolbar */}
      <div className="px-4 py-3 border-b border-mc-border bg-mc-panel/30 shrink-0 md:px-6">
        <div className="flex max-w-2xl items-center justify-between">
          <div className="flex items-center gap-2">
            <Settings2 size={14} className="text-mc-muted" />
            <span className="text-sm text-mc-muted font-mono">server.properties</span>
          </div>
          <button
            onClick={save}
            className={`btn-primary text-sm gap-1.5 ${saved ? 'bg-mc-green/80' : ''}`}
            disabled={saving || hasErrors}
          >
            {saved ? <><Check size={14} /> Saved!</> : <><Save size={14} /> {saving ? 'Saving…' : 'Save changes'}</>}
          </button>
        </div>
      </div>

      {error && (
        <div role="alert" className="mx-4 mt-4 max-w-2xl md:mx-6 bg-red-900/30 border border-red-700 text-red-400 rounded-sm px-3 py-2 text-sm">{error}</div>
      )}

      {/* Grouped properties */}
      <div className="flex-1 overflow-y-auto p-4 md:px-6">
        <div className="max-w-2xl space-y-3">
          {GROUPS.map(group => (
            <GroupSection
              key={group.label}
              group={group}
              props={props}
              onChange={onChange}
            />
          ))}

          {ungroupedKnown.length > 0 && (
            <div className="card overflow-hidden">
              <div className="px-4 py-3 flex items-center gap-2">
                <Settings2 size={13} className="text-mc-muted shrink-0" />
                <span className="text-sm font-medium text-gray-300">Other Known</span>
              </div>
              <div className="px-4 pb-3">
                {ungroupedKnown.map(key => (
                  <PropRow key={key} propKey={key} value={props[key]} onChange={(v) => onChange(key, v)} />
                ))}
              </div>
            </div>
          )}

          {unknownEntries.length > 0 && (
            <div className="card overflow-hidden">
              <div className="px-4 py-3 border-b border-mc-border/40">
                <span className="text-xs text-mc-muted font-medium">Other / Custom Properties</span>
              </div>
              <div className="px-4 pb-3">
                {unknownEntries.map(([key, value]) => (
                  <PropRow key={key} propKey={key} value={value} onChange={(v) => onChange(key, v)} />
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
