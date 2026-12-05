package com.earloop.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.graphics.drawable.Icon;
import android.media.MediaMetadata;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;

/**
 * 前台播放服务：只为三件事存在——
 *   1) 让进程在息屏/后台时不被系统回收（配合 JS 侧的 AudioContext 时间轴）；
 *   2) 持一把 PARTIAL_WAKE_LOCK，保证 10 分钟整段播完；
 *   3) 提供锁屏 / 通知栏 / 蓝牙耳机的播放控制。
 * 它自己不解码、不联网，只是一个壳。
 */
public class PlaybackService extends Service {

    public static final String ACTION_START = "com.earloop.app.action.START";
    public static final String ACTION_UPDATE = "com.earloop.app.action.UPDATE";
    public static final String ACTION_STOP = "com.earloop.app.action.STOP";
    public static final String ACTION_TOGGLE = "com.earloop.app.action.TOGGLE";
    public static final String ACTION_NEXT = "com.earloop.app.action.NEXT";
    public static final String ACTION_PREV = "com.earloop.app.action.PREV";

    private static final String CHANNEL_ID = "earloop_playback";
    private static final int NOTIF_ID = 4101;

    private MediaSession session;
    private PowerManager.WakeLock wakeLock;
    private String title = "耳循 EarLoop";
    private String text = "";
    private boolean playing = false;

    @Override
    public void onCreate() {
        super.onCreate();
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && nm != null) {
            NotificationChannel ch = new NotificationChannel(CHANNEL_ID, "播放控制", NotificationManager.IMPORTANCE_LOW);
            ch.setShowBadge(false);
            ch.setSound(null, null);
            nm.createNotificationChannel(ch);
        }

        session = new MediaSession(this, "EarLoop");
        session.setCallback(new MediaSession.Callback() {
            @Override public void onPlay() { ShellPlugin.command("toggle"); }
            @Override public void onPause() { ShellPlugin.command("toggle"); }
            @Override public void onSkipToNext() { ShellPlugin.command("next"); }
            @Override public void onSkipToPrevious() { ShellPlugin.command("prev"); }
        });
        session.setActive(true);

        PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
        if (pm != null) {
            wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "EarLoop:playback");
            wakeLock.setReferenceCounted(false);
        }
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String action = intent == null ? null : intent.getAction();
        if (ACTION_START.equals(action)) {
            if (intent.hasExtra("title")) title = intent.getStringExtra("title");
            if (intent.hasExtra("text")) text = intent.getStringExtra("text");
            startForegroundCompat();
            setState(true);
        } else if (ACTION_UPDATE.equals(action)) {
            if (intent.hasExtra("title")) title = intent.getStringExtra("title");
            if (intent.hasExtra("text")) text = intent.getStringExtra("text");
            setState(playing);
        } else if (ACTION_STOP.equals(action)) {
            stopSelf();
            return START_NOT_STICKY;
        } else if (ACTION_TOGGLE.equals(action)) {
            ShellPlugin.command("toggle");
        } else if (ACTION_NEXT.equals(action)) {
            ShellPlugin.command("next");
        } else if (ACTION_PREV.equals(action)) {
            ShellPlugin.command("prev");
        }
        return START_STICKY;
    }

    private void startForegroundCompat() {
        Notification n = build();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            startForeground(NOTIF_ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
        } else {
            startForeground(NOTIF_ID, n);
        }
        if (wakeLock != null) {
            if (wakeLock.isHeld()) wakeLock.release();
            wakeLock.acquire(12 * 60 * 1000L);   // 一句最长 10 分钟，多留 2 分钟冗余
        }
    }

    private void setState(boolean isPlaying) {
        playing = isPlaying;
        if (session != null) {
            PlaybackState state = new PlaybackState.Builder()
                    .setActions(PlaybackState.ACTION_PLAY | PlaybackState.ACTION_PAUSE
                            | PlaybackState.ACTION_PLAY_PAUSE | PlaybackState.ACTION_SKIP_TO_NEXT
                            | PlaybackState.ACTION_SKIP_TO_PREVIOUS)
                    .setState(isPlaying ? PlaybackState.STATE_PLAYING : PlaybackState.STATE_PAUSED, 0, 1f)
                    .build();
            session.setPlaybackState(state);
            session.setMetadata(new MediaMetadata.Builder()
                    .putString(MediaMetadata.METADATA_KEY_TITLE, title)
                    .putString(MediaMetadata.METADATA_KEY_ARTIST, "耳循 EarLoop · 离线")
                    .build());
        }
        Notification n = build();
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) nm.notify(NOTIF_ID, n);
        if (!isPlaying && wakeLock != null && wakeLock.isHeld()) wakeLock.release();
    }

    private PendingIntent selfAction(String action, int code) {
        Intent i = new Intent(this, PlaybackService.class).setAction(action);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) flags |= PendingIntent.FLAG_IMMUTABLE;
        return PendingIntent.getService(this, code, i, flags);
    }

    private Notification build() {
        Intent open = new Intent(this, MainActivity.class)
                .setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) flags |= PendingIntent.FLAG_IMMUTABLE;
        PendingIntent content = PendingIntent.getActivity(this, 0, open, flags);

        Notification.Action prev = new Notification.Action.Builder(
                Icon.createWithResource(this, android.R.drawable.ic_media_previous), "上一句",
                selfAction(ACTION_PREV, 1)).build();
        Notification.Action toggle = new Notification.Action.Builder(
                Icon.createWithResource(this, playing ? android.R.drawable.ic_media_pause : android.R.drawable.ic_media_play),
                playing ? "暂停" : "继续", selfAction(ACTION_TOGGLE, 2)).build();
        Notification.Action next = new Notification.Action.Builder(
                Icon.createWithResource(this, android.R.drawable.ic_media_next), "下一句",
                selfAction(ACTION_NEXT, 3)).build();

        Notification.Builder b = new Notification.Builder(this, CHANNEL_ID)
                .setSmallIcon(android.R.drawable.ic_media_play)
                .setContentTitle(title)
                .setContentText(text)
                .setContentIntent(content)
                .setOngoing(playing)
                .setOnlyAlertOnce(true)
                .setShowWhen(false)
                .setCategory(Notification.CATEGORY_TRANSPORT)
                .setVisibility(Notification.VISIBILITY_PUBLIC)
                .addAction(prev)
                .addAction(toggle)
                .addAction(next);

        if (session != null) {
            b.setStyle(new Notification.MediaStyle()
                    .setMediaSession(session.getSessionToken())
                    .setShowActionsInCompactView(0, 1, 2));
        }
        return b.build();
    }

    @Override
    public void onDestroy() {
        if (wakeLock != null && wakeLock.isHeld()) wakeLock.release();
        if (session != null) {
            session.setActive(false);
            session.release();
            session = null;
        }
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
