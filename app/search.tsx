import React, { useEffect, useMemo, useState } from 'react';
import {
  Keyboard,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import Animated, { FadeInDown } from 'react-native-reanimated';
import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  Clock,
  Flame,
  Search,
  SlidersHorizontal,
  Star,
  X,
} from 'lucide-react-native';
import { CategorySvgIcon } from '@/components/marketplace/CategorySvgIcon';
import { WorkerCard } from '@/components/marketplace/WorkerCard';
import { BottomSheetModal } from '@/components/ui/BottomSheetModal';
import { Button } from '@/components/ui/Button';
import { WorkerCardSkeleton } from '@/components/ui/Skeleton';
import { StatusBanner } from '@/components/ui/StatusBanner';
import { getCategoryLabel } from '@/constants/translations';
import { Colors, Radii, Spacing, Typography } from '@/constants/theme';
import { useAppState } from '@/context/AppStateContext';
import { useLanguage } from '@/context/LanguageContext';
import { useAuth } from '@/context/AuthContext';
import { accountStorageKey } from '@/lib/customerPrefs';
import { matchesSearchQuery } from '@/utils/locationCoords';
import { effectiveWorkerRating } from '@/utils/validation';

type SortOption = 'rating' | 'distance' | 'rate';

const RECENT_SEARCHES_KEY = 'baas.recentSearches.v1';

const INITIAL_RECENT_SEARCHES: string[] = [];

const POPULAR_RIGHT_NOW = [
  { labelKey: 'popularPlumbing' as const, query: 'Plumber', tagKey: 'tagHot' as const, dotColor: '#EF4444' },
  { labelKey: 'popularElectrical' as const, query: 'Electrician', tagKey: 'tagTrending' as const, dotColor: '#2563EB' },
  { labelKey: 'popularAc' as const, query: 'AC', tagKey: 'tagPopular' as const, dotColor: '#0F766E' },
];

