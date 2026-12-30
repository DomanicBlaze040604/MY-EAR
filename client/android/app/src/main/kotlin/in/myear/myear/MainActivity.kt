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
                        "lessons", "signReply" -> {
                            val reply = call.method == "signReply"
                            val page = Uri.parse(if (reply) requireNotNull(call.argument<String>("page"))
                                                 else call.arguments as String)
                            require(page.scheme == "https" && !page.host.isNullOrBlank() &&
                                page.userInfo == null && page.path == "/" && page.query == "player=1" &&
                                page.fragment in listOf("lessons", "dictionary"))
                            val screen = Intent(this, LessonsActivity::class.java).setData(page)
                            if (reply) {
                                val text = requireNotNull(call.argument<String>("text"))
                                require(page.fragment == "dictionary" && text.isNotBlank() && text.length <= 4096)
                                screen.putExtra("reply", text)
                            }
                            startActivity(screen)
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
