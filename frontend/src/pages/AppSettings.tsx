import { useState, useEffect } from 'react';
import { Key, CheckCircle2, AlertCircle, Eye, EyeOff, ExternalLink, Trash2 } from 'lucide-react';
import { api } from '../api/client';
import { fetchSettings, type DashboardSettings } from '../api/settings';
import { BackupRulesSection } from './settings/BackupRulesSection';
import { BedrockSection } from './settings/BedrockSection';
import { DiscordSection } from './settings/DiscordSection';
import { FasterStartSection } from './settings/FasterStartSection';
import { McpSection } from './settings/McpSection';
import { ServerDefaultsSection } from './settings/ServerDefaultsSection';
import { TimeZoneSection } from './settings/TimeZoneSection';

export default function AppSettings() {
  const [data, setData] = useState<DashboardSettings | null>(null);
  const [hasFailed, setHasFailed] = useState(false);
  const [cfKey, setCfKey] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveResult, setSaveResult] = useState<'saved' | null>(null);
  const [keyError, setKeyError] = useState('');
  const [removing, setRemoving] = useState(false);

  useEffect(() => {
    fetchSettings().then(setData).catch(() => setHasFailed(true));
  }, []);

  async function saveKey() {
    if (!cfKey.trim()) return;
    setSaving(true);
    setSaveResult(null);
    setKeyError('');
    try {
      await api.put('/settings/curseforge_api_key', { value: cfKey.trim() });
      setSaveResult('saved');
      setCfKey('');
      setData(d => d ? { ...d, curseforge_api_key_set: true, curseforge_enabled: true } : d);
    } catch (err) {
      setKeyError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  async function removeKey() {
    setRemoving(true);
    setSaveResult(null);
    setKeyError('');
    try {
      await api.put('/settings/curseforge_api_key', { value: '' });
      setData(d => d ? { ...d, curseforge_api_key_set: false, curseforge_enabled: false } : d);
    } catch (err) {
      setKeyError((err as Error).message);
    } finally {
      setRemoving(false);
    }
  }

  return (
    <div className="min-h-full bg-mc-dark">
      <h1 className="px-4 pt-4 text-2xl font-semibold text-gray-100 md:px-6 md:pt-6 md:text-3xl">Settings</h1>

      <div className="max-w-2xl px-4 py-6 md:px-6 space-y-6">

        {hasFailed && <p role="alert" className="text-sm text-red-400">Couldn't load the settings. Reload the page.</p>}
        {data && <ServerDefaultsSection initialDefaults={data.server_defaults} />}
        {data && <FasterStartSection isInitiallyOn={data.faster_start} />}
        {data && <TimeZoneSection initialTimeZone={data.time_zone} />}
        {data && <BedrockSection initialAddress={data.bedrock_address} />}

        {data && <BackupRulesSection initialRules={data.backup_rules} totalBytes={data.backup_total_bytes} />}
        {data && <DiscordSection isInitiallyConnected={data.discord_webhook_set} initialEvents={data.discord_events} />}
        {data && <McpSection hasInitialKey={data.mcp_key_set} />}

        {/* CurseForge Integration */}
        <section>
          <div className="flex items-center gap-2 mb-4">
            <Key size={14} className="text-mc-muted" />
            <h2 className="text-sm font-semibold text-gray-200">CurseForge Integration</h2>
            {data?.curseforge_api_key_set && (
              <span className="flex items-center gap-1 text-xs text-mc-green bg-mc-green/10 border border-mc-green/20 rounded-full px-2 py-0.5 ml-1">
                <CheckCircle2 size={10} />
                Active
              </span>
            )}
          </div>

          <div className="bg-mc-panel border border-mc-border rounded-lg p-4 space-y-4">
            <p className="text-xs text-mc-muted leading-relaxed">
              Needed for CurseForge mods and modpacks. Get a free key at{' '}
              <a
                href="https://console.curseforge.com/"
                target="_blank"
                rel="noreferrer"
                className="text-mc-green hover:underline inline-flex items-center gap-0.5"
              >
                console.curseforge.com <ExternalLink size={10} />
              </a>
            </p>

            {data?.curseforge_api_key_set ? (
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-xs text-gray-400 bg-mc-dark border border-mc-border rounded-sm px-3 py-2 font-mono">
                  <CheckCircle2 size={12} className="text-mc-green shrink-0" />
                  API key is set
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={removeKey}
                    disabled={removing}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-sm text-xs text-red-400 hover:bg-red-500/10 border border-red-500/20 hover:border-red-500/40 transition-all duration-150 disabled:opacity-50"
                  >
                    <Trash2 size={12} />
                    {removing ? 'Removing…' : 'Remove key'}
                  </button>
                  <button
                    onClick={() => setData(d => d ? { ...d, curseforge_api_key_set: false } : d)}
                    className="text-xs text-mc-muted hover:text-gray-200 transition-colors px-2 py-1.5"
                  >
                    Replace key
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="relative">
                  <input
                    type={showKey ? 'text' : 'password'}
                    value={cfKey}
                    onChange={e => { setCfKey(e.target.value); setSaveResult(null); setKeyError(''); }}
                    aria-label="CurseForge API key"
                    onKeyDown={e => e.key === 'Enter' && saveKey()}
                    placeholder="Paste your API key…"
                    className="w-full bg-mc-dark border border-mc-field rounded-sm px-3 py-2 text-sm font-mono text-gray-200 placeholder-mc-muted focus:border-mc-green pr-10 transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowKey(v => !v)}
                    aria-label={showKey ? 'Hide key' : 'Show key'}
                    className="absolute right-2.5 max-md:right-0 top-1/2 -translate-y-1/2 text-mc-muted hover:text-gray-300 transition-colors"
                  >
                    {showKey ? <EyeOff size={14} /> : <Eye size={14} />}
                  </button>
                </div>

                <div className="flex items-center gap-3">
                  <button
                    onClick={saveKey}
                    disabled={!cfKey.trim() || saving}
                    className="px-4 py-1.5 rounded-sm text-sm bg-mc-green text-black font-medium hover:bg-mc-green/90 disabled:opacity-40 disabled:cursor-not-allowed transition-all duration-150"
                  >
                    {saving ? 'Checking…' : 'Save key'}
                  </button>

                  {saveResult === 'saved' && (
                    <span className="flex items-center gap-1 text-xs text-mc-green">
                      <CheckCircle2 size={12} /> Saved
                    </span>
                  )}
                </div>
              </div>
            )}
            {keyError && (
              <p role="alert" className="flex items-center gap-2 text-xs text-red-400"><AlertCircle size={12} className="shrink-0" aria-hidden /> {keyError}</p>
            )}
          </div>
        </section>

      </div>
    </div>
  );
}
