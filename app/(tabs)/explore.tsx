import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Keyboard,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Image } from 'expo-image';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  Briefcase,
  Check,
  Clock,
  Flame,
  Search,
  SlidersHorizontal,
  Star,
  X,
  Zap,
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
import { hapticLight, hapticSelect } from '@/utils/haptics';
import { matchesSearchQuery } from '@/utils/locationCoords';
import { effectiveWorkerRating, formatLkr } from '@/utils/validation';

type QuickPreset = 'all' | 'nearby' | 'top_rated' | 'affordable';
type SortOption = 'rating' | 'distance' | 'rate';

const RECENT_SEARCHES_KEY = 'baas.recentSearches.v1';

const INITIAL_RECENT_SEARCHES: string[] = [];

const POPULAR_RIGHT_NOW = [
  { labelKey: 'popularPlumbing' as const, query: 'Plumber', tagKey: 'tagHot' as const, dotColor: '#EF4444' },
  { labelKey: 'popularElectrical' as const, query: 'Electrician', tagKey: 'tagTrending' as const, dotColor: '#2563EB' },
  { labelKey: 'popularAc' as const, query: 'AC', tagKey: 'tagPopular' as const, dotColor: '#0F766E' },
  { labelKey: 'popularPainter' as const, query: 'Painter', tagKey: 'tagSeasonal' as const, dotColor: '#D97706' },
];

