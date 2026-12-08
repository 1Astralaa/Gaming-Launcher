import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import type { Trailer } from '@/data/types';
import { useAppStore } from '@/state/appStore';
import { effectiveVolume } from '@/state/settings';
import styles from './TrailerPlayer.module.css';

interface TrailerPlayerProps {
  trailer: Trailer;
  title: string;
  /** Start playing as soon as it mounts. */
  autoStart: boolean;
}

/**
 * Video player that follows Settings: volume and mute are applied on mount and
 * whenever they change. The native controls stay available for pausing and seeking.
 */
export function TrailerPlayer({ trailer, title, autoStart }: TrailerPlayerProps) {
  const video = useRef<HTMLVideoElement>(null);
  const volume = useAppStore((s) => effectiveVolume(s.settings));
  const muted = useAppStore((s) => s.settings.muted);
  const [blocked, setBlocked] = useState(false);

  useEffect(() => {
    const el = video.current;
    if (!el) return;
    el.volume = volume / 100;
    el.muted = muted;
  }, [volume, muted]);

  useEffect(() => {
    const el = video.current;
    if (!el || !autoStart) return;
    // The webview may refuse to start video with sound without a click; say so rather than fail silently.
    Promise.resolve(el.play()).catch(() => {
      setBlocked(true);
    });
  }, [autoStart]);

  return (
    <figure className={styles.figure}>
      {/* eslint-disable-next-line jsx-a11y/media-has-caption -- the captions <track> is rendered below whenever the provider supplies one; the rule cannot see conditional children */}
      <video
        ref={video}
        className={styles.video}
        controls
        playsInline
        preload="metadata"
        poster={trailer.posterUrl}
        aria-label={`${title} trailer`}
        onPlay={() => {
          setBlocked(false);
        }}
      >
        {trailer.sources.map((s) => (
          <source key={s.url} src={s.url} type={s.type} />
        ))}
        {trailer.captionsUrl && (
          <track kind="captions" src={trailer.captionsUrl} srcLang="en" label="English" />
        )}
      </video>
      <figcaption className={styles.caption}>
        {blocked ? 'Autoplay was blocked by the system. Press play to start. ' : ''}
        {muted ? 'Muted' : `Volume ${volume}%`} · <Link to="/settings">Sound settings</Link>
      </figcaption>
    </figure>
  );
}
