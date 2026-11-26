import {
  AppChannel,
  migrateAndValidateSaveEnvelope,
  SaveMigrationResult,
  SaveSlotMeta,
  SaveStateEnvelope,
} from '../shared/saveState';

export const APP_CHANNEL: AppChannel =
  import.meta.env.VITE_APP_CHANNEL === 'stable' ? 'stable' : 'dev';

export const BUILD_COMMIT: string = import.meta.env.VITE_BUILD_COMMIT || 'dev-live';
export const BUILD_TIME: string = import.meta.env.VITE_BUILD_TIME || '';

export const AUTOSAVE_SLOT_ID = 'autosave';
export const QUICKSAVE_SLOT_ID = 'quicksave';

/**
 * Browser-side Save State persistence manager backed by channel-namespaced `localStorage`
 * plus `.forgegrid.json` file export/import.
 *
 * Because Stable (:5174) and Dev (:5173) run on separate origins AND separate channel keys,
 * long-run Stable saves can never be overwritten or corrupted by Dev iterations.
 */
export class ClientSaveManager {
  private readonly indexKey: string;
  private readonly slotPrefix: string;

  constructor(public readonly channel: AppChannel = APP_CHANNEL) {
    const base = `forgegrid:${channel}:saves:v1`;
    this.indexKey = `${base}:index`;
    this.slotPrefix = `${base}:slot:`;
  }

  public listSlots(): SaveSlotMeta[] {
    try {
      const raw = window.localStorage.getItem(this.indexKey);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return (parsed as SaveSlotMeta[])
        .filter((s) => s && typeof s.id === 'string')
        .sort((a, b) => (b.savedAtIso || '').localeCompare(a.savedAtIso || ''));
    } catch {
      return [];
    }
  }

  public getMostRecentSlotMeta(): SaveSlotMeta | null {
    const slots = this.listSlots();
    return slots.length > 0 ? slots[0] : null;
  }

  public hasSlot(slotId: string): boolean {
    return this.listSlots().some((s) => s.id === slotId);
  }

  public saveSlot(envelope: SaveStateEnvelope): { ok: true } | { ok: false; error: string } {
    try {
      const payload = JSON.stringify(envelope);
      window.localStorage.setItem(this.slotPrefix + envelope.meta.id, payload);

      const slots = this.listSlots().filter((s) => s.id !== envelope.meta.id);
      slots.unshift(envelope.meta);
      window.localStorage.setItem(this.indexKey, JSON.stringify(slots));
      return { ok: true };
    } catch (err) {
      const msg =
        err instanceof Error && err.name === 'QuotaExceededError'
          ? 'Browser storage quota exceeded — delete an older save slot or export to JSON.'
          : err instanceof Error
            ? err.message
            : 'Failed to write save state.';
      return { ok: false, error: msg };
    }
  }

  public loadSlot(slotId: string, localPlayerId = 'player_local'): SaveMigrationResult {
    try {
      const raw = window.localStorage.getItem(this.slotPrefix + slotId);
      if (!raw) {
        return { ok: false, error: `Save slot "${slotId}" was not found.` };
      }
      const parsed = JSON.parse(raw);
      return migrateAndValidateSaveEnvelope(parsed, localPlayerId);
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? `Corrupt save JSON: ${err.message}` : 'Corrupt save data.',
      };
    }
  }

  public deleteSlot(slotId: string): boolean {
    try {
      window.localStorage.removeItem(this.slotPrefix + slotId);
      const next = this.listSlots().filter((s) => s.id !== slotId);
      window.localStorage.setItem(this.indexKey, JSON.stringify(next));
      return true;
    } catch {
      return false;
    }
  }

  public exportSlotToFile(slotId: string): boolean {
    try {
      const raw = window.localStorage.getItem(this.slotPrefix + slotId);
      if (!raw) return false;
      const meta = this.listSlots().find((s) => s.id === slotId);
      const safeName = (meta?.name || slotId)
        .toLowerCase()
        .replace(/[^a-z0-9_-]+/g, '_')
        .replace(/^_+|_+$/g, '') || 'forgegrid_save';
      const blob = new Blob([raw], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${safeName}.forgegrid.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      return true;
    } catch {
      return false;
    }
  }

  public parseImportedFileText(text: string, localPlayerId = 'player_local'): SaveMigrationResult {
    try {
      const parsed = JSON.parse(text);
      return migrateAndValidateSaveEnvelope(parsed, localPlayerId);
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? `Invalid JSON file: ${err.message}` : 'Invalid JSON file.',
      };
    }
  }

  public estimateStorageBytes(): number {
    let total = 0;
    try {
      const idx = window.localStorage.getItem(this.indexKey);
      if (idx) total += idx.length * 2;
      for (const s of this.listSlots()) {
        const raw = window.localStorage.getItem(this.slotPrefix + s.id);
        if (raw) total += raw.length * 2;
      }
    } catch {
      // Ignore storage access errors
    }
    return total;
  }
}
