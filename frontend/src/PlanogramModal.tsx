import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, TextInput, TouchableOpacity, Modal, Alert, ActivityIndicator } from 'react-native';
import { X, Check, ClipboardCheck } from 'lucide-react-native';
import { api } from './api';
import { COLORS, SPACING, RADIUS } from './theme';

type Store = { id: string; name: string };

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
  const [score, setScore] = useState<string | null>(null);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (visible) { setScore(null); setNotes(''); }
  }, [visible]);

  const submit = async () => {
    if (!store) return;
    if (!score) { Alert.alert('Pick a score', 'Please select Good, Needs Improvement, or Poor'); return; }
    setSubmitting(true);
    try {
      await api.post('/planogram-checks', { outlet_id: store.id, score, notes: notes.trim() || undefined });
      Alert.alert('Planogram Check Saved', `Recorded "${SCORES.find(s => s.id === score)?.label}" for ${store.name}`);
      onClose();
    } catch (e: any) {
      Alert.alert('Error', e?.response?.data?.detail || 'Failed to save');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.bg}>
        <View style={styles.card}>
          <View style={styles.header}>
            <View style={styles.headerLeft}>
              <ClipboardCheck color={COLORS.primary} size={20} />
              <Text style={styles.title}>Planogram Check</Text>
            </View>
            <TouchableOpacity onPress={onClose} testID="planogram-close"><X color={COLORS.textPrimary} size={22} /></TouchableOpacity>
          </View>
          {store && <Text style={styles.sub}>{store.name}</Text>}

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
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  bg: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' },
  card: { backgroundColor: COLORS.background, borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingBottom: 28 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: SPACING.md, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { fontSize: 18, fontWeight: '800', color: COLORS.textPrimary },
  sub: { fontSize: 13, color: COLORS.textSecondary, paddingHorizontal: SPACING.md, paddingTop: 10 },
  label: { fontSize: 11, fontWeight: '700', color: COLORS.textSecondary, letterSpacing: 1, marginTop: SPACING.md, marginBottom: 8, paddingHorizontal: SPACING.md },
  scoreRow: { flexDirection: 'row', gap: 8, paddingHorizontal: SPACING.md },
  scoreBtn: { flex: 1, padding: 10, borderRadius: RADIUS.md, borderWidth: 1.5, borderColor: COLORS.border, backgroundColor: COLORS.surface, gap: 4, minHeight: 88 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  scoreLabel: { fontSize: 12, fontWeight: '800', color: COLORS.textPrimary, marginTop: 4 },
  scoreDesc: { fontSize: 10, color: COLORS.textSecondary, lineHeight: 13 },
  notes: { minHeight: 80, marginHorizontal: SPACING.md, padding: 12, borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surface, fontSize: 14, color: COLORS.textPrimary, textAlignVertical: 'top' },
  submit: { marginTop: SPACING.lg, marginHorizontal: SPACING.md, height: 52, backgroundColor: COLORS.primary, borderRadius: RADIUS.md, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  submitText: { color: '#fff', fontSize: 16, fontWeight: '700' },
});
