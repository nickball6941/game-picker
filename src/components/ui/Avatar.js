import React from 'react';
import { Image, Text, View } from 'react-native';
import { useTheme } from '../../theme';

// Player avatar: custom photo, preset emoji, or first initial on the player's color.
// `ring` draws a themed ring (used for "current turn" / lobby highlights).
export default function Avatar({ profile, name, color, size = 44, ring, ringColor, style }) {
  const t = useTheme();
  const bg = color || profile?.avatarColor || t.colors.elevated;
  const label = (profile?.displayName || name || '?')[0].toUpperCase();
  const rc = ringColor || t.colors.primary;
  let content;
  if (profile?.avatarType === 'custom' && profile?.avatarImage) {
    content = <Image source={{ uri: profile.avatarImage }} style={{ width: size, height: size, borderRadius: size / 2 }} />;
  } else if (profile?.avatarType === 'preset' && profile?.avatarPreset) {
    content = <Text style={{ fontSize: size * 0.5 }}>{profile.avatarPreset}</Text>;
  } else {
    content = (
      <Text
        style={{
          color: t.colors.white,
          fontSize: size * 0.42,
          fontFamily: t.fonts.heading,
          ...(t.fonts.heading ? null : { fontWeight: '700' }),
        }}
      >
        {label}
      </Text>
    );
  }
  return (
    <View
      style={[
        {
          width: size + (ring ? 8 : 0),
          height: size + (ring ? 8 : 0),
          borderRadius: (size + 8) / 2,
          alignItems: 'center',
          justifyContent: 'center',
        },
        ring && { borderWidth: 2.5, borderColor: rc },
        ring && t.effects.glow ? t.shadows.glow(rc, 0.7) : null,
        style,
      ]}
    >
      <View
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: bg,
          alignItems: 'center',
          justifyContent: 'center',
          overflow: 'hidden',
        }}
      >
        {content}
      </View>
    </View>
  );
}
