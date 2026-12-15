import { useEffect, useId, useRef, useState } from 'react';
import { PURCHASE_TARGETS } from '@/data/providers/registry';
import { STORE_META } from '@/data/stores';
import type { Game } from '@/data/types';
import { openExternal } from '@/platform/openExternal';
import styles from './GameOptions.module.css';

/** "More" button in the details panel. A disclosure with links out to the store. */
export function GameOptions({ game }: { game: Game }) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const root = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const store = STORE_META[game.store].name;
  const target = PURCHASE_TARGETS[game.store](game.pageId ?? game.productId);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        toggle.current?.focus();
      }
    };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const go = (url: string) => {
    setOpen(false);
    void openExternal(url);
  };

  return (
    <div className={styles.root} ref={root}>
      <button
        ref={toggle}
        type="button"
        className={styles.toggle}
        aria-label={`More options for ${game.title}`}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => {
          setOpen((o) => !o);
        }}
      >
        <span aria-hidden="true">⋯</span>
      </button>
      {open && (
        <ul id={panelId} className={styles.panel}>
          <li>
            <button
              type="button"
              className={styles.item}
              onClick={() => {
                go(target.webUrl);
              }}
            >
              Open {store} store page
            </button>
          </li>
          {target.clientUrl && (
            <li>
              <button
                type="button"
                className={styles.item}
                onClick={() => {
                  if (target.clientUrl) go(target.clientUrl);
                }}
              >
                Open in the {store} app
              </button>
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
