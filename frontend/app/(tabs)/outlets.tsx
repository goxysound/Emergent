import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Alert, ActivityIndicator, Modal, FlatList, RefreshControl, TextInput } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useFocusEffect } from 'expo-router';
import * as Location from 'expo-location';
import { api } from '../../src/api';
import { COLORS, SPACING, RADIUS } from '../../src/theme';
import { Building2, ChevronDown, ChevronRight, Store, MapPin, Phone, ShoppingCart, CheckCircle2, Info, Receipt, X, Search, ClipboardCheck, ListChecks, Check } from 'lucide-react-native';
import HighlightText from '../../src/HighlightText';
import PlanogramModal from '../../src/PlanogramModal';
import { useAuth } from '../../src/AuthContext';
import { cachedApi } from '../../src/sync/cachedApi';
import SyncStatusBadge from '../../src/sync/SyncStatusBadge';

type Outlet = { id: string; name: string; owner_name: string; phone: string; address: string; channel: string; latitude: number; longitude: number; catalog_ids: string[]; company_id?: string | null; planogram_ids?: string[]; questionnaire_ids?: string[] };
type Company = { id: string; name: string; owner_name: string; contact_phone: string; headquarters: string; stores: Outlet[]; store_count: number };
type Planogram = { id: string; name: string; category: string };
type Questionnaire = { id: string; name: string; description?: string };

