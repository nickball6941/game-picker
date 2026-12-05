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
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { db } from '../config/firebase';
import { useThemeContext, useThemedStyles, textStyles } from '../theme';
import { ScreenBackground, Card, GlowButton, SectionTitle } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { registerForPushNotifications, sendPushNotification } from '../utils/notifications';

const isExpoGo = Constants.appOwnership === 'expo';

export default function SettingsScreen() {
  const { user, profile, logout } = useAuth();
  const { theme, themeId, setThemeId, themes, fontsReady } = useThemeContext();
  const styles = useThemedStyles(makeStyles);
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

  const renderSwitch = (value, onChange) => (
    <Switch
      value={value}
      onValueChange={onChange}
      trackColor={{ false: theme.colors.switchTrackOff, true: theme.colors.primarySoft }}
      thumbColor={value ? theme.colors.primary : theme.colors.textMuted}
    />
  );

  const settingRow = ({ icon, label, desc, value, onChange }) => (
    <View style={styles.settingRow}>
      <View style={styles.iconWrap}>
        <Ionicons name={icon} size={18} color={theme.colors.primary} />
      </View>
      <View style={styles.settingInfo}>
        <Text style={styles.settingLabel}>{label}</Text>
        <Text style={styles.settingDesc}>{desc}</Text>
      </View>
      {renderSwitch(value, onChange)}
    </View>
  );

  return (
    <ScreenBackground>
      <ScrollView style={styles.container} contentContainerStyle={styles.content}>
        {/* Theme picker */}
        <SectionTitle title="Theme" icon="color-palette-outline" />
        <View style={styles.themeRow}>
          {themes.map((th) => {
            const selected = th.id === themeId;
            return (
              <TouchableOpacity
                key={th.id}
                activeOpacity={0.85}
                onPress={() => setThemeId(th.id)}
                style={[
                  styles.themeCard,
                  { backgroundColor: th.colors.bg, borderColor: selected ? theme.colors.primary : theme.colors.border },
                  selected && theme.effects.glow ? theme.shadows.glow(theme.colors.primary, 0.5) : null,
                ]}
              >
                <LinearGradient
                  colors={th.gradients.primary}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={[styles.themeSwatch, { borderRadius: th.radii.sm }]}
                />
                <View style={styles.themeDots}>
                  <View style={[styles.themeDot, { backgroundColor: th.colors.primary }]} />
                  <View style={[styles.themeDot, { backgroundColor: th.colors.secondary }]} />
                  <View style={[styles.themeDot, { backgroundColor: th.colors.surfaceAlt }]} />
                </View>
                <Text style={[styles.themeName, { color: th.colors.text, fontFamily: th.fonts.heading ? (fontsReady ? th.fonts.heading : undefined) : undefined }]}>
                  {th.name}
                </Text>
                <Text style={[styles.themeDesc, { color: th.colors.textSecondary }]} numberOfLines={2}>
                  {th.description}
                </Text>
                {selected && (
                  <View style={[styles.themeCheck, { backgroundColor: theme.colors.primary }]}>
                    <Ionicons name="checkmark" size={14} color={theme.colors.textOnPrimary} />
                  </View>
                )}
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Notifications Section */}
        <SectionTitle title="Notifications" icon="notifications-outline" />
        {isExpoGo && (
          <Text style={styles.expoGoNote}>
            Push notifications are only available in production builds. These settings will apply once deployed.
          </Text>
        )}
        <Card padded={false}>
          {settingRow({ icon: "mail-unread-outline", label: "Session Invites", desc: "When someone invites you to play", value: notifInvites, onChange: toggleInvites })}
          <View style={styles.divider} />
          {settingRow({ icon: "dice-outline", label: "Your Turn", desc: "When it's your turn to pick", value: notifTurns, onChange: toggleTurns })}
          <View style={styles.divider} />
          {settingRow({ icon: "person-add-outline", label: "Player Joined", desc: "When someone joins your session", value: notifJoins, onChange: toggleJoins })}
          <View style={styles.divider} />
          {settingRow({ icon: "flag-outline", label: "Session Ended", desc: "When a session you're in ends", value: notifSessionEnd, onChange: toggleSessionEnd })}
        </Card>

        {/* Push Token Section */}
        {!isExpoGo && (
          <>
            <SectionTitle title="Push Token" icon="radio-outline" />
            <Card padded={false}>
              <TouchableOpacity style={styles.settingRow} onPress={handleRefreshToken}>
                <View style={styles.iconWrap}>
                  <Ionicons name="refresh" size={18} color={theme.colors.primary} />
                </View>
                <View style={styles.settingInfo}>
                  <Text style={styles.settingLabel}>Refresh Push Token</Text>
                  <Text style={styles.settingDesc}>Re-register this device for notifications</Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={theme.colors.textMuted} />
              </TouchableOpacity>
              <View style={styles.divider} />
              <TouchableOpacity style={styles.settingRow} onPress={handleTestNotification}>
                <View style={styles.iconWrap}>
                  <Ionicons name="flask-outline" size={18} color={theme.colors.primary} />
                </View>
                <View style={styles.settingInfo}>
                  <Text style={styles.settingLabel}>Send Test Notification</Text>
                  <Text style={styles.settingDesc}>Fire a test push to yourself</Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={theme.colors.textMuted} />
              </TouchableOpacity>
            </Card>
          </>
        )}

        {/* Account Section */}
        <SectionTitle title="Account" icon="person-outline" />
        <Card padded={false}>
          <View style={styles.settingRow}>
            <View style={styles.iconWrap}>
              <Ionicons name="at" size={18} color={theme.colors.primary} />
            </View>
            <Text style={[styles.settingLabel, { flex: 1 }]}>Email</Text>
            <Text style={styles.settingValue} numberOfLines={1}>{user?.email}</Text>
          </View>
        </Card>

        {/* Logout */}
        <GlowButton title="Logout" icon="log-out-outline" variant="outlineDanger" onPress={handleLogout} style={{ marginTop: 24 }} />

        <Text style={styles.version}>PlayCycle v{Constants.expoConfig?.version || '1.0.0'}</Text>
      </ScrollView>
    </ScreenBackground>
  );
}

const makeStyles = (t) => {
  const ts = textStyles(t);
  return StyleSheet.create({
    container: { flex: 1 },
    content: { padding: t.spacing.xl, paddingBottom: t.spacing.xxxl },
    expoGoNote: { ...ts.tiny, marginBottom: 10, fontStyle: 'italic' },
    themeRow: { flexDirection: 'row', gap: t.spacing.md, marginBottom: t.spacing.lg },
    themeCard: { flex: 1, borderRadius: t.radii.md, borderWidth: 2, padding: t.spacing.md, minHeight: 150 },
    themeSwatch: { height: 44, marginBottom: 10 },
    themeDots: { flexDirection: 'row', gap: 6, marginBottom: 10 },
    themeDot: { width: 14, height: 14, borderRadius: 7 },
    themeName: { fontSize: 14, marginBottom: 4, fontWeight: t.fonts.heading ? undefined : '700' },
    themeDesc: { fontSize: 11, lineHeight: 15 },
    themeCheck: { position: 'absolute', top: 8, right: 8, width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
    settingRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 14, paddingHorizontal: 14 },
    iconWrap: {
      width: 34,
      height: 34,
      borderRadius: t.radii.sm,
      backgroundColor: t.colors.primarySoft,
      alignItems: 'center',
      justifyContent: 'center',
      marginRight: 12,
    },
    settingInfo: { flex: 1, marginRight: 12 },
    settingLabel: { ...ts.bodySemi },
    settingDesc: { ...ts.tiny, marginTop: 2 },
    settingValue: { ...ts.small, maxWidth: '55%' },
    divider: { height: StyleSheet.hairlineWidth, backgroundColor: t.colors.border, marginHorizontal: 14 },
    version: { ...ts.tiny, textAlign: 'center', marginTop: 20 },
  });
};
