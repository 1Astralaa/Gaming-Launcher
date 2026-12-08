import { useEffect, useId, useRef, useState, type SyntheticEvent } from 'react';
import { Link, useLocation } from 'react-router';
import { Avatar } from '@/components/Avatar/Avatar';
import { Button } from '@/components/Button/Button';
import { Card } from '@/components/Card/Card';
import { ImageError, imageFileToAvatar } from '@/platform/image';
import { useAppStore } from '@/state/appStore';
import { PROFILE_LIMITS } from '@/state/settings';
import styles from './ProfileSection.module.css';

/** Set by the Profile page's "Edit profile" link to move focus straight to the form. */
export interface SettingsLocationState {
  focus?: 'profile';
}

export function ProfileSection() {
  const profile = useAppStore((s) => s.profile);
  const updateProfile = useAppStore((s) => s.updateProfile);
  const location = useLocation();
  const nameInput = useRef<HTMLInputElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const ids = { name: useId(), nameError: useId(), bio: useId(), bioCount: useId() };

  const [name, setName] = useState(profile.displayName);
  const [bio, setBio] = useState(profile.bio);
  const [nameError, setNameError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [avatarError, setAvatarError] = useState<string | null>(null);

  useEffect(() => {
    if ((location.state as SettingsLocationState | null)?.focus === 'profile') nameInput.current?.focus();
  }, [location.state]);

  const onSubmit = (e: SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!name.trim()) {
      setNameError('Enter a display name.');
      setSaved(false);
      nameInput.current?.focus();
      return;
    }
    updateProfile({ displayName: name, bio });
    setName(name.trim());
    setBio(bio.trim());
    setNameError(null);
    setSaved(true);
  };

  const onPickAvatar = async (file: File | undefined) => {
    if (!file) return;
    try {
      updateProfile({ avatarDataUrl: await imageFileToAvatar(file) });
      setAvatarError(null);
    } catch (err) {
      setAvatarError(err instanceof ImageError ? err.message : 'That image could not be used.');
    }
  };

  return (
    <Card
      title="Profile"
      action={
        <Link to="/profile" className={styles.link}>
          View profile
        </Link>
      }
    >
      <div className={styles.avatarRow}>
        <Avatar size="md" />
        <Button
          onClick={() => {
            fileInput.current?.click();
          }}
        >
          Change avatar
        </Button>
        {profile.avatarDataUrl && (
          <Button
            onClick={() => {
              updateProfile({ avatarDataUrl: null });
            }}
          >
            Remove picture
          </Button>
        )}
        <input
          ref={fileInput}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          hidden
          data-testid="avatar-file"
          onChange={(e) => {
            void onPickAvatar(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
      </div>
      {avatarError && (
        <p className={styles.error} role="alert">
          {avatarError}
        </p>
      )}

      <form className={styles.form} onSubmit={onSubmit} noValidate>
        <div className={styles.field}>
          <label htmlFor={ids.name}>Display name</label>
          <input
            ref={nameInput}
            id={ids.name}
            className={styles.input}
            value={name}
            maxLength={PROFILE_LIMITS.displayName}
            aria-invalid={nameError !== null}
            aria-describedby={nameError ? ids.nameError : undefined}
            onChange={(e) => {
              setName(e.target.value);
              setSaved(false);
            }}
          />
          {nameError && (
            <span id={ids.nameError} className={styles.error}>
              {nameError}
            </span>
          )}
        </div>
        <div className={styles.field}>
          <label htmlFor={ids.bio}>Bio</label>
          <textarea
            id={ids.bio}
            className={styles.input}
            rows={2}
            value={bio}
            maxLength={PROFILE_LIMITS.bio}
            aria-describedby={ids.bioCount}
            onChange={(e) => {
              setBio(e.target.value);
              setSaved(false);
            }}
          />
          <span id={ids.bioCount} className={styles.count}>
            {bio.length}/{PROFILE_LIMITS.bio} characters
          </span>
        </div>
        <div className={styles.actions}>
          <Button type="submit" variant="accent">
            Save profile
          </Button>
          <span role="status" className={styles.saved}>
            {saved ? 'Profile saved' : ''}
          </span>
        </div>
      </form>
    </Card>
  );
}
