package com.wallhack.app

import android.annotation.SuppressLint
import android.graphics.Bitmap
import android.os.Bundle
import android.view.View
import android.webkit.CookieManager
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.EditText
import android.widget.ImageButton
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity

class MainActivity : AppCompatActivity() {

    private lateinit var webView: WebView
    private lateinit var settingsPanel: LinearLayout
    private lateinit var keyInput: EditText
    private lateinit var keyStatus: TextView
    private lateinit var prefs: android.content.SharedPreferences

    private val gameUrl = "https://wallrush.online/"

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)

        prefs = getSharedPreferences("wallhack", MODE_PRIVATE)
        webView = findViewById(R.id.webView)
        settingsPanel = findViewById(R.id.settingsPanel)
        keyInput = findViewById(R.id.keyInput)
        keyStatus = findViewById(R.id.keyStatus)

        setupWebView()
        setupSettingsUi()

        val token = prefs.getString("wh_token", "") ?: ""
        if (token.isBlank()) {
            showSettings(true)
        } else {
            showSettings(false)
            webView.loadUrl(gameUrl)
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun setupWebView() {
        CookieManager.getInstance().setAcceptCookie(true)
        CookieManager.getInstance().setAcceptThirdPartyCookies(webView, true)

        val s = webView.settings
        s.javaScriptEnabled = true
        s.domStorageEnabled = true
        s.databaseEnabled = true
        s.mediaPlaybackRequiresUserGesture = false
        s.mixedContentMode = WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE
        s.cacheMode = WebSettings.LOAD_DEFAULT
        s.userAgentString = s.userAgentString.replace("; wv", "")
        s.loadWithOverviewMode = true
        s.useWideViewPort = true
        s.builtInZoomControls = false
        s.displayZoomControls = false
        s.setSupportZoom(false)
        s.allowFileAccess = false

        webView.addJavascriptInterface(
            WallHackBridge(this, webView, prefs),
            "WallHackAndroid"
        )

        webView.webChromeClient = WebChromeClient()
        webView.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
                val url = request?.url?.toString() ?: return false
                // Keep navigation inside wallrush / auth providers
                return false
            }

            override fun onPageStarted(view: WebView?, url: String?, favicon: Bitmap?) {
                super.onPageStarted(view, url, favicon)
            }

            override fun onPageFinished(view: WebView?, url: String?) {
                super.onPageFinished(view, url)
                injectWallHack()
            }
        }
    }

    private fun injectWallHack() {
        try {
            val js = assets.open("wallhack.js").bufferedReader().use { it.readText() }
            // Ensure token is synced before script runs
            val token = prefs.getString("wh_token", "") ?: ""
            val boot = """
                try{localStorage.setItem('wh_token', ${org.json.JSONObject.quote(token)});}catch(e){}
                $js
            """.trimIndent()
            webView.evaluateJavascript(boot, null)
        } catch (e: Exception) {
            Toast.makeText(this, "Inject error: ${e.message}", Toast.LENGTH_SHORT).show()
        }
    }

    private fun setupSettingsUi() {
        val saveBtn = findViewById<Button>(R.id.saveKeyBtn)
        val btnSettings = findViewById<ImageButton>(R.id.btnSettings)

        keyInput.setText(prefs.getString("wh_token", "") ?: "")

        saveBtn.setOnClickListener {
            val raw = keyInput.text.toString().trim()
            val cleaned = cleanKey(raw)
            if (cleaned.split(":").size != 3) {
                keyStatus.text = "Неверный формат (нужен uid:exp:sign)"
                keyStatus.setTextColor(0xFFF87171.toInt())
                return@setOnClickListener
            }
            prefs.edit().putString("wh_token", cleaned).apply()
            keyInput.setText(cleaned)
            keyStatus.text = "Ключ сохранён"
            keyStatus.setTextColor(0xFF39E0A1.toInt())
            showSettings(false)
            // Push token into page if already loaded
            webView.evaluateJavascript(
                "typeof window.__WH_setToken==='function'&&window.__WH_setToken(${org.json.JSONObject.quote(cleaned)})",
                null
            )
            if (webView.url.isNullOrBlank() || webView.url == "about:blank") {
                webView.loadUrl(gameUrl)
            } else {
                injectWallHack()
            }
        }

        btnSettings.setOnClickListener {
            if (settingsPanel.visibility == View.VISIBLE) {
                showSettings(false)
            } else {
                keyInput.setText(prefs.getString("wh_token", "") ?: "")
                showSettings(true)
            }
        }
    }

    private fun showSettings(show: Boolean) {
        settingsPanel.visibility = if (show) View.VISIBLE else View.GONE
        webView.visibility = if (show) View.INVISIBLE else View.VISIBLE
    }

    private fun cleanKey(raw: String): String {
        var s = raw.trim()
        if (s.contains("#")) s = s.substringAfterLast("#")
        if (s.contains("uid=")) {
            val params = s.split("&").associate {
                val p = it.split("=", limit = 2)
                (p.getOrNull(0) ?: "") to (p.getOrNull(1) ?: "")
            }
            val u = params["uid"]
            val e = params["exp"]
            val sg = params["sign"]
            if (!u.isNullOrBlank() && !e.isNullOrBlank() && !sg.isNullOrBlank()) {
                return "$u:$e:$sg"
            }
        }
        return s
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        if (settingsPanel.visibility == View.VISIBLE) {
            showSettings(false)
            return
        }
        if (webView.canGoBack()) {
            webView.goBack()
        } else {
            super.onBackPressed()
        }
    }

    override fun onPause() {
        super.onPause()
        CookieManager.getInstance().flush()
    }
}
