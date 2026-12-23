package com.dayflow.dailytasks;

import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.graphics.BlendMode;
import android.graphics.drawable.Icon;
import android.os.Build;
import android.os.CancellationSignal;
import android.service.autofill.AutofillService;
import android.service.autofill.Dataset;
import android.service.autofill.FillCallback;
import android.service.autofill.FillContext;
import android.service.autofill.FillRequest;
import android.service.autofill.FillResponse;
import android.service.autofill.InlinePresentation;
import android.service.autofill.SaveCallback;
import android.service.autofill.SaveInfo;
import android.service.autofill.SaveRequest;
import android.view.autofill.AutofillId;
import android.view.autofill.AutofillValue;
import android.view.inputmethod.InlineSuggestionsRequest;
import android.widget.RemoteViews;
import android.widget.inline.InlinePresentationSpec;

import androidx.annotation.NonNull;
import androidx.annotation.RequiresApi;
import androidx.autofill.inline.UiVersions;
import androidx.autofill.inline.v1.InlineSuggestionUi;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.IOException;
import java.security.GeneralSecurityException;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

/**
 * Suggests vault logins in other apps and browsers, and saves new ones. A
 * suggestion carries no password: tapping it opens AutofillActivity, which asks
 * for the fingerprint or screen lock and only then hands the password over.
 */
@RequiresApi(28)
public class DayflowAutofillService extends AutofillService {
    private static final int MAX_SUGGESTIONS = 5;
    private static final int MAX_USERNAME = 512;
    private static final int MAX_PASSWORD = 1024;

    @Override
    public void onFillRequest(@NonNull FillRequest request, @NonNull CancellationSignal cancellation, @NonNull FillCallback callback) {
        FillResponse response = null;
        try {
            response = respond(request);
        } catch (RuntimeException ignored) {
            // An unusual screen: suggest nothing.
        }
        callback.onSuccess(response);
    }

    private FillResponse respond(FillRequest request) {
        List<FillContext> contexts = request.getFillContexts();
        FillContext latest = contexts.get(contexts.size() - 1);
        AutofillId focused = Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q ? latest.getFocusedId() : null;
        AutofillScreen screen = AutofillScreen.read(this, latest.getStructure(), focused);
        if (screen == null) return null;
        VaultReader vault = AutofillFiles.openVault(this);
        if (vault == null) return null;

        FillResponse.Builder response = new FillResponse.Builder();
        LoginForm<AutofillId> form = screen.form;
        // A form with only a new password (sign-up) has nothing to fill, but is saved.
        if (form.password != null || !form.hasPassword()) {
            Inline inline = Build.VERSION.SDK_INT >= Build.VERSION_CODES.R ? new Inline(this, request.getInlineSuggestionsRequest()) : null;
            // Keep one place for "Search Dayflow".
            int most = Math.min(MAX_SUGGESTIONS, inline == null ? MAX_SUGGESTIONS : inline.count() - 1);
            List<VaultLogin> logins = suggestions(this, screen.target, vault.logins);
            for (VaultLogin login : logins.subList(0, Math.min(most, logins.size()))) {
                String title = login.username.isEmpty() ? login.title : login.username;
                response.addDataset(suggestion(screen, login.id, title, login.title, inline));
            }
            if (!vault.logins.isEmpty() && (form.password != null || !logins.isEmpty())) {
                response.addDataset(suggestion(screen, null, getString(R.string.autofill_search), screen.target.label, inline));
            }
        }
        response.setSaveInfo(saveInfo(screen));
        return response.build();
    }

    static List<VaultLogin> suggestions(Context context, AutofillTarget target, List<VaultLogin> logins) {
        List<VaultLogin> found = target.matching(logins);
        String linked = AutofillFiles.linkedLogin(context, target);
        for (VaultLogin login : logins) if (login.id.equals(linked) && !found.contains(login)) found.add(0, login);
        return found;
    }

    private Dataset suggestion(AutofillScreen screen, String loginId, String title, String subtitle, Inline inline) {
        PendingIntent open = PendingIntent.getActivity(this, 0,
            AutofillActivity.intent(this, screen, loginId), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        RemoteViews row = row(this, title, subtitle);
        Dataset.Builder dataset = new Dataset.Builder(row).setAuthentication(open.getIntentSender());
        InlinePresentation chip = inline != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.R ? inline.chip(title, subtitle) : null;
        for (AutofillId id : fillable(screen.form)) {
            if (chip != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) dataset.setValue(id, null, row, chip);
            else dataset.setValue(id, null, row);
        }
        return dataset.build();
    }

    private static List<AutofillId> fillable(LoginForm<AutofillId> form) {
        List<AutofillId> ids = new ArrayList<>();
        if (form.username != null) ids.add(form.username.id);
        if (form.password != null) ids.add(form.password.id);
        return ids;
    }

    static RemoteViews row(Context context, String title, String subtitle) {
        RemoteViews row = new RemoteViews(context.getPackageName(), R.layout.autofill_item);
        row.setTextViewText(R.id.autofill_title, title);
        row.setTextViewText(R.id.autofill_subtitle, subtitle);
        return row;
    }

    /** What to hand back once the person has unlocked: the real values. */
    static Dataset filled(Context context, VaultLogin login, AutofillId username, AutofillId password) {
        RemoteViews row = row(context, login.username, login.title);
        Dataset.Builder dataset = new Dataset.Builder(row);
        if (username != null) dataset.setValue(username, AutofillValue.forText(login.username), row);
        if (password != null) dataset.setValue(password, AutofillValue.forText(login.password), row);
        return dataset.build();
    }

    // -----------------------------------------------------------------------
    // Saving
    // -----------------------------------------------------------------------

    private static SaveInfo saveInfo(AutofillScreen screen) {
        LoginForm<AutofillId> form = screen.form;
        List<AutofillId> secrets = new ArrayList<>();
        for (LoginForm.Field<AutofillId> field : form.passwords) secrets.add(field.id);
        for (LoginForm.Field<AutofillId> field : form.newPasswords) secrets.add(field.id);
        int flags = screen.target.isApp() ? SaveInfo.FLAG_SAVE_ON_ALL_VIEWS_INVISIBLE : 0;
        if (secrets.isEmpty()) {
            // Two-step sign-in: remember the username until the password screen.
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) flags |= SaveInfo.FLAG_DELAY_SAVE;
            else return null;
            return new SaveInfo.Builder(SaveInfo.SAVE_DATA_TYPE_USERNAME, new AutofillId[]{form.username.id}).setFlags(flags).build();
        }
        SaveInfo.Builder info = new SaveInfo.Builder(SaveInfo.SAVE_DATA_TYPE_PASSWORD, new AutofillId[]{secrets.remove(0)}).setFlags(flags);
        if (form.username != null) secrets.add(form.username.id);
        if (!secrets.isEmpty()) info.setOptionalIds(secrets.toArray(new AutofillId[0]));
        return info.build();
    }

