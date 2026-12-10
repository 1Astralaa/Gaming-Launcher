import { useState } from 'react';
import { Card } from '@/components/Card/Card';
import { ChipGroup, type ChipOption } from '@/components/ChipGroup/ChipGroup';
import { ProgressBar } from '@/components/ProgressBar/ProgressBar';
import type { Game } from '@/data/types';
import styles from './Showcase.module.css';
import { showcaseRows, type ShowcaseMode } from './showcaseRows';

const MODES: readonly ChipOption<ShowcaseMode>[] = [
  { value: 'achievements', label: 'Achievements' },
  { value: 'playtime', label: 'Play time' },
];

export function Showcase({ games }: { games: readonly Game[] }) {
  const [mode, setMode] = useState<ShowcaseMode>('achievements');
  const rows = showcaseRows(games, mode);

  return (
    <Card
      title="Achievement showcase"
      className={styles.card}
      action={<ChipGroup label="Show top games by" options={MODES} value={mode} onChange={setMode} />}
    >
      {rows.length === 0 ? (
        <p className={styles.empty}>Play some games to fill your showcase.</p>
      ) : (
        <ol className={styles.list}>
          {rows.map((row) => (
            <li key={row.game.id} className={styles.row}>
              <span
                className={styles.swatch}
                style={{ backgroundColor: row.game.art.placeholderColor }}
                aria-hidden="true"
              />
              <div className={styles.body}>
                <div className={styles.line}>
                  <span className={styles.title}>{row.game.title}</span>
                  <span className={styles.detail}>{row.detail}</span>
                </div>
                <ProgressBar
                  value={row.value}
                  max={row.max}
                  label={`${row.game.title} ${mode === 'achievements' ? 'achievements' : 'play time'}`}
                />
              </div>
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}
