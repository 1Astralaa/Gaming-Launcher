import styles from './Switch.module.css';

interface SwitchProps {
  /** Accessible name; stays the same whichever way the switch is set. */
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** Visible text. Defaults to "On"/"Off" alone; pass the label to show it too. */
  showLabel?: boolean;
  /** Colour when on: the accent, or the warning orange used for Mute. */
  tone?: 'accent' | 'warning';
  /** Id of an element that explains the setting. */
  describedBy?: string;
}

/** Pill-shaped on/off switch with a visible state. */
export function Switch({
  label,
  checked,
  onChange,
  showLabel = false,
  tone = 'accent',
  describedBy,
}: SwitchProps) {
  const state = checked ? 'On' : 'Off';
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={showLabel ? undefined : label}
      aria-describedby={describedBy}
      className={styles.switch}
      data-tone={tone}
      onClick={() => {
        onChange(!checked);
      }}
    >
      {showLabel ? (
        <>
          {label}
          <span aria-hidden="true">: {state}</span>
        </>
      ) : (
        <span aria-hidden="true">{state}</span>
      )}
    </button>
  );
}
