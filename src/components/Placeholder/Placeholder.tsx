import styles from './Placeholder.module.css';

/** Temporary panel for screens not built yet. Removed as each stage lands. */
export function Placeholder({ children }: { children: string }) {
  return <section className={styles.placeholder}>{children}</section>;
}
