package com.devlyon.oaflix

import android.content.pm.ActivityInfo
import android.os.Bundle
import android.view.WindowManager
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.lifecycle.lifecycleScope
import androidx.media3.common.MediaItem
import androidx.media3.common.MimeTypes
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.ui.PlayerView
import com.google.gson.Gson
import com.google.gson.reflect.TypeToken
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

class PlaybackActivity : ComponentActivity() {
    private var player: ExoPlayer? = null
    private val api by lazy { OaflixApi(this) }
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        val title = intent.getStringExtra("title").orEmpty()
        val movieId = intent.getStringExtra("movie_id").orEmpty()
        val original = intent.getStringExtra("video").orEmpty()
        val qualities: List<PlaybackSource> = Gson().fromJson(intent.getStringExtra("qualities"), object: TypeToken<List<PlaybackSource>>(){}.type) ?: emptyList()
        val subtitles: List<SubtitleSource> = Gson().fromJson(intent.getStringExtra("subtitles"), object: TypeToken<List<SubtitleSource>>(){}.type) ?: emptyList()
        var signedQualities by mutableStateOf<List<Pair<PlaybackSource,String>>>(emptyList())
        var signedSubs by mutableStateOf<List<Pair<SubtitleSource,String>>>(emptyList())
        var selectedQuality by mutableStateOf("Auto")
        var selectedSubtitle by mutableStateOf("Off")
        var error by mutableStateOf("")
        player = ExoPlayer.Builder(this).build()
        lifecycleScope.launch {
            try {
                val all = withContext(Dispatchers.IO) {
                    val q = qualities.map { it to api.signedMediaUrl(it.path) }
                    val s = subtitles.map { it to api.signedMediaUrl(it.path) }
                    q to s
                }
                signedQualities = all.first
                signedSubs = all.second
                val first = signedQualities.firstOrNull { it.first.default } ?: signedQualities.maxByOrNull { it.first.height }
                val url = first?.second ?: withContext(Dispatchers.IO) { api.signedMediaUrl(original) }
                prepare(url, null)
            } catch (e: Exception) { error = e.message ?: "Playback could not be prepared." }
        }
        setContent {
            MaterialTheme(colorScheme = darkColorScheme(primary = Color(0xFFE5093B), background = Color.Black)) {
                Column(Modifier.fillMaxSize()) {
                    AndroidView(factory = { context -> PlayerView(context).apply { player = this@PlaybackActivity.player; useController = true } }, modifier = Modifier.weight(1f).fillMaxWidth())
                    Row(Modifier.fillMaxWidth().padding(8.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        var qMenu by remember { mutableStateOf(false) }
                        var sMenu by remember { mutableStateOf(false) }
                        Box {
                            TextButton(onClick={qMenu=true}) { Text("Quality: $selectedQuality") }
                            DropdownMenu(expanded=qMenu,onDismissRequest={qMenu=false}) {
                                DropdownMenuItem(text={Text("Auto")},onClick={ { qMenu=false; selectedQuality="Auto"; signedQualities.maxByOrNull { it.first.height }?.let { prepare(it.second, currentSubtitleUrl()) } } })
                                signedQualities.sortedByDescending { it.first.height }.forEach { item ->
                                    DropdownMenuItem(text={Text(item.first.label)},onClick={ { qMenu=false; selectedQuality=item.first.label; prepare(item.second,currentSubtitleUrl()) } })
                                }
                            }
                        }
                        Box {
                            TextButton(onClick={sMenu=true}) { Text("Subtitles: $selectedSubtitle") }
                            DropdownMenu(expanded=sMenu,onDismissRequest={sMenu=false}) {
                                DropdownMenuItem(text={Text("Off")},onClick={ { sMenu=false; selectedSubtitle="Off"; currentQualityUrl()?.let { prepare(it,null) } } })
                                signedSubs.forEach { item ->
                                    DropdownMenuItem(text={Text(item.first.label)},onClick={ { sMenu=false; selectedSubtitle=item.first.label; currentQualityUrl()?.let { prepare(it,item.second) } } })
                                }
                            }
                        }
                        TextButton(onClick={finish}) { Text("Done") }
                    }
                    if (error.isNotBlank()) Text(error,color=Color(0xFFFF758C),modifier=Modifier.padding(8.dp))
                }
            }
        }
    }
    private fun currentSubtitleUrl() = signedSubs.firstOrNull { it.first.label == selectedSubtitle }?.second
    private fun currentQualityUrl() = signedQualities.firstOrNull { it.first.label == selectedQuality }?.second ?: signedQualities.maxByOrNull { it.first.height }?.second
    private fun prepare(url:String, subtitleUrl:String?) {
        val current = player?.currentPosition ?: 0L
        val wasPlaying = player?.isPlaying ?: false
        val builder = MediaItem.Builder().setUri(url)
        if (subtitleUrl != null) builder.setSubtitleConfigurations(listOf(
            MediaItem.SubtitleConfiguration.Builder(android.net.Uri.parse(subtitleUrl))
                .setMimeType(MimeTypes.TEXT_VTT).setLanguage("en").setLabel(selectedSubtitle).build()
        ))
        player?.setMediaItem(builder.build())
        player?.prepare()
        player?.seekTo(current)
        if (wasPlaying) player?.play()
    }
    override fun onStop() { super.onStop(); player?.pause() }
    override fun onDestroy() { player?.release(); player=null; super.onDestroy() }
}
