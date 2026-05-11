import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, SectionList, Image, TextInput, TouchableOpacity, ActivityIndicator, FlatList } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { api } from '../../src/api';
import { COLORS, SPACING, RADIUS } from '../../src/theme';
import { Search, FolderOpen } from 'lucide-react-native';

type Catalog = { id: string; name: string; channel: string; description?: string };
type Product = { id: string; sku: string; name: string; category: string; price: number; stock: number; image_url?: string; catalog_ids: string[] };

export default function Catalog() {
  const [catalogs, setCatalogs] = useState<Catalog[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [activeCatalog, setActiveCatalog] = useState<string>('all'); // 'all' or catalog id

  useEffect(() => {
    (async () => {
      try {
        const [c, p] = await Promise.all([api.get('/catalogs'), api.get('/products')]);
        setCatalogs(c.data);
        setProducts(p.data);
      } finally { setLoading(false); }
    })();
  }, []);

  const filteredProducts = useMemo(() =>
    products.filter(p =>
      p.name.toLowerCase().includes(query.toLowerCase()) || p.sku.toLowerCase().includes(query.toLowerCase())
    ), [products, query]);

  // Build sections: when activeCatalog === 'all', group by every catalog (a product appears in each catalog it belongs to)
  const sections = useMemo(() => {
    if (activeCatalog !== 'all') {
      const cat = catalogs.find(c => c.id === activeCatalog);
      if (!cat) return [];
      return [{
        catalog: cat,
        data: filteredProducts.filter(p => p.catalog_ids.includes(cat.id)),
      }];
    }
    return catalogs.map(cat => ({
      catalog: cat,
      data: filteredProducts.filter(p => p.catalog_ids.includes(cat.id)),
    })).filter(s => s.data.length > 0);
  }, [catalogs, filteredProducts, activeCatalog]);

  if (loading) return <SafeAreaView style={styles.loader}><ActivityIndicator color={COLORS.primary} size="large" /></SafeAreaView>;

  const chips: { id: string; label: string; count: number }[] = [
    { id: 'all', label: 'All', count: filteredProducts.length },
    ...catalogs.map(c => ({ id: c.id, label: c.name, count: filteredProducts.filter(p => p.catalog_ids.includes(c.id)).length })),
  ];

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={{ padding: SPACING.md, paddingBottom: 4 }}>
        <Text style={styles.title} testID="catalog-title">Catalogs</Text>
        <Text style={styles.subtitle}>{catalogs.length} catalogs • {products.length} SKUs</Text>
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
          data={chips}
          horizontal
          showsHorizontalScrollIndicator={false}
          keyExtractor={(c) => c.id}
          contentContainerStyle={{ gap: 8, marginTop: 12, paddingRight: 8 }}
          renderItem={({ item }) => (
            <TouchableOpacity
              style={[styles.chip, activeCatalog === item.id && styles.chipActive]}
              onPress={() => setActiveCatalog(item.id)}
              testID={`cat-chip-${item.id}`}
            >
              <Text style={[styles.chipText, activeCatalog === item.id && { color: '#fff' }]} numberOfLines={1}>
                {item.label} <Text style={[styles.chipCount, activeCatalog === item.id && { color: 'rgba(255,255,255,0.7)' }]}>{item.count}</Text>
              </Text>
            </TouchableOpacity>
          )}
        />
      </View>

      <SectionList
        sections={sections}
        keyExtractor={(item, idx) => `${item.id}-${idx}`}
        contentContainerStyle={{ paddingHorizontal: SPACING.md, paddingBottom: 40 }}
        stickySectionHeadersEnabled={false}
        renderSectionHeader={({ section }) => (
          <View style={styles.sectionHeader}>
            <View style={styles.sectionIcon}><FolderOpen color={COLORS.primary} size={16} /></View>
            <View style={{ flex: 1 }}>
              <Text style={styles.sectionTitle} testID={`section-${section.catalog.id}`}>{section.catalog.name}</Text>
              {section.catalog.description ? <Text style={styles.sectionDesc} numberOfLines={1}>{section.catalog.description}</Text> : null}
            </View>
            <Text style={styles.sectionCount}>{section.data.length}</Text>
          </View>
        )}
        renderItem={({ item }) => (
          <View style={styles.pcard} testID={`product-${item.sku}`}>
            {item.image_url ? <Image source={{ uri: item.image_url }} style={styles.pimg} /> : <View style={[styles.pimg, { backgroundColor: COLORS.surface }]} />}
            <View style={{ flex: 1 }}>
              <Text style={styles.pcat}>{item.category} • {item.sku}</Text>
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
  title: { fontSize: 24, fontWeight: '800', color: COLORS.textPrimary },
  subtitle: { fontSize: 12, color: COLORS.textSecondary, marginTop: 2, marginBottom: SPACING.md },
  searchBox: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: COLORS.surface, borderRadius: RADIUS.md, paddingHorizontal: 12, height: 44, borderWidth: 1, borderColor: COLORS.border },
  searchInput: { flex: 1, color: COLORS.textPrimary, fontSize: 14 },
  chip: { paddingHorizontal: 14, height: 34, borderRadius: 17, backgroundColor: COLORS.surface, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: COLORS.border, flexDirection: 'row' },
  chipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  chipText: { fontSize: 13, color: COLORS.textPrimary, fontWeight: '600' },
  chipCount: { fontSize: 11, color: COLORS.textSecondary, fontWeight: '700' },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: SPACING.lg, marginBottom: SPACING.sm, paddingHorizontal: 4 },
  sectionIcon: { width: 32, height: 32, borderRadius: 16, backgroundColor: '#EEF2FF', alignItems: 'center', justifyContent: 'center' },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: COLORS.textPrimary },
  sectionDesc: { fontSize: 11, color: COLORS.textSecondary, marginTop: 2 },
  sectionCount: { fontSize: 12, color: COLORS.textSecondary, fontWeight: '700', backgroundColor: COLORS.surface, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10 },
  pcard: { flexDirection: 'row', gap: 10, backgroundColor: COLORS.surfaceElevated, borderRadius: RADIUS.lg, padding: 10, borderWidth: 1, borderColor: COLORS.border, marginBottom: 8 },
  pimg: { width: 70, height: 70, borderRadius: RADIUS.md, backgroundColor: COLORS.surface },
  pcat: { fontSize: 10, color: COLORS.primary, fontWeight: '700', letterSpacing: 0.8 },
  pname: { fontSize: 14, fontWeight: '700', color: COLORS.textPrimary, marginTop: 4 },
  prow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 },
  pprice: { fontSize: 16, fontWeight: '800', color: COLORS.textPrimary },
  stockPill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10 },
  stockText: { fontSize: 10, fontWeight: '700' },
});
