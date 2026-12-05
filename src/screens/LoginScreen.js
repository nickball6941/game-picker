import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  Alert,
} from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { auth, db, firebase } from '../config/firebase';
import { AVATAR_COLORS, useTheme, useThemedStyles, textStyles } from '../theme';
import { ScreenBackground, GlowButton } from '../components/ui';


export default function LoginScreen() {
  const [isRegister, setIsRegister] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [loading, setLoading] = useState(false);
  const theme = useTheme();
  const styles = useThemedStyles(makeStyles);

  const handleSubmit = async () => {
    if (!email.trim() || !password.trim()) {
      Alert.alert('Error', 'Email and password are required');
      return;
    }

    setLoading(true);
    try {
      if (isRegister) {
        if (!displayName.trim()) {
          Alert.alert('Error', 'Display name is required');
          setLoading(false);
          return;
        }
        const cred = await auth.createUserWithEmailAndPassword(email.trim(), password);
        // Create user profile
        await db.collection('users').doc(cred.user.uid).set({
          displayName: displayName.trim(),
          displayNameLower: displayName.trim().toLowerCase(),
          email: email.trim(),
          emailLower: email.trim().toLowerCase(),
          avatarColor: AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)],
          online: true,
          lastSeen: firebase.firestore.FieldValue.serverTimestamp(),
          createdAt: firebase.firestore.FieldValue.serverTimestamp(),
        });
      } else {
        await auth.signInWithEmailAndPassword(email.trim(), password);
      }
    } catch (err) {
      Alert.alert('Error', err.message);
    }
    setLoading(false);
  };

  return (
    <ScreenBackground>
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <View style={styles.inner}>
          <View style={styles.logoWrap}>
            <MaterialCommunityIcons name="controller-classic" size={64} color={theme.colors.primary} />
          </View>
          <Text style={styles.title}>PlayCycle</Text>
          <Text style={styles.subtitle}>
            {isRegister ? 'Create your account' : 'Welcome back, player'}
          </Text>

          {isRegister && (
            <View style={styles.inputRow}>
              <Ionicons name="person-outline" size={18} color={theme.colors.textMuted} />
              <TextInput
                style={styles.input}
                placeholder="Display Name"
                placeholderTextColor={theme.colors.textMuted}
                value={displayName}
                onChangeText={setDisplayName}
                autoCapitalize="words"
              />
            </View>
          )}

          <View style={styles.inputRow}>
            <Ionicons name="mail-outline" size={18} color={theme.colors.textMuted} />
            <TextInput
              style={styles.input}
              placeholder="Email"
              placeholderTextColor={theme.colors.textMuted}
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
            />
          </View>

          <View style={styles.inputRow}>
            <Ionicons name="lock-closed-outline" size={18} color={theme.colors.textMuted} />
            <TextInput
              style={styles.input}
              placeholder="Password"
              placeholderTextColor={theme.colors.textMuted}
              value={password}
              onChangeText={setPassword}
              secureTextEntry
            />
          </View>

          <GlowButton
            title={isRegister ? 'Sign Up' : 'Sign In'}
            icon={isRegister ? 'person-add' : 'log-in-outline'}
            onPress={handleSubmit}
            loading={loading}
            disabled={loading}
            size="lg"
            style={{ marginTop: 8 }}
          />

          <TouchableOpacity onPress={() => setIsRegister(!isRegister)}>
            <Text style={styles.switchText}>
              {isRegister
                ? 'Already have an account? Sign In'
                : "Don't have an account? Sign Up"}
            </Text>
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </ScreenBackground>
  );
}

const makeStyles = (t) => {
  const ts = textStyles(t);
  return StyleSheet.create({
    container: { flex: 1 },
    inner: { flex: 1, justifyContent: 'center', paddingHorizontal: 30 },
    logoWrap: {
      alignSelf: 'center',
      width: 112,
      height: 112,
      borderRadius: t.radii.xl,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: t.colors.surface,
      borderWidth: t.effects.cardBorderWidth,
      borderColor: t.effects.glow ? t.colors.primary : t.colors.border,
      marginBottom: 18,
      ...(t.effects.glow ? t.shadows.primaryGlow : t.shadows.card),
    },
    title: { ...ts.display, textAlign: 'center', fontSize: t.type.display.size + 4, marginBottom: 6 },
    subtitle: { ...ts.body, color: t.colors.textSecondary, textAlign: 'center', marginBottom: 30 },
    inputRow: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: t.colors.surface,
      borderRadius: t.radii.sm,
      paddingHorizontal: 14,
      marginBottom: 12,
      borderWidth: 1,
      borderColor: t.colors.border,
    },
    input: { ...ts.body, flex: 1, paddingVertical: 14, paddingHorizontal: 10, color: t.colors.text },
    switchText: { ...ts.smallSemi, color: t.colors.primary, textAlign: 'center', marginTop: 22 },
  });
};
