import React, { useEffect, useState, useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Animated,
  Alert,
  ScrollView,
  Image,
} from 'react-native';
import { db, firebase } from '../config/firebase';
import { useAuth } from '../context/AuthContext';
import { sendPushNotification } from '../utils/notifications';

export default function SessionScreen({ route, navigation }) {
  const { sessionId } = route.params;
  const { user } = useAuth();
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

  const spinAnim = useRef(new Animated.Value(0)).current;
  const scaleAnim = useRef(new Animated.Value(1)).current;
  const shuffleInterval = useRef(null);
  const [shuffleDisplay, setShuffleDisplay] = useState('');

  // Listen to session
  useEffect(() => {
    const unsub = db.collection('sessions').doc(sessionId).onSnapshot((snap) => {
      if (snap.exists) {
        const data = { id: snap.id, ...snap.data() };
        setSession(data);
        // Drive shuffle animation on non-picker devices
        if (data.pickingBy !== user.uid) {
          if (data.pickingState === 'picking') {
            setPicking(true);
            setPickedGame(null);
            setShuffleDisplay(data.pickingShuffleTitle || '');
          } else if (data.pickingState === 'done') {
            setPicking(false);
            setShuffleDisplay('');
            if (data.pickedGameTitle) {
              setPickedGame({ title: data.pickedGameTitle, thumbnail: data.pickedGameThumbnail || null });
              Animated.sequence([
                Animated.spring(scaleAnim, { toValue: 1.2, useNativeDriver: true }),
                Animated.spring(scaleAnim, { toValue: 1, useNativeDriver: true }),
              ]).start();
            }
          }
        }
      }
    });
    return unsub;
  }, [sessionId, user.uid]);

  // Listen to results
  useEffect(() => {
    const unsub = db.collection('sessions').doc(sessionId).collection('results')
      .orderBy('pickedAt', 'desc')
      .onSnapshot((snap) => {
        setResults(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      });
    return unsub;
  }, [sessionId]);

  // Load game pool
  useEffect(() => {
    const loadGames = async () => {
      const snap = await db.collection('gamePool').get();
      setGamePool(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    };
    loadGames();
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
  }, [session?.playerUids?.join(',')]);

  const isHost = session?.hostId === user.uid;
  const isMyTurn =
    session?.status === 'active' &&
    session?.turnOrder?.[session.currentTurnIndex] === user.uid;
  const currentPlayerName =
    session?.playerNames?.[session?.turnOrder?.[session?.currentTurnIndex]] || '???';
  const currentPlayerColor =
    session?.playerColors?.[session?.turnOrder?.[session?.currentTurnIndex]] || '#e94560';

  const startGame = async () => {
    if (!session) return;
    if (session.playerUids.length < 1) {
      Alert.alert('No Players', 'Something went wrong — no players found.');
      return;
    }
    await db.collection('sessions').doc(sessionId).update({
      status: 'active',
      currentTurnIndex: 0,
    });
  };

  const pickRandomGame = async () => {
    if (gamePool.length === 0) {
      Alert.alert('No Games', 'Add some games to the pool first!');
      return;
    }

    setPicking(true);
    setPickedGame(null);

    // Signal all players that picking has started
    await db.collection('sessions').doc(sessionId).update({
      pickingState: 'picking',
      pickingBy: user.uid,
    });

    // Shuffle animation - rapidly cycle through game names
    let count = 0;
    const totalCycles = 20;
    shuffleInterval.current = setInterval(async () => {
      const randomIdx = Math.floor(Math.random() * gamePool.length);
      const shuffleTitle = gamePool[randomIdx].title;
      setShuffleDisplay(shuffleTitle);
      // Broadcast current shuffle title to Firestore so other players see it
      db.collection('sessions').doc(sessionId).update({ pickingShuffleTitle: shuffleTitle });
      count++;

      if (count >= totalCycles) {
        clearInterval(shuffleInterval.current);

        // Final pick
        const finalIdx = Math.floor(Math.random() * gamePool.length);
        const picked = gamePool[finalIdx];
        setPickedGame(picked);
        setShuffleDisplay('');
        setPicking(false);

        // Signal done and clear shuffle state
        await db.collection('sessions').doc(sessionId).update({
          pickingState: 'done',
          pickingShuffleTitle: '',
          pickedGameTitle: picked.title,
          pickedGameThumbnail: picked.thumbnail || null,
        });

        // Celebration animation
        Animated.sequence([
          Animated.spring(scaleAnim, {
            toValue: 1.2,
            useNativeDriver: true,
          }),
          Animated.spring(scaleAnim, {
            toValue: 1,
            useNativeDriver: true,
          }),
        ]).start();

        // Save result and advance turn
        saveResult(picked);
      }
    }, 100);
  };

  useEffect(() => {
    return () => {
      if (shuffleInterval.current) clearInterval(shuffleInterval.current);
    };
  }, []);

  const saveResult = async (picked) => {
    await db.collection('sessions').doc(sessionId).collection('results').add({
      gameTitle: picked.title,
      gameThumbnail: picked.thumbnail || null,
      pickedBy: user.uid,
      pickedByName: session.playerNames[user.uid] || 'Unknown',
      pickedAt: firebase.firestore.FieldValue.serverTimestamp(),
    });

    const nextIndex = (session.currentTurnIndex + 1) % session.turnOrder.length;
    await db.collection('sessions').doc(sessionId).update({
      currentTurnIndex: nextIndex,
    });

    // Notify next player it's their turn
    const nextPlayerId = session.turnOrder[nextIndex];
    if (nextPlayerId && nextPlayerId !== user.uid) {
      const myName = session.playerNames[user.uid] || 'Someone';
      sendPushNotification(
        nextPlayerId,
        '🎲 Your Turn!',
        `${myName} just picked. It\'s your turn to pick a game!`,
        { type: 'yourTurn', sessionId }
      );
    }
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

    // Shuffle and pick unique games
    const shuffled = [...gamePool].sort(() => Math.random() - 0.5);
    const selected = shuffled.slice(0, count);

    // Animate them appearing one by one
    for (let i = 0; i < selected.length; i++) {
      await new Promise((resolve) => {
        let cycles = 0;
        const interval = setInterval(() => {
          const randomIdx = Math.floor(Math.random() * gamePool.length);
          setShuffleDisplay(gamePool[randomIdx].title);
          cycles++;
          if (cycles >= 10) {
            clearInterval(interval);
            setShuffleDisplay('');
            setPlaylist((prev) => [...prev, selected[i]]);
            resolve();
          }
        }, 60);
      });
    }

    setGeneratingPlaylist(false);
    setShowPlaylistPicker(false);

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
    });

    // Notify next player it's their turn
    const nextPlayerId = session.turnOrder[nextIndex];
    if (nextPlayerId && nextPlayerId !== user.uid) {
      const myName = session.playerNames[user.uid] || 'Someone';
      sendPushNotification(
        nextPlayerId,
        '🎲 Your Turn!',
        `${myName} generated a playlist. It\'s your turn!`,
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
      <View style={styles.container}>
        <Text style={styles.loadingText}>Loading session...</Text>
      </View>
    );
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* Player Indicators */}
      <View style={styles.playersRow}>
        {session.turnOrder?.map((uid, idx) => {
          const pp = playerProfiles[uid];
          return (
            <View
              key={uid}
              style={[
                styles.playerBubble,
                {
                  backgroundColor: session.playerColors?.[uid] || '#333',
                  opacity: session.currentTurnIndex === idx ? 1 : 0.4,
                  transform: [{ scale: session.currentTurnIndex === idx ? 1.15 : 1 }],
                },
                pp?.avatarType === 'custom' && { overflow: 'hidden', padding: 0 },
              ]}
            >
              {pp?.avatarType === 'custom' && pp?.avatarImage ? (
                <Image source={{ uri: pp.avatarImage }} style={{ width: 44, height: 44, borderRadius: 22 }} />
              ) : pp?.avatarType === 'preset' && pp?.avatarPreset ? (
                <Text style={{ fontSize: 22 }}>{pp.avatarPreset}</Text>
              ) : (
                <Text style={styles.playerBubbleText}>
                  {(session.playerNames?.[uid] || '?')[0].toUpperCase()}
                </Text>
              )}
              {session.currentTurnIndex === idx && session.status === 'active' && (
                <View style={styles.turnIndicator} />
              )}
            </View>
          );
        })}
      </View>

      {/* Status */}
      {session.status === 'waiting' && (
        <View style={styles.waitingSection}>
          <Text style={styles.statusEmoji}>⏳</Text>
          <Text style={styles.statusTitle}>Waiting for Players</Text>
          <Text style={styles.statusSubtext}>
            {session.playerUids?.length || 0} / 3 players joined
          </Text>
          <View style={styles.playerList}>
            {session.turnOrder?.map((uid) => (
              <Text key={uid} style={styles.playerListItem}>
                ✅ {session.playerNames?.[uid] || uid}
              </Text>
            ))}
          </View>
          {isHost && (
            <TouchableOpacity style={styles.startButton} onPress={startGame}>
              <Text style={styles.startButtonText}>🚀 Start Game</Text>
            </TouchableOpacity>
          )}
          {!isHost && (
            <Text style={styles.waitText}>Waiting for host to start...</Text>
          )}
        </View>
      )}

      {session.status === 'active' && (
        <View style={styles.activeSection}>
          {/* Turn Display */}
          <Text style={[styles.turnText, { color: currentPlayerColor }]}>
            {isMyTurn ? "🎯 It's YOUR turn!" : `⏳ ${currentPlayerName}'s turn`}
          </Text>

          {/* Picker Area */}
          <Animated.View
            style={[styles.pickerArea, { transform: [{ scale: scaleAnim }] }]}
          >
            {picking ? (
              <View style={styles.shuffleBox}>
                <Text style={styles.shuffleText}>{shuffleDisplay}</Text>
              </View>
            ) : pickedGame ? (
              <View style={styles.resultBox}>
                {(pickedGame.thumbnail || thumbFor(pickedGame.title)) ? (
                  <Image
                    source={{ uri: pickedGame.thumbnail || thumbFor(pickedGame.title) }}
                    style={styles.resultImage}
                  />
                ) : (
                  <Text style={styles.resultEmoji}>🎮</Text>
                )}
                <Text style={styles.resultText}>{pickedGame.title}</Text>
                <Text style={styles.resultSubtext}>has been chosen!</Text>
              </View>
            ) : (
              <View style={styles.readyBox}>
                <Text style={styles.readyEmoji}>🎲</Text>
                <Text style={styles.readyText}>
                  {isMyTurn ? 'Press the button!' : 'Waiting...'}
                </Text>
              </View>
            )}
          </Animated.View>

          {/* Pick Button */}
          {isMyTurn && !showPlaylistPicker && (
            <>
              <TouchableOpacity
                style={[styles.pickButton, picking && styles.pickButtonDisabled]}
                onPress={pickRandomGame}
                disabled={picking || generatingPlaylist}
              >
                <Text style={styles.pickButtonText}>
                  {picking ? '🎰 Picking...' : '🎲 PICK A GAME'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.playlistButton}
                onPress={() => { setShowPlaylistPicker(true); setPlaylist([]); }}
                disabled={picking || generatingPlaylist}
              >
                <Text style={styles.playlistButtonText}>📋 GENERATE PLAYLIST</Text>
              </TouchableOpacity>
            </>
          )}

          {/* Playlist Count Picker */}
          {isMyTurn && showPlaylistPicker && (
            <View style={styles.playlistPickerContainer}>
              <Text style={styles.playlistPickerTitle}>How many games?</Text>
              <View style={styles.countRow}>
                <TouchableOpacity
                  style={styles.countBtn}
                  onPress={() => setPlaylistCount(Math.max(2, playlistCount - 1))}
                >
                  <Text style={styles.countBtnText}>−</Text>
                </TouchableOpacity>
                <Text style={styles.countDisplay}>{playlistCount}</Text>
                <TouchableOpacity
                  style={styles.countBtn}
                  onPress={() => setPlaylistCount(Math.min(gamePool.length || 10, playlistCount + 1))}
                >
                  <Text style={styles.countBtnText}>+</Text>
                </TouchableOpacity>
              </View>
              <TouchableOpacity
                style={[styles.pickButton, generatingPlaylist && styles.pickButtonDisabled]}
                onPress={generatePlaylist}
                disabled={generatingPlaylist}
              >
                <Text style={styles.pickButtonText}>
                  {generatingPlaylist ? '🎰 Generating...' : `🎲 GENERATE ${playlistCount} GAMES`}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.cancelPlaylistBtn}
                onPress={() => setShowPlaylistPicker(false)}
              >
                <Text style={styles.cancelPlaylistText}>Cancel</Text>
              </TouchableOpacity>
            </View>
          )}

          {/* Generated Playlist */}
          {playlist.length > 0 && (
            <View style={styles.playlistContainer}>
              <Text style={styles.playlistTitle}>🎮 Your Playlist</Text>
              {playlist.map((game, idx) => (
                <View key={game.id || idx} style={styles.playlistItem}>
                  <Text style={styles.playlistItemNum}>{idx + 1}</Text>
                  {game.thumbnail ? (
                    <Image source={{ uri: game.thumbnail }} style={styles.playlistThumb} />
                  ) : (
                    <View style={[styles.playlistThumb, styles.playlistThumbPlaceholder]}>
                      <Text style={{ fontSize: 16 }}>🎮</Text>
                    </View>
                  )}
                  <Text style={styles.playlistItemTitle}>{game.title}</Text>
                </View>
              ))}
            </View>
          )}
        </View>
      )}

      {/* Results History */}
      {results.length > 0 && (
        <View style={styles.resultsSection}>
          <Text style={styles.resultsSectionTitle}>Results</Text>
          {results.map((r, i) => (
            <View key={r.id} style={styles.resultItem}>
              <Text style={styles.resultItemRound}>#{results.length - i}</Text>
              {(r.gameThumbnail || thumbFor(r.gameTitle)) ? (
                <Image source={{ uri: r.gameThumbnail || thumbFor(r.gameTitle) }} style={styles.playlistThumb} />
              ) : (
                <View style={[styles.playlistThumb, styles.playlistThumbPlaceholder]}>
                  <Text style={{ fontSize: 16 }}>🎮</Text>
                </View>
              )}
              <View style={styles.resultItemInfo}>
                <Text style={styles.resultItemGame}>{r.gameTitle}</Text>
                <Text style={styles.resultItemBy}>Picked by {r.pickedByName}</Text>
              </View>
            </View>
          ))}
        </View>
      )}

      {/* End Session */}
      {isHost && session.status !== 'finished' && (
        <TouchableOpacity style={styles.endButton} onPress={endSession}>
          <Text style={styles.endButtonText}>End Session</Text>
        </TouchableOpacity>
      )}

      {session.status === 'finished' && (
        <View style={styles.finishedSection}>
          <Text style={styles.finishedEmoji}>🏁</Text>
          <Text style={styles.finishedText}>Session Ended</Text>
          <TouchableOpacity
            style={styles.backButton}
            onPress={() => navigation.goBack()}
          >
            <Text style={styles.backButtonText}>Back to Lobby</Text>
          </TouchableOpacity>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#1a1a2e',
  },
  content: {
    padding: 16,
    paddingBottom: 40,
  },
  loadingText: {
    color: '#888',
    fontSize: 16,
    textAlign: 'center',
    marginTop: 40,
  },
  playersRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 16,
    marginBottom: 24,
    marginTop: 10,
  },
  playerBubble: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playerBubbleText: {
    color: '#fff',
    fontSize: 22,
    fontWeight: 'bold',
  },
  turnIndicator: {
    position: 'absolute',
    bottom: -6,
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#16c79a',
  },
  waitingSection: {
    alignItems: 'center',
    marginTop: 20,
  },
  statusEmoji: {
    fontSize: 50,
    marginBottom: 10,
  },
  statusTitle: {
    color: '#eee',
    fontSize: 22,
    fontWeight: 'bold',
  },
  statusSubtext: {
    color: '#888',
    fontSize: 14,
    marginTop: 5,
  },
  playerList: {
    marginTop: 20,
    alignItems: 'center',
  },
  playerListItem: {
    color: '#16c79a',
    fontSize: 16,
    marginBottom: 6,
  },
  startButton: {
    backgroundColor: '#16c79a',
    borderRadius: 16,
    paddingVertical: 16,
    paddingHorizontal: 40,
    marginTop: 30,
  },
  startButtonText: {
    color: '#fff',
    fontSize: 20,
    fontWeight: 'bold',
  },
  waitText: {
    color: '#666',
    fontSize: 14,
    marginTop: 20,
  },
  activeSection: {
    alignItems: 'center',
  },
  turnText: {
    fontSize: 22,
    fontWeight: 'bold',
    marginBottom: 20,
    textAlign: 'center',
  },
  pickerArea: {
    width: '100%',
    minHeight: 180,
    marginBottom: 20,
  },
  shuffleBox: {
    backgroundColor: '#16213e',
    borderRadius: 20,
    padding: 30,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 180,
    borderWidth: 2,
    borderColor: '#e94560',
  },
  shuffleText: {
    color: '#e94560',
    fontSize: 24,
    fontWeight: 'bold',
    textAlign: 'center',
  },
  resultBox: {
    backgroundColor: '#16213e',
    borderRadius: 20,
    padding: 30,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 180,
    borderWidth: 2,
    borderColor: '#16c79a',
  },
  resultImage: {
    width: 220,
    height: 124,
    borderRadius: 12,
    marginBottom: 12,
  },
  resultEmoji: {
    fontSize: 40,
    marginBottom: 10,
  },
  resultText: {
    color: '#16c79a',
    fontSize: 28,
    fontWeight: 'bold',
    textAlign: 'center',
  },
  resultSubtext: {
    color: '#888',
    fontSize: 14,
    marginTop: 8,
  },
  readyBox: {
    backgroundColor: '#16213e',
    borderRadius: 20,
    padding: 30,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 180,
    borderWidth: 2,
    borderColor: '#0f3460',
  },
  readyEmoji: {
    fontSize: 50,
    marginBottom: 10,
  },
  readyText: {
    color: '#888',
    fontSize: 18,
  },
  pickButton: {
    backgroundColor: '#e94560',
    borderRadius: 20,
    paddingVertical: 20,
    paddingHorizontal: 50,
    elevation: 8,
    shadowColor: '#e94560',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 10,
  },
  pickButtonDisabled: {
    opacity: 0.5,
  },
  pickButtonText: {
    color: '#fff',
    fontSize: 22,
    fontWeight: 'bold',
  },
  resultsSection: {
    marginTop: 30,
  },
  resultsSectionTitle: {
    color: '#e94560',
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 12,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  resultItem: {
    backgroundColor: '#16213e',
    borderRadius: 12,
    padding: 14,
    marginBottom: 8,
    flexDirection: 'row',
    alignItems: 'center',
  },
  resultItemRound: {
    color: '#e94560',
    fontSize: 18,
    fontWeight: 'bold',
    marginRight: 14,
    minWidth: 30,
  },
  resultItemInfo: {
    flex: 1,
  },
  resultItemGame: {
    color: '#eee',
    fontSize: 16,
    fontWeight: '600',
  },
  resultItemBy: {
    color: '#666',
    fontSize: 12,
    marginTop: 2,
  },
  endButton: {
    borderWidth: 1,
    borderColor: '#e94560',
    borderRadius: 12,
    padding: 14,
    alignItems: 'center',
    marginTop: 20,
  },
  endButtonText: {
    color: '#e94560',
    fontSize: 16,
    fontWeight: '600',
  },
  finishedSection: {
    alignItems: 'center',
    marginTop: 30,
  },
  finishedEmoji: {
    fontSize: 50,
    marginBottom: 10,
  },
  finishedText: {
    color: '#888',
    fontSize: 20,
    fontWeight: 'bold',
  },
  backButton: {
    backgroundColor: '#0f3460',
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 30,
    marginTop: 20,
  },
  backButtonText: {
    color: '#eee',
    fontSize: 16,
  },
  playlistButton: {
    backgroundColor: '#0f3460',
    borderRadius: 20,
    paddingVertical: 16,
    paddingHorizontal: 40,
    marginTop: 12,
    borderWidth: 1,
    borderColor: '#533483',
  },
  playlistButtonText: {
    color: '#eee',
    fontSize: 18,
    fontWeight: 'bold',
    textAlign: 'center',
  },
  playlistPickerContainer: {
    alignItems: 'center',
    backgroundColor: '#16213e',
    borderRadius: 20,
    padding: 24,
    width: '100%',
  },
  playlistPickerTitle: {
    color: '#eee',
    fontSize: 20,
    fontWeight: 'bold',
    marginBottom: 16,
  },
  countRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 20,
    gap: 20,
  },
  countBtn: {
    backgroundColor: '#0f3460',
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  countBtnText: {
    color: '#eee',
    fontSize: 28,
    fontWeight: 'bold',
  },
  countDisplay: {
    color: '#e94560',
    fontSize: 36,
    fontWeight: 'bold',
    minWidth: 50,
    textAlign: 'center',
  },
  cancelPlaylistBtn: {
    marginTop: 12,
    padding: 10,
  },
  cancelPlaylistText: {
    color: '#888',
    fontSize: 14,
  },
  playlistContainer: {
    marginTop: 20,
    width: '100%',
  },
  playlistTitle: {
    color: '#533483',
    fontSize: 18,
    fontWeight: 'bold',
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginBottom: 12,
    textAlign: 'center',
  },
  playlistItem: {
    backgroundColor: '#16213e',
    borderRadius: 12,
    padding: 12,
    marginBottom: 8,
    flexDirection: 'row',
    alignItems: 'center',
    borderLeftWidth: 3,
    borderLeftColor: '#533483',
  },
  playlistItemNum: {
    color: '#533483',
    fontSize: 18,
    fontWeight: 'bold',
    marginRight: 12,
    minWidth: 24,
  },
  playlistThumb: {
    width: 44,
    height: 44,
    borderRadius: 8,
    marginRight: 12,
  },
  playlistThumbPlaceholder: {
    backgroundColor: '#0f3460',
    alignItems: 'center',
    justifyContent: 'center',
  },
  playlistItemTitle: {
    color: '#eee',
    fontSize: 15,
    fontWeight: '600',
    flex: 1,
  },
});
