import { useId, useState, type SyntheticEvent } from 'react';
import { Button } from '@/components/Button/Button';
import { Card } from '@/components/Card/Card';
import { refreshResources, useResource } from '@/data/useResource';
import { openExternal } from '@/platform/openExternal';
import { linkSteam, SteamError, steamStatus, unlinkSteam } from '@/platform/steam';
import styles from './SteamSection.module.css';

const KEY_PAGE = 'https://steamcommunity.com/dev/apikey';

/** After linking or unlinking, everything that showed Steam data loads again. */
function refreshSteamData() {
  refreshResources(
    (key) =>
      key === 'steam-status' ||
      key.startsWith('library:') ||
      key.startsWith('achievements:steam:') ||
      key.startsWith('account:steam:'),
  );
}

function message(error: unknown): string {
  return error instanceof SteamError ? error.message : 'Something went wrong. Try again.';
}

/**
 * Links a Steam account through the Steam Web API. The key goes straight to
 * the desktop shell, which checks it with Steam and keeps it in the system's
 * credential store; it is never saved by the UI or shown again.
 */
export function SteamSection() {
  const ids = { key: useId(), profile: useId(), help: useId() };
  const status = useResource('steam-status', steamStatus);
  const [key, setKey] = useState('');
  const [profile, setProfile] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const data = status.data;

  const onLink = async (e: SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!key.trim() || !profile.trim()) {
      setError('Enter your Web API key and your Steam profile.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await linkSteam(key.trim(), profile.trim());
      setKey('');
      setProfile('');
      refreshSteamData();
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  };

  const onUnlink = async () => {
    setBusy(true);
    setError(null);
    try {
      await unlinkSteam();
      refreshSteamData();
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  };

  let body;
  if (!data) {
    body =
      status.status === 'error' ? (
        <p role="alert">Could not check whether Steam is linked.</p>
      ) : (
        <p role="status">Checking Steam…</p>
      );
  } else if (!data.available) {
    body = <p className={styles.muted}>Linking a Steam account works in the Aether desktop app.</p>;
  } else if (data.linked) {
    body = (
      <div className={styles.linked}>
        <p role="status">
          Linked as <strong>{data.personaName ?? data.steamId}</strong>. Your library, play time and
          achievements come from Steam.
        </p>
        <Button
          variant="danger"
          disabled={busy}
          onClick={() => {
            void onUnlink();
          }}
        >
          {busy ? 'Unlinking…' : 'Unlink Steam'}
        </Button>
      </div>
    );
  } else {
    body = (
      <form className={styles.form} onSubmit={(e) => void onLink(e)} noValidate>
        <p id={ids.help} className={styles.muted}>
          You need a Steam Web API key and a profile whose game details are public. The key is checked with
          Steam and kept in this computer&apos;s credential store.{' '}
          <button
            type="button"
            className={styles.textButton}
            onClick={() => {
              void openExternal(KEY_PAGE);
            }}
          >
            Get a key on Steam
          </button>
        </p>
        <div className={styles.field}>
          <label htmlFor={ids.key}>Web API key</label>
          <input
            id={ids.key}
            className={styles.input}
            type="password"
            autoComplete="off"
            spellCheck={false}
            value={key}
            aria-describedby={ids.help}
            onChange={(e) => {
              setKey(e.target.value);
            }}
          />
        </div>
        <div className={styles.field}>
          <label htmlFor={ids.profile}>Steam profile (link, custom URL name or SteamID64)</label>
          <input
            id={ids.profile}
            className={styles.input}
            autoComplete="off"
            spellCheck={false}
            value={profile}
            onChange={(e) => {
              setProfile(e.target.value);
            }}
          />
        </div>
        <Button type="submit" variant="accent" disabled={busy} className={styles.submit}>
          {busy ? 'Linking…' : 'Link Steam'}
        </Button>
      </form>
    );
  }

  return (
    <Card title="Steam account">
      {data?.linked === false && data.available && (
        <p className={styles.muted}>Steam shows sample data until you link your account.</p>
      )}
      {body}
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
    </Card>
  );
}
