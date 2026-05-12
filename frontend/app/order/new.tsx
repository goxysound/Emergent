import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput, Alert, ActivityIndicator, Modal, FlatList } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { api } from '../../src/api';
import { COLORS, SPACING, RADIUS } from '../../src/theme';
import { X, Plus, Minus, ShoppingCart, Check } from 'lucide-react-native';

type Item = { product_id: string; product_name: string; quantity: number; price: number };

export default function NewOrder() {
  const router = useRouter();
  const params = useLocalSearchParams<{ outlet_id?: string }>();
  const insets = useSafeAreaInsets();
  const [outlets, setOutlets] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [selectedOutlet, setSelectedOutlet] = useState<any>(null);
  const [cart, setCart] = useState<Record<string, Item>>({});
  const [loading, setLoading] = useState(true);
  const [productsLoading, setProductsLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [showOutletPicker, setShowOutletPicker] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const o = await api.get('/outlets');
        setOutlets(o.data);
        if (params.outlet_id) {
          const pre = o.data.find((x: any) => x.id === params.outlet_id);
          if (pre) setSelectedOutlet(pre);
        }
      } finally { setLoading(false); }
    })();
  }, [params.outlet_id]);

  useEffect(() => {
    if (!selectedOutlet) { setProducts([]); return; }
    (async () => {
      setProductsLoading(true);
      try {
        const { data } = await api.get(`/outlets/${selectedOutlet.id}/products`);
        setProducts(data);
        // Drop any cart items not in the new outlet's catalog
        setCart(prev => {
          const allowed = new Set(data.map((p: any) => p.id));
          const next: Record<string, Item> = {};
          Object.entries(prev).forEach(([k, v]) => { if (allowed.has(k)) next[k] = v; });
          return next;
        });
      } finally { setProductsLoading(false); }
    })();
  }, [selectedOutlet]);

  const addItem = (p: any) => {
    setCart(prev => ({
      ...prev,
      [p.id]: {
        product_id: p.id, product_name: p.name, price: p.price,
        quantity: (prev[p.id]?.quantity || 0) + 1,
      },
    }));
  };

  const removeItem = (pid: string) => {
    setCart(prev => {
      const copy = { ...prev };
      if (!copy[pid]) return copy;
      if (copy[pid].quantity <= 1) delete copy[pid];
      else copy[pid] = { ...copy[pid], quantity: copy[pid].quantity - 1 };
      return copy;
    });
  };

  const items = Object.values(cart);
  const total = items.reduce((s, it) => s + it.quantity * it.price, 0);

  const submit = async () => {
    if (!selectedOutlet) { Alert.alert('Select outlet', 'Please select an outlet'); return; }
    if (items.length === 0) { Alert.alert('Empty cart', 'Add at least one product'); return; }
    setSubmitting(true);
    try {
      await api.post('/orders', { outlet_id: selectedOutlet.id, items });
      Alert.alert('Order Placed', 'Your order was submitted successfully', [
        { text: 'OK', onPress: () => router.back() },
      ]);
    } catch (e: any) {
      Alert.alert('Error', e?.response?.data?.detail || 'Failed');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <SafeAreaView style={styles.loader}><ActivityIndicator color={COLORS.primary} size="large" /></SafeAreaView>;

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} testID="close-order"><X color={COLORS.textPrimary} size={24} /></TouchableOpacity>
        <Text style={styles.title}>New Order</Text>
        <View style={{ width: 24 }} />
      </View>

      <ScrollView contentContainerStyle={{ padding: SPACING.md, paddingBottom: 160 }}>
        <Text style={styles.label}>OUTLET</Text>
        <TouchableOpacity style={styles.outletSelector} onPress={() => setShowOutletPicker(true)} testID="select-outlet">
          <Text style={[styles.outletSelText, !selectedOutlet && { color: '#A1A1AA' }]}>
            {selectedOutlet ? selectedOutlet.name : 'Tap to select outlet'}
          </Text>
        </TouchableOpacity>

        <Text style={[styles.label, { marginTop: SPACING.md }]}>PRODUCTS</Text>
        {!selectedOutlet ? (
          <View style={styles.emptyProducts}>
            <Text style={styles.emptyProductsText}>Select an outlet first to see available products from its assigned catalogs.</Text>
          </View>
        ) : productsLoading ? (
          <ActivityIndicator color={COLORS.primary} style={{ marginTop: 20 }} />
        ) : products.length === 0 ? (
          <View style={styles.emptyProducts}>
            <Text style={styles.emptyProductsText}>No catalogs assigned to this outlet yet.</Text>
          </View>
        ) : products.map(p => {
          const qty = cart[p.id]?.quantity || 0;
          return (
            <View key={p.id} style={styles.pRow} testID={`prod-${p.sku}`}>
              <View style={{ flex: 1 }}>
                <Text style={styles.pName}>{p.name}</Text>
                <Text style={styles.pMeta}>{p.sku} • {p.price}</Text>
              </View>
              {qty === 0 ? (
                <TouchableOpacity style={styles.addBtn} onPress={() => addItem(p)} testID={`add-${p.sku}`}>
                  <Plus color="#fff" size={16} />
                </TouchableOpacity>
              ) : (
                <View style={styles.qtyBox}>
                  <TouchableOpacity onPress={() => removeItem(p.id)} testID={`dec-${p.sku}`}><Minus color={COLORS.primary} size={16} /></TouchableOpacity>
                  <Text style={styles.qtyText}>{qty}</Text>
                  <TouchableOpacity onPress={() => addItem(p)} testID={`inc-${p.sku}`}><Plus color={COLORS.primary} size={16} /></TouchableOpacity>
                </View>
              )}
            </View>
          );
        })}
      </ScrollView>

      {/* Summary bar */}
      <View style={[styles.summary, { paddingBottom: 16 + insets.bottom }]}>
        <View style={styles.summaryRow}>
          <ShoppingCart color={COLORS.textPrimary} size={18} />
          <Text style={styles.summaryText}>{items.length} items</Text>
          <Text style={styles.summaryTotal}>{total.toLocaleString('en-IN')}</Text>
        </View>
        <TouchableOpacity style={[styles.submitBtn, submitting && { opacity: 0.6 }]} onPress={submit} disabled={submitting} testID="submit-order">
          <Check color="#fff" size={18} />
          <Text style={styles.submitText}>{submitting ? 'Submitting…' : 'Place Order'}</Text>
        </TouchableOpacity>
      </View>

      {/* Outlet picker modal */}
      <Modal visible={showOutletPicker} transparent animationType="slide" onRequestClose={() => setShowOutletPicker(false)}>
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            <View style={styles.header}>
              <TouchableOpacity onPress={() => setShowOutletPicker(false)}><X color={COLORS.textPrimary} size={24} /></TouchableOpacity>
              <Text style={styles.title}>Select Outlet</Text>
              <View style={{ width: 24 }} />
            </View>
            <FlatList
              data={outlets}
              keyExtractor={(o) => o.id}
              contentContainerStyle={{ padding: SPACING.md, gap: 8 }}
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={styles.outletOption}
                  onPress={() => { setSelectedOutlet(item); setShowOutletPicker(false); }}
                  testID={`pick-outlet-${item.id}`}
                >
                  <Text style={styles.oOptName}>{item.name}</Text>
                  <Text style={styles.oOptAddr} numberOfLines={1}>{item.address}</Text>
                </TouchableOpacity>
              )}
            />
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  loader: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: COLORS.background },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: SPACING.md, paddingVertical: SPACING.md, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  title: { fontSize: 18, fontWeight: '800', color: COLORS.textPrimary },
  label: { fontSize: 11, fontWeight: '700', color: COLORS.textSecondary, letterSpacing: 1, marginBottom: 8 },
  outletSelector: { height: 52, backgroundColor: COLORS.surface, borderRadius: RADIUS.md, paddingHorizontal: 14, justifyContent: 'center', borderWidth: 1, borderColor: COLORS.border },
  outletSelText: { fontSize: 15, color: COLORS.textPrimary, fontWeight: '600' },
  emptyProducts: { padding: 24, borderRadius: RADIUS.md, backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border, alignItems: 'center', marginTop: 4 },
  emptyProductsText: { fontSize: 13, color: COLORS.textSecondary, textAlign: 'center' },
  pRow: { flexDirection: 'row', alignItems: 'center', padding: 12, backgroundColor: COLORS.surfaceElevated, borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.border, marginBottom: 8 },
  pName: { fontSize: 14, fontWeight: '700', color: COLORS.textPrimary },
  pMeta: { fontSize: 12, color: COLORS.textSecondary, marginTop: 2 },
  addBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: COLORS.primary, alignItems: 'center', justifyContent: 'center' },
  qtyBox: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 10, height: 36, borderRadius: 18, backgroundColor: '#EEF2FF' },
  qtyText: { fontSize: 15, fontWeight: '800', color: COLORS.primary, minWidth: 20, textAlign: 'center' },
  summary: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: COLORS.surfaceElevated, borderTopWidth: 1, borderTopColor: COLORS.border, padding: SPACING.md, gap: 10 },
  summaryRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  summaryText: { fontSize: 13, color: COLORS.textSecondary, flex: 1 },
  summaryTotal: { fontSize: 18, fontWeight: '800', color: COLORS.textPrimary },
  submitBtn: { height: 52, backgroundColor: COLORS.primary, borderRadius: RADIUS.md, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  submitText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  modalBg: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' },
  modalCard: { backgroundColor: COLORS.background, borderTopLeftRadius: 20, borderTopRightRadius: 20, height: '80%' },
  outletOption: { padding: 14, backgroundColor: COLORS.surface, borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.border },
  oOptName: { fontSize: 15, fontWeight: '700', color: COLORS.textPrimary },
  oOptAddr: { fontSize: 12, color: COLORS.textSecondary, marginTop: 2 },
});
