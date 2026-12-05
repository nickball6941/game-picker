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
import { Ionicons } from '@expo/vector-icons';
import PlayerCard from '../components/PlayerCard';
import { AVATAR_COLORS, useTheme, useThemedStyles, textStyles } from '../theme';
import { ScreenBackground, Card, GlowButton, SectionTitle, Avatar } from '../components/ui';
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
  const theme = useTheme();
  const styles = useThemedStyles(makeStyles);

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
        [`playerColors.${user.uid}`]: profile?.avatarColor || AVATAR_COLORS[1],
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
      playerColors: { [user.uid]: profile?.avatarColor || AVATAR_COLORS[0] },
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
    <ScreenBackground>
      <ScrollView style={styles.container} contentContainerStyle={styles.content}>
        {/* Hero */}
        <View style={styles.hero}>
          <View style={{ flex: 1 }}>
            <Text style={styles.heroHello}>Ready to play,</Text>
            <Text style={styles.heroName} numberOfLines={1}>{profile?.displayName || 'Player'}</Text>
          </View>
          <Avatar profile={profile} size={52} ring ringColor={theme.colors.secondary} />
        </View>
        <View style={styles.badgeRow}>
          <View style={styles.badge}>
            <Ionicons name="hardware-chip-outline" size={12} color={theme.colors.primary} />
            <Text style={styles.badgeText}>Build v{appVersion} | OTA {otaId}</Text>
          </View>
        </View>

        {/* Start Session */}
        <GlowButton
          title="Start a Game Session"
          icon="dice"
          size="lg"
          onPress={openInvitePicker}
          style={{ marginBottom: theme.spacing.xl }}
        />

        {/* Active Sessions */}
        {activeSessions.length > 0 && (
          <View style={styles.section}>
            <SectionTitle title="Active Sessions" icon="pulse" color={theme.colors.success} />
            {activeSessions.map((s) => (
              <Card
                key={s.id}
                accent={s.status === 'waiting' ? theme.colors.warning : theme.colors.success}
                art={s.pickedGameThumbnail}
                onPress={() => navigation.navigate('Session', { sessionId: s.id })}
              >
                <View style={styles.sessionRow}>
                  <Ionicons
                    name={s.status === 'waiting' ? 'hourglass-outline' : 'game-controller'}
                    size={22}
                    color={s.status === 'waiting' ? theme.colors.warning : theme.colors.success}
                  />
                  <Text style={styles.sessionText}>
                    {s.status === 'waiting' ? 'Waiting for players' : 'Game in progress'}
                  </Text>
                </View>
                {s.pickedGameTitle ? (
                  <Text style={styles.sessionLastPick} numberOfLines={1}>Last pick: {s.pickedGameTitle}</Text>
                ) : null}
                <View style={styles.sessionFooter}>
                  <View style={styles.avatarStack}>
                    {(s.playerUids || []).slice(0, 5).map((uid, i) => (
                      <Avatar
                        key={uid}
                        name={s.playerNames?.[uid]}
                        color={s.playerColors?.[uid]}
                        size={28}
                        style={{ marginLeft: i === 0 ? 0 : -8 }}
                      />
                    ))}
                    <Text style={styles.sessionPlayers} numberOfLines={1}>
                      {Object.values(s.playerNames || {}).join(', ')}
                    </Text>
                  </View>
                  <View style={styles.rejoin}>
                    <Text style={styles.rejoinText}>Rejoin</Text>
                    <Ionicons name="arrow-forward" size={14} color={theme.colors.primary} />
                  </View>
                </View>
              </Card>
            ))}
          </View>
        )}

        {/* Pending Invites */}
        {invites.length > 0 && (
          <View style={styles.section}>
            <SectionTitle title="Invites" icon="mail-unread" color={theme.colors.secondary} />
            {invites.map((inv) => (
              <Card key={inv.id} accent={theme.colors.secondary}>
                <View style={styles.sessionRow}>
                  <Ionicons name="game-controller-outline" size={20} color={theme.colors.secondary} />
                  <Text style={styles.inviteText}>{inv.fromName} invited you to play!</Text>
                </View>
                <View style={styles.inviteButtons}>
                  <GlowButton title="Join" icon="enter-outline" size="sm" variant="success" onPress={() => acceptInvite(inv)} />
                  <GlowButton title="Pass" size="sm" variant="ghost" onPress={() => declineInvite(inv)} />
                </View>
              </Card>
            ))}
          </View>
        )}

        {/* Incoming Friend Requests */}
        {incomingRequests.length > 0 && (
          <View style={styles.section}>
            <SectionTitle title="Friend Requests" icon="person-add" />
            {incomingRequests.map((req) => (
              <Card key={req.id}>
                <View style={styles.resultRow}>
                  <Avatar name={req.fromName} size={38} />
                  <View style={styles.resultInfo}>
                    <Text style={styles.searchResultName}>{req.fromName}</Text>
                    <Text style={styles.searchResultEmail}>wants to be friends</Text>
                  </View>
                  <View style={styles.reqBtnRow}>
                    <GlowButton icon="checkmark" size="sm" variant="success" onPress={() => acceptFriendRequest(req.fromUid)} />
                    <GlowButton icon="close" size="sm" variant="ghost" onPress={() => declineFriendRequest(req.fromUid)} />
                  </View>
                </View>
              </Card>
            ))}
          </View>
        )}

        {/* Add Friend */}
        <View style={styles.section}>
          <SectionTitle title="Add Friend" icon="search" />
          <View style={styles.searchRow}>
            <View style={styles.searchInputWrap}>
              <Ionicons name="search" size={16} color={theme.colors.textMuted} />
              <TextInput
                style={styles.searchInput}
                placeholder="Search by name or email"
                placeholderTextColor={theme.colors.textMuted}
                value={searchQuery}
                onChangeText={setSearchQuery}
                onSubmitEditing={searchFriend}
                autoCapitalize="none"
                autoCorrect={false}
              />
            </View>
            <GlowButton title="Find" size="md" variant="secondary" onPress={searchFriend} loading={searching} />
          </View>

          {searchResult === 'none' && (
            <Text style={styles.emptyText}>No user found.</Text>
          )}

          {searchResult && searchResult !== 'none' && (() => {
            const status = getFriendStatus(searchResult.uid);
            return (
              <Card>
                <View style={styles.resultRow}>
                  <Avatar profile={searchResult} size={38} />
                  <View style={styles.resultInfo}>
                    <Text style={styles.searchResultName} numberOfLines={1}>
                      {searchResult.displayName || searchResult.email}
                    </Text>
                    <Text style={styles.searchResultEmail} numberOfLines={1}>{searchResult.email}</Text>
                  </View>
                  {status === 'friends' ? (
                    <View style={styles.friendsTag}>
                      <Ionicons name="people" size={14} color={theme.colors.success} />
                      <Text style={styles.friendsTagText}>Friends</Text>
                    </View>
                  ) : status === 'pending' ? (
                    <GlowButton title="Cancel" size="sm" variant="ghost" onPress={() => cancelFriendRequest(searchResult.uid)} />
                  ) : status === 'incoming' ? (
                    <GlowButton title="Accept" size="sm" variant="success" onPress={() => acceptFriendRequest(searchResult.uid)} />
                  ) : (
                    <GlowButton title="Add" icon="person-add" size="sm" variant="primary" onPress={() => sendFriendRequest(searchResult)} />
                  )}
                </View>
              </Card>
            );
          })()}
        </View>

        {/* Friends */}
        <View style={[styles.section, styles.sectionPad]}>
          <SectionTitle title={`Friends${friends.length ? ` · ${friends.length}` : ''}`} icon="people" />
          {friends.length === 0 ? (
            <Text style={styles.emptyText}>No friends yet. Search above to add some!</Text>
          ) : (
            friends.map((f) => (
              <PlayerCard key={f.uid} player={{ ...f, isOnline: isPlayerOnline(f) }} />
            ))
          )}
        </View>

        {/* Invite Picker Modal */}
        <Modal visible={showInvitePicker} transparent animationType="slide">
          <View style={styles.modalOverlay}>
            <View style={styles.modalBox}>
              <View style={styles.modalHandle} />
              <Text style={styles.modalTitle}>Invite Friends</Text>
              <Text style={styles.modalSub}>Select who to invite (optional)</Text>

              {friends.length === 0 ? (
                <Text style={styles.modalEmpty}>No friends to invite yet.</Text>
              ) : (
                <ScrollView style={{ maxHeight: 360 }}>
                  {friends.map((f) => {
                    const online = isPlayerOnline(f);
                    const selected = selectedInvites.includes(f.uid);
                    return (
                      <TouchableOpacity
                        key={f.uid}
                        style={[styles.inviteRow, selected && styles.inviteRowSelected]}
                        onPress={() => toggleInvite(f.uid)}
                      >
                        <View style={styles.inviteRowLeft}>
                          <View>
                            <Avatar profile={f} size={34} />
                            <View style={[styles.onlineDot, { backgroundColor: online ? theme.colors.online : theme.colors.offline }]} />
                          </View>
                          <Text style={styles.inviteRowName} numberOfLines={1}>{f.displayName || f.email}</Text>
                          {!online && <Text style={styles.offlineTag}> (offline)</Text>}
                        </View>
                        <View style={[styles.checkbox, selected && styles.checkboxSelected]}>
                          {selected && <Ionicons name="checkmark" size={15} color={theme.colors.textOnPrimary} />}
                        </View>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              )}

              <View style={styles.modalActions}>
                <GlowButton title="Cancel" variant="ghost" onPress={() => setShowInvitePicker(false)} style={{ flex: 1 }} />
                <GlowButton
                  title={selectedInvites.length > 0 ? `Start + Invite ${selectedInvites.length}` : 'Start Solo'}
                  icon="rocket"
                  onPress={createSession}
                  style={{ flex: 2 }}
                />
              </View>
            </View>
          </View>
        </Modal>
      </ScrollView>
    </ScreenBackground>
  );
}

const makeStyles = (t) => {
  const ts = textStyles(t);
  return StyleSheet.create({
    container: { flex: 1 },
    content: { padding: t.spacing.lg, paddingBottom: 100 },
    hero: { flexDirection: 'row', alignItems: 'center', marginBottom: t.spacing.sm, marginTop: t.spacing.xs },
    heroHello: { ...ts.small, color: t.colors.textSecondary },
    heroName: { ...ts.display, fontSize: t.type.display.size - 2 },
    badgeRow: { alignItems: 'flex-start', marginBottom: t.spacing.lg },
    badge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      backgroundColor: t.colors.primarySoft,
      borderRadius: t.radii.pill,
      paddingHorizontal: 12,
      paddingVertical: 5,
      borderWidth: 1,
      borderColor: t.effects.glow ? t.colors.primary : t.colors.border,
    },
    badgeText: { ...ts.tiny, color: t.colors.primary },
    section: { marginBottom: t.spacing.xl },
    sectionPad: { marginBottom: t.spacing.xxxl },
    sessionRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    sessionText: { ...ts.bodyBold, flex: 1 },
    sessionLastPick: { ...ts.small, marginTop: 6 },
    sessionFooter: { flexDirection: 'row', alignItems: 'center', marginTop: 12 },
    avatarStack: { flexDirection: 'row', alignItems: 'center', flex: 1 },
    sessionPlayers: { ...ts.tiny, color: t.colors.textSecondary, marginLeft: 8, flex: 1 },
    rejoin: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    rejoinText: { ...ts.smallSemi, color: t.colors.primary },
    inviteText: { ...ts.bodySemi, flex: 1 },
    inviteButtons: { flexDirection: 'row', gap: 10, marginTop: 12 },
    searchRow: { flexDirection: 'row', gap: 8, marginBottom: 10, alignItems: 'center' },
    searchInputWrap: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: t.colors.surface,
      borderRadius: t.radii.sm,
      paddingHorizontal: 12,
      borderWidth: 1,
      borderColor: t.colors.border,
    },
    searchInput: { ...ts.body, flex: 1, paddingVertical: 11, paddingHorizontal: 8 },
    resultRow: { flexDirection: 'row', alignItems: 'center' },
    resultInfo: { flex: 1, marginHorizontal: 12 },
    searchResultName: { ...ts.bodyBold },
    searchResultEmail: { ...ts.tiny, marginTop: 2 },
    reqBtnRow: { flexDirection: 'row', gap: 6 },
    friendsTag: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: t.radii.pill,
      backgroundColor: t.colors.successSoft,
    },
    friendsTagText: { ...ts.smallSemi, color: t.colors.success },
    emptyText: { ...ts.small, color: t.colors.textMuted, textAlign: 'center', marginTop: 10 },
    modalOverlay: { flex: 1, backgroundColor: t.colors.overlay, justifyContent: 'flex-end' },
    modalBox: {
      backgroundColor: t.colors.surface,
      borderTopLeftRadius: t.radii.xl,
      borderTopRightRadius: t.radii.xl,
      borderTopWidth: t.effects.cardBorderWidth,
      borderColor: t.effects.glow ? t.colors.primary : t.colors.border,
      padding: t.spacing.xl,
      paddingBottom: t.spacing.xxxl,
    },
    modalHandle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: t.colors.borderStrong, marginBottom: 14 },
    modalTitle: { ...ts.title, marginBottom: 4 },
    modalSub: { ...ts.small, marginBottom: 18 },
    modalEmpty: { ...ts.small, color: t.colors.textMuted, textAlign: 'center', marginVertical: 20 },
    inviteRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingVertical: 10,
      paddingHorizontal: 12,
      borderRadius: t.radii.sm,
      marginBottom: 8,
      backgroundColor: t.colors.bgAlt,
      borderWidth: 1,
      borderColor: t.colors.border,
    },
    inviteRowSelected: { borderColor: t.colors.primary, backgroundColor: t.colors.primarySoft },
    inviteRowLeft: { flexDirection: 'row', alignItems: 'center', flex: 1 },
    onlineDot: {
      position: 'absolute',
      right: -1,
      bottom: -1,
      width: 11,
      height: 11,
      borderRadius: 6,
      borderWidth: 2,
      borderColor: t.colors.bgAlt,
    },
    inviteRowName: { ...ts.bodySemi, marginLeft: 12, flexShrink: 1 },
    offlineTag: { ...ts.tiny },
    checkbox: {
      width: 24,
      height: 24,
      borderRadius: t.radii.xs,
      borderWidth: 2,
      borderColor: t.colors.borderStrong,
      alignItems: 'center',
      justifyContent: 'center',
    },
    checkboxSelected: { backgroundColor: t.colors.primary, borderColor: t.colors.primary },
    modalActions: { flexDirection: 'row', gap: 10, marginTop: 20 },
  });
};
