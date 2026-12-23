import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { addAutofillSaves, savePurpose } from './autofillSaves';
import type { AutofillSave } from './autofillSaves';
import { bytesToBase64, createAccountVault, encryptVaultBytes, entryRowId, openAccountVault, openVaultRecord } from './passwordVault';
import { deleteVaultRecord, newLocalVault, parseStoredVault } from './passwordVaultSync';
import type { LocalVaultState } from './passwordVaultSync';

const T1 = '2026-12-01T10:00:00.000Z';
const T2 = '2026-12-02T10:00:00.000Z';

async function vault() {
  const { header, key } = await createAccountVault(T1);
  return { state: newLocalVault(header), key, vaultId: header.vaultId };
}

async function save(vaultId: string, key: CryptoKey, id: string, login: object): Promise<AutofillSave> {
  const sealed = await encryptVaultBytes(key, new TextEncoder().encode(JSON.stringify(login)), savePurpose(vaultId, id));
  return { id, nonce: sealed.nonce, ciphertext: bytesToBase64(sealed.ciphertext) };
}

const read = (state: LocalVaultState, key: CryptoKey, id: string) =>
  openVaultRecord(state.header.vaultId, key, entryRowId(id), state.entries[entryRowId(id)]);

const login = { title: 'example.com', website: 'https://example.com/', username: 'asha', password: 'Sample-1' };

describe('addAutofillSaves', () => {
  it('adds a new login once, ready to sync', async () => {
    const { state, key, vaultId } = await vault();
    const saves = [await save(vaultId, key, 's1', login)];
    const added = await addAutofillSaves(state, key, saves, T1);
    expect(await read(added, key, 's1')).toMatchObject({ ...login, passwordChangedAt: T1 });
    expect(added.dirty).toContain('vault-s1');
    expect(await addAutofillSaves(added, key, saves, T2)).toBe(added);
    const deleted = deleteVaultRecord(added, 'vault-s1', T2);
    expect(await addAutofillSaves(deleted, key, saves, T2)).toBe(deleted);
  });

  it('updates a password and keeps the old one in the history', async () => {
    const { state, key, vaultId } = await vault();
    const first = await addAutofillSaves(state, key, [await save(vaultId, key, 's1', login)], T1);
    const change = [await save(vaultId, key, 's2', { ...login, password: 'Sample-2', entryId: 's1' })];
    const next = await addAutofillSaves(first, key, change, T2);
    expect(Object.keys(next.entries)).toEqual(['vault-s1']);
    expect(next.entries['vault-s1'].updatedAt).toBe(T2);
    expect(await read(next, key, 's1')).toMatchObject({ password: 'Sample-2', history: [{ password: 'Sample-1', changedAt: T2 }] });
    expect(await addAutofillSaves(next, key, change, T2)).toBe(next);
  });

  it('keeps the login when the one it updates is gone', async () => {
    const { state, key, vaultId } = await vault();
    const next = await addAutofillSaves(state, key, [await save(vaultId, key, 's2', { ...login, entryId: 'gone' })], T1);
    expect(await read(next, key, 's2')).toMatchObject(login);
  });

  it('skips saves made for another vault', async () => {
    const mine = await vault();
    const other = await vault();
    expect(await addAutofillSaves(mine.state, mine.key, [await save(other.vaultId, other.key, 's1', login)], T1)).toBe(mine.state);
  });
});

it('the fixture shared with VaultReaderTest.java is a vault this app can open', async () => {
  const stored = parseStoredVault(readFileSync('android/app/src/test/resources/autofill-vault.json', 'utf8'));
  if (stored.kind !== 'synced') throw new Error('Not a synced vault.');
  const key = await openAccountVault(stored.state.header);
  expect(Object.keys(stored.state.entries)).toHaveLength(3);
  expect(await read(stored.state, key, 'login-1')).toMatchObject({ username: 'asha', password: 'Sample-Pass-é-1' });
});
