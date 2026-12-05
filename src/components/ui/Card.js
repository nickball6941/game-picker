import React from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useTheme } from '../../theme';
import ArtBackdrop from './ArtBackdrop';

// Themed card. Options:
//   accent  - color for a left accent bar + glow (Arcade) / subtle border (Console)
//   art     - game art uri shown blurred behind the content
//   glow    - force a glow in the accent color
//   onPress / onLongPress - makes it touchable
export default function Card({ children, style, accent, art, glow, onPress, onLongPress, padded = true }) {
  const t = useTheme();
  const radius = t.radii.md;
  const showGlow = (glow || (accent && t.effects.glow)) && accent;
  const containerStyle = [
    {
      borderRadius: radius,
      borderWidth: t.effects.cardBorderWidth,
      borderColor: accent && t.effects.glow ? accent : t.colors.border,
      backgroundColor: t.colors.surface,
      marginBottom: t.spacing.sm,
    },
    showGlow ? t.shadows.glow(accent, 0.45) : null,
    style,
  ];
  const inner = (
    <>
      <View style={[StyleSheet.absoluteFill, { borderRadius: radius, overflow: 'hidden' }]} pointerEvents="none">
        <LinearGradient colors={t.gradients.card} style={StyleSheet.absoluteFill} />
      </View>
      <ArtBackdrop uri={art} radius={radius} />
      {accent && !t.effects.glow && (
        <View
          pointerEvents="none"
          style={[styles.accentBar, { backgroundColor: accent, borderTopLeftRadius: radius, borderBottomLeftRadius: radius }]}
        />
      )}
      <View style={padded ? { padding: t.spacing.lg } : null}>{children}</View>
    </>
  );
  if (onPress || onLongPress) {
    return (
      <TouchableOpacity activeOpacity={0.8} onPress={onPress} onLongPress={onLongPress} style={containerStyle}>
        {inner}
      </TouchableOpacity>
    );
  }
  return <View style={containerStyle}>{inner}</View>;
}

const styles = StyleSheet.create({
  accentBar: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 3 },
});
