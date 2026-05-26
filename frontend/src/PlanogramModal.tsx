import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, TextInput, TouchableOpacity, Modal, Alert, ActivityIndicator, ScrollView, Image, KeyboardAvoidingView, Platform } from 'react-native';
import { X, Check, ClipboardCheck, ChevronLeft, ChevronRight, Camera, Trash2, ListChecks } from 'lucide-react-native';
import * as ImagePicker from 'expo-image-picker';
import { api } from './api';
import { cachedApi } from './sync/cachedApi';
import { COLORS, SPACING, RADIUS } from './theme';

type Store = { id: string; name: string };
type Planogram = { id: string; name: string; category: string; image_url: string; description?: string };
type QType = 'text' | 'yes_no' | 'number' | 'scale';
type Question = { id: string; text: string; type: QType; required: boolean };
type Questionnaire = { id: string; name: string; description?: string; questions: Question[] };

type Props = {
  visible: boolean;
  store: Store | null;
  onClose: () => void;
};

const SCORES = [
  { id: 'good', label: 'Good', color: COLORS.success, desc: 'Matches planogram, well-stocked' },
  { id: 'needs_improvement', label: 'Needs Improvement', color: COLORS.warning, desc: 'Partial compliance' },
  { id: 'poor', label: 'Poor', color: COLORS.danger, desc: 'Major issues, off-planogram' },
];

const SCALE_VALUES = ['1', '2', '3', '4', '5'];

