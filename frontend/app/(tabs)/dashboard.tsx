import React, { useEffect, useState, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, RefreshControl, Alert, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Location from 'expo-location';
import { useAuth } from '../../src/AuthContext';
import { api } from '../../src/api';
import { COLORS, SPACING, RADIUS } from '../../src/theme';
import { MapPin, TrendingUp, CheckCircle2, Clock, Target, Truck, LogIn, LogOut } from 'lucide-react-native';
import { useRouter } from 'expo-router';

export default function Dashboard() {
  const { user } = useAuth();
  const router = useRouter();
  const [summary, setSummary] = useState<any>(null);
  const [beatPlan, setBeatPlan] = useState<any>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [checking, setChecking] = useState(false);

  const load = useCallback(async () => {
    try {
      const [s, b] = await Promise.all([
        api.get('/analytics/summary'),
        api.get('/beat-plan/today').catch(() => ({ data: { outlets: [] } })),
      ]);
      setSummary(s.data);
      setBeatPlan(b.data);
    } catch (e) {
      console.log('load err', e);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const markAttendance = async (type: 'check_in' | 'check_out') => {
    setChecking(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      let lat = 12.9716, lng = 77.5946;
      if (status === 'granted') {
        const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        lat = loc.coords.latitude;
        lng = loc.coords.longitude;
      }
      await api.post('/attendance', { type, latitude: lat, longitude: lng });
      Alert.alert('Success', `${type === 'check_in' ? 'Checked in' : 'Checked out'} at your location`);
    } catch (e: any) {
      Alert.alert('Error', e?.response?.data?.detail || 'Failed');
    } finally {
      setChecking(false);
    }
  };

  if (!summary) {
    return (
      <SafeAreaView style={styles.loader}><ActivityIndicator color={COLORS.primary} size="large" /></SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView contentContainerStyle={{ padding: SPACING.md, paddingBottom: 40 }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}>
        <Text style={styles.greeting} testID="dashboard-greeting">Hello, {user?.name?.split(' ')[0] || 'there'}</Text>
        <Text style={styles.role}>{user?.role?.replace('_', ' ').toUpperCase()}</Text>

        {/* Attendance row */}
        <View style={styles.attendanceRow}>
          <TouchableOpacity style={[styles.attBtn, { backgroundColor: COLORS.success }]} onPress={() => markAttendance('check_in')} disabled={checking} testID="att-checkin">
            <LogIn color="#fff" size={18} />
            <Text style={styles.attText}>Check In</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.attBtn, { backgroundColor: COLORS.danger }]} onPress={() => markAttendance('check_out')} disabled={checking} testID="att-checkout">
            <LogOut color="#fff" size={18} />
            <Text style={styles.attText}>Check Out</Text>
          </TouchableOpacity>
        </View>

        {/* Bento stats */}
        <View style={styles.grid}>
          <View style={[styles.cell, styles.cellLarge, { backgroundColor: COLORS.primary }]}>
            <TrendingUp color="#fff" size={20} />
            <Text style={[styles.cellLabel, { color: '#cbd5ff' }]}>Revenue</Text>
            <Text style={[styles.cellValue, { color: '#fff' }]} testID="stat-revenue">₹{(summary.total_revenue || 0).toLocaleString('en-IN')}</Text>
            <View style={styles.progressBar}>
              <View style={[styles.progressFill, { width: `${summary.achievement_pct}%` }]} />
            </View>
            <Text style={styles.progressText}>{summary.achievement_pct}% of ₹{summary.target.toLocaleString('en-IN')} target</Text>
          </View>
          <View style={styles.cell}>
            <Truck color={COLORS.primary} size={20} />
            <Text style={styles.cellLabel}>Orders</Text>
            <Text style={styles.cellValue} testID="stat-orders">{summary.total_orders}</Text>
          </View>
          <View style={styles.cell}>
            <Clock color={COLORS.warning} size={20} />
            <Text style={styles.cellLabel}>Pending</Text>
            <Text style={styles.cellValue}>{summary.pending_orders}</Text>
          </View>
          <View style={styles.cell}>
            <MapPin color={COLORS.success} size={20} />
            <Text style={styles.cellLabel}>Visits</Text>
            <Text style={styles.cellValue}>{summary.visits}</Text>
          </View>
          <View style={styles.cell}>
            <CheckCircle2 color={COLORS.primary} size={20} />
            <Text style={styles.cellLabel}>Approved</Text>
            <Text style={styles.cellValue}>{summary.approved_orders}</Text>
          </View>
        </View>

        {/* Beat plan */}
        <Text style={styles.section}>Today's Beat Plan</Text>
        {beatPlan?.outlets?.length ? (
          beatPlan.outlets.map((o: any) => (
            <TouchableOpacity key={o.id} style={styles.beatCard} onPress={() => router.push('/(tabs)/outlets')} testID={`beat-${o.id}`}>
              <View style={styles.beatIcon}><MapPin color={COLORS.primary} size={18} /></View>
              <View style={{ flex: 1 }}>
                <Text style={styles.beatName}>{o.name}</Text>
                <Text style={styles.beatAddr} numberOfLines={1}>{o.address}</Text>
              </View>
              <Text style={styles.beatChannel}>{o.channel.replace('_', ' ')}</Text>
            </TouchableOpacity>
          ))
        ) : (
          <View style={styles.empty}>
            <Text style={styles.emptyText}>No beat plan for today</Text>
          </View>
        )}

        <TouchableOpacity style={styles.cta} onPress={() => router.push('/order/new')} testID="cta-new-order">
          <Target color="#fff" size={18} />
          <Text style={styles.ctaText}>Create New Order</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  loader: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: COLORS.background },
  greeting: { fontSize: 28, fontWeight: '800', color: COLORS.textPrimary },
  role: { fontSize: 12, fontWeight: '700', color: COLORS.primary, letterSpacing: 1.2, marginBottom: SPACING.md },
  attendanceRow: { flexDirection: 'row', gap: 10, marginBottom: SPACING.md },
  attBtn: { flex: 1, height: 48, borderRadius: RADIUS.md, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  attText: { color: '#fff', fontWeight: '700', fontSize: 14 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  cell: { width: '48%', backgroundColor: COLORS.surfaceElevated, borderRadius: RADIUS.lg, padding: SPACING.md, borderWidth: 1, borderColor: COLORS.border, minHeight: 100 },
  cellLarge: { width: '100%', minHeight: 130 },
  cellLabel: { color: COLORS.textSecondary, fontSize: 12, marginTop: 8 },
  cellValue: { color: COLORS.textPrimary, fontSize: 22, fontWeight: '800', marginTop: 4 },
  progressBar: { height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.2)', marginTop: 10, overflow: 'hidden' },
  progressFill: { height: '100%', backgroundColor: '#fff' },
  progressText: { color: '#cbd5ff', fontSize: 11, marginTop: 4 },
  section: { fontSize: 18, fontWeight: '700', color: COLORS.textPrimary, marginTop: SPACING.lg, marginBottom: SPACING.sm },
  beatCard: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, backgroundColor: COLORS.surfaceElevated, borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.border, marginBottom: 8 },
  beatIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#EEF2FF', alignItems: 'center', justifyContent: 'center' },
  beatName: { fontSize: 15, fontWeight: '700', color: COLORS.textPrimary },
  beatAddr: { fontSize: 12, color: COLORS.textSecondary, marginTop: 2 },
  beatChannel: { fontSize: 10, color: COLORS.primary, fontWeight: '700', backgroundColor: '#EEF2FF', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 4 },
  empty: { padding: 24, alignItems: 'center', backgroundColor: COLORS.surface, borderRadius: RADIUS.md },
  emptyText: { color: COLORS.textSecondary },
  cta: { marginTop: SPACING.lg, height: 52, backgroundColor: COLORS.primary, borderRadius: RADIUS.md, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  ctaText: { color: '#fff', fontSize: 16, fontWeight: '700' },
});
