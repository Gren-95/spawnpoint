import { useState } from 'react';
import { Smartphone } from 'lucide-react';
import { saveBedrockAddress } from '../../api/settings';
import { SettingsSection } from './SettingsSection';

export function BedrockSection({ initialAddress }: { initialAddress: string | null }) {
  const [address, setAddress] = useState(initialAddress ?? '');
  const [isSaving, setIsSaving] = useState(false);
  const [isSaved, setIsSaved] = useState(false);
  const [error, setError] = useState('');

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setIsSaving(true);
    setError('');
    try {
      await saveBedrockAddress(address.trim());
      setIsSaved(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setIsSaving(false);
    }
  }

  function change(value: string) {
    setAddress(value);
    setIsSaved(false);
  }

  return (
    <SettingsSection title="Bedrock" icon={Smartphone} description="The IP address players connect to. Use your public one for play over the internet. Requires restart.">
      <form onSubmit={save} className="flex gap-2">
        <input
          className="input flex-1" aria-label="Address for Bedrock players" placeholder="Empty finds your network address"
          value={address} onChange={(event) => change(event.target.value)}
        />
        <button type="submit" className="btn-primary" disabled={isSaving}>{isSaving ? 'Saving…' : 'Save'}</button>
      </form>
      <p role="status" className="text-xs text-mc-green empty:hidden">{isSaved && 'Saved'}</p>
      {error && <p role="alert" className="text-xs text-red-400">{error}</p>}
    </SettingsSection>
  );
}
