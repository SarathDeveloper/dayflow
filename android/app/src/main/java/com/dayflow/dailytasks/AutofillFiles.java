package com.dayflow.dailytasks;

import android.content.Context;
import android.content.SharedPreferences;
import android.util.AtomicFile;

import androidx.annotation.RequiresApi;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.File;
import java.io.FileNotFoundException;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.Collection;

/**
 * Autofill's own files. Saved logins wait, encrypted, in an inbox until the web
 * layer puts them in the vault: the vault file has one writer, so a save made
 * while the app is open cannot overwrite an edit.
 */
final class AutofillFiles {
    private static final int MAX_SAVES = 200;

    private AutofillFiles() {}

    static AtomicFile vault(Context context) {
        return new AtomicFile(new File(context.getNoBackupFilesDir(), "password-vault.v1"));
    }

    private static AtomicFile inbox(Context context) {
        return new AtomicFile(new File(context.getNoBackupFilesDir(), "password-vault-autofill.v1"));
    }

    private static String read(AtomicFile file) throws IOException {
        try {
            return new String(file.readFully(), StandardCharsets.UTF_8);
        } catch (FileNotFoundException missing) {
            return null;
        }
    }

    /** The vault with waiting saves applied; null when there is none to fill from. */
    @RequiresApi(28)
    static VaultReader openVault(Context context) {
        synchronized (PasswordVaultPlugin.FILE_LOCK) {
            try {
                VaultReader vault = VaultReader.open(read(vault(context)));
                if (vault != null) vault.addSaves(saves(context));
                return vault;
            } catch (IOException error) {
                return null;
            }
        }
    }

    static JSONArray saves(Context context) throws IOException {
        synchronized (PasswordVaultPlugin.FILE_LOCK) {
            String text = read(inbox(context));
            try {
                return text == null ? new JSONArray() : new JSONArray(text);
            } catch (JSONException damaged) {
                return new JSONArray();
            }
        }
    }

    static void addSave(Context context, JSONObject sealed) throws IOException {
        synchronized (PasswordVaultPlugin.FILE_LOCK) {
            JSONArray items = saves(context);
            if (items.length() >= MAX_SAVES) throw new IOException("Too many saves are waiting.");
            writeSaves(context, items.put(sealed));
        }
    }

    static void removeSaves(Context context, Collection<String> ids) throws IOException {
        synchronized (PasswordVaultPlugin.FILE_LOCK) {
            JSONArray items = saves(context);
            JSONArray kept = new JSONArray();
            for (int index = 0; index < items.length(); index++) {
                JSONObject item = items.optJSONObject(index);
                if (item != null && !ids.contains(item.optString("id"))) kept.put(item);
            }
            if (kept.length() == 0) inbox(context).delete();
            else writeSaves(context, kept);
        }
    }

    static void deleteSaves(Context context) {
        synchronized (PasswordVaultPlugin.FILE_LOCK) {
            inbox(context).delete();
        }
    }

    private static void writeSaves(Context context, JSONArray items) throws IOException {
        AtomicFile file = inbox(context);
        FileOutputStream output = file.startWrite();
        try {
            output.write(items.toString().getBytes(StandardCharsets.UTF_8));
            file.finishWrite(output);
        } catch (IOException error) {
            file.failWrite(output);
            throw error;
        }
    }

    // Logins the person chose for an app, by the app's package and certificate.
    // Apps only: a website is never remembered this way.

    private static SharedPreferences links(Context context) {
        return context.getSharedPreferences("dayflow_autofill_apps", Context.MODE_PRIVATE);
    }

    static String linkedLogin(Context context, AutofillTarget target) {
        return target.isApp() ? links(context).getString(target.website(), null) : null;
    }

    static void linkLogin(Context context, AutofillTarget target, String loginId) {
        if (target.isApp()) links(context).edit().putString(target.website(), loginId).apply();
    }
}