export default function PlanogramModal({ visible, store, onClose }: Props) {
  const [planograms, setPlanograms] = useState<Planogram[]>([]);
  const [questionnaires, setQuestionnaires] = useState<Questionnaire[]>([]);
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState<Planogram | null>(null);
  const [selectedQuestionnaire, setSelectedQuestionnaire] = useState<Questionnaire | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [score, setScore] = useState<string | null>(null);
  const [notes, setNotes] = useState('');
  const [photoBase64, setPhotoBase64] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!visible || !store) return;
    setSelected(null); setSelectedQuestionnaire(null); setAnswers({});
    setScore(null); setNotes(''); setPhotoBase64(null);
    setPlanograms([]); setQuestionnaires([]);
    setLoading(true);
    (async () => {
      try {
        const [planList, qList] = await Promise.all([
          cachedApi.outletPlanograms(store.id),
          cachedApi.outletQuestionnaires(store.id).catch(() => []),
        ]);
        setPlanograms(planList);
        setQuestionnaires(qList);
      } catch { /* ignore */ }
      finally { setLoading(false); }
    })();
  }, [visible, store]);

  // Group planograms by category
  const grouped: Record<string, Planogram[]> = {};
  planograms.forEach(p => { (grouped[p.category] ||= []).push(p); });

  const validateAnswers = (): string | null => {
    if (!selectedQuestionnaire) return null;
    for (const q of selectedQuestionnaire.questions) {
      if (q.required) {
        const a = (answers[q.id] || '').trim();
        if (!a) return `Please answer: ${q.text}`;
      }
    }
    return null;
  };

  const submit = async () => {
    if (!store || !selected) return;
    if (!score) { Alert.alert('Pick a score', 'Please select Good, Needs Improvement, or Poor'); return; }
    const err = validateAnswers();
    if (err) { Alert.alert('Incomplete answers', err); return; }
    setSubmitting(true);
    try {
      const answersList = selectedQuestionnaire ? selectedQuestionnaire.questions.map(q => ({
        question_id: q.id,
        question_text: q.text,
        answer: (answers[q.id] || '').trim(),
      })).filter(a => a.answer.length > 0) : [];
      await api.post('/planogram-checks', {
        outlet_id: store.id, score, notes: notes.trim() || undefined,
        planogram_id: selected.id,
        photo_base64: photoBase64 || undefined,
        questionnaire_id: selectedQuestionnaire?.id,
        answers: answersList,
      });
      Alert.alert('Planogram Check Saved', `${selected.name} → ${SCORES.find(s => s.id === score)?.label}`);
      onClose();
    } catch (e: any) {
      Alert.alert('Error', e?.response?.data?.detail || 'Failed to save');
    } finally {
      setSubmitting(false);
    }
  };

  const pickPhoto = async (fromCamera: boolean) => {
    try {
      if (fromCamera) {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) { Alert.alert('Camera permission required'); return; }
      } else {
        const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!perm.granted) { Alert.alert('Photo library permission required'); return; }
      }
      const result = fromCamera
        ? await ImagePicker.launchCameraAsync({ base64: true, quality: 0.5, allowsEditing: true })
        : await ImagePicker.launchImageLibraryAsync({ base64: true, quality: 0.5, allowsEditing: true, mediaTypes: ImagePicker.MediaTypeOptions.Images });
      if (!result.canceled && result.assets?.[0]?.base64) {
        setPhotoBase64(`data:image/jpeg;base64,${result.assets[0].base64}`);
      }
    } catch (e: any) {
      Alert.alert('Error', e?.message || 'Failed to pick photo');
    }
  };

  const renderQuestion = (q: Question) => {
    const val = answers[q.id] || '';
    const set = (v: string) => setAnswers(prev => ({ ...prev, [q.id]: v }));
    return (
      <View key={q.id} style={styles.qBlock} testID={`q-${q.id}`}>
        <Text style={styles.qText}>{q.text}{q.required ? ' *' : ''}</Text>
        {q.type === 'text' && (
          <TextInput style={[styles.input, { minHeight: 60, textAlignVertical: 'top' }]} value={val} onChangeText={set} placeholder="Type your answer..." placeholderTextColor="#A1A1AA" multiline testID={`q-input-${q.id}`} />
        )}
        {q.type === 'number' && (
          <TextInput style={styles.input} value={val} onChangeText={(t) => set(t.replace(/[^0-9.-]/g, ''))} placeholder="0" placeholderTextColor="#A1A1AA" keyboardType="numeric" testID={`q-num-${q.id}`} />
        )}
        {q.type === 'yes_no' && (
          <View style={styles.optsRow}>
            {['yes', 'no'].map(opt => (
              <TouchableOpacity
                key={opt}
                style={[styles.optBtn, val === opt && styles.optBtnActive]}
                onPress={() => set(opt)}
                testID={`q-yn-${q.id}-${opt}`}
              >
                <Text style={[styles.optText, val === opt && styles.optTextActive]}>{opt === 'yes' ? 'Yes' : 'No'}</Text>
              </TouchableOpacity>
            ))}
          </View>
        )}
        {q.type === 'scale' && (
          <View style={styles.optsRow}>
            {SCALE_VALUES.map(v => (
              <TouchableOpacity
                key={v}
                style={[styles.scaleBtn, val === v && styles.optBtnActive]}
                onPress={() => set(v)}
                testID={`q-scale-${q.id}-${v}`}
              >
                <Text style={[styles.optText, val === v && styles.optTextActive]}>{v}</Text>
              </TouchableOpacity>
            ))}
          </View>
        )}
      </View>
    );
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <View style={styles.bg}>
          <View style={styles.card}>
            <View style={styles.header}>
              <View style={styles.headerLeft}>
                {selected && (
                  <TouchableOpacity onPress={() => { setSelected(null); setSelectedQuestionnaire(null); setAnswers({}); setScore(null); }} testID="planogram-back">
                    <ChevronLeft color={COLORS.textPrimary} size={22} />
                  </TouchableOpacity>
                )}
                <ClipboardCheck color={COLORS.primary} size={20} />
                <Text style={styles.title} numberOfLines={1}>{selected ? selected.name : 'Planogram Check'}</Text>
              </View>
              <TouchableOpacity onPress={onClose} testID="planogram-close"><X color={COLORS.textPrimary} size={22} /></TouchableOpacity>
            </View>
            {store && <Text style={styles.sub}>{store.name}{selected ? ` • ${selected.category}` : ''}</Text>}

            <ScrollView contentContainerStyle={{ paddingBottom: 16 }} keyboardShouldPersistTaps="handled">
              {!selected ? (
                loading ? <ActivityIndicator color={COLORS.primary} style={{ marginTop: 30 }} /> :
                planograms.length === 0 ? (
                  <View style={styles.empty}>
                    <Text style={styles.emptyText}>No planograms assigned to this store yet</Text>
                  </View>
                ) : (
                  <View style={{ paddingHorizontal: SPACING.md }}>
                    {Object.entries(grouped).map(([cat, items]) => (
                      <View key={cat}>
                        <Text style={styles.catLabel}>{cat.toUpperCase()} • {items.length}</Text>
                        {items.map(p => (
                          <TouchableOpacity key={p.id} style={styles.planRow} onPress={() => setSelected(p)} testID={`planogram-item-${p.id}`}>
                            <Image source={{ uri: p.image_url }} style={styles.thumb} />
                            <View style={{ flex: 1 }}>
                              <Text style={styles.planName}>{p.name}</Text>
                              {p.description ? <Text style={styles.planDesc} numberOfLines={2}>{p.description}</Text> : null}
                            </View>
                            <ChevronRight color={COLORS.textSecondary} size={18} />
                          </TouchableOpacity>
                        ))}
                      </View>
                    ))}
                  </View>
                )
              ) : (
                <View>
                  <Image source={{ uri: selected.image_url }} style={styles.hero} />
                  {selected.description ? <Text style={styles.heroDesc}>{selected.description}</Text> : null}

                  <Text style={styles.label}>SHELF COMPLIANCE</Text>
                  <View style={styles.scoreRow}>
                    {SCORES.map(s => {
                      const active = score === s.id;
                      return (
                        <TouchableOpacity
                          key={s.id}
                          style={[styles.scoreBtn, active && { borderColor: s.color, backgroundColor: s.color + '15' }]}
                          onPress={() => setScore(s.id)}
                          testID={`planogram-score-${s.id}`}
                        >
                          <View style={[styles.dot, { backgroundColor: s.color }]} />
                          <Text style={[styles.scoreLabel, active && { color: s.color }]}>{s.label}</Text>
                          <Text style={styles.scoreDesc} numberOfLines={2}>{s.desc}</Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>

                  {questionnaires.length > 0 && (
                    <>
                      <Text style={styles.label}>QUESTIONNAIRE</Text>
                      <View style={styles.qPicker}>
                        <TouchableOpacity
                          style={[styles.qChip, !selectedQuestionnaire && styles.qChipActive]}
                          onPress={() => { setSelectedQuestionnaire(null); setAnswers({}); }}
                          testID="planogram-q-none"
                        >
                          <Text style={[styles.qChipText, !selectedQuestionnaire && styles.qChipTextActive]}>Skip</Text>
                        </TouchableOpacity>
                        {questionnaires.map(qn => {
                          const active = selectedQuestionnaire?.id === qn.id;
                          return (
                            <TouchableOpacity
                              key={qn.id}
                              style={[styles.qChip, active && styles.qChipActive]}
                              onPress={() => { setSelectedQuestionnaire(qn); setAnswers({}); }}
                              testID={`planogram-q-pick-${qn.id}`}
                            >
                              <ListChecks color={active ? COLORS.primary : COLORS.textSecondary} size={12} />
                              <Text style={[styles.qChipText, active && styles.qChipTextActive]} numberOfLines={1}>{qn.name}</Text>
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                      {selectedQuestionnaire && (
                        <View style={{ marginHorizontal: SPACING.md, marginTop: 4, gap: 12 }}>
                          {selectedQuestionnaire.questions.map(renderQuestion)}
                        </View>
                      )}
                    </>
                  )}

                  <Text style={styles.label}>NOTES (OPTIONAL)</Text>
                  <TextInput
                    style={styles.notes}
                    placeholder="Add observations, missing SKUs, shelf damage..."
                    placeholderTextColor="#A1A1AA"
                    value={notes}
                    onChangeText={setNotes}
                    multiline
                    testID="planogram-notes"
                  />

                  <Text style={styles.label}>SHELF PHOTO (OPTIONAL)</Text>
                  <View style={styles.photoBox}>
                    {photoBase64 ? (
                      <View style={styles.photoPreview}>
                        <Image source={{ uri: photoBase64 }} style={styles.photoImg} />
                        <TouchableOpacity style={styles.photoDel} onPress={() => setPhotoBase64(null)} testID="planogram-photo-remove">
                          <Trash2 color="#fff" size={16} />
                        </TouchableOpacity>
                      </View>
                    ) : (
                      <View style={styles.photoBtns}>
                        <TouchableOpacity style={styles.photoBtn} onPress={() => pickPhoto(true)} testID="planogram-photo-camera">
                          <Camera color={COLORS.primary} size={18} />
                          <Text style={styles.photoBtnText}>Take Photo</Text>
                        </TouchableOpacity>
                        <TouchableOpacity style={styles.photoBtn} onPress={() => pickPhoto(false)} testID="planogram-photo-library">
                          <Camera color={COLORS.textSecondary} size={18} />
                          <Text style={styles.photoBtnText}>From Library</Text>
                        </TouchableOpacity>
                      </View>
                    )}
                  </View>

                  <TouchableOpacity
                    style={[styles.submit, (!score || submitting) && { opacity: 0.5 }]}
                    onPress={submit}
                    disabled={!score || submitting}
                    testID="planogram-submit"
                  >
                    {submitting ? <ActivityIndicator color="#fff" /> : (
                      <>
                        <Check color="#fff" size={18} />
                        <Text style={styles.submitText}>Save Check</Text>
                      </>
                    )}
                  </TouchableOpacity>
                </View>
              )}
            </ScrollView>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  bg: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' },
  card: { backgroundColor: COLORS.background, borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingBottom: 28, maxHeight: '92%' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: SPACING.md, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 },
  title: { fontSize: 17, fontWeight: '800', color: COLORS.textPrimary, flex: 1 },
  sub: { fontSize: 13, color: COLORS.textSecondary, paddingHorizontal: SPACING.md, paddingTop: 10 },
  empty: { padding: 40, alignItems: 'center' },
  emptyText: { color: COLORS.textSecondary, fontSize: 14 },
  catLabel: { fontSize: 11, fontWeight: '700', color: COLORS.textSecondary, letterSpacing: 1, marginTop: SPACING.md, marginBottom: 8 },
  planRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, backgroundColor: COLORS.surfaceElevated, borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.border, marginBottom: 8 },
  thumb: { width: 56, height: 56, borderRadius: RADIUS.sm, backgroundColor: COLORS.surface },
  planName: { fontSize: 14, fontWeight: '700', color: COLORS.textPrimary },
  planDesc: { fontSize: 11, color: COLORS.textSecondary, marginTop: 2 },
  hero: { width: '100%', height: 220, backgroundColor: COLORS.surface },
  heroDesc: { fontSize: 13, color: COLORS.textSecondary, padding: SPACING.md, paddingBottom: 0 },
  label: { fontSize: 11, fontWeight: '700', color: COLORS.textSecondary, letterSpacing: 1, marginTop: SPACING.md, marginBottom: 8, paddingHorizontal: SPACING.md },
  scoreRow: { flexDirection: 'row', gap: 8, paddingHorizontal: SPACING.md },
  scoreBtn: { flex: 1, padding: 10, borderRadius: RADIUS.md, borderWidth: 1.5, borderColor: COLORS.border, backgroundColor: COLORS.surface, gap: 4, minHeight: 88 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  scoreLabel: { fontSize: 12, fontWeight: '800', color: COLORS.textPrimary, marginTop: 4 },
  scoreDesc: { fontSize: 10, color: COLORS.textSecondary, lineHeight: 13 },
  qPicker: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingHorizontal: SPACING.md },
  qChip: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, height: 32, borderRadius: 16, borderWidth: 1.5, borderColor: COLORS.border, backgroundColor: COLORS.surface },
  qChipActive: { borderColor: COLORS.primary, backgroundColor: '#EEF2FF' },
  qChipText: { fontSize: 12, fontWeight: '700', color: COLORS.textSecondary, maxWidth: 160 },
  qChipTextActive: { color: COLORS.primary },
  qBlock: { padding: 12, borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surfaceElevated, gap: 8 },
  qText: { fontSize: 13, fontWeight: '700', color: COLORS.textPrimary },
  input: { backgroundColor: COLORS.surface, borderRadius: RADIUS.sm, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, color: COLORS.textPrimary, borderWidth: 1, borderColor: COLORS.border, minHeight: 44 },
  optsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  optBtn: { flex: 1, minWidth: 80, height: 40, borderRadius: RADIUS.sm, borderWidth: 1.5, borderColor: COLORS.border, backgroundColor: COLORS.surface, alignItems: 'center', justifyContent: 'center' },
  scaleBtn: { width: 44, height: 44, borderRadius: 22, borderWidth: 1.5, borderColor: COLORS.border, backgroundColor: COLORS.surface, alignItems: 'center', justifyContent: 'center' },
  optBtnActive: { borderColor: COLORS.primary, backgroundColor: '#EEF2FF' },
  optText: { fontSize: 13, fontWeight: '800', color: COLORS.textSecondary },
  optTextActive: { color: COLORS.primary },
  notes: { minHeight: 80, marginHorizontal: SPACING.md, padding: 12, borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surface, fontSize: 14, color: COLORS.textPrimary, textAlignVertical: 'top' },
  photoBox: { marginHorizontal: SPACING.md },
  photoBtns: { flexDirection: 'row', gap: 8 },
  photoBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, height: 48, borderRadius: RADIUS.md, borderWidth: 1.5, borderColor: COLORS.border, borderStyle: 'dashed', backgroundColor: COLORS.surface },
  photoBtnText: { fontSize: 13, fontWeight: '700', color: COLORS.textPrimary },
  photoPreview: { position: 'relative', borderRadius: RADIUS.md, overflow: 'hidden' },
  photoImg: { width: '100%', height: 200, backgroundColor: COLORS.surface },
  photoDel: { position: 'absolute', top: 8, right: 8, width: 32, height: 32, borderRadius: 16, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center' },
  submit: { marginTop: SPACING.lg, marginHorizontal: SPACING.md, height: 52, backgroundColor: COLORS.primary, borderRadius: RADIUS.md, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  submitText: { color: '#fff', fontSize: 16, fontWeight: '700' },
});
