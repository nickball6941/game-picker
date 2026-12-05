import React, { useEffect, useMemo, useRef } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { LinearGradient } from 'expo-linear-gradient';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useTheme, textStyles } from '../theme';

export const REEL_ITEM_H = 104;
const VISIBLE_ROWS = 3;
const FILLER_COUNT = 30;
export const REEL_DURATION = 3800;

// Builds the strip of covers the reel scrolls through. Fillers are random games
// from the pool (purely visual); the reel always stops on `target`, which was
// already chosen by the weighted pick before the spin started.
function buildStrip(pool, target) {
  const src = pool && pool.length ? pool : [target];
  const same = (a, b) => a && b && (a.id === b.id || a.title === b.title);
  // Random game that differs from every game in `avoid` (when the pool allows it).
  const pick = (...avoid) => {
    let g = src[Math.floor(Math.random() * src.length)];
    let guard = 0;
    while (src.length > 1 && avoid.some((a) => same(g, a)) && guard++ < 20) {
      g = src[Math.floor(Math.random() * src.length)];
    }
    return g;
  };
  const strip = [];
  for (let i = 0; i < FILLER_COUNT; i++) {
    const prev = strip[strip.length - 1];
    // Never repeat a neighbour; keep the last few fillers different from the winner
    // so the stop reads clearly.
    strip.push(i > FILLER_COUNT - 4 ? pick(prev, target) : pick(prev));
  }
  strip.push(target); // index FILLER_COUNT
  strip.push(pick(target)); // one row peeking below, never the winner again
  return strip;
}

// Slot-machine reel. Starts spinning whenever `spinKey` changes.
//   onTick() fires each time a new cover passes the center line (for haptics)
//   onDone() fires once the reel has settled on the target
export default function SlotReel({ pool, target, spinKey, onTick, onDone, duration = REEL_DURATION }) {
  const t = useTheme();
  const ts = textStyles(t);
  const strip = useMemo(() => (target ? buildStrip(pool, target) : []), [spinKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const translateY = useSharedValue(0);
  const cbRef = useRef({ onTick, onDone });
  cbRef.current = { onTick, onDone };

  const tickJS = () => cbRef.current.onTick && cbRef.current.onTick();
  const doneJS = () => cbRef.current.onDone && cbRef.current.onDone();

  useEffect(() => {
    if (!strip.length) return undefined;
    // Center row is row 1 of 3, so the winner sits in the middle when we stop.
    const end = -(FILLER_COUNT - 1) * REEL_ITEM_H;
    translateY.value = 0;
    translateY.value = withTiming(
      end,
      // Fast start, long gentle slowdown, like a real reel.
      { duration, easing: Easing.bezier(0.15, 0.55, 0.12, 1) },
      (finished) => {
        if (finished) scheduleOnRN(doneJS);
      }
    );
    return () => cancelAnimation(translateY);
  }, [spinKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // Fire a tick each time the row under the center line changes.
  useAnimatedReaction(
    () => Math.floor((-translateY.value + REEL_ITEM_H / 2) / REEL_ITEM_H),
    (cur, prev) => {
      if (prev !== null && cur !== prev) scheduleOnRN(tickJS);
    }
  );

  const stripStyle = useAnimatedStyle(() => ({ transform: [{ translateY: translateY.value }] }));

  const windowH = REEL_ITEM_H * VISIBLE_ROWS;
  return (
    <View
      style={[
        styles.window,
        {
          height: windowH,
          borderRadius: t.radii.lg,
          backgroundColor: t.colors.bgAlt,
          borderColor: t.effects.glow ? t.colors.secondary : t.colors.border,
          borderWidth: t.effects.cardBorderWidth,
        },
        t.effects.glow ? t.shadows.secondaryGlow : t.shadows.card,
      ]}
    >
      <View style={[StyleSheet.absoluteFill, { overflow: 'hidden', borderRadius: t.radii.lg }]}>
        <Animated.View style={stripStyle}>
          {strip.map((g, i) => (
            <View key={i} style={[styles.item, { height: REEL_ITEM_H }]}>
              <View style={[styles.itemInner, { borderRadius: t.radii.md, backgroundColor: t.colors.surface }]}>
                {g.thumbnail ? (
                  <Image source={{ uri: g.thumbnail }} style={StyleSheet.absoluteFill} resizeMode="cover" />
                ) : (
                  <View style={[StyleSheet.absoluteFill, styles.center]}>
                    <MaterialCommunityIcons name="gamepad-variant-outline" size={34} color={t.colors.textMuted} />
                  </View>
                )}
                <LinearGradient
                  colors={['transparent', t.colors.overlay]}
                  style={StyleSheet.absoluteFill}
                  start={{ x: 0, y: 0.3 }}
                  end={{ x: 0, y: 1 }}
                />
                <Text style={[ts.bodyBold, styles.itemTitle]} numberOfLines={1}>
                  {g.title}
                </Text>
              </View>
            </View>
          ))}
        </Animated.View>
        {/* Fade top and bottom rows */}
        <LinearGradient colors={t.gradients.reelFade} style={[styles.fade, { top: 0 }]} pointerEvents="none" />
        <LinearGradient
          colors={t.gradients.reelFade}
          start={{ x: 0, y: 1 }}
          end={{ x: 0, y: 0 }}
          style={[styles.fade, { bottom: 0 }]}
          pointerEvents="none"
        />
      </View>
      {/* Center pay-line frame */}
      <View
        pointerEvents="none"
        style={[
          styles.payline,
          {
            top: REEL_ITEM_H - 4,
            height: REEL_ITEM_H + 8,
            borderRadius: t.radii.md + 4,
            borderColor: t.colors.primary,
          },
          t.effects.glow ? t.shadows.primaryGlow : null,
        ]}
      />
      <View pointerEvents="none" style={[styles.pointer, styles.pointerLeft, { borderLeftColor: t.colors.primary, top: REEL_ITEM_H * 1.5 - 10 }]} />
      <View pointerEvents="none" style={[styles.pointer, styles.pointerRight, { borderRightColor: t.colors.primary, top: REEL_ITEM_H * 1.5 - 10 }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  window: { width: '100%' },
  item: { paddingHorizontal: 18, paddingVertical: 6 },
  itemInner: { flex: 1, overflow: 'hidden', justifyContent: 'flex-end' },
  center: { alignItems: 'center', justifyContent: 'center' },
  itemTitle: { paddingHorizontal: 12, paddingBottom: 8 },
  fade: { position: 'absolute', left: 0, right: 0, height: REEL_ITEM_H * 0.9 },
  payline: { position: 'absolute', left: 10, right: 10, borderWidth: 2.5 },
  pointer: { position: 'absolute', width: 0, height: 0, borderTopWidth: 10, borderBottomWidth: 10, borderTopColor: 'transparent', borderBottomColor: 'transparent' },
  pointerLeft: { left: -2, borderLeftWidth: 12 },
  pointerRight: { right: -2, borderRightWidth: 12 },
});
