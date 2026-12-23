package com.dayflow.dailytasks;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertNull;

import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Test;

import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.Scanner;

public class VaultReaderTest {
    /** Written by lib/passwordVault.ts with made-up logins: see lib/autofillSaves.test.ts. */
    private static String fixture() {
        InputStream input = VaultReaderTest.class.getResourceAsStream("/autofill-vault.json");
        return new Scanner(input, StandardCharsets.UTF_8.name()).useDelimiter("\\A").next();
    }

    @Test
    public void readsLoginsTheAppWrote() {
        VaultReader vault = VaultReader.open(fixture());
        assertNotNull(vault);
        // The note and the trashed login are left out.
        assertEquals(1, vault.logins.size());
        assertEquals("Sample-Pass-é-1", vault.logins.get(0).password);
        assertEquals("asha", vault.logins.get(0).username);
    }

    @Test
    public void showsSavesBeforeTheAppPicksThemUp() throws Exception {
        VaultReader vault = VaultReader.open(fixture());
        JSONObject update = new JSONObject().put("website", "https://example.com/").put("title", "x").put("username", "asha")
            .put("password", "changed").put("entryId", vault.logins.get(0).id);
        JSONObject added = new JSONObject().put("website", "https://new.example/").put("title", "New").put("username", "u").put("password", "p");
        vault.addSaves(new JSONArray().put(vault.sealSave("s1", update)).put(vault.sealSave("s2", added))
            .put(vault.sealSave("s3", added).put("id", "moved")));
        assertEquals(2, vault.logins.size());
        assertEquals("changed", vault.logins.get(0).password);
        assertEquals("s2", vault.logins.get(1).id);
    }

    @Test
    public void refusesVaultsItCannotOpen() throws Exception {
        assertNull(VaultReader.open(null));
        assertNull(VaultReader.open("{"));
        JSONObject locked = new JSONObject(fixture());
        locked.getJSONObject("header").remove("key");
        assertNull(VaultReader.open(locked.toString()));
        JSONObject altered = new JSONObject(fixture());
        JSONObject entries = altered.getJSONObject("entries");
        entries.getJSONObject("vault-login-1").put("updatedAt", "2030-01-01T00:00:00.000Z");
        assertEquals(0, VaultReader.open(altered.toString()).logins.size());
    }
}
