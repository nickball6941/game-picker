import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useTheme, useThemedStyles, textStyles } from '../theme';
import { Avatar, Card } from './ui';

export default function PlayerCard({ player, right }) {
  const t = useTheme();
  const styles = useThemedStyles(makeStyles);
  // HomeScreen passes a freshness-checked isOnline; fall back to the raw flag.
  const online = player.isOnline ?? player.online;
  const statusColor = online ? t.colors.online : t.colors.offline;
  return (
    <Card style={styles.card} padded={false}>
      <View style={styles.row}>
        <View>
          <Avatar profile={player} size={44} />
          <View style={[styles.presence, { backgroundColor: statusColor, borderColor: t.colors.surface }]} />
        </View>
        <View style={styles.info}>
          <Text style={styles.name} numberOfLines={1}>{player.displayName || 'Unknown'}</Text>
          <Text style={[styles.statusText, { color: statusColor }]}>{online ? 'Online' : 'Offline'}</Text>
        </View>
        {right}
      </View>
    </Card>
  );
}

const makeStyles = (t) => {
  const ts = textStyles(t);
  return StyleSheet.create({
    card: { marginBottom: t.spacing.sm },
    row: { flexDirection: 'row', alignItems: 'center', padding: t.spacing.md },
    presence: { position: 'absolute', right: -1, bottom: -1, width: 14, height: 14, borderRadius: 7, borderWidth: 2.5 },
    info: { flex: 1, marginLeft: t.spacing.md },
    name: { ...ts.bodyBold },
    statusText: { ...ts.small, marginTop: 2 },
  });
};
