import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useTheme, textStyles } from '../theme';

// The big reveal card shown after the reel stops.
export default function WinnerCard({ game, subtitle, revealKey }) {
  const t = useTheme();
  const ts = textStyles(t);
  if (!game) return null;
  return (
    <Animated.View
      key={revealKey}
      entering={ZoomIn.springify().damping(11)}
      style={[
        styles.card,
        {
          borderRadius: t.radii.lg,
          borderColor: t.colors.primary,
          borderWidth: t.effects.glow ? 2 : 1,
          backgroundColor: t.colors.surface,
        },
        t.effects.glow ? t.shadows.primaryGlow : t.shadows.card,
      ]}
    >
      <View style={[styles.art, { borderTopLeftRadius: t.radii.lg, borderTopRightRadius: t.radii.lg }]}>
        {game.thumbnail ? (
          <Image source={{ uri: game.thumbnail }} style={styles.cover} resizeMode="cover" />
        ) : (
          <View style={[StyleSheet.absoluteFill, styles.center, { backgroundColor: t.colors.surfaceAlt }]}>
            <MaterialCommunityIcons name="gamepad-variant" size={64} color={t.colors.textMuted} />
          </View>
        )}
        <LinearGradient colors={t.gradients.artScrim} style={StyleSheet.absoluteFill} />
        <View style={[styles.badge, { backgroundColor: t.colors.primary, borderRadius: t.radii.pill }]}>
          <Ionicons name="trophy" size={13} color={t.colors.textOnPrimary} />
          <Text style={[ts.tiny, { color: t.colors.textOnPrimary, marginLeft: 5, fontFamily: t.fonts.bodyBold }]}>
            {t.effects.uppercaseButtons ? 'WINNER' : 'Tonight\'s pick'}
          </Text>
        </View>
      </View>
      <View style={styles.body}>
        <Text style={[ts.display, styles.title, { color: t.colors.text }]} numberOfLines={2} adjustsFontSizeToFit>
          {game.title}
        </Text>
        {subtitle ? <Text style={[ts.small, styles.sub]}>{subtitle}</Text> : null}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: { width: '100%', overflow: 'visible' },
  art: { height: 190, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  cover: { width: '100%', height: '100%' },
  center: { alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: 12, left: 12, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, paddingVertical: 5 },
  body: { padding: 18, alignItems: 'center' },
  title: { textAlign: 'center', fontSize: 26 },
  sub: { marginTop: 6, textAlign: 'center' },
});
