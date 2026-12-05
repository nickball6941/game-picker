import React from 'react';
import { Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme, textStyles } from '../../theme';

export default function SectionTitle({ title, icon, right, style, color }) {
  const t = useTheme();
  const ts = textStyles(t);
  const c = color || t.colors.primary;
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'center', marginBottom: t.spacing.md, marginTop: t.spacing.sm }, style]}>
      {icon ? <Ionicons name={icon} size={15} color={c} style={{ marginRight: 8 }} /> : null}
      <Text style={[ts.section, { color: c, flex: 1 }]}>{title}</Text>
      {right}
    </View>
  );
}
