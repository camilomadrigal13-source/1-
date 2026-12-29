package com.camilomadrigal.unoporciento;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import org.json.JSONArray;
import org.json.JSONObject;
import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.Locale;

/** Programa el próximo recordatorio de cada hábito y lo muestra cuando llega la hora. */
public class Reminders extends BroadcastReceiver {
    @Override public void onReceive(Context c, Intent i) {
        String id = i.getStringExtra("id");
        if (id != null) show(c, id);
        scheduleAll(c);
    }

    private static JSONArray habits(Context c) {
        try {
            return new JSONObject(c.getSharedPreferences("data", Context.MODE_PRIVATE).getString("json", "{}"))
                    .optJSONArray("habits");
        } catch (Exception e) { return null; }
    }

    private static PendingIntent alarm(Context c, String id) {
        Intent i = new Intent(c, Reminders.class).setData(Uri.parse("habit:" + Uri.encode(id))).putExtra("id", id);
        return PendingIntent.getBroadcast(c, 0, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static void scheduleAll(Context c) {
        AlarmManager am = c.getSystemService(AlarmManager.class);
        SharedPreferences p = c.getSharedPreferences("alarms", Context.MODE_PRIVATE);
        // Cancela las anteriores (incluye hábitos ya borrados).
        for (String id : p.getString("ids", "").split(",")) if (!id.isEmpty()) am.cancel(alarm(c, id));
        JSONArray hs = habits(c);
        StringBuilder ids = new StringBuilder();
        for (int k = 0; hs != null && k < hs.length(); k++) {
            JSONObject h = hs.optJSONObject(k);
            if (h == null || !h.optBoolean("remind") || h.optBoolean("archived")) continue;
            long when = next(h.optString("time"), h.optJSONArray("days"));
            if (when == 0) continue;
            String id = h.optString("id");
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, when, alarm(c, id));
            ids.append(id).append(',');
        }
        p.edit().putString("ids", ids.toString()).apply();
    }

    static long next(String time, JSONArray days) {
        if (time == null || !time.matches("\\d{2}:\\d{2}") || days == null) return 0;
        for (int add = 0; add <= 7; add++) {
            Calendar t = Calendar.getInstance();
            t.add(Calendar.DAY_OF_MONTH, add);
            t.set(Calendar.HOUR_OF_DAY, Integer.parseInt(time.substring(0, 2)));
            t.set(Calendar.MINUTE, Integer.parseInt(time.substring(3)));
            t.set(Calendar.SECOND, 0);
            if (t.getTimeInMillis() <= System.currentTimeMillis() + 30_000) continue;
            int dow = t.get(Calendar.DAY_OF_WEEK) - 1; // 0 = domingo, como en JavaScript
            for (int j = 0; j < days.length(); j++) if (days.optInt(j) == dow) return t.getTimeInMillis();
        }
        return 0;
    }

    private static void show(Context c, String id) {
        JSONArray hs = habits(c);
        String today = new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new java.util.Date());
        for (int k = 0; hs != null && k < hs.length(); k++) {
            JSONObject h = hs.optJSONObject(k);
            if (h == null || !id.equals(h.optString("id"))) continue;
            JSONObject log = h.optJSONObject("log");
            if (log != null && log.optInt(today) > 0) return;
            NotificationManager nm = c.getSystemService(NotificationManager.class);
            nm.createNotificationChannel(new NotificationChannel("habits", "Recordatorios", NotificationManager.IMPORTANCE_DEFAULT));
            PendingIntent open = PendingIntent.getActivity(c, 0, new Intent(c, MainActivity.class), PendingIntent.FLAG_IMMUTABLE);
            String two = h.optString("two");
            nm.notify(id.hashCode(), new Notification.Builder(c, "habits")
                    .setSmallIcon(R.drawable.notif)
                    .setContentTitle(h.optString("name"))
                    .setContentText(two.isEmpty() ? "Es la hora de tu hábito" : "Empieza en 2 minutos: " + two)
                    .setContentIntent(open).setAutoCancel(true).build());
        }
    }
}
