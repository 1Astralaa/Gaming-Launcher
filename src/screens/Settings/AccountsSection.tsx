import { Card } from '@/components/Card/Card';
import { STORE_IDS } from '@/data/types';
import { AccountRow } from './AccountRow';
import styles from './AccountsSection.module.css';

export function AccountsSection() {
  return (
    <Card title="Connected accounts">
      <p className={styles.note}>
        Store data is simulated in this build. Connecting does not sign in to a real account.
      </p>
      <ul className={styles.list}>
        {STORE_IDS.map((id) => (
          <AccountRow key={id} store={id} />
        ))}
      </ul>
    </Card>
  );
}
