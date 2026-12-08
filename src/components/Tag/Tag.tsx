import type { ReactNode } from 'react';
import styles from './Tag.module.css';

type TagVariant = 'store' | 'subscription' | 'sale' | 'accent';

/** Small label on art and cards: store name, Game Pass, sale and featured tags. */
export function Tag({ variant, children }: { variant: TagVariant; children: ReactNode }) {
  return (
    <span className={styles.tag} data-variant={variant}>
      {children}
    </span>
  );
}
