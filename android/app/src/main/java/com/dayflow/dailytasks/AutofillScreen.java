package com.dayflow.dailytasks;

import android.app.assist.AssistStructure;
import android.app.assist.AssistStructure.ViewNode;
import android.content.Context;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.content.pm.SigningInfo;
import android.util.Base64;
import android.util.Pair;
import android.view.View;
import android.view.ViewStructure;
import android.view.autofill.AutofillId;

import androidx.annotation.RequiresApi;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

/** One screen as Android describes it to autofill: who shows it, and its login form. */
@RequiresApi(28)
final class AutofillScreen {
    final AutofillTarget target;
    final LoginForm<AutofillId> form;

    private AutofillScreen(AutofillTarget target, LoginForm<AutofillId> form) {
        this.target = target;
        this.form = form;
    }

    /** Null when the screen has no login form, or cannot be identified. */
    static AutofillScreen read(Context context, AssistStructure structure, AutofillId focusedId) {
        String appPackage = structure.getActivityComponent().getPackageName();
        if (appPackage.equals(context.getPackageName())) return null;
        List<LoginForm.Field<AutofillId>> fields = new ArrayList<>();
        for (int index = 0; index < structure.getWindowNodeCount(); index++) {
            collect(structure.getWindowNodeAt(index).getRootViewNode(), null, null, fields);
        }
        LoginForm.Field<AutofillId> focused = null;
        LoginForm.Field<AutofillId> firstPassword = null;
        for (LoginForm.Field<AutofillId> field : fields) {
            if (focusedId != null) field.focused = focusedId.equals(field.id);
            if (field.focused) focused = field;
            if (firstPassword == null && LoginForm.kindOf(field) == LoginForm.Kind.PASSWORD) firstPassword = field;
        }
        LoginForm.Field<AutofillId> anchor = focused != null ? focused : firstPassword;
        if (anchor == null) return null;
        LoginForm<AutofillId> form = LoginForm.in(fields, anchor.domain);
        if ((form.username == null && !form.hasPassword()) || (focused != null && !form.includes(focused))) return null;
        AutofillTarget target = targetOf(context, appPackage, anchor);
        return target == null ? null : new AutofillScreen(target, form);
    }

    private static void collect(ViewNode node, String domain, String scheme, List<LoginForm.Field<AutofillId>> fields) {
        if (node.getWebDomain() != null) {
            domain = node.getWebDomain();
            scheme = node.getWebScheme();
        }
        boolean editable = node.getAutofillType() == View.AUTOFILL_TYPE_TEXT;
        if (node.getAutofillId() != null && editable && node.getVisibility() == View.VISIBLE && node.isEnabled()) {
            LoginForm.Field<AutofillId> field = new LoginForm.Field<>();
            field.id = node.getAutofillId();
            field.domain = domain;
            field.scheme = scheme;
            if (node.getAutofillHints() != null) field.hints.addAll(Arrays.asList(node.getAutofillHints()));
            field.inputType = node.getInputType();
            field.focused = node.isFocused();
            StringBuilder name = new StringBuilder();
            if (node.getIdEntry() != null) name.append(node.getIdEntry());
            if (node.getHint() != null) name.append(' ').append(node.getHint());
            ViewStructure.HtmlInfo html = node.getHtmlInfo();
            if (html != null) {
                field.htmlType = "";
                if (html.getAttributes() != null) {
                    for (Pair<String, String> attribute : html.getAttributes()) {
                        if (attribute.first == null || attribute.second == null) continue;
                        switch (attribute.first) {
                            case "type": field.htmlType = attribute.second; break;
                            case "autocomplete": field.hints.addAll(Arrays.asList(attribute.second.split("\\s+"))); break;
                            case "name": case "id": case "label": name.append(' ').append(attribute.second); break;
                            default: break;
                        }
                    }
                }
            }
            field.name = name.toString();
            if (node.getAutofillValue() != null && node.getAutofillValue().isText()) {
                field.value = node.getAutofillValue().getTextValue().toString();
            }
            fields.add(field);
        }
        for (int index = 0; index < node.getChildCount(); index++) collect(node.getChildAt(index), domain, scheme, fields);
    }

    /**
     * The website only if a known browser reports it. Any other app could claim
     * to show any site, so its logins are looked up by the app itself.
     */
    private static AutofillTarget targetOf(Context context, String appPackage, LoginForm.Field<AutofillId> field) {
        PackageManager packages = context.getPackageManager();
        try {
            PackageInfo info = packages.getPackageInfo(appPackage, PackageManager.GET_SIGNING_CERTIFICATES);
            SigningInfo signing = info.signingInfo;
            if (signing == null || signing.hasMultipleSigners()) return null;
            JSONArray browser = trustedBrowsers(context).optJSONArray(appPackage);
            if (browser != null) {
                boolean known = false;
                for (Signature certificate : signing.getSigningCertificateHistory()) {
                    String digest = hex(MessageDigest.getInstance("SHA-256").digest(certificate.toByteArray()));
                    for (int index = 0; index < browser.length(); index++) known |= digest.equals(browser.optString(index));
                }
                if (!known || field.domain == null) return null;
                return AutofillTarget.site(field.domain, "https".equals(field.scheme));
            }
            byte[] hash = MessageDigest.getInstance("SHA-512").digest(signing.getApkContentsSigners()[0].toByteArray());
            CharSequence label = info.applicationInfo == null ? appPackage : packages.getApplicationLabel(info.applicationInfo);
            return AutofillTarget.app(appPackage, Base64.encodeToString(hash, Base64.URL_SAFE | Base64.NO_WRAP), label.toString());
        } catch (PackageManager.NameNotFoundException | NoSuchAlgorithmException | IOException | JSONException error) {
            return null;
        }
    }

    /** Release certificates of browsers, from Google's list of apps trusted to name the site they show. */
    private static JSONObject trustedBrowsers(Context context) throws IOException, JSONException {
        try (InputStream input = context.getAssets().open("trusted_browsers.json")) {
            ByteArrayOutputStream bytes = new ByteArrayOutputStream();
            byte[] buffer = new byte[8192];
            for (int read = input.read(buffer); read >= 0; read = input.read(buffer)) bytes.write(buffer, 0, read);
            return new JSONObject(new String(bytes.toByteArray(), StandardCharsets.UTF_8));
        }
    }

    private static String hex(byte[] bytes) {
        StringBuilder text = new StringBuilder();
        for (byte value : bytes) text.append(String.format("%02x", value));
        return text.toString();
    }
}
