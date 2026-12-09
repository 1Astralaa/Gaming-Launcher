import { Link } from 'react-router';
import { Avatar } from '@/components/Avatar/Avatar';
import { PLAYER_LEVEL } from '@/data/player';
import type { SettingsLocationState } from '@/screens/Settings/ProfileSection';
import { useAppStore } from '@/state/appStore';
import styles from './ProfileHeader.module.css';

const EDIT_STATE: SettingsLocationState = { focus: 'profile' };

export function ProfileHeader() {
  const { displayName, bio } = useAppStore((s) => s.profile);
  return (
    <section className={styles.header} aria-label="Player">
      <Avatar size="lg" />
      <div className={styles.text}>
        <h1 className={styles.name} tabIndex={-1}>
          {displayName}
        </h1>
        {bio && <p className={styles.bio}>{bio}</p>}
        <p className={styles.status}>Online · Level {PLAYER_LEVEL}</p>
      </div>
      <Link to="/settings" state={EDIT_STATE} className={styles.edit}>
        Edit profile
      </Link>
    </section>
  );
}
