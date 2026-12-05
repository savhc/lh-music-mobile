// 修补依赖源码以使构建的依赖恢复正常工作

const fs = require('node:fs')
const path = require('node:path')

const rootPath = path.join(__dirname, './')
const musicManagerPath = path.join(rootPath, 'node_modules/react-native-track-player/android/src/main/java/com/guichaguri/trackplayer/service/MusicManager.java')

const patchs = [
  // 将播放器的音频会话 ID 暴露给应用层音效引擎（cn.toside.music.mobile.audiofx）
  [
    musicManagerPath,
    `import androidx.media3.common.C;
import androidx.media3.common.TrackSelectionParameters;`,
    `import androidx.media3.common.C;
import androidx.media3.common.Player;
import androidx.media3.common.TrackSelectionParameters;`,
  ],
  [
    musicManagerPath,
    `        player.setTrackSelectionParameters(trackSelectionParameters);
        // player.addAudioOffloadListener(new ExoPlayer.AudioOffloadListener() {`,
    `        player.setTrackSelectionParameters(trackSelectionParameters);
        // 将播放器的音频会话 ID 暴露给应用层音效引擎
        AudioSessionBus.setSessionId(player.getAudioSessionId());
        player.addListener(new Player.Listener() {
            @Override
            public void onAudioSessionIdChanged(int audioSessionId) {
                AudioSessionBus.setSessionId(audioSessionId);
            }
        });
        // player.addAudioOffloadListener(new ExoPlayer.AudioOffloadListener() {`,
  ],
  [
    musicManagerPath,
    `        this.playback = playback;

        if(this.playback != null) {
            this.playback.initialize();
        }
    }`,
    `        this.playback = playback;

        if(this.playback != null) {
            this.playback.initialize();
        } else {
            AudioSessionBus.setSessionId(0);
        }
    }`,
  ],
  [
    musicManagerPath,
    `        // Release the playback resources
        if(playback != null) playback.destroy();`,
    `        // Release the playback resources
        AudioSessionBus.setSessionId(0);
        if(playback != null) playback.destroy();`,
  ],
  [
    musicManagerPath,
    `        // Release the locks
        if(wakeLock.isHeld()) wakeLock.release();
        if(wifiLock != null && wifiLock.isHeld()) wifiLock.release();
    }

}`,
    `        // Release the locks
        if(wakeLock.isHeld()) wakeLock.release();
        if(wifiLock != null && wifiLock.isHeld()) wifiLock.release();
    }

    /**
     * 播放器音频会话 ID 总线，供应用层音效引擎订阅并挂载 AudioEffect。
     */
    public static final class AudioSessionBus {
        public interface Listener {
            void onAudioSessionIdChanged(int sessionId);
        }

        private static final java.util.List<Listener> listeners = new java.util.concurrent.CopyOnWriteArrayList<>();
        private static volatile int sessionId = 0;

        private AudioSessionBus() {}

        public static int getSessionId() {
            return sessionId;
        }

        public static void setSessionId(int id) {
            if (id < 0) id = 0;
            if (sessionId == id) return;
            sessionId = id;
            for (Listener listener : listeners) {
                try {
                    listener.onAudioSessionIdChanged(id);
                } catch (Throwable ignored) {
                }
            }
        }

        public static void addListener(Listener listener) {
            if (listener == null) return;
            listeners.add(listener);
            try {
                listener.onAudioSessionIdChanged(sessionId);
            } catch (Throwable ignored) {
            }
        }

        public static void removeListener(Listener listener) {
            listeners.remove(listener);
        }
    }

}`,
  ],
]

;(async() => {
  for (const [filePath, fromStr, toStr] of patchs) {
    console.log(`Patching ${filePath.replace(rootPath, '')}`)
    try {
      const file = (await fs.promises.readFile(filePath)).toString()
      await fs.promises.writeFile(filePath, file.replace(fromStr, toStr))
    } catch (err) {
      console.error(`Patch ${filePath.replace(rootPath, '')} failed: ${err.message}`)
    }
  }
  console.log('\nDependencies patch finished.\n')
})()

