import { Card } from '@/components/Card/Card';
import { moveFocusWithArrows } from '@/components/keyboard/arrowFocus';
import { useAppStore } from '@/state/appStore';
import { ACCENTS, THEMES, type Accent, type Theme } from '@/state/settings';
import styles from './ThemeSection.module.css';

const THEME_NAMES: Record<Theme, string> = { dark: 'Dark', midnight: 'Midnight', light: 'Light' };
const ACCENT_NAMES: Record<Accent, string> = {
  violet: 'Violet',
  blue: 'Blue',
  teal: 'Teal',
  orange: 'Orange',
  pink: 'Pink',
};

/** Theme and accent pickers. Changes apply to the whole app immediately and are saved. */
export function ThemeSection() {
  const theme = useAppStore((s) => s.settings.theme);
  const accent = useAppStore((s) => s.settings.accent);
  const updateSettings = useAppStore((s) => s.updateSettings);

  return (
    <Card title="Theme">
      {/* eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- arrow keys bubble up from the buttons inside */}
      <div role="group" aria-label="Theme" className={styles.modes} onKeyDown={moveFocusWithArrows}>
        {THEMES.map((t) => (
          <button
            key={t}
            type="button"
            className={styles.mode}
            aria-pressed={t === theme}
            onClick={() => {
              updateSettings({ theme: t });
            }}
          >
            <span className={styles.modeSwatch} data-preview={t} aria-hidden="true" />
            <span className={styles.modeName}>{THEME_NAMES[t]}</span>
          </button>
        ))}
      </div>

      <span className={styles.label} id="accent-label">
        Accent colour
      </span>
      {/* eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- arrow keys bubble up from the buttons inside */}
      <div
        role="group"
        aria-labelledby="accent-label"
        className={styles.accents}
        onKeyDown={moveFocusWithArrows}
      >
        {ACCENTS.map((a) => (
          <button
            key={a}
            type="button"
            className={styles.accent}
            data-swatch={a}
            aria-label={`Accent ${ACCENT_NAMES[a]}`}
            aria-pressed={a === accent}
            onClick={() => {
              updateSettings({ accent: a });
            }}
          />
        ))}
      </div>

      <div className={styles.preview} data-preview={theme}>
        <span className={styles.previewText}>Preview · {THEME_NAMES[theme]}</span>
        <span className={styles.previewChip} aria-hidden="true">
          Play
        </span>
      </div>
    </Card>
  );
}
