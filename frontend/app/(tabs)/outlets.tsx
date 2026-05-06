import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, Alert, ActivityIndicator, TextInput } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Location from 'expo-location';
import { api } from '../../src/api';
import { COLORS, SPACING, RADIUS } from '../../src/theme';
import { MapPin, Phone, CheckCircle2 } from 'lucide-react-native';

export default function Outlets() {
  const [outlets, setOutlets] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [checkingId, setCheckingId] = useState<string | null>(null);
  const [query, setQuery] = useState('');

  const load = async () => {
    try {
      const { data } = await api.get('/outlets');
      setOutlets(data);
    } finally { setLoading(false); }
  };

  useEffect(() => { load(); }, []);

  const checkIn = async (outlet: any) => {
    setCheckingId(outlet.id);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      let lat = outlet.latitude, lng = outlet.longitude;
      if (status === 'granted') {
        const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        lat = loc.coords.latitude;
        lng = loc.coords.longitude;
      }
      await api.post('/visits', { outlet_id: outlet.id, latitude: lat, longitude: lng });
      Alert.alert('Visit Logged', `Checked in at ${outlet.name}`);
    } catch (e: any) {
      Alert.alert('Error', e?.response?.data?.detail || 'Failed to check in');
    } finally {
      setCheckingId(null);
    }
  };

  const filtered = outlets.filter(o => o.name.toLowerCase().includes(query.toLowerCase()) || o.address.toLowerCase().includes(query.toLowerCase()));

  if (loading) return <SafeAreaView style={styles.loader}><ActivityIndicator color={COLORS.primary} size="large" /></SafeAreaView>;

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={{ padding: SPACING.md }}>
        <Text style={styles.title} testID="outlets-title">Outlets & Visits</Text>
        <TextInput
          style={styles.search}
          placeholder="Search outlets..."
          placeholderTextColor="#A1A1AA"
          value={query}
          onChangeText={setQuery}
          testID="outlets-search"
        />
      </View>
      <FlatList
        data={filtered}
        keyExtractor={(o) => o.id}
        contentContainerStyle={{ padding: SPACING.md, gap: 10, paddingBottom: 40 }}
        renderItem={({ item }) => (
          <View style={styles.card} testID={`outlet-${item.id}`}>
            <View style={styles.cardTop}>
              <View style={{ flex: 1 }}>
                <Text style={styles.oname}>{item.name}</Text>
                <Text style={styles.oowner}>{item.owner_name}</Text>
              </View>
              <View style={styles.channel}><Text style={styles.channelText}>{item.channel.replace('_', ' ')}</Text></View>
            </View>
            <View style={styles.row}><MapPin color={COLORS.textSecondary} size={14} /><Text style={styles.rowText}>{item.address}</Text></View>
            <View style={styles.row}><Phone color={COLORS.textSecondary} size={14} /><Text style={styles.rowText}>{item.phone}</Text></View>
            <TouchableOpacity
              style={styles.checkinBtn}
              onPress={() => checkIn(item)}
              disabled={checkingId === item.id}
              testID={`checkin-${item.id}`}
            >
              <CheckCircle2 color="#fff" size={16} />
              <Text style={styles.checkinText}>{checkingId === item.id ? 'Checking in…' : 'GPS Check-in'}</Text>
            </TouchableOpacity>
          </View>
        )}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  loader: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: COLORS.background },
  title: { fontSize: 24, fontWeight: '800', color: COLORS.textPrimary, marginBottom: SPACING.md },
  search: { height: 44, backgroundColor: COLORS.surface, borderRadius: RADIUS.md, paddingHorizontal: 14, fontSize: 14, color: COLORS.textPrimary, borderWidth: 1, borderColor: COLORS.border },
  card: { backgroundColor: COLORS.surfaceElevated, borderRadius: RADIUS.lg, padding: SPACING.md, borderWidth: 1, borderColor: COLORS.border, gap: 8 },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  oname: { fontSize: 16, fontWeight: '700', color: COLORS.textPrimary },
  oowner: { fontSize: 12, color: COLORS.textSecondary, marginTop: 2 },
  channel: { backgroundColor: '#EEF2FF', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 4 },
  channelText: { fontSize: 10, color: COLORS.primary, fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  rowText: { fontSize: 13, color: COLORS.textSecondary, flex: 1 },
  checkinBtn: { marginTop: 8, height: 42, backgroundColor: COLORS.primary, borderRadius: RADIUS.md, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  checkinText: { color: '#fff', fontWeight: '700', fontSize: 14 },
});
