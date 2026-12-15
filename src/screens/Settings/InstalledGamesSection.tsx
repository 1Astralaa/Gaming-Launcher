import { Button } from '@/components/Button/Button';
import { Card } from '@/components/Card/Card';
import { useInstalled } from '@/data/hooks';
import { STORE_META } from '@/data/stores';
import { STORE_IDS } from '@/data/types';
import styles from './InstalledGamesSection.module.css';

function plural(count: number, word: string) {
  return `${count} ${word}${count === 1 ? '' : 's'}`;
}

/** What install detection found, per store, with a rescan. */
export function InstalledGamesSection() {
  const scan = useInstalled();
  const scanning = scan.status === 'loading';
  const data = scan.data;

  let summary;
  if (scanning && !data) {
    summary = <p role="status">Looking for installed games…</p>;
  } else if (scan.status === 'error') {
    summary = <p role="alert">Installed games could not be checked.</p>;
  } else if (data && !data.supported) {
    summary = (
      <p className={styles.muted}>
        Finding and starting installed games works in the Aether desktop app on Windows.
      </p>
    );
  } else if (data) {
    const counts = STORE_IDS.map((id) => ({
      id,
      count: data.games.filter((g) => g.store === id).length,
    })).filter((c) => c.count > 0);
    summary = (
      <>
        <p role="status">
          {data.games.length === 0
            ? 'No installed games were found.'
            : `Found ${plural(data.games.length, 'installed game')} on this PC.`}
        </p>
        {counts.length > 0 && (
          <ul className={styles.counts}>
            {counts.map((c) => (
              <li key={c.id}>
                {STORE_META[c.id].name}: {c.count}
              </li>
            ))}
          </ul>
        )}
        {data.problems.map((problem) => (
          <p key={problem} className={styles.problem}>
            Could not read {problem}
          </p>
        ))}
      </>
    );
  }

  return (
    <Card title="Installed games">
      <p className={styles.muted}>
        Aether reads each store&apos;s own install records and starts games through the store. Games are
        installed and updated in the store&apos;s app.
      </p>
      <div className={styles.summary}>{summary}</div>
      {data?.supported !== false && (
        <Button onClick={scan.reload} disabled={scanning} className={styles.rescan}>
          {scanning ? 'Scanning…' : 'Scan again'}
        </Button>
      )}
    </Card>
  );
}
