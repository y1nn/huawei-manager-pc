# Add project specific ProGuard rules here.
# You can control the set of applied configuration files using the
# proguardFiles setting in build.gradle.
#
# For more details, see
#   http://developer.android.com/guide/developing/tools/proguard.html

# Preserve Huawei Manager Pro native entrypoints, Capacitor plugin, and Foreground Service
-keep class com.huaweimanager.pro.MainActivity { *; }
-keep class com.huaweimanager.pro.HuaweiNetPlugin { *; }
-keep class com.huaweimanager.pro.TowerGuardService { *; }
-keep class com.huaweimanager.pro.TowerGuardService$* { *; }

# Preserve Capacitor runtime, plugin annotations, and plugin methods
-keep class com.getcapacitor.** { *; }
-keep @com.getcapacitor.annotation.CapacitorPlugin class * { *; }
-keepclassmembers class * {
    @com.getcapacitor.PluginMethod <methods>;
    @com.getcapacitor.annotation.PermissionCallback <methods>;
    @com.getcapacitor.annotation.ActivityCallback <methods>;
}

# Preserve annotations required by Capacitor reflection at runtime
-keepattributes *Annotation*,Signature,InnerClasses,EnclosingMethod
