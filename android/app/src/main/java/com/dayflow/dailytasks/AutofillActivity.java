package com.dayflow.dailytasks;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.text.Editable;
import android.text.TextWatcher;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.view.autofill.AutofillId;
import android.view.autofill.AutofillManager;
import android.widget.BaseAdapter;
import android.widget.EditText;
import android.widget.ListView;
import android.widget.TextView;
import android.widget.Toast;

import androidx.annotation.NonNull;
import androidx.annotation.RequiresApi;
import androidx.appcompat.app.AlertDialog;
import androidx.appcompat.app.AppCompatActivity;
import androidx.biometric.BiometricManager;
import androidx.biometric.BiometricPrompt;
import androidx.core.content.ContextCompat;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Objects;

/**
 * Opened by an autofill suggestion. Asks for the fingerprint or screen lock,
 * then returns the login; "Search Dayflow" lists every login first.
 */
@RequiresApi(28)
public class AutofillActivity extends AppCompatActivity {
    private static final int AUTHENTICATORS =
        BiometricManager.Authenticators.BIOMETRIC_WEAK | BiometricManager.Authenticators.DEVICE_CREDENTIAL;

    private AutofillTarget target;

    /** `loginId` null: let the person search. */
    static Intent intent(Context context, AutofillScreen screen, String loginId) {
        AutofillTarget target = screen.target;
        AutofillId username = screen.form.username == null ? null : screen.form.username.id;
        AutofillId password = screen.form.password == null ? null : screen.form.password.id;
        return new Intent(context, AutofillActivity.class)
            // Makes each suggestion its own PendingIntent.
            .setData(new Uri.Builder().scheme("dayflow-autofill").authority("fill")
                .appendPath(target.website()).appendPath(String.valueOf(loginId))
                .appendPath(username + "," + password).build())
            .putExtra("host", target.host).putExtra("https", target.https)
            .putExtra("package", target.appPackage).putExtra("hash", target.appHash).putExtra("label", target.label)
            .putExtra("login", loginId).putExtra("username", username).putExtra("password", password);
    }

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        setResult(Activity.RESULT_CANCELED);
        Intent intent = getIntent();
        String host = intent.getStringExtra("host");
        target = host != null ? AutofillTarget.site(host, intent.getBooleanExtra("https", false))
            : AutofillTarget.app(Objects.requireNonNull(intent.getStringExtra("package")),
                Objects.requireNonNull(intent.getStringExtra("hash")), intent.getStringExtra("label"));
        if (target == null) finish();
        else unlock();
    }

    private void unlock() {
        if (BiometricManager.from(this).canAuthenticate(AUTHENTICATORS) != BiometricManager.BIOMETRIC_SUCCESS) {
            stop(R.string.autofill_no_lock);
            return;
        }
        new BiometricPrompt(this, ContextCompat.getMainExecutor(this), new BiometricPrompt.AuthenticationCallback() {
            @Override
            public void onAuthenticationSucceeded(@NonNull BiometricPrompt.AuthenticationResult result) {
                unlocked();
            }

            @Override
            public void onAuthenticationError(int code, @NonNull CharSequence message) {
                finish();
            }
        }).authenticate(new BiometricPrompt.PromptInfo.Builder()
            .setTitle(getString(R.string.autofill_unlock_title))
            .setSubtitle(target.label)
            .setAllowedAuthenticators(AUTHENTICATORS)
            .setConfirmationRequired(false)
            .build());
    }

    private void unlocked() {
        VaultReader vault = AutofillFiles.openVault(this);
        if (vault == null) {
            stop(R.string.autofill_no_vault);
            return;
        }
        String loginId = getIntent().getStringExtra("login");
        if (loginId == null) {
            search(vault.logins);
            return;
        }
        for (VaultLogin login : DayflowAutofillService.suggestions(this, target, vault.logins)) {
            if (login.id.equals(loginId)) {
                fill(login);
                return;
            }
        }
        // Deleted or moved to another site since it was suggested.
        stop(R.string.autofill_no_vault);
    }

    private void stop(int message) {
        Toast.makeText(this, message, Toast.LENGTH_LONG).show();
        finish();
    }

    private void fill(VaultLogin login) {
        Intent intent = getIntent();
        AutofillId username = intent.getParcelableExtra("username");
        AutofillId password = intent.getParcelableExtra("password");
        setResult(Activity.RESULT_OK, new Intent().putExtra(AutofillManager.EXTRA_AUTHENTICATION_RESULT,
            DayflowAutofillService.filled(this, login, username, password)));
        finish();
    }

    private void search(List<VaultLogin> logins) {
        View content = getLayoutInflater().inflate(R.layout.autofill_search, null);
        ListView list = content.findViewById(R.id.autofill_list);
        list.setEmptyView(content.findViewById(R.id.autofill_empty));
        Logins shown = new Logins(logins);
        list.setAdapter(shown);
        ((EditText) content.findViewById(R.id.autofill_query)).addTextChangedListener(new TextWatcher() {
            @Override public void beforeTextChanged(CharSequence text, int start, int count, int after) {}
            @Override public void onTextChanged(CharSequence text, int start, int before, int count) {}
            @Override public void afterTextChanged(Editable text) {
                shown.filter(text.toString());
            }
        });
        AlertDialog dialog = new AlertDialog.Builder(this)
            .setTitle(getString(R.string.autofill_choose, target.label))
            .setView(content)
            .setNegativeButton(android.R.string.cancel, (box, button) -> finish())
            .setOnCancelListener((box) -> finish())
            .create();
        list.setOnItemClickListener((parent, row, position, id) -> {
            VaultLogin login = shown.getItem(position);
            if (DayflowAutofillService.suggestions(this, target, logins).contains(login)) fill(login);
            else confirm(login);
        });
        secure(dialog);
        dialog.show();
    }

    /** The login belongs elsewhere: this is the moment a fake site would hope for. */
    private void confirm(VaultLogin login) {
        String message = target.isApp()
            ? getString(R.string.autofill_confirm_app, target.label)
            : getString(R.string.autofill_confirm_site, login.title, target.label);
        AlertDialog dialog = new AlertDialog.Builder(this)
            .setTitle(getString(R.string.autofill_confirm_title, target.label))
            .setMessage(message)
            .setNegativeButton(android.R.string.cancel, null)
            .setPositiveButton(R.string.autofill_confirm_yes, (box, button) -> {
                AutofillFiles.linkLogin(this, target, login.id);
                fill(login);
            })
            .create();
        secure(dialog);
        dialog.show();
    }

    private static void secure(AlertDialog dialog) {
        if (dialog.getWindow() != null) dialog.getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
    }

    private final class Logins extends BaseAdapter {
        private final List<VaultLogin> all = new ArrayList<>();
        private List<VaultLogin> shown;

        Logins(List<VaultLogin> logins) {
            all.addAll(logins);
            all.sort((a, b) -> a.title.compareToIgnoreCase(b.title));
            shown = all;
        }

        void filter(String query) {
            String text = query.trim().toLowerCase(Locale.ROOT);
            shown = new ArrayList<>();
            for (VaultLogin login : all) {
                if ((login.title + "\n" + login.website + "\n" + login.username).toLowerCase(Locale.ROOT).contains(text)) shown.add(login);
            }
            notifyDataSetChanged();
        }

        @Override public int getCount() {
            return shown.size();
        }

        @Override public VaultLogin getItem(int position) {
            return shown.get(position);
        }

        @Override public long getItemId(int position) {
            return position;
        }

        @Override public View getView(int position, View reused, ViewGroup parent) {
            View row = reused != null ? reused : getLayoutInflater().inflate(R.layout.autofill_item, parent, false);
            VaultLogin login = getItem(position);
            ((TextView) row.findViewById(R.id.autofill_title)).setText(login.title);
            ((TextView) row.findViewById(R.id.autofill_subtitle)).setText(login.username);
            return row;
        }
    }
}