    @Override
    public void onSaveRequest(@NonNull SaveRequest request, @NonNull SaveCallback callback) {
        try {
            save(request.getFillContexts());
            callback.onSuccess();
        } catch (IOException | GeneralSecurityException | JSONException | RuntimeException error) {
            callback.onFailure(getString(R.string.autofill_save_failed));
        }
    }

    private void save(List<FillContext> contexts) throws IOException, GeneralSecurityException, JSONException {
        AutofillTarget target = null;
        LoginForm<AutofillId> form = null;
        String username = "";
        // Newest screen first: the password, then the username it goes with.
        for (int index = contexts.size() - 1; index >= 0 && username.isEmpty(); index--) {
            AutofillScreen screen = AutofillScreen.read(this, contexts.get(index).getStructure(), null);
            if (screen == null) screen = usernameScreen(contexts.get(index));
            if (screen == null) continue;
            if (form == null) {
                if (screen.form.passwordToSave() == null) continue;
                form = screen.form;
                target = screen.target;
            } else if (!target.matches(screen.target.website())) {
                continue;
            }
            if (LoginForm.hasValue(screen.form.username)) username = screen.form.username.value.trim();
        }
        if (form == null) throw new IOException("Nothing to save.");
        String password = form.passwordToSave();
        if (username.length() > MAX_USERNAME || password.length() > MAX_PASSWORD) throw new IOException("Too long.");
        VaultReader vault = AutofillFiles.openVault(this);
        if (vault == null) throw new IOException("No vault.");

        VaultLogin existing = null;
        for (VaultLogin login : suggestions(this, target, vault.logins)) {
            // A change-password page rarely shows the username; the old password tells.
            boolean same = username.isEmpty() ? form.typed(login.password) : login.username.equalsIgnoreCase(username);
            if (same) {
                existing = login;
                break;
            }
        }
        if (existing != null && existing.password.equals(password)) return;
        JSONObject save = new JSONObject()
            .put("title", target.label)
            .put("website", target.website())
            .put("username", username)
            .put("password", password);
        if (existing != null) save.put("entryId", existing.id);
        AutofillFiles.addSave(this, vault.sealSave(UUID.randomUUID().toString(), save));
    }

    /** The first step of a two-step sign-in has no password field to anchor on. */
    private AutofillScreen usernameScreen(FillContext context) {
        AutofillId focused = Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q ? context.getFocusedId() : null;
        return focused == null ? null : AutofillScreen.read(this, context.getStructure(), focused);
    }

    /** Chips in the keyboard (Android 11+). */
    @RequiresApi(30)
    private static final class Inline {
        private final Context context;
        private final InlineSuggestionsRequest request;
        private int used;

        Inline(Context context, InlineSuggestionsRequest request) {
            this.context = context;
            this.request = request;
        }

        int count() {
            return request == null ? MAX_SUGGESTIONS + 1 : Math.max(1, request.getMaxSuggestionCount());
        }

        InlinePresentation chip(String title, String subtitle) {
            if (request == null || request.getInlinePresentationSpecs().isEmpty()) return null;
            List<InlinePresentationSpec> specs = request.getInlinePresentationSpecs();
            InlinePresentationSpec spec = specs.get(Math.min(used++, specs.size() - 1));
            if (!UiVersions.getVersions(spec.getStyle()).contains(UiVersions.INLINE_UI_VERSION_1)) return null;
            PendingIntent about = PendingIntent.getActivity(context, 1,
                new Intent(context, MainActivity.class), PendingIntent.FLAG_IMMUTABLE);
            Icon icon = Icon.createWithResource(context, R.mipmap.ic_launcher_round);
            // Keep the icon's own colors.
            icon.setTintBlendMode(BlendMode.DST);
            return new InlinePresentation(InlineSuggestionUi.newContentBuilder(about)
                .setTitle(title).setSubtitle(subtitle).setStartIcon(icon).setContentDescription(title + ", " + subtitle)
                .build().getSlice(), spec, false);
        }
    }
}
