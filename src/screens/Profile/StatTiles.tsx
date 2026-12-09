import type { OwnedStats } from '@/data/owned';
import styles from './StatTiles.module.css';

export function StatTiles({ stats }: { stats: OwnedStats }) {
  const tiles = [
    { label: 'Games owned', value: stats.games },
    { label: 'Hours played', value: Math.floor(stats.playtimeMinutes / 60) },
    { label: 'Achievements', value: stats.achievementsUnlocked },
    { label: 'Perfect games', value: stats.perfectGames },
  ];
  return (
    <dl className={styles.grid}>
      {tiles.map((t) => (
        <div key={t.label} className={styles.tile}>
          <dt className={styles.label}>{t.label}</dt>
          <dd className={styles.value}>{t.value.toLocaleString('en-GB')}</dd>
        </div>
      ))}
    </dl>
  );
}
