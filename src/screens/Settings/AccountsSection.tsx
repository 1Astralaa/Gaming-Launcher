import { Card } from '@/components/Card/Card';
import { STORE_IDS } from '@/data/types';
import { AccountRow } from './AccountRow';
import styles from './AccountsSection.module.css';

export function AccountsSection() {
  return (
    <Card title="Connected accounts">
      <p className={styles.note}>
        Store data is sample data unless an account is linked below (Steam only for now). Connect and
        Disconnect choose which stores Aether shows; they do not sign in anywhere.
      </p>
      <ul className={styles.list}>
        {STORE_IDS.map((id) => (
          <AccountRow key={id} store={id} />
        ))}
      </ul>
    </Card>
  );
}
