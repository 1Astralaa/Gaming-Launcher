import { GameArt } from '@/components/GameArt/GameArt';
import { ProgressBar } from '@/components/ProgressBar/ProgressBar';
import { Tag } from '@/components/Tag/Tag';
import { playtimeHours } from '@/data/format';
import { STORE_META } from '@/data/stores';
import type { Game } from '@/data/types';
import styles from './GameCard.module.css';

interface GameCardProps {
  game: Game;
  selected: boolean;
  onSelect: (game: Game) => void;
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
        <Tag variant="store">{STORE_META[game.store].shortName}</Tag>
      </GameArt>
      <span className={styles.body}>
        <span className={styles.title}>{game.title}</span>
        <span className={styles.meta}>
          {playtimeHours(game.playtimeMinutes)} h ·{' '}
          {hasAchievements
            ? `${game.achievementsUnlocked}/${game.achievementsTotal} achievements`
            : 'No achievements'}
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
