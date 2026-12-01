import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Alert,
  TextInput,
  ScrollView,
  Modal,
} from 'react-native';
import * as Updates from 'expo-updates';
import Constants from 'expo-constants';
import { db, firebase } from '../config/firebase';
import { useAuth } from '../context/AuthContext';
import PlayerCard from '../components/PlayerCard';
import { sendPushNotification, sendPushToMultiple } from '../utils/notifications';

const ONLINE_STALE_MS = 2 * 60 * 1000;

export default function HomeScreen({ navigation }) {
  const { user, profile } = useAuth();
  const [friends, setFriends] = useState([]);
  const [friendRequests, setFriendRequests] = useState([]); // outgoing pending
  const [incomingRequests, setIncomingRequests] = useState([]); // incoming pending
  const [invites, setInvites] = useState([]);
  const [activeSessions, setActiveSessions] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResult, setSearchResult] = useState(null);
  const [searching, setSearching] = useState(false);
  const [showInvitePicker, setShowInvitePicker] = useState(false);
  const [selectedInvites, setSelectedInvites] = useState([]);

  // OTA / build info
  const otaId = Updates.updateId ? Updates.updateId.slice(0, 8) : 'dev';
  const appVersion = Constants.expoConfig?.version || '1.0.0';

  // Set dynamic lobby title
  useEffect(() => {
    navigation.setOptions({ title: `Lobby (${otaId})` });
  }, [otaId]);

  const timestampToMillis = (ts) => {
    if (!ts) return 0;
    if (typeof ts?.toMillis === 'function') return ts.toMillis();
    if (typeof ts === 'number') return ts;
    return 0;
  };

  const isPlayerOnline = (player) => {
    const lastActiveMs = Math.max(
      timestampToMillis(player?.lastActiveAt),
      timestampToMillis(player?.lastSeen)
    );
    if (!player?.online || !lastActiveMs) return false;
    return Date.now() - lastActiveMs < ONLINE_STALE_MS;
  };

  // Listen to accepted friends (both directions)
  useEffect(() => {
    if (!user?.uid) return;
    let fromMe = [];
    let toMe = [];

    const merge = () => {
      const all = [...fromMe, ...toMe];
      const seen = new Set();
      setFriends(all.filter((p) => {
        if (seen.has(p.uid)) return false;
        seen.add(p.uid);
        return true;
      }));
    };

    const unsub1 = db.collection('friendRequests')
      .where('fromUid', '==', user.uid)
      .where('status', '==', 'accepted')
      .onSnapshot(async (snap) => {
        if (snap.empty) { fromMe = []; merge(); return; }
        const profiles = await Promise.all(
          snap.docs.map((d) => db.collection('users').doc(d.data().toUid).get())
        );
        fromMe = profiles.filter((d) => d.exists).map((d) => ({ uid: d.id, ...d.data() }));
        merge();
      });

    const unsub2 = db.collection('friendRequests')
      .where('toUid', '==', user.uid)
      .where('status', '==', 'accepted')
      .onSnapshot(async (snap) => {
        if (snap.empty) { toMe = []; merge(); return; }
        const profiles = await Promise.all(
          snap.docs.map((d) => db.collection('users').doc(d.data().fromUid).get())
        );
        toMe = profiles.filter((d) => d.exists).map((d) => ({ uid: d.id, ...d.data() }));
        merge();
      });

    return () => { unsub1(); unsub2(); };
  }, [user?.uid]);

  // Listen to outgoing pending friend requests
  useEffect(() => {
    if (!user?.uid) return;
    const unsub = db.collection('friendRequests')
      .where('fromUid', '==', user.uid)
      .where('status', '==', 'pending')
      .onSnapshot((snap) => {
        setFriendRequests(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      });
    return unsub;
  }, [user?.uid]);

  // Listen to incoming pending friend requests
  useEffect(() => {
    if (!user?.uid) return;
    const unsub = db.collection('friendRequests')
      .where('toUid', '==', user.uid)
      .where('status', '==', 'pending')
      .onSnapshot((snap) => {
        setIncomingRequests(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      });
    return unsub;
  }, [user?.uid]);

  // Listen to incoming session invites
  useEffect(() => {
    if (!user?.uid) return;
    const unsub = db.collection('invites')
      .where('toUid', '==', user.uid)
      .where('status', '==', 'pending')
      .onSnapshot((snap) => {
        setInvites(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      });
    return unsub;
  }, [user?.uid]);

  // Listen to active sessions
  useEffect(() => {
    if (!user?.uid) return;
    const unsub = db.collection('sessions')
      .where('playerUids', 'array-contains', user.uid)
      .where('status', 'in', ['waiting', 'active'])
      .onSnapshot((snap) => {
        setActiveSessions(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      });
    return unsub;
  }, [user?.uid]);

  // Friend helpers
  const getFriendStatus = (uid) => {
    if (friends.some((f) => f.uid === uid)) return 'friends';
    if (friendRequests.some((r) => r.toUid === uid)) return 'pending';
    if (incomingRequests.some((r) => r.fromUid === uid)) return 'incoming';
    return 'none';
  };

  const searchFriend = async () => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return;
    setSearching(true);
    setSearchResult(null);
    try {
      let snap = await db.collection('users').where('emailLower', '==', q).get();
      if (snap.empty) {
        snap = await db.collection('users').where('email', '==', q).get();
      }
      if (snap.empty) {
        snap = await db.collection('users').where('displayNameLower', '==', q).get();
      }
      if (snap.empty) {
        snap = await db.collection('users')
          .where('displayNameLower', '>=', q)
          .where('displayNameLower', '<=', q + '\uf8ff')
          .get();
      }
      const results = snap.docs
        .map((d) => ({ uid: d.id, ...d.data() }))
        .filter((u) => u.uid !== user.uid);
      setSearchResult(results.length > 0 ? results[0] : 'none');
    } catch (e) {
      Alert.alert('Search Error', e.message);
    }
    setSearching(false);
  };

  const sendFriendRequest = async (toUser) => {
    await db.collection('friendRequests').add({
      fromUid: user.uid,
      fromName: profile?.displayName || 'Someone',
      toUid: toUser.uid,
      status: 'pending',
      createdAt: firebase.firestore.FieldValue.serverTimestamp(),
    });
  };

  const cancelFriendRequest = async (toUid) => {
    const req = friendRequests.find((r) => r.toUid === toUid);
    if (req) await db.collection('friendRequests').doc(req.id).delete();
  };

  const acceptFriendRequest = async (fromUid) => {
    const req = incomingRequests.find((r) => r.fromUid === fromUid);
    if (req) await db.collection('friendRequests').doc(req.id).update({ status: 'accepted' });
  };

  const declineFriendRequest = async (fromUid) => {
    const req = incomingRequests.find((r) => r.fromUid === fromUid);
    if (req) await db.collection('friendRequests').doc(req.id).update({ status: 'declined' });
  };

  const acceptInvite = async (invite) => {
    await db.collection('invites').doc(invite.id).update({ status: 'accepted' });
    const sessionSnap = await db.collection('sessions').doc(invite.sessionId).get();
    if (sessionSnap.exists) {
      const d = sessionSnap.data();
      await db.collection('sessions').doc(invite.sessionId).update({
        playerUids: firebase.firestore.FieldValue.arrayUnion(user.uid),
        [`playerNames.${user.uid}`]: profile?.displayName || 'Player',
        [`playerColors.${user.uid}`]: profile?.avatarColor || '#0f3460',
        turnOrder: firebase.firestore.FieldValue.arrayUnion(user.uid),
      });
      sendPushNotification(d.hostId, '👋 Player Joined!', `${profile?.displayName || 'Someone'} joined your session!`, {
        type: 'playerJoined',
        sessionId: invite.sessionId,
      });
    }
    navigation.navigate('Session', { sessionId: invite.sessionId });
  };

  const declineInvite = async (invite) => {
    await db.collection('invites').doc(invite.id).update({ status: 'declined' });
  };

  const openInvitePicker = () => {
    // Start with nothing selected
    setSelectedInvites([]);
    setShowInvitePicker(true);
  };

  const toggleInvite = (uid) => {
    setSelectedInvites((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

  const createSession = async () => {
    setShowInvitePicker(false);
    const ts = firebase.firestore.FieldValue.serverTimestamp();

    const sessionRef = await db.collection('sessions').add({
      hostId: user.uid,
      hostName: profile?.displayName || 'Host',
      playerUids: [user.uid],
      playerNames: { [user.uid]: profile?.displayName || 'Host' },
      playerColors: { [user.uid]: profile?.avatarColor || '#e94560' },
      status: 'waiting',
      currentTurnIndex: 0,
      turnOrder: [user.uid],
      createdAt: ts,
    });

    const toInvite = friends.filter((f) => selectedInvites.includes(f.uid));

    if (toInvite.length > 0) {
      for (const f of toInvite) {
        await db.collection('invites').add({
          fromUid: user.uid,
          fromName: profile?.displayName || 'Someone',
          toUid: f.uid,
          sessionId: sessionRef.id,
          status: 'pending',
          createdAt: ts,
        });
      }
      sendPushToMultiple(
        toInvite.map((f) => f.uid),
        '🎮 Game Session Invite!',
        `${profile?.displayName || 'Someone'} invited you to pick some games!`,
        { type: 'invite', sessionId: sessionRef.id }
      );
    }

    navigation.navigate('Session', { sessionId: sessionRef.id });
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* Build badge */}
      <View style={styles.badgeRow}>
        <View style={styles.badge}>
          <Text style={styles.badgeText}>Build v{appVersion} | OTA {otaId}</Text>
        </View>
      </View>

      {/* Active Sessions */}
      {activeSessions.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Active Sessions</Text>
          {activeSessions.map((s) => (
            <TouchableOpacity
              key={s.id}
              style={styles.sessionCard}
              onPress={() => navigation.navigate('Session', { sessionId: s.id })}
            >
              <Text style={styles.sessionText}>
                {s.status === 'waiting' ? '⏳ Waiting for players' : '🎮 Game in progress'}
              </Text>
              <Text style={styles.sessionPlayers}>
                {Object.values(s.playerNames || {}).join(', ')}
              </Text>
              <Text style={styles.rejoinText}>Tap to rejoin →</Text>
            </TouchableOpacity>
          ))}
        </View>
      )}

      {/* Pending Invites */}
      {invites.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Invites</Text>
          {invites.map((inv) => (
            <View key={inv.id} style={styles.inviteCard}>
              <Text style={styles.inviteText}>🎯 {inv.fromName} invited you to play!</Text>
              <View style={styles.inviteButtons}>
                <TouchableOpacity
                  style={[styles.inviteBtn, styles.acceptBtnGreen]}
                  onPress={() => acceptInvite(inv)}
                >
                  <Text style={styles.inviteBtnText}>Join</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.inviteBtn, styles.declineBtn]}
                  onPress={() => declineInvite(inv)}
                >
                  <Text style={styles.inviteBtnText}>Pass</Text>
                </TouchableOpacity>
              </View>
            </View>
          ))}
        </View>
      )}

      {/* Incoming Friend Requests */}
      {incomingRequests.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Friend Requests</Text>
          {incomingRequests.map((req) => (
            <View key={req.id} style={styles.searchResultCard}>
              <View>
                <Text style={styles.searchResultName}>{req.fromName}</Text>
                <Text style={styles.searchResultEmail}>wants to be friends</Text>
              </View>
              <View style={styles.reqBtnRow}>
                <TouchableOpacity
                  style={[styles.statusBtn, styles.acceptBtnGreen]}
                  onPress={() => acceptFriendRequest(req.fromUid)}
                >
                  <Text style={styles.statusBtnText}>Accept</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.statusBtn, styles.declineBtn]}
                  onPress={() => declineFriendRequest(req.fromUid)}
                >
                  <Text style={styles.statusBtnText}>Decline</Text>
                </TouchableOpacity>
              </View>
            </View>
          ))}
        </View>
      )}

      {/* Add Friend */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Add Friend</Text>
        <View style={styles.searchRow}>
          <TextInput
            style={styles.searchInput}
            placeholder="Search by name or email"
            placeholderTextColor="#555"
            value={searchQuery}
            onChangeText={setSearchQuery}
            onSubmitEditing={searchFriend}
            autoCapitalize="none"
            autoCorrect={false}
          />
          <TouchableOpacity style={styles.findBtn} onPress={searchFriend}>
            <Text style={styles.findBtnText}>{searching ? '...' : 'Find'}</Text>
          </TouchableOpacity>
        </View>

        {searchResult === 'none' && (
          <Text style={styles.emptyText}>No user found.</Text>
        )}

        {searchResult && searchResult !== 'none' && (() => {
          const status = getFriendStatus(searchResult.uid);
          return (
            <View style={styles.searchResultCard}>
              <View>
                <Text style={styles.searchResultName}>
                  {searchResult.displayName || searchResult.email}
                </Text>
                <Text style={styles.searchResultEmail}>{searchResult.email}</Text>
              </View>
              {status === 'friends' ? (
                <View style={[styles.statusBtn, styles.friendsBtn]}>
                  <Text style={styles.statusBtnText}>Friends</Text>
                </View>
              ) : status === 'pending' ? (
                <TouchableOpacity
                  style={[styles.statusBtn, styles.pendingBtn]}
                  onPress={() => cancelFriendRequest(searchResult.uid)}
                >
                  <Text style={styles.statusBtnText}>Cancel</Text>
                </TouchableOpacity>
              ) : status === 'incoming' ? (
                <TouchableOpacity
                  style={[styles.statusBtn, styles.acceptBtnGreen]}
                  onPress={() => acceptFriendRequest(searchResult.uid)}
                >
                  <Text style={styles.statusBtnText}>Accept</Text>
                </TouchableOpacity>
              ) : (
                <TouchableOpacity
                  style={[styles.statusBtn, styles.addBtn]}
                  onPress={() => sendFriendRequest(searchResult)}
                >
                  <Text style={styles.statusBtnText}>Add</Text>
                </TouchableOpacity>
              )}
            </View>
          );
        })()}
      </View>

      {/* Friends */}
      <View style={[styles.section, styles.sectionPad]}>
        <Text style={styles.sectionTitle}>Friends</Text>
        {friends.length === 0 ? (
          <Text style={styles.emptyText}>No friends yet. Search above to add some!</Text>
        ) : (
          friends.map((f) => (
            <PlayerCard key={f.uid} player={{ ...f, isOnline: isPlayerOnline(f) }} />
          ))
        )}
      </View>

      {/* Start Session */}
      <TouchableOpacity style={styles.createButton} onPress={openInvitePicker}>
        <Text style={styles.createButtonText}>🎲 Start a Game Session</Text>
      </TouchableOpacity>

      {/* Invite Picker Modal */}
      <Modal visible={showInvitePicker} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <Text style={styles.modalTitle}>Invite Friends</Text>
            <Text style={styles.modalSub}>Select who to invite (optional)</Text>

            {friends.length === 0 ? (
              <Text style={styles.modalEmpty}>No friends to invite yet.</Text>
            ) : (
              friends.map((f) => {
                const online = isPlayerOnline(f);
                const selected = selectedInvites.includes(f.uid);
                return (
                  <TouchableOpacity
                    key={f.uid}
                    style={[styles.inviteRow, selected && styles.inviteRowSelected]}
                    onPress={() => toggleInvite(f.uid)}
                  >
                    <View style={styles.inviteRowLeft}>
                      <View style={[styles.onlineDot, { backgroundColor: online ? '#16c79a' : '#555' }]} />
                      <Text style={styles.inviteRowName}>{f.displayName || f.email}</Text>
                      {!online && <Text style={styles.offlineTag}> (offline)</Text>}
                    </View>
                    <View style={[styles.checkbox, selected && styles.checkboxSelected]}>
                      {selected && <Text style={styles.checkmark}>✓</Text>}
                    </View>
                  </TouchableOpacity>
                );
              })
            )}

            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.modalCancelBtn}
                onPress={() => setShowInvitePicker(false)}
              >
                <Text style={styles.modalCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.modalStartBtn} onPress={createSession}>
                <Text style={styles.modalStartText}>
                  {selectedInvites.length > 0
                    ? `Start + Invite ${selectedInvites.length}`
                    : 'Start Solo'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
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
    paddingBottom: 100,
  },
  badgeRow: {
    alignItems: 'flex-start',
    marginBottom: 16,
  },
  badge: {
    backgroundColor: '#e94560',
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  badgeText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '600',
  },
  section: {
    marginBottom: 20,
  },
  sectionPad: {
    marginBottom: 40,
  },
  sectionTitle: {
    color: '#e94560',
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 10,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  sessionCard: {
    backgroundColor: '#16213e',
    borderRadius: 12,
    padding: 16,
    marginBottom: 8,
    borderLeftWidth: 4,
    borderLeftColor: '#16c79a',
  },
  sessionText: {
    color: '#eee',
    fontSize: 16,
    fontWeight: '600',
  },
  sessionPlayers: {
    color: '#888',
    fontSize: 13,
    marginTop: 4,
  },
  rejoinText: {
    color: '#16c79a',
    fontSize: 13,
    marginTop: 6,
    fontWeight: '600',
  },
  inviteCard: {
    backgroundColor: '#16213e',
    borderRadius: 12,
    padding: 16,
    marginBottom: 8,
    borderLeftWidth: 4,
    borderLeftColor: '#e94560',
  },
  inviteText: {
    color: '#eee',
    fontSize: 16,
    marginBottom: 10,
  },
  inviteButtons: {
    flexDirection: 'row',
    gap: 10,
  },
  inviteBtn: {
    borderRadius: 8,
    paddingVertical: 8,
    paddingHorizontal: 20,
  },
  acceptBtnGreen: {
    backgroundColor: '#16c79a',
  },
  declineBtn: {
    backgroundColor: '#444',
  },
  inviteBtnText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 14,
  },
  searchRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 8,
  },
  searchInput: {
    flex: 1,
    backgroundColor: '#16213e',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    color: '#eee',
    fontSize: 15,
    borderWidth: 1,
    borderColor: '#0f3460',
  },
  findBtn: {
    backgroundColor: '#0f3460',
    borderRadius: 10,
    paddingHorizontal: 18,
    justifyContent: 'center',
    alignItems: 'center',
  },
  findBtnText: {
    color: '#eee',
    fontWeight: 'bold',
    fontSize: 15,
  },
  searchResultCard: {
    backgroundColor: '#16213e',
    borderRadius: 12,
    padding: 14,
    marginBottom: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: '#0f3460',
  },
  searchResultName: {
    color: '#eee',
    fontSize: 15,
    fontWeight: '600',
  },
  searchResultEmail: {
    color: '#888',
    fontSize: 12,
    marginTop: 2,
  },
  reqBtnRow: {
    flexDirection: 'row',
    gap: 6,
  },
  statusBtn: {
    borderRadius: 8,
    paddingVertical: 7,
    paddingHorizontal: 14,
  },
  statusBtnText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 13,
  },
  friendsBtn: {
    backgroundColor: '#16c79a',
  },
  pendingBtn: {
    backgroundColor: '#888',
  },
  addBtn: {
    backgroundColor: '#e94560',
  },
  createButton: {
    backgroundColor: '#e94560',
    borderRadius: 16,
    padding: 18,
    alignItems: 'center',
    marginTop: 8,
    elevation: 5,
    shadowColor: '#e94560',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
  },
  createButtonText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: 'bold',
  },
  emptyText: {
    color: '#666',
    fontSize: 14,
    textAlign: 'center',
    marginTop: 10,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.7)',
    justifyContent: 'flex-end',
  },
  modalBox: {
    backgroundColor: '#16213e',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 24,
    paddingBottom: 40,
  },
  modalTitle: {
    color: '#eee',
    fontSize: 20,
    fontWeight: 'bold',
    marginBottom: 4,
  },
  modalSub: {
    color: '#888',
    fontSize: 13,
    marginBottom: 18,
  },
  modalEmpty: {
    color: '#666',
    fontSize: 14,
    textAlign: 'center',
    marginVertical: 20,
  },
  inviteRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 10,
    marginBottom: 6,
    backgroundColor: '#1a1a2e',
    borderWidth: 1,
    borderColor: '#0f3460',
  },
  inviteRowSelected: {
    borderColor: '#e94560',
    backgroundColor: '#2a1a2e',
  },
  inviteRowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  onlineDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 10,
  },
  inviteRowName: {
    color: '#eee',
    fontSize: 15,
    fontWeight: '500',
  },
  offlineTag: {
    color: '#666',
    fontSize: 12,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: '#444',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxSelected: {
    backgroundColor: '#e94560',
    borderColor: '#e94560',
  },
  checkmark: {
    color: '#fff',
    fontSize: 13,
    fontWeight: 'bold',
  },
  modalActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 20,
  },
  modalCancelBtn: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#444',
  },
  modalCancelText: {
    color: '#888',
    fontSize: 15,
    fontWeight: '600',
  },
  modalStartBtn: {
    flex: 2,
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
    backgroundColor: '#e94560',
  },
  modalStartText: {
    color: '#fff',
    fontSize: 15,
    fontWeight: 'bold',
  },
});
