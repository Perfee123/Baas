import React, { memo, useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import {
  ChevronRight,
  Clock,
  Droplets,
  Hammer,
  HardHat,
  Paintbrush,
  Search,
  Trees,
  Wind,
  X,
  Zap,
} from 'lucide-react-native';
import { StatusBanner } from '@/components/ui/StatusBanner';
import { Colors, Radii, Spacing, Typography } from '@/constants/theme';
import { supabase } from '@/lib/supabase';
import type { ServiceCategory } from '@/types/database';
import { formatLkr } from '@/utils/validation';

const CATEGORY_ICON_MAP: Record<string, typeof Zap> = {
  electrician: Zap,
  plumber: Droplets,
  carpenter: Hammer,
  painter: Paintbrush,
  gardener: Trees,
  contractor: HardHat,
  'ac-technician': Wind,
};

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

interface ServiceCardItemProps {
  category: ServiceCategory;
  onPress: (slug: string) => void;
}

const ServiceCardItem = memo(function ServiceCardItem({
  category,
  onPress,
}: ServiceCardItemProps) {
  const scale = useSharedValue(1);
  const IconComp = CATEGORY_ICON_MAP[category.slug] ?? HardHat;

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <AnimatedPressable
      onPress={() => {
        if (Platform.OS !== 'web') {
          void Haptics.selectionAsync();
        }
        onPress(category.slug);
      }}
      onPressIn={() => {
        scale.value = withSpring(0.985, { damping: 18, stiffness: 300 });
      }}
      onPressOut={() => {
        scale.value = withSpring(1, { damping: 16, stiffness: 280 });
      }}
      style={[styles.card, animatedStyle]}>
      <View style={styles.row}>
        <View style={styles.iconCircle}>
          <IconComp size={20} color={Colors.accent} strokeWidth={2} />
        </View>

        <View style={styles.info}>
          <View style={styles.titleRow}>
            <Text style={styles.name}>{category.name}</Text>
            {category.supports_half_hour ? (
              <View style={styles.halfHrPill}>
                <Text style={styles.halfHrText}>½ hr billing</Text>
              </View>
            ) : null}
          </View>

          {category.description ? (
            <Text style={styles.description}>{category.description}</Text>
          ) : null}

          <View style={styles.cardBottomRow}>
            <View style={styles.ratePill}>
              <Text style={styles.rateText}>
                From {formatLkr(Number(category.base_hourly_rate_lkr))}/hr
              </Text>
            </View>

            <View style={styles.browseAction}>
              <Text style={styles.browseText}>Find pros</Text>
              <ChevronRight size={15} color={Colors.textPrimary} strokeWidth={2.2} />
            </View>
          </View>
        </View>
      </View>
    </AnimatedPressable>
  );
});