export default function SearchScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { language, t } = useLanguage();
  const { profile } = useAuth();
  const recentSearchesKey = accountStorageKey(profile?.id ?? 'guest', RECENT_SEARCHES_KEY);
  const params = useLocalSearchParams<{ category?: string; preset?: string }>();
  const { categories, workers, marketplaceLoading, marketplaceError, refreshMarketplace } =
    useAppState();

  const [query, setQuery] = useState('');
  const [selectedSlug, setSelectedSlug] = useState<string>(params.category ?? 'all');
  const [minRating, setMinRating] = useState<number>(params.preset === 'top_rated' ? 4.8 : 0);
  const [maxRateLkr, setMaxRateLkr] = useState<number>(0);
  const [maxDistanceKm, setMaxDistanceKm] = useState<number>(params.preset === 'nearby' ? 5 : 0);
  const [verifiedOnly, setVerifiedOnly] = useState(params.preset === 'available');
  const [sortBy, setSortBy] = useState<SortOption>(params.preset === 'nearby' ? 'distance' : 'rating');
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);
  const [recentSearches, setRecentSearches] = useState<string[]>(INITIAL_RECENT_SEARCHES);
  const [recentLoaded, setRecentLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    void AsyncStorage.getItem(recentSearchesKey).then((raw) => {
      if (!active) return;
      if (raw !== null) {
        try {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            setRecentSearches(parsed.filter((item): item is string => typeof item === 'string'));
          }
        } catch {
          // keep default
        }
      }
      setRecentLoaded(true);
    });
    return () => {
      active = false;
    };
  }, [recentSearchesKey]);

  useEffect(() => {
    if (!recentLoaded) return;
    void AsyncStorage.setItem(recentSearchesKey, JSON.stringify(recentSearches));
  }, [recentLoaded, recentSearches, recentSearchesKey]);

  const openWorkerProfile = (workerId: string) => {
    router.push({ pathname: '/worker/[id]', params: { id: workerId } });
  };

  useEffect(() => {
    if (params.category) {
      setSelectedSlug(params.category);
    }
    if (params.preset === 'top_rated') setMinRating(4.8);
    if (params.preset === 'nearby') {
      setMaxDistanceKm(5);
      setSortBy('distance');
    }
    if (params.preset === 'available') setVerifiedOnly(true);
  }, [params.category, params.preset]);

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (selectedSlug !== 'all') count += 1;
    if (minRating > 0) count += 1;
    if (maxRateLkr > 0) count += 1;
    if (maxDistanceKm > 0) count += 1;
    if (verifiedOnly) count += 1;
    return count;
  }, [maxDistanceKm, maxRateLkr, minRating, selectedSlug, verifiedOnly]);

  const saveRecentTerm = (rawTerm: string) => {
    const clean = rawTerm.trim();
    if (!clean) return;
    setRecentSearches((prev) =>
      [clean, ...prev.filter((item) => item.toLowerCase() !== clean.toLowerCase())].slice(0, 8)
    );
  };

  const removeRecentTerm = (termToRemove: string) => {
    setRecentSearches((prev) => prev.filter((item) => item !== termToRemove));
  };

  const handleSelectSearchTerm = (term: string) => {
    setQuery(term);
    saveRecentTerm(term);
    Keyboard.dismiss();
  };

  const filteredWorkers = useMemo(() => {
    const list = workers.filter((w) => {
      if (selectedSlug !== 'all' && w.category?.slug !== selectedSlug) return false;
      const rating = effectiveWorkerRating(w.rating, w.completed_jobs);
      if (minRating > 0 && rating < minRating) return false;
      if (maxRateLkr > 0 && Number(w.hourly_rate_lkr) > maxRateLkr) return false;
      if (maxDistanceKm > 0 && Number(w.distance_km) > maxDistanceKm) return false;
      if (verifiedOnly && !w.is_verified) return false;
      return matchesSearchQuery(query, [
        w.full_name,
        w.location_area,
        w.category?.name,
        w.category?.slug,
        getCategoryLabel(w.category?.slug, w.category?.name ?? '', language),
        w.bio,
      ]);
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'distance') return Number(a.distance_km) - Number(b.distance_km);
      if (sortBy === 'rate') return Number(a.hourly_rate_lkr) - Number(b.hourly_rate_lkr);
      const ratingDiff =
        effectiveWorkerRating(b.rating, b.completed_jobs) -
        effectiveWorkerRating(a.rating, a.completed_jobs);
      if (ratingDiff !== 0) return ratingDiff;
      return Number(a.distance_km) - Number(b.distance_km);
    });
  }, [language, maxDistanceKm, maxRateLkr, minRating, query, selectedSlug, sortBy, verifiedOnly, workers]);

  const resetFilters = () => {
    setSelectedSlug('all');
    setMinRating(0);
    setMaxRateLkr(0);
    setMaxDistanceKm(0);
    setVerifiedOnly(false);
    setSortBy('rating');
    router.setParams({ category: undefined, preset: undefined });
  };

  const resetAll = () => {
    setQuery('');
    resetFilters();
  };

  const showDiscoveryPanel = query.trim().length === 0 && activeFilterCount === 0;

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      {/* Home-matched Pill Search Header */}
      <View style={styles.topHeader}>
        <View style={styles.searchHeaderRow}>
          <Pressable
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/explore'))}
            style={styles.backBtn}
            hitSlop={8}>
            <ArrowLeft size={19} color={Colors.textPrimary} strokeWidth={2.2} />
          </Pressable>

          <View style={styles.searchPill}>
            <Search size={18} color={Colors.primaryBright} strokeWidth={2} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              onSubmitEditing={() => {
                if (query.trim().length > 0) saveRecentTerm(query);
              }}
              placeholder={t('searchPlaceholder')}
              placeholderTextColor={Colors.textMuted}
              cursorColor={Colors.primaryBright}
              selectionColor="rgba(37, 99, 235, 0.22)"
              returnKeyType="search"
              style={styles.searchInput}
            />
            {query.length > 0 ? (
              <Pressable onPress={() => setQuery('')} hitSlop={8} style={styles.clearQueryBtn}>
                <X size={15} color={Colors.textSecondary} />
              </Pressable>
            ) : null}

            <Pressable
              onPress={() => setFilterSheetOpen(true)}
              hitSlop={6}
              style={[
                styles.searchFilterCircle,
                activeFilterCount > 0 && styles.searchFilterCircleActive,
              ]}>
              <SlidersHorizontal size={15} color={Colors.textInverse} strokeWidth={2.2} />
              {activeFilterCount > 0 ? (
                <View style={styles.filterBadge}>
                  <Text style={styles.filterBadgeText}>{activeFilterCount}</Text>
                </View>
              ) : null}
            </Pressable>
          </View>
        </View>

        {/* Category Pills Row (clean, no trending highlights) */}
        <ScrollView
          horizontal
          keyboardShouldPersistTaps="always"
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipsRow}>
          <Pressable
            onPress={() => setSelectedSlug('all')}
            style={[styles.chip, selectedSlug === 'all' && styles.chipActive]}>
            <Text style={[styles.chipText, selectedSlug === 'all' && styles.chipTextActive]}>
              {t('allServices')}
            </Text>
          </Pressable>

          {categories.map((cat) => {
            const active = selectedSlug === cat.slug;
            return (
              <Pressable
                key={cat.id}
                onPress={() => setSelectedSlug(active ? 'all' : cat.slug)}
                style={[styles.chip, active && styles.chipActive]}>
                <CategorySvgIcon slug={cat.slug} size={16} />
                <Text style={[styles.chipText, active && styles.chipTextActive]}>
                  {getCategoryLabel(cat.slug, cat.name, language)}
                </Text>
              </Pressable>
            );
          })}

          {activeFilterCount > 0 || query.trim().length > 0 ? (
            <Pressable onPress={resetAll} style={styles.clearChip}>
              <X size={12} color={Colors.primary} />
              <Text style={styles.clearChipText}>
                {t('clearLabel')}{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
              </Text>
            </Pressable>
          ) : null}
        </ScrollView>
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: insets.bottom + 28 },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}>
        {marketplaceError ? (
          <View style={styles.errorWrap}>
            <StatusBanner message={marketplaceError} tone="error" />
            <Pressable onPress={() => void refreshMarketplace()} style={styles.retryPill}>
              <Text style={styles.retryPillText}>{t('retryLoadingPros')}</Text>
            </Pressable>
          </View>
        ) : null}
        {showDiscoveryPanel ? (
          <Animated.View entering={FadeInDown.duration(180)} style={styles.tiktokPanel}>
            {recentSearches.length > 0 ? (
              <View style={styles.tiktokSection}>
                <View style={styles.sectionRow}>
                  <Text style={styles.sectionTitle}>{t('recentSearchesTitle')}</Text>
                  <Pressable onPress={() => setRecentSearches([])} hitSlop={8}>
                    <Text style={styles.resetLink}>{t('clearAll')}</Text>
                  </Pressable>
                </View>

                <View style={styles.tiktokList}>
                  {recentSearches.map((term) => (
                    <View key={term} style={styles.tiktokRow}>
                      <Pressable
                        onPress={() => handleSelectSearchTerm(term)}
                        style={styles.tiktokRowMain}>
                        <Clock size={16} color={Colors.textMuted} strokeWidth={2} />
                        <Text numberOfLines={1} style={styles.tiktokRowText}>
                          {term}
                        </Text>
                      </Pressable>
                      <Pressable
                        onPress={() => removeRecentTerm(term)}
                        hitSlop={10}
                        style={styles.tiktokRemoveBtn}>
                        <X size={15} color={Colors.textMuted} />
                      </Pressable>
                    </View>
                  ))}
                </View>
              </View>
            ) : null}

            <View style={styles.tiktokSection}>
              <View style={styles.popularTitleRow}>
                <Flame size={16} color={Colors.amber} fill={Colors.amber} />
                <Text style={styles.sectionTitle}>{t('popularRightNowTitle')}</Text>
              </View>

              <View style={styles.tiktokList}>
                {POPULAR_RIGHT_NOW.map((item) => (
                  <Pressable
                    key={item.labelKey}
                    onPress={() => handleSelectSearchTerm(item.query)}
                    style={styles.popularCleanRow}>
                    <View style={styles.popularLeft}>
                      <View style={[styles.popularDot, { backgroundColor: item.dotColor }]} />
                      <Text numberOfLines={1} style={styles.popularCleanText}>
                        {t(item.labelKey)}
                      </Text>
                    </View>
                    <View style={styles.popularRight}>
                      <View style={styles.popularTagChip}>
                        <Text style={styles.popularTagText}>{t(item.tagKey)}</Text>
                      </View>
                      <ArrowUpRight size={15} color={Colors.textMuted} />
                    </View>
                  </Pressable>
                ))}
              </View>
            </View>
          </Animated.View>
        ) : (
          <>
            <View style={styles.resultsHeader}>
              <Text style={styles.resultsTitle}>
                {filteredWorkers.length} {t('resultsFound')}
              </Text>
              {activeFilterCount > 0 || query.trim().length > 0 ? (
                <Pressable
                  onPress={() => {
                    setQuery('');
                    resetFilters();
                  }}
                  hitSlop={8}>
                  <Text style={styles.resetLink}>{t('reset')}</Text>
                </Pressable>
              ) : null}
            </View>

            {marketplaceLoading && workers.length === 0 ? (
              <View style={styles.list}>
                <WorkerCardSkeleton />
                <WorkerCardSkeleton />
                <WorkerCardSkeleton />
              </View>
            ) : filteredWorkers.length === 0 ? (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyTitle}>{t('noProsTitle')}</Text>
                <Text style={styles.emptyBody}>{t('noProsBody')}</Text>
                <Button
                  label={t('reset')}
                  variant="outline"
                  onPress={() => {
                    setQuery('');
                    resetFilters();
                  }}
                  fullWidth={false}
                  style={{ marginTop: Spacing.md }}
                />
              </View>
            ) : (
              <View style={styles.list}>
                {filteredWorkers.map((worker, idx) => (
                  <WorkerCard
                    key={worker.id}
                    worker={worker}
                    index={idx}
                    onBookPress={(w) =>
                      router.push({ pathname: '/book-service', params: { workerId: w.id } })
                    }
                    onProfilePress={(w) => openWorkerProfile(w.id)}
                  />
                ))}
              </View>
            )}
          </>
        )}
      </ScrollView>

      {/* Full Filter Dropup Sheet */}
      <BottomSheetModal
        visible={filterSheetOpen}
        onClose={() => setFilterSheetOpen(false)}
        maxHeight="85%">
        <View style={styles.sheetHeader}>
          <Text style={styles.sheetTitle}>{t('filtersTitle')}</Text>
          <Pressable
            onPress={() => setFilterSheetOpen(false)}
            style={styles.sheetCloseBtn}
            hitSlop={8}>
            <X size={18} color={Colors.textPrimary} />
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={styles.sheetBody} showsVerticalScrollIndicator={false}>
          {/* Category */}
          <Text style={styles.filterGroupTitle}>{t('categories')}</Text>
          <View style={styles.sheetGrid}>
            <Pressable
              onPress={() => setSelectedSlug('all')}
              style={[styles.sheetChip, selectedSlug === 'all' && styles.sheetChipActive]}>
              <Text
                style={[
                  styles.sheetChipText,
                  selectedSlug === 'all' && styles.sheetChipTextActive,
                ]}>
                {t('allServices')}
              </Text>
            </Pressable>
            {categories.map((cat) => {
              const active = selectedSlug === cat.slug;
              return (
                <Pressable
                  key={cat.id}
                  onPress={() => setSelectedSlug(cat.slug)}
                  style={[styles.sheetChip, active && styles.sheetChipActive]}>
                  <Text
                    style={[
                      styles.sheetChipText,
                      active && styles.sheetChipTextActive,
                    ]}>
                    {getCategoryLabel(cat.slug, cat.name, language)}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* Minimum Rating */}
          <Text style={styles.filterGroupTitle}>{t('minRating')}</Text>
          <View style={styles.sheetGrid}>
            {[
              { val: 0, label: t('anyOption') },
              { val: 4.5, label: '4.5+' },
              { val: 4.8, label: '4.8+' },
              { val: 4.9, label: '4.9+' },
            ].map((opt) => {
              const active = minRating === opt.val;
              return (
                <Pressable
                  key={opt.label}
                  onPress={() => setMinRating(opt.val)}
                  style={[styles.sheetChip, active && styles.sheetChipActive]}>
                  <Star
                    size={12}
                    color={active ? Colors.textInverse : Colors.amber}
                    fill={active ? Colors.textInverse : Colors.amber}
                  />
                  <Text style={[styles.sheetChipText, active && styles.sheetChipTextActive]}>
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* Max LKR Rate */}
          <Text style={styles.filterGroupTitle}>{t('maxHourlyRate')}</Text>
          <View style={styles.sheetGrid}>
            {[
              { val: 0, label: t('anyOption') },
              { val: 1800, label: '≤ LKR 1,800' },
              { val: 2200, label: '≤ LKR 2,200' },
              { val: 2500, label: '≤ LKR 2,500' },
            ].map((opt) => {
              const active = maxRateLkr === opt.val;
              return (
                <Pressable
                  key={opt.label}
                  onPress={() => setMaxRateLkr(opt.val)}
                  style={[styles.sheetChip, active && styles.sheetChipActive]}>
                  <Text style={[styles.sheetChipText, active && styles.sheetChipTextActive]}>
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* Distance & Availability */}
          <Text style={styles.filterGroupTitle}>{t('distanceAvailability')}</Text>
          <View style={styles.sheetGrid}>
            {[
              { val: 0, label: t('anyDistance') },
              { val: 2, label: t('within2Km') },
              { val: 3.5, label: t('within35Km') },
            ].map((opt) => {
              const active = maxDistanceKm === opt.val;
              return (
                <Pressable
                  key={opt.label}
                  onPress={() => setMaxDistanceKm(opt.val)}
                  style={[styles.sheetChip, active && styles.sheetChipActive]}>
                  <Text style={[styles.sheetChipText, active && styles.sheetChipTextActive]}>
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
            <Pressable
              onPress={() => setVerifiedOnly((prev) => !prev)}
              style={[styles.sheetChip, verifiedOnly && styles.sheetChipActive]}>
              {verifiedOnly ? <Check size={13} color={Colors.textInverse} /> : null}
              <Text
                style={[
                  styles.sheetChipText,
                  verifiedOnly && styles.sheetChipTextActive,
                ]}>
                {t('verified')}
              </Text>
            </Pressable>
          </View>

          {/* Sort By */}
          <Text style={styles.filterGroupTitle}>{t('sortBy')}</Text>
          <View style={styles.sheetGrid}>
            {(
              [
                { key: 'rating', label: t('sortTopRated') },
                { key: 'distance', label: t('sortNearest') },
                { key: 'rate', label: t('sortLowestRate') },
              ] as const
            ).map((opt) => {
              const active = sortBy === opt.key;
              return (
                <Pressable
                  key={opt.key}
                  onPress={() => setSortBy(opt.key)}
                  style={[styles.sheetChip, active && styles.sheetChipActive]}>
                  <Text style={[styles.sheetChipText, active && styles.sheetChipTextActive]}>
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </ScrollView>

        <View style={styles.sheetActions}>
          <Button
            label={t('reset')}
            variant="outline"
            fullWidth={false}
            style={{ flex: 1 }}
            onPress={resetAll}
          />
          <Button
            label={`${t('applyFilters')} (${filteredWorkers.length})`}
            fullWidth={false}
            style={{ flex: 1.8 }}
            onPress={() => setFilterSheetOpen(false)}
          />
        </View>
      </BottomSheetModal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  topHeader: {
    backgroundColor: Colors.background,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.md,
    gap: Spacing.md,
  },
  searchHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.xl,
  },
  backBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchPill: {
    flex: 1,
    height: 54,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Colors.primaryBright,
    backgroundColor: Colors.background,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: Spacing.lg,
    paddingRight: 7,
    gap: Spacing.sm,
  },
  searchInput: {
    flex: 1,
    height: '100%',
    paddingVertical: 0,
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.body,
    color: Colors.textPrimary,
    textAlignVertical: 'center',
  },
  clearQueryBtn: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: Colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchFilterCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Colors.textPrimary,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  searchFilterCircleActive: {
    backgroundColor: Colors.primaryBright,
  },
  filterBadge: {
    position: 'absolute',
    top: -3,
    right: -3,
    minWidth: 17,
    height: 17,
    borderRadius: 9,
    backgroundColor: Colors.amber,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
    borderWidth: 1.5,
    borderColor: Colors.background,
  },
  filterBadgeText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 9.5,
    color: Colors.textInverse,
  },
  chipsRow: {
    paddingHorizontal: Spacing.xl,
    gap: Spacing.sm,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  chipActive: {
    backgroundColor: Colors.primaryBright,
    borderColor: Colors.primaryBright,
  },
  chipText: {
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: Typography.sizes.caption,
    color: Colors.textPrimary,
  },
  chipTextActive: {
    color: Colors.textInverse,
    fontFamily: Typography.fonts.bodySemiBold,
  },
  clearChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
    backgroundColor: Colors.surfaceTint,
  },
  clearChipText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.caption,
    color: Colors.primary,
  },
  errorWrap: {
    paddingHorizontal: Spacing.xl,
    marginBottom: Spacing.md,
    gap: Spacing.sm,
  },
  retryPill: {
    alignSelf: 'flex-start',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: Radii.pill,
    backgroundColor: Colors.surfaceTint,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
  },
  retryPillText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 12,
    color: Colors.primary,
  },
  scrollContent: {
    paddingTop: Spacing.lg,
  },
  tiktokPanel: {
    paddingHorizontal: Spacing.xl,
    gap: Spacing.xl,
  },
  tiktokSection: {
    gap: Spacing.sm,
  },
  sectionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.h3,
    color: Colors.textPrimary,
  },
  tiktokList: {
    gap: 2,
  },
  tiktokRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  tiktokRowMain: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  tiktokRowText: {
    flex: 1,
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: Typography.sizes.body,
    color: Colors.textPrimary,
  },
  tiktokRemoveBtn: {
    padding: 4,
  },
  popularTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  popularCleanRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    gap: Spacing.sm,
  },
  popularLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  popularDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  popularCleanText: {
    flex: 1,
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: Typography.sizes.body,
    color: Colors.textPrimary,
  },
  popularRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  popularTagChip: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radii.pill,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  popularTagText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 10.5,
    color: Colors.textSecondary,
  },
  resultsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.xl,
    marginBottom: Spacing.md,
  },
  resultsTitle: {
    flex: 1,
    minWidth: 0,
    paddingRight: Spacing.sm,
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.textSecondary,
  },
  resetLink: {
    flexShrink: 0,
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.primaryBright,
  },
  list: {
    paddingHorizontal: Spacing.xl,
    gap: Spacing.md,
  },
  emptyCard: {
    marginHorizontal: Spacing.xl,
    padding: Spacing.xxl,
    borderRadius: Radii.card,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    alignItems: 'center',
  },
  emptyTitle: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.h3,
    color: Colors.textPrimary,
  },
  emptyBody: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.callout,
    color: Colors.textSecondary,
    textAlign: 'center',
    marginTop: 4,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.lg,
    paddingBottom: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  sheetTitle: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.h3,
    color: Colors.textPrimary,
  },
  sheetCloseBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetBody: {
    padding: Spacing.xl,
    gap: Spacing.md,
  },
  filterGroupTitle: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
    marginTop: Spacing.xs,
  },
  sheetGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  sheetChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: Spacing.md,
    paddingVertical: 8,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  sheetChipActive: {
    backgroundColor: Colors.primaryBright,
    borderColor: Colors.primaryBright,
  },
  sheetChipText: {
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: Typography.sizes.caption,
    color: Colors.textPrimary,
  },
  sheetChipTextActive: {
    color: Colors.textInverse,
    fontFamily: Typography.fonts.bodySemiBold,
  },
  sheetActions: {
    flexDirection: 'row',
    gap: Spacing.md,
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
});
