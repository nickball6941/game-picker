import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Alert,
  ScrollView,
  Modal,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import { Ionicons } from '@expo/vector-icons';
import { db } from '../config/firebase';
import { AVATAR_COLORS, useTheme, useThemedStyles, textStyles } from '../theme';
import { ScreenBackground, Card, GlowButton, SectionTitle, Avatar } from '../components/ui';
import { useAuth } from '../context/AuthContext';


const PRESET_AVATARS = [
  { id: 'gamer', emoji: '🎮' },
  { id: 'controller', emoji: '🕹️' },
  { id: 'dice', emoji: '🎲' },
  { id: 'trophy', emoji: '🏆' },
  { id: 'fire', emoji: '🔥' },
  { id: 'robot', emoji: '🤖' },
  { id: 'alien', emoji: '👾' },
  { id: 'ghost', emoji: '👻' },
  { id: 'skull', emoji: '💀' },
  { id: 'wizard', emoji: '🧙' },
  { id: 'ninja', emoji: '🥷' },
  { id: 'astronaut', emoji: '🧑‍🚀' },
  { id: 'dragon', emoji: '🐉' },
  { id: 'sword', emoji: '⚔️' },
  { id: 'crown', emoji: '👑' },
  { id: 'gem', emoji: '💎' },
  { id: 'rocket', emoji: '🚀' },
  { id: 'lightning', emoji: '⚡' },
];