export default function CategoriesScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [categories, setCategories] = useState<ServiceCategory[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadCategories = useCallback(async () => {
    setError(null);
    try {
      const { data, error: fetchError } = await supabase
        .from('service_categories')
        .select('*')
        .eq('is_active', true)
        .order('sort_order', { ascending: true });

      if (fetchError) throw fetchError;
      setCategories((data as ServiceCategory[]) ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load services.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadCategories();
  }, [loadCategories]);

  const filteredCategories = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return categories;
    return categories.filter(
      (cat) =>
        cat.name.toLowerCase().includes(q) ||
        (cat.description ?? '').toLowerCase().includes(q)
    );
  }, [categories, searchQuery]);

  const handleSelectCategory = useCallback(
    (slug: string) => {
      router.push({
        pathname: '/(tabs)',
        params: { category: slug },
      });
    },
    [router]
  );

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: insets.bottom + 104 },
        ]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              void loadCategories();
            }}
            tintColor={Colors.accent}
          />
        }>
        <Text style={styles.eyebrow}>CATALOG</Text>
        <Text style={styles.heading}>Services</Text>
        <Text style={styles.subheading}>
          Standardized LKR base rates. Any partial hour is billed at half price.
        </Text>

        <View style={styles.searchBox}>
          <Search size={18} color={Colors.textSecondary} strokeWidth={2} />
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Filter trades & services..."
            placeholderTextColor={Colors.textTertiary}
            style={styles.searchInput}
            returnKeyType="search"
          />
          {searchQuery.length > 0 ? (
            <Pressable onPress={() => setSearchQuery('')} hitSlop={8}>
              <X size={16} color={Colors.textSecondary} />
            </Pressable>
          ) : null}
        </View>

        <View style={styles.billingCallout}>
          <Clock size={16} color={Colors.accent} strokeWidth={2} />
          <Text style={styles.billingText}>
            No 20% upfront fees — compare pros and pay only for actual time worked.
          </Text>
        </View>

        {error ? (
          <View style={styles.bannerWrap}>
            <StatusBanner message={error} tone="error" />
          </View>
        ) : null}

        {loading ? (
          <View style={styles.loaderWrap}>
            <ActivityIndicator size="large" color={Colors.accent} />
          </View>
        ) : filteredCategories.length === 0 ? (
          <View style={styles.emptyBox}>
            <Text style={styles.emptyTitle}>No matching services</Text>
            <Text style={styles.emptyBody}>
              Try clearing your filter to view all trades available on බාස්.
            </Text>
          </View>
        ) : (
          <View style={styles.list}>
            {filteredCategories.map((cat) => (
              <ServiceCardItem
                key={cat.id}
                category={cat}
                onPress={handleSelectCategory}
              />
            ))}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  content: {
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.md,
  },
  eyebrow: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 11,
    letterSpacing: 1,
    color: Colors.textSecondary,
    marginBottom: 4,
  },
  heading: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.display,
    color: Colors.textPrimary,
    letterSpacing: -0.8,
  },
  subheading: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.callout,
    color: Colors.textSecondary,
    lineHeight: 20,
    marginTop: Spacing.xs,
    marginBottom: Spacing.lg,
  },
  searchBox: {
    height: 48,
    borderRadius: Radii.input,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surfaceSecondary,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.md,
    gap: Spacing.sm,
    marginBottom: Spacing.md,
  },
  searchInput: {
    flex: 1,
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
    paddingVertical: 8,
  },
  billingCallout: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.md,
    borderRadius: Radii.input,
    backgroundColor: Colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: Spacing.xl,
  },
  billingText: {
    flex: 1,
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: Typography.sizes.caption,
    color: Colors.textPrimary,
    lineHeight: 18,
  },
  bannerWrap: {
    marginBottom: Spacing.lg,
  },
  loaderWrap: {
    paddingVertical: Spacing.xxxl,
    alignItems: 'center',
  },
  emptyBox: {
    padding: Spacing.xl,
    borderRadius: Radii.card,
    backgroundColor: Colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  emptyTitle: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: Typography.sizes.body,
    color: Colors.textPrimary,
  },
  emptyBody: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.callout,
    color: Colors.textSecondary,
    marginTop: 4,
  },
  list: {
    gap: Spacing.md,
  },
  card: {
    backgroundColor: Colors.background,
    borderRadius: Radii.cardLg,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.lg,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.04,
    shadowRadius: 10,
    elevation: 2,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.md,
  },
  iconCircle: {
    width: 44,
    height: 44,
    borderRadius: Radii.pill,
    backgroundColor: Colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  info: {
    flex: 1,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  name: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: Typography.sizes.h3,
    color: Colors.textPrimary,
    letterSpacing: -0.2,
  },
  halfHrPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radii.pill,
    backgroundColor: Colors.successBg,
    borderWidth: 1,
    borderColor: Colors.successBorder,
  },
  halfHrText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 10.5,
    color: Colors.success,
  },
  description: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.callout,
    color: Colors.textSecondary,
    lineHeight: 20,
    marginTop: 4,
  },
  cardBottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: Spacing.md,
    paddingTop: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  ratePill: {
    paddingHorizontal: Spacing.md,
    paddingVertical: 5,
    borderRadius: Radii.pill,
    backgroundColor: Colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  rateText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.caption,
    color: Colors.textPrimary,
  },
  browseAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  browseText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
  },
});
