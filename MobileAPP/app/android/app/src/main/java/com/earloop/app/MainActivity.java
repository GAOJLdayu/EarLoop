package com.earloop.app;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        // 自研插件：前台播放服务 + 锁屏控制，必须在 super.onCreate 之前注册
        registerPlugin(ShellPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
