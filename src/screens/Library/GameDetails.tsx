import { Link } from 'react-router';
import { GameArt } from '@/components/GameArt/GameArt';
import { PlayButton } from '@/components/PlayButton/PlayButton';
import { formatLastPlayed, playtimeHours } from '@/data/format';
import { progressCopy, type OwnedGame } from '@/data/owned';
import { STORE_META } from '@/data/stores';
import { CopyPicker } from './CopyPicker';
import styles from './GameDetails.module.css';
import { GameOptions } from './GameOptions';
import { RecentAchievements } from './RecentAchievements';

export function GameDetails({ game }: { game: OwnedGame }) {
  const copy = game.primary;
  const progress = progressCopy(game);
  const onlyOnDisk = game.copies.every((c) => c.source === 'local');
  const stats = onlyOnDisk
    ? [
        { label: 'Play time', value: 'Not tracked' },
        { label: 'Last played', value: 'Not tracked' },
        { label: 'Achievements', value: 'Not linked' },
        { label: 'Plays with', value: STORE_META[copy.store].name },
      ]
    : [
        { label: 'Play time', value: `${playtimeHours(game.playtimeMinutes)} h` },
        { label: 'Last played', value: formatLastPlayed(game.lastPlayedAt) },
        {
          label: 'Achievements',
          value:
            progress.achievementsTotal > 0
              ? `${progress.achievementsUnlocked} / ${progress.achievementsTotal}`
              : 'None',
        },
        { label: 'Plays with', value: STORE_META[copy.store].name },
      ];

  return (
    <aside className={styles.panel} aria-label={`${game.title} details`}>
      <GameArt art={game.art} height={150} align="bottom" className={styles.art}>
        <h2 className={styles.title}>{game.title}</h2>
      </GameArt>
      <div className={styles.body}>
        <div className={styles.actions}>
          <PlayButton game={copy} variant="accent" wide />
          {copy.source === 'store' && <GameOptions game={copy} />}
        </div>
        <dl className={styles.stats}>
          {stats.map((s) => (
            <div key={s.label} className={styles.stat}>
              <dt className={styles.statLabel}>{s.label}</dt>
              <dd className={styles.statValue}>{s.value}</dd>
            </div>
          ))}
        </dl>
        {game.copies.length > 1 && <CopyPicker game={game} />}
        <RecentAchievements game={progress} />
        <Link to={`/store/game/${encodeURIComponent(game.title)}`} className={styles.storeLink}>
          Prices on Steam and GOG
        </Link>
      </div>
    </aside>
  );
}
