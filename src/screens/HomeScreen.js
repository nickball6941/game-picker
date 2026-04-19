import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  Alert,
} from 'react-native';
import { db, firebase } from '../config/firebase';
import { useAuth } from '../context/AuthContext';
import PlayerCard from '../components/PlayerCard';
import { sendPushNotification, sendPushToMultiple } from '../utils/notifications';

export default function HomeScreen({ navigation }) {
  const { user, profile } = useAuth();
  const [players, setPlayers] = useState([]);
  const [invites, setInvites] = useState([]);
  const [activeSessions, setActiveSessions] = useState([]);

  // Listen to all users (it's only 3 people)
  useEffect(() => {
    const unsub = db.collection('users').onSnapshot((snap) => {
      const list = snap.docs
        .map((d) => ({ uid: d.id, ...d.data() }))
        .filter((p) => p.uid !== user.uid);
      setPlayers(list);
    });
    return unsub;
  }, [user.uid]);

  // Listen to incoming invites
  useEffect(() => {
    const unsub = db.collection('invites')
      .where('toUid', '==', user.uid)
      .where('status', '==', 'pending')
      .onSnapshot((snap) => {
        setInvites(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      });
    return unsub;
  }, [user.uid]);

  // Listen to active sessions the user is part of
  useEffect(() => {
    const unsub = db.collection('sessions')
      .where('playerUids', 'array-contains', user.uid)
      .where('status', 'in', ['waiting', 'active'])
      .onSnapshot((snap) => {
        setActiveSessions(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      });
    return unsub;
  }, [user.uid]);

  const createSession = async () => {
    const onlinePlayers = players.filter((p) => p.online);

    const ts = firebase.firestore.FieldValue.serverTimestamp();

    // Create a session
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

    if (onlinePlayers.length > 0) {
      // Send invites to all online players
      for (const p of onlinePlayers) {
        await db.collection('invites').add({
          fromUid: user.uid,
          fromName: profile?.displayName || 'Someone',
          toUid: p.uid,
          sessionId: sessionRef.id,
          status: 'pending',
          createdAt: ts,
        });
      }
      // Send push notifications for invites
      const playerName = profile?.displayName || 'Someone';
      sendPushToMultiple(
        onlinePlayers.map((p) => p.uid),
        '🎮 Game Session Invite!',
        `${playerName} invited you to pick some games!`,
        { type: 'invite', sessionId: sessionRef.id }
      );
      Alert.alert('Invites Sent', `Invited ${onlinePlayers.length} player(s). Waiting in lobby...`);
    }

    navigation.navigate('Session', { sessionId: sessionRef.id });
  };

  const acceptInvite = async (invite) => {
    await db.collection('invites').doc(invite.id).update({ status: 'accepted' });

    const sessionSnap = await db.collection('sessions').doc(invite.sessionId).get();

    if (sessionSnap.exists) {
      const sessionData = sessionSnap.data();
      const updatedUids = [...sessionData.playerUids, user.uid];
      const updatedNames = {
        ...sessionData.playerNames,
        [user.uid]: profile?.displayName || 'Player',
      };
      const updatedColors = {
        ...sessionData.playerColors,
        [user.uid]: profile?.avatarColor || '#0f3460',
      };
      const updatedTurnOrder = [...sessionData.turnOrder, user.uid];

      await db.collection('sessions').doc(invite.sessionId).update({
        playerUids: updatedUids,
        playerNames: updatedNames,
        playerColors: updatedColors,
        turnOrder: updatedTurnOrder,
      });
    }

    navigation.navigate('Session', { sessionId: invite.sessionId });

    // Notify host that someone joined
    if (sessionSnap.exists) {
      const hostId = sessionSnap.data().hostId;
      const playerName = profile?.displayName || 'Someone';
      sendPushNotification(
        hostId,
        '👋 Player Joined!',
        `${playerName} joined your session!`,
        { type: 'playerJoined', sessionId: invite.sessionId }
      );
    }
  };

  const declineInvite = async (invite) => {
    await db.collection('invites').doc(invite.id).update({ status: 'declined' });
  };

  const rejoinSession = (session) => {
    navigation.navigate('Session', { sessionId: session.id });
  };

  return (
    <View style={styles.container}>
      {/* Active Sessions */}
      {activeSessions.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Active Sessions</Text>
          {activeSessions.map((s) => (
            <TouchableOpacity
              key={s.id}
              style={styles.sessionCard}
              onPress={() => rejoinSession(s)}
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
              <Text style={styles.inviteText}>
                🎯 {inv.fromName} invited you to play!
              </Text>
              <View style={styles.inviteButtons}>
                <TouchableOpacity
                  style={[styles.inviteBtn, styles.acceptBtn]}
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

      {/* Players */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Players</Text>
        <FlatList
          data={players}
          keyExtractor={(item) => item.uid}
          renderItem={({ item }) => <PlayerCard player={item} />}
          ListEmptyComponent={
            <Text style={styles.emptyText}>No other players registered yet.</Text>
          }
        />
      </View>

      {/* Create Session Button */}
      <TouchableOpacity style={styles.createButton} onPress={createSession}>
        <Text style={styles.createButtonText}>🎲 Start a Game Session</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#1a1a2e',
    padding: 16,
  },
  section: {
    marginBottom: 20,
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
  acceptBtn: {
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
  createButton: {
    backgroundColor: '#e94560',
    borderRadius: 16,
    padding: 18,
    alignItems: 'center',
    position: 'absolute',
    bottom: 20,
    left: 16,
    right: 16,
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
    marginTop: 20,
  },
});
