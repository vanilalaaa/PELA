import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import { Directory, File, Paths } from 'expo-file-system';
import { audioFileName, type AudioPlayerPort, type AudioPrefetchPort } from '../../application/audio';

/** Thư mục audio tải sẵn (document: không bị hệ thống dọn như cache). */
const dir = () => new Directory(Paths.document, 'audio');
const localFile = (url: string) => new File(dir(), audioFileName(url));

/** Xóa mọi audio đã tải (khi xóa tài khoản). */
export async function clearDownloadedAudio(): Promise<void> {
  const d = dir();
  if (d.exists) d.delete();
}

/** Tải sẵn audio bằng expo-file-system; file đã có thì bỏ qua. */
export function createExpoAudioPrefetch(): AudioPrefetchPort {
  return {
    async prefetch(urls) {
      try {
        const d = dir();
        if (!d.exists) d.create({ intermediates: true });
      } catch {
        return;
      }
      for (const url of urls) {
        if (!/^https?:/.test(url)) continue;
        const f = localFile(url);
        if (f.exists) continue;
        await File.downloadFileAsync(url, f).catch(() => undefined);
      }
    },
  };
}

/** Âm thanh mẫu của mock (`mock://audio/<tên>`); bản thật dùng URL Storage do server trả. */
const mockAudio = (url: string): number | undefined =>
  url === 'mock://audio/uncle' ? (require('../../../../assets/mock/uncle.m4a') as number) : undefined;

/** Cài AudioPlayerPort bằng expo-audio: một player dùng chung, thay nguồn mỗi lần phát. */
export function createExpoAudioPlayer(): AudioPlayerPort {
  let player: AudioPlayer | null = null;
  let playing = false;
  /** Tốc độ đang chọn: áp dụng cho lần phát sau khi người học đổi tốc độ lúc chưa phát. */
  let currentRate = 1;
  const listeners = new Set<(playing: boolean) => void>();
  const emit = (next: boolean) => {
    if (next === playing) return;
    playing = next;
    listeners.forEach((l) => l(next));
  };
  const ensure = () => {
    if (player) return player;
    player = createAudioPlayer(null);
    player.addListener('playbackStatusUpdate', (s) => emit(s.playing && !s.didJustFinish));
    return player;
  };
  return {
    async play(url, rate = 1) {
      currentRate = rate;
      const p = ensure();
      const cached = /^https?:/.test(url) ? localFile(url) : null;
      const source = url.startsWith('mock://') ? mockAudio(url) : cached?.exists ? cached.uri : url;
      if (source === undefined) throw new Error('AUDIO_NOT_FOUND');
      p.replace(source);
      await p.seekTo(0);
      p.setPlaybackRate(rate);
      p.play();
      emit(true);
    },
    stop() {
      player?.pause();
      emit(false);
    },
    pause() {
      if (!playing) return;
      player?.pause();
      emit(false);
    },
    resume() {
      if (!player || playing) return;
      player.setPlaybackRate(currentRate);
      player.play();
      emit(true);
    },
    setRate(rate) {
      currentRate = rate;
      player?.setPlaybackRate(rate);
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
