import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator } from 'react-native';
import { Cloud, CloudOff, RefreshCw, AlertCircle } from 'lucide-react-native';
import { useSync } from './SyncContext';
import { COLORS, RADIUS } from '../theme';

function fmtTime(ts: number | null): string {
  if (!ts) return 'Never';
  const diff = Date.now() - ts;
  if (diff < 60_000) return 'Just now';
  if (diff < 3_600_000) return `${Math.round(diff / 60_000)}m ago`;
  if (diff < 86_400_000) return `${Math.round(diff / 3_600_000)}h ago`;
  return `${Math.round(diff / 86_400_000)}d ago`;
}

export default function SyncStatusBadge({ compact = false }: { compact?: boolean }) {
  const { isOnline, status, lastSyncAt, lastError, pendingCount, syncNow } = useSync();

  let color = COLORS.success;
  let Icon: any = Cloud;
  let label = 'Online';
  if (!isOnline) { color = COLORS.warning; Icon = CloudOff; label = 'Offline'; }
  else if (status === 'syncing') { color = COLORS.primary; Icon = RefreshCw; label = 'Syncing…'; }
  else if (status === 'error') { color = COLORS.danger; Icon = AlertCircle; label = 'Sync error'; }

  if (compact) {
    return (
      <TouchableOpacity style={[styles.dot, { backgroundColor: color }]} onPress={() => syncNow()} testID="sync-badge-compact" />
    );
  }

  return (
    <TouchableOpacity style={[styles.row, { borderColor: color + '55', backgroundColor: color + '10' }]} onPress={() => syncNow()} testID="sync-badge">
      {status === 'syncing'
        ? <ActivityIndicator size="small" color={color} />
        : <Icon color={color} size={14} />}
      <View style={{ flexShrink: 1 }}>
        <Text style={[styles.label, { color }]} numberOfLines={1}>{label}</Text>
        <Text style={styles.sub} numberOfLines={1}>
          {pendingCount > 0 ? `${pendingCount} pending • ` : ''}Synced {fmtTime(lastSyncAt)}
        </Text>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 6, borderRadius: RADIUS.md, borderWidth: 1 },
  label: { fontSize: 11, fontWeight: '800', letterSpacing: 0.4 },
  sub: { fontSize: 9, color: COLORS.textSecondary, marginTop: 1 },
  dot: { width: 10, height: 10, borderRadius: 5 },
});
