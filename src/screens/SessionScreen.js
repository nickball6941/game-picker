import React, { useEffect, useState, useRef, useMemo } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Alert,
  ScrollView,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { db, firebase } from '../config/firebase';
import { useAuth } from '../context/AuthContext';
import { sendPushNotification } from '../utils/notifications';
import { useTheme, useThemedStyles, textStyles } from '../theme';
import { ScreenBackground, Card, GlowButton, SectionTitle, Avatar, GameArt } from '../components/ui';
import SlotReel, { REEL_DURATION } from '../components/SlotReel';
import ConfettiBurst from '../components/ConfettiBurst';
import WinnerCard from '../components/WinnerCard';
import LobbyAvatars from '../components/LobbyAvatars';
import { weightedPick, weightedSample, markGamesPicked } from '../utils/weightedPick';

// ---------------------------------------------------------------------------
// Session doc fields used by the pick flow (all optional, older docs work):
//   pickingState / pickingBy / pickingShuffleTitle / pickedGameTitle /
//   pickedGameThumbnail  - unchanged from before (older app builds read these)
//   reelTarget   {spinId, gameId, title, thumbnail, by, byName, isVeto}
//                - the game the reel will land on, written when a spin starts so
//                  every device animates to the same winner
//   pickRound    - increments with every new pick; vetoes reset each round
//   vetoesUsed   {uid: true}  - who has used their one veto this round
//   roundVetoes  [{uid, name, gameTitle}] - what was vetoed this round, by whom
//   vetoedResults {resultId: vetoerName} - results that were vetoed (history)
//   lastPick     {resultId, gameId, title, thumbnail, pickedBy, pickedByName}
//                - the current pick that can still be vetoed
// ---------------------------------------------------------------------------

