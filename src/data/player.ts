/**
 * Aether-level player data that no store provides. Mocked until there is a
 * Aether account service.
 */
export const PLAYER_LEVEL = 24;

/** Greeting for the Home header based on local time. */
export function greetingFor(date: Date = new Date()): string {
  const hour = date.getHours();
  if (hour < 5) return 'Good evening';
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}
