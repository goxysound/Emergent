import React, { useEffect, useState, useCallback } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, RefreshControl, Alert, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useFocusEffect } from 'expo-router';
import { api } from '../../src/api';
import { useAuth } from '../../src/AuthContext';
import { COLORS, SPACING, RADIUS } from '../../src/theme';
import { Plus, ShoppingBag } from 'lucide-react-native';

const STATUS_COLORS: any = {
  pending: { bg: '#FEF3C7', fg: COLORS.warning },
  approved: { bg: '#DBEAFE', fg: COLORS.primary },
  delivered: { bg: '#D1FAE5', fg: COLORS.success },
  rejected: { bg: '#FEE2E2', fg: COLORS.danger },
};

export default function Orders() {
  const { user } = useAuth();
  const router = useRouter();
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = async () => {
    try {
      const { data } = await api.get('/orders');
      setOrders(data);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useFocusEffect(useCallback(() => { load(); }, []));

  const updateStatus = async (orderId: string, status: string) => {
    try {
      await api.patch(`/orders/${orderId}/status`, { status });
      load();
    } catch (e: any) {
      Alert.alert('Error', e?.response?.data?.detail || 'Failed');
    }
  };

  const canApprove = user?.role === 'manager' || user?.role === 'admin';

  if (loading) return <SafeAreaView style={styles.loader}><ActivityIndicator color={COLORS.primary} size="large" /></SafeAreaView>;

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.title} testID="orders-title">Orders</Text>
        <TouchableOpacity style={styles.newBtn} onPress={() => router.push('/order/new')} testID="orders-new-btn">
          <Plus color="#fff" size={18} />
          <Text style={styles.newBtnText}>New</Text>
        </TouchableOpacity>
      </View>
      <FlatList
        data={orders}
        keyExtractor={(o) => o.id}
        contentContainerStyle={{ padding: SPACING.md, gap: 10, paddingBottom: 40 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} />}
        renderItem={({ item }) => {
          const sc = STATUS_COLORS[item.status] || STATUS_COLORS.pending;
          return (
            <View style={styles.card} testID={`order-${item.id}`}>
              <View style={styles.row1}>
                <View style={styles.iconBox}><ShoppingBag color={COLORS.primary} size={18} /></View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.oname}>{item.outlet_name}</Text>
                  <Text style={styles.orep}>By {item.sales_rep_name} • {new Date(item.created_at).toLocaleDateString()}</Text>
                </View>
                <View style={[styles.statusPill, { backgroundColor: sc.bg }]}>
                  <Text style={[styles.statusText, { color: sc.fg }]}>{item.status}</Text>
                </View>
              </View>
              <View style={styles.itemsBox}>
                {item.items.slice(0, 3).map((it: any, idx: number) => (
                  <Text key={idx} style={styles.itemLine}>• {it.product_name} × {it.quantity}</Text>
                ))}
                {item.items.length > 3 && <Text style={styles.itemLine}>+{item.items.length - 3} more</Text>}
              </View>
              <View style={styles.row2}>
                <Text style={styles.total}>₹{item.total.toLocaleString('en-IN')}</Text>
                {canApprove && item.status === 'pending' && (
                  <View style={{ flexDirection: 'row', gap: 6 }}>
                    <TouchableOpacity style={[styles.actBtn, { backgroundColor: COLORS.success }]} onPress={() => updateStatus(item.id, 'approved')} testID={`approve-${item.id}`}>
                      <Text style={styles.actText}>Approve</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={[styles.actBtn, { backgroundColor: COLORS.danger }]} onPress={() => updateStatus(item.id, 'rejected')} testID={`reject-${item.id}`}>
                      <Text style={styles.actText}>Reject</Text>
                    </TouchableOpacity>
                  </View>
                )}
                {canApprove && item.status === 'approved' && (
                  <TouchableOpacity style={[styles.actBtn, { backgroundColor: COLORS.primary }]} onPress={() => updateStatus(item.id, 'delivered')}>
                    <Text style={styles.actText}>Mark Delivered</Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>
          );
        }}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={styles.emptyText}>No orders yet</Text>
            <TouchableOpacity style={styles.emptyBtn} onPress={() => router.push('/order/new')}>
              <Text style={styles.emptyBtnText}>Create your first order</Text>
            </TouchableOpacity>
          </View>
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  loader: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: COLORS.background },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: SPACING.md },
  title: { fontSize: 24, fontWeight: '800', color: COLORS.textPrimary },
  newBtn: { flexDirection: 'row', gap: 4, alignItems: 'center', backgroundColor: COLORS.primary, paddingHorizontal: 14, height: 40, borderRadius: RADIUS.md },
  newBtnText: { color: '#fff', fontWeight: '700' },
  card: { backgroundColor: COLORS.surfaceElevated, borderRadius: RADIUS.lg, padding: SPACING.md, borderWidth: 1, borderColor: COLORS.border, gap: 10 },
  row1: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  iconBox: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#EEF2FF', alignItems: 'center', justifyContent: 'center' },
  oname: { fontSize: 15, fontWeight: '700', color: COLORS.textPrimary },
  orep: { fontSize: 11, color: COLORS.textSecondary, marginTop: 2 },
  statusPill: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 4 },
  statusText: { fontSize: 10, fontWeight: '700', textTransform: 'uppercase' },
  itemsBox: { gap: 2, paddingLeft: 4 },
  itemLine: { fontSize: 12, color: COLORS.textSecondary },
  row2: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: COLORS.border, paddingTop: 10 },
  total: { fontSize: 18, fontWeight: '800', color: COLORS.textPrimary },
  actBtn: { paddingHorizontal: 12, height: 34, borderRadius: RADIUS.sm, alignItems: 'center', justifyContent: 'center' },
  actText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  empty: { padding: 40, alignItems: 'center', gap: 12 },
  emptyText: { color: COLORS.textSecondary, fontSize: 14 },
  emptyBtn: { paddingHorizontal: 16, height: 40, borderRadius: RADIUS.md, backgroundColor: COLORS.primary, alignItems: 'center', justifyContent: 'center' },
  emptyBtnText: { color: '#fff', fontWeight: '700' },
});
