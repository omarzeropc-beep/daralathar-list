package com.daralathar.list;

import android.app.Activity;
import android.app.AlertDialog;
import android.app.DownloadManager;
import android.content.Context;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.widget.Toast;
import java.net.HttpURLConnection;
import java.net.URL;

/** تحديث نسخة الرابط المباشر من آخر إصدار على GitHub */
final class Updater {
    private static final String LATEST = "https://github.com/omarzeropc-beep/daralathar-list/releases/latest";
    private static boolean busy;

    /** asked: المستخدم ضغط الزر بنفسه فنخبره بالنتيجة */
    static void check(Activity a, boolean asked) {
        new Thread(() -> {
            int latest = 0, mine = 0;
            try {
                HttpURLConnection http = (HttpURLConnection) new URL(LATEST).openConnection();
                http.setInstanceFollowRedirects(false);
                http.setConnectTimeout(10000);
                http.setReadTimeout(10000);
                String to = http.getHeaderField("Location");
                latest = Integer.parseInt(to.substring(to.lastIndexOf("/v") + 2));
                mine = a.getPackageManager().getPackageInfo(a.getPackageName(), 0).versionCode;
            } catch (Exception e) {
                latest = 0;
            }
            int l = latest, m = mine;
            a.runOnUiThread(() -> {
                if (a.isFinishing() || a.isDestroyed()) return;
                if (l > m) {
                    new AlertDialog.Builder(a)
                        .setTitle("يتوفر تحديث جديد")
                        .setMessage("حدّث التطبيق للحصول على آخر التحسينات.")
                        .setPositiveButton("تحديث الآن", (d, w) -> download(a))
                        .setNegativeButton("لاحقًا", null)
                        .show();
                } else if (asked) {
                    toast(a, l == 0 ? "تعذر التحقق، تأكد من الإنترنت" : "لديك أحدث إصدار");
                }
            });
        }).start();
    }

    private static void download(Activity a) {
        if (busy) return;
        busy = true;
        DownloadManager dm = (DownloadManager) a.getSystemService(Context.DOWNLOAD_SERVICE);
        long id = dm.enqueue(new DownloadManager.Request(Uri.parse(LATEST + "/download/daralathar-list.apk"))
            .setTitle("تحديث قائمة دار الآثار")
            .setMimeType("application/vnd.android.package-archive")
            .setDestinationInExternalFilesDir(a, Environment.DIRECTORY_DOWNLOADS,
                "update-" + System.currentTimeMillis() + ".apk"));
        toast(a, "جارٍ تنزيل التحديث...");
        Handler handler = new Handler(Looper.getMainLooper());
        handler.postDelayed(new Runnable() {
            @Override
            public void run() {
                int status = DownloadManager.STATUS_FAILED;
                try (Cursor c = dm.query(new DownloadManager.Query().setFilterById(id))) {
                    if (c.moveToFirst()) {
                        status = c.getInt(c.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS));
                    }
                }
                if (status == DownloadManager.STATUS_SUCCESSFUL) {
                    busy = false;
                    install(a, dm.getUriForDownloadedFile(id));
                } else if (status == DownloadManager.STATUS_FAILED) {
                    busy = false;
                    toast(a, "فشل تنزيل التحديث");
                } else {
                    handler.postDelayed(this, 1000);
                }
            }
        }, 1000);
    }

    private static void install(Activity a, Uri apk) {
        try {
            a.startActivity(new Intent(Intent.ACTION_VIEW)
                .setDataAndType(apk, "application/vnd.android.package-archive")
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK));
        } catch (Exception e) {
            toast(a, "افتح ملف التحديث من التنزيلات");
        }
    }

    private static void toast(Context c, String m) {
        Toast.makeText(c, m, Toast.LENGTH_LONG).show();
    }
}
