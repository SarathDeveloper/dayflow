package com.dayflow.dailytasks;

/** One decrypted login of the password vault. */
final class VaultLogin {
    final String id;
    final String title;
    final String website;
    final String username;
    final String password;

    VaultLogin(String id, String title, String website, String username, String password) {
        this.id = id;
        this.title = title;
        this.website = website;
        this.username = username;
        this.password = password;
    }

    VaultLogin withPassword(String next) {
        return new VaultLogin(id, title, website, username, next);
    }
}
