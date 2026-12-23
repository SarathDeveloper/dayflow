package com.dayflow.dailytasks;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertSame;

import com.dayflow.dailytasks.LoginForm.Field;
import com.dayflow.dailytasks.LoginForm.Kind;

import org.junit.Test;

import java.util.Arrays;

public class LoginFormTest {
    private static Field<String> html(String type, String name, String... hints) {
        Field<String> field = new Field<>();
        field.id = name;
        field.domain = "example.com";
        field.htmlType = type;
        field.name = name;
        field.hints = LoginForm.hints(hints);
        return field;
    }

    private static Field<String> typed(Field<String> field, String value) {
        field.value = value;
        return field;
    }

    @Test
    public void findsAPlainLoginForm() {
        Field<String> user = html("text", "user");
        Field<String> pass = html("password", "p");
        LoginForm<String> form = LoginForm.in(Arrays.asList(html("search", "q"), html("text", "first"), user, pass, html("text", "coupon")), "example.com");
        assertSame(user, form.username);
        assertSame(pass, form.password);
    }

    @Test
    public void ignoresFieldsInOtherFrames() {
        Field<String> ad = html("password", "p");
        ad.domain = "ads.example.net";
        LoginForm<String> form = LoginForm.in(Arrays.asList(ad, html("email", "email")), "example.com");
        assertNull(form.password);
        assertEquals("email", form.username.id);
    }

    @Test
    public void leavesCodesCardsAndPinsAlone() {
        assertEquals(Kind.NONE, LoginForm.kindOf(html("password", "x", "one-time-code")));
        assertEquals(Kind.NONE, LoginForm.kindOf(html("text", "loginOtp")));
        assertEquals(Kind.NONE, LoginForm.kindOf(html("text", "n", "cc-number")));
        assertEquals(Kind.NONE, LoginForm.kindOf(html("hidden", "user")));
        Field<String> pin = new Field<>();
        pin.inputType = 0x00000012; // number | numberPassword
        assertEquals(Kind.NONE, LoginForm.kindOf(pin));
    }

    @Test
    public void readsNativeFields() {
        Field<String> password = new Field<>();
        password.inputType = 0x00000081; // text | textPassword
        assertEquals(Kind.PASSWORD, LoginForm.kindOf(password));
        Field<String> email = new Field<>();
        email.inputType = 0x00000021; // text | textEmailAddress
        assertEquals(Kind.USERNAME, LoginForm.kindOf(email));
        assertEquals(Kind.PASSWORD, LoginForm.kindOf(html("text", "password-visible")));
        Field<String> plain = new Field<>();
        plain.inputType = 0x00020001; // text | textMultiLine: an EditText nobody configured
        assertSame(plain, LoginForm.in(Arrays.asList(plain, password), null).username);
    }

    @Test
    public void neverFillsTheOldPasswordIntoANewOne() {
        LoginForm<String> form = LoginForm.in(Arrays.asList(html("email", "e"), html("password", "a", "new-password")), "example.com");
        assertNull(form.password);
    }

    @Test
    public void savesTheNewPasswordOfAChangeForm() {
        Field<String> old = typed(html("password", "a"), "old");
        LoginForm<String> plain = LoginForm.in(Arrays.asList(old, typed(html("password", "b"), "new"), typed(html("password", "c"), "new")), "example.com");
        assertEquals("new", plain.passwordToSave());
        LoginForm<String> hinted = LoginForm.in(Arrays.asList(old, typed(html("password", "b", "new-password"), "fresh")), "example.com");
        assertEquals("fresh", hinted.passwordToSave());
        assertNull(LoginForm.in(Arrays.asList(html("password", "a")), "example.com").passwordToSave());
    }
}
