import { PageHeader } from '@/components/PageHeader/PageHeader';
import { AboutSection } from './AboutSection';
import { AccountsSection } from './AccountsSection';
import { InstalledGamesSection } from './InstalledGamesSection';
import { InterfaceSection } from './InterfaceSection';
import { ProfileSection } from './ProfileSection';
import styles from './SettingsScreen.module.css';
import { SoundSection } from './SoundSection';
import { SteamSection } from './SteamSection';
import { ThemeSection } from './ThemeSection';

/** Every change here applies at once and is saved; only the profile form has a Save button. */
export function SettingsScreen() {
  return (
    <>
      <PageHeader title="Settings" subtitle="Profile, accounts, installed games, look and sound" />
      <div className={styles.columns}>
        <div className={styles.column} data-width="wide">
          <ProfileSection />
          <AccountsSection />
          <SteamSection />
          <InstalledGamesSection />
        </div>
        <div className={styles.column} data-width="narrow">
          <ThemeSection />
          <SoundSection />
          <InterfaceSection />
          <AboutSection />
        </div>
      </div>
    </>
  );
}
