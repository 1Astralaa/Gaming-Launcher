import { Link } from 'react-router';
import styles from './Shortcuts.module.css';

interface ShortcutsProps {
  gameCount: number;
  connectedCount: number;
  achievementsUnlocked: number;
}

export function Shortcuts({ gameCount, connectedCount, achievementsUnlocked }: ShortcutsProps) {
  const cards = [
    {
      to: '/library',
      title: 'Library',
      text: `${gameCount} games across ${connectedCount} connected ${connectedCount === 1 ? 'account' : 'accounts'}`,
    },
    { to: '/store', title: 'Store', text: 'Browse and compare prices on Steam and GOG' },
    {
      to: '/profile',
      title: 'Profile',
      text: `${achievementsUnlocked} achievements unlocked`,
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
