import { PageHeader } from '@/components/PageHeader/PageHeader';
import { AccountsSection } from './AccountsSection';
import { InterfaceSection } from './InterfaceSection';
import { ProfileSection } from './ProfileSection';
import styles from './SettingsScreen.module.css';
import { SoundSection } from './SoundSection';
import { ThemeSection } from './ThemeSection';

/** Every change here applies at once and is saved; only the profile form has a Save button. */
export function SettingsScreen() {
  return (
    <>
      <PageHeader title="Settings" subtitle="Profile, accounts, look and sound" />
      <div className={styles.columns}>
        <div className={styles.column} data-width="wide">
          <ProfileSection />
          <AccountsSection />
        </div>
        <div className={styles.column} data-width="narrow">
          <ThemeSection />
          <SoundSection />
          <InterfaceSection />
        </div>
      </div>
    </>
  );
}
