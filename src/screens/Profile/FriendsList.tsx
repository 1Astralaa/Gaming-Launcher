import { Button } from '@/components/Button/Button';
import { Card } from '@/components/Card/Card';
import { Skeleton } from '@/components/Skeleton/Skeleton';
import { getFriends, presenceLabel } from '@/data/social';
import { useResource } from '@/data/useResource';
import styles from './FriendsList.module.css';

export function FriendsList() {
  const friends = useResource('friends', getFriends);

  return (
    <Card title="Friends" className={styles.card}>
      {friends.status === 'loading' && !friends.data ? (
        <>
          <span className="visuallyHidden" role="status">
            Loading friends
          </span>
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} height={36} />
          ))}
        </>
      ) : friends.status === 'error' ? (
        <div className={styles.failed}>
          <p className={styles.muted} role="alert">
            Friends could not be loaded.
          </p>
          <Button size="sm" onClick={friends.reload}>
            Try again
          </Button>
        </div>
      ) : (friends.data ?? []).length === 0 ? (
        <p className={styles.muted}>No friends yet.</p>
      ) : (
        <ul className={styles.list}>
          {(friends.data ?? []).map((f) => (
            <li key={f.id} className={styles.row}>
              <span className={styles.initial} aria-hidden="true">
                {f.name.charAt(0)}
              </span>
              <span>
                <span className={styles.name}>{f.name}</span>
                <span className={styles.presence} data-presence={f.presence}>
                  {presenceLabel(f)}
                </span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
