/**
 * Logins saved by Android autofill, waiting to join the vault. The native side
 * (VaultReader.java) encrypts each with the vault's data key and never writes
 * the vault itself; this puts them in. Pure: no storage, no network.
 */
import {
  applyEntryEdit, base64ToBytes, checkVaultEntry, decryptVaultBytes, entryRowId, openVaultRecord, sealVaultRecord,
} from './passwordVault';
import type { VaultEntry } from './passwordVault';
import { putVaultRecord } from './passwordVaultSync';
import type { LocalVaultState } from './passwordVaultSync';

export interface AutofillSave {
  /** Becomes the id of a new login, so adding the same save twice changes nothing. */
  id: string;
  nonce: string;
  ciphertext: string;
}

interface SavedLogin {
  title: string;
  website: string;
  username: string;
  password: string;
  /** The login whose password this replaces. */
  entryId?: string;
}

/** Must match VaultReader.cipher in Java. */
export function savePurpose(vaultId: string, id: string): string {
  return `dayflow-password-vault:v2:${vaultId}:autofill:${id}`;
}

async function openSave(vaultId: string, key: CryptoKey, save: AutofillSave): Promise<SavedLogin | null> {
  try {
    const sealed = { nonce: save.nonce, ciphertext: base64ToBytes(save.ciphertext) };
    const bytes = await decryptVaultBytes(key, sealed, savePurpose(vaultId, save.id));
    return JSON.parse(new TextDecoder().decode(bytes)) as SavedLogin;
  } catch {
    return null;
  }
}

/** `state` with the saves added. One that this vault cannot open is skipped. */
export async function addAutofillSaves(
  state: LocalVaultState, key: CryptoKey, saves: AutofillSave[], now: string,
): Promise<LocalVaultState> {
  let next = state;
  const { vaultId } = state.header;
  for (const save of saves) {
    const login = await openSave(vaultId, key, save);
    if (!login) continue;
    const rowId = entryRowId(login.entryId ?? save.id);
    const record = next.entries[rowId];
    let previous: VaultEntry | undefined;
    if (login.entryId && record) previous = await openVaultRecord(vaultId, key, rowId, record).catch(() => undefined);
    if (previous?.trashedAt) previous = undefined;
    // Already added, or deleted since.
    const newRow = entryRowId(save.id);
    if (!previous && (next.entries[newRow] || next.tombstones[newRow])) continue;
    if (previous?.password === login.password) continue;
    const entry = previous
      ? { ...previous, password: login.password }
      : {
        id: save.id, title: login.title, website: login.website, username: login.username, password: login.password, notes: '',
      };
    try {
      const edited = applyEntryEdit(previous, checkVaultEntry(entry), now);
      next = putVaultRecord(next, entryRowId(edited.id), await sealVaultRecord(vaultId, key, edited, now));
    } catch {
      // Not a login the vault accepts.
    }
  }
  return next;
}
