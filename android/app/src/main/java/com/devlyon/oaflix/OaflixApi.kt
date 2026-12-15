package com.devlyon.oaflix

import android.content.Context
import com.google.gson.Gson
import com.google.gson.reflect.TypeToken
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import java.io.IOException
import java.util.concurrent.TimeUnit


data class PlaybackSource(val label:String, val height:Int, val path:String, val default:Boolean=false)
data class SubtitleSource(val label:String, val language:String, val path:String)
\nclass OaflixApi(context: Context) {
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
                val message = try { gson.fromJson(body, Map::class.java)["msg"]?.toString()
                    ?: gson.fromJson(body, Map::class.java)["message"]?.toString() } catch (_: Exception) { null }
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
        prefs.edit().putString("access_token", token).putString("refresh_token", data["refresh_token"]?.toString()).apply()
    }

    fun signOut() { prefs.edit().clear().apply() }

    private fun parseSources(value: Any?): List<PlaybackSource> = (value as? List<*>)?.mapNotNull { item -> (item as? Map<*, *>)?.let { m -> val path=m["path"]?.toString() ?: return@let null; PlaybackSource(m["label"]?.toString() ?: "Original", (m["height"] as? Number)?.toInt() ?: 0, path, m["default"] as? Boolean ?: false) } } ?: emptyList()\n    private fun parseSubtitles(value: Any?): List<SubtitleSource> = (value as? List<*>)?.mapNotNull { item -> (item as? Map<*, *>)?.let { m -> val path=m["path"]?.toString() ?: return@let null; SubtitleSource(m["label"]?.toString() ?: "Subtitles", m["language"]?.toString() ?: "en", path) } } ?: emptyList()\n\n    fun signedMediaUrl(path: String): String {\n        val encoded = path.split("/").joinToString("/") { java.net.URLEncoder.encode(it, "UTF-8").replace("+", "%20") }\n        val body = gson.toJson(mapOf("expiresIn" to 21600)).toRequestBody("application/json".toMediaType())\n        val token = prefs.getString("access_token", null)\n        val json = execute(request("/storage/v1/object/sign/oaflix-media/$encoded", token).post(body).build())\n        val data = gson.fromJson(json, Map::class.java)\n        val signed = data["signedURL"]?.toString() ?: throw IOException("Could not prepare secure playback.")\n        return if (signed.startsWith("http")) signed else base + "/storage/v1" + signed\n    }\n\n    fun serializeQualities(items: List<PlaybackSource>) = gson.toJson(items)\n    fun serializeSubtitles(items: List<SubtitleSource>) = gson.toJson(items)\n\n    fun movies(): List<Movie> {
        val token = prefs.getString("access_token", null)
        val path = "/rest/v1/movies?select=id,title,synopsis,poster_url,video_path,playback_sources,subtitle_tracks&is_published=eq.true&order=created_at.desc"
        val json = execute(request(path, token).get().build())
        val type = object : TypeToken<List<Map<String, Any?>>>() {}.type
        val rows: List<Map<String, Any?>> = gson.fromJson(json, type)
        return rows.mapNotNull { row ->
            val id = row["id"]?.toString() ?: return@mapNotNull null
            Movie(id, row["title"]?.toString() ?: "Untitled", row["synopsis"]?.toString(),
                row["poster_url"]?.toString(), row["video_url"]?.toString())
        }
    }
}
