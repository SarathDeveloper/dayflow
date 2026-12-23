package com.dayflow.dailytasks;

import android.text.InputType;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.Objects;

/** Finds the username and password fields among a screen's inputs. */
final class LoginForm<T> {
    enum Kind { NONE, TEXT, USERNAME, PASSWORD, NEW_PASSWORD }

    /** One input, reduced to what tells its purpose. `T` is its autofill id. */
    static final class Field<T> {
        T id;
        /** The web page (or frame) it is in; null in a native screen. */
        String domain;
        String scheme;
        List<String> hints = new ArrayList<>();
        int inputType;
        /** The type attribute of an HTML input; null for a native view. */
        String htmlType;
        /** Its name, id and label, for screens without hints. */
        String name = "";
        boolean focused;
        String value;
    }

    /** Null when the screen has none, or the page leaves it out (a two-step sign-in). */
    Field<T> username;
    /** Where the existing password goes. */
    Field<T> password;
    final List<Field<T>> passwords = new ArrayList<>();
    final List<Field<T>> newPasswords = new ArrayList<>();

    static Kind kindOf(Field<?> field) {
        for (String raw : field.hints) {
            String hint = raw.toLowerCase(Locale.ROOT).replace("-", "").replace("_", "");
            if (hint.contains("onetimecode") || hint.contains("otp") || hint.startsWith("cc") || hint.startsWith("creditcard")) return Kind.NONE;
            if (hint.equals("newpassword")) return Kind.NEW_PASSWORD;
            if (hint.equals("password") || hint.equals("currentpassword")) return Kind.PASSWORD;
            if (hint.equals("username") || hint.equals("newusername") || hint.equals("email") || hint.equals("emailaddress")) return Kind.USERNAME;
        }
        String name = field.name.toLowerCase(Locale.ROOT);
        if (name.contains("captcha") || name.contains("otp") || name.contains("search")) return Kind.NONE;
        // Pages that offer "show password" turn the field into a plain text input.
        boolean named = name.contains("password") || name.contains("passwd") || name.contains("pwd");
        if (field.htmlType != null) {
            switch (field.htmlType.toLowerCase(Locale.ROOT)) {
                case "password": return Kind.PASSWORD;
                case "email": return Kind.USERNAME;
                case "": case "text": case "tel": return named ? Kind.PASSWORD : Kind.TEXT;
                default: return Kind.NONE;
            }
        }
        int variation = field.inputType & InputType.TYPE_MASK_VARIATION;
        switch (field.inputType & InputType.TYPE_MASK_CLASS) {
            case InputType.TYPE_CLASS_TEXT:
                if (variation == InputType.TYPE_TEXT_VARIATION_PASSWORD || variation == InputType.TYPE_TEXT_VARIATION_WEB_PASSWORD) return Kind.PASSWORD;
                if (named) return Kind.PASSWORD;
                if (variation == InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS || variation == InputType.TYPE_TEXT_VARIATION_WEB_EMAIL_ADDRESS) return Kind.USERNAME;
                // Multi-line is what a plain EditText starts as, so it says nothing.
                return Kind.TEXT;
            case InputType.TYPE_CLASS_PHONE:
                return Kind.TEXT;
            case InputType.TYPE_CLASS_NUMBER:
                // A number-only secret is usually a PIN or a one-time code.
                return named ? Kind.PASSWORD : Kind.NONE;
            default:
                return Kind.NONE;
        }
    }

    /**
     * The login fields in the same page or frame as `domain`, in screen order.
     * Other frames are left out: an embedded ad must never receive a password.
     */
    static <T> LoginForm<T> in(List<Field<T>> fields, String domain) {
        LoginForm<T> form = new LoginForm<>();
        Field<T> before = null;
        for (Field<T> field : fields) {
            if (!Objects.equals(domain, field.domain)) continue;
            switch (kindOf(field)) {
                case PASSWORD: form.passwords.add(field); break;
                case NEW_PASSWORD: form.newPasswords.add(field); break;
                case USERNAME: if (form.username == null || field.focused) form.username = field; break;
                case TEXT: if (!form.hasPassword()) before = field; break;
                default: break;
            }
        }
        // No field says it is the username: take the one just above the password.
        if (form.username == null && form.hasPassword()) form.username = before;
        if (!form.passwords.isEmpty()) form.password = form.passwords.get(0);
        return form;
    }

    boolean hasPassword() {
        return !passwords.isEmpty() || !newPasswords.isEmpty();
    }

    boolean includes(Field<T> field) {
        return field == username || passwords.contains(field) || newPasswords.contains(field);
    }

    /** The password to save: the new one on a change-password form. Null when nothing was typed. */
    String passwordToSave() {
        for (Field<T> field : newPasswords) if (hasValue(field)) return field.value;
        List<String> typed = new ArrayList<>();
        for (Field<T> field : passwords) if (hasValue(field)) typed.add(field.value);
        if (typed.isEmpty()) return null;
        // "New" and "repeat new" are the pair that agrees; the old one stands alone.
        for (int index = 1; index < typed.size(); index++) {
            if (typed.subList(0, index).contains(typed.get(index))) return typed.get(index);
        }
        return typed.get(typed.size() - 1);
    }

    /** Whether this was typed in one of the password fields. */
    boolean typed(String password) {
        for (Field<T> field : passwords) if (password.equals(field.value)) return true;
        return false;
    }

    static boolean hasValue(Field<?> field) {
        return field != null && field.value != null && !field.value.isEmpty();
    }

    static List<String> hints(String... values) {
        return new ArrayList<>(Arrays.asList(values));
    }
}
