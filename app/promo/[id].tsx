import React, { useEffect, useMemo, useState } from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Image } from 'expo-image';
import Animated, {
  FadeIn,
  FadeInDown,
  FadeInRight,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import * as Haptics from 'expo-haptics';
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  Check,
  CheckCircle2,
  Copy,
  FileText,
  Search,
  Share2,
  Sparkles,
  Star,
  Tag,
  Users,
} from 'lucide-react-native';
import { Colors, Radii, Spacing, Typography } from '@/constants/theme';
import { useLanguage } from '@/context/LanguageContext';
import { useAuth } from '@/context/AuthContext';
import { accountStorageKey } from '@/lib/customerPrefs';
import { formatLkr } from '@/utils/validation';

const SAVED_PROMO_KEY = 'baas.savedPromoCode.v1';

interface PromoItem {
  id: string;
  badge: string;
  discountPill: string;
  title: string;
  subtitle: string;
  code: string;
  category: string;
  image: string;
  included: string;
  validUntil: string;
  eligibility: string;
  terms: string[];
  originalPrice: number;
  discountedPrice: number;
}

const PROMO_CATALOG: Record<string, PromoItem> = {
  'promo-1': {
    id: 'promo-1',
    badge: 'ACTIVE OFFER',
    discountPill: 'LKR 200 OFF',
    title: 'Spend LKR 800+ Save LKR 200',
    subtitle: 'Instant LKR 200 off any booking or gig over LKR 800 — no category restrictions',
    code: 'SPEND800',
    category: 'all',
    image: 'https://images.unsplash.com/photo-1585704032915-c3400ca199e7?w=900',
    included: 'Applies automatically at checkout on any service subtotal of LKR 800 or more',
    validUntil: 'December 31, 2026',
    eligibility: 'All Baas customers — any service category',
    terms: [
      'Minimum order subtotal of LKR 800 required.',
      'Valid on any service category across Sri Lanka.',
      'Cannot be combined with other promo codes.',
    ],
    originalPrice: 1200,
    discountedPrice: 1000,
  },
  'promo-2': {
    id: 'promo-2',
    badge: 'POPULAR DEAL',
    discountPill: 'LKR 500 OFF',
    title: 'Spend LKR 2,500+ Save LKR 500',
    subtitle: 'Flat LKR 500 instant reduction when your booking subtotal is LKR 2,500 or more',
    code: 'SAVE500',
    category: 'all',
    image: 'https://images.unsplash.com/photo-1621905252507-b35492cc74b4?w=900',
    included: 'Works across Plumbing, Electrical, AC, Carpentry, Cleaning & more',
    validUntil: 'December 31, 2026',
    eligibility: 'All Baas customers on orders LKR 2,500+',
    terms: [
      'Minimum order subtotal of LKR 2,500 required.',
      'Flat LKR 500 instant reduction at checkout.',
      'Cannot be combined with other promo codes.',
    ],
    originalPrice: 3000,
    discountedPrice: 2500,
  },
  'promo-3': {
    id: 'promo-3',
    badge: 'MEGA SAVER',
    discountPill: '30% OFF',
    title: 'Spend LKR 3,500+ Get 30% Off',
    subtitle: 'Save 30% (up to LKR 800) on larger home projects over LKR 3,500',
    code: 'BAAS30',
    category: 'all',
    image: 'https://images.unsplash.com/photo-1621905251189-08b45d6a269e?w=900',
    included: '30% discount up to LKR 800 on any booking or gig above LKR 3,500',
    validUntil: 'December 31, 2026',
    eligibility: 'All Baas customers on orders LKR 3,500+',
    terms: [
      'Minimum order subtotal of LKR 3,500 required.',
      '30% discount capped at LKR 800 per booking.',
      'Cannot be combined with other promo codes.',
    ],
    originalPrice: 3800,
    discountedPrice: 3000,
  },
};

const PROMO_LIST = Object.values(PROMO_CATALOG);

