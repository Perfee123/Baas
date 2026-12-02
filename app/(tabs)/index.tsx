import React, { memo, useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import Animated, {
  FadeIn,
  SlideInDown,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import Svg, { Circle as SvgCircle, Path } from 'react-native-svg';
import {
  ArrowUpRight,
  BadgeCheck,
  Bell,
  Briefcase,
  ChevronDown,
  Droplets,
  Hammer,
  HardHat,
  LayoutGrid,
  MapPin,
  Paintbrush,
  Search,
  SlidersHorizontal,
  Star,
  Trees,
  Wind,
  X,
  Zap,
} from 'lucide-react-native';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { StatusBanner } from '@/components/ui/StatusBanner';
import { Colors, Radii, Spacing, Typography } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { supabase } from '@/lib/supabase';
import type { ServiceCategory, Worker } from '@/types/database';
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

type SortOption = 'rating' | 'distance' | 'rate';
const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

function getInitials(name: string | null | undefined): string {
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '';
  if (parts.length === 1) return parts[0][0].toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

interface WorkerCardProps {
  worker: Worker;
  onBookPress: (worker: Worker) => void;
}

const WorkerCard = memo(function WorkerCard({ worker, onBookPress }: WorkerCardProps) {
  const btnScale = useSharedValue(1);
  const [imgFailed, setImgFailed] = useState(false);

  const btnAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: btnScale.value }],
  }));

  const showPhoto = Boolean(worker.avatar_url) && !imgFailed;
  const initials = getInitials(worker.full_name) || 'BP';
  const categoryLabel = (worker.category?.name ?? 'Specialist').toUpperCase();

  return (
    <Pressable onPress={() => onBookPress(worker)} style={styles.workerCard}>
      <View style={styles.workerTopRow}>
        <View style={styles.workerPortraitWrap}>
          {showPhoto && worker.avatar_url ? (
            <Image
              source={{ uri: worker.avatar_url }}
              style={styles.workerPortraitImg}
              resizeMode="cover"
              onError={() => setImgFailed(true)}
            />
          ) : (
            <Text style={styles.workerInitials}>{initials}</Text>
          )}
        </View>

        <View style={styles.workerInfoCol}>
          <View style={styles.workerTagRow}>
            <View style={styles.categoryBadge}>
              <Text numberOfLines={1} style={styles.categoryBadgeText}>
                {categoryLabel}
              </Text>
            </View>

            <View style={styles.ratingPill}>
              <Star size={12} color={Colors.warning} fill={Colors.warning} />
              <Text style={styles.ratingText}>{Number(worker.rating).toFixed(1)}</Text>
            </View>
          </View>

          <View style={styles.workerNameRow}>
            <Text numberOfLines={1} style={styles.workerName}>
              {worker.full_name}
            </Text>
            {worker.is_verified ? (
              <BadgeCheck size={16} color={Colors.success} strokeWidth={2.2} />
            ) : null}
          </View>

          <View style={styles.workerMetricsRow}>
            <View style={styles.metricItem}>
              <MapPin size={13} color={Colors.textSecondary} strokeWidth={2} />
              <Text style={styles.metricText}>
                {Number(worker.distance_km).toFixed(1)} km
              </Text>
            </View>
            <View style={styles.metricDot} />
            <View style={styles.metricItem}>
              <Briefcase size={13} color={Colors.textSecondary} strokeWidth={2} />
              <Text style={styles.metricText}>{worker.completed_jobs} jobs</Text>
            </View>
          </View>
        </View>
      </View>

      <View style={styles.workerDivider} />

      <View style={styles.workerFooter}>
        <View>
          <Text style={styles.rateEyebrow}>RATE</Text>
          <Text style={styles.rateValue}>
            {formatLkr(Number(worker.hourly_rate_lkr))}/hr
          </Text>
        </View>

        <AnimatedPressable
          onPress={() => {
            if (Platform.OS !== 'web') {
              void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            }
            onBookPress(worker);
          }}
          onPressIn={() => {
            btnScale.value = withTiming(0.95, { duration: 90 });
          }}
          onPressOut={() => {
            btnScale.value = withTiming(1, { duration: 110 });
          }}
          style={[styles.bookNowBtn, btnAnimatedStyle]}>
          <Text style={styles.bookNowText}>Book Now</Text>
        </AnimatedPressable>
      </View>
    </Pressable>
  );
});

