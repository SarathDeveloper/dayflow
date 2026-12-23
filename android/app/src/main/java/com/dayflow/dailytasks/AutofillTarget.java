package com.dayflow.dailytasks;

import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import okhttp3.HttpUrl;

/**
 * Where a password would go: a website in a trusted browser, or an app known by
 * its package and signing certificate. Decides which logins belong there, which
 * is what keeps a look-alike site or app from being offered a password.
 */
final class AutofillTarget {
    /** How Google Password Manager names an app login, and how Dayflow saves one. */
    private static final Pattern APP_LOGIN = Pattern.compile("^android://([^@/]+)@([^@/]+)/?$");

    /** Null for an app. */
    final String host;
    final boolean https;
    final String appPackage;
    /** Base64url SHA-512 of the app's signing certificate, without padding. */
    final String appHash;
    /** Shown to the person: the host, or the app's name. */
    final String label;

    private AutofillTarget(String host, boolean https, String appPackage, String appHash, String label) {
        this.host = host;
        this.https = https;
        this.appPackage = appPackage;
        this.appHash = appHash;
        this.label = label;
    }

    static AutofillTarget site(String host, boolean https) {
        HttpUrl url = HttpUrl.parse("https://" + host);
        return url == null ? null : new AutofillTarget(url.host(), https, null, null, withoutWww(url.host()));
    }

    static AutofillTarget app(String appPackage, String appHash, String label) {
        return new AutofillTarget(null, false, appPackage, withoutPadding(appHash), label);
    }

    boolean isApp() {
        return host == null;
    }

    /** What to store as the website of a login saved here. */
    String website() {
        return isApp() ? "android://" + appHash + "@" + appPackage + "/" : (https ? "https://" : "http://") + host + "/";
    }

    boolean matches(String website) {
        return rank(website) >= 0;
    }

    /** 0: this exact host or app. 1: another host of the same site. -1: does not belong here. */
    private int rank(String website) {
        String saved = website.trim();
        if (isApp()) {
            Matcher app = APP_LOGIN.matcher(saved);
            return app.matches() && appPackage.equals(app.group(2)) && appHash.equals(withoutPadding(app.group(1))) ? 0 : -1;
        }
        HttpUrl url = HttpUrl.parse(saved.contains("://") ? saved : "https://" + saved);
        // A password saved for https must never go to a page anyone on the network can alter.
        if (url == null || (url.isHttps() && !https)) return -1;
        if (withoutWww(url.host()).equals(withoutWww(host))) return 0;
        // Null for addresses and for public suffixes such as "co.in" or "github.io".
        String site = url.topPrivateDomain();
        HttpUrl here = HttpUrl.parse("https://" + host);
        return site != null && here != null && site.equals(here.topPrivateDomain()) ? 1 : -1;
    }

    /** The logins that belong here, exact host first. */
    List<VaultLogin> matching(List<VaultLogin> logins) {
        List<VaultLogin> exact = new ArrayList<>();
        List<VaultLogin> sameSite = new ArrayList<>();
        for (VaultLogin login : logins) {
            int rank = rank(login.website);
            if (rank == 0) exact.add(login);
            else if (rank == 1) sameSite.add(login);
        }
        exact.addAll(sameSite);
        return exact;
    }

    private static String withoutWww(String host) {
        return host.startsWith("www.") ? host.substring(4) : host;
    }

    private static String withoutPadding(String base64) {
        return base64.replaceAll("=+$", "");
    }
}
