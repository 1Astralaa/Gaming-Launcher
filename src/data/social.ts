import { z } from 'zod';
import friendsData from './mock/friends.json';

/**
 * Friends list. No store shares friends across launchers, so this is Aether
 * data, mocked until there is a Aether account service.
 */

export type Presence = 'playing' | 'online' | 'away' | 'offline';

export interface Friend {
  id: string;
  name: string;
  presence: Presence;
  /** Set when presence is "playing". */
  game?: string;
}

const friendSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  presence: z.enum(['playing', 'online', 'away', 'offline']),
  game: z.string().optional(),
});

const ORDER: Record<Presence, number> = { playing: 0, online: 1, away: 2, offline: 3 };

/** Friends, playing and online first. */
export function getFriends(): Promise<Friend[]> {
  const friends = z.array(friendSchema).parse(friendsData) as Friend[];
  return Promise.resolve([...friends].sort((a, b) => ORDER[a.presence] - ORDER[b.presence]));
}

export function presenceLabel(friend: Friend): string {
  switch (friend.presence) {
    case 'playing':
      return friend.game ? `Playing ${friend.game}` : 'Playing';
    case 'online':
      return 'Online';
    case 'away':
      return 'Away';
    case 'offline':
      return 'Offline';
  }
}
