package com.devlyon.oaflix

import android.app.DownloadManager
import android.content.Context
import android.net.Uri
import android.os.Environment
import android.widget.Toast
import com.google.gson.Gson
import com.google.gson.reflect.TypeToken
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import java.io.IOException
import java.net.URLEncoder
import java.util.concurrent.TimeUnit

data class PlaybackSource(val label:String, val height:Int, val path:String, val default:Boolean=false)
data class SubtitleSource(val label:String, val language:String, val path:String)

class OaflixApi(private val context: Context) {
    private val prefs = context.getSharedPreferences("oaflix_session", Context.MODE_PRIVATE)
    private val gson = Gson()
    private val client = OkHttpClient.Builder().connectTimeout(20, TimeUnit.SECONDS).readTimeout(45, TimeUnit.SECONDS).build()
    private val base = BuildConfig.SUPABASE_URL
    private val key = BuildConfig.SUPABASE_KEY
    fun hasSession() = !prefs.getString("access_token", null).isNullOrBlank()

    private fun request(path: String, token: String? = null): Request.Builder =
        Request.Builder().url("$base$path").header("apikey", key)
            .header("Authorization", "Bearer ${token ?: key}")

    private fun execute(request: Request): String {
        client.newCall(request).execute().use { response ->
            val body = response.body?.string().orEmpty()
            if (!response.isSuccessful) {
                val message = try {
                    val parsed = gson.fromJson(body, Map::class.java)
                    parsed["msg"]?.toString() ?: parsed["message"]?.toString()
                } catch (_: Exception) { null }
                throw IOException(message ?: "OAFLIX connection error (${response.code}).")
            }
            return body
        }
    }

    fun signIn(email: String, password: String) {
        val body = gson.toJson(mapOf("email" to email, "password" to password))
            .toRequestBody("application/json".toMediaType())
        val json = execute(request("/auth/v1/token?grant_type=password").post(body).build())
        val data = gson.fromJson(json, Map::class.java)
        val token = data["access_token"]?.toString() ?: throw IOException("No session returned.")
        prefs.edit().putString("access_token", token)
            .putString("refresh_token", data["refresh_token"]?.toString()).apply()
    }

    fun signOut() { prefs.edit().clear().apply() }

    private fun parseSources(value: Any?): List<PlaybackSource> =
        (value as? List<*>)?.mapNotNull { item ->
            (item as? Map<*, *>)?.let { row ->
                val path = row["path"]?.toString() ?: return@let null
                PlaybackSource(row["label"]?.toString() ?: "Original",
                    (row["height"] as? Number)?.toInt() ?: 0, path,
                    row["default"] as? Boolean ?: false)
            }
        } ?: emptyList()

    private fun parseSubtitles(value: Any?): List<SubtitleSource> =
        (value as? List<*>)?.mapNotNull { item ->
            (item as? Map<*, *>)?.let { row ->
                val path = row["path"]?.toString() ?: return@let null
                SubtitleSource(row["label"]?.toString() ?: "Subtitles",
                    row["language"]?.toString() ?: "en", path)
            }
        } ?: emptyList()

    fun signedMediaUrl(path: String, downloadFileName: String? = null): String {
        val encoded = path.split("/").joinToString("/") {
            URLEncoder.encode(it, "UTF-8").replace("+", "%20")
        }
        val body = gson.toJson(mapOf("expiresIn" to 21600))
            .toRequestBody("application/json".toMediaType())
        val token = prefs.getString("access_token", null)
        val json = execute(request("/storage/v1/object/sign/oaflix-media/$encoded", token).post(body).build())
        val data = gson.fromJson(json, Map::class.java)
        val signed = data["signedURL"]?.toString() ?: throw IOException("Could not prepare secure media access.")
        val absolute = if (signed.startsWith("http")) signed else base + "/storage/v1" + signed
        if (downloadFileName.isNullOrBlank()) return absolute
        val separator = if (absolute.contains("?")) "&" else "?"
        return absolute + separator + "download=" + URLEncoder.encode(downloadFileName, "UTF-8")
    }

    fun enqueueDownload(url: String, fileName: String, title: String) {
        val safeName = fileName.replace(Regex("[^A-Za-z0-9._-]"), "-").take(120).ifBlank { "oaflix-video.mp4" }
        val request = DownloadManager.Request(Uri.parse(url))
            .setTitle(title)
            .setDescription("Downloading for offline viewing")
            .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
            .setAllowedOverMetered(true)
            .setAllowedOverRoaming(false)
            .setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, safeName)
        val manager = context.getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager
        manager.enqueue(request)
        Toast.makeText(context, "Download started. Check your notifications.", Toast.LENGTH_LONG).show()
    }

    fun movies(): List<Movie> {
        val token = prefs.getString("access_token", null)
        val path = "/rest/v1/movies?select=id,title,synopsis,poster_path,video_path,playback_sources,subtitle_tracks&is_published=eq.true&order=created_at.desc"
        val json = execute(request(path, token).get().build())
        val type = object : TypeToken<List<Map<String, Any?>>>() {}.type
        val rows: List<Map<String, Any?>> = gson.fromJson(json, type)
        return rows.mapNotNull { row ->
            val id = row["id"]?.toString() ?: return@mapNotNull null
            val posterPath = row["poster_path"]?.toString()
            val posterUrl = posterPath?.let { runCatching { signedMediaUrl(it) }.getOrNull() }
            Movie(id, row["title"]?.toString() ?: "Untitled", row["synopsis"]?.toString(),
                posterUrl, row["video_path"]?.toString(),
                parseSources(row["playback_sources"]), parseSubtitles(row["subtitle_tracks"]))
        }
    }
}
