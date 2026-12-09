import { GameArt } from '@/components/GameArt/GameArt';
import { PlayButton } from '@/components/PlayButton/PlayButton';
import { formatLastPlayed, playtimeHours } from '@/data/format';
import { STORE_META } from '@/data/stores';
import type { LibraryGame } from '@/data/types';
import styles from './GameDetails.module.css';
import { GameOptions } from './GameOptions';
import { RecentAchievements } from './RecentAchievements';

export function GameDetails({ game }: { game: LibraryGame }) {
  const local = game.source === 'local';
  const stats = local
    ? [
        { label: 'Play time', value: 'Not tracked' },
        { label: 'Last played', value: 'Not tracked' },
        { label: 'Achievements', value: 'Not linked' },
        { label: 'From', value: STORE_META[game.store].name },
      ]
    : [
        { label: 'Play time', value: `${playtimeHours(game.playtimeMinutes)} h` },
        { label: 'Last played', value: formatLastPlayed(game.lastPlayedAt) },
        {
          label: 'Achievements',
          value:
            game.achievementsTotal > 0 ? `${game.achievementsUnlocked} / ${game.achievementsTotal}` : 'None',
        },
        { label: 'From', value: STORE_META[game.store].name },
      ];

  return (
    <aside className={styles.panel} aria-label={`${game.title} details`}>
      <GameArt art={game.art} height={150} align="bottom" className={styles.art}>
        <h2 className={styles.title}>{game.title}</h2>
      </GameArt>
      <div className={styles.body}>
        <div className={styles.actions}>
          <PlayButton game={game} variant="accent" wide />
          {!local && <GameOptions game={game} />}
        </div>
        <dl className={styles.stats}>
          {stats.map((s) => (
            <div key={s.label} className={styles.stat}>
              <dt className={styles.statLabel}>{s.label}</dt>
              <dd className={styles.statValue}>{s.value}</dd>
            </div>
          ))}
        </dl>
        <RecentAchievements game={game} />
      </div>
    </aside>
  );
}
