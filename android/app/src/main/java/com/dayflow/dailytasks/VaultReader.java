package com.dayflow.dailytasks;

import androidx.annotation.RequiresApi;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.SecureRandom;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Base64;
import java.util.Iterator;
import java.util.List;

import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;

/**
 * Reads the vault file the web layer writes (LocalVaultState in
 * lib/passwordVaultSync.ts) for autofill. The format, and the additional data
 * bound to each record, must match recordContext in lib/passwordVault.ts.
 *
 * Autofill never writes the vault: a saved login goes, encrypted with the same
 * key, to an inbox that the web layer moves into the vault (lib/autofillSaves.ts).
 */
@RequiresApi(26)
final class VaultReader {
    private static final String FORMAT = "dayflow-password-vault-local";
    private static final String ROW_PREFIX = "vault-";

    final String vaultId;
    final List<VaultLogin> logins = new ArrayList<>();
    private final SecretKeySpec key;

    private VaultReader(String vaultId, SecretKeySpec key) {
        this.vaultId = vaultId;
        this.key = key;
    }

    /** Null when there is no vault that opens without a passphrase. */
    static VaultReader open(String text) {
        if (text == null || text.isEmpty()) return null;
        try {
            JSONObject state = new JSONObject(text);
            JSONObject header = state.optJSONObject("header");
            if (!FORMAT.equals(state.optString("format")) || state.optInt("version") != 2 || header == null || !header.has("key")) return null;
            byte[] raw = Base64.getDecoder().decode(header.getString("key"));
            if (raw.length != 32) return null;
            VaultReader vault = new VaultReader(header.getString("vaultId"), new SecretKeySpec(raw, "AES"));
            Arrays.fill(raw, (byte) 0);
            JSONObject entries = state.optJSONObject("entries");
            if (entries != null) {
                for (Iterator<String> ids = entries.keys(); ids.hasNext(); ) vault.addEntry(ids.next(), entries);
            }
            return vault;
        } catch (JSONException | IllegalArgumentException error) {
            return null;
        }
    }

    private void addEntry(String rowId, JSONObject entries) {
        try {
            JSONObject record = entries.getJSONObject(rowId);
            JSONObject entry = decrypt(record, "entry:" + rowId + ":" + record.getString("updatedAt"));
            if (!rowId.equals(ROW_PREFIX + entry.getString("id")) || entry.has("trashedAt") || !"login".equals(entry.optString("kind", "login"))) return;
            logins.add(new VaultLogin(entry.getString("id"), entry.getString("title"), entry.getString("website"),
                entry.getString("username"), entry.getString("password")));
        } catch (JSONException | GeneralSecurityException | IllegalArgumentException ignored) {
            // The vault screen reports records that cannot be decrypted.
        }
    }

    /** A login saved by autofill, sealed for the inbox. */
    JSONObject sealSave(String id, JSONObject save) throws GeneralSecurityException, JSONException {
        byte[] nonce = new byte[12];
        new SecureRandom().nextBytes(nonce);
        Cipher cipher = cipher(Cipher.ENCRYPT_MODE, nonce, "autofill:" + id);
        byte[] sealed = cipher.doFinal(save.toString().getBytes(StandardCharsets.UTF_8));
        return new JSONObject()
            .put("id", id)
            .put("nonce", Base64.getEncoder().encodeToString(nonce))
            .put("ciphertext", Base64.getEncoder().encodeToString(sealed));
    }

    /** Shows logins still in the inbox as if they were in the vault already. */
    void addSaves(JSONArray items) {
        for (int index = 0; index < items.length(); index++) {
            try {
                JSONObject item = items.getJSONObject(index);
                JSONObject save = decrypt(item, "autofill:" + item.getString("id"));
                String replaces = save.optString("entryId", "");
                boolean replaced = false;
                for (int at = 0; at < logins.size() && !replaced; at++) {
                    if (!logins.get(at).id.equals(replaces)) continue;
                    logins.set(at, logins.get(at).withPassword(save.getString("password")));
                    replaced = true;
                }
                if (!replaced) {
                    logins.add(new VaultLogin(item.getString("id"), save.getString("title"), save.getString("website"),
                        save.getString("username"), save.getString("password")));
                }
            } catch (JSONException | GeneralSecurityException | IllegalArgumentException ignored) {
                // Sealed for another vault: leave it out.
            }
        }
    }

    private JSONObject decrypt(JSONObject sealed, String purpose) throws JSONException, GeneralSecurityException {
        Cipher cipher = cipher(Cipher.DECRYPT_MODE, Base64.getDecoder().decode(sealed.getString("nonce")), purpose);
        byte[] bytes = cipher.doFinal(Base64.getDecoder().decode(sealed.getString("ciphertext")));
        try {
            return new JSONObject(new String(bytes, StandardCharsets.UTF_8));
        } finally {
            Arrays.fill(bytes, (byte) 0);
        }
    }

    private Cipher cipher(int mode, byte[] nonce, String purpose) throws GeneralSecurityException {
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(mode, key, new GCMParameterSpec(128, nonce));
        cipher.updateAAD(("dayflow-password-vault:v2:" + vaultId + ":" + purpose).getBytes(StandardCharsets.UTF_8));
        return cipher;
    }
}
