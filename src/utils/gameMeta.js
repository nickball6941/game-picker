// Helpers for game metadata stored on gamePool docs.
//
// New games store (from RAWG search results):
//   genres: ['Action', 'Adventure']            - RAWG genre names
//   modes:  ['solo', 'coop', 'multi', 'couch']  - derived from RAWG tag slugs
// Games added before this change have neither field; filters treat them as
// "unknown" and the Game Pool screen offers a one-tap "Fetch info" backfill.
//
// lastPickedAt / pickCount are written when a game is picked in a session
// (see utils/weightedPick.js) and drive the "haven't played in a while" filter.

const MODE_TAGS = {
  solo: ['singleplayer'],
  coop: ['co-op', 'cooperative', 'online-co-op', 'local-co-op', 'co-op-campaign', 'sharedsplit-screen-co-op'],
  multi: ['multiplayer', 'online-multiplayer', 'local-multiplayer', 'pvp', 'online-pvp', 'massively-multiplayer'],
  couch: ['split-screen', 'local-co-op', 'local-multiplayer', 'sharedsplit-screen-co-op'],
};

export const MODE_FILTERS = [
  { id: 'solo', label: 'Solo', icon: 'person' },
  { id: 'coop', label: 'Co-op', icon: 'people' },
  { id: 'multi', label: 'Multiplayer', icon: 'globe-outline' },
  { id: 'couch', label: 'Couch / split-screen', icon: 'tv-outline' },
];

// "Haven't played in a while" = never picked, or last picked over this long ago.
export const STALE_DAYS = 14;

export function extractGenres(rawgGame) {
  return (rawgGame?.genres || []).map((g) => g.name).filter(Boolean);
}

export function extractModes(rawgGame) {
  const slugs = new Set((rawgGame?.tags || []).map((tag) => tag.slug));
  const modes = Object.keys(MODE_TAGS).filter((mode) => MODE_TAGS[mode].some((s) => slugs.has(s)));
  // RAWG also has a "Massively Multiplayer" genre.
  if (!modes.includes('multi') && (rawgGame?.genres || []).some((g) => g.slug === 'massively-multiplayer')) {
    modes.push('multi');
  }
  return modes;
}

export const toMillis = (ts) => {
  if (!ts) return 0;
  if (typeof ts?.toMillis === 'function') return ts.toMillis();
  if (typeof ts === 'number') return ts;
  if (ts instanceof Date) return ts.getTime();
  if (typeof ts?.seconds === 'number') return ts.seconds * 1000;
  return 0;
};

export function isStale(game, now = Date.now()) {
  const last = toMillis(game?.lastPickedAt);
  return !last || now - last > STALE_DAYS * 24 * 60 * 60 * 1000;
}

export function hasMeta(game) {
  return Array.isArray(game?.genres) || Array.isArray(game?.modes);
}

export function relativeDays(ts, now = Date.now()) {
  const ms = toMillis(ts);
  if (!ms) return null;
  const days = Math.floor((now - ms) / 86400000);
  if (days <= 0) return 'today';
  if (days === 1) return 'yesterday';
  return `${days}d ago`;
}
