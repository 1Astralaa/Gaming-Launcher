import styles from './Skeleton.module.css';

/** Grey block shown while content loads. Hidden from assistive tech; pair with a status message. */
export function Skeleton({ height, radius = 'lg' }: { height: number; radius?: 'lg' | '2xl' | '4xl' }) {
  return <div className={styles.skeleton} style={{ height }} data-radius={radius} aria-hidden="true" />;
}
