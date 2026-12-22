import { useEffect, useRef, useState } from 'react';
import { Play, SkipForward, Volume1, Volume2, VolumeX } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { winterAudio, type AudioEngineSnapshot } from '../lib/audioEngine';

interface MusicBoxControlProps {
  /** Compact inline layout inside the floating FrostBar */
  className?: string;
}

export function MusicBoxControl({ className = '' }: MusicBoxControlProps) {
  const { t } = useTranslation();
  const [audio, setAudio] = useState<AudioEngineSnapshot>(() =>
    winterAudio.getSnapshot(),
  );
  const [isVolumeHover, setIsVolumeHover] = useState(false);
  const [isVolumePinned, setIsVolumePinned] = useState(false);
  const isVolumeOpen = isVolumeHover || isVolumePinned;
  const volumeWrapRef = useRef<HTMLDivElement | null>(null);
  const hoverCloseTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return winterAudio.subscribe(setAudio);
  }, []);

  // Close volume popover when clicking outside or pressing Escape
  useEffect(() => {
    if (!isVolumeOpen) return;

    const handlePointerDown = (event: PointerEvent) => {
      if (
        volumeWrapRef.current &&
        !volumeWrapRef.current.contains(event.target as Node)
      ) {
        setIsVolumePinned(false);
        setIsVolumeHover(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsVolumePinned(false);
        setIsVolumeHover(false);
      }
    };

    window.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isVolumeOpen]);

  useEffect(() => {
    return () => {
      if (hoverCloseTimerRef.current !== null) {
        window.clearTimeout(hoverCloseTimerRef.current);
      }
    };
  }, []);

  const volumePercent = audio.isMuted ? 0 : Math.round(audio.volume * 100);

  const handleVolumeMouseEnter = () => {
    if (hoverCloseTimerRef.current !== null) {
      window.clearTimeout(hoverCloseTimerRef.current);
      hoverCloseTimerRef.current = null;
    }
    setIsVolumeHover(true);
  };

  const handleVolumeMouseLeave = () => {
    hoverCloseTimerRef.current = window.setTimeout(() => {
      setIsVolumeHover(false);
    }, 180);
  };

  const handleVolumeButtonClick = () => {
    if (isVolumePinned) {
      setIsVolumePinned(false);
      setIsVolumeHover(false);
    } else {
      setIsVolumePinned(true);
    }
  };

  const VolumeIcon =
    audio.isMuted || audio.volume <= 0.001
      ? VolumeX
      : audio.volume <= 0.45
        ? Volume1
        : Volume2;

  const trackTitle = t(`common.musicBox.tracks.${audio.currentTrack.id}.title`, {
    defaultValue: audio.currentTrack.title,
  });
  const trackSubtitle = t(`common.musicBox.tracks.${audio.currentTrack.id}.subtitle`, {
    defaultValue: audio.currentTrack.subtitle,
  });

  return (
    <div
      className={`relative flex items-center gap-1 rounded-xl bg-[var(--panel-surface,rgba(255,255,255,0.82))] border border-[var(--panel-input-border,#CBD5E1)] px-1.5 py-1 shadow-xs transition-colors duration-300 ${className}`}
      data-testid="music-box-control"
    >
      {/* Play / Pause Button with tiny animated equalizer bars while playing */}
      <button
        type="button"
        data-audio-control="true"
        onClick={() => winterAudio.togglePlay()}
        aria-label={audio.isPlaying ? t('common.musicBox.pause') : t('common.musicBox.play')}
        aria-pressed={audio.isPlaying}
        title={audio.isPlaying ? t('common.musicBox.pause') : t('common.musicBox.play')}
        className={`inline-flex items-center justify-center w-8 h-8 rounded-lg transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--panel-accent)] ${
          audio.isPlaying
            ? 'bg-[var(--panel-accent-soft,#E0F2FE)] text-[var(--panel-accent,#0284C7)]'
            : 'bg-[var(--panel-surface-strong,#FFFFFF)] text-[var(--panel-ink,#0F172A)] hover:bg-[var(--panel-accent-soft,#E0F2FE)] hover:text-[var(--panel-accent,#0284C7)]'
        }`}
      >
        {audio.isPlaying ? (
          <span
            aria-hidden="true"
            data-testid="music-eq-bars"
            className="inline-flex items-end justify-center gap-[2.5px] h-3.5 w-3.5"
          >
            <span className="w-[2.5px] h-full rounded-full bg-[var(--panel-accent,#0284C7)] animate-eq-bar-1" />
            <span className="w-[2.5px] h-full rounded-full bg-[var(--panel-accent-light,#38BDF8)] animate-eq-bar-2" />
            <span className="w-[2.5px] h-full rounded-full bg-[var(--panel-accent,#0284C7)] animate-eq-bar-3" />
          </span>
        ) : (
          <Play className="w-3.5 h-3.5 fill-current ml-0.5" aria-hidden="true" />
        )}
      </button>

      {/* Active Track Name (shown when viewport has comfortable room so it never truncates to 1 letter) */}
      <div
        className="hidden min-[430px]:block min-w-0 flex-1 px-1 xl:flex-initial xl:max-w-[140px]"
        title={`${trackTitle} (${trackSubtitle})`}
      >
        <p
          data-testid="music-track-title"
          className="text-xs font-medium text-[var(--panel-ink,#0F172A)] truncate leading-tight"
        >
          {trackTitle}
        </p>
      </div>

      {/* Next Track Button */}
      <button
        type="button"
        data-audio-control="true"
        onClick={() => winterAudio.nextTrack()}
        aria-label={t('common.musicBox.nextTrack')}
        title={t('common.musicBox.nextTrack')}
        className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-[var(--panel-ink-muted,#475569)] hover:text-[var(--panel-accent,#0284C7)] hover:bg-[var(--panel-accent-soft,#E0F2FE)] transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--panel-accent)]"
      >
        <SkipForward className="w-3.5 h-3.5" aria-hidden="true" />
      </button>

      {/* Volume Button + Hover/Click Frosted Slider Popover */}
      <div
        ref={volumeWrapRef}
        className="relative shrink-0"
        onMouseEnter={handleVolumeMouseEnter}
        onMouseLeave={handleVolumeMouseLeave}
      >
        <button
          type="button"
          data-audio-control="true"
          onClick={handleVolumeButtonClick}
          aria-label={t('common.musicBox.volume')}
          aria-expanded={isVolumeOpen}
          title={t('common.musicBox.volumeWithPercent', { percent: volumePercent })}
          className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-[var(--panel-ink-muted,#475569)] hover:text-[var(--panel-accent,#0284C7)] hover:bg-[var(--panel-accent-soft,#E0F2FE)] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--panel-accent)]"
        >
          <VolumeIcon className="w-3.5 h-3.5" aria-hidden="true" />
        </button>

        {isVolumeOpen && (
          <div
            data-testid="volume-popover"
            className="absolute right-0 top-full pt-2 z-50"
          >
            <div className="w-48 max-w-[calc(100vw-2rem)] rounded-xl bg-[var(--panel-surface-strong,#FFFFFF)] border border-[var(--panel-input-border,#CBD5E1)] shadow-[0_14px_34px_rgba(15,23,42,0.16)] px-3 py-2.5 flex items-center gap-2.5">
              <button
                type="button"
                data-audio-control="true"
                onClick={() => winterAudio.toggleMute()}
                aria-label={
                  audio.isMuted ? t('common.musicBox.unmute') : t('common.musicBox.mute')
                }
                className="inline-flex items-center justify-center w-8 h-8 text-[var(--panel-ink-muted,#475569)] hover:text-[var(--panel-accent,#0284C7)] transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--panel-accent)] rounded-lg"
              >
                <VolumeIcon className="w-4 h-4" aria-hidden="true" />
              </button>

              <input
                type="range"
                data-audio-control="true"
                min={0}
                max={100}
                step={1}
                value={volumePercent}
                aria-label={t('common.musicBox.volumeSliderAria')}
                onChange={(event) => {
                  winterAudio.setVolume(Number(event.target.value) / 100);
                }}
                style={{
                  background: `linear-gradient(to right, var(--panel-accent, #0284C7) 0%, var(--panel-accent-light, #38BDF8) ${volumePercent}%, var(--panel-input-border, #CBD5E1) ${volumePercent}%, var(--panel-input-border, #CBD5E1) 100%)`,
                }}
                className="frost-slider flex-1 w-full cursor-pointer"
              />

              <span
                data-testid="volume-percent-label"
                className="text-[11px] font-semibold text-[var(--panel-ink,#0F172A)] tabular-nums w-8 text-right shrink-0"
              >
                %{volumePercent}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Unobtrusive Autoplay Unlock Hint — vanishes immediately upon first interaction */}
      {audio.needsUserGesture && !audio.isPlaying && !audio.userPaused && (
        <div className="absolute left-0 sm:left-1/2 sm:-translate-x-1/2 top-full mt-1.5 z-40 max-w-[calc(100vw-2rem)]">
          <button
            type="button"
            data-audio-control="true"
            data-testid="music-unlock-hint"
            onClick={() => winterAudio.startWithFadeIn()}
            className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-medium text-[var(--panel-ink,#0F172A)] backdrop-blur-lg bg-[var(--panel-surface-strong,#FFFFFF)] border border-[var(--panel-accent-border,#BAE6FD)] shadow-[0_6px_18px_rgba(15,23,42,0.14)] whitespace-normal sm:whitespace-nowrap text-center leading-snug max-w-full transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--panel-accent)]"
          >
            <span>{t('common.musicBox.startMusicHint')}</span>
          </button>
        </div>
      )}
    </div>
  );
}