export default function ProfileScreen() {
  const { user, profile } = useAuth();
  const [editing, setEditing] = useState(false);
  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [showAvatarModal, setShowAvatarModal] = useState(false);
  const [uploading, setUploading] = useState(false);
  const theme = useTheme();
  const styles = useThemedStyles(makeStyles);

  const saveName = async () => {
    if (!displayName.trim()) {
      Alert.alert('Error', 'Name cannot be empty');
      return;
    }
    await db.collection('users').doc(user.uid).update({
      displayName: displayName.trim(),
      displayNameLower: displayName.trim().toLowerCase(),
    });
    setEditing(false);
  };

  const changeColor = async (color) => {
    await db.collection('users').doc(user.uid).update({ avatarColor: color });
  };

  const selectPresetAvatar = async (preset) => {
    await db.collection('users').doc(user.uid).update({
      avatarType: 'preset',
      avatarPreset: preset.emoji,
      avatarImage: null,
    });
    setShowAvatarModal(false);
  };

  const pickCustomPhoto = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permission needed', 'Please allow access to your photo library.');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.7,
    });

    if (result.canceled) return;

    setUploading(true);
    try {
      // Resize to small avatar size
      const manipulated = await manipulateAsync(
        result.assets[0].uri,
        [{ resize: { width: 150, height: 150 } }],
        { format: SaveFormat.JPEG, base64: true, compress: 0.6 }
      );

      const base64Image = `data:image/jpeg;base64,${manipulated.base64}`;

      await db.collection('users').doc(user.uid).update({
        avatarType: 'custom',
        avatarImage: base64Image,
        avatarPreset: null,
      });
      setShowAvatarModal(false);
    } catch (e) {
      Alert.alert('Error', 'Failed to upload image');
    }
    setUploading(false);
  };

  const resetToDefault = async () => {
    await db.collection('users').doc(user.uid).update({
      avatarType: 'default',
      avatarImage: null,
      avatarPreset: null,
    });
    setShowAvatarModal(false);
  };

  return (
    <ScreenBackground>
      <ScrollView style={styles.scrollContainer} contentContainerStyle={styles.content}>
        {/* Avatar */}
        <TouchableOpacity onPress={() => setShowAvatarModal(true)} style={styles.avatarTouch}>
          <Avatar profile={profile} size={110} ring ringColor={theme.colors.primary} />
          <View style={styles.editBadge}>
            <Ionicons name="camera" size={16} color={theme.colors.textOnPrimary} />
          </View>
        </TouchableOpacity>
        <Text style={styles.changeAvatarHint}>Tap to change</Text>

        {/* Name */}
        {editing ? (
          <View style={styles.editRow}>
            <TextInput
              style={styles.nameInput}
              value={displayName}
              onChangeText={setDisplayName}
              autoFocus
              placeholderTextColor={theme.colors.textMuted}
            />
            <GlowButton title="Save" icon="checkmark" variant="success" size="md" onPress={saveName} />
          </View>
        ) : (
          <TouchableOpacity onPress={() => setEditing(true)} style={styles.nameTouch}>
            <Text style={styles.displayName}>{profile?.displayName || 'Unknown'}</Text>
            <Ionicons name="pencil" size={16} color={theme.colors.textMuted} style={{ marginLeft: 8 }} />
          </TouchableOpacity>
        )}

        <Text style={styles.email}>{user?.email}</Text>

        {/* Color Picker */}
        <Card style={styles.colorCard}>
          <SectionTitle title="Avatar Background" icon="color-fill-outline" style={{ marginTop: 0 }} />
          <View style={styles.colorRow}>
            {AVATAR_COLORS.map((color) => {
              const selected = profile?.avatarColor === color;
              return (
                <TouchableOpacity
                  key={color}
                  style={[
                    styles.colorDot,
                    { backgroundColor: color },
                    selected && styles.colorDotSelected,
                    selected && theme.effects.glow ? theme.shadows.glow(color, 0.7) : null,
                  ]}
                  onPress={() => changeColor(color)}
                >
                  {selected && <Ionicons name="checkmark" size={18} color={theme.colors.white} />}
                </TouchableOpacity>
              );
            })}
          </View>
        </Card>

        {/* Avatar Picker Modal */}
        <Modal visible={showAvatarModal} transparent animationType="slide">
          <View style={styles.modalOverlay}>
            <View style={styles.modalContent}>
              <View style={styles.modalHandle} />
              <Text style={styles.modalTitle}>Choose Avatar</Text>

              {/* Custom Photo */}
              <GlowButton
                title="Upload from Photos"
                icon="images-outline"
                variant="secondary"
                onPress={pickCustomPhoto}
                loading={uploading}
                disabled={uploading}
                style={{ marginBottom: 20 }}
              />

              {/* Presets */}
              <Text style={styles.presetLabel}>Or pick a preset</Text>
              <View style={styles.presetGrid}>
                {PRESET_AVATARS.map((preset) => (
                  <TouchableOpacity
                    key={preset.id}
                    style={[
                      styles.presetItem,
                      profile?.avatarPreset === preset.emoji && styles.presetSelected,
                    ]}
                    onPress={() => selectPresetAvatar(preset)}
                  >
                    <Text style={styles.presetEmoji}>{preset.emoji}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              <GlowButton title="Reset to Default" icon="refresh" variant="ghost" size="sm" onPress={resetToDefault} />
              <GlowButton title="Cancel" variant="outline" onPress={() => setShowAvatarModal(false)} style={{ marginTop: 8 }} />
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
    scrollContainer: { flex: 1 },
    content: { alignItems: 'center', paddingTop: 36, padding: t.spacing.xl, paddingBottom: t.spacing.xxxl },
    avatarTouch: { alignItems: 'center' },
    editBadge: {
      position: 'absolute',
      right: 2,
      bottom: 2,
      width: 32,
      height: 32,
      borderRadius: 16,
      backgroundColor: t.colors.primary,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 3,
      borderColor: t.colors.bg,
    },
    changeAvatarHint: { ...ts.tiny, color: t.colors.primary, textAlign: 'center', marginTop: 8, marginBottom: 16 },
    nameTouch: { flexDirection: 'row', alignItems: 'center' },
    displayName: { ...ts.display, fontSize: t.type.display.size - 4, textAlign: 'center' },
    editRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    nameInput: {
      ...ts.body,
      backgroundColor: t.colors.surface,
      borderRadius: t.radii.sm,
      padding: 12,
      minWidth: 180,
      borderWidth: 1,
      borderColor: t.colors.border,
    },
    email: { ...ts.small, marginTop: 8, marginBottom: 28 },
    colorCard: { alignSelf: 'stretch' },
    colorRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, justifyContent: 'center' },
    colorDot: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
    colorDotSelected: { borderWidth: 3, borderColor: t.colors.text },
    modalOverlay: { flex: 1, backgroundColor: t.colors.overlay, justifyContent: 'flex-end' },
    modalContent: {
      backgroundColor: t.colors.surface,
      borderTopLeftRadius: t.radii.xl,
      borderTopRightRadius: t.radii.xl,
      borderTopWidth: t.effects.cardBorderWidth,
      borderColor: t.effects.glow ? t.colors.primary : t.colors.border,
      padding: t.spacing.xl,
      paddingBottom: t.spacing.xxxl,
      maxHeight: '85%',
    },
    modalHandle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: t.colors.borderStrong, marginBottom: 14 },
    modalTitle: { ...ts.title, textAlign: 'center', marginBottom: 20 },
    presetLabel: { ...ts.section, color: t.colors.textMuted, marginBottom: 12 },
    presetGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, justifyContent: 'center', marginBottom: 16 },
    presetItem: {
      width: 52,
      height: 52,
      borderRadius: 26,
      backgroundColor: t.colors.surfaceAlt,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 2,
      borderColor: 'transparent',
    },
    presetSelected: { borderColor: t.colors.primary },
    presetEmoji: { fontSize: 28 },
  });
};
