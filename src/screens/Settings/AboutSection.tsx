import { useState } from 'react';
import { Button } from '@/components/Button/Button';
import { Card } from '@/components/Card/Card';
import { ProgressBar } from '@/components/ProgressBar/ProgressBar';
import { useUpdate } from '@/data/hooks';
import { installUpdate, UpdateError } from '@/platform/updates';
import styles from './AboutSection.module.css';

/** Version, update check and install. Updates come from the project's GitHub Releases. */
export function AboutSection() {
  const update = useUpdate();
  const [installing, setInstalling] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const info = update.data;
  const checking = update.status === 'loading';

  const onInstall = async () => {
    setError(null);
    setInstalling(true);
    try {
      await installUpdate(setProgress);
    } catch (err) {
      setError(
        err instanceof UpdateError ? err.message : 'The update could not be installed. Try again later.',
      );
      setInstalling(false);
    }
  };

  let status;
  if (update.status === 'error') {
    status = (
      <p role="alert">
        {update.error instanceof UpdateError ? update.error.message : 'Could not check for updates.'}
      </p>
    );
  } else if (!info) {
    status = <p role="status">Checking for updates…</p>;
  } else if (!info.available) {
    status = <p className={styles.muted}>Updates are available in the Aether desktop app.</p>;
  } else if (info.update) {
    status = (
      <div className={styles.update}>
        <p role="status">
          Aether <strong>{info.update.version}</strong> is available. You have {info.current}.
        </p>
        {info.update.notes && <p className={styles.notes}>{info.update.notes}</p>}
        {installing ? (
          <>
            <p role="status">Downloading and installing… Aether restarts when it is done.</p>
            {progress !== null && (
              <ProgressBar value={Math.round(progress * 100)} max={100} label="Update download" />
            )}
          </>
        ) : (
          <Button
            variant="accent"
            onClick={() => {
              void onInstall();
            }}
          >
            Install and restart
          </Button>
        )}
      </div>
    );
  } else {
    status = <p role="status">You have the latest version{checking ? '' : ` (${info.current ?? ''})`}.</p>;
  }

  return (
    <Card title="About Aether">
      {status}
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
      {info?.available !== false && !installing && (
        <Button onClick={update.reload} disabled={checking} className={styles.check}>
          {checking ? 'Checking…' : 'Check for updates'}
        </Button>
      )}
    </Card>
  );
}
