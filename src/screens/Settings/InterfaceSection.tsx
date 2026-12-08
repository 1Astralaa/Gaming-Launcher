import { Card } from '@/components/Card/Card';
import { Switch } from '@/components/Switch/Switch';
import { useAppStore } from '@/state/appStore';
import styles from './InterfaceSection.module.css';

export function InterfaceSection() {
  const hoverAnimations = useAppStore((s) => s.settings.hoverAnimations);
  const updateSettings = useAppStore((s) => s.updateSettings);

  return (
    <Card title="Interface">
      <div className={styles.row}>
        <div>
          <div className={styles.title}>Hover pop-up effects</div>
          <div className={styles.description} id="hover-effects-description">
            Buttons lift and glow when you hover over them
          </div>
        </div>
        <Switch
          label="Hover pop-up effects"
          describedBy="hover-effects-description"
          checked={hoverAnimations}
          onChange={(value) => {
            updateSettings({ hoverAnimations: value });
          }}
        />
      </div>
    </Card>
  );
}
