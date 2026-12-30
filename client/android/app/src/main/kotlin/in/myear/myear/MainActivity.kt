package `in`.myear.myear

import android.content.Intent
import android.net.Uri
import android.provider.Settings
import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel

class MainActivity : FlutterActivity() {
    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)
        MethodChannel(flutterEngine.dartExecutor.binaryMessenger, "in.myear/device")
            .setMethodCallHandler { call, result ->
                try {
                    when (call.method) {
                        "lessons" -> {
                            val page = Uri.parse(call.arguments as String)
                            require(page.scheme == "https" && !page.host.isNullOrBlank() &&
                                page.userInfo == null && page.path == "/" &&
                                page.fragment in listOf("lessons", "dictionary"))
                            startActivity(Intent(this, LessonsActivity::class.java).setData(page))
                        }
                        "bluetooth" -> startActivity(Intent(Settings.ACTION_BLUETOOTH_SETTINGS))
                        "hearing" -> startActivity(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS))
                        else -> return@setMethodCallHandler result.notImplemented()
                    }
                    result.success(null)
                } catch (e: Exception) {
                    result.error("unavailable", "Cannot open this screen on this device.", null)
                }
            }
    }
}
