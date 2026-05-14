import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput, Alert, ActivityIndicator, Modal, FlatList, KeyboardAvoidingView, Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useFocusEffect } from 'expo-router';
import { api } from '../../src/api';
import { COLORS, SPACING, RADIUS } from '../../src/theme';
import { useAuth } from '../../src/AuthContext';
import { Plus, ChevronLeft, X, Check, Trash2, Store as StoreIcon, ListChecks, Pencil } from 'lucide-react-native';

type QType = 'text' | 'yes_no' | 'number' | 'scale';
type Question = { id?: string; text: string; type: QType; required: boolean };
type Questionnaire = { id: string; name: string; description?: string; questions: Question[] };
type Outlet = { id: string; name: string; channel: string; questionnaire_ids: string[] };

const TYPES: { id: QType; label: string }[] = [
  { id: 'text', label: 'Text' },
  { id: 'yes_no', label: 'Yes / No' },
  { id: 'number', label: 'Number' },
  { id: 'scale', label: 'Scale 1–5' },
];

export default function AdminQuestionnaires() {
  const router = useRouter();
  const { user } = useAuth();
  const canManage = user?.role === 'admin' || user?.role === 'manager';
  const [items, setItems] = useState<Questionnaire[]>([]);
  const [outlets, setOutlets] = useState<Outlet[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<Questionnaire | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [assignTarget, setAssignTarget] = useState<Questionnaire | null>(null);

  // Form state
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [questions, setQuestions] = useState<Question[]>([{ text: '', type: 'text', required: true }]);
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    try {
      const [q, o] = await Promise.all([api.get('/questionnaires'), api.get('/outlets')]);
      setItems(q.data);
      setOutlets(o.data);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => {
    if (!canManage) {
      router.replace('/(tabs)/dashboard');
      return;
    }
    load();
  }, [canManage, load, router]));

  const openCreate = () => {
    setEditing(null);
    setName('');
    setDescription('');
    setQuestions([{ text: '', type: 'text', required: true }]);
    setShowForm(true);
  };

  const openEdit = (q: Questionnaire) => {
    setEditing(q);
    setName(q.name);
    setDescription(q.description || '');
    setQuestions(q.questions.length ? q.questions.map(x => ({ ...x })) : [{ text: '', type: 'text', required: true }]);
    setShowForm(true);
  };

  const updateQ = (idx: number, patch: Partial<Question>) => {
    setQuestions(prev => prev.map((q, i) => (i === idx ? { ...q, ...patch } : q)));
  };
  const addQ = () => setQuestions(prev => [...prev, { text: '', type: 'text', required: true }]);
  const removeQ = (idx: number) => setQuestions(prev => prev.filter((_, i) => i !== idx));

  const submit = async () => {
    if (!name.trim()) {
      Alert.alert('Missing name', 'Please give the questionnaire a name');
      return;
    }
    const cleaned = questions.map(q => ({ ...q, text: q.text.trim() })).filter(q => q.text.length > 0);
    if (cleaned.length === 0) {
      Alert.alert('No questions', 'Please add at least one question');
      return;
    }
    setSubmitting(true);
    try {
      const payload = { name: name.trim(), description: description.trim() || undefined, questions: cleaned };
      if (editing) {
        await api.put(`/questionnaires/${editing.id}`, payload);
      } else {
        await api.post('/questionnaires', payload);
      }
      setShowForm(false);
      await load();
    } catch (e: any) {
      Alert.alert('Error', e?.response?.data?.detail || 'Failed');
    } finally {
      setSubmitting(false);
    }
  };

  const remove = (q: Questionnaire) => {
    Alert.alert('Delete questionnaire', `Remove "${q.name}"? Stores using it will be unassigned.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete', style: 'destructive', onPress: async () => {
          try { await api.delete(`/questionnaires/${q.id}`); await load(); }
          catch (e: any) { Alert.alert('Error', e?.response?.data?.detail || 'Failed'); }
        },
      },
    ]);
  };

  const toggleOutletAssignment = async (outlet: Outlet, questionnaireId: string) => {
    const current = outlet.questionnaire_ids || [];
    const next = current.includes(questionnaireId) ? current.filter(x => x !== questionnaireId) : [...current, questionnaireId];
    try {
      await api.patch(`/outlets/${outlet.id}/questionnaires`, { questionnaire_ids: next });
      setOutlets(prev => prev.map(o => o.id === outlet.id ? { ...o, questionnaire_ids: next } : o));
    } catch (e: any) {
      Alert.alert('Error', e?.response?.data?.detail || 'Failed');
    }
  };

  if (loading) return <SafeAreaView style={styles.loader}><ActivityIndicator color={COLORS.primary} size="large" /></SafeAreaView>;

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} testID="admin-q-back"><ChevronLeft color={COLORS.textPrimary} size={24} /></TouchableOpacity>
        <Text style={styles.title}>Questionnaires</Text>
        <TouchableOpacity onPress={openCreate} testID="admin-q-new"><Plus color={COLORS.primary} size={24} /></TouchableOpacity>
      </View>

      <FlatList
        data={items}
        keyExtractor={(q) => q.id}
        contentContainerStyle={{ padding: SPACING.md, paddingBottom: 40, gap: 10 }}
        renderItem={({ item }) => {
          const assignedCount = outlets.filter(o => (o.questionnaire_ids || []).includes(item.id)).length;
          return (
            <View style={styles.card} testID={`admin-q-${item.id}`}>
              <View style={styles.cardIcon}><ListChecks color={COLORS.primary} size={20} /></View>
              <View style={{ flex: 1 }}>
                <Text style={styles.name}>{item.name}</Text>
                <Text style={styles.meta}>{item.questions?.length || 0} questions</Text>
                {item.description ? <Text style={styles.desc} numberOfLines={2}>{item.description}</Text> : null}
                <View style={styles.row}>
                  <TouchableOpacity style={styles.smallBtn} onPress={() => setAssignTarget(item)} testID={`admin-q-assign-${item.id}`}>
                    <StoreIcon color={COLORS.primary} size={14} />
                    <Text style={styles.smallBtnText}>Stores ({assignedCount})</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.smallBtn} onPress={() => openEdit(item)} testID={`admin-q-edit-${item.id}`}>
                    <Pencil color={COLORS.textPrimary} size={14} />
                    <Text style={styles.smallBtnText}>Edit</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={[styles.smallBtn, { borderColor: COLORS.danger }]} onPress={() => remove(item)} testID={`admin-q-del-${item.id}`}>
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
            <ListChecks color={COLORS.textSecondary} size={48} />
            <Text style={{ color: COLORS.textSecondary }}>No questionnaires yet</Text>
            <TouchableOpacity style={styles.emptyBtn} onPress={openCreate}>
              <Plus color="#fff" size={16} />
              <Text style={styles.emptyBtnText}>Create First Questionnaire</Text>
            </TouchableOpacity>
          </View>
        }
      />

      {/* Create / Edit modal */}
      <Modal visible={showForm} transparent animationType="slide" onRequestClose={() => setShowForm(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
          <View style={styles.modalBg}>
            <View style={[styles.modalCard, { height: '92%' }]}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>{editing ? 'Edit Questionnaire' : 'New Questionnaire'}</Text>
                <TouchableOpacity onPress={() => setShowForm(false)} testID="admin-q-form-close"><X color={COLORS.textPrimary} size={22} /></TouchableOpacity>
              </View>
              <ScrollView contentContainerStyle={{ padding: SPACING.md, gap: 12, paddingBottom: 40 }}>
                <Text style={styles.label}>NAME</Text>
                <TextInput style={styles.input} value={name} onChangeText={setName} placeholder="e.g. Shelf Compliance Survey" placeholderTextColor="#A1A1AA" testID="admin-q-name" />

                <Text style={styles.label}>DESCRIPTION (OPTIONAL)</Text>
                <TextInput style={[styles.input, { height: 70, textAlignVertical: 'top' }]} value={description} onChangeText={setDescription} placeholder="When to use this questionnaire..." placeholderTextColor="#A1A1AA" multiline testID="admin-q-desc" />

                <Text style={[styles.label, { marginTop: 6 }]}>QUESTIONS</Text>
                {questions.map((q, idx) => (
                  <View key={idx} style={styles.qCard} testID={`admin-q-question-${idx}`}>
                    <View style={styles.qHeader}>
                      <Text style={styles.qIndex}>Q{idx + 1}</Text>
                      {questions.length > 1 && (
                        <TouchableOpacity onPress={() => removeQ(idx)} testID={`admin-q-question-del-${idx}`}>
                          <Trash2 color={COLORS.danger} size={16} />
                        </TouchableOpacity>
                      )}
                    </View>
                    <TextInput
                      style={styles.input}
                      value={q.text}
                      onChangeText={(t) => updateQ(idx, { text: t })}
                      placeholder="Question text..."
                      placeholderTextColor="#A1A1AA"
                      testID={`admin-q-question-text-${idx}`}
                    />
                    <View style={styles.typeRow}>
                      {TYPES.map(t => (
                        <TouchableOpacity
                          key={t.id}
                          style={[styles.typeBtn, q.type === t.id && styles.typeBtnActive]}
                          onPress={() => updateQ(idx, { type: t.id })}
                          testID={`admin-q-question-type-${idx}-${t.id}`}
                        >
                          <Text style={[styles.typeText, q.type === t.id && styles.typeTextActive]}>{t.label}</Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                    <TouchableOpacity
                      style={styles.reqRow}
                      onPress={() => updateQ(idx, { required: !q.required })}
                      testID={`admin-q-question-req-${idx}`}
                    >
                      <View style={[styles.checkSm, q.required && { backgroundColor: COLORS.primary, borderColor: COLORS.primary }]}>
                        {q.required && <Check color="#fff" size={12} />}
                      </View>
                      <Text style={styles.reqText}>Required</Text>
                    </TouchableOpacity>
                  </View>
                ))}

                <TouchableOpacity style={styles.addQBtn} onPress={addQ} testID="admin-q-add-question">
                  <Plus color={COLORS.primary} size={16} />
                  <Text style={styles.addQText}>Add another question</Text>
                </TouchableOpacity>

                <TouchableOpacity style={[styles.submit, submitting && { opacity: 0.5 }]} onPress={submit} disabled={submitting} testID="admin-q-submit">
                  {submitting ? <ActivityIndicator color="#fff" /> : (
                    <>
                      <Check color="#fff" size={18} />
                      <Text style={styles.submitText}>{editing ? 'Save Changes' : 'Create Questionnaire'}</Text>
                    </>
                  )}
                </TouchableOpacity>
              </ScrollView>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Assign-stores modal */}
      <Modal visible={!!assignTarget} transparent animationType="slide" onRequestClose={() => setAssignTarget(null)}>
        <View style={styles.modalBg}>
          <View style={[styles.modalCard, { height: '75%' }]}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Assign to Stores</Text>
              <TouchableOpacity onPress={() => setAssignTarget(null)} testID="admin-q-assign-close"><X color={COLORS.textPrimary} size={22} /></TouchableOpacity>
            </View>
            {assignTarget && <Text style={styles.modalSub}>{assignTarget.name}</Text>}
            <FlatList
              data={outlets}
              keyExtractor={(o) => o.id}
              contentContainerStyle={{ padding: SPACING.md, gap: 8 }}
              renderItem={({ item }) => {
                const checked = assignTarget ? (item.questionnaire_ids || []).includes(assignTarget.id) : false;
                return (
                  <TouchableOpacity
                    style={[styles.outletRow, checked && { borderColor: COLORS.primary, backgroundColor: '#EEF2FF' }]}
                    onPress={() => assignTarget && toggleOutletAssignment(item, assignTarget.id)}
                    testID={`admin-q-outlet-${item.id}`}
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
  cardIcon: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#EEF2FF', alignItems: 'center', justifyContent: 'center' },
  name: { fontSize: 15, fontWeight: '800', color: COLORS.textPrimary },
  meta: { fontSize: 11, color: COLORS.primary, fontWeight: '700', marginTop: 2 },
  desc: { fontSize: 11, color: COLORS.textSecondary, marginTop: 4 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  smallBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, height: 32, borderRadius: RADIUS.sm, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surface },
  smallBtnText: { fontSize: 12, fontWeight: '700', color: COLORS.textPrimary },
  emptyBtn: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, height: 44, backgroundColor: COLORS.primary, borderRadius: RADIUS.md },
  emptyBtnText: { color: '#fff', fontWeight: '700' },
  modalBg: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' },
  modalCard: { backgroundColor: COLORS.background, borderTopLeftRadius: 20, borderTopRightRadius: 20, maxHeight: '95%' },
  modalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: SPACING.md, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  modalTitle: { fontSize: 18, fontWeight: '800', color: COLORS.textPrimary },
  modalSub: { fontSize: 13, color: COLORS.textSecondary, paddingHorizontal: SPACING.md, paddingTop: 8 },
  label: { fontSize: 11, fontWeight: '700', color: COLORS.textSecondary, letterSpacing: 1 },
  input: { minHeight: 48, backgroundColor: COLORS.surface, borderRadius: RADIUS.md, paddingHorizontal: 14, paddingVertical: 10, fontSize: 14, color: COLORS.textPrimary, borderWidth: 1, borderColor: COLORS.border },
  qCard: { padding: 12, borderRadius: RADIUS.md, backgroundColor: COLORS.surfaceElevated, borderWidth: 1, borderColor: COLORS.border, gap: 10 },
  qHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  qIndex: { fontSize: 12, fontWeight: '800', color: COLORS.primary, letterSpacing: 1 },
  typeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  typeBtn: { paddingHorizontal: 10, height: 30, borderRadius: 6, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surface, justifyContent: 'center' },
  typeBtnActive: { borderColor: COLORS.primary, backgroundColor: '#EEF2FF' },
  typeText: { fontSize: 11, fontWeight: '700', color: COLORS.textSecondary },
  typeTextActive: { color: COLORS.primary },
  reqRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  checkSm: { width: 18, height: 18, borderRadius: 4, borderWidth: 1.5, borderColor: COLORS.border, alignItems: 'center', justifyContent: 'center' },
  reqText: { fontSize: 12, fontWeight: '600', color: COLORS.textPrimary },
  addQBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, height: 46, borderRadius: RADIUS.md, borderWidth: 1.5, borderColor: COLORS.primary, borderStyle: 'dashed', backgroundColor: '#EEF2FF' },
  addQText: { fontSize: 13, fontWeight: '700', color: COLORS.primary },
  submit: { marginTop: SPACING.md, height: 52, backgroundColor: COLORS.primary, borderRadius: RADIUS.md, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  submitText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  outletRow: { flexDirection: 'row', alignItems: 'center', padding: 14, borderRadius: RADIUS.md, borderWidth: 1.5, borderColor: COLORS.border, backgroundColor: COLORS.surfaceElevated },
  outletName: { fontSize: 14, fontWeight: '700', color: COLORS.textPrimary },
  outletChannel: { fontSize: 11, color: COLORS.textSecondary, marginTop: 2 },
  check: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: COLORS.border, alignItems: 'center', justifyContent: 'center' },
});