export default function CompaniesScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const canManage = user?.role === 'admin' || user?.role === 'manager';
  const [companies, setCompanies] = useState<Company[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [checkingId, setCheckingId] = useState<string | null>(null);
  const [detailsStore, setDetailsStore] = useState<Outlet | null>(null);
  const [pastOrdersStore, setPastOrdersStore] = useState<Outlet | null>(null);
  const [pastOrders, setPastOrders] = useState<any[]>([]);
  const [pastOrdersLoading, setPastOrdersLoading] = useState(false);
  const [query, setQuery] = useState('');
  const [planogramStore, setPlanogramStore] = useState<Outlet | null>(null);
  // Admin/manager assignment state
  const [assignMode, setAssignMode] = useState<'planograms' | 'questionnaires' | null>(null);
  const [allPlanograms, setAllPlanograms] = useState<Planogram[]>([]);
  const [allQuestionnaires, setAllQuestionnaires] = useState<Questionnaire[]>([]);
  const [assignSaving, setAssignSaving] = useState(false);
  const [tempSelectedIds, setTempSelectedIds] = useState<string[]>([]);

  const load = useCallback(async () => {
    try {
      const data = await cachedApi.companiesWithStores();
      setCompanies(data);
      // Auto-expand first company
      if (data.length && Object.keys(expanded).length === 0) {
        setExpanded({ [data[0].id]: true });
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const toggle = (cid: string) => setExpanded(prev => ({ ...prev, [cid]: !prev[cid] }));

  const checkIn = async (store: Outlet) => {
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
      Alert.alert('Error', e?.response?.data?.detail || 'Failed to check in');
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

  const openAssign = async (mode: 'planograms' | 'questionnaires') => {
    if (!detailsStore) return;
    setAssignMode(mode);
    setTempSelectedIds(mode === 'planograms' ? (detailsStore.planogram_ids || []) : (detailsStore.questionnaire_ids || []));
    try {
      if (mode === 'planograms' && allPlanograms.length === 0) {
        const { data } = await api.get('/planograms');
        setAllPlanograms(data);
      } else if (mode === 'questionnaires' && allQuestionnaires.length === 0) {
        const { data } = await api.get('/questionnaires');
        setAllQuestionnaires(data);
      }
    } catch (e: any) {
      Alert.alert('Error', e?.response?.data?.detail || 'Failed to load');
    }
  };

  const toggleTempId = (id: string) => {
    setTempSelectedIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  };

  const saveAssignment = async () => {
    if (!detailsStore || !assignMode) return;
    setAssignSaving(true);
    try {
      if (assignMode === 'planograms') {
        await api.patch(`/outlets/${detailsStore.id}/planograms`, { planogram_ids: tempSelectedIds });
      } else {
        await api.patch(`/outlets/${detailsStore.id}/questionnaires`, { questionnaire_ids: tempSelectedIds });
      }
      // Update local company state
      setCompanies(prev => prev.map(c => ({
        ...c,
        stores: c.stores.map(s => s.id === detailsStore.id
          ? { ...s, [assignMode === 'planograms' ? 'planogram_ids' : 'questionnaire_ids']: tempSelectedIds }
          : s)
      })));
      setDetailsStore(prev => prev ? { ...prev, [assignMode === 'planograms' ? 'planogram_ids' : 'questionnaire_ids']: tempSelectedIds } as Outlet : prev);
      setAssignMode(null);
    } catch (e: any) {
      Alert.alert('Error', e?.response?.data?.detail || 'Failed to save');
    } finally {
      setAssignSaving(false);
    }
  };

  if (loading) return <SafeAreaView style={styles.loader}><ActivityIndicator color={COLORS.primary} size="large" /></SafeAreaView>;

  const totalStores = companies.reduce((s, c) => s + c.store_count, 0);
  const q = query.trim().toLowerCase();
  const filteredCompanies: Company[] = q
    ? companies
        .map(c => {
          const companyHit = c.name.toLowerCase().includes(q) || c.owner_name?.toLowerCase().includes(q);
          const matched = c.stores.filter(s => s.name.toLowerCase().includes(q) || s.address.toLowerCase().includes(q));
          if (companyHit) return { ...c, stores: c.stores, store_count: c.stores.length };
          if (matched.length) return { ...c, stores: matched, store_count: matched.length };
          return null;
        })
        .filter((c): c is Company => c !== null)
    : companies;
  const isSearching = q.length > 0;
  const totalMatchedStores = filteredCompanies.reduce((s, c) => s + c.store_count, 0);

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={{ padding: SPACING.md, paddingBottom: 4 }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
          <View style={{ flex: 1 }}>
            <Text style={styles.title} testID="companies-title">Companies</Text>
            <Text style={styles.subtitle}>
              {isSearching
                ? `${filteredCompanies.length} of ${companies.length} • ${totalMatchedStores} stores`
                : `${companies.length} owners • ${totalStores} stores`}
            </Text>
          </View>
          <SyncStatusBadge />
        </View>
        <View style={styles.searchBox}>
          <Search color={COLORS.textSecondary} size={18} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search company or store..."
            placeholderTextColor="#A1A1AA"
            value={query}
            onChangeText={setQuery}
            testID="companies-search"
          />
          {query.length > 0 && (
            <TouchableOpacity onPress={() => setQuery('')} testID="companies-search-clear">
              <X color={COLORS.textSecondary} size={16} />
            </TouchableOpacity>
          )}
        </View>
      </View>
      <ScrollView
        contentContainerStyle={{ padding: SPACING.md, paddingBottom: 40, gap: 10 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} />}
      >
        {filteredCompanies.length === 0 ? (
          <View style={styles.emptySearch}>
            <Text style={styles.emptySearchText}>
              {isSearching ? `No matches for "${query}"` : 'No companies yet'}
            </Text>
          </View>
        ) : filteredCompanies.map(company => {
          const open = isSearching || !!expanded[company.id];
          return (
            <View key={company.id} style={styles.companyCard} testID={`company-${company.id}`}>
              <TouchableOpacity style={styles.companyHeader} onPress={() => toggle(company.id)} testID={`company-toggle-${company.id}`}>
                <View style={styles.companyIcon}><Building2 color={COLORS.primary} size={20} /></View>
                <View style={{ flex: 1 }}>
                  <HighlightText text={company.name} query={query} style={styles.companyName} />
                  <Text style={styles.companyMeta}>{company.owner_name} • {company.store_count} {company.store_count === 1 ? 'store' : 'stores'}</Text>
                </View>
                {open ? <ChevronDown color={COLORS.textSecondary} size={20} /> : <ChevronRight color={COLORS.textSecondary} size={20} />}
              </TouchableOpacity>

              {open && (
                <View style={styles.storesList}>
                  {company.stores.map(store => (
                    <View key={store.id} style={styles.storeCard} testID={`store-${store.id}`}>
                      <View style={styles.storeTop}>
                        <View style={styles.storeIcon}><Store color={COLORS.primary} size={16} /></View>
                        <View style={{ flex: 1 }}>
                          <HighlightText text={store.name} query={query} style={styles.storeName} />
                          <HighlightText text={store.address} query={query} style={styles.storeMeta} numberOfLines={1} />
                        </View>
                        <View style={styles.channelPill}><Text style={styles.channelText}>{store.channel.replace('_', ' ')}</Text></View>
                      </View>

                      <View style={styles.actionsRow}>
                        <TouchableOpacity
                          style={styles.action}
                          onPress={() => router.push({ pathname: '/order/new', params: { outlet_id: store.id } })}
                          testID={`action-order-${store.id}`}
                        >
                          <ShoppingCart color={COLORS.primary} size={16} />
                          <Text style={styles.actionText}>Order</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={styles.action}
                          onPress={() => checkIn(store)}
                          disabled={checkingId === store.id}
                          testID={`action-checkin-${store.id}`}
                        >
                          <CheckCircle2 color={COLORS.success} size={16} />
                          <Text style={styles.actionText}>{checkingId === store.id ? '…' : 'Check-in'}</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={styles.action}
                          onPress={() => setPlanogramStore(store)}
                          testID={`action-planogram-${store.id}`}
                        >
                          <ClipboardCheck color={COLORS.primary} size={16} />
                          <Text style={styles.actionText}>Planogram</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={styles.action}
                          onPress={() => setDetailsStore(store)}
                          testID={`action-details-${store.id}`}
                        >
                          <Info color={COLORS.textSecondary} size={16} />
                          <Text style={styles.actionText}>Details</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={styles.action}
                          onPress={() => openPastOrders(store)}
                          testID={`action-orders-${store.id}`}
                        >
                          <Receipt color={COLORS.warning} size={16} />
                          <Text style={styles.actionText}>Orders</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  ))}
                </View>
              )}
            </View>
          );
        })}
      </ScrollView>

      {/* Store Details Modal */}
      <Modal visible={!!detailsStore} transparent animationType="slide" onRequestClose={() => setDetailsStore(null)}>
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Store Details</Text>
              <TouchableOpacity onPress={() => setDetailsStore(null)} testID="close-details"><X color={COLORS.textPrimary} size={22} /></TouchableOpacity>
            </View>
            {detailsStore && (
              <View style={{ padding: SPACING.md, gap: 14 }}>
                <Text style={styles.detailName}>{detailsStore.name}</Text>
                <View style={styles.detailRow}><Store color={COLORS.textSecondary} size={16} /><Text style={styles.detailText}>{detailsStore.owner_name}</Text></View>
                <View style={styles.detailRow}><Phone color={COLORS.textSecondary} size={16} /><Text style={styles.detailText}>{detailsStore.phone}</Text></View>
                <View style={styles.detailRow}><MapPin color={COLORS.textSecondary} size={16} /><Text style={styles.detailText}>{detailsStore.address}</Text></View>
                <View style={styles.detailRow}><Building2 color={COLORS.textSecondary} size={16} /><Text style={styles.detailText}>Channel: {detailsStore.channel.replace('_', ' ')}</Text></View>
                <Text style={styles.detailSection}>Catalogs: {detailsStore.catalog_ids?.length || 0}  •  Planograms: {detailsStore.planogram_ids?.length || 0}  •  Questionnaires: {detailsStore.questionnaire_ids?.length || 0}</Text>
                {canManage && (
                  <View style={{ gap: 8, marginTop: 4 }}>
                    <TouchableOpacity style={styles.manageBtn} onPress={() => openAssign('planograms')} testID="store-assign-planograms">
                      <ClipboardCheck color={COLORS.primary} size={18} />
                      <Text style={styles.manageBtnText}>Assign Planograms ({detailsStore.planogram_ids?.length || 0})</Text>
                      <ChevronRight color={COLORS.textSecondary} size={18} />
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.manageBtn} onPress={() => openAssign('questionnaires')} testID="store-assign-questionnaires">
                      <ListChecks color={COLORS.primary} size={18} />
                      <Text style={styles.manageBtnText}>Assign Questionnaires ({detailsStore.questionnaire_ids?.length || 0})</Text>
                      <ChevronRight color={COLORS.textSecondary} size={18} />
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            )}
          </View>
        </View>
      </Modal>

      {/* Past Orders Modal */}
      <Modal visible={!!pastOrdersStore} transparent animationType="slide" onRequestClose={() => setPastOrdersStore(null)}>
        <View style={styles.modalBg}>
          <View style={[styles.modalCard, { height: '75%' }]}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Past Orders</Text>
              <TouchableOpacity onPress={() => setPastOrdersStore(null)} testID="close-past-orders"><X color={COLORS.textPrimary} size={22} /></TouchableOpacity>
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

      {/* Assign Planograms / Questionnaires Modal */}
      <Modal visible={!!assignMode} transparent animationType="slide" onRequestClose={() => setAssignMode(null)}>
        <View style={styles.modalBg}>
          <View style={[styles.modalCard, { height: '80%' }]}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{assignMode === 'planograms' ? 'Assign Planograms' : 'Assign Questionnaires'}</Text>
              <TouchableOpacity onPress={() => setAssignMode(null)} testID="close-assign"><X color={COLORS.textPrimary} size={22} /></TouchableOpacity>
            </View>
            {detailsStore && <Text style={styles.modalSub}>{detailsStore.name}</Text>}
            <FlatList
              data={assignMode === 'planograms' ? allPlanograms : allQuestionnaires}
              keyExtractor={(it: any) => it.id}
              contentContainerStyle={{ padding: SPACING.md, gap: 8, paddingBottom: 100 }}
              renderItem={({ item }: any) => {
                const checked = tempSelectedIds.includes(item.id);
                return (
                  <TouchableOpacity
                    style={[styles.assignRow, checked && { borderColor: COLORS.primary, backgroundColor: '#EEF2FF' }]}
                    onPress={() => toggleTempId(item.id)}
                    testID={`assign-item-${item.id}`}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={styles.assignName}>{item.name}</Text>
                      {assignMode === 'planograms' && item.category ? (
                        <Text style={styles.assignMeta}>{item.category.toUpperCase()}</Text>
                      ) : null}
                      {assignMode === 'questionnaires' && item.description ? (
                        <Text style={styles.assignMeta} numberOfLines={2}>{item.description}</Text>
                      ) : null}
                    </View>
                    <View style={[styles.check, checked && { backgroundColor: COLORS.primary, borderColor: COLORS.primary }]}>
                      {checked && <Check color="#fff" size={14} />}
                    </View>
                  </TouchableOpacity>
                );
              }}
              ListEmptyComponent={
                <View style={{ alignItems: 'center', padding: 24 }}>
                  <Text style={{ color: COLORS.textSecondary }}>
                    No {assignMode === 'planograms' ? 'planograms' : 'questionnaires'} available. Create one first.
                  </Text>
                </View>
              }
            />
            <View style={styles.saveBar}>
              <TouchableOpacity
                style={[styles.saveBtn, assignSaving && { opacity: 0.5 }]}
                onPress={saveAssignment}
                disabled={assignSaving}
                testID="save-assign"
              >
                {assignSaving ? <ActivityIndicator color="#fff" /> : (
                  <>
                    <Check color="#fff" size={18} />
                    <Text style={styles.saveBtnText}>Save ({tempSelectedIds.length} selected)</Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  loader: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: COLORS.background },
  title: { fontSize: 24, fontWeight: '800', color: COLORS.textPrimary },
  subtitle: { fontSize: 12, color: COLORS.textSecondary, marginTop: 2, marginBottom: SPACING.sm },
  searchBox: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: COLORS.surface, borderRadius: RADIUS.md, paddingHorizontal: 12, height: 44, borderWidth: 1, borderColor: COLORS.border },
  searchInput: { flex: 1, color: COLORS.textPrimary, fontSize: 14 },
  emptySearch: { padding: 24, alignItems: 'center', backgroundColor: COLORS.surface, borderRadius: RADIUS.md },
  emptySearchText: { color: COLORS.textSecondary },
  companyCard: { backgroundColor: COLORS.surfaceElevated, borderRadius: RADIUS.lg, borderWidth: 1, borderColor: COLORS.border, overflow: 'hidden' },
  companyHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: SPACING.md },
  companyIcon: { width: 42, height: 42, borderRadius: 21, backgroundColor: '#EEF2FF', alignItems: 'center', justifyContent: 'center' },
  companyName: { fontSize: 16, fontWeight: '800', color: COLORS.textPrimary },
  companyMeta: { fontSize: 12, color: COLORS.textSecondary, marginTop: 2 },
  storesList: { borderTopWidth: 1, borderTopColor: COLORS.border, padding: SPACING.md, gap: 10, backgroundColor: COLORS.surface },
  storeCard: { backgroundColor: COLORS.surfaceElevated, borderRadius: RADIUS.md, padding: 12, borderWidth: 1, borderColor: COLORS.border, gap: 10 },
  storeTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  storeIcon: { width: 32, height: 32, borderRadius: 16, backgroundColor: '#EEF2FF', alignItems: 'center', justifyContent: 'center' },
  storeName: { fontSize: 14, fontWeight: '700', color: COLORS.textPrimary },
  storeMeta: { fontSize: 11, color: COLORS.textSecondary, marginTop: 2 },
  channelPill: { backgroundColor: '#EEF2FF', paddingHorizontal: 7, paddingVertical: 3, borderRadius: 4 },
  channelText: { fontSize: 9, color: COLORS.primary, fontWeight: '700' },
  actionsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 4, marginTop: 4 },
  action: { flexBasis: '32%', flexGrow: 1, minHeight: 48, paddingVertical: 8, borderRadius: RADIUS.sm, backgroundColor: COLORS.surface, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: COLORS.border, gap: 2 },
  actionText: { fontSize: 11, fontWeight: '700', color: COLORS.textPrimary },
  modalBg: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' },
  modalCard: { backgroundColor: COLORS.background, borderTopLeftRadius: 20, borderTopRightRadius: 20, maxHeight: '90%' },
  modalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: SPACING.md, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  modalTitle: { fontSize: 18, fontWeight: '800', color: COLORS.textPrimary },
  modalSub: { fontSize: 13, color: COLORS.textSecondary, paddingHorizontal: SPACING.md, paddingTop: 8 },
  detailName: { fontSize: 18, fontWeight: '800', color: COLORS.textPrimary, marginBottom: 4 },
  detailRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  detailText: { fontSize: 13, color: COLORS.textPrimary, flex: 1 },
  detailSection: { fontSize: 12, color: COLORS.textSecondary, marginTop: 6, paddingTop: 10, borderTopWidth: 1, borderTopColor: COLORS.border },
  orderRow: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, backgroundColor: COLORS.surfaceElevated, borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.border },
  orderDate: { fontSize: 13, fontWeight: '700', color: COLORS.textPrimary },
  orderItems: { fontSize: 11, color: COLORS.textSecondary, marginTop: 2 },
  orderTotal: { fontSize: 14, fontWeight: '800', color: COLORS.textPrimary },
  orderStatus: { fontSize: 10, color: COLORS.warning, fontWeight: '700', textTransform: 'uppercase', marginTop: 2 },
  emptyMsg: { textAlign: 'center', color: COLORS.textSecondary, marginTop: 40 },
  manageBtn: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surfaceElevated },
  manageBtnText: { flex: 1, fontSize: 14, fontWeight: '700', color: COLORS.textPrimary },
  assignRow: { flexDirection: 'row', alignItems: 'center', padding: 14, borderRadius: RADIUS.md, borderWidth: 1.5, borderColor: COLORS.border, backgroundColor: COLORS.surfaceElevated },
  assignName: { fontSize: 14, fontWeight: '700', color: COLORS.textPrimary },
  assignMeta: { fontSize: 11, color: COLORS.textSecondary, marginTop: 2 },
  check: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: COLORS.border, alignItems: 'center', justifyContent: 'center' },
  saveBar: { position: 'absolute', left: 0, right: 0, bottom: 0, padding: SPACING.md, backgroundColor: COLORS.background, borderTopWidth: 1, borderTopColor: COLORS.border },
  saveBtn: { height: 52, backgroundColor: COLORS.primary, borderRadius: RADIUS.md, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  saveBtnText: { color: '#fff', fontSize: 15, fontWeight: '700' },
});
