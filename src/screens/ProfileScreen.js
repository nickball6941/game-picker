import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Alert,
  Image,
  ScrollView,
  Modal,
  ActivityIndicator,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import { db } from '../config/firebase';
import { useAuth } from '../context/AuthContext';

const AVATAR_COLORS = ['#e94560', '#0f3460', '#533483', '#16c79a', '#f5a623', '#3498db'];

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

  const renderAvatar = () => {
    if (profile?.avatarType === 'custom' && profile?.avatarImage) {
      return (
        <Image source={{ uri: profile.avatarImage }} style={styles.avatarImage} />
      );
    }
    if (profile?.avatarType === 'preset' && profile?.avatarPreset) {
      return <Text style={styles.avatarEmoji}>{profile.avatarPreset}</Text>;
    }
    return (
      <Text style={styles.avatarText}>
        {(profile?.displayName || '?')[0].toUpperCase()}
      </Text>
    );
  };

  return (
    <ScrollView style={styles.scrollContainer} contentContainerStyle={styles.content}>
      {/* Avatar */}
      <TouchableOpacity onPress={() => setShowAvatarModal(true)}>
        <View
          style={[
            styles.avatar,
            { backgroundColor: profile?.avatarColor || '#e94560' },
            profile?.avatarType === 'custom' && styles.avatarCustom,
          ]}
        >
          {renderAvatar()}
        </View>
        <Text style={styles.changeAvatarHint}>Tap to change</Text>
      </TouchableOpacity>

      {/* Name */}
      {editing ? (
        <View style={styles.editRow}>
          <TextInput
            style={styles.nameInput}
            value={displayName}
            onChangeText={setDisplayName}
            autoFocus
          />
          <TouchableOpacity style={styles.saveBtn} onPress={saveName}>
            <Text style={styles.saveBtnText}>Save</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <TouchableOpacity onPress={() => setEditing(true)}>
          <Text style={styles.displayName}>{profile?.displayName || 'Unknown'}</Text>
          <Text style={styles.editHint}>Tap to edit name</Text>
        </TouchableOpacity>
      )}

      <Text style={styles.email}>{user?.email}</Text>

      {/* Color Picker */}
      <Text style={styles.sectionTitle}>Avatar Background</Text>
      <View style={styles.colorRow}>
        {AVATAR_COLORS.map((color) => (
          <TouchableOpacity
            key={color}
            style={[
              styles.colorDot,
              { backgroundColor: color },
              profile?.avatarColor === color && styles.colorDotSelected,
            ]}
            onPress={() => changeColor(color)}
          />
        ))}
      </View>

      {/* Avatar Picker Modal */}
      <Modal visible={showAvatarModal} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Choose Avatar</Text>

            {/* Custom Photo */}
            <TouchableOpacity style={styles.photoBtn} onPress={pickCustomPhoto} disabled={uploading}>
              {uploading ? (
                <ActivityIndicator color="#eee" />
              ) : (
                <Text style={styles.photoBtnText}>📷 Upload from Photos</Text>
              )}
            </TouchableOpacity>

            {/* Presets */}
            <Text style={styles.presetLabel}>Or pick a preset:</Text>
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

            {/* Reset to default */}
            <TouchableOpacity style={styles.resetBtn} onPress={resetToDefault}>
              <Text style={styles.resetBtnText}>Reset to Default</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.closeBtn} onPress={() => setShowAvatarModal(false)}>
              <Text style={styles.closeBtnText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scrollContainer: {
    flex: 1,
    backgroundColor: '#1a1a2e',
  },
  content: {
    alignItems: 'center',
    paddingTop: 40,
    padding: 20,
    paddingBottom: 40,
  },
  avatar: {
    width: 110,
    height: 110,
    borderRadius: 55,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  avatarCustom: {
    overflow: 'hidden',
    padding: 0,
  },
  avatarImage: {
    width: 110,
    height: 110,
    borderRadius: 55,
  },
  avatarText: {
    color: '#fff',
    fontSize: 44,
    fontWeight: 'bold',
  },
  avatarEmoji: {
    fontSize: 50,
  },
  changeAvatarHint: {
    color: '#e94560',
    fontSize: 12,
    textAlign: 'center',
    marginBottom: 16,
  },
  displayName: {
    color: '#eee',
    fontSize: 24,
    fontWeight: 'bold',
    textAlign: 'center',
  },
  editHint: {
    color: '#666',
    fontSize: 12,
    textAlign: 'center',
    marginTop: 4,
  },
  editRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  nameInput: {
    backgroundColor: '#16213e',
    borderRadius: 10,
    padding: 12,
    color: '#eee',
    fontSize: 18,
    minWidth: 180,
    borderWidth: 1,
    borderColor: '#0f3460',
  },
  saveBtn: {
    backgroundColor: '#16c79a',
    borderRadius: 10,
    paddingVertical: 12,
    paddingHorizontal: 20,
  },
  saveBtnText: {
    color: '#fff',
    fontWeight: 'bold',
  },
  email: {
    color: '#666',
    fontSize: 14,
    marginTop: 8,
    marginBottom: 30,
  },
  sectionTitle: {
    color: '#e94560',
    fontSize: 14,
    fontWeight: 'bold',
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginBottom: 12,
  },
  colorRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 40,
  },
  colorDot: {
    width: 40,
    height: 40,
    borderRadius: 20,
  },
  colorDotSelected: {
    borderWidth: 3,
    borderColor: '#fff',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.7)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: '#16213e',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 24,
    maxHeight: '80%',
  },
  modalTitle: {
    color: '#eee',
    fontSize: 22,
    fontWeight: 'bold',
    textAlign: 'center',
    marginBottom: 20,
  },
  photoBtn: {
    backgroundColor: '#0f3460',
    borderRadius: 14,
    padding: 16,
    alignItems: 'center',
    marginBottom: 20,
  },
  photoBtnText: {
    color: '#eee',
    fontSize: 16,
    fontWeight: '600',
  },
  presetLabel: {
    color: '#888',
    fontSize: 13,
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginBottom: 12,
  },
  presetGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    justifyContent: 'center',
    marginBottom: 20,
  },
  presetItem: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#1a1a2e',
    alignItems: 'center',
    justifyContent: 'center',
  },
  presetSelected: {
    borderWidth: 2,
    borderColor: '#e94560',
  },
  presetEmoji: {
    fontSize: 28,
  },
  resetBtn: {
    alignItems: 'center',
    padding: 12,
  },
  resetBtnText: {
    color: '#888',
    fontSize: 14,
  },
  closeBtn: {
    alignItems: 'center',
    padding: 14,
    marginTop: 4,
  },
  closeBtnText: {
    color: '#e94560',
    fontSize: 16,
    fontWeight: '600',
  },
});
