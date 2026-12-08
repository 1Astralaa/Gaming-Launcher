import { useId } from 'react';
import { Card } from '@/components/Card/Card';
import { Switch } from '@/components/Switch/Switch';
import { useAppStore } from '@/state/appStore';
import { effectiveVolume } from '@/state/settings';
import styles from './SoundSection.module.css';

export function SoundSection() {
  const settings = useAppStore((s) => s.settings);
  const setTrailerVolume = useAppStore((s) => s.setTrailerVolume);
  const toggleMuted = useAppStore((s) => s.toggleMuted);
  const updateSettings = useAppStore((s) => s.updateSettings);
  const sliderId = useId();
  const volumeText = settings.muted ? 'Muted' : `${settings.trailerVolume}%`;

  return (
    <Card title="Sound">
      <div className={styles.slider}>
        <div className={styles.sliderLabel}>
          <label htmlFor={sliderId}>Trailer and video volume</label>
          <span className={styles.value} aria-hidden="true">
            {volumeText}
          </span>
        </div>
        <input
          id={sliderId}
          type="range"
          min={0}
          max={100}
          step={1}
          className={styles.range}
          value={effectiveVolume(settings)}
          aria-valuetext={volumeText}
          onChange={(e) => {
            setTrailerVolume(Number(e.target.value));
          }}
        />
      </div>
      <div className={styles.switches}>
        <Switch
          label="Mute trailers"
          showLabel
          tone="warning"
          checked={settings.muted}
          onChange={toggleMuted}
        />
        <Switch
          label="Autoplay trailers"
          showLabel
          checked={settings.autoplayTrailers}
          onChange={(autoplayTrailers) => {
            updateSettings({ autoplayTrailers });
          }}
        />
      </div>
    </Card>
  );
}
