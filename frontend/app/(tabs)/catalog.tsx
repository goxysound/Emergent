import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, FlatList, Image, TextInput, TouchableOpacity, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { api } from '../../src/api';
import { COLORS, SPACING, RADIUS } from '../../src/theme';
import { Search } from 'lucide-react-native';

export default function Catalog() {
  const [products, setProducts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<string>('All');

  useEffect(() => {
    (async () => {
      try {
        const { data } = await api.get('/products');
        setProducts(data);
      } finally { setLoading(false); }
    })();
  }, []);

  const categories = ['All', ...Array.from(new Set(products.map(p => p.category)))];
  const filtered = products.filter(p =>
    (category === 'All' || p.category === category) &&
    (p.name.toLowerCase().includes(query.toLowerCase()) || p.sku.toLowerCase().includes(query.toLowerCase()))
  );

  if (loading) return <SafeAreaView style={styles.loader}><ActivityIndicator color={COLORS.primary} size="large" /></SafeAreaView>;

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={{ padding: SPACING.md }}>
        <Text style={styles.title} testID="catalog-title">Product Catalog</Text>
        <View style={styles.searchBox}>
          <Search color={COLORS.textSecondary} size={18} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search by name or SKU"
            placeholderTextColor="#A1A1AA"
            value={query}
            onChangeText={setQuery}
            testID="catalog-search"
          />
        </View>
        <FlatList
          data={categories}
          horizontal
          showsHorizontalScrollIndicator={false}
          keyExtractor={(c) => c}
          contentContainerStyle={{ gap: 8, marginTop: 10 }}
          renderItem={({ item }) => (
            <TouchableOpacity
              style={[styles.chip, category === item && styles.chipActive]}
              onPress={() => setCategory(item)}
              testID={`cat-${item}`}
            >
              <Text style={[styles.chipText, category === item && { color: '#fff' }]}>{item}</Text>
            </TouchableOpacity>
          )}
        />
      </View>
      <FlatList
        data={filtered}
        keyExtractor={(p) => p.id}
        numColumns={2}
        contentContainerStyle={{ paddingHorizontal: SPACING.md, paddingBottom: 40, gap: 10 }}
        columnWrapperStyle={{ gap: 10 }}
        renderItem={({ item }) => (
          <View style={styles.pcard} testID={`product-${item.sku}`}>
            {item.image_url ? (
              <Image source={{ uri: item.image_url }} style={styles.pimg} />
            ) : (
              <View style={[styles.pimg, { backgroundColor: COLORS.surface }]} />
            )}
            <Text style={styles.pcat}>{item.category}</Text>
            <Text style={styles.pname} numberOfLines={2}>{item.name}</Text>
            <View style={styles.prow}>
              <Text style={styles.pprice}>₹{item.price}</Text>
              <View style={[styles.stockPill, { backgroundColor: item.stock > 50 ? '#D1FAE5' : item.stock > 0 ? '#FEF3C7' : '#FEE2E2' }]}>
                <Text style={[styles.stockText, { color: item.stock > 50 ? COLORS.success : item.stock > 0 ? COLORS.warning : COLORS.danger }]}>
                  {item.stock > 0 ? `${item.stock} in stock` : 'Out'}
                </Text>
              </View>
            </View>
          </View>
        )}
        ListEmptyComponent={<Text style={{ textAlign: 'center', color: COLORS.textSecondary, marginTop: 40 }}>No products found</Text>}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  loader: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: COLORS.background },
  title: { fontSize: 24, fontWeight: '800', color: COLORS.textPrimary, marginBottom: SPACING.md },
  searchBox: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: COLORS.surface, borderRadius: RADIUS.md, paddingHorizontal: 12, height: 44, borderWidth: 1, borderColor: COLORS.border },
  searchInput: { flex: 1, color: COLORS.textPrimary, fontSize: 14 },
  chip: { paddingHorizontal: 14, height: 34, borderRadius: 17, backgroundColor: COLORS.surface, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: COLORS.border },
  chipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  chipText: { fontSize: 13, color: COLORS.textPrimary, fontWeight: '600' },
  pcard: { flex: 1, backgroundColor: COLORS.surfaceElevated, borderRadius: RADIUS.lg, padding: 10, borderWidth: 1, borderColor: COLORS.border },
  pimg: { width: '100%', height: 110, borderRadius: RADIUS.md, backgroundColor: COLORS.surface },
  pcat: { fontSize: 10, color: COLORS.primary, fontWeight: '700', marginTop: 8, letterSpacing: 0.8 },
  pname: { fontSize: 13, fontWeight: '700', color: COLORS.textPrimary, marginTop: 4, minHeight: 36 },
  prow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 },
  pprice: { fontSize: 16, fontWeight: '800', color: COLORS.textPrimary },
  stockPill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10 },
  stockText: { fontSize: 10, fontWeight: '700' },
});
