import { TYPE_LABELS } from '../pages/forms/shared';

/** For example "NeoForge 1.21.4". */
export function describeServer({ type, mcVersion }: { type: string; mcVersion: string }): string {
  return `${TYPE_LABELS[type]} ${mcVersion}`;
}
