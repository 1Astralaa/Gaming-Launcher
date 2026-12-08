import { PageHeader } from '@/components/PageHeader/PageHeader';
import { Placeholder } from '@/components/Placeholder/Placeholder';

export function HomeScreen() {
  return (
    <>
      <PageHeader eyebrow="Good evening" title="Welcome back, Kestrel" />
      <Placeholder>
        Continue-playing hero, shortcuts and the recently played row arrive in Stage 3.
      </Placeholder>
    </>
  );
}
