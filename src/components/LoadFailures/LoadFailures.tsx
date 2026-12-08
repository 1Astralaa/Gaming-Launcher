import { Button } from '@/components/Button/Button';
import { Notice } from '@/components/Notice/Notice';
import type { Loaded } from '@/data/library';
import { STORE_META } from '@/data/stores';
import type { StoreId } from '@/data/types';
import type { ResourceState } from '@/data/useResource';

interface LoadFailuresProps {
  /** Result of a multi-store load. */
  result: ResourceState<Loaded<unknown>> & { reload: () => void };
  /** Stores that were asked; all of them failed if the whole load errored. */
  requested: readonly StoreId[];
  /** What was being loaded, for the message: "games", "store listings". */
  what: string;
}

/** Names the stores that failed, with a retry. Results from the other stores still show. */
export function LoadFailures({ result, requested, what }: LoadFailuresProps) {
  const failed =
    result.status === 'error'
      ? requested
      : result.status === 'success'
        ? result.data.failures.map((f) => f.store)
        : [];
  if (failed.length === 0) return null;

  return (
    <Notice
      tone="error"
      action={
        <Button size="sm" onClick={result.reload}>
          Try again
        </Button>
      }
    >
      Could not load {what} from {failed.map((s) => STORE_META[s].name).join(', ')}.
    </Notice>
  );
}
