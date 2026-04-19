import React from 'react';
import { View, Text, Image, StyleSheet } from 'react-native';

export default function PlayerCard({ player }) {
  const renderAvatar = () => {
    if (player.avatarType === 'custom' && player.avatarImage) {
      return <Image source={{ uri: player.avatarImage }} style={styles.avatarImg} />;
    }
    if (player.avatarType === 'preset' && player.avatarPreset) {
      return <Text style={styles.avatarEmoji}>{player.avatarPreset}</Text>;
    }
    return (
      <Text style={styles.avatarText}>
        {(player.displayName || '?')[0].toUpperCase()}
      </Text>
    );
  };

  return (
    <View style={styles.card}>
      <View
        style={[
          styles.avatar,
          { backgroundColor: player.avatarColor || '#0f3460' },
          player.avatarType === 'custom' && styles.avatarCustom,
        ]}
      >
        {renderAvatar()}
      </View>
      <View style={styles.info}>
        <Text style={styles.name}>{player.displayName || 'Unknown'}</Text>
        <View style={styles.statusRow}>
          <View
            style={[
              styles.statusDot,
              { backgroundColor: player.online ? '#16c79a' : '#555' },
            ]}
          />
          <Text style={[styles.statusText, { color: player.online ? '#16c79a' : '#555' }]}>
            {player.online ? 'Online' : 'Offline'}
          </Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#16213e',
    borderRadius: 12,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  avatarText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: 'bold',
  },
  avatarEmoji: {
    fontSize: 22,
  },
  avatarImg: {
    width: 44,
    height: 44,
    borderRadius: 22,
  },
  avatarCustom: {
    overflow: 'hidden',
    padding: 0,
  },
  info: {
    flex: 1,
  },
  name: {
    color: '#eee',
    fontSize: 16,
    fontWeight: '600',
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 6,
  },
  statusText: {
    fontSize: 12,
  },
});
