import React from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useTheme } from '../../theme';

// Blurred, dimmed game art used behind cards. Renders nothing when there is no art,
// so callers can drop it in unconditionally.
export default function ArtBackdrop({ uri, blur, opacity, scrim = true, radius = 0 }) {
  const t = useTheme();
  if (!uri) return null;
  return (
    <View style={[StyleSheet.absoluteFill, { borderRadius: radius, overflow: 'hidden' }]} pointerEvents="none">
      <Image
        source={{ uri }}
        style={[StyleSheet.absoluteFill, { opacity: opacity ?? t.effects.artOpacity }]}
        blurRadius={blur ?? t.effects.artBlurRadius}
        resizeMode="cover"
      />
      {scrim && (
        <LinearGradient
          colors={t.gradients.artScrim}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
      )}
    </View>
  );
}