export default function PromoDetailScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { t } = useLanguage();
  const { profile } = useAuth();
  const promoStorageKey = accountStorageKey(profile?.id ?? 'guest', SAVED_PROMO_KEY);
  const { id } = useLocalSearchParams<{ id?: string }>();
  const [selectedId, setSelectedId] = useState<string>(
    id && PROMO_CATALOG[id] ? id : 'promo-1'
  );
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  const pulse = useSharedValue(1);

  useEffect(() => {
    if (id && PROMO_CATALOG[id]) {
      setSelectedId(id);
    }
  }, [id]);

  useEffect(() => {
    setImgFailed(false);
  }, [selectedId]);

  useEffect(() => {
    pulse.value = withRepeat(
      withSequence(
        withTiming(0.45, { duration: 900 }),
        withTiming(1, { duration: 900 })
      ),
      -1,
      false
    );
  }, [pulse]);

  const liveDotStyle = useAnimatedStyle(() => ({
    opacity: pulse.value,
  }));

  const promo = useMemo(
    () => PROMO_CATALOG[selectedId] ?? PROMO_CATALOG['promo-1'],
    [selectedId]
  );

  const savings = promo.originalPrice - promo.discountedPrice;
  const isCopied = copiedCode === promo.code;

  const handleCopyAndSave = async () => {
    if (Platform.OS !== 'web') {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }
    if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard) {
      try {
        await navigator.clipboard.writeText(promo.code);
      } catch {
        // ignore clipboard permission errors
      }
    }
    try {
      await AsyncStorage.setItem(promoStorageKey, promo.code);
    } catch {
      // ignore storage errors
    }
    setCopiedCode(promo.code);
  };

  const handleShare = async () => {
    try {
      await Share.share({
        message: `${promo.title} on බාස්! Use code ${promo.code} to save ${formatLkr(savings)}.`,
      });
    } catch {
      // ignore cancel
    }
  };

  const handleBookNow = async () => {
    try {
      await AsyncStorage.setItem(promoStorageKey, promo.code);
    } catch {
      // ignore
    }
    router.navigate({
      pathname: '/(tabs)/explore',
      params: {
        ts: String(Date.now()),
      },
    });
  };

  const heroHeight = insets.top + 216;

  return (
    <View style={styles.root}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: insets.bottom + 118 }}
        showsVerticalScrollIndicator={false}
        bounces={false}>
        {/* Edge-to-Edge Hero Banner */}
        <View style={[styles.heroWrap, { height: heroHeight }]}>
          {!imgFailed ? (
            <Image
              source={{ uri: promo.image }}
              style={StyleSheet.absoluteFillObject}
              contentFit="cover"
              cachePolicy="memory-disk"
              transition={160}
              onError={() => setImgFailed(true)}
            />
          ) : null}

          <Svg
            width="100%"
            height="100%"
            viewBox="0 0 400 260"
            preserveAspectRatio="none"
            style={StyleSheet.absoluteFillObject}
            pointerEvents="none">
            <Defs>
              <LinearGradient id="promoScrim" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0%" stopColor="rgba(11, 19, 36, 0.35)" />
                <Stop offset="55%" stopColor="rgba(11, 19, 36, 0.45)" />
                <Stop offset="100%" stopColor="rgba(11, 19, 36, 0.82)" />
              </LinearGradient>
            </Defs>
            <Rect x="0" y="0" width="400" height="260" fill="url(#promoScrim)" />
          </Svg>

          {/* Top Floating Navigation Bar */}
          <View style={[styles.topBar, { paddingTop: insets.top + Spacing.sm }]}>
            <Pressable
              onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)'))}
              style={styles.circleBtn}
              hitSlop={8}>
              <ArrowLeft size={19} color={Colors.textPrimary} strokeWidth={2} />
            </Pressable>
            <View style={styles.heroActivePill}>
              <Animated.View style={[styles.activeDot, liveDotStyle]} />
              <Text style={styles.heroActiveText}>{t('activePromotion')}</Text>
            </View>
            <Pressable onPress={() => void handleShare()} style={styles.circleBtn} hitSlop={8}>
              <Share2 size={18} color={Colors.textPrimary} strokeWidth={2} />
            </Pressable>
          </View>

          {/* Hero Bottom Overlay Title */}
          <View style={styles.heroOverlayCopy}>
            <View style={styles.badgesRow}>
              <View style={styles.discountGlassPill}>
                <Sparkles size={12} color={Colors.amber} />
                <Text style={styles.discountGlassText}>{promo.discountPill}</Text>
              </View>
              <View style={styles.categoryGlassPill}>
                <Text style={styles.categoryGlassText}>{promo.badge}</Text>
              </View>
            </View>
            <Text style={styles.heroTitle}>{promo.title}</Text>
          </View>
        </View>

        {/* Overlapping White Sheet */}
        <Animated.View key={promo.id} entering={FadeInDown.duration(200)} style={styles.sheetBody}>
          <Text style={styles.subtitle}>{promo.subtitle}</Text>

          {/* Solid Modern Promo Code Ticket Card (Zero dashed borders) */}
          <View style={styles.codeCard}>
            <View style={styles.codeLeft}>
              <View style={styles.codeIconBox}>
                <Tag size={18} color={Colors.primaryBright} strokeWidth={2.2} />
              </View>
              <View style={styles.codeTextCol}>
                <Text style={styles.codeEyebrow}>{t('promoCodeEyebrow')}</Text>
                <Text style={styles.codeValue}>{promo.code}</Text>
                {isCopied ? (
                  <Animated.Text entering={FadeIn.duration(160)} style={styles.copiedHint}>
                    {t('savedApplyCheckout')}
                  </Animated.Text>
                ) : null}
              </View>
            </View>

            <Pressable
              onPress={() => void handleCopyAndSave()}
              style={[styles.copyBtn, isCopied && styles.copyBtnDone]}>
              {isCopied ? (
                <Check size={14} color={Colors.textInverse} strokeWidth={2.5} />
              ) : (
                <Copy size={14} color={Colors.textInverse} strokeWidth={2.2} />
              )}
              <Text style={styles.copyBtnText}>{isCopied ? t('copiedBtn') : t('copyBtn')}</Text>
            </Pressable>
          </View>

          {/* Price Highlight Card */}
          <View style={styles.priceCard}>
            <View style={styles.priceRow}>
              <View style={styles.priceAmounts}>
                <Text style={styles.discountedPrice}>
                  {formatLkr(promo.discountedPrice)}
                </Text>
                <Text style={styles.originalPrice}>{formatLkr(promo.originalPrice)}</Text>
              </View>
              <View style={styles.savePill}>
                <Text style={styles.savePillText}>
                  {t('saveAmountLabel')} {formatLkr(savings)}
                </Text>
              </View>
            </View>
            <Text style={styles.taxNote}>{t('transparentBillingNote')}</Text>
          </View>

          {/* Included / Valid / Eligibility */}
          <View style={styles.detailsCard}>
            <View style={styles.detailRow}>
              <CheckCircle2 size={18} color={Colors.success} />
              <View style={styles.detailCopy}>
                <Text style={styles.detailTitle}>{t('whatsIncluded')}</Text>
                <Text style={styles.detailBody}>{promo.included}</Text>
              </View>
            </View>

            <View style={styles.detailDivider} />

            <View style={styles.detailRow}>
              <Calendar size={18} color={Colors.primaryBright} />
              <View style={styles.detailCopy}>
                <Text style={styles.detailTitle}>{t('validUntilLabel')}</Text>
                <Text style={styles.detailBody}>{promo.validUntil}</Text>
              </View>
            </View>

            <View style={styles.detailDivider} />

            <View style={styles.detailRow}>
              <Users size={18} color={Colors.primaryBright} />
              <View style={styles.detailCopy}>
                <Text style={styles.detailTitle}>{t('whoCanBook')}</Text>
                <Text style={styles.detailBody}>{promo.eligibility}</Text>
              </View>
            </View>
          </View>

          {/* Promo Terms */}
          <View style={styles.termsCard}>
            <View style={styles.termsHeader}>
              <FileText size={16} color={Colors.primary} />
              <Text style={styles.termsTitle}>{t('promoTermsTitle')}</Text>
            </View>
            <View style={styles.termsList}>
              {promo.terms.map((line) => (
                <View key={line} style={styles.termItem}>
                  <View style={styles.termDot} />
                  <Text style={styles.termText}>{line}</Text>
                </View>
              ))}
            </View>
          </View>

          {/* Switch Between Other Active Promos */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>{t('allActiveOffers')}</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.switcherRow}>
              {PROMO_LIST.map((item, idx) => {
                const active = item.id === promo.id;
                return (
                  <Animated.View
                    key={item.id}
                    entering={FadeInRight.delay(idx * 50).duration(180)}>
                    <Pressable
                      onPress={() => setSelectedId(item.id)}
                      style={[styles.switchCard, active && styles.switchCardActive]}>
                      <Text
                        style={[
                          styles.switchCode,
                          active && styles.switchCodeActive,
                        ]}>
                        {item.code}
                      </Text>
                      <Text
                        numberOfLines={1}
                        style={[
                          styles.switchTitle,
                          active && styles.switchTitleActive,
                        ]}>
                        {item.title}
                      </Text>
                      <Text style={styles.switchDiscount}>{item.discountPill}</Text>
                    </Pressable>
                  </Animated.View>
                );
              })}
            </ScrollView>
          </View>

          {/* How It Works */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>{t('howItWorksTitle')}</Text>
            <View style={styles.howCard}>
              <View style={styles.howRow}>
                <View style={styles.howCircle}>
                  <Search size={14} color={Colors.textInverse} />
                </View>
                <Text style={styles.howText}>
                  <Text style={styles.howBold}>{t('howBrowseBold')}</Text>
                  {t('howBrowseText')}
                </Text>
              </View>
              <View style={styles.howRow}>
                <View style={styles.howCircle}>
                  <Calendar size={14} color={Colors.textInverse} />
                </View>
                <Text style={styles.howText}>
                  <Text style={styles.howBold}>{t('howScheduleBold')}</Text>
                  {t('howScheduleText')}
                </Text>
              </View>
              <View style={styles.howRow}>
                <View style={styles.howCircle}>
                  <CheckCircle2 size={14} color={Colors.textInverse} />
                </View>
                <Text style={styles.howText}>
                  <Text style={styles.howBold}>
                    {t('howApplyPrefix')}
                    {promo.code}{' '}
                  </Text>
                  {t('howApplySuffix')}
                </Text>
              </View>
            </View>
          </View>

          {/* Customer Review */}
          <View style={styles.section}>
            <View style={styles.reviewsHeader}>
              <Text style={styles.sectionTitle}>{t('verifiedFeedback')}</Text>
              <View style={styles.avgBadge}>
                <Star size={12} color={Colors.amber} fill={Colors.amber} />
                <Text style={styles.avgText}>4.9</Text>
              </View>
            </View>

            <View style={styles.reviewCard}>
              <View style={styles.reviewTop}>
                <Text style={styles.reviewAuthor}>Nimal K.</Text>
                <View style={styles.starsRow}>
                  {Array.from({ length: 5 }).map((_, i) => (
                    <Star key={i} size={12} color={Colors.amber} fill={Colors.amber} />
                  ))}
                </View>
              </View>
              <Text style={styles.reviewComment}>
                Excellent service and super smooth booking! Saved {formatLkr(savings)} with{' '}
                {promo.code}.
              </Text>
            </View>
          </View>
        </Animated.View>
      </ScrollView>

      {/* Bottom Sticky CTA */}
      <View style={[styles.bottomBar, { paddingBottom: Math.max(18, insets.bottom + 10) }]}>
        <Pressable onPress={() => void handleBookNow()} style={styles.bookNowPill}>
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85} style={styles.bookNowText}>
            {t('browseAndBookNow')}
          </Text>
          <ArrowRight size={17} color={Colors.textInverse} strokeWidth={2.2} />
        </Pressable>
        <Text style={styles.saveCaption}>
          {t('useCodeToSavePrefix')}
          {promo.code}
          {t('useCodeToSaveMid')}
          {formatLkr(savings)}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  heroWrap: {
    width: '100%',
    backgroundColor: Colors.primary,
    justifyContent: 'space-between',
    position: 'relative',
    overflow: 'hidden',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.xl,
    zIndex: 2,
  },
  circleBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroActivePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radii.pill,
    backgroundColor: 'rgba(11, 19, 36, 0.56)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.22)',
  },
  activeDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#10B981',
  },
  heroActiveText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 11.5,
    color: Colors.textInverse,
  },
  heroOverlayCopy: {
    paddingHorizontal: Spacing.xl,
    paddingBottom: 38,
    gap: 8,
    zIndex: 2,
  },
  badgesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  discountGlassPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radii.pill,
    backgroundColor: Colors.background,
  },
  discountGlassText: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 11,
    color: Colors.primary,
  },
  categoryGlassPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radii.pill,
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.26)',
  },
  categoryGlassText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 11,
    color: Colors.textInverse,
  },
  heroTitle: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 25,
    color: Colors.textInverse,
    letterSpacing: -0.5,
  },
  sheetBody: {
    marginTop: -24,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    backgroundColor: Colors.background,
    padding: Spacing.xl,
    gap: Spacing.lg,
  },
  subtitle: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.body,
    color: Colors.textSecondary,
    lineHeight: 22,
  },
  codeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: Spacing.lg,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
    backgroundColor: Colors.surfaceTint,
    gap: Spacing.md,
  },
  codeLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  codeIconBox: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  codeTextCol: {
    flex: 1,
    gap: 1,
  },
  codeEyebrow: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 10.5,
    letterSpacing: 0.7,
    color: Colors.textSecondary,
  },
  codeValue: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 21,
    color: Colors.primary,
    letterSpacing: 1,
  },
  copiedHint: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 11.5,
    color: Colors.success,
    marginTop: 2,
  },
  copyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 16,
    height: 40,
    borderRadius: Radii.pill,
    backgroundColor: Colors.primaryBright,
  },
  copyBtnDone: {
    backgroundColor: Colors.success,
  },
  copyBtnText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 13,
    color: Colors.textInverse,
  },
  priceCard: {
    padding: Spacing.lg,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    gap: 4,
  },
  priceRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  priceAmounts: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: Spacing.sm,
  },
  discountedPrice: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 24,
    color: Colors.textPrimary,
  },
  originalPrice: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: 14,
    color: Colors.textMuted,
    textDecorationLine: 'line-through',
  },
  savePill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radii.pill,
    backgroundColor: Colors.successBg,
    borderWidth: 1,
    borderColor: Colors.successBorder,
  },
  savePillText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 12,
    color: Colors.success,
  },
  taxNote: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: 12,
    color: Colors.textSecondary,
  },
  detailsCard: {
    padding: Spacing.lg,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.background,
    gap: Spacing.md,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.md,
  },
  detailCopy: {
    flex: 1,
    gap: 2,
  },
  detailTitle: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
  },
  detailBody: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: 12.5,
    color: Colors.textSecondary,
    lineHeight: 18,
  },
  detailDivider: {
    height: 1,
    backgroundColor: Colors.surfaceMuted,
  },
  termsCard: {
    padding: Spacing.lg,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    gap: Spacing.sm,
  },
  termsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  termsTitle: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
  },
  termsList: {
    gap: 6,
  },
  termItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  termDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
    backgroundColor: Colors.primaryBright,
    marginTop: 7,
  },
  termText: {
    flex: 1,
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: 12.5,
    color: Colors.textSecondary,
    lineHeight: 18,
  },
  section: {
    gap: Spacing.sm,
  },
  sectionTitle: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.body,
    color: Colors.textPrimary,
  },
  switcherRow: {
    gap: Spacing.sm,
  },
  switchCard: {
    width: 172,
    padding: Spacing.md,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    gap: 4,
  },
  switchCardActive: {
    borderColor: Colors.primaryBright,
    backgroundColor: Colors.surfaceTint,
  },
  switchCode: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 12,
    color: Colors.textSecondary,
    letterSpacing: 0.6,
  },
  switchCodeActive: {
    color: Colors.primary,
  },
  switchTitle: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: 13.5,
    color: Colors.textPrimary,
  },
  switchTitleActive: {
    color: Colors.primary,
  },
  switchDiscount: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 11.5,
    color: Colors.primaryBright,
  },
  howCard: {
    padding: Spacing.lg,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.background,
    gap: Spacing.md,
  },
  howRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  howCircle: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: Colors.primaryBright,
    alignItems: 'center',
    justifyContent: 'center',
  },
  howText: {
    flex: 1,
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.callout,
    color: Colors.textSecondary,
  },
  howBold: {
    fontFamily: Typography.fonts.headingSemiBold,
    color: Colors.textPrimary,
  },
  reviewsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  avgBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: Radii.pill,
    backgroundColor: Colors.warningBg,
  },
  avgText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 12,
    color: Colors.textPrimary,
  },
  reviewCard: {
    padding: Spacing.md,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    gap: 6,
  },
  reviewTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  reviewAuthor: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
  },
  starsRow: {
    flexDirection: 'row',
    gap: 2,
  },
  reviewComment: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.caption,
    color: Colors.textSecondary,
    lineHeight: 19,
  },
  bottomBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    backgroundColor: Colors.background,
    gap: 6,
  },
  bookNowPill: {
    height: 52,
    borderRadius: Radii.pill,
    backgroundColor: Colors.primaryBright,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  bookNowText: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: Typography.sizes.body,
    color: Colors.textInverse,
  },
  saveCaption: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: 12,
    color: Colors.textSecondary,
    textAlign: 'center',
  },
});
