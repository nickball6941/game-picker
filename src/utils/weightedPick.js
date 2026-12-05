// Weighted random game picks.
//
// Goal: games that were picked recently come up less often, so the group isn't
// handed the same game every night, while every game in the pool keeps a real
// chance (no weight ever reaches zero).
//
// How a game's weight is worked out (start at 1.0, multiply down):
//   - last picked (gamePool.lastPickedAt) within 24 hours  -> x 0.25
//   - last picked within 3 days                            -> x 0.5
//   - last picked within 7 days                            -> x 0.75
//   - older than 7 days, or never picked                   -> x 1 (full chance)
//   - already picked earlier in THIS session (not vetoed)  -> x 0.35 on top
//
// Then a standard weighted draw: each game's chance = its weight / sum of all
// weights. With no recent picks every game has weight 1, which is exactly the
// old uniform Math.random() pick.
//
// lastPickedAt is stamped on the gamePool doc whenever a game is picked
// (markGamesPicked below).

import { db, firebase } from '../config/firebase';
import { toMillis } from './gameMeta';

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

export function gameWeight(game, { now = Date.now(), sessionPickedTitles } = {}) {
  let weight = 1;
  const last = toMillis(game.lastPickedAt);
  if (last) {
    const age = now - last;
    if (age < DAY) weight *= 0.25;
    else if (age < 3 * DAY) weight *= 0.5;
    else if (age < 7 * DAY) weight *= 0.75;
  }
  if (sessionPickedTitles && sessionPickedTitles.has(game.title)) weight *= 0.35;
  return weight;
}

// Pick one game. `exclude` is a list of game ids to leave out entirely (used by a
// veto so the re-roll can't land on the game that was just vetoed).
export function weightedPick(games, { exclude = [], ...opts } = {}) {
  let candidates = games.filter((g) => !exclude.includes(g.id));
  if (candidates.length === 0) candidates = games;
  if (candidates.length === 0) return null;
  const now = Date.now();
  const weights = candidates.map((g) => gameWeight(g, { ...opts, now }));
  const total = weights.reduce((a, b) => a + b, 0);
  let roll = Math.random() * total;
  for (let i = 0; i < candidates.length; i++) {
    roll -= weights[i];
    if (roll < 0) return candidates[i];
  }
  return candidates[candidates.length - 1];
}

// Pick `count` different games (for playlists) using the same weights, drawing
// one at a time without putting the drawn game back.
export function weightedSample(games, count, opts = {}) {
  const remaining = [...games];
  const picked = [];
  while (picked.length < count && remaining.length > 0) {
    const g = weightedPick(remaining, opts);
    picked.push(g);
    remaining.splice(remaining.indexOf(g), 1);
  }
  return picked;
}

// Stamp lastPickedAt (+ a running pickCount) on picked games. Best effort: a
// failure here must never block saving the session result.
export async function markGamesPicked(games) {
  const ts = firebase.firestore.FieldValue.serverTimestamp();
  await Promise.all(
    games
      .filter((g) => g && g.id)
      .map((g) =>
        db
          .collection('gamePool')
          .doc(g.id)
          .update({ lastPickedAt: ts, pickCount: firebase.firestore.FieldValue.increment(1) })
          .catch((e) => console.log('markGamesPicked failed:', e?.message || e))
      )
  );
}
