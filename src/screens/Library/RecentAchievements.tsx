import { Button } from '@/components/Button/Button';
import { TrophyIcon } from '@/components/icons/icons';
import { Skeleton } from '@/components/Skeleton/Skeleton';
import { storeHasAchievements, useAchievements } from '@/data/hooks';
import { formatLastPlayed } from '@/data/format';
import { STORE_META } from '@/data/stores';
import type { LibraryGame } from '@/data/types';
import styles from './RecentAchievements.module.css';

const SHOWN = 3;

export function RecentAchievements({ game }: { game: LibraryGame }) {
  const local = game.source === 'local';
  const supported = storeHasAchievements(game);
  const result = useAchievements(supported && !local ? game : undefined);
  const unlocked = (result.data ?? []).filter((a) => a.unlockedAt !== null).slice(0, SHOWN);

  let body;
  if (local) {
    body = (
      <p className={styles.empty}>
        Aether found this game on your PC. Play time and achievements show up once your{' '}
        {STORE_META[game.store].name} account is linked.
      </p>
    );
  } else if (!supported) {
    const name = STORE_META[game.store].name;
    body = (
      <p className={styles.empty}>
        {game.store === 'itch'
          ? `${name} games do not have achievements.`
          : `Aether cannot show the list of ${name} achievements yet.`}
      </p>
    );
  } else if (result.status === 'error') {
    body = (
      <p className={styles.empty} role="alert">
        Could not load achievements.{' '}
        <Button size="sm" onClick={result.reload}>
          Try again
        </Button>
      </p>
    );
  } else if (result.status === 'loading' && !result.data) {
    body = (
      <>
        <span className="visuallyHidden" role="status">
          Loading achievements
        </span>
        {Array.from({ length: SHOWN }, (_, i) => (
          <Skeleton key={i} height={36} />
        ))}
      </>
    );
  } else if (unlocked.length === 0) {
    body = <p className={styles.empty}>No achievements unlocked yet.</p>;
  } else {
    body = (
      <ul className={styles.list}>
        {unlocked.map((a) => (
          <li key={a.id} className={styles.item}>
            <span className={styles.icon}>
              <TrophyIcon size={18} />
            </span>
            <span>
              <span className={styles.name}>{a.name}</span>
              <span className={styles.description}>
                {a.description} · {formatLastPlayed(a.unlockedAt)}
              </span>
            </span>
          </li>
        ))}
      </ul>
    );
  }

  return (
    <section className={styles.section} aria-labelledby="recent-achievements">
      <h3 id="recent-achievements" className={styles.heading}>
        Recent achievements
      </h3>
      {body}
    </section>
  );
}
