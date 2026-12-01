import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Switch,
  Alert,
  ScrollView,
} from 'react-native';
import Constants from 'expo-constants';
import { db } from '../config/firebase';
import { useAuth } from '../context/AuthContext';
import { registerForPushNotifications, sendPushNotification } from '../utils/notifications';

const isExpoGo = Constants.appOwnership === 'expo';

export default function SettingsScreen() {
  const { user, profile, logout } = useAuth();
  const [notifInvites, setNotifInvites] = useState(true);
  const [notifTurns, setNotifTurns] = useState(true);
  const [notifJoins, setNotifJoins] = useState(true);
  const [notifSessionEnd, setNotifSessionEnd] = useState(true);

  // Load notification preferences from Firestore
  useEffect(() => {
    if (!profile) return;
    const prefs = profile.notificationPrefs || {};
    setNotifInvites(prefs.invites !== false);
    setNotifTurns(prefs.turns !== false);
    setNotifJoins(prefs.joins !== false);
    setNotifSessionEnd(prefs.sessionEnd !== false);
  }, [profile]);

  const updateNotifPref = async (key, value) => {
    const prefs = profile?.notificationPrefs || {};
    prefs[key] = value;
    await db.collection('users').doc(user.uid).update({
      notificationPrefs: prefs,
    });
  };

  const toggleInvites = (val) => {
    setNotifInvites(val);
    updateNotifPref('invites', val);
  };

  const toggleTurns = (val) => {
    setNotifTurns(val);
    updateNotifPref('turns', val);
  };

  const toggleJoins = (val) => {
    setNotifJoins(val);
    updateNotifPref('joins', val);
  };

  const toggleSessionEnd = (val) => {
    setNotifSessionEnd(val);
    updateNotifPref('sessionEnd', val);
  };

  const handleLogout = () => {
    Alert.alert('Logout', 'Are you sure?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Logout', style: 'destructive', onPress: logout },
    ]);
  };

  const handleRefreshToken = async () => {
    try {
      const token = await registerForPushNotifications(user.uid);
      if (token) {
        Alert.alert('Token Refreshed', `Push token updated.\n\n...${token.slice(-12)}`);
      } else {
        Alert.alert('Not Available', 'Push notifications require a production build (not Expo Go).');
      }
    } catch (e) {
      Alert.alert('Error', e.message);
    }
  };

  const handleTestNotification = async () => {
    try {
      await sendPushNotification(
        user.uid,
        '🧪 Test Notification',
        'Push notifications are working on this device!',
        { type: 'test' }
      );
      Alert.alert('Sent', 'Test notification dispatched. You should receive it shortly.');
    } catch (e) {
      Alert.alert('Error', e.message);
    }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* Notifications Section */}
      <Text style={styles.sectionTitle}>Notifications</Text>
      {isExpoGo && (
        <Text style={styles.expoGoNote}>
          Push notifications are only available in production builds. These settings will apply once deployed.
        </Text>
      )}
      <View style={styles.card}>
        <View style={styles.settingRow}>
          <View style={styles.settingInfo}>
            <Text style={styles.settingLabel}>🎮 Session Invites</Text>
            <Text style={styles.settingDesc}>When someone invites you to play</Text>
          </View>
          <Switch
            value={notifInvites}
            onValueChange={toggleInvites}
            trackColor={{ false: '#333', true: '#0f3460' }}
            thumbColor={notifInvites ? '#e94560' : '#666'}
          />
        </View>

        <View style={styles.divider} />

        <View style={styles.settingRow}>
          <View style={styles.settingInfo}>
            <Text style={styles.settingLabel}>🎲 Your Turn</Text>
            <Text style={styles.settingDesc}>When it's your turn to pick</Text>
          </View>
          <Switch
            value={notifTurns}
            onValueChange={toggleTurns}
            trackColor={{ false: '#333', true: '#0f3460' }}
            thumbColor={notifTurns ? '#e94560' : '#666'}
          />
        </View>

        <View style={styles.divider} />

        <View style={styles.settingRow}>
          <View style={styles.settingInfo}>
            <Text style={styles.settingLabel}>👋 Player Joined</Text>
            <Text style={styles.settingDesc}>When someone joins your session</Text>
          </View>
          <Switch
            value={notifJoins}
            onValueChange={toggleJoins}
            trackColor={{ false: '#333', true: '#0f3460' }}
            thumbColor={notifJoins ? '#e94560' : '#666'}
          />
        </View>

        <View style={styles.divider} />

        <View style={styles.settingRow}>
          <View style={styles.settingInfo}>
            <Text style={styles.settingLabel}>🏁 Session Ended</Text>
            <Text style={styles.settingDesc}>When a session you're in ends</Text>
          </View>
          <Switch
            value={notifSessionEnd}
            onValueChange={toggleSessionEnd}
            trackColor={{ false: '#333', true: '#0f3460' }}
            thumbColor={notifSessionEnd ? '#e94560' : '#666'}
          />
        </View>
      </View>

      {/* Push Token Section */}
      {!isExpoGo && (
        <>
          <Text style={styles.sectionTitle}>Push Token</Text>
          <View style={styles.card}>
            <TouchableOpacity style={styles.actionRow} onPress={handleRefreshToken}>
              <View style={styles.settingInfo}>
                <Text style={styles.settingLabel}>🔄 Refresh Push Token</Text>
                <Text style={styles.settingDesc}>Re-register this device for notifications</Text>
              </View>
            </TouchableOpacity>
            <View style={styles.divider} />
            <TouchableOpacity style={styles.actionRow} onPress={handleTestNotification}>
              <View style={styles.settingInfo}>
                <Text style={styles.settingLabel}>🧪 Send Test Notification</Text>
                <Text style={styles.settingDesc}>Fire a test push to yourself</Text>
              </View>
            </TouchableOpacity>
          </View>
        </>
      )}

      {/* Account Section */}}
      <Text style={styles.sectionTitle}>Account</Text>
      <View style={styles.card}>
        <View style={styles.settingRow}>
          <Text style={styles.settingLabel}>📧 Email</Text>
          <Text style={styles.settingValue}>{user?.email}</Text>
        </View>
      </View>

      {/* Logout */}
      <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout}>
        <Text style={styles.logoutText}>Logout</Text>
      </TouchableOpacity>

      <Text style={styles.version}>PlayCycle v1.0.0</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#1a1a2e',
  },
  content: {
    padding: 20,
    paddingBottom: 40,
  },
  sectionTitle: {
    color: '#e94560',
    fontSize: 13,
    fontWeight: 'bold',
    textTransform: 'uppercase',
    letterSpacing: 1.5,
    marginBottom: 10,
    marginTop: 20,
  },
  expoGoNote: {
    color: '#888',
    fontSize: 12,
    marginBottom: 10,
    fontStyle: 'italic',
  },
  card: {
    backgroundColor: '#16213e',
    borderRadius: 14,
    padding: 4,
    marginBottom: 10,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  settingInfo: {
    flex: 1,
    marginRight: 12,
  },
  settingLabel: {
    color: '#eee',
    fontSize: 15,
    fontWeight: '600',
  },
  settingDesc: {
    color: '#666',
    fontSize: 12,
    marginTop: 2,
  },
  settingValue: {
    color: '#888',
    fontSize: 14,
  },
  divider: {
    height: 1,
    backgroundColor: '#0f3460',
    marginHorizontal: 16,
  },
  logoutBtn: {
    borderWidth: 1,
    borderColor: '#e94560',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 30,
  },
  logoutText: {
    color: '#e94560',
    fontSize: 16,
    fontWeight: '600',
  },
  version: {
    color: '#444',
    fontSize: 12,
    textAlign: 'center',
    marginTop: 20,
  },
});