export default function SessionScreen({ route, navigation }) {
  const { sessionId } = route.params;
  const { user } = useAuth();
  const theme = useTheme();
  const styles = useThemedStyles(makeStyles);
  const [session, setSession] = useState(null);
  const [gamePool, setGamePool] = useState([]);
  // Look up a game's picture by title (covers picks saved before thumbnails were stored)
  const thumbFor = (title) => gamePool.find((g) => g.title === title)?.thumbnail || null;
  const [results, setResults] = useState([]);
  const [playerProfiles, setPlayerProfiles] = useState({});
  const [picking, setPicking] = useState(false);
  const [pickedGame, setPickedGame] = useState(null);
  const [playlist, setPlaylist] = useState([]);
  const [playlistCount, setPlaylistCount] = useState(3);
  const [generatingPlaylist, setGeneratingPlaylist] = useState(false);
  const [showPlaylistPicker, setShowPlaylistPicker] = useState(false);
  const [shuffleDisplay, setShuffleDisplay] = useState('');
  const [vetoing, setVetoing] = useState(false);

  // Reel state: { key, target } while a spin is on screen
  const [reel, setReel] = useState(null);
  const [burstKey, setBurstKey] = useState(0);
  const reelActiveRef = useRef(false);
  const reelRef = useRef(null);
  const lastSpinIdRef = useRef(null);
  const pendingCommitRef = useRef(null); // set on the device that started the spin
  const fallbackTimer = useRef(null);
  const lastTickRef = useRef(0);
  const commitRef = useRef(null);
  const sessionRef = useRef(null);
  const legacyShuffleRef = useRef(false);

  // ----- haptics + celebration -----
  const onReelTick = () => {
    const now = Date.now();
    if (now - lastTickRef.current < 35) return; // don't flood the haptic engine at top speed
    lastTickRef.current = now;
    Haptics.selectionAsync().catch(() => {});
  };

  const celebrate = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {});
    setTimeout(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}), 140);
    setBurstKey((k) => k + 1);
  };

  const startReel = (spinId, target) => {
    lastSpinIdRef.current = spinId;
    reelActiveRef.current = true;
    const next = { key: spinId, target };
    reelRef.current = next;
    setReel(next);
    setPickedGame(null);
    setPicking(true);
    setShuffleDisplay('');
    // Safety net: finish even if the animation callback never arrives (e.g. app backgrounded).
    clearTimeout(fallbackTimer.current);
    fallbackTimer.current = setTimeout(() => onReelDone(spinId), REEL_DURATION + 2500);
  };

  const onReelDone = (spinId) => {
    const current = reelRef.current;
    if (!current || (spinId && current.key !== spinId) || !reelActiveRef.current) return;
    reelActiveRef.current = false;
    clearTimeout(fallbackTimer.current);
    const target = current.target;
    const pending = pendingCommitRef.current;
    pendingCommitRef.current = null;
    setPicking(false);
    setPickedGame(target);
    celebrate();
    // Only the device that started the spin writes the result.
    if (pending && pending.spinId === current.key && commitRef.current) {
      commitRef.current(pending);
    }
  };

  // Listen to session
  useEffect(() => {
    const unsub = db.collection('sessions').doc(sessionId).onSnapshot((snap) => {
      if (snap.exists) {
        const data = { id: snap.id, ...snap.data() };
        sessionRef.current = data;
        setSession(data);
        // Drive the reel on devices that didn't start the spin
        if (data.pickingBy !== user.uid) {
          const rt = data.reelTarget;
          const rtIsCurrent = rt && rt.spinId && rt.by === data.pickingBy;
          if (data.pickingState === 'picking') {
            if (rtIsCurrent) {
              if (rt.spinId !== lastSpinIdRef.current) {
                startReel(rt.spinId, { id: rt.gameId, title: rt.title, thumbnail: rt.thumbnail || null });
              }
            } else {
              // Pick started from an older app build: show its shuffling title
              legacyShuffleRef.current = true;
              setPicking(true);
              setPickedGame(null);
              setShuffleDisplay(data.pickingShuffleTitle || '');
            }
          } else if (data.pickingState === 'done') {
            if (reelActiveRef.current) return; // the reel reveals the winner when it stops
            setShuffleDisplay('');
            setPicking(false);
            if (data.pickedGameTitle) {
              const wasShuffling = legacyShuffleRef.current;
              legacyShuffleRef.current = false;
              setPickedGame((prev) =>
                prev && prev.title === data.pickedGameTitle
                  ? prev
                  : { title: data.pickedGameTitle, thumbnail: data.pickedGameThumbnail || null }
              );
              if (wasShuffling) celebrate();
            }
          }
        }
      }
    });
    return unsub;
  }, [sessionId, user.uid]); // eslint-disable-line react-hooks/exhaustive-deps

  // Listen to results
  useEffect(() => {
    const unsub = db.collection('sessions').doc(sessionId).collection('results')
      .orderBy('pickedAt', 'desc')
      .onSnapshot((snap) => {
        setResults(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      });
    return unsub;
  }, [sessionId]);

  // Game pool (live, so recency weights stay current)
  useEffect(() => {
    const unsub = db.collection('gamePool').onSnapshot((snap) => {
      setGamePool(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    });
    return unsub;
  }, []);

  // Load player profiles for avatars
  useEffect(() => {
    if (!session?.playerUids?.length) return;
    const unsub = session.playerUids.map((uid) =>
      db.collection('users').doc(uid).onSnapshot((snap) => {
        if (snap.exists) {
          setPlayerProfiles((prev) => ({ ...prev, [uid]: { uid: snap.id, ...snap.data() } }));
        }
      })
    );
    return () => unsub.forEach((u) => u());
  }, [session?.playerUids?.join(',')]); // eslint-disable-line react-hooks/exhaustive-deps

  // A little tap when someone new joins the lobby
  const playerCount = session?.playerUids?.length || 0;
  const prevCount = useRef(0);
  useEffect(() => {
    if (prevCount.current && playerCount > prevCount.current) {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    }
    prevCount.current = playerCount;
  }, [playerCount]);

  useEffect(() => () => clearTimeout(fallbackTimer.current), []);

  const isHost = session?.hostId === user.uid;
  const isMyTurn =
    session?.status === 'active' &&
    session?.turnOrder?.[session.currentTurnIndex] === user.uid;
  const currentPlayerName =
    session?.playerNames?.[session?.turnOrder?.[session?.currentTurnIndex]] || '???';
  const currentPlayerColor =
    session?.playerColors?.[session?.turnOrder?.[session?.currentTurnIndex]] || theme.colors.primary;
  const myName = session?.playerNames?.[user.uid] || 'Someone';

  // Titles already picked (and not vetoed) in this session, for the weighting.
  const sessionPickedTitles = useMemo(() => {
    const vetoed = session?.vetoedResults || {};
    return new Set(results.filter((r) => !vetoed[r.id]).map((r) => r.gameTitle));
  }, [results, session?.vetoedResults]);

  const startGame = async () => {
    if (!session) return;
    if (session.playerUids.length < 1) {
      Alert.alert('No Players', 'Something went wrong — no players found.');
      return;
    }
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    await db.collection('sessions').doc(sessionId).update({
      status: 'active',
      currentTurnIndex: 0,
    });
  };

  const reelTargetFor = (spinId, game, isVeto) => ({
    spinId,
    gameId: game.id || null,
    title: game.title,
    thumbnail: game.thumbnail || null,
    by: user.uid,
    byName: myName,
    isVeto,
  });

  const pickRandomGame = async () => {
    if (gamePool.length === 0) {
      Alert.alert('No Games', 'Add some games to the pool first!');
      return;
    }
    if (picking) return;

    // The winner is decided up front (weighted, see utils/weightedPick.js); the
    // reel is the show that lands on it.
    const picked = weightedPick(gamePool, { sessionPickedTitles });
    const spinId = `${Date.now()}_${user.uid}`;
    pendingCommitRef.current = { type: 'pick', spinId, game: picked };
    startReel(spinId, picked);

    // Signal all players that picking has started (new round: vetoes reset)
    try {
      await db.collection('sessions').doc(sessionId).update({
        pickingState: 'picking',
        pickingBy: user.uid,
        pickingShuffleTitle: 'Spinning…',
        reelTarget: reelTargetFor(spinId, picked, false),
        pickRound: firebase.firestore.FieldValue.increment(1),
        vetoesUsed: {},
        roundVetoes: [],
        lastPick: null,
      });
    } catch (e) {
      // Couldn't tell the others: stop the local spin instead of saving a pick nobody saw.
      pendingCommitRef.current = null;
      reelActiveRef.current = false;
      clearTimeout(fallbackTimer.current);
      setPicking(false);
      setReel(null);
      Alert.alert('Could not start pick', e?.message || String(e));
    }
  };

  // Runs on the spinning device once the reel stops.
  const commitPick = async (pending) => {
    const picked = pending.game;
    try {
      await db.collection('sessions').doc(sessionId).update({
        pickingState: 'done',
        pickingShuffleTitle: '',
        pickedGameTitle: picked.title,
        pickedGameThumbnail: picked.thumbnail || null,
      });

      if (pending.type === 'veto') {
        const resultRef = await saveRerollResult(picked, pending.vetoed);
        await db.collection('sessions').doc(sessionId).update({
          lastPick: lastPickFor(resultRef.id, picked),
        });
      } else {
        // Save result and advance turn
        const resultRef = await saveResult(picked);
        await db.collection('sessions').doc(sessionId).update({
          lastPick: lastPickFor(resultRef.id, picked),
        });
      }
      markGamesPicked([picked]);
    } catch (e) {
      Alert.alert('Could not save pick', e?.message || String(e));
    }
  };
  commitRef.current = commitPick;

  const lastPickFor = (resultId, game) => ({
    resultId,
    gameId: game.id || null,
    title: game.title,
    thumbnail: game.thumbnail || null,
    pickedBy: user.uid,
    pickedByName: myName,
  });

  const saveResult = async (picked) => {
    const s = sessionRef.current || session;
    const ref = await db.collection('sessions').doc(sessionId).collection('results').add({
      gameTitle: picked.title,
      gameThumbnail: picked.thumbnail || null,
      pickedBy: user.uid,
      pickedByName: s.playerNames[user.uid] || 'Unknown',
      pickedAt: firebase.firestore.FieldValue.serverTimestamp(),
    });

    const nextIndex = (s.currentTurnIndex + 1) % s.turnOrder.length;
    await db.collection('sessions').doc(sessionId).update({
      currentTurnIndex: nextIndex,
    });

    // Notify next player it's their turn
    const nextPlayerId = s.turnOrder[nextIndex];
    if (nextPlayerId && nextPlayerId !== user.uid) {
      const name = s.playerNames[user.uid] || 'Someone';
      sendPushNotification(
        nextPlayerId,
        '🎲 Your Turn!',
        `${name} just picked. It\'s your turn to pick a game!`,
        { type: 'yourTurn', sessionId }
      );
    }
    return ref;
  };

  // A veto re-roll replaces the vetoed pick. It's saved as a new result (the
  // vetoed one stays in history, marked via session.vetoedResults) and does NOT
  // advance the turn again.
  const saveRerollResult = async (picked, vetoed) => {
    return db.collection('sessions').doc(sessionId).collection('results').add({
      gameTitle: picked.title,
      gameThumbnail: picked.thumbnail || null,
      pickedBy: user.uid,
      pickedByName: myName,
      pickedAt: firebase.firestore.FieldValue.serverTimestamp(),
      isReroll: true,
      rerollOf: vetoed.resultId,
      vetoedGameTitle: vetoed.title,
    });
  };

  // ----- Veto: one re-roll per player per pick round -----
  const vetoesUsed = session?.vetoesUsed || {};
  const lastPick = session?.lastPick || null;
  const canVeto =
    session?.status === 'active' &&
    !!lastPick &&
    !picking &&
    session?.pickingState !== 'picking' &&
    !vetoesUsed[user.uid] &&
    (session?.playerUids || []).includes(user.uid);

  const vetoPick = async () => {
    if (!canVeto || vetoing) return;
    const lp = lastPick;
    const reroll = weightedPick(gamePool, {
      // Never land on the game being vetoed
      exclude: gamePool.filter((g) => g.id === lp.gameId || g.title === lp.title).map((g) => g.id),
      sessionPickedTitles,
    });
    if (!reroll || reroll.title === lp.title) {
      Alert.alert('No other games', 'Add more games to the pool to re-roll.');
      return;
    }
    setVetoing(true);
    const spinId = `${Date.now()}_${user.uid}`;
    const ref = db.collection('sessions').doc(sessionId);
    try {
      // Transaction so two players can't veto the same pick at the same moment,
      // and nobody can use a second veto in the same round.
      await db.runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        const d = snap.data() || {};
        if (d.pickingState === 'picking') throw new Error('A pick is already spinning.');
        if (d.vetoesUsed?.[user.uid]) throw new Error('You already used your veto this round.');
        if (!d.lastPick || d.lastPick.resultId !== lp.resultId) throw new Error('That pick already changed.');
        tx.update(ref, {
          [`vetoesUsed.${user.uid}`]: true,
          roundVetoes: firebase.firestore.FieldValue.arrayUnion({ uid: user.uid, name: myName, gameTitle: lp.title }),
          [`vetoedResults.${lp.resultId}`]: myName,
          pickingState: 'picking',
          pickingBy: user.uid,
          pickingShuffleTitle: 'Re-rolling…',
          reelTarget: reelTargetFor(spinId, reroll, true),
          lastPick: null,
        });
      });
    } catch (e) {
      setVetoing(false);
      Alert.alert('Veto', e?.message || String(e));
      return;
    }
    setVetoing(false);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
    pendingCommitRef.current = { type: 'veto', spinId, game: reroll, vetoed: lp };
    startReel(spinId, reroll);
  };

  const generatePlaylist = async () => {
    if (gamePool.length === 0) {
      Alert.alert('No Games', 'Add some games to the pool first!');
      return;
    }
    const count = Math.min(playlistCount, gamePool.length);
    setGeneratingPlaylist(true);
    setPlaylist([]);
    setPickedGame(null);

    // Pick unique games, using the same recency weighting as single picks
    const selected = weightedSample(gamePool, count, { sessionPickedTitles });

    // Animate them appearing one by one
    for (let i = 0; i < selected.length; i++) {
      await new Promise((resolve) => {
        let cycles = 0;
        const interval = setInterval(() => {
          const randomIdx = Math.floor(Math.random() * gamePool.length);
          setShuffleDisplay(gamePool[randomIdx].title);
          Haptics.selectionAsync().catch(() => {});
          cycles++;
          if (cycles >= 10) {
            clearInterval(interval);
            setShuffleDisplay('');
            setPlaylist((prev) => [...prev, selected[i]]);
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
            resolve();
          }
        }, 60);
      });
    }

    setGeneratingPlaylist(false);
    setShowPlaylistPicker(false);
    celebrate();

    // Save all playlist results
    const ts = firebase.firestore.FieldValue.serverTimestamp();
    for (const game of selected) {
      await db.collection('sessions').doc(sessionId).collection('results').add({
        gameTitle: game.title,
        gameThumbnail: game.thumbnail || null,
        pickedBy: user.uid,
        pickedByName: session.playerNames[user.uid] || 'Unknown',
        pickedAt: ts,
        isPlaylist: true,
        playlistSize: count,
      });
    }

    const nextIndex = (session.currentTurnIndex + 1) % session.turnOrder.length;
    await db.collection('sessions').doc(sessionId).update({
      currentTurnIndex: nextIndex,
      // Vetoes apply to single picks only; a playlist closes the previous pick's round.
      lastPick: null,
      vetoesUsed: {},
      roundVetoes: [],
    });
    markGamesPicked(selected);

    // Notify next player it's their turn
    const nextPlayerId = session.turnOrder[nextIndex];
    if (nextPlayerId && nextPlayerId !== user.uid) {
      const name = session.playerNames[user.uid] || 'Someone';
      sendPushNotification(
        nextPlayerId,
        '🎲 Your Turn!',
        `${name} generated a playlist. It\'s your turn!`,
        { type: 'yourTurn', sessionId }
      );
    }
  };

  const endSession = async () => {
    Alert.alert('End Session', 'End this game session?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'End',
        style: 'destructive',
        onPress: async () => {
          await db.collection('sessions').doc(sessionId).update({ status: 'finished' });
          navigation.goBack();
        },
      },
    ]);
  };

  if (!session) {
    return (
      <ScreenBackground>
        <View style={styles.loadingWrap}>
          <MaterialCommunityIcons name="dice-multiple-outline" size={44} color={theme.colors.textMuted} />
          <Text style={styles.loadingText}>Loading session...</Text>
        </View>
      </ScreenBackground>
    );
  }

  const lobbyPlayers = (session.turnOrder || session.playerUids || []).map((uid) => ({
    uid,
    name: session.playerNames?.[uid] || 'Player',
    color: session.playerColors?.[uid],
    profile: playerProfiles[uid],
  }));
  const roundVetoes = session.roundVetoes || [];
  const vetoedResults = session.vetoedResults || {};
  const spinner = reel?.target ? session.reelTarget?.byName : null;
  const winnerSubtitle =
    lastPick && pickedGame && lastPick.title === pickedGame.title
      ? `Picked by ${lastPick.pickedByName}`
      : 'has been chosen!';

  return (
    <ScreenBackground>
      <ScrollView style={styles.container} contentContainerStyle={styles.content}>
        {/* Player Indicators */}
        {session.status !== 'waiting' && (
          <View style={styles.playersRow}>
            {session.turnOrder?.map((uid, idx) => {
              const active = session.currentTurnIndex === idx && session.status === 'active';
              const usedVeto = !!vetoesUsed[uid];
              return (
                <View key={uid} style={[styles.playerSlot, { opacity: active ? 1 : 0.55 }]}>
                  <Avatar
                    profile={playerProfiles[uid]}
                    name={session.playerNames?.[uid]}
                    color={session.playerColors?.[uid]}
                    size={active ? 52 : 44}
                    ring={active}
                    ringColor={theme.colors.primary}
                  />
                  {usedVeto && (
                    <View style={styles.vetoBadge}>
                      <Ionicons name="close" size={11} color={theme.colors.white} />
                    </View>
                  )}
                  <Text style={styles.playerSlotName} numberOfLines={1}>
                    {session.playerNames?.[uid] || '?'}
                  </Text>
                </View>
              );
            })}
          </View>
        )}

        {/* Lobby */}
        {session.status === 'waiting' && (
          <Animated.View entering={FadeIn} style={styles.waitingSection}>
            <Text style={styles.lobbyTitle}>Lobby</Text>
            <Text style={styles.statusSubtext}>
              {session.playerUids?.length || 0} player{(session.playerUids?.length || 0) === 1 ? '' : 's'} joined
            </Text>
            <LobbyAvatars players={lobbyPlayers} hostId={session.hostId} openSeats={1} />
            {isHost ? (
              <GlowButton title="Start Game" icon="rocket" size="lg" variant="success" onPress={startGame} />
            ) : (
              <View style={styles.waitRow}>
                <Ionicons name="hourglass-outline" size={16} color={theme.colors.textMuted} />
                <Text style={styles.waitText}>Waiting for host to start...</Text>
              </View>
            )}
          </Animated.View>
        )}

        {session.status === 'active' && (
          <View style={styles.activeSection}>
            {/* Turn Display */}
            <View style={[styles.turnPill, { borderColor: isMyTurn ? theme.colors.primary : currentPlayerColor }]}>
              <Ionicons name={isMyTurn ? 'flash' : 'hourglass-outline'} size={16} color={isMyTurn ? theme.colors.primary : theme.colors.textSecondary} />
              <Text style={[styles.turnText, isMyTurn && { color: theme.colors.primary }]}>
                {isMyTurn ? "It's YOUR turn!" : `${currentPlayerName}'s turn`}
              </Text>
            </View>

            {/* Picker Area */}
            <View style={styles.pickerArea}>
              {reel && picking ? (
                <>
                  <SlotReel
                    pool={gamePool}
                    target={reel.target}
                    spinKey={reel.key}
                    onTick={onReelTick}
                    onDone={() => onReelDone(reel.key)}
                  />
                  {spinner ? (
                    <Text style={styles.spinnerText}>
                      {session.reelTarget?.isVeto ? `${spinner} vetoed. Re-rolling…` : `${spinner} is spinning…`}
                    </Text>
                  ) : null}
                </>
              ) : picking ? (
                <Card accent={theme.colors.secondary} style={styles.shuffleBox}>
                  <MaterialCommunityIcons name="slot-machine-outline" size={40} color={theme.colors.secondary} />
                  <Text style={styles.shuffleText}>{shuffleDisplay}</Text>
                </Card>
              ) : pickedGame ? (
                <WinnerCard
                  game={{ ...pickedGame, thumbnail: pickedGame.thumbnail || thumbFor(pickedGame.title) }}
                  subtitle={winnerSubtitle}
                  revealKey={`${pickedGame.title}-${burstKey}`}
                />
              ) : (
                <Card style={styles.readyBox}>
                  <MaterialCommunityIcons name="dice-5" size={54} color={isMyTurn ? theme.colors.primary : theme.colors.textMuted} />
                  <Text style={styles.readyText}>
                    {isMyTurn ? 'Hit the button to spin!' : 'Waiting...'}
                  </Text>
                </Card>
              )}
              <ConfettiBurst burstKey={burstKey} />
            </View>

            {/* Veto */}
            {(lastPick || roundVetoes.length > 0) && !picking && (
              <Animated.View entering={FadeInDown} style={styles.vetoBlock}>
                {canVeto && (
                  <GlowButton
                    title="Veto & re-roll"
                    icon="refresh-circle"
                    variant="outlineDanger"
                    onPress={vetoPick}
                    loading={vetoing}
                    style={{ marginBottom: 10 }}
                  />
                )}
                <Text style={styles.vetoHint}>
                  {vetoesUsed[user.uid] ? 'You used your veto this round.' : 'Everyone gets one veto per pick.'}
                </Text>
                {roundVetoes.map((v, i) => (
                  <View key={`${v.uid}-${i}`} style={styles.vetoRow}>
                    <Ionicons name="hand-left" size={14} color={theme.colors.danger} />
                    <Text style={styles.vetoText}>
                      <Text style={styles.vetoName}>{v.name}</Text> vetoed {v.gameTitle}
                    </Text>
                  </View>
                ))}
              </Animated.View>
            )}

            {/* Pick Button */}
            {isMyTurn && !showPlaylistPicker && (
              <View style={styles.buttonStack}>
                <GlowButton
                  title={picking ? 'Spinning...' : 'Pick a Game'}
                  icon="dice"
                  size="lg"
                  onPress={pickRandomGame}
                  disabled={picking || generatingPlaylist}
                  fullWidth
                />
                <GlowButton
                  title="Generate Playlist"
                  icon="list"
                  variant="secondary"
                  onPress={() => { setShowPlaylistPicker(true); setPlaylist([]); }}
                  disabled={picking || generatingPlaylist}
                  fullWidth
                  style={{ marginTop: 12 }}
                />
              </View>
            )}

            {/* Playlist Count Picker */}
            {isMyTurn && showPlaylistPicker && (
              <Card style={styles.playlistPickerContainer}>
                <Text style={styles.playlistPickerTitle}>How many games?</Text>
                <View style={styles.countRow}>
                  <TouchableOpacity
                    style={styles.countBtn}
                    onPress={() => setPlaylistCount(Math.max(2, playlistCount - 1))}
                  >
                    <Ionicons name="remove" size={26} color={theme.colors.text} />
                  </TouchableOpacity>
                  <Text style={styles.countDisplay}>{playlistCount}</Text>
                  <TouchableOpacity
                    style={styles.countBtn}
                    onPress={() => setPlaylistCount(Math.min(gamePool.length || 10, playlistCount + 1))}
                  >
                    <Ionicons name="add" size={26} color={theme.colors.text} />
                  </TouchableOpacity>
                </View>
                {generatingPlaylist && shuffleDisplay ? (
                  <Text style={styles.playlistShuffle} numberOfLines={1}>{shuffleDisplay}</Text>
                ) : null}
                <GlowButton
                  title={generatingPlaylist ? 'Generating...' : `Generate ${playlistCount} Games`}
                  icon="shuffle"
                  onPress={generatePlaylist}
                  disabled={generatingPlaylist}
                  fullWidth
                />
                <GlowButton title="Cancel" variant="ghost" size="sm" onPress={() => setShowPlaylistPicker(false)} style={{ marginTop: 10 }} />
              </Card>
            )}

            {/* Generated Playlist */}
            {playlist.length > 0 && (
              <View style={styles.playlistContainer}>
                <SectionTitle title="Your Playlist" icon="list" color={theme.colors.secondary} />
                {playlist.map((game, idx) => (
                  <Animated.View key={game.id || idx} entering={FadeInDown.springify()}>
                    <Card art={game.thumbnail} accent={theme.colors.secondary} padded={false}>
                      <View style={styles.listRow}>
                        <Text style={styles.playlistItemNum}>{idx + 1}</Text>
                        <GameArt uri={game.thumbnail} width={48} height={48} />
                        <Text style={styles.playlistItemTitle} numberOfLines={2}>{game.title}</Text>
                      </View>
                    </Card>
                  </Animated.View>
                ))}
              </View>
            )}
          </View>
        )}

        {/* Results History */}
        {results.length > 0 && (
          <View style={styles.resultsSection}>
            <SectionTitle title="Results" icon="trophy-outline" />
            {results.map((r, i) => {
              const vetoedBy = vetoedResults[r.id];
              const art = r.gameThumbnail || thumbFor(r.gameTitle);
              return (
                <Card key={r.id} art={vetoedBy ? null : art} padded={false} style={vetoedBy && { opacity: 0.55 }}>
                  <View style={styles.listRow}>
                    <Text style={styles.resultItemRound}>#{results.length - i}</Text>
                    <GameArt uri={art} width={48} height={48} />
                    <View style={styles.resultItemInfo}>
                      <Text style={[styles.resultItemGame, vetoedBy && styles.strike]} numberOfLines={1}>{r.gameTitle}</Text>
                      <Text style={styles.resultItemBy} numberOfLines={1}>
                        {r.isReroll ? `Re-rolled by ${r.pickedByName}` : `Picked by ${r.pickedByName}`}
                        {vetoedBy ? `  ·  Vetoed by ${vetoedBy}` : ''}
                      </Text>
                    </View>
                    {vetoedBy ? (
                      <Ionicons name="hand-left-outline" size={16} color={theme.colors.danger} />
                    ) : r.isPlaylist ? (
                      <Ionicons name="list" size={16} color={theme.colors.secondary} />
                    ) : null}
                  </View>
                </Card>
              );
            })}
          </View>
        )}

        {/* End Session */}
        {isHost && session.status !== 'finished' && (
          <GlowButton title="End Session" icon="stop-circle-outline" variant="outlineDanger" onPress={endSession} style={{ marginTop: 20 }} />
        )}

        {session.status === 'finished' && (
          <View style={styles.finishedSection}>
            <MaterialCommunityIcons name="flag-checkered" size={50} color={theme.colors.textSecondary} />
            <Text style={styles.finishedText}>Session Ended</Text>
            <GlowButton title="Back to Lobby" icon="arrow-back" variant="secondary" onPress={() => navigation.goBack()} style={{ marginTop: 20 }} />
          </View>
        )}
      </ScrollView>
    </ScreenBackground>
  );
}

