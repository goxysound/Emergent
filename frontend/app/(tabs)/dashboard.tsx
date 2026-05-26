import React, { useEffect, useState, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, RefreshControl, Alert, ActivityIndicator, Modal, FlatList, TextInput } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Location from 'expo-location';
import { useAuth } from '../../src/AuthContext';
import { api } from '../../src/api';
import { cachedApi } from '../../src/sync/cachedApi';
import SyncStatusBadge from '../../src/sync/SyncStatusBadge';
import { COLORS, SPACING, RADIUS } from '../../src/theme';
import {
  MapPin, TrendingUp, CheckCircle2, Clock, Target, Truck,
  LogIn, LogOut, Building2, ChevronDown, ChevronRight, Store,
  ShoppingCart, Info, Receipt, X, Phone, Search, ClipboardCheck,
} from 'lucide-react-native';
import { useRouter, useFocusEffect } from 'expo-router';
import HighlightText from '../../src/HighlightText';
import PlanogramModal from '../../src/PlanogramModal';

type Outlet = { id: string; name: string; owner_name: string; phone: string; address: string; channel: string; latitude: number; longitude: number; catalog_ids: string[] };
type RouteCompany = { id: string; name: string; owner_name: string; stores: Outlet[]; store_count: number };

export default function Dashboard() {
  const { user } = useAuth();
  const router = useRouter();
  const [summary, setSummary] = useState<any>(null);
  const [routeCompanies, setRouteCompanies] = useState<RouteCompany[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [checking, setChecking] = useState(false);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [checkingId, setCheckingId] = useState<string | null>(null);
  const [detailsStore, setDetailsStore] = useState<Outlet | null>(null);
  const [pastOrdersStore, setPastOrdersStore] = useState<Outlet | null>(null);
  const [pastOrders, setPastOrders] = useState<any[]>([]);
  const [pastOrdersLoading, setPastOrdersLoading] = useState(false);
  const [query, setQuery] = useState('');
  const [planogramStore, setPlanogramStore] = useState<Outlet | null>(null);

  const load = useCallback(async () => {
    try {
      const [s, cos] = await Promise.all([
        api.get('/analytics/summary').then(r => r.data).catch(() => null),
        cachedApi.beatPlanToday(user?.id || ''),
      ]);
      if (s) setSummary(s);
      setRouteCompanies(cos || []);
      if ((cos || []).length && Object.keys(expanded).length === 0) {
        setExpanded({ [(cos as any[])[0].id]: true });
      }
    } catch (e) {
      console.log('load err', e);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const onRefresh = async () => { setRefreshing(true); await load(); setRefreshing(false); };

  const toggle = (cid: string) => setExpanded(prev => ({ ...prev, [cid]: !prev[cid] }));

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

  const storeCheckIn = async (store: Outlet) => {
    setCheckingId(store.id);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      let lat = store.latitude, lng = store.longitude;
      if (status === 'granted') {
        const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        lat = loc.coords.latitude;
        lng = loc.coords.longitude;
      }
      await api.post('/visits', { outlet_id: store.id, latitude: lat, longitude: lng });
      Alert.alert('Visit Logged', `Checked in at ${store.name}`);
    } catch (e: any) {
      Alert.alert('Error', e?.response?.data?.detail || 'Failed');
    } finally {
      setCheckingId(null);
    }
  };

  const openPastOrders = async (store: Outlet) => {
    setPastOrdersStore(store);
    setPastOrdersLoading(true);
    try {
      const { data } = await api.get(`/outlets/${store.id}/orders`);
      setPastOrders(data);
    } finally { setPastOrdersLoading(false); }
  };

  if (!summary && routeCompanies.length === 0) {
    return <SafeAreaView style={styles.loader}><ActivityIndicator color={COLORS.primary} size="large" /></SafeAreaView>;
  }

  const totalRouteStores = routeCompanies.reduce((s, c) => s + c.store_count, 0);

  const q = query.trim().toLowerCase();
  const filteredCompanies: RouteCompany[] = q
    ? routeCompanies
        .map(c => {
          const companyHit = c.name.toLowerCase().includes(q) || c.owner_name?.toLowerCase().includes(q);
          const matchedStores = c.stores.filter(s =>
            s.name.toLowerCase().includes(q) || s.address.toLowerCase().includes(q)
          );
          if (companyHit) return { ...c, stores: c.stores, store_count: c.stores.length };
          if (matchedStores.length) return { ...c, stores: matchedStores, store_count: matchedStores.length };
          return null;
        })
        .filter((c): c is RouteCompany => c !== null)
    : routeCompanies;

  const isSearching = q.length > 0;
  const totalMatchedStores = filteredCompanies.reduce((s, c) => s + c.store_count, 0);

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView contentContainerStyle={{ padding: SPACING.md, paddingBottom: 40 }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}>
        <View style={styles.headerRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.greeting} testID="dashboard-greeting">Hello, {user?.name?.split(' ')[0] || 'there'}</Text>
            <Text style={styles.role}>{user?.role?.replace('_', ' ').toUpperCase()}</Text>
          </View>
          <SyncStatusBadge />
        </View>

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

        {summary && (
          <View style={styles.grid}>
            <View style={[styles.cell, styles.cellLarge, { backgroundColor: COLORS.primary }]}>
              <TrendingUp color="#fff" size={20} />
              <Text style={[styles.cellLabel, { color: '#cbd5ff' }]}>Revenue</Text>
              <Text style={[styles.cellValue, { color: '#fff' }]} testID="stat-revenue">{(summary.total_revenue || 0).toLocaleString('en-IN')}</Text>
              <View style={styles.progressBar}>
                <View style={[styles.progressFill, { width: `${summary.achievement_pct}%` }]} />
              </View>
              <Text style={styles.progressText}>{summary.achievement_pct}% of {summary.target.toLocaleString('en-IN')} target</Text>
            </View>
            <View style={styles.cell}><Truck color={COLORS.primary} size={20} /><Text style={styles.cellLabel}>Orders</Text><Text style={styles.cellValue} testID="stat-orders">{summary.total_orders}</Text></View>
            <View style={styles.cell}><Clock color={COLORS.warning} size={20} /><Text style={styles.cellLabel}>Pending</Text><Text style={styles.cellValue}>{summary.pending_orders}</Text></View>
            <View style={styles.cell}><MapPin color={COLORS.success} size={20} /><Text style={styles.cellLabel}>Visits</Text><Text style={styles.cellValue}>{summary.visits}</Text></View>
            <View style={styles.cell}><CheckCircle2 color={COLORS.primary} size={20} /><Text style={styles.cellLabel}>Approved</Text><Text style={styles.cellValue}>{summary.approved_orders}</Text></View>
          </View>
        )}

        <View style={styles.sectionRow}>
          <Text style={styles.section}>Today's Route</Text>
          <Text style={styles.sectionMeta}>
            {isSearching
              ? `${filteredCompanies.length} of ${routeCompanies.length} • ${totalMatchedStores} stores`
              : `${routeCompanies.length} companies • ${totalRouteStores} stores`}
          </Text>
        </View>

        <View style={styles.searchBox}>
          <Search color={COLORS.textSecondary} size={18} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search company or store..."
            placeholderTextColor="#A1A1AA"
            value={query}
            onChangeText={setQuery}
            testID="route-search"
          />
          {query.length > 0 && (
            <TouchableOpacity onPress={() => setQuery('')} testID="route-search-clear">
              <X color={COLORS.textSecondary} size={16} />
            </TouchableOpacity>
          )}
        </View>

        {filteredCompanies.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.emptyText}>
              {isSearching ? `No matches for "${query}"` : 'No planned visits for today'}
            </Text>
          </View>
        ) : (
          filteredCompanies.map(company => {
            const open = isSearching || !!expanded[company.id];
            return (
              <View key={company.id} style={styles.companyCard} testID={`route-company-${company.id}`}>
                <TouchableOpacity style={styles.companyHeader} onPress={() => toggle(company.id)} testID={`route-company-toggle-${company.id}`}>
                  <View style={styles.companyIcon}><Building2 color={COLORS.primary} size={18} /></View>
                  <View style={{ flex: 1 }}>
                    <HighlightText text={company.name} query={query} style={styles.companyName} />
                    <Text style={styles.companyMeta}>{company.owner_name} • {company.store_count} {company.store_count === 1 ? 'store' : 'stores'} planned</Text>
                  </View>
                  {open ? <ChevronDown color={COLORS.textSecondary} size={20} /> : <ChevronRight color={COLORS.textSecondary} size={20} />}
                </TouchableOpacity>
                {open && (
                  <View style={styles.storesList}>
                    {company.stores.map(store => (
                      <View key={store.id} style={styles.storeCard} testID={`route-store-${store.id}`}>
                        <View style={styles.storeTop}>
                          <View style={styles.storeIcon}><Store color={COLORS.primary} size={14} /></View>
                          <View style={{ flex: 1 }}>
                            <HighlightText text={store.name} query={query} style={styles.storeName} />
                            <HighlightText text={store.address} query={query} style={styles.storeMeta} numberOfLines={1} />
                          </View>
                          <View style={styles.channelPill}><Text style={styles.channelText}>{store.channel.replace('_', ' ')}</Text></View>
                        </View>
                        <View style={styles.actionsRow}>
                          <TouchableOpacity style={styles.action} onPress={() => router.push({ pathname: '/order/new', params: { outlet_id: store.id } })} testID={`route-order-${store.id}`}>
                            <ShoppingCart color={COLORS.primary} size={14} />
                            <Text style={styles.actionText}>Order</Text>
                          </TouchableOpacity>
                          <TouchableOpacity style={styles.action} onPress={() => storeCheckIn(store)} disabled={checkingId === store.id} testID={`route-checkin-${store.id}`}>
                            <CheckCircle2 color={COLORS.success} size={14} />
                            <Text style={styles.actionText}>{checkingId === store.id ? '…' : 'Check-in'}</Text>
                          </TouchableOpacity>
                          <TouchableOpacity style={styles.action} onPress={() => setPlanogramStore(store)} testID={`route-planogram-${store.id}`}>
                            <ClipboardCheck color={COLORS.primary} size={14} />
                            <Text style={styles.actionText}>Planogram</Text>
                          </TouchableOpacity>
                          <TouchableOpacity style={styles.action} onPress={() => setDetailsStore(store)} testID={`route-details-${store.id}`}>
                            <Info color={COLORS.textSecondary} size={14} />
                            <Text style={styles.actionText}>Details</Text>
                          </TouchableOpacity>
                          <TouchableOpacity style={styles.action} onPress={() => openPastOrders(store)} testID={`route-orders-${store.id}`}>
                            <Receipt color={COLORS.warning} size={14} />
                            <Text style={styles.actionText}>Orders</Text>
                          </TouchableOpacity>
                        </View>
                      </View>
                    ))}
                  </View>
                )}
              </View>
            );
          })
        )}

        <TouchableOpacity style={styles.cta} onPress={() => router.push('/order/new')} testID="cta-new-order">
          <Target color="#fff" size={18} />
          <Text style={styles.ctaText}>Create New Order</Text>
        </TouchableOpacity>
      </ScrollView>

      <Modal visible={!!detailsStore} transparent animationType="slide" onRequestClose={() => setDetailsStore(null)}>
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Store Details</Text>
              <TouchableOpacity onPress={() => setDetailsStore(null)} testID="route-close-details"><X color={COLORS.textPrimary} size={22} /></TouchableOpacity>
            </View>
            {detailsStore && (
              <View style={{ padding: SPACING.md, gap: 14 }}>
                <Text style={styles.detailName}>{detailsStore.name}</Text>
                <View style={styles.detailRow}><Store color={COLORS.textSecondary} size={16} /><Text style={styles.detailText}>{detailsStore.owner_name}</Text></View>
                <View style={styles.detailRow}><Phone color={COLORS.textSecondary} size={16} /><Text style={styles.detailText}>{detailsStore.phone}</Text></View>
                <View style={styles.detailRow}><MapPin color={COLORS.textSecondary} size={16} /><Text style={styles.detailText}>{detailsStore.address}</Text></View>
                <View style={styles.detailRow}><Building2 color={COLORS.textSecondary} size={16} /><Text style={styles.detailText}>Channel: {detailsStore.channel.replace('_', ' ')}</Text></View>
              </View>
            )}
          </View>
        </View>
      </Modal>

      <Modal visible={!!pastOrdersStore} transparent animationType="slide" onRequestClose={() => setPastOrdersStore(null)}>
        <View style={styles.modalBg}>
          <View style={[styles.modalCard, { height: '75%' }]}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Past Orders</Text>
              <TouchableOpacity onPress={() => setPastOrdersStore(null)} testID="route-close-past-orders"><X color={COLORS.textPrimary} size={22} /></TouchableOpacity>
            </View>
            {pastOrdersStore && <Text style={styles.modalSub}>{pastOrdersStore.name}</Text>}
            {pastOrdersLoading ? (
              <ActivityIndicator color={COLORS.primary} style={{ marginTop: 30 }} />
            ) : (
              <FlatList
                data={pastOrders}
                keyExtractor={(o) => o.id}
                contentContainerStyle={{ padding: SPACING.md, gap: 8 }}
                renderItem={({ item }) => (
                  <View style={styles.orderRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.orderDate}>{new Date(item.created_at).toLocaleDateString()}</Text>
                      <Text style={styles.orderItems} numberOfLines={1}>{item.items.length} items • by {item.sales_rep_name}</Text>
                    </View>
                    <View style={{ alignItems: 'flex-end' }}>
                      <Text style={styles.orderTotal}>{item.total.toLocaleString('en-IN')}</Text>
                      <Text style={[styles.orderStatus, item.status === 'approved' && { color: COLORS.success }, item.status === 'rejected' && { color: COLORS.danger }]}>{item.status}</Text>
                    </View>
                  </View>
                )}
                ListEmptyComponent={<Text style={styles.emptyMsg}>No past orders for this store</Text>}
              />
            )}
          </View>
        </View>
      </Modal>

      <PlanogramModal visible={!!planogramStore} store={planogramStore} onClose={() => setPlanogramStore(null)} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  loader: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: COLORS.background },
  greeting: { fontSize: 28, fontWeight: '800', color: COLORS.textPrimary },
  role: { fontSize: 12, fontWeight: '700', color: COLORS.primary, letterSpacing: 1.2, marginBottom: SPACING.md },
  headerRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, marginBottom: 4 },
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
  sectionRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', marginTop: SPACING.lg, marginBottom: SPACING.sm },
  section: { fontSize: 18, fontWeight: '700', color: COLORS.textPrimary },
  sectionMeta: { fontSize: 11, color: COLORS.textSecondary },
  searchBox: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: COLORS.surface, borderRadius: RADIUS.md, paddingHorizontal: 12, height: 44, borderWidth: 1, borderColor: COLORS.border, marginBottom: SPACING.sm },
  searchInput: { flex: 1, color: COLORS.textPrimary, fontSize: 14 },
  empty: { padding: 24, alignItems: 'center', backgroundColor: COLORS.surface, borderRadius: RADIUS.md },
  emptyText: { color: COLORS.textSecondary },
  companyCard: { backgroundColor: COLORS.surfaceElevated, borderRadius: RADIUS.lg, borderWidth: 1, borderColor: COLORS.border, overflow: 'hidden', marginBottom: 8 },
  companyHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: SPACING.md },
  companyIcon: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#EEF2FF', alignItems: 'center', justifyContent: 'center' },
  companyName: { fontSize: 15, fontWeight: '800', color: COLORS.textPrimary },
  companyMeta: { fontSize: 11, color: COLORS.textSecondary, marginTop: 2 },
  storesList: { borderTopWidth: 1, borderTopColor: COLORS.border, padding: SPACING.md, gap: 8, backgroundColor: COLORS.surface },
  storeCard: { backgroundColor: COLORS.surfaceElevated, borderRadius: RADIUS.md, padding: 10, borderWidth: 1, borderColor: COLORS.border, gap: 8 },
  storeTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  storeIcon: { width: 28, height: 28, borderRadius: 14, backgroundColor: '#EEF2FF', alignItems: 'center', justifyContent: 'center' },
  storeName: { fontSize: 13, fontWeight: '700', color: COLORS.textPrimary },
  storeMeta: { fontSize: 10, color: COLORS.textSecondary, marginTop: 2 },
  channelPill: { backgroundColor: '#EEF2FF', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 },
  channelText: { fontSize: 9, color: COLORS.primary, fontWeight: '700' },
  actionsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  action: { flexBasis: '32%', flexGrow: 1, minHeight: 48, paddingVertical: 8, borderRadius: RADIUS.sm, backgroundColor: COLORS.surface, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: COLORS.border, gap: 2, flexDirection: 'column' },
  actionText: { fontSize: 10, fontWeight: '700', color: COLORS.textPrimary },
  cta: { marginTop: SPACING.lg, height: 52, backgroundColor: COLORS.primary, borderRadius: RADIUS.md, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  ctaText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  modalBg: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' },
  modalCard: { backgroundColor: COLORS.background, borderTopLeftRadius: 20, borderTopRightRadius: 20, maxHeight: '90%' },
  modalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: SPACING.md, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  modalTitle: { fontSize: 18, fontWeight: '800', color: COLORS.textPrimary },
  modalSub: { fontSize: 13, color: COLORS.textSecondary, paddingHorizontal: SPACING.md, paddingTop: 8 },
  detailName: { fontSize: 18, fontWeight: '800', color: COLORS.textPrimary, marginBottom: 4 },
  detailRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  detailText: { fontSize: 13, color: COLORS.textPrimary, flex: 1 },
  orderRow: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, backgroundColor: COLORS.surfaceElevated, borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.border },
  orderDate: { fontSize: 13, fontWeight: '700', color: COLORS.textPrimary },
  orderItems: { fontSize: 11, color: COLORS.textSecondary, marginTop: 2 },
  orderTotal: { fontSize: 14, fontWeight: '800', color: COLORS.textPrimary },
  orderStatus: { fontSize: 10, color: COLORS.warning, fontWeight: '700', textTransform: 'uppercase', marginTop: 2 },
  emptyMsg: { textAlign: 'center', color: COLORS.textSecondary, marginTop: 40 },
});
