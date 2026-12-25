package com.wallhack.app

import android.content.Context
import android.content.SharedPreferences
import android.os.Handler
import android.os.Looper
import android.webkit.JavascriptInterface
import android.webkit.WebView
import org.json.JSONObject
import java.io.BufferedReader
import java.io.InputStreamReader
import java.io.OutputStreamWriter
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors

class WallHackBridge(
    private val context: Context,
    private val webView: WebView,
    private val prefs: SharedPreferences
) {
    private val executor = Executors.newSingleThreadExecutor()
    private val mainHandler = Handler(Looper.getMainLooper())
    private val server = "https://bot-1798095100-8754-qufpx.bothost.tech"

    @JavascriptInterface
    fun getToken(): String {
        return prefs.getString("wh_token", "") ?: ""
    }

    @JavascriptInterface
    fun saveToken(token: String) {
        prefs.edit().putString("wh_token", token).apply()
    }

    @JavascriptInterface
    fun requestMove(payloadJson: String) {
        executor.execute {
            val result = try {
                val url = URL("$server/api/move")
                val conn = url.openConnection() as HttpURLConnection
                conn.requestMethod = "POST"
                conn.setRequestProperty("Content-Type", "application/json")
                conn.doOutput = true
                conn.connectTimeout = 8000
                conn.readTimeout = 12000
                OutputStreamWriter(conn.outputStream).use { it.write(payloadJson) }
                val code = conn.responseCode
                val stream = if (code in 200..299) conn.inputStream else conn.errorStream
                val body = BufferedReader(InputStreamReader(stream)).readText()
                if (code == 401 || code == 403) {
                    JSONObject().put("ok", false).put("error", "Ключ недействителен").toString()
                } else if (code !in 200..299) {
                    val err = try { JSONObject(body).optString("error", "HTTP $code") } catch (_: Exception) { "HTTP $code" }
                    JSONObject().put("ok", false).put("error", err).toString()
                } else {
                    val data = JSONObject(body)
                    JSONObject().put("ok", true).put("data", data).toString()
                }
            } catch (e: Exception) {
                JSONObject().put("ok", false).put("error", "Нет связи: ${e.message}").toString()
            }

            val escaped = JSONObject.quote(result)
            mainHandler.post {
                webView.evaluateJavascript(
                    "typeof window.__WH_onMoveResult==='function'&&window.__WH_onMoveResult($escaped)",
                    null
                )
            }
        }
    }
}
