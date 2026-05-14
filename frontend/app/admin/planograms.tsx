import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput, Alert, ActivityIndicator, Modal, FlatList, Image } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useFocusEffect } from 'expo-router';
import { api } from '../../src/api';
import { COLORS, SPACING, RADIUS } from '../../src/theme';
import { useAuth } from '../../src/AuthContext';
import { Plus, ChevronLeft, X, Check, Trash2, Store as StoreIcon, ClipboardCheck } from 'lucide-react-native';

type Planogram = { id: string; name: string; category: string; image_url: string; description?: string };
type Outlet = { id: string; name: string; channel: string; planogram_ids: string[] };

export default function AdminPlanograms() {
  const router = useRouter();
  const { user } = useAuth();
  const canManage = user?.role === 'admin' || user?.role === 'manager';
  const [planograms, setPlanograms] = useState<Planogram[]>([]);
  const [outlets, setOutlets] = useState<Outlet[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [assignTarget, setAssignTarget] = useState<Planogram | null>(null);

  // Create form
  const [name, setName] = useState('');
  const [category, setCategory] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    try {
      const [p, o] = await Promise.all([api.get('/planograms'), api.get('/outlets')]);
      setPlanograms(p.data);
      setOutlets(o.data);
    } finally { setLoading(false); }
  }, []);

  useFocusEffect(useCallback(() => {
    if (!canManage) { router.replace('/(tabs)/dashboard'); return; }
    load();
  }, [canManage, load, router]));

  const createPlanogram = async () => {
    if (!name.trim() || !category.trim() || !imageUrl.trim()) {
      Alert.alert('Missing fields', 'Name, category and image URL are required'); return;
    }
    setSubmitting(true);
    try {
      await api.post('/planograms', { name: name.trim(), category: category.trim(), image_url: imageUrl.trim(), description: description.trim() || undefined });
      setName(''); setCategory(''); setImageUrl(''); setDescription('');
      setShowCreate(false);
      await load();
    } catch (e: any) {
      Alert.alert('Error', e?.response?.data?.detail || 'Failed');
    } finally { setSubmitting(false); }
  };

  const deletePlanogram = (p: Planogram) => {
    Alert.alert('Delete Planogram', `Remove "${p.name}"? Stores using it will be unassigned.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: async () => {
        try { await api.delete(`/planograms/${p.id}`); await load(); }
        catch (e: any) { Alert.alert('Error', e?.response?.data?.detail || 'Failed'); }
      } },
    ]);
  };

  const toggleOutletAssignment = async (outlet: Outlet, planogramId: string) => {
    const current = outlet.planogram_ids || [];
    const next = current.includes(planogramId) ? current.filter(x => x !== planogramId) : [...current, planogramId];
    try {
      await api.patch(`/outlets/${outlet.id}/planograms`, { planogram_ids: next });
      setOutlets(prev => prev.map(o => o.id === outlet.id ? { ...o, planogram_ids: next } : o));
    } catch (e: any) {
      Alert.alert('Error', e?.response?.data?.detail || 'Failed');
    }
  };

  if (loading) return <SafeAreaView style={styles.loader}><ActivityIndicator color={COLORS.primary} size="large" /></SafeAreaView>;

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} testID="admin-plan-back"><ChevronLeft color={COLORS.textPrimary} size={24} /></TouchableOpacity>
        <Text style={styles.title}>Manage Planograms</Text>
        <TouchableOpacity onPress={() => setShowCreate(true)} testID="admin-plan-new"><Plus color={COLORS.primary} size={24} /></TouchableOpacity>
      </View>

      <FlatList
        data={planograms}
        keyExtractor={(p) => p.id}
        contentContainerStyle={{ padding: SPACING.md, paddingBottom: 40, gap: 10 }}
        renderItem={({ item }) => {
          const assignedCount = outlets.filter(o => (o.planogram_ids || []).includes(item.id)).length;
          return (
            <View style={styles.card} testID={`admin-plan-${item.id}`}>
              <Image source={{ uri: item.image_url }} style={styles.thumb} />
              <View style={{ flex: 1 }}>
                <Text style={styles.cat}>{item.category.toUpperCase()}</Text>
                <Text style={styles.name}>{item.name}</Text>
                {item.description ? <Text style={styles.desc} numberOfLines={2}>{item.description}</Text> : null}
                <View style={styles.row}>
                  <TouchableOpacity style={styles.smallBtn} onPress={() => setAssignTarget(item)} testID={`admin-plan-assign-${item.id}`}>
                    <StoreIcon color={COLORS.primary} size={14} />
                    <Text style={styles.smallBtnText}>Stores ({assignedCount})</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={[styles.smallBtn, { borderColor: COLORS.danger }]} onPress={() => deletePlanogram(item)} testID={`admin-plan-del-${item.id}`}>
                    <Trash2 color={COLORS.danger} size={14} />
                    <Text style={[styles.smallBtnText, { color: COLORS.danger }]}>Delete</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          );
        }}
        ListEmptyComponent={
          <View style={{ alignItems: 'center', padding: 40, gap: 12 }}>
            <ClipboardCheck color={COLORS.textSecondary} size={48} />
            <Text style={{ color: COLORS.textSecondary }}>No planograms yet</Text>
          </View>
        }
      />

      {/* Create modal */}
      <Modal visible={showCreate} transparent animationType="slide" onRequestClose={() => setShowCreate(false)}>
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>New Planogram</Text>
              <TouchableOpacity onPress={() => setShowCreate(false)} testID="admin-plan-create-close"><X color={COLORS.textPrimary} size={22} /></TouchableOpacity>
            </View>
            <ScrollView contentContainerStyle={{ padding: SPACING.md, gap: 12 }}>
              <Text style={styles.label}>NAME</Text>
              <TextInput style={styles.input} value={name} onChangeText={setName} placeholder="e.g. Q2 Snacks Endcap" placeholderTextColor="#A1A1AA" testID="admin-plan-name" />
              <Text style={styles.label}>CATEGORY</Text>
              <TextInput style={styles.input} value={category} onChangeText={setCategory} placeholder="Snacks, Beverages..." placeholderTextColor="#A1A1AA" testID="admin-plan-category" />
              <Text style={styles.label}>IMAGE URL</Text>
              <TextInput style={styles.input} value={imageUrl} onChangeText={setImageUrl} placeholder="https://..." placeholderTextColor="#A1A1AA" autoCapitalize="none" testID="admin-plan-image" />
              <Text style={styles.label}>DESCRIPTION (OPTIONAL)</Text>
              <TextInput style={[styles.input, { height: 80, textAlignVertical: 'top' }]} value={description} onChangeText={setDescription} placeholder="Layout instructions..." placeholderTextColor="#A1A1AA" multiline testID="admin-plan-desc" />
              <TouchableOpacity style={[styles.submit, submitting && { opacity: 0.5 }]} onPress={createPlanogram} disabled={submitting} testID="admin-plan-create-submit">
                {submitting ? <ActivityIndicator color="#fff" /> : (<><Check color="#fff" size={18} /><Text style={styles.submitText}>Create</Text></>)}
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Assign-stores modal */}
      <Modal visible={!!assignTarget} transparent animationType="slide" onRequestClose={() => setAssignTarget(null)}>
        <View style={styles.modalBg}>
          <View style={[styles.modalCard, { height: '75%' }]}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Assign to Stores</Text>
              <TouchableOpacity onPress={() => setAssignTarget(null)} testID="admin-plan-assign-close"><X color={COLORS.textPrimary} size={22} /></TouchableOpacity>
            </View>
            {assignTarget && <Text style={styles.modalSub}>{assignTarget.name}</Text>}
            <FlatList
              data={outlets}
              keyExtractor={(o) => o.id}
              contentContainerStyle={{ padding: SPACING.md, gap: 8 }}
              renderItem={({ item }) => {
                const checked = assignTarget ? (item.planogram_ids || []).includes(assignTarget.id) : false;
                return (
                  <TouchableOpacity
                    style={[styles.outletRow, checked && { borderColor: COLORS.primary, backgroundColor: '#EEF2FF' }]}
                    onPress={() => assignTarget && toggleOutletAssignment(item, assignTarget.id)}
                    testID={`admin-plan-outlet-${item.id}`}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={styles.outletName}>{item.name}</Text>
                      <Text style={styles.outletChannel}>{item.channel.replace('_', ' ')}</Text>
                    </View>
                    <View style={[styles.check, checked && { backgroundColor: COLORS.primary, borderColor: COLORS.primary }]}>
                      {checked && <Check color="#fff" size={14} />}
                    </View>
                  </TouchableOpacity>
                );
              }}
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
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: SPACING.md, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  title: { fontSize: 18, fontWeight: '800', color: COLORS.textPrimary },
  card: { flexDirection: 'row', gap: 12, backgroundColor: COLORS.surfaceElevated, padding: SPACING.md, borderRadius: RADIUS.lg, borderWidth: 1, borderColor: COLORS.border },
  thumb: { width: 80, height: 80, borderRadius: RADIUS.md, backgroundColor: COLORS.surface },
  cat: { fontSize: 10, color: COLORS.primary, fontWeight: '700', letterSpacing: 0.8 },
  name: { fontSize: 15, fontWeight: '800', color: COLORS.textPrimary, marginTop: 4 },
  desc: { fontSize: 11, color: COLORS.textSecondary, marginTop: 2 },
  row: { flexDirection: 'row', gap: 6, marginTop: 8 },
  smallBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, height: 32, borderRadius: RADIUS.sm, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surface },
  smallBtnText: { fontSize: 12, fontWeight: '700', color: COLORS.textPrimary },
  modalBg: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' },
  modalCard: { backgroundColor: COLORS.background, borderTopLeftRadius: 20, borderTopRightRadius: 20, maxHeight: '90%' },
  modalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: SPACING.md, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  modalTitle: { fontSize: 18, fontWeight: '800', color: COLORS.textPrimary },
  modalSub: { fontSize: 13, color: COLORS.textSecondary, paddingHorizontal: SPACING.md, paddingTop: 8 },
  label: { fontSize: 11, fontWeight: '700', color: COLORS.textSecondary, letterSpacing: 1 },
  input: { height: 48, backgroundColor: COLORS.surface, borderRadius: RADIUS.md, paddingHorizontal: 14, fontSize: 14, color: COLORS.textPrimary, borderWidth: 1, borderColor: COLORS.border },
  submit: { marginTop: SPACING.md, height: 52, backgroundColor: COLORS.primary, borderRadius: RADIUS.md, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  submitText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  outletRow: { flexDirection: 'row', alignItems: 'center', padding: 14, borderRadius: RADIUS.md, borderWidth: 1.5, borderColor: COLORS.border, backgroundColor: COLORS.surfaceElevated },
  outletName: { fontSize: 14, fontWeight: '700', color: COLORS.textPrimary },
  outletChannel: { fontSize: 11, color: COLORS.textSecondary, marginTop: 2 },
  check: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: COLORS.border, alignItems: 'center', justifyContent: 'center' },
});
