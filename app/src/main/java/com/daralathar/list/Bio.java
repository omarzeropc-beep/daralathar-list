package com.daralathar.list;

import android.app.Activity;
import android.content.Context;
import android.content.SharedPreferences;
import android.hardware.biometrics.BiometricManager;
import android.hardware.biometrics.BiometricPrompt;
import android.hardware.fingerprint.FingerprintManager;
import android.os.Build;
import android.os.CancellationSignal;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/** الدخول بالبصمة: الباسورد متشفر بمفتاح في Android Keystore ما يفتحش غير بالبصمة */
final class Bio {
    private static final String KEY = "login", STORE = "AndroidKeyStore";

    interface Done {
        void done(String value); // null = اتلغى أو فشل
    }

    private static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences("bio", Context.MODE_PRIVATE);
    }

    static boolean available(Context c) {
        if (Build.VERSION.SDK_INT < 28) return false;
        if (Build.VERSION.SDK_INT >= 30) {
            return c.getSystemService(BiometricManager.class).canAuthenticate(
                BiometricManager.Authenticators.BIOMETRIC_STRONG) == BiometricManager.BIOMETRIC_SUCCESS;
        }
        FingerprintManager f = c.getSystemService(FingerprintManager.class);
        return f != null && f.isHardwareDetected() && f.hasEnrolledFingerprints();
    }

    static String user(Context c) {
        return prefs(c).getString("id", "");
    }

    static void clear(Context c) {
        prefs(c).edit().clear().apply();
    }

    static void save(Activity a, String id, String password, Done done) {
        try {
            KeyGenerator g = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, STORE);
            g.init(new KeyGenParameterSpec.Builder(KEY,
                    KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setUserAuthenticationRequired(true)
                .build());
            SecretKey key = g.generateKey();
            clear(a); // المفتاح اتغير، أي حاجة قديمة مبقتش تتفك
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.ENCRYPT_MODE, key);
            ask(a, "فعّل الدخول بالبصمة", cipher, ready -> {
                try {
                    byte[] sealed = ready.doFinal(password.getBytes(StandardCharsets.UTF_8));
                    prefs(a).edit().putString("id", id)
                        .putString("iv", Base64.encodeToString(ready.getIV(), Base64.NO_WRAP))
                        .putString("data", Base64.encodeToString(sealed, Base64.NO_WRAP))
                        .apply();
                    done.done(id);
                } catch (Exception e) {
                    done.done(null);
                }
            }, done);
        } catch (Exception e) {
            done.done(null);
        }
    }

    static void open(Activity a, Done done) {
        try {
            KeyStore ks = KeyStore.getInstance(STORE);
            ks.load(null);
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.DECRYPT_MODE, (SecretKey) ks.getKey(KEY, null),
                new GCMParameterSpec(128, Base64.decode(prefs(a).getString("iv", ""), Base64.NO_WRAP)));
            byte[] sealed = Base64.decode(prefs(a).getString("data", ""), Base64.NO_WRAP);
            ask(a, "ادخل ببصمتك", cipher, ready -> {
                try {
                    done.done(new String(ready.doFinal(sealed), StandardCharsets.UTF_8));
                } catch (Exception e) {
                    done.done(null);
                }
            }, done);
        } catch (Exception e) {
            clear(a); // بصمة جديدة اتضافت على الموبايل: المفتاح بيتلغي
            done.done(null);
        }
    }

    private interface Ready {
        void use(Cipher c);
    }

    private static void ask(Activity a, String title, Cipher cipher, Ready ok, Done failed) {
        BiometricPrompt.Builder b = new BiometricPrompt.Builder(a)
            .setTitle(title)
            .setNegativeButton("استخدم الباسورد", a.getMainExecutor(), (d, w) -> failed.done(null));
        if (Build.VERSION.SDK_INT >= 30) {
            b.setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_STRONG);
        }
        b.build().authenticate(new BiometricPrompt.CryptoObject(cipher), new CancellationSignal(),
            a.getMainExecutor(), new BiometricPrompt.AuthenticationCallback() {
                @Override
                public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult r) {
                    ok.use(r.getCryptoObject().getCipher());
                }

                @Override
                public void onAuthenticationError(int code, CharSequence message) {
                    failed.done(null);
                }
            });
    }
}
