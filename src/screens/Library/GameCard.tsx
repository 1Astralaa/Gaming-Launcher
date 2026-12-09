import { GameArt } from '@/components/GameArt/GameArt';
import { ProgressBar } from '@/components/ProgressBar/ProgressBar';
import { Tag } from '@/components/Tag/Tag';
import { playtimeHours } from '@/data/format';
import { STORE_META } from '@/data/stores';
import type { LibraryGame } from '@/data/types';
import styles from './GameCard.module.css';

interface GameCardProps {
  game: LibraryGame;
  selected: boolean;
  onSelect: (game: LibraryGame) => void;
}

export function GameCard({ game, selected, onSelect }: GameCardProps) {
  const hasAchievements = game.achievementsTotal > 0;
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
          <Tag variant="store">{STORE_META[game.store].shortName}</Tag>
          {game.install === 'installed' && <Tag variant="store">Installed</Tag>}
        </span>
      </GameArt>
      <span className={styles.body}>
        <span className={styles.title}>{game.title}</span>
        <span className={styles.meta}>
          {game.source === 'local'
            ? 'Found on this PC'
            : `${playtimeHours(game.playtimeMinutes)} h · ${
                hasAchievements
                  ? `${game.achievementsUnlocked}/${game.achievementsTotal} achievements`
                  : 'No achievements'
              }`}
        </span>
        {game.viaSubscription && <Tag variant="subscription">Game Pass</Tag>}
        {hasAchievements && (
          <ProgressBar
            value={game.achievementsUnlocked}
            max={game.achievementsTotal}
            label={`${game.title} achievements`}
          />
        )}
      </span>
    </button>
  );
}
