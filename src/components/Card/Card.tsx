import { useId, type ReactNode } from 'react';
import styles from './Card.module.css';

interface CardProps {
  title: string;
  /** Right side of the heading row, such as a link or tabs. */
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}

/** Bordered surface with a heading, used for Settings and Profile sections. */
export function Card({ title, action, children, className }: CardProps) {
  const headingId = useId();
  return (
    <section className={`${styles.card} ${className ?? ''}`} aria-labelledby={headingId}>
      <div className={styles.header}>
        <h2 id={headingId} className={styles.title}>
          {title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}
