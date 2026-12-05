import React, { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  ZoomIn,
  FadeOut,
  LinearTransition,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
  Easing,
} from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { useTheme, textStyles } from '../theme';
import Avatar from './ui/Avatar';

function OpenSeat({ size }) {
  const t = useTheme();
  const pulse = useSharedValue(0);
  useEffect(() => {
    pulse.value = withRepeat(withTiming(1, { duration: 1100, easing: Easing.inOut(Easing.quad) }), -1, true);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const style = useAnimatedStyle(() => ({ opacity: 0.35 + pulse.value * 0.5, transform: [{ scale: 0.94 + pulse.value * 0.06 }] }));
  return (
    <Animated.View
      style={[
        styles.seat,
        { width: size + 8, height: size + 8, borderRadius: (size + 8) / 2, borderColor: t.colors.borderStrong },
        style,
      ]}
    >
      <Ionicons name="person-add-outline" size={size * 0.4} color={t.colors.textMuted} />
    </Animated.View>
  );
}

// Live lobby: each player who joins pops in with a spring; open seats pulse.
export default function LobbyAvatars({ players, hostId, openSeats = 1, size = 68 }) {
  const t = useTheme();
  const ts = textStyles(t);
  return (
    <View style={styles.grid}>
      {players.map((p, i) => (
        <Animated.View
          key={p.uid}
          entering={ZoomIn.springify().damping(10).delay(i * 70)}
          exiting={FadeOut}
          layout={LinearTransition.springify()}
          style={styles.slot}
        >
          <Avatar profile={p.profile} name={p.name} color={p.color} size={size} ring ringColor={p.uid === hostId ? t.colors.secondary : t.colors.primary} />
          <Text style={[ts.smallSemi, styles.name, { color: t.colors.text }]} numberOfLines={1}>
            {p.name}
          </Text>
          {p.uid === hostId ? (
            <View style={styles.hostRow}>
              <Ionicons name="star" size={10} color={t.colors.secondary} />
              <Text style={[ts.tiny, { color: t.colors.secondary, marginLeft: 3 }]}>Host</Text>
            </View>
          ) : (
            <View style={styles.hostRow}>
              <Ionicons name="checkmark-circle" size={10} color={t.colors.success} />
              <Text style={[ts.tiny, { color: t.colors.success, marginLeft: 3 }]}>Joined</Text>
            </View>
          )}
        </Animated.View>
      ))}
      {Array.from({ length: openSeats }).map((_, i) => (
        <Animated.View key={`open-${i}`} layout={LinearTransition.springify()} style={styles.slot}>
          <OpenSeat size={size} />
          <Text style={[ts.tiny, styles.name]}>Waiting…</Text>
        </Animated.View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 18, marginVertical: 18 },
  slot: { alignItems: 'center', width: 88 },
  seat: { borderWidth: 2, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center' },
  name: { marginTop: 8, maxWidth: 88, textAlign: 'center' },
  hostRow: { flexDirection: 'row', alignItems: 'center', marginTop: 2 },
});
