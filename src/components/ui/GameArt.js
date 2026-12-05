import React from 'react';
import { Image, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useTheme } from '../../theme';

// Game cover thumbnail with a themed placeholder when there is no art.
export default function GameArt({ uri, width = 56, height = 56, radius, style }) {
  const t = useTheme();
  const r = radius ?? t.radii.sm;
  if (uri) {
    return <Image source={{ uri }} style={[{ width, height, borderRadius: r, backgroundColor: t.colors.surfaceAlt }, style]} />;
  }
  return (
    <View
      style={[
        {
          width,
          height,
          borderRadius: r,
          backgroundColor: t.colors.surfaceAlt,
          borderWidth: 1,
          borderColor: t.colors.border,
          alignItems: 'center',
          justifyContent: 'center',
        },
        style,
      ]}
    >
      <MaterialCommunityIcons name="gamepad-variant-outline" size={Math.min(width, height) * 0.45} color={t.colors.textMuted} />
    </View>
  );
}
