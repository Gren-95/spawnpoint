import { useState } from 'react';
import { Zap } from 'lucide-react';
import { saveFasterStart } from '../../api/settings';
import { Switch } from '../../components/ui/Switch';
import { SettingsSection } from './SettingsSection';

export function FasterStartSection({ isInitiallyOn }: { isInitiallyOn: boolean }) {
  const [isOn, setIsOn] = useState(isInitiallyOn);
  const [isSaving, setIsSaving] = useState(false);
  const [isSaved, setIsSaved] = useState(false);
  const [error, setError] = useState('');

  async function change(value: boolean) {
    setIsSaving(true);
    setIsSaved(false);
    setError('');
    try {
      await saveFasterStart(value);
      setIsOn(value);
      setIsSaved(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <SettingsSection
      title="Faster starts" icon={Zap}
      description="Servers start without waiting for updates to their Docker image. Those are used from the next start. On Java 21 and 25 this also keeps a file of about 30 MB per server."
    >
      <div className="flex items-center gap-3 text-sm text-gray-300">
        <Switch label="Start servers faster" checked={isOn} onChange={change} disabled={isSaving} />
        Start servers faster
      </div>
      <p role="status" className="text-xs text-mc-green empty:hidden">{isSaved && 'Saved'}</p>
      {error && <p role="alert" className="text-xs text-red-400">{error}</p>}
    </SettingsSection>
  );
}