export default function HomeScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { profile } = useAuth();

  const [categories, setCategories] = useState<ServiceCategory[]>([]);
  const [workers, setWorkers] = useState<Worker[]>([]);
  const [selectedSlug, setSelectedSlug] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchModalOpen, setSearchModalOpen] = useState(false);
  const [sortBy, setSortBy] = useState<SortOption>('rating');
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadMarketplace = useCallback(async () => {
    setError(null);
    try {
      const [catRes, workerRes] = await Promise.all([
        supabase
          .from('service_categories')
          .select('*')
          .eq('is_active', true)
          .order('sort_order', { ascending: true }),
        supabase
          .from('workers')
          .select('*, category:service_categories(*)')
          .eq('is_available', true)
          .order('rating', { ascending: false }),
      ]);

      if (catRes.error) throw catRes.error;
      if (workerRes.error) throw workerRes.error;

      setCategories((catRes.data as ServiceCategory[]) ?? []);
      setWorkers((workerRes.data as Worker[]) ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load professionals.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadMarketplace();
  }, [loadMarketplace]);

  const filteredWorkers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = workers.filter((w) => {
      const matchesCat = selectedSlug === 'all' || w.category?.slug === selectedSlug;
      if (!matchesCat) return false;
      if (verifiedOnly && !w.is_verified) return false;
      if (!q) return true;
      return (
        w.full_name.toLowerCase().includes(q) ||
        w.location_area.toLowerCase().includes(q) ||
        (w.category?.name ?? '').toLowerCase().includes(q) ||
        w.bio.toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'distance') {
        return Number(a.distance_km) - Number(b.distance_km);
      }
      if (sortBy === 'rate') {
        return Number(a.hourly_rate_lkr) - Number(b.hourly_rate_lkr);
      }
      return Number(b.rating) - Number(a.rating);
    });
  }, [searchQuery, selectedSlug, sortBy, verifiedOnly, workers]);

  const handleOpenBookService = useCallback(
    (worker: Worker) => {
      setSearchModalOpen(false);
      router.push({
        pathname: '/book-service',
        params: { workerId: worker.id },
      });
    },
    [router]
  );

  return (
    <View style={[styles.safeArea, { paddingTop: insets.top }]}>
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: insets.bottom + 110 },
        ]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              void loadMarketplace();
            }}
            tintColor={Colors.accent}
          />
        }>
        {/* Clean Header: Location Left + Notification Bell Right (no profile pic on Home) */}
        <View style={styles.topRow}>
          <Pressable
            onPress={() => router.push('/(auth)/about-you')}
            style={styles.locationBlock}>
            <View style={styles.locationIconCircle}>
              <MapPin size={17} color={Colors.accent} strokeWidth={2.2} />
            </View>
            <View style={styles.locationTextWrap}>
              <Text style={styles.locationEyebrow}>YOUR LOCATION</Text>
              <View style={styles.locationValueRow}>
                <Text style={styles.addressText} numberOfLines={1}>
                  {profile?.homeAddress ?? 'Colombo, LK'}
                </Text>
                <ChevronDown size={14} color={Colors.textPrimary} strokeWidth={2.2} />
              </View>
            </View>
          </Pressable>

          <Pressable
            onPress={() => router.push('/(tabs)/bookings')}
            style={styles.bellBtn}
            accessibilityLabel="Notifications">
            <Bell size={19} color={Colors.textPrimary} strokeWidth={2} />
            <View style={styles.bellDot} />
          </Pressable>
        </View>

        {/* Clean Headline */}
        <View style={styles.heroBlock}>
          <Text style={styles.heroTitle}>Find a pro.</Text>
          <Text style={styles.heroSubtitle}>Book trusted services on demand.</Text>
        </View>

        {/* Rounded Search Trigger + Filter Pill (opens animated full-screen Search & Filter) */}
        <View style={styles.searchRow}>
          <Pressable
            onPress={() => setSearchModalOpen(true)}
            style={styles.searchTrigger}>
            <Search size={18} color={Colors.textSecondary} strokeWidth={2} />
            <Text
              numberOfLines={1}
              style={[
                styles.searchPlaceholder,
                Boolean(searchQuery) && styles.searchPlaceholderFilled,
              ]}>
              {searchQuery || 'Search for a service...'}
            </Text>
          </Pressable>

          <Pressable
            onPress={() => setSearchModalOpen(true)}
            style={styles.filterBtn}
            accessibilityLabel="Open search and filters">
            <SlidersHorizontal size={18} color={Colors.textInverse} strokeWidth={2.1} />
          </Pressable>
        </View>

        {/* Patterned Obsidian Spotlight Card */}
        <Pressable
          onPress={() => setSearchModalOpen(true)}
          style={styles.spotlightCard}>
          <View pointerEvents="none" style={styles.spotlightPattern}>
            <Svg width="180" height="140" viewBox="0 0 180 140">
              <SvgCircle cx="136" cy="40" r="68" stroke="rgba(255,255,255,0.08)" strokeWidth="1" fill="none" />
              <SvgCircle cx="136" cy="40" r="46" stroke="rgba(255,255,255,0.12)" strokeWidth="1" fill="none" />
              <SvgCircle cx="136" cy="40" r="24" stroke="rgba(255,255,255,0.16)" strokeWidth="1" fill="none" />
              <Path
                d="M12 120 Q 65 92, 118 114 T 180 100"
                stroke="rgba(255,255,255,0.12)"
                strokeWidth="1.5"
                fill="none"
              />
            </Svg>
          </View>

          <View style={styles.spotlightBadge}>
            <Text style={styles.spotlightBadgeText}>SAME-DAY DISPATCH</Text>
          </View>
          <Text style={styles.spotlightTitle}>Need a trusted pro today?</Text>
          <Text style={styles.spotlightSubtitle}>
            Upfront LKR rates • Verified islandwide pros
          </Text>
          <View style={styles.spotlightCta}>
            <Text style={styles.spotlightCtaText}>Browse & Book</Text>
            <ArrowUpRight size={14} color={Colors.textPrimary} strokeWidth={2.3} />
          </View>
        </Pressable>

        {error ? (
          <View style={styles.bannerWrap}>
            <StatusBanner message={error} tone="error" />
          </View>
        ) : null}

        {/* Clean Category Pills */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Categories</Text>
          <Pressable onPress={() => router.push('/(tabs)/explore')} hitSlop={8}>
            <Text style={styles.sectionAction}>See all</Text>
          </Pressable>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.categoryRow}>
          <Pressable
            onPress={() => setSelectedSlug('all')}
            style={[styles.catPill, selectedSlug === 'all' && styles.catPillActive]}>
            <LayoutGrid
              size={15}
              color={selectedSlug === 'all' ? Colors.textInverse : Colors.textPrimary}
              strokeWidth={2}
            />
            <Text style={[styles.catPillText, selectedSlug === 'all' && styles.catPillTextActive]}>
              All Services
            </Text>
          </Pressable>

          {categories.map((cat) => {
            const active = selectedSlug === cat.slug;
            const IconComp = CATEGORY_ICON_MAP[cat.slug] ?? HardHat;
            return (
              <Pressable
                key={cat.id}
                onPress={() => setSelectedSlug(active ? 'all' : cat.slug)}
                style={[styles.catPill, active && styles.catPillActive]}>
                <IconComp
                  size={15}
                  color={active ? Colors.textInverse : Colors.textPrimary}
                  strokeWidth={2}
                />
                <Text style={[styles.catPillText, active && styles.catPillTextActive]}>
                  {cat.name}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* Top Pros Nearby */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Top Pros Nearby</Text>
          <Pressable onPress={() => setSearchModalOpen(true)} hitSlop={8}>
            <Text style={styles.sectionAction}>Filter</Text>
          </Pressable>
        </View>

        {loading ? (
          <View style={styles.loaderWrap}>
            <ActivityIndicator size="large" color={Colors.accent} />
          </View>
        ) : filteredWorkers.length === 0 ? (
          <Card surface="secondary" radius="md" padding="lg">
            <Text style={styles.emptyTitle}>No matching professionals</Text>
            <Text style={styles.emptyBody}>
              Try clearing your search or selecting All Services.
            </Text>
          </Card>
        ) : (
          <View style={styles.workersList}>
            {filteredWorkers.map((worker) => (
              <WorkerCard
                key={worker.id}
                worker={worker}
                onBookPress={handleOpenBookService}
              />
            ))}
          </View>
        )}
      </ScrollView>

      {/* Full-Screen Animated Search & Filter Sheet */}
      <Modal
        visible={searchModalOpen}
        animationType="none"
        transparent={false}
        onRequestClose={() => setSearchModalOpen(false)}>
        <Animated.View
          entering={FadeIn.duration(150)}
          style={[
            styles.modalRoot,
            {
              paddingTop: insets.top + Spacing.md,
              paddingBottom: insets.bottom + Spacing.md,
            },
          ]}>
          <Animated.View entering={SlideInDown.duration(220)} style={styles.modalInner}>
            <View style={styles.modalSearchRow}>
              <View style={styles.modalSearchInputWrap}>
                <Search size={18} color={Colors.textSecondary} strokeWidth={2} />
                <TextInput
                  value={searchQuery}
                  onChangeText={setSearchQuery}
                  placeholder="Search electrician, plumber, Colombo..."
                  placeholderTextColor={Colors.textTertiary}
                  cursorColor={Colors.textPrimary}
                  selectionColor="rgba(17, 24, 39, 0.22)"
                  autoFocus
                  style={styles.modalSearchInput}
                />
                {searchQuery.length > 0 ? (
                  <Pressable onPress={() => setSearchQuery('')} hitSlop={8}>
                    <X size={16} color={Colors.textSecondary} />
                  </Pressable>
                ) : null}
              </View>

              <Pressable
                onPress={() => setSearchModalOpen(false)}
                style={styles.modalCloseBtn}
                hitSlop={8}>
                <X size={20} color={Colors.textPrimary} strokeWidth={2} />
              </Pressable>
            </View>

            <View style={styles.filterGroup}>
              <Text style={styles.filterLabel}>Sort by</Text>
              <View style={styles.filterChipsRow}>
                {(
                  [
                    { key: 'rating', label: 'Top Rated' },
                    { key: 'distance', label: 'Nearest' },
                    { key: 'rate', label: 'Lowest Rate' },
                  ] as const
                ).map((item) => {
                  const active = sortBy === item.key;
                  return (
                    <Pressable
                      key={item.key}
                      onPress={() => setSortBy(item.key)}
                      style={[styles.filterChip, active && styles.filterChipActive]}>
                      <Text
                        style={[
                          styles.filterChipText,
                          active && styles.filterChipTextActive,
                        ]}>
                        {item.label}
                      </Text>
                    </Pressable>
                  );
                })}
                <Pressable
                  onPress={() => setVerifiedOnly((prev) => !prev)}
                  style={[styles.filterChip, verifiedOnly && styles.filterChipActive]}>
                  <Text
                    style={[
                      styles.filterChipText,
                      verifiedOnly && styles.filterChipTextActive,
                    ]}>
                    Verified
                  </Text>
                </Pressable>
              </View>
            </View>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.modalCatScroll}
              contentContainerStyle={styles.modalCatContent}>
              <Pressable
                onPress={() => setSelectedSlug('all')}
                style={[styles.catPill, selectedSlug === 'all' && styles.catPillActive]}>
                <Text
                  style={[styles.catPillText, selectedSlug === 'all' && styles.catPillTextActive]}>
                  All
                </Text>
              </Pressable>
              {categories.map((cat) => {
                const active = selectedSlug === cat.slug;
                return (
                  <Pressable
                    key={cat.id}
                    onPress={() => setSelectedSlug(active ? 'all' : cat.slug)}
                    style={[styles.catPill, active && styles.catPillActive]}>
                    <Text style={[styles.catPillText, active && styles.catPillTextActive]}>
                      {cat.name}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            <ScrollView
              style={styles.modalResultsScroll}
              contentContainerStyle={styles.modalResultsContent}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}>
              <Text style={styles.resultsCount}>
                {filteredWorkers.length} professional{filteredWorkers.length === 1 ? '' : 's'} found
              </Text>
              <View style={styles.workersList}>
                {filteredWorkers.map((worker) => (
                  <WorkerCard
                    key={worker.id}
                    worker={worker}
                    onBookPress={handleOpenBookService}
                  />
                ))}
              </View>
            </ScrollView>

            <View style={styles.modalBottomBar}>
              <Button
                label="Show Results"
                onPress={() => setSearchModalOpen(false)}
              />
            </View>
          </Animated.View>
        </Animated.View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  content: {
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.lg,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.xl,
    gap: Spacing.md,
  },
  locationBlock: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  locationIconCircle: {
    width: 40,
    height: 40,
    borderRadius: Radii.pill,
    backgroundColor: Colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  locationTextWrap: {
    flex: 1,
  },
  locationEyebrow: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 10.5,
    letterSpacing: 0.8,
    color: Colors.textSecondary,
  },
  locationValueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 1,
  },
  addressText: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
    flexShrink: 1,
  },
  bellBtn: {
    width: 42,
    height: 42,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  bellDot: {
    position: 'absolute',
    top: 10,
    right: 11,
    width: 7,
    height: 7,
    borderRadius: Radii.pill,
    backgroundColor: Colors.accent,
    borderWidth: 1.5,
    borderColor: Colors.background,
  },
  heroBlock: {
    marginBottom: Spacing.xl,
  },
  heroTitle: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 32,
    color: Colors.textPrimary,
    letterSpacing: -0.9,
  },
  heroSubtitle: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.body,
    color: Colors.textSecondary,
    marginTop: 4,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    marginBottom: Spacing.xxl,
  },
  searchTrigger: {
    flex: 1,
    height: 54,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surfaceSecondary,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.lg,
    gap: Spacing.sm,
  },
  searchPlaceholder: {
    flex: 1,
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.body,
    color: Colors.textTertiary,
  },
  searchPlaceholderFilled: {
    color: Colors.textPrimary,
    fontFamily: Typography.fonts.bodyMedium,
  },
  filterBtn: {
    width: 54,
    height: 54,
    borderRadius: 22,
    backgroundColor: Colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  spotlightCard: {
    borderRadius: Radii.cardLg,
    backgroundColor: Colors.accent,
    padding: Spacing.xl,
    marginBottom: Spacing.xxl,
    overflow: 'hidden',
    position: 'relative',
  },
  spotlightPattern: {
    position: 'absolute',
    right: -12,
    top: -10,
  },
  spotlightBadge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radii.pill,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    marginBottom: Spacing.sm,
  },
  spotlightBadgeText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 10,
    letterSpacing: 0.9,
    color: Colors.textInverse,
  },
  spotlightTitle: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 20,
    color: Colors.textInverse,
    letterSpacing: -0.4,
  },
  spotlightSubtitle: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.callout,
    color: 'rgba(255, 255, 255, 0.78)',
    marginTop: 4,
    marginBottom: Spacing.lg,
  },
  spotlightCta: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: Spacing.lg,
    paddingVertical: 9,
    borderRadius: Radii.pill,
    backgroundColor: Colors.background,
  },
  spotlightCtaText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
  },
  bannerWrap: {
    marginBottom: Spacing.lg,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.md,
  },
  sectionTitle: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.h3,
    color: Colors.textPrimary,
    letterSpacing: -0.3,
  },
  sectionAction: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.textSecondary,
  },
  categoryRow: {
    gap: Spacing.sm,
    paddingBottom: Spacing.xxl,
  },
  catPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: Spacing.lg,
    paddingVertical: 11,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surfaceSecondary,
  },
  catPillActive: {
    backgroundColor: Colors.accent,
    borderColor: Colors.accent,
  },
  catPillText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
  },
  catPillTextActive: {
    color: Colors.textInverse,
  },
  loaderWrap: {
    paddingVertical: Spacing.xxxl,
    alignItems: 'center',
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
  workersList: {
    gap: Spacing.md,
  },
  workerCard: {
    backgroundColor: Colors.background,
    borderRadius: Radii.cardLg,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.lg,
  },
  workerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  workerPortraitWrap: {
    width: 70,
    height: 70,
    borderRadius: Radii.card,
    backgroundColor: Colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  workerPortraitImg: {
    width: '100%',
    height: '100%',
  },
  workerInitials: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 22,
    color: Colors.textPrimary,
  },
  workerInfoCol: {
    flex: 1,
    gap: 5,
  },
  workerTagRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  categoryBadge: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: Radii.pill,
    backgroundColor: Colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  categoryBadgeText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 10,
    letterSpacing: 0.5,
    color: Colors.textSecondary,
  },
  ratingPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radii.pill,
    backgroundColor: Colors.warningBg,
    borderWidth: 1,
    borderColor: Colors.warningBorder,
  },
  ratingText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 12,
    color: Colors.warning,
  },
  workerNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  workerName: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.h3,
    color: Colors.textPrimary,
    flexShrink: 1,
  },
  workerMetricsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  metricItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  metricText: {
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: Typography.sizes.caption,
    color: Colors.textSecondary,
  },
  metricDot: {
    width: 3,
    height: 3,
    borderRadius: 1.5,
    backgroundColor: Colors.textTertiary,
  },
  workerDivider: {
    height: 1,
    backgroundColor: Colors.border,
    marginVertical: Spacing.md,
  },
  workerFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  rateEyebrow: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 10,
    letterSpacing: 0.6,
    color: Colors.textSecondary,
  },
  rateValue: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.h3,
    color: Colors.textPrimary,
    marginTop: 1,
  },
  bookNowBtn: {
    backgroundColor: Colors.accent,
    borderRadius: Radii.pill,
    paddingHorizontal: Spacing.xl,
    paddingVertical: 11,
  },
  bookNowText: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.textInverse,
  },
  modalRoot: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  modalInner: {
    flex: 1,
    paddingHorizontal: Spacing.xl,
  },
  modalSearchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    marginBottom: Spacing.lg,
  },
  modalSearchInputWrap: {
    flex: 1,
    height: 52,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Colors.borderFocused,
    backgroundColor: Colors.surfaceSecondary,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.lg,
    gap: Spacing.sm,
  },
  modalSearchInput: {
    flex: 1,
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.body,
    color: Colors.textPrimary,
  },
  modalCloseBtn: {
    width: 44,
    height: 44,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterGroup: {
    marginBottom: Spacing.md,
  },
  filterLabel: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.caption,
    color: Colors.textSecondary,
    marginBottom: Spacing.sm,
  },
  filterChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  filterChip: {
    paddingHorizontal: Spacing.md,
    paddingVertical: 7,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surfaceSecondary,
  },
  filterChipActive: {
    backgroundColor: Colors.accent,
    borderColor: Colors.accent,
  },
  filterChipText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.caption,
    color: Colors.textPrimary,
  },
  filterChipTextActive: {
    color: Colors.textInverse,
  },
  modalCatScroll: {
    maxHeight: 46,
    marginBottom: Spacing.md,
  },
  modalCatContent: {
    gap: Spacing.sm,
    alignItems: 'center',
  },
  modalResultsScroll: {
    flex: 1,
  },
  modalResultsContent: {
    paddingBottom: Spacing.xl,
  },
  resultsCount: {
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: Typography.sizes.caption,
    color: Colors.textSecondary,
    marginBottom: Spacing.md,
  },
  modalBottomBar: {
    paddingTop: Spacing.sm,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
});
