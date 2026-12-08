import { Link } from 'react-router';
import styles from './Shortcuts.module.css';

interface ShortcutsProps {
  gameCount: number;
  connectedCount: number;
  achievementsUnlocked: number;
  level: number;
}

export function Shortcuts({ gameCount, connectedCount, achievementsUnlocked, level }: ShortcutsProps) {
  const cards = [
    {
      to: '/library',
      title: 'Library',
      text: `${gameCount} games across ${connectedCount} connected ${connectedCount === 1 ? 'account' : 'accounts'}`,
    },
    { to: '/store', title: 'Store', text: 'Browse Steam, Epic, itch.io, Xbox and GOG in one place' },
    {
      to: '/profile',
      title: 'Profile',
      text: `Level ${level} · ${achievementsUnlocked} achievements unlocked`,
    },
  ];

  return (
    <nav className={styles.grid} aria-label="Shortcuts">
      {cards.map((c) => (
        <Link key={c.to} to={c.to} className={styles.card}>
          <span className={styles.title}>{c.title}</span>
          <span className={styles.text}>{c.text}</span>
        </Link>
      ))}
    </nav>
  );
}
