import { Card } from '@/components/Card/Card';
import { ChipGroup, type ChipOption } from '@/components/ChipGroup/ChipGroup';
import { Switch } from '@/components/Switch/Switch';
import { useAppStore } from '@/state/appStore';
import type { Motion } from '@/state/settings';
import styles from './InterfaceSection.module.css';

const MOTION_OPTIONS: readonly ChipOption<Motion>[] = [
  { value: 'system', label: 'Follow system' },
  { value: 'reduce', label: 'Reduce' },
  { value: 'full', label: 'Full' },
];

export function InterfaceSection() {
  const hoverAnimations = useAppStore((s) => s.settings.hoverAnimations);
  const motion = useAppStore((s) => s.settings.motion);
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
      <div className={styles.stack}>
        <div>
          <div className={styles.title}>Motion</div>
          <div className={styles.description}>
            Reduce stops sliding, fading and pulsing animations. Follow system uses your operating system
            setting.
          </div>
        </div>
        <ChipGroup
          label="Motion"
          options={MOTION_OPTIONS}
          value={motion}
          onChange={(value) => {
            updateSettings({ motion: value });
          }}
        />
      </div>
    </Card>
  );
}
