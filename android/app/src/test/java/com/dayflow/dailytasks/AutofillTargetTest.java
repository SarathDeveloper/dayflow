package com.dayflow.dailytasks;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

import java.util.Arrays;

public class AutofillTargetTest {
    private static boolean fills(String saved, String host) {
        return AutofillTarget.site(host, true).matches(saved);
    }

    @Test
    public void fillsTheSameSite() {
        assertTrue(fills("https://accounts.google.com/signin", "accounts.google.com"));
        assertTrue(fills("google.com", "accounts.google.com"));
        assertTrue(fills("https://www.sbi.co.in/", "retail.sbi.co.in"));
        assertTrue(fills("HTTPS://Example.com", "www.example.com"));
    }

    @Test
    public void neverFillsAnotherSite() {
        assertFalse(fills("https://google.com", "google.com.evil.example"));
        assertFalse(fills("https://google.com", "notgoogle.com"));
        assertFalse(fills("https://google.com", "goog1e.com"));
        // Same public suffix, different owners.
        assertFalse(fills("https://hdfc.co.in", "evil.co.in"));
        assertFalse(fills("https://alice.github.io", "mallory.github.io"));
        assertFalse(fills("https://co.in", "evil.co.in"));
        assertFalse(fills("https://192.168.1.1", "192.168.1.2"));
        assertFalse(fills("https://good.example@evil.com/", "good.example"));
        assertFalse(fills("", "example.com"));
        assertFalse(fills("My bank", "example.com"));
    }

    @Test
    public void neverSendsAnHttpsPasswordToAnHttpPage() {
        assertFalse(AutofillTarget.site("example.com", false).matches("https://example.com"));
        assertFalse(AutofillTarget.site("example.com", false).matches("example.com"));
        assertTrue(AutofillTarget.site("192.168.1.1", false).matches("http://192.168.1.1/login"));
    }

    @Test
    public void appsMatchByPackageAndCertificate() {
        AutofillTarget app = AutofillTarget.app("com.example.app", "aGFzaA==", "Example");
        assertTrue(app.matches("android://aGFzaA==@com.example.app/"));
        assertTrue(app.matches(app.website()));
        assertFalse(app.matches("android://b3RoZXI=@com.example.app/"));
        assertFalse(app.matches("android://aGFzaA==@com.example.other/"));
        assertFalse(app.matches("https://example.com"));
        assertFalse(AutofillTarget.site("com.example.app", true).matches(app.website()));
    }

    @Test
    public void listsTheExactHostFirst() {
        VaultLogin wide = new VaultLogin("1", "A", "https://example.com", "a", "x");
        VaultLogin exact = new VaultLogin("2", "B", "https://shop.example.com", "b", "x");
        VaultLogin other = new VaultLogin("3", "C", "https://example.org", "c", "x");
        assertEquals(Arrays.asList(exact, wide), AutofillTarget.site("shop.example.com", true).matching(Arrays.asList(wide, exact, other)));
    }
}
