import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { api } from '../../src/api';
import { useAuth } from '../../src/AuthContext';
import { COLORS, SPACING, RADIUS } from '../../src/theme';
import { TrendingUp, Award, Users } from 'lucide-react-native';

export default function Analytics() {
  const { user } = useAuth();
  const [summary, setSummary] = useState<any>(null);
  const [team, setTeam] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const s = await api.get('/analytics/summary');
        setSummary(s.data);
        if (user?.role === 'manager' || user?.role === 'admin') {
          const t = await api.get('/analytics/team');
          setTeam(t.data);
        }
      } finally { setLoading(false); }
    })();
  }, [user]);

  if (loading) return <SafeAreaView style={styles.loader}><ActivityIndicator color={COLORS.primary} size="large" /></SafeAreaView>;

  const maxProductRev = Math.max(1, ...(summary?.top_products || []).map((p: any) => p.revenue));
  const maxTeamRev = Math.max(1, ...((team?.reps || []).map((r: any) => r.revenue)));

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView contentContainerStyle={{ padding: SPACING.md, paddingBottom: 40 }}>
        <Text style={styles.title} testID="analytics-title">Analytics</Text>

        <View style={styles.kpiRow}>
          <View style={styles.kpi}>
            <TrendingUp color={COLORS.primary} size={20} />
            <Text style={styles.kpiLabel}>Revenue</Text>
            <Text style={styles.kpiValue}>₹{(summary?.total_revenue || 0).toLocaleString('en-IN')}</Text>
          </View>
          <View style={styles.kpi}>
            <Award color={COLORS.success} size={20} />
            <Text style={styles.kpiLabel}>Target</Text>
            <Text style={styles.kpiValue}>{summary?.achievement_pct}%</Text>
          </View>
        </View>

        <Text style={styles.section}>Top Products</Text>
        {(summary?.top_products || []).length === 0 ? (
          <Text style={styles.empty}>No data yet</Text>
        ) : (
          summary.top_products.map((p: any, i: number) => (
            <View key={i} style={styles.barRow}>
              <Text style={styles.barName} numberOfLines={1}>{p.name}</Text>
              <View style={styles.barTrack}>
                <View style={[styles.barFill, { width: `${(p.revenue / maxProductRev) * 100}%` }]} />
              </View>
              <Text style={styles.barValue}>₹{p.revenue.toLocaleString('en-IN')}</Text>
            </View>
          ))
        )}

        {team && (
          <>
            <Text style={styles.section}>Team Performance</Text>
            {team.reps.length === 0 ? (
              <Text style={styles.empty}>No team data</Text>
            ) : (
              team.reps.map((r: any) => (
                <View key={r.id} style={styles.teamCard} testID={`team-${r.id}`}>
                  <View style={styles.avatar}><Users color={COLORS.primary} size={16} /></View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.trep}>{r.name}</Text>
                    <Text style={styles.tstats}>{r.orders} orders • {r.visits} visits</Text>
                    <View style={styles.barTrackSm}>
                      <View style={[styles.barFill, { width: `${(r.revenue / maxTeamRev) * 100}%` }]} />
                    </View>
                  </View>
                  <Text style={styles.trev}>₹{r.revenue.toLocaleString('en-IN')}</Text>
                </View>
              ))
            )}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  loader: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: COLORS.background },
  title: { fontSize: 24, fontWeight: '800', color: COLORS.textPrimary, marginBottom: SPACING.md },
  kpiRow: { flexDirection: 'row', gap: 10 },
  kpi: { flex: 1, backgroundColor: COLORS.surfaceElevated, padding: SPACING.md, borderRadius: RADIUS.lg, borderWidth: 1, borderColor: COLORS.border },
  kpiLabel: { fontSize: 12, color: COLORS.textSecondary, marginTop: 8 },
  kpiValue: { fontSize: 20, fontWeight: '800', color: COLORS.textPrimary, marginTop: 4 },
  section: { fontSize: 18, fontWeight: '700', color: COLORS.textPrimary, marginTop: SPACING.lg, marginBottom: SPACING.sm },
  empty: { color: COLORS.textSecondary, fontSize: 13, padding: 20, textAlign: 'center' },
  barRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 },
  barName: { width: 100, fontSize: 12, color: COLORS.textPrimary, fontWeight: '600' },
  barTrack: { flex: 1, height: 10, backgroundColor: COLORS.surface, borderRadius: 5, overflow: 'hidden' },
  barTrackSm: { height: 6, backgroundColor: COLORS.surface, borderRadius: 3, overflow: 'hidden', marginTop: 6 },
  barFill: { height: '100%', backgroundColor: COLORS.primary, borderRadius: 5 },
  barValue: { width: 80, fontSize: 12, color: COLORS.textSecondary, textAlign: 'right' },
  teamCard: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, backgroundColor: COLORS.surfaceElevated, borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.border, marginBottom: 8 },
  avatar: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#EEF2FF', alignItems: 'center', justifyContent: 'center' },
  trep: { fontSize: 14, fontWeight: '700', color: COLORS.textPrimary },
  tstats: { fontSize: 11, color: COLORS.textSecondary, marginTop: 2 },
  trev: { fontSize: 14, fontWeight: '800', color: COLORS.textPrimary },
});
