package `in`.myear.myear

import android.annotation.SuppressLint
import android.app.Activity
import android.os.Bundle
import android.webkit.*
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView
import android.view.View

class LessonsActivity : Activity() {
    private lateinit var browser: WebView

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val page = requireNotNull(intent.data)
        val layout = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            fitsSystemWindows = true
        }
        val toolbar = LinearLayout(this)
        toolbar.addView(Button(this).apply {
            text = "Back to MY-EAR"
            setOnClickListener { finish() }
        })
        toolbar.addView(Button(this).apply {
            text = "Reload"
            setOnClickListener { browser.loadUrl(page.toString()) }
        })
        layout.addView(toolbar)
        val warning = TextView(this).apply {
            text = "Could not load the lesson. Check your internet and reload."
            visibility = View.GONE
        }
        layout.addView(warning)
        browser = WebView(this).apply {
            settings.apply {
                javaScriptEnabled = true
                domStorageEnabled = true
                allowFileAccess = false
                allowContentAccess = false
                mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
                setSupportMultipleWindows(true)
                javaScriptCanOpenWindowsAutomatically = false
            }
            // No pop-up WebView, native JavaScript bridge or external intent handler.
            webChromeClient = WebChromeClient()
            webViewClient = object : WebViewClient() {
                override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                    val url = request.url
                    if (!request.isForMainFrame) return url.scheme !in listOf("https", "about", "blob")
                    return url.scheme != "https" || url.authority != page.authority ||
                        url.path != "/" || url.query != page.query
                }

                override fun onPageFinished(view: WebView, url: String) {
                    if (url != page.toString() || view.url != url || page.fragment != "dictionary") return
                    val reply = intent.getStringExtra("reply") ?: return
                    intent.removeExtra("reply")
                    val argument = org.json.JSONObject.quote(reply)
                    view.evaluateJavascript("dictionary(" + argument + ")", null)
                }

                override fun onPageStarted(view: WebView, url: String, favicon: android.graphics.Bitmap?) {
                    warning.visibility = View.GONE
                }

                override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
                    if (request.isForMainFrame) warning.visibility = View.VISIBLE
                }
            }
        }
        layout.addView(browser, LinearLayout.LayoutParams(-1, 0, 1f))
        setContentView(layout)
        browser.loadUrl(page.toString())
    }

    override fun onPause() {
        browser.onPause()
        super.onPause()
    }

    override fun onResume() {
        super.onResume()
        browser.onResume()
    }

    override fun onDestroy() {
        (browser.parent as? LinearLayout)?.removeView(browser)
        browser.stopLoading()
        browser.destroy()
        super.onDestroy()
    }
}
