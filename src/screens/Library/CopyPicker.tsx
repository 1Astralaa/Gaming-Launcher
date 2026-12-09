import { ChipGroup } from '@/components/ChipGroup/ChipGroup';
import { playtimeHours } from '@/data/format';
import type { OwnedGame } from '@/data/owned';
import { STORE_META } from '@/data/stores';
import type { LibraryGame } from '@/data/types';
import { useAppStore } from '@/state/appStore';
import styles from './CopyPicker.module.css';

function copySummary(copy: LibraryGame): string {
  const parts: string[] = [];
  if (copy.install === 'installed') parts.push('Installed');
  if (copy.install === 'notInstalled') parts.push('Not installed');
  if (copy.source === 'store') {
    parts.push(`${playtimeHours(copy.playtimeMinutes)} h`);
    if (copy.achievementsTotal > 0) {
      parts.push(`${copy.achievementsUnlocked}/${copy.achievementsTotal} achievements`);
    }
  }
  if (copy.viaSubscription) parts.push('Game Pass');
  return parts.join(' · ');
}

/**
 * A game owned on several stores: each store keeps its own licence, play time
 * and achievements. The user picks which copy Play starts; the choice is saved.
 */
export function CopyPicker({ game }: { game: OwnedGame }) {
  const setPlayWith = useAppStore((s) => s.setPlayWith);
  const headingId = `copies-${game.id}`;

  return (
    <section className={styles.section} aria-labelledby={headingId}>
      <h3 id={headingId} className={styles.heading}>
        Your copies
      </h3>
      <p className={styles.note}>
        You own this game on {game.copies.length} stores. Each store has its own licence, play time and
        achievements.
      </p>
      <ChipGroup
        label="Play with"
        options={game.copies.map((c) => ({ value: c.store, label: STORE_META[c.store].name }))}
        value={game.primary.store}
        onChange={(store) => {
          setPlayWith(game.id, store);
        }}
      />
      <ul className={styles.list}>
        {game.copies.map((copy) => (
          <li key={copy.id} className={styles.row}>
            <span className={styles.store}>{STORE_META[copy.store].name}</span>
            <span className={styles.summary}>{copySummary(copy)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
