package com.earloop.app;

import android.content.Intent;
import android.net.Uri;
import android.os.Build;

import androidx.core.content.FileProvider;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.File;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;

/**
 * 极薄的桥：JS 侧只管「起/更新/停」通知栏，锁屏按钮再回传给 JS。
 * 不引入任何第三方 SDK，音频始终由 WebView 里的 AudioContext 播放。
 */
@CapacitorPlugin(name = "Shell")
public class ShellPlugin extends Plugin {

    private static ShellPlugin instance;

    @Override
    public void load() {
        instance = this;
    }

    private Intent intent(String action) {
        Intent i = new Intent(getContext(), PlaybackService.class);
        i.setAction(action);
        return i;
    }

    @PluginMethod
    public void start(PluginCall call) {
        Intent i = intent(PlaybackService.ACTION_START);
        i.putExtra("title", call.getString("title", "耳循 EarLoop"));
        i.putExtra("text", call.getString("text", ""));
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            getContext().startForegroundService(i);
        } else {
            getContext().startService(i);
        }
        askNotificationPermission();
        call.resolve();
    }

    @PluginMethod
    public void update(PluginCall call) {
        Intent i = intent(PlaybackService.ACTION_UPDATE);
        i.putExtra("title", call.getString("title", "耳循 EarLoop"));
        i.putExtra("text", call.getString("text", ""));
        getContext().startService(i);
        call.resolve();
    }

    @PluginMethod
    public void stop(PluginCall call) {
        getContext().startService(intent(PlaybackService.ACTION_STOP));
        call.resolve();
    }

    /**
     * 导出进度：WebView 里 a[download] 不落地，这里写进 App 私有目录再走系统分享，
     * 用户可以直接发微信给自己或存到文件管理器。全程不联网。
     */
    @PluginMethod
    public void saveText(PluginCall call) {
        String name = call.getString("filename", "earloop-progress.json");
        String text = call.getString("text", "");
        try {
            File dir = getContext().getExternalFilesDir(null);
            if (dir == null) dir = getContext().getFilesDir();
            File f = new File(dir, name);
            FileOutputStream out = new FileOutputStream(f);
            out.write(text.getBytes(StandardCharsets.UTF_8));
            out.close();

            Uri uri = FileProvider.getUriForFile(getContext(),
                    getContext().getPackageName() + ".fileprovider", f);
            Intent send = new Intent(Intent.ACTION_SEND);
            send.setType("application/json");
            send.putExtra(Intent.EXTRA_STREAM, uri);
            send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            Intent chooser = Intent.createChooser(send, "保存进度文件");
            chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(chooser);
            call.resolve();
        } catch (Exception e) {
            call.reject("导出失败：" + e.getMessage());
        }
    }

    private void askNotificationPermission() {
        if (Build.VERSION.SDK_INT < 33 || getActivity() == null) return;
        try {
            if (getActivity().checkSelfPermission("android.permission.POST_NOTIFICATIONS")
                    != android.content.pm.PackageManager.PERMISSION_GRANTED) {
                getActivity().requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"}, 9101);
            }
        } catch (Exception ignored) {
        }
    }

    private void emit(String action) {
        JSObject data = new JSObject();
        data.put("action", action);
        notifyListeners("command", data);
    }

    /** 由 PlaybackService 调用（锁屏 / 蓝牙耳机 / 通知栏按钮）。 */
    static void command(String action) {
        ShellPlugin p = instance;
        if (p != null) p.emit(action);
    }
}
