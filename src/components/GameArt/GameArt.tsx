import type { CSSProperties, ReactNode } from 'react';
import type { Artwork } from '@/data/types';
import styles from './GameArt.module.css';

interface GameArtProps {
  art: Artwork;
  /** Height in pixels. */
  height: number;
  /** Content placed over the art (title, tags). */
  children?: ReactNode;
  /** Where the overlay content sits. */
  align?: 'top' | 'bottom' | 'spread';
  className?: string;
}

/** Cover area for a game: the image when there is one, its placeholder colour otherwise. */
export function GameArt({ art, height, children, align = 'top', className }: GameArtProps) {
  const style: CSSProperties = {
    height,
    backgroundColor: art.placeholderColor,
    // The scrim keeps text on the art readable whatever the image looks like.
    backgroundImage: art.coverUrl
      ? `linear-gradient(var(--color-art-scrim), var(--color-art-scrim)), url(${JSON.stringify(art.coverUrl)})`
      : undefined,
  };
  return (
    <div className={`${styles.art} ${className ?? ''}`} style={style} data-align={align}>
      {children}
    </div>
  );
}
