import React from 'react';
import { Text, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../theme';

export default function Chip({ label, icon, active, onPress, color, style }) {
  const t = useTheme();
  const c = color || t.colors.primary;
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.8}
      style={[
        {
          flexDirection: 'row',
          alignItems: 'center',
          paddingVertical: 7,
          paddingHorizontal: 13,
          borderRadius: t.radii.pill,
          borderWidth: 1,
          borderColor: active ? c : t.colors.border,
          backgroundColor: active ? (t.effects.glow ? t.colors.primarySoft : c) : t.colors.surfaceAlt,
          marginRight: 8,
          marginBottom: 8,
        },
        active && t.effects.glow ? t.shadows.glow(c, 0.35) : null,
        style,
      ]}
    >
      {icon ? (
        <Ionicons
          name={icon}
          size={14}
          color={active ? (t.effects.glow ? c : t.colors.textOnPrimary) : t.colors.textSecondary}
          style={{ marginRight: 5 }}
        />
      ) : null}
      <Text
        style={{
          fontFamily: t.fonts.bodySemi,
          fontSize: t.type.small.size,
          color: active ? (t.effects.glow ? c : t.colors.textOnPrimary) : t.colors.textSecondary,
          ...(t.fonts.bodySemi ? null : { fontWeight: '600' }),
        }}
      >
        {label}
      </Text>
    </TouchableOpacity>
  );
}