export default function BrowseScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{
    focusSearch?: string;
    category?: string;
    preset?: string;
    openFilters?: string;
    ts?: string;
  }>();
  const { language, t } = useLanguage();
  const { profile } = useAuth();
  const recentSearchesKey = accountStorageKey(profile?.id ?? 'guest', RECENT_SEARCHES_KEY);
  const {
    categories,
    workers,
    marketplaceLoading,
    marketplaceError,
    refreshMarketplace,
    recentWorkers,
  } = useAppState();

  const searchInputRef = useRef<TextInput>(null);
  const lastHandledTsRef = useRef<string | undefined>(undefined);

  const [refreshing, setRefreshing] = useState(false);
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [query, setQuery] = useState('');
  const [preset, setPreset] = useState<QuickPreset>('all');
  const [selectedSlug, setSelectedSlug] = useState<string>('all');
  const [minRating, setMinRating] = useState<number>(0);
  const [maxRateLkr, setMaxRateLkr] = useState<number>(0);
  const [maxDistanceKm, setMaxDistanceKm] = useState<number>(0);
  const [availableOnly, setAvailableOnly] = useState(false);
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [sortBy, setSortBy] = useState<SortOption>('rating');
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

  useEffect(() => {
    if (!params.ts) return;
    const incomingKey = `${params.ts}|${params.focusSearch ?? ''}|${params.category ?? ''}|${params.preset ?? ''}|${params.openFilters ?? ''}`;
    if (lastHandledTsRef.current === incomingKey) return;
    lastHandledTsRef.current = incomingKey;

    if (params.category) {
      setSelectedSlug(params.category);
      setIsSearchFocused(false);
    }

    if (params.preset === 'available') {
      setSelectedSlug('all');
      setPreset('all');
      setMinRating(0);
      setMaxRateLkr(0);
      setMaxDistanceKm(0);
      setAvailableOnly(true);
      setVerifiedOnly(false);
      setSortBy('rating');
      setIsSearchFocused(false);
    } else if (params.preset === 'nearby') {
      setSelectedSlug('all');
      setPreset('nearby');
      setMaxDistanceKm(5);
      setMinRating(0);
      setMaxRateLkr(0);
      setAvailableOnly(false);
      setVerifiedOnly(false);
      setSortBy('distance');
      setIsSearchFocused(false);
    } else if (params.preset === 'top_rated') {
      setSelectedSlug('all');
      setPreset('top_rated');
      setMinRating(4.8);
      setMaxDistanceKm(0);
      setMaxRateLkr(0);
      setAvailableOnly(false);
      setVerifiedOnly(false);
      setSortBy('rating');
      setIsSearchFocused(false);
    }

    if (params.openFilters === '1') {
      setFilterSheetOpen(true);
    }

    if (params.focusSearch === '1') {
      setIsSearchFocused(true);
      requestAnimationFrame(() => {
        searchInputRef.current?.focus();
      });
    }
  }, [params.category, params.focusSearch, params.openFilters, params.preset, params.ts]);

  const openWorkerProfile = (workerId: string) => {
    router.push({ pathname: '/worker/[id]', params: { id: workerId } });
  };

  const handleRefresh = async () => {
    hapticLight();
    setRefreshing(true);
    await refreshMarketplace();
    setRefreshing(false);
  };

  const applyPreset = (next: QuickPreset) => {
    hapticSelect();
    setPreset(next);
    if (next === 'all') {
      setMaxDistanceKm(0);
      setMinRating(0);
      setMaxRateLkr(0);
      setAvailableOnly(false);
      setVerifiedOnly(false);
      setSortBy('rating');
    } else if (next === 'nearby') {
      setMaxDistanceKm(3);
      setMinRating(0);
      setMaxRateLkr(0);
      setSortBy('distance');
    } else if (next === 'top_rated') {
      setMinRating(4.85);
      setMaxDistanceKm(0);
      setMaxRateLkr(0);
      setSortBy('rating');
    } else if (next === 'affordable') {
      setMaxRateLkr(2200);
      setMinRating(0);
      setMaxDistanceKm(0);
      setSortBy('rate');
    }
  };

  const resetFiltersOnly = () => {
    hapticSelect();
    setSelectedSlug('all');
    setPreset('all');
    setMaxDistanceKm(0);
    setMinRating(0);
    setMaxRateLkr(0);
    setAvailableOnly(false);
    setVerifiedOnly(false);
    setSortBy('rating');
    lastHandledTsRef.current = undefined;
    router.setParams({
      category: undefined,
      preset: undefined,
      focusSearch: undefined,
      openFilters: undefined,
      ts: undefined,
    });
  };

  const resetAll = () => {
    setQuery('');
    resetFiltersOnly();
  };

  const saveRecentTerm = (rawTerm: string) => {
    const clean = rawTerm.trim();
    if (!clean) return;
    setRecentSearches((prev) => {
      const next = [clean, ...prev.filter((item) => item.toLowerCase() !== clean.toLowerCase())];
      return next.slice(0, 8);
    });
  };

  const removeRecentTerm = (termToRemove: string) => {
    hapticLight();
    setRecentSearches((prev) => prev.filter((item) => item !== termToRemove));
  };

  const enterSearchMode = () => {
    if (!isSearchFocused) {
      hapticLight();
      setIsSearchFocused(true);
    }
    searchInputRef.current?.focus();
  };

  const exitSearchMode = () => {
    hapticLight();
    Keyboard.dismiss();
    setIsSearchFocused(false);
  };

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (selectedSlug !== 'all') count += 1;
    if (minRating > 0) count += 1;
    if (maxRateLkr > 0) count += 1;
    if (maxDistanceKm > 0) count += 1;
    if (availableOnly) count += 1;
    if (verifiedOnly) count += 1;
    return count;
  }, [availableOnly, maxDistanceKm, maxRateLkr, minRating, selectedSlug, verifiedOnly]);

  const hasActiveFilter =
    query.trim().length > 0 ||
    selectedSlug !== 'all' ||
    preset !== 'all' ||
    minRating > 0 ||
    maxRateLkr > 0 ||
    maxDistanceKm > 0 ||
    availableOnly ||
    verifiedOnly;

  const filteredWorkers = useMemo(() => {
    const list = workers.filter((w) => {
      if (selectedSlug !== 'all' && w.category?.slug !== selectedSlug) return false;
      const rating = effectiveWorkerRating(w.rating, w.completed_jobs);
      if (minRating > 0 && rating < minRating) return false;
      if (maxRateLkr > 0 && Number(w.hourly_rate_lkr) > maxRateLkr) return false;
      if (maxDistanceKm > 0 && Number(w.distance_km) > maxDistanceKm) return false;
      if (availableOnly && !w.is_available) return false;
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
  }, [availableOnly, language, maxDistanceKm, maxRateLkr, minRating, query, selectedSlug, sortBy, verifiedOnly, workers]);

  const workerCountBySlug = useMemo(() => {
    const map = new Map<string, number>();
    workers.forEach((w) => {
      const slug = w.category?.slug;
      if (slug) map.set(slug, (map.get(slug) ?? 0) + 1);
    });
    return map;
  }, [workers]);

  const availableTodayWorkers = useMemo(
    () =>
      [...workers]
        .filter((w) => w.is_available)
        .sort((a, b) => Number(a.distance_km) - Number(b.distance_km))
        .slice(0, 4),
    [workers]
  );

  const handleSelectSearchTerm = (term: string) => {
    hapticSelect();
    setQuery(term);
    saveRecentTerm(term);
    Keyboard.dismiss();
  };

  const showSearchPanel = isSearchFocused && query.trim().length === 0;

  return (
    <View style={[styles.safeArea, { paddingTop: insets.top }]}>
      {/* Top Header + Pill Search Bar */}
      <View style={styles.topHeader}>
        {!isSearchFocused ? (
          <View style={styles.headerTitleRow}>
            <Text style={styles.pageTitle}>{t('browseProsTitle')}</Text>
            <View style={styles.liveCountPill}>
              <View style={styles.liveCountDot} />
              <Text style={styles.liveCountText}>
                {workers.length} {t('prosCount')}
              </Text>
            </View>
          </View>
        ) : null}

        <View style={styles.searchRow}>
          {isSearchFocused ? (
            <Pressable
              onPress={exitSearchMode}
              style={styles.searchBackBtn}
              hitSlop={8}
              accessibilityLabel={t('back')}>
              <ArrowLeft size={19} color={Colors.textPrimary} strokeWidth={2.2} />
            </Pressable>
          ) : null}

          <Pressable
            onPress={enterSearchMode}
            style={[
              styles.searchPill,
              isSearchFocused && styles.searchPillFocused,
            ]}>
            <Search
              size={18}
              color={isSearchFocused ? Colors.primaryBright : Colors.textSecondary}
              strokeWidth={2}
            />
            <TextInput
              ref={searchInputRef}
              value={query}
              onFocus={() => setIsSearchFocused(true)}
              onChangeText={setQuery}
              onSubmitEditing={() => {
                if (query.trim().length > 0) {
                  saveRecentTerm(query);
                }
              }}
              placeholder={t('searchPlaceholder')}
              placeholderTextColor={Colors.textMuted}
              cursorColor={Colors.primaryBright}
              selectionColor="rgba(37, 99, 235, 0.22)"
              returnKeyType="search"
              style={styles.searchInput}
            />
            {query.length > 0 ? (
              <Pressable
                onPress={() => {
                  hapticLight();
                  setQuery('');
                }}
                hitSlop={8}
                style={styles.clearQueryBtn}>
                <X size={15} color={Colors.textSecondary} />
              </Pressable>
            ) : null}

            <Pressable
              onPress={() => {
                hapticLight();
                setFilterSheetOpen(true);
              }}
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
          </Pressable>
        </View>

        {/* Quick Filter Pills — keyboardShouldPersistTaps="always" so Clear/Available work on 1st tap */}
        {!showSearchPanel ? (
          <ScrollView
            horizontal
            keyboardShouldPersistTaps="always"
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipsRow}>
            {(
              [
                { key: 'all', label: t('presetAll') },
                { key: 'nearby', label: t('presetNearby') },
                { key: 'top_rated', label: t('presetTopRated') },
                { key: 'affordable', label: t('presetAffordable') },
              ] as const
            ).map((item) => {
              const active =
                item.key === 'all'
                  ? !hasActiveFilter
                  : preset === item.key && selectedSlug === 'all';
              return (
                <Pressable
                  key={item.key}
                  onPress={() => {
                    if (item.key === 'all') {
                      resetFiltersOnly();
                    } else {
                      setSelectedSlug('all');
                      applyPreset(item.key);
                    }
                  }}
                  style={[styles.pillChip, active && styles.pillChipActive]}>
                  <Text style={[styles.pillChipText, active && styles.pillChipTextActive]}>
                    {item.label}
                  </Text>
                </Pressable>
              );
            })}

            <Pressable
              onPress={() => {
                hapticSelect();
                setAvailableOnly((v) => !v);
              }}
              style={[styles.pillChip, availableOnly && styles.pillChipActive]}>
              <Zap
                size={12}
                color={availableOnly ? Colors.textInverse : Colors.primaryBright}
                fill={availableOnly ? Colors.textInverse : 'none'}
              />
              <Text style={[styles.pillChipText, availableOnly && styles.pillChipTextActive]}>
                {t('availableNow')}
              </Text>
            </Pressable>

            {hasActiveFilter ? (
              <Pressable onPress={resetAll} style={styles.clearChip}>
                <X size={12} color={Colors.primary} />
                <Text style={styles.clearChipText}>
                  {t('clearLabel')}
                  {activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
                </Text>
              </Pressable>
            ) : null}
          </ScrollView>
        ) : null}
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: insets.bottom + 108 },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void handleRefresh()}
            tintColor={Colors.primaryBright}
          />
        }>
        {marketplaceError ? (
          <View style={styles.errorWrap}>
            <StatusBanner message={marketplaceError} tone="error" />
            <Pressable
              onPress={() => {
                hapticLight();
                void refreshMarketplace();
              }}
              style={styles.retryPill}>
              <Text style={styles.retryPillText}>{t('retryLoadingPros')}</Text>
            </Pressable>
          </View>
        ) : null}

        {showSearchPanel ? (
          <View style={styles.tiktokPanel}>
            {recentSearches.length > 0 ? (
              <View style={styles.tiktokSection}>
                <View style={styles.sectionRow}>
                  <Text style={styles.tiktokHeading}>{t('recentSearchesTitle')}</Text>
                  <Pressable
                    onPress={() => {
                      hapticLight();
                      setRecentSearches([]);
                    }}
                    hitSlop={8}>
                    <Text style={styles.clearLink}>{t('clearAll')}</Text>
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
                        style={styles.tiktokRemoveBtn}
                        accessibilityLabel={`Remove ${term}`}>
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
                <Text style={styles.tiktokHeading}>{t('popularRightNowTitle')}</Text>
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

            <View style={styles.tiktokSection}>
              <Text style={styles.tiktokSubHeading}>{t('quickTradesTitle')}</Text>
              <View style={styles.quickTradesWrap}>
                {categories.map((cat) => (
                  <Pressable
                    key={cat.id}
                    onPress={() => {
                      hapticSelect();
                      setSelectedSlug(cat.slug);
                      exitSearchMode();
                    }}
                    style={styles.quickTradePill}>
                    <CategorySvgIcon slug={cat.slug} size={18} />
                    <Text style={styles.quickTradeText}>
                      {getCategoryLabel(cat.slug, cat.name, language)}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>
          </View>
        ) : !hasActiveFilter ? (
          <View style={styles.browseStack}>
            {/* Browse by category 4-column grid */}
            <View style={styles.sectionBlock}>
              <Text style={styles.sectionHeading}>{t('browseByCategory')}</Text>
              <View style={styles.catGrid}>
                {categories.map((cat) => {
                  const count = workerCountBySlug.get(cat.slug) ?? 12;
                  return (
                    <Pressable
                      key={cat.id}
                      onPress={() => {
                        hapticSelect();
                        setSelectedSlug(cat.slug);
                      }}
                      style={({ pressed }) => [
                        styles.catTile,
                        pressed && { opacity: 0.8 },
                      ]}>
                      <View style={styles.catIconBox}>
                        <CategorySvgIcon slug={cat.slug} size={30} />
                      </View>
                      <Text numberOfLines={2} style={styles.catName}>
                        {getCategoryLabel(cat.slug, cat.name, language)}
                      </Text>
                      <Text style={styles.catCount}>
                        {count * 24} {t('prosCount')}
                      </Text>
                    </Pressable>
                  );
                })}

                <Pressable
                  onPress={() => applyPreset('top_rated')}
                  style={({ pressed }) => [
                    styles.catTile,
                    pressed && { opacity: 0.8 },
                  ]}>
                  <View style={styles.catIconBox}>
                    <CategorySvgIcon slug="all" size={30} />
                  </View>
                  <Text numberOfLines={2} style={styles.catName}>
                    {t('topProsTile')}
                  </Text>
                  <Text style={styles.catCount}>
                    {workers.length}+ {t('prosCount')}
                  </Text>
                </Pressable>
              </View>
            </View>

            {/* Available Today Quick-Book Spotlight */}
            {availableTodayWorkers.length > 0 ? (
              <View style={styles.sectionBlock}>
                <View style={styles.sectionRow}>
                  <Text style={styles.eyebrowHeading}>{t('availableTodayEyebrow')}</Text>
                  <Pressable onPress={() => setAvailableOnly(true)} hitSlop={8}>
                    <Text style={styles.clearLink}>{t('seeAll')}</Text>
                  </Pressable>
                </View>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.spotlightRow}>
                  {availableTodayWorkers.map((w) => (
                    <Pressable
                      key={w.id}
                      onPress={() => {
                        hapticLight();
                        openWorkerProfile(w.id);
                      }}
                      style={({ pressed }) => [
                        styles.spotlightCard,
                        pressed && { opacity: 0.9 },
                      ]}>
                      <View style={styles.spotlightTop}>
                        <View style={styles.spotlightAvatar}>
                          <Text style={styles.spotlightInitials}>
                            {w.full_name.slice(0, 2).toUpperCase()}
                          </Text>
                          {w.avatar_url ? (
                            <Image
                              source={{ uri: w.avatar_url }}
                              style={StyleSheet.absoluteFillObject}
                              contentFit="cover"
                              cachePolicy="memory-disk"
                              transition={80}
                            />
                          ) : null}
                        </View>
                        <View style={styles.spotlightAvailBadge}>
                          <View style={styles.liveCountDot} />
                          <Text style={styles.spotlightAvailText}>{t('readyLabel')}</Text>
                        </View>
                      </View>
                      <View style={styles.spotlightNameRow}>
                        <Text numberOfLines={1} style={styles.spotlightName}>
                          {w.full_name}
                        </Text>
                        {w.is_verified ? (
                          <BadgeCheck size={13} color={Colors.primaryBright} />
                        ) : null}
                      </View>
                      <Text numberOfLines={1} style={styles.spotlightMeta}>
                        {getCategoryLabel(w.category?.slug, w.category?.name ?? 'Pro', language)} •{' '}
                        {Number(w.distance_km).toFixed(1)} km
                      </Text>
                      <View style={styles.spotlightBottom}>
                        <Text
                          numberOfLines={1}
                          adjustsFontSizeToFit
                          minimumFontScale={0.82}
                          style={styles.spotlightRate}>
                          {formatLkr(Number(w.hourly_rate_lkr))}
                          {t('perHr')}
                        </Text>
                        <Pressable
                          onPress={(e) => {
                            e.stopPropagation();
                            hapticLight();
                            router.push({ pathname: '/book-service', params: { workerId: w.id } });
                          }}
                          style={styles.spotlightBookBtn}>
                          <Text
                            numberOfLines={1}
                            adjustsFontSizeToFit
                            minimumFontScale={0.8}
                            style={styles.spotlightBookText}>
                            {t('bookNow')}
                          </Text>
                        </Pressable>
                      </View>
                    </Pressable>
                  ))}
                </ScrollView>
              </View>
            ) : null}

            {/* Conditional Recently Viewed */}
            {recentWorkers.length > 0 ? (
              <View style={styles.sectionBlock}>
                <Text style={styles.eyebrowHeading}>{t('recentlyViewedEyebrow')}</Text>
                <View style={styles.workersList}>
                  {recentWorkers.slice(0, 2).map((worker, idx) => (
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
              </View>
            ) : null}

            {/* Most Viewed / Top Pros */}
            <View style={styles.sectionBlock}>
              <Text style={styles.eyebrowHeading}>{t('mostViewedEyebrow')}</Text>
              {marketplaceLoading && workers.length === 0 ? (
                <View style={styles.workersList}>
                  <WorkerCardSkeleton />
                  <WorkerCardSkeleton />
                  <WorkerCardSkeleton />
                </View>
              ) : (
                <View style={styles.workersList}>
                  {workers.slice(0, 6).map((worker, idx) => (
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
            </View>

            {/* Post a Gig CTA Card at bottom of Browse */}
            <Pressable
              onPress={() => {
                hapticLight();
                router.push('/post-gig');
              }}
              style={({ pressed }) => [styles.browseGigCard, pressed && { opacity: 0.9 }]}>
              <View style={styles.browseGigIcon}>
                <Briefcase size={20} color={Colors.primaryBright} strokeWidth={2.1} />
              </View>
              <View style={styles.browseGigCopy}>
                <Text style={styles.browseGigTitle}>{t('cantFindProTitle')}</Text>
                <Text style={styles.browseGigSub}>{t('cantFindProSub')}</Text>
              </View>
              <ArrowRight size={18} color={Colors.primary} />
            </Pressable>
          </View>
        ) : (
          /* Filtered / Search Results View */
          <View style={styles.sectionBlock}>
            <View style={styles.resultsBar}>
              <Text style={styles.resultsCountText}>
                {filteredWorkers.length} {t('resultsFound')}
              </Text>
              <View style={styles.resultsRightActions}>
                <Pressable
                  onPress={() => {
                    hapticLight();
                    setFilterSheetOpen(true);
                  }}
                  hitSlop={8}>
                  <Text style={styles.sortLink}>{t('sortAndFilter')}</Text>
                </Pressable>
                <Pressable onPress={resetAll} hitSlop={8}>
                  <Text style={styles.clearLink}>{t('reset')}</Text>
                </Pressable>
              </View>
            </View>

            {marketplaceLoading && workers.length === 0 ? (
              <View style={styles.workersList}>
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
                  fullWidth={false}
                  style={{ marginTop: Spacing.md }}
                  onPress={resetAll}
                />
              </View>
            ) : (
              <View style={styles.workersList}>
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
          </View>
        )}
      </ScrollView>

      {/* Filter Dropup Sheet */}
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
          <Text style={styles.filterGroupTitle}>{t('categories')}</Text>
          <View style={styles.sheetGrid}>
            <Pressable
              onPress={() => {
                hapticSelect();
                setSelectedSlug('all');
              }}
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
                  onPress={() => {
                    hapticSelect();
                    setSelectedSlug(cat.slug);
                  }}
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
                  onPress={() => {
                    hapticSelect();
                    setMinRating(opt.val);
                  }}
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
                  onPress={() => {
                    hapticSelect();
                    setMaxRateLkr(opt.val);
                  }}
                  style={[styles.sheetChip, active && styles.sheetChipActive]}>
                  <Text style={[styles.sheetChipText, active && styles.sheetChipTextActive]}>
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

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
                  onPress={() => {
                    hapticSelect();
                    setSortBy(opt.key);
                  }}
                  style={[styles.sheetChip, active && styles.sheetChipActive]}>
                  {active ? <Check size={12} color={Colors.textInverse} /> : null}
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
  safeArea: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  topHeader: {
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    backgroundColor: Colors.background,
    gap: Spacing.sm,
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.xl,
  },
  pageTitle: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 26,
    color: Colors.textPrimary,
    letterSpacing: -0.6,
  },
  liveCountPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radii.pill,
    backgroundColor: Colors.surfaceTint,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
  },
  liveCountDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: Colors.success,
  },
  liveCountText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 11.5,
    color: Colors.primary,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.xl,
  },
  searchBackBtn: {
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
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: Spacing.lg,
    paddingRight: 7,
    gap: Spacing.sm,
  },
  searchPillFocused: {
    borderColor: Colors.primaryBright,
    backgroundColor: Colors.background,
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
    paddingTop: 2,
    gap: Spacing.sm,
  },
  pillChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  pillChipActive: {
    backgroundColor: Colors.primaryBright,
    borderColor: Colors.primaryBright,
  },
  pillChipText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 12.5,
    color: Colors.textPrimary,
  },
  pillChipTextActive: {
    color: Colors.textInverse,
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
    fontSize: 12.5,
    color: Colors.primary,
  },
  errorWrap: {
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
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.lg,
    gap: Spacing.xxl,
  },
  browseStack: {
    gap: Spacing.xxl,
  },
  tiktokPanel: {
    gap: Spacing.xl,
  },
  tiktokSection: {
    gap: Spacing.sm,
  },
  tiktokHeading: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.h3,
    color: Colors.textPrimary,
  },
  tiktokSubHeading: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 12.5,
    color: Colors.textSecondary,
    letterSpacing: 0.2,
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
  quickTradesWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
    paddingTop: 4,
  },
  quickTradePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Radii.pill,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  quickTradeText: {
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: 12.5,
    color: Colors.textPrimary,
  },
  sectionBlock: {
    gap: Spacing.md,
  },
  sectionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionHeading: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.h3,
    color: Colors.textPrimary,
  },
  eyebrowHeading: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 11,
    letterSpacing: 0.9,
    color: Colors.primary,
  },
  clearLink: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.caption,
    color: Colors.primaryBright,
  },
  sortLink: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.caption,
    color: Colors.primary,
  },
  catGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: Spacing.md,
  },
  catTile: {
    width: '23.5%',
    minHeight: 112,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.background,
    paddingVertical: Spacing.sm,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 4,
  },
  catIconBox: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  catName: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 11.5,
    color: Colors.textPrimary,
    textAlign: 'center',
  },
  catCount: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: 10,
    color: Colors.textMuted,
  },
  spotlightRow: {
    gap: Spacing.md,
  },
  spotlightCard: {
    width: 196,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    padding: Spacing.md,
    gap: 5,
  },
  spotlightTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  spotlightAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.surfaceTint,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  spotlightInitials: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 14,
    color: Colors.primary,
  },
  spotlightAvailBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radii.pill,
    backgroundColor: Colors.successBg,
    borderWidth: 1,
    borderColor: Colors.successBorder,
  },
  spotlightAvailText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 10,
    color: Colors.success,
  },
  spotlightNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  spotlightName: {
    flexShrink: 1,
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: 14,
    color: Colors.textPrimary,
  },
  spotlightMeta: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: 11.5,
    color: Colors.textSecondary,
  },
  spotlightBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.xs,
    marginTop: 4,
  },
  spotlightRate: {
    flexShrink: 1,
    minWidth: 0,
    fontFamily: Typography.fonts.headingBold,
    fontSize: 12.5,
    color: Colors.primary,
  },
  spotlightBookBtn: {
    flexShrink: 0,
    maxWidth: '52%',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radii.pill,
    backgroundColor: Colors.textPrimary,
  },
  spotlightBookText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 11,
    color: Colors.textInverse,
  },
  browseGigCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    padding: Spacing.lg,
    borderRadius: Radii.card,
    backgroundColor: Colors.surfaceTint,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
  },
  browseGigIcon: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: Colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  browseGigCopy: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  browseGigTitle: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
  },
  browseGigSub: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: 12,
    color: Colors.textSecondary,
  },
  resultsBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  resultsCountText: {
    flex: 1,
    minWidth: 0,
    paddingRight: Spacing.sm,
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
  },
  resultsRightActions: {
    flexShrink: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  workersList: {
    gap: Spacing.md,
  },
  emptyCard: {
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
