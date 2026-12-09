import { GameArt } from '@/components/GameArt/GameArt';
import { ProgressBar } from '@/components/ProgressBar/ProgressBar';
import { Tag } from '@/components/Tag/Tag';
import { playtimeHours } from '@/data/format';
import { progressCopy, type OwnedGame } from '@/data/owned';
import { STORE_META } from '@/data/stores';
import styles from './GameCard.module.css';

interface GameCardProps {
  game: OwnedGame;
  selected: boolean;
  onSelect: (game: OwnedGame) => void;
}

/** One card per game, with a tag for each store it is owned on. */
export function GameCard({ game, selected, onSelect }: GameCardProps) {
  const progress = progressCopy(game);
  const hasAchievements = progress.achievementsTotal > 0;
  const onlyOnDisk = game.copies.every((c) => c.source === 'local');
  const installed = game.copies.some((c) => c.install === 'installed');
  return (
    <button
      type="button"
      className={styles.card}
      aria-pressed={selected}
      onClick={() => {
        onSelect(game);
      }}
    >
      <GameArt art={game.art} height={100}>
        <span className={styles.tags}>
          {game.copies.map((c) => (
            <Tag key={c.id} variant="store">
              {STORE_META[c.store].shortName}
            </Tag>
          ))}
          {installed && <Tag variant="store">Installed</Tag>}
        </span>
      </GameArt>
      <span className={styles.body}>
        <span className={styles.title}>{game.title}</span>
        <span className={styles.meta}>
          {onlyOnDisk
            ? 'Found on this PC'
            : `${playtimeHours(game.playtimeMinutes)} h · ${
                hasAchievements
                  ? `${progress.achievementsUnlocked}/${progress.achievementsTotal} achievements`
                  : 'No achievements'
              }`}
        </span>
        {game.copies.some((c) => c.viaSubscription) && <Tag variant="subscription">Game Pass</Tag>}
        {hasAchievements && (
          <ProgressBar
            value={progress.achievementsUnlocked}
            max={progress.achievementsTotal}
            label={`${game.title} achievements`}
          />
        )}
      </span>
    </button>
  );
}
