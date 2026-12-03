import React, { useEffect, useState } from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../src/theme/ThemeContext';
import { useToast } from '../src/state/ToastContext';
import { LiveApi } from '../src/services/apiClient';
import { ShopCategory, ShopProduct } from '../src/types/models';
import { Palette } from '../src/theme/colors';
import { GlassCard } from '../src/components/GlassCard';
import { PrimaryButton } from '../src/components/PrimaryButton';
import { DumbbellLoadingIndicator } from '../src/components/DumbbellLoadingIndicator';
import { withReadTimeout } from '../src/utils/withReadTimeout';

export default function ShopRouteScreen() {
  const { colors } = useTheme();
  const { showToast } = useToast();
  const router = useRouter();

  const [categories, setCategories] = useState<ShopCategory[]>([]);
  const [products, setProducts] = useState<ShopProduct[]>([]);
  const [selectedCat, setSelectedCat] = useState<string>('ALL');
  const [cart, setCart] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    withReadTimeout(LiveApi.getShopCatalog())
      .then((res) => {
        if (!active) return;
        setCategories(res.categories);
        setProducts(res.products);
      })
      .catch(() => { if (active) setLoadError(true); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [loadAttempt]);

  const visibleProducts = products.filter(
    (p) => selectedCat === 'ALL' || p.categoryId === selectedCat
  );

  const cartCount = Object.values(cart).reduce((a, b) => a + b, 0);
  const cartTotal = products.reduce(
    (sum, p) => sum + Number(p.price || 0) * (cart[p.id] || 0),
    0
  );

  const addToCart = (id: string) => {
    setCart((prev) => ({ ...prev, [id]: (prev[id] || 0) + 1 }));
    showToast('Added to bag.', 'success');
  };

  const removeFromCart = (id: string) => {
    setCart((prev) => {
      const next = { ...prev };
      if ((next[id] || 0) <= 1) delete next[id];
      else next[id] -= 1;
      return next;
    });
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      <View style={[styles.topBar, { borderBottomColor: colors.border }]}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="chevron-back" size={24} color={colors.text} />
        </Pressable>
        <Text style={[styles.title, { color: colors.text }]}>Beyounge Shop</Text>
        <Text style={{ color: Palette.purple, fontWeight: '800', fontSize: 13 }}>
          Bag ({cartCount})
        </Text>
      </View>

      {loading ? (
        <View style={styles.center}>
          <DumbbellLoadingIndicator label="Loading Beyounge Gear..." />
        </View>
      ) : loadError ? (
        <View style={[styles.center, { padding: 24, gap: 16 }]}>
          <Text style={{ color: colors.text }}>Could not load the shop.</Text>
          <PrimaryButton title="Try again" onPress={() => { setLoading(true); setLoadError(false); setLoadAttempt((n) => n + 1); }} />
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.content}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.catRow}>
            <Pressable
              onPress={() => setSelectedCat('ALL')}
              style={[
                styles.catChip,
                {
                  backgroundColor: selectedCat === 'ALL' ? Palette.purple : colors.surface,
                  borderColor: selectedCat === 'ALL' ? Palette.purple : colors.border,
                },
              ]}
            >
              <Text style={{ color: selectedCat === 'ALL' ? '#FFF' : colors.text, fontWeight: '700', fontSize: 12 }}>
                All
              </Text>
            </Pressable>
            {categories.map((cat) => (
              <Pressable
                key={cat.id}
                onPress={() => setSelectedCat(cat.id)}
                style={[
                  styles.catChip,
                  {
                    backgroundColor: selectedCat === cat.id ? Palette.purple : colors.surface,
                    borderColor: selectedCat === cat.id ? Palette.purple : colors.border,
                  },
                ]}
              >
                <Text
                  style={{
                    color: selectedCat === cat.id ? '#FFF' : colors.text,
                    fontWeight: '700',
                    fontSize: 12,
                  }}
                >
                  {cat.name}
                </Text>
              </Pressable>
            ))}
          </ScrollView>

          {visibleProducts.length === 0 ? (
            <GlassCard>
              <Text style={{ color: colors.textSecondary, textAlign: 'center', paddingVertical: 14 }}>
                No products available in this category yet.
              </Text>
            </GlassCard>
          ) : (
            <View style={styles.grid}>
              {visibleProducts.map((item) => (
                <GlassCard key={item.id} style={styles.productCard}>
                  {item.imageUrl ? (
                    <Image source={{ uri: item.imageUrl }} style={styles.productImg} />
                  ) : (
                    <View style={[styles.productImg, { backgroundColor: Palette.purple + '18', alignItems: 'center', justifyContent: 'center' }]}>
                      <Ionicons name="bag-outline" size={28} color={Palette.purple} />
                    </View>
                  )}
                  <Text numberOfLines={1} style={[styles.brand, { color: colors.textSecondary }]}>
                    {item.brand || 'Beyounge'}
                  </Text>
                  <Text numberOfLines={2} style={[styles.prodName, { color: colors.text }]}>
                    {item.name}
                  </Text>
                  <View style={styles.priceRow}>
                    <Text style={[styles.price, { color: Palette.emerald }]}>
                      ₹{Number(item.price || 0).toFixed(0)}
                    </Text>
                    <Pressable
                      onPress={() => addToCart(item.id)}
                      accessibilityRole="button"
                      accessibilityLabel={`Add ${item.name} to bag`}
                      style={[styles.addBtn, { backgroundColor: Palette.purple }]}
                    >
                      <Ionicons name="add" size={16} color="#FFF" />
                    </Pressable>
                  </View>
                </GlassCard>
              ))}
            </View>
          )}

          {cartCount > 0 && (
            <GlassCard style={styles.cartCard}>
              {products.filter((item) => cart[item.id]).map((item) => (
                <View key={item.id} style={styles.priceRow}>
                  <Text style={{ color: colors.text, flex: 1 }}>{item.name} × {cart[item.id]}</Text>
                  <Pressable accessibilityRole="button" accessibilityLabel={`Remove one ${item.name} from bag`} onPress={() => removeFromCart(item.id)} hitSlop={8}>
                    <Ionicons name="remove-circle-outline" size={24} color={Palette.purple} />
                  </Pressable>
                </View>
              ))}
              <Text style={[styles.cartTitle, { color: colors.text }]}>
                Order Total: ₹{cartTotal.toFixed(0)} ({cartCount} items)
              </Text>
              <Text style={{ color: colors.textSecondary }}>Checkout is unavailable while order processing is being set up.</Text>
            </GlassCard>
          )}
        </ScrollView>
      )}

    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  backBtn: { padding: 4 },
  title: { fontSize: 17, fontWeight: '800' },
  content: { padding: 16, paddingBottom: 40, gap: 14 },
  catRow: { gap: 8 },
  catChip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 12,
    borderWidth: 1,
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  productCard: { width: '48.2%', gap: 6 },
  productImg: { width: '100%', height: 120, borderRadius: 12 },
  brand: { fontSize: 10, fontWeight: '700', textTransform: 'uppercase' },
  prodName: { fontSize: 13, fontWeight: '700', minHeight: 34 },
  priceRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  price: { fontSize: 15, fontWeight: '800' },
  addBtn: { width: 28, height: 28, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  cartCard: { gap: 10 },
  cartTitle: { fontSize: 16, fontWeight: '800' },
});
