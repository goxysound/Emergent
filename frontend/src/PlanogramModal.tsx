import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, TextInput, TouchableOpacity, Modal, Alert, ActivityIndicator, ScrollView, Image } from 'react-native';
import { X, Check, ClipboardCheck, ChevronLeft, ChevronRight, Camera, Trash2 } from 'lucide-react-native';
import * as ImagePicker from 'expo-image-picker';
import { api } from './api';
import { COLORS, SPACING, RADIUS } from './theme';

type Store = { id: string; name: string };
type Planogram = { id: string; name: string; category: string; image_url: string; description?: string };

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

export default function PlanogramModal({ visible, store, onClose }: Props) {
  const [planograms, setPlanograms] = useState<Planogram[]>([]);
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState<Planogram | null>(null);
  const [score, setScore] = useState<string | null>(null);
  const [notes, setNotes] = useState('');
  const [photoBase64, setPhotoBase64] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!visible || !store) return;
    setSelected(null); setScore(null); setNotes(''); setPhotoBase64(null); setPlanograms([]);
    setLoading(true);
    (async () => {
      try {
        const { data } = await api.get(`/outlets/${store.id}/planograms`);
        setPlanograms(data);
      } catch { /* ignore */ }
      finally { setLoading(false); }
    })();
  }, [visible, store]);

  // Group by category
  const grouped: Record<string, Planogram[]> = {};
  planograms.forEach(p => {
    (grouped[p.category] ||= []).push(p);
  });

  const submit = async () => {
    if (!store || !selected) return;
    if (!score) { Alert.alert('Pick a score', 'Please select Good, Needs Improvement, or Poor'); return; }
    setSubmitting(true);
    try {
      await api.post('/planogram-checks', {
        outlet_id: store.id, score, notes: notes.trim() || undefined,
        planogram_id: selected.id,
        photo_base64: photoBase64 || undefined,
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

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.bg}>
        <View style={styles.card}>
          <View style={styles.header}>
            <View style={styles.headerLeft}>
              {selected && (
                <TouchableOpacity onPress={() => { setSelected(null); setScore(null); }} testID="planogram-back">
                  <ChevronLeft color={COLORS.textPrimary} size={22} />
                </TouchableOpacity>
              )}
              <ClipboardCheck color={COLORS.primary} size={20} />
              <Text style={styles.title}>{selected ? selected.name : 'Planogram Check'}</Text>
            </View>
            <TouchableOpacity onPress={onClose} testID="planogram-close"><X color={COLORS.textPrimary} size={22} /></TouchableOpacity>
          </View>
          {store && <Text style={styles.sub}>{store.name}{selected ? ` • ${selected.category}` : ''}</Text>}

          <ScrollView contentContainerStyle={{ paddingBottom: 16 }}>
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
