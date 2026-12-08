import { useAppStore } from '@/state/appStore';
import styles from './Avatar.module.css';

/**
 * The user's picture, or their initial on the accent colour. Decorative: the
 * name is always shown next to it.
 */
export function Avatar({ size }: { size: 'sm' | 'md' | 'lg' }) {
  const { displayName, avatarDataUrl } = useAppStore((s) => s.profile);
  return (
    <span className={styles.avatar} data-size={size} aria-hidden="true">
      {avatarDataUrl ? (
        <img className={styles.image} src={avatarDataUrl} alt="" />
      ) : (
        displayName.charAt(0).toUpperCase()
      )}
    </span>
  );
}