const makeStyles = (t) => {
  const ts = textStyles(t);
  return StyleSheet.create({
    container: { flex: 1 },
    content: { padding: t.spacing.lg, paddingBottom: t.spacing.xxxl },
    loadingWrap: { flex: 1, alignItems: 'center', justifyContent: 'center' },
    loadingText: { ...ts.body, color: t.colors.textMuted, marginTop: 12 },
    playersRow: { flexDirection: 'row', justifyContent: 'center', flexWrap: 'wrap', gap: 14, marginBottom: 20, marginTop: 6 },
    playerSlot: { alignItems: 'center', width: 64 },
    playerSlotName: { ...ts.tiny, color: t.colors.textSecondary, marginTop: 4, maxWidth: 64 },
    vetoBadge: {
      position: 'absolute',
      top: 0,
      right: 4,
      width: 18,
      height: 18,
      borderRadius: 9,
      backgroundColor: t.colors.danger,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 2,
      borderColor: t.colors.bg,
    },
    waitingSection: { alignItems: 'center', marginTop: 10 },
    lobbyTitle: { ...ts.display },
    statusSubtext: { ...ts.small, marginTop: 4 },
    waitRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10 },
    waitText: { ...ts.small, color: t.colors.textMuted },
    activeSection: { alignItems: 'center' },
    turnPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingHorizontal: 16,
      paddingVertical: 8,
      borderRadius: t.radii.pill,
      borderWidth: 1.5,
      backgroundColor: t.colors.surface,
      marginBottom: 18,
    },
    turnText: { ...ts.title, fontSize: t.type.title.size - 3, color: t.colors.text },
    pickerArea: { width: '100%', minHeight: 200, marginBottom: 18, justifyContent: 'center' },
    spinnerText: { ...ts.small, textAlign: 'center', marginTop: 10 },
    shuffleBox: { alignItems: 'center', justifyContent: 'center', minHeight: 200, paddingVertical: 30 },
    shuffleText: { ...ts.title, color: t.colors.secondary, textAlign: 'center', marginTop: 12 },
    readyBox: { alignItems: 'center', justifyContent: 'center', minHeight: 200, paddingVertical: 34 },
    readyText: { ...ts.bodySemi, color: t.colors.textSecondary, marginTop: 10, textAlign: 'center' },
    vetoBlock: { width: '100%', alignItems: 'center', marginBottom: 16 },
    vetoHint: { ...ts.tiny, marginBottom: 6 },
    vetoRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
    vetoText: { ...ts.small, color: t.colors.textSecondary },
    vetoName: { fontFamily: t.fonts.bodyBold, color: t.colors.danger },
    buttonStack: { width: '100%' },
    resultsSection: { marginTop: 28 },
    listRow: { flexDirection: 'row', alignItems: 'center', padding: t.spacing.md },
    resultItemRound: { ...ts.title, fontSize: 16, color: t.colors.primary, marginRight: 12, minWidth: 30 },
    resultItemInfo: { flex: 1, marginLeft: 12, marginRight: 6 },
    resultItemGame: { ...ts.bodyBold },
    strike: { textDecorationLine: 'line-through' },
    resultItemBy: { ...ts.tiny, color: t.colors.textSecondary, marginTop: 2 },
    finishedSection: { alignItems: 'center', marginTop: 30 },
    finishedText: { ...ts.title, color: t.colors.textSecondary, marginTop: 10 },
    playlistPickerContainer: { alignItems: 'center', width: '100%' },
    playlistPickerTitle: { ...ts.title, marginBottom: 16, textAlign: 'center' },
    countRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginBottom: 16, gap: 20 },
    countBtn: {
      backgroundColor: t.colors.surfaceAlt,
      width: 50,
      height: 50,
      borderRadius: 25,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1,
      borderColor: t.colors.border,
    },
    countDisplay: { ...ts.display, fontSize: 40, color: t.colors.primary, minWidth: 56, textAlign: 'center' },
    playlistShuffle: { ...ts.bodyBold, color: t.colors.secondary, marginBottom: 12, textAlign: 'center' },
    playlistContainer: { marginTop: 20, width: '100%' },
    playlistItemNum: { ...ts.title, fontSize: 18, color: t.colors.secondary, marginRight: 12, minWidth: 22 },
    playlistItemTitle: { ...ts.bodyBold, flex: 1, marginLeft: 12 },
  });
};
