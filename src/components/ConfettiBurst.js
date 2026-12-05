import React, { useEffect, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useTheme } from '../theme';

const PIECES = 34;

function Piece({ progress, spec }) {
  const style = useAnimatedStyle(() => {
    const p = progress.value;
    // Fly outward, then gravity pulls the piece down.
    const x = Math.cos(spec.angle) * spec.distance * p;
    const y = Math.sin(spec.angle) * spec.distance * p + spec.gravity * p * p;
    return {
      opacity: p < 0.7 ? 1 : 1 - (p - 0.7) / 0.3,
      transform: [{ translateX: x }, { translateY: y }, { rotate: `${spec.spin * p}deg` }, { scale: 1 - 0.3 * p }],
    };
  });
  return (
    <Animated.View
      style={[
        styles.piece,
        { width: spec.w, height: spec.h, borderRadius: spec.round ? spec.w / 2 : 2, backgroundColor: spec.color },
        style,
      ]}
    />
  );
}

// Glow ring + confetti burst from the center of its parent. Re-fires when `burstKey` changes.
export default function ConfettiBurst({ burstKey }) {
  const t = useTheme();
  const progress = useSharedValue(0);
  const ring = useSharedValue(0);

  const specs = useMemo(
    () =>
      Array.from({ length: PIECES }, () => ({
        angle: Math.random() * Math.PI * 2,
        distance: 110 + Math.random() * 150,
        gravity: 90 + Math.random() * 120,
        spin: (Math.random() - 0.5) * 900,
        w: 6 + Math.random() * 6,
        h: 8 + Math.random() * 10,
        round: Math.random() < 0.3,
        color: t.colors.confetti[Math.floor(Math.random() * t.colors.confetti.length)],
      })),
    [burstKey, t] // eslint-disable-line react-hooks/exhaustive-deps
  );

  useEffect(() => {
    if (!burstKey) return;
    progress.value = 0;
    ring.value = 0;
    progress.value = withTiming(1, { duration: 1500, easing: Easing.out(Easing.quad) });
    ring.value = withTiming(1, { duration: 900, easing: Easing.out(Easing.cubic) });
  }, [burstKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const ringStyle = useAnimatedStyle(() => ({
    opacity: ring.value === 0 ? 0 : 1 - ring.value,
    transform: [{ scale: 0.4 + ring.value * 1.8 }],
  }));

  if (!burstKey) return null;
  return (
    <View pointerEvents="none" style={styles.layer}>
      <Animated.View
        style={[
          styles.ring,
          { borderColor: t.colors.primary },
          t.effects.glow ? t.shadows.primaryGlow : null,
          ringStyle,
        ]}
      />
      {specs.map((spec, i) => (
        <Piece key={`${burstKey}-${i}`} progress={progress} spec={spec} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  layer: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center', zIndex: 10 },
  piece: { position: 'absolute' },
  ring: { position: 'absolute', width: 180, height: 180, borderRadius: 90, borderWidth: 4 },
});
