import type { ReactNode } from 'react';
import styles from './Notice.module.css';

interface NoticeProps {
  tone?: 'info' | 'error';
  children: ReactNode;
  /** Optional button or link, such as "Try again". */
  action?: ReactNode;
}

/** Inline message for empty results and failures. Errors are announced to screen readers. */
export function Notice({ tone = 'info', children, action }: NoticeProps) {
  return (
    <div className={styles.notice} data-tone={tone} role={tone === 'error' ? 'alert' : 'status'}>
      <div className={styles.text}>{children}</div>
      {action}
    </div>
  );
}
