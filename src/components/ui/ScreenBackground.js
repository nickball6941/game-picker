import React from 'react';
import { StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useTheme } from '../../theme';

// Full-screen themed backdrop: base gradient plus a soft accent "hero" wash at the top.
export default function ScreenBackground({ children, style }) {
  const t = useTheme();
  return (
    <View style={[styles.fill, { backgroundColor: t.colors.bg }, style]}>
      <LinearGradient colors={t.gradients.screen} style={StyleSheet.absoluteFill} />
      <LinearGradient
        colors={t.gradients.hero}
        start={{ x: 0, y: 0 }}
        end={{ x: 0.6, y: 1 }}
        style={styles.hero}
        pointerEvents="none"
      />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  hero: { position: 'absolute', top: 0, left: 0, right: 0, height: 320 },
});
