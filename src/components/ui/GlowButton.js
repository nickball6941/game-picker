import React from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../theme';

// variant: primary | secondary | outline | ghost | danger | success
// size: lg | md | sm
export default function GlowButton({
  title,
  icon,
  onPress,
  variant = 'primary',
  size = 'md',
  disabled,
  loading,
  style,
  textStyle,
  fullWidth,
}) {
  const t = useTheme();
  const pad = size === 'lg' ? 18 : size === 'sm' ? 8 : 13;
  const padH = !title ? pad : size === 'lg' ? 28 : size === 'sm' ? 14 : 20;
  const fontSize = size === 'lg' ? t.type.button.size + 3 : size === 'sm' ? t.type.button.size - 3 : t.type.button.size;
  const radius = size === 'sm' ? t.radii.sm : t.radii.md;

  let gradient = null;
  let fg = t.colors.text;
  let border = null;
  let glowColor = null;
  switch (variant) {
    case 'primary':
      gradient = t.gradients.primaryButton;
      fg = t.colors.textOnPrimary;
      glowColor = t.colors.primary;
      break;
    case 'secondary':
      gradient = t.gradients.secondaryButton;
      fg = t.colors.textOnSecondary;
      glowColor = t.colors.secondary;
      break;
    case 'danger':
      gradient = t.gradients.danger;
      fg = t.colors.white;
      glowColor = t.colors.danger;
      break;
    case 'success':
      gradient = [t.colors.success, t.colors.success];
      fg = t.colors.textOnPrimary;
      glowColor = t.colors.success;
      break;
    case 'outline':
      border = t.colors.primary;
      fg = t.colors.primary;
      break;
    case 'outlineDanger':
      border = t.colors.danger;
      fg = t.colors.danger;
      break;
    default: // ghost
      fg = t.colors.textSecondary;
  }

  const label = t.effects.uppercaseButtons && typeof title === 'string' ? title.toUpperCase() : title;
  const glow = glowColor && t.effects.glow && !disabled && size !== 'sm' ? t.shadows.glow(glowColor, size === 'lg' ? 0.9 : 0.55) : null;

  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled || loading}
      activeOpacity={0.85}
      style={[{ borderRadius: radius, opacity: disabled ? 0.5 : 1 }, fullWidth && { alignSelf: 'stretch' }, glow, style]}
    >
      <View
        style={[
          styles.inner,
          { borderRadius: radius, paddingVertical: pad, paddingHorizontal: padH },
          border && { borderWidth: 1.5, borderColor: border },
        ]}
      >
        {gradient && (
          <LinearGradient
            colors={gradient}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[StyleSheet.absoluteFill, { borderRadius: radius }]}
          />
        )}
        {loading ? (
          <ActivityIndicator color={fg} />
        ) : (
          <>
            {icon ? <Ionicons name={icon} size={fontSize + 3} color={fg} style={title ? styles.icon : null} /> : null}
            {title ? (
              <Text
                style={[
                  {
                    color: fg,
                    fontSize,
                    fontFamily: t.fonts.bodyBold,
                    letterSpacing: t.type.button.letterSpacing,
                  },
                  !t.fonts.bodyBold && { fontWeight: '700' },
                  textStyle,
                ]}
              >
                {label}
              </Text>
            ) : null}
          </>
        )}
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  inner: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  icon: { marginRight: 8 },
});
