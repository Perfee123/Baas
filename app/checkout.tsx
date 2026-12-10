import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import Animated, {
  Easing,
  FadeIn,
  LinearTransition,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';
import {
  AlertCircle,
  Banknote,
  Calendar,
  Check,
  CheckCircle2,
  Clock3,
  CreditCard,
  Download,
  Info,
  MapPin,
  Plus,
  ShieldCheck,
  Sparkles,
  Tag,
  X,
  Zap,
} from 'lucide-react-native';
import type { GigCheckoutPayload } from '@/app/post-gig';
import { BottomSheetModal } from '@/components/ui/BottomSheetModal';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ConstructionLoader } from '@/components/ui/ConstructionLoader';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { Colors, Radii, Spacing, Typography } from '@/constants/theme';
import { useAppState } from '@/context/AppStateContext';
import { useAuth } from '@/context/AuthContext';
import { useLanguage } from '@/context/LanguageContext';
import { getGigCheckoutDraft } from '@/lib/customerPrefs';
import type { PaymentMethod, ServiceCategory } from '@/types/database';
import { hapticLight, hapticSelect, hapticSuccess } from '@/utils/haptics';
import { type PdfLineItem, shareReceiptPdf } from '@/utils/pdfGenerator';
import { formatLkr } from '@/utils/validation';

type CheckoutMethod = 'stripe' | 'cash';

interface ActivePromoItem {
  code: string;
  badge: string;
  title: string;
  label: string;
  minSpendLkr: number;
  calcDiscount: (sub: number) => number;
}

const ACTIVE_PROMOS: ActivePromoItem[] = [
  {
    code: 'SPEND800',
    badge: 'LKR 200 OFF',
    title: 'Spend LKR 800+ on any service',
    label: 'SPEND800 (LKR 200 off orders 800+)',
    minSpendLkr: 800,
    calcDiscount: () => 200,
  },
  {
    code: 'SAVE500',
    badge: 'LKR 500 OFF',
    title: 'Spend LKR 2,500+ on any booking',
    label: 'SAVE500 (LKR 500 off orders 2,500+)',
    minSpendLkr: 2500,
    calcDiscount: () => 500,
  },
  {
    code: 'BAAS30',
    badge: '30% OFF',
    title: 'Spend LKR 3,500+ (up to LKR 800 off)',
    label: 'BAAS30 (30% off orders 3,500+)',
    minSpendLkr: 3500,
    calcDiscount: (s) => Math.min(800, Math.round(s * 0.3)),
  },
];

const PROMO_MAP = Object.fromEntries(ACTIVE_PROMOS.map((p) => [p.code, p]));

/**
 * Compact subtle emerald glow behind the confirmation icon (localized, not page-wide).
 */
function AnimatedSuccessAura() {
  const pulse = useSharedValue(0.96);

  useEffect(() => {
    pulse.value = withRepeat(
      withSequence(
        withTiming(1.05, { duration: 1600, easing: Easing.inOut(Easing.ease) }),
        withTiming(0.96, { duration: 1600, easing: Easing.inOut(Easing.ease) })
      ),
      -1,
      true
    );
  }, [pulse]);

  const glowStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pulse.value }],
  }));

  return (
    <View style={styles.glowAuraWrap}>
      <Animated.View style={[styles.glowSvgWrap, glowStyle]} pointerEvents="none">
        <Svg width={120} height={120} viewBox="0 0 120 120">
          <Defs>
            <RadialGradient id="smallConfirmGlow" cx="50%" cy="50%" r="50%">
              <Stop offset="0%" stopColor="#10B981" stopOpacity="0.34" />
              <Stop offset="65%" stopColor="#34D399" stopOpacity="0.12" />
              <Stop offset="100%" stopColor="#10B981" stopOpacity="0" />
            </RadialGradient>
          </Defs>
          <Circle cx="60" cy="60" r="56" fill="url(#smallConfirmGlow)" />
        </Svg>
      </Animated.View>

      <View style={styles.successIcon}>
        <CheckCircle2 size={38} color={Colors.success} strokeWidth={2.3} />
      </View>
    </View>
  );
}

export default function CheckoutScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { jobId, mode, draftId } = useLocalSearchParams<{
    jobId?: string;
    mode?: string;
    draftId?: string;
  }>();
  const { t } = useLanguage();
  const { profile } = useAuth();
  const { categories, jobs, savedCards, completeCheckout, createGig } = useAppState();

  const isGigMode = mode === 'gig';

  const profileId = profile?.id;
  const [loadedDraft, setLoadedDraft] = useState<{
    profileId: string;
    id: string;
    payload: GigCheckoutPayload | null;
  } | null>(null);
  const currentDraft = loadedDraft?.id === draftId && loadedDraft?.profileId === profileId ? loadedDraft : null;
  const gigDraft = currentDraft?.payload ?? null;

  useEffect(() => {
    if (!isGigMode || !profileId || !draftId) return;
    let active = true;
    void getGigCheckoutDraft<GigCheckoutPayload>(profileId, draftId).then((payload) => {
      if (active) setLoadedDraft({ profileId, id: draftId, payload });
    });
    return () => { active = false; };
  }, [draftId, isGigMode, profileId]);

  const gigCategory = useMemo<ServiceCategory | null>(() => {
    if (!gigDraft) return null;
    const found = categories.find((c) => c.id === gigDraft.categoryId);
    if (found) return found;
    return {
      id: gigDraft.categoryId || 'cat-fallback',
      slug: gigDraft.categorySlug || 'plumber',
      name: gigDraft.categoryName || 'Service',
      description: null,
      icon_name: null,
      base_hourly_rate_lkr: 2000,
      supports_half_hour: true,
      sort_order: 1,
      is_active: true,
      created_at: new Date().toISOString(),
    };
  }, [categories, gigDraft]);

  const job = useMemo(
    () => (isGigMode ? null : jobs.find((j) => j.id === jobId) ?? null),
    [isGigMode, jobId, jobs]
  );

  const [method, setMethod] = useState<CheckoutMethod>('stripe');
  const [selectedCardId, setSelectedCardId] = useState<string>(savedCards[0]?.id ?? '');
  const [cardError, setCardError] = useState<string | null>(null);
  const [cashInfoOpen, setCashInfoOpen] = useState(false);

  const [promoInput, setPromoInput] = useState('');
  const [appliedPromoCode, setAppliedPromoCode] = useState<string | null>(null);
  const [promoFeedback, setPromoFeedback] = useState<{ text: string; isError: boolean } | null>(
    null
  );

  const [processing, setProcessing] = useState(false);
  const [paid, setPaid] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [pdfDone, setPdfDone] = useState(false);
  const [pdfFeedback, setPdfFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (savedCards.length === 0) {
      setSelectedCardId('');
    } else if (!selectedCardId || !savedCards.some((c) => c.id === selectedCardId)) {
      setSelectedCardId(savedCards[0].id);
      setCardError(null);
    }
  }, [savedCards, selectedCardId]);

  const effectiveMethod: CheckoutMethod =
    isGigMode && method === 'cash' ? 'stripe' : method;

  const baseLabor = job ? job.hourlyRateLkr * job.estimatedHours : 4000;
  const materials = job ? job.upfrontMaterialLkr : 0;
  const boost = job ? job.priorityBoostLkr : 0;
  const subtotal = isGigMode ? gigDraft?.urgencyFeeLkr ?? 0 : baseLabor + materials + boost;

  const promoDiscount = useMemo(() => {
    if (!appliedPromoCode) return 0;
    const rule = PROMO_MAP[appliedPromoCode];
    if (!rule || subtotal < rule.minSpendLkr) return 0;
    return Math.min(subtotal, rule.calcDiscount(subtotal));
  }, [appliedPromoCode, subtotal]);

  const taxableBase = Math.max(0, subtotal - promoDiscount);
  const taxLkr = isGigMode ? 0 : Math.round(taxableBase * 0.05);
  const totalAmount = taxableBase + taxLkr;

  const handleApplyPromoCode = (rawCode?: string) => {
    const code = (rawCode ?? promoInput).trim().toUpperCase();
    if (!code) {
      setAppliedPromoCode(null);
      setPromoFeedback(null);
      return;
    }
    const rule = PROMO_MAP[code];
    if (!rule) {
      setPromoFeedback({ text: t('promoInvalidError'), isError: true });
      return;
    }
    if (subtotal < rule.minSpendLkr) {
      setAppliedPromoCode(null);
      setPromoFeedback({
        text: `Minimum spend of ${formatLkr(rule.minSpendLkr)} required for ${rule.code}.`,
        isError: true,
      });
      return;
    }
    hapticSuccess();
    setPromoInput(code);
    setAppliedPromoCode(code);
    setPromoFeedback({ text: `${t('appliedCheck')}: ${rule.label}`, isError: false });
  };

  const handleSelectActivePromo = (promo: ActivePromoItem) => {
    if (appliedPromoCode === promo.code) {
      hapticSelect();
      setAppliedPromoCode(null);
      setPromoInput('');
      setPromoFeedback(null);
      return;
    }
    handleApplyPromoCode(promo.code);
  };

  const handlePay = async () => {
    if (processing || paid) return;

    if (effectiveMethod === 'stripe' && !selectedCardId) {
      setCardError(t('selectCardError'));
      return;
    }
    hapticLight();
    setCardError(null);
    setProcessing(true);

    const persistMethod: PaymentMethod = effectiveMethod === 'stripe' ? 'stripe' : 'cash';

    setTimeout(async () => {
      try {
        if (isGigMode && gigDraft && gigCategory) {
          await createGig({
            category: gigCategory,
            title: gigDraft.title,
            description: gigDraft.description,
            address: gigDraft.address,
            budgetLkr: gigDraft.minBudgetLkr,
            priorityBoost: gigDraft.urgencyFeeLkr > 0,
            priorityBoostLkr: gigDraft.urgencyFeeLkr,
            photoUrls: gigDraft.photoUrls,
            scheduledDateLabel: gigDraft.timeline,
            scheduledTimeLabel: gigDraft.contactPrefLabel,
            paymentStatus: effectiveMethod === 'stripe' ? 'paid' : 'cash_deposited',
            paymentMethod: persistMethod,
          });
        } else if (job) {
          completeCheckout(job.id, persistMethod);
        }
        hapticSuccess();
        setPaid(true);
      } finally {
        setProcessing(false);
      }
    }, 850);
  };

  const handleDownloadReceipt = async () => {
    if (downloadingPdf) return;
    hapticLight();
    setDownloadingPdf(true);
    setPdfFeedback(null);
    try {
      const lineItems: PdfLineItem[] = isGigMode && gigDraft
        ? [
            { label: 'Base Gig Posting Fee', amountLkr: 0 },
            { label: `${gigDraft.priorityTitle} Priority Fee`, amountLkr: gigDraft.urgencyFeeLkr },
          ]
        : [
            {
              label: `Base Labor (${job?.estimatedHours ?? 1} hr)`,
              amountLkr: baseLabor,
            },
            ...(materials > 0 ? [{ label: 'Approved Materials', amountLkr: materials }] : []),
            ...(boost > 0 ? [{ label: 'Priority Boost', amountLkr: boost }] : []),
          ];

      if (promoDiscount > 0 && appliedPromoCode) {
        lineItems.push({
          label: `Promo Discount (${appliedPromoCode})`,
          amountLkr: promoDiscount,
          isDiscount: true,
        });
      }
      if (taxLkr > 0) {
        lineItems.push({ label: 'Tax & Service Levy (5%)', amountLkr: taxLkr });
      }

      const methodLabel =
        effectiveMethod === 'stripe' ? 'Card Payment' : 'Cash on Completion';

      const res = await shareReceiptPdf({
        documentId: `REC-${(job?.id ?? 'GIG').slice(-6).toUpperCase()}`,
        title: isGigMode && gigDraft ? gigDraft.title : job?.title ?? 'Baas Service',
        categoryName: isGigMode && gigDraft ? gigDraft.categoryName : job?.categoryName,
        workerName: isGigMode ? 'Nearby Verified Pros' : job?.workerName,
        workerRole: isGigMode ? undefined : job?.workerRole,
        customerName: profile?.full_name ?? undefined,
        customerEmail: profile?.email ?? undefined,
        address: isGigMode && gigDraft ? gigDraft.address : job?.address,
        scheduledLabel:
          isGigMode && gigDraft
            ? `${gigDraft.timeline} • ${gigDraft.contactPrefLabel}`
            : job
              ? `${job.scheduledDateLabel} • ${job.scheduledTimeLabel}`
              : undefined,
        paymentMethodLabel: methodLabel,
        paymentStatusLabel: effectiveMethod === 'cash' ? 'Booking Confirmed (Cash Due)' : 'Settled',
        lineItems,
        totalLkr: totalAmount,
      });

      if (res.error) {
        setPdfFeedback(res.error);
      } else {
        setPdfDone(true);
        hapticSuccess();
        setPdfFeedback(res.downloaded ? t('pdfDownloaded') : t('pdfReadyShare'));
      }
    } finally {
      setDownloadingPdf(false);
    }
  };

  if (isGigMode && profileId && draftId && !currentDraft) {
    return (
      <View style={[styles.centerRoot, { paddingTop: insets.top }]}>
        <ConstructionLoader message={t('preparingBaas')} />
      </View>
    );
  }

  if (isGigMode && !gigDraft) {
    return (
      <View style={[styles.root, { paddingTop: insets.top }]}>
        <ScreenHeader title={t('gigPaymentTitle')} />
        <View style={styles.centerRoot}>
          <Text style={styles.successTitle}>{t('missingGigDetails')}</Text>
          <Text style={styles.successSub}>{t('missingGigDetailsSub')}</Text>
          <View style={styles.successActions}>
            <Button label={t('back')} onPress={() => router.back()} />
          </View>
        </View>
      </View>
    );
  }

  if (processing) {
    return (
      <View style={[styles.centerRoot, { paddingTop: insets.top }]}>
        <ConstructionLoader
          message={
            isGigMode
              ? t('confirmingPaymentGig')
              : effectiveMethod === 'cash'
                ? t('confirmingBooking')
                : t('confirmingPayment')
          }
          size="lg"
        />
      </View>
    );
  }

  if (paid) {
    const confirmTitle = isGigMode
      ? t('gigPostedPaidTitle')
      : effectiveMethod === 'cash'
        ? t('bookingConfirmedTitle')
        : t('paymentSuccessTitle');

    const confirmSubtitle =
      isGigMode && gigDraft
        ? t('gigPostedPaidSub')
        : effectiveMethod === 'cash'
          ? t('cashBookingConfirmedSub')
          : t('paymentSuccessSub');

    const confirmMethodLabel =
      effectiveMethod === 'stripe' ? t('cardPaymentLabel') : t('cashOnCompletionLabel');

    return (
      <ScrollView
        style={styles.root}
        contentContainerStyle={[
          styles.paidScrollContent,
          { paddingTop: insets.top + Spacing.xl, paddingBottom: insets.bottom + Spacing.xxl },
        ]}
        showsVerticalScrollIndicator={false}>
        <AnimatedSuccessAura />

        <Text style={styles.successTitle}>{confirmTitle}</Text>
        <Text style={styles.successSub}>{confirmSubtitle}</Text>

        <View style={styles.fullWidth}>
          <Card surface="secondary" radius="lg" padding="lg" style={styles.receiptCard}>
            <View style={styles.summaryRow}>
              <Text style={styles.summaryKey}>{isGigMode ? t('gigLabel') : t('serviceLabel')}</Text>
              <Text numberOfLines={2} style={styles.summaryValWrap}>
                {isGigMode ? gigDraft?.title : job?.title ?? 'Baas Service'}
              </Text>
            </View>
            {isGigMode && gigDraft ? (
              <View style={styles.summaryRow}>
                <Text style={styles.summaryKey}>{t('priorityTier')}</Text>
                <Text style={styles.summaryVal}>
                  {gigDraft.priorityTitle} ({formatLkr(gigDraft.urgencyFeeLkr)})
                </Text>
              </View>
            ) : null}
            <View style={styles.summaryRow}>
              <Text style={styles.summaryKey}>{t('methodLabel')}</Text>
              <Text style={styles.summaryVal}>{confirmMethodLabel}</Text>
            </View>
            {!isGigMode ? (
              <View style={styles.summaryRow}>
                <Text style={styles.summaryKey}>{t('taxLevy5')}</Text>
                <Text style={styles.summaryVal}>{formatLkr(taxLkr)}</Text>
              </View>
            ) : null}
            {promoDiscount > 0 ? (
              <View style={styles.summaryRow}>
                <Text style={styles.summaryKey}>Promo ({appliedPromoCode})</Text>
                <Text style={[styles.summaryVal, { color: Colors.success }]}>
                  - {formatLkr(promoDiscount)}
                </Text>
              </View>
            ) : null}
            <View style={styles.invoiceDivider} />
            <View style={styles.summaryRow}>
              <Text style={styles.totalLabel}>
                {effectiveMethod === 'cash' ? t('totalDueCompletion') : t('totalSettled')}
              </Text>
              <Text style={[styles.summaryVal, { color: Colors.primary }]}>
                {formatLkr(totalAmount)}
              </Text>
            </View>
          </Card>
        </View>

        <View style={styles.successActions}>
          <Pressable
            onPress={() => void handleDownloadReceipt()}
            disabled={downloadingPdf}
            style={[
              styles.downloadPdfBtn,
              pdfDone && styles.downloadPdfBtnDone,
            ]}>
            {downloadingPdf ? (
              <ActivityIndicator size="small" color={Colors.primary} />
            ) : pdfDone ? (
              <Check size={17} color={Colors.success} strokeWidth={2.5} />
            ) : (
              <Download size={17} color={Colors.primary} strokeWidth={2.2} />
            )}
            <Text style={[styles.downloadPdfText, pdfDone && { color: Colors.success }]}>
              {downloadingPdf
                ? t('generatingPdf')
                : pdfDone
                  ? t('doneLabel')
                  : t('downloadReceiptPdf')}
            </Text>
          </Pressable>
          {pdfFeedback ? <Text style={styles.pdfFeedbackText}>{pdfFeedback}</Text> : null}

          <Button
            label={isGigMode ? t('viewBookingsAndGigs') : t('tabBookings')}
            onPress={() => router.replace('/(tabs)/bookings')}
          />
          <Button
            label={t('backToHome')}
            variant="outline"
            onPress={() => router.replace('/(tabs)')}
          />
        </View>
      </ScrollView>
    );
  }

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <ScreenHeader title={isGigMode ? t('gigPaymentTitle') : t('checkoutTitle')} />

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: insets.bottom + 32 },
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>
          {/* Gig Summary Card when in Gig Posting Checkout mode */}
          {isGigMode && gigDraft ? (
            <View style={styles.gigSummaryCard}>
              <View style={styles.gigTopRow}>
                <View style={styles.gigCategoryPill}>
                  <Text numberOfLines={1} style={styles.gigCategoryText}>
                    {gigDraft.categoryName}
                  </Text>
                </View>
                <View
                  style={[
                    styles.gigPriorityPill,
                    gigDraft.priorityLevel === 'emergency' && styles.gigEmergencyPill,
                  ]}>
                  <Zap
                    size={12}
                    color={
                      gigDraft.priorityLevel === 'emergency' ? Colors.danger : Colors.primaryBright
                    }
                  />
                  <Text
                    style={[
                      styles.gigPriorityText,
                      gigDraft.priorityLevel === 'emergency' && styles.gigEmergencyText,
                    ]}>
                    {gigDraft.priorityTitle} • {formatLkr(gigDraft.urgencyFeeLkr)}
                  </Text>
                </View>
              </View>

              <Text style={styles.gigTitleText}>{gigDraft.title}</Text>
              <Text numberOfLines={3} style={styles.gigDescText}>
                {gigDraft.description}
              </Text>

              <View style={styles.gigMetaList}>
                <View style={styles.gigMetaRow}>
                  <MapPin size={14} color={Colors.primaryBright} />
                  <Text numberOfLines={2} style={styles.gigMetaText}>
                    {gigDraft.address}
                  </Text>
                </View>
                <View style={styles.gigMetaRow}>
                  <Calendar size={14} color={Colors.primaryBright} />
                  <Text numberOfLines={2} style={styles.gigMetaText}>
                    {gigDraft.timeline} • {t('budgetLabelShort')} {formatLkr(gigDraft.minBudgetLkr)} –{' '}
                    {formatLkr(gigDraft.maxBudgetLkr)} • {gigDraft.contactPrefLabel}
                  </Text>
                </View>
              </View>
            </View>
          ) : null}

          <View style={styles.sectionBlock}>
            <Text style={styles.sectionTitle}>{t('paymentMethodTitle')}</Text>

            <View style={styles.methodGrid}>
              <Pressable
                onPress={() => {
                  hapticSelect();
                  setMethod('stripe');
                }}
                style={[
                  styles.methodBtnCard,
                  effectiveMethod === 'stripe' && styles.methodBtnCardActive,
                ]}>
                <View
                  style={[
                    styles.methodIconBox,
                    effectiveMethod === 'stripe' && styles.methodIconBoxActive,
                  ]}>
                  <CreditCard
                    size={19}
                    color={effectiveMethod === 'stripe' ? Colors.textInverse : Colors.primary}
                  />
                </View>
                <Text
                  numberOfLines={1}
                  style={[
                    styles.methodBtnTitle,
                    effectiveMethod === 'stripe' && styles.methodBtnTitleActive,
                  ]}>
                  {t('cardShort')}
                </Text>
                <Text numberOfLines={1} style={styles.methodBtnSub}>
                  {t('visaMcShort')}
                </Text>
              </Pressable>

              {!isGigMode ? (
                <Pressable
                  onPress={() => {
                    hapticSelect();
                    setMethod('cash');
                  }}
                  style={[
                    styles.methodBtnCard,
                    effectiveMethod === 'cash' && styles.methodBtnCardActive,
                  ]}>
                  <Pressable
                    onPress={(e) => {
                      e.stopPropagation();
                      hapticLight();
                      setCashInfoOpen(true);
                    }}
                    hitSlop={8}
                    style={styles.methodInfoCorner}
                    accessibilityLabel={t('cashInfoTitle')}>
                    <Info size={14} color={Colors.secondary} />
                  </Pressable>
                  <View
                    style={[
                      styles.methodIconBox,
                      effectiveMethod === 'cash' && styles.methodIconBoxActive,
                    ]}>
                    <Banknote
                      size={19}
                      color={effectiveMethod === 'cash' ? Colors.textInverse : Colors.secondary}
                    />
                  </View>
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.methodBtnTitle,
                      effectiveMethod === 'cash' && styles.methodBtnTitleActive,
                    ]}>
                    {t('cashShort')}
                  </Text>
                  <Text numberOfLines={1} style={styles.methodBtnSub}>
                    {t('onCompletionShort')}
                  </Text>
                </Pressable>
              ) : null}
            </View>
          </View>

          {effectiveMethod === 'stripe' ? (
            <Animated.View
              entering={FadeIn.duration(140)}
              layout={LinearTransition.duration(150)}
              style={styles.cardListWrap}>
              {savedCards.map((card) => {
                const selected = selectedCardId === card.id;
                return (
                  <Pressable
                    key={card.id}
                    onPress={() => {
                      hapticSelect();
                      setSelectedCardId(card.id);
                      setCardError(null);
                    }}
                    style={[styles.savedCardRow, selected && styles.savedCardRowActive]}>
                    <CreditCard size={17} color={selected ? Colors.primary : Colors.textSecondary} />
                    <Text numberOfLines={1} style={styles.savedCardText}>
                      {card.brand} •••• {card.last4} ({card.nickname})
                    </Text>
                    <Text style={styles.savedCardExp}>{card.exp}</Text>
                    <View style={[styles.radio, selected && styles.radioActive]}>
                      {selected ? (
                        <Check size={11} color={Colors.textInverse} strokeWidth={3} />
                      ) : null}
                    </View>
                  </Pressable>
                );
              })}

              <Pressable
                onPress={() => {
                  hapticLight();
                  setCardError(null);
                  router.push('/add-card');
                }}
                style={styles.addCardNavBtn}>
                <View style={styles.addCardPlusCircle}>
                  <Plus size={15} color={Colors.textInverse} strokeWidth={2.5} />
                </View>
                <Text style={styles.addCardLink}>{t('addNewCard')}</Text>
              </Pressable>

              {cardError ? (
                <View style={styles.errorRow}>
                  <AlertCircle size={14} color={Colors.danger} />
                  <Text style={styles.errorText}>{cardError}</Text>
                </View>
              ) : null}
            </Animated.View>
          ) : (
            <Animated.View
              entering={FadeIn.duration(140)}
              style={styles.cashInstructionsCard}>
              <View style={styles.cashHeaderRow}>
                <View style={styles.cashHeaderLeft}>
                  <Banknote size={18} color={Colors.secondary} />
                  <Text style={styles.cashHeaderTitle}>{t('cashOnCompletionTitle')}</Text>
                </View>
                <Pressable
                  onPress={() => {
                    hapticLight();
                    setCashInfoOpen(true);
                  }}
                  style={styles.infoPillBtn}
                  hitSlop={6}>
                  <Info size={13} color={Colors.secondary} />
                  <Text style={styles.cashInfoPillText}>{t('cashHowItWorks')}</Text>
                </Pressable>
              </View>
              <Text style={styles.cashStep}>
                {t('cashOnCompletionStep1')}
              </Text>
              <Text style={styles.cashStep}>
                {t('cashOnCompletionStep2')} ({formatLkr(totalAmount)}).
              </Text>
            </Animated.View>
          )}

          {/* Promo Code Input + Uber-Style Horizontal Slide Promos */}
          <View style={styles.sectionBlock}>
            <Text style={styles.sectionTitle}>{t('promoCodeTitle')}</Text>
            <View style={styles.promoRow}>
              <View style={styles.promoInputBox}>
                <Tag size={16} color={Colors.primary} />
                <TextInput
                  value={promoInput}
                  onChangeText={setPromoInput}
                  placeholder={t('enterPromoPlaceholder')}
                  placeholderTextColor={Colors.textMuted}
                  autoCapitalize="characters"
                  style={styles.promoTextInput}
                />
              </View>
              <Pressable onPress={() => handleApplyPromoCode()} style={styles.promoApplyBtn}>
                <Text style={styles.promoApplyText}>{t('applyBtn')}</Text>
              </Pressable>
            </View>
            {promoFeedback ? (
              <Text
                style={[
                  styles.promoFeedback,
                  promoFeedback.isError && { color: Colors.danger },
                ]}>
                {promoFeedback.text}
              </Text>
            ) : null}

            {ACTIVE_PROMOS.length > 0 ? (
              <View style={styles.activePromosBlock}>
                <Text style={styles.activePromosLabel}>{t('activePromosTitle')}</Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  snapToInterval={236}
                  decelerationRate="fast"
                  contentContainerStyle={styles.promoSliderRow}>
                  {ACTIVE_PROMOS.map((promo) => {
                    const isApplied = appliedPromoCode === promo.code;
                    return (
                      <Pressable
                        key={promo.code}
                        onPress={() => handleSelectActivePromo(promo)}
                        style={[
                          styles.uberPromoCard,
                          isApplied && styles.uberPromoCardApplied,
                        ]}>
                        <View style={styles.uberPromoTop}>
                          <View
                            style={[
                              styles.uberPromoBadge,
                              isApplied && styles.uberPromoBadgeApplied,
                            ]}>
                            <Sparkles
                              size={11}
                              color={isApplied ? Colors.textInverse : Colors.primary}
                            />
                            <Text
                              style={[
                                styles.uberPromoBadgeText,
                                isApplied && styles.uberPromoBadgeTextApplied,
                              ]}>
                              {promo.badge}
                            </Text>
                          </View>
                          <Text
                            style={[
                              styles.uberPromoAction,
                              isApplied && styles.uberPromoActionApplied,
                            ]}>
                            {isApplied ? `${t('appliedCheck')} ✓` : t('applyBtn')}
                          </Text>
                        </View>
                        <Text numberOfLines={2} style={styles.uberPromoTitle}>
                          {promo.title}
                        </Text>
                        <View style={styles.uberPromoCodeBar}>
                          <Text style={styles.uberPromoCodeText}>{promo.code}</Text>
                        </View>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </View>
            ) : null}
          </View>

          {/* Invoice Summary */}
          <View style={styles.sectionBlock}>
            <Text style={styles.sectionTitle}>
              {isGigMode ? t('gigPostingSummary') : t('invoiceSummary')}
            </Text>
            <View style={styles.invoiceCard}>
              {isGigMode && gigDraft ? (
                <>
                  <View style={styles.summaryRow}>
                    <Text style={styles.summaryKey}>{t('baseGigPostingFee')}</Text>
                    <Text style={styles.summaryVal}>{t('freeLabel')}</Text>
                  </View>
                  <View style={styles.summaryRow}>
                    <Text style={styles.summaryKey}>
                      {gigDraft.priorityTitle} {t('priorityTier')}
                    </Text>
                    <Text style={styles.summaryVal}>{formatLkr(gigDraft.urgencyFeeLkr)}</Text>
                  </View>
                </>
              ) : (
                <>
                  <View style={styles.summaryRow}>
                    <Text style={styles.summaryKey}>
                      {t('baseRateLabel')} ({job?.estimatedHours ?? 1} {t('hrsUnit')})
                    </Text>
                    <Text style={styles.summaryVal}>{formatLkr(baseLabor)}</Text>
                  </View>
                  {materials > 0 ? (
                    <View style={styles.summaryRow}>
                      <Text style={styles.summaryKey}>{t('approvedMaterialsLabel')}</Text>
                      <Text style={styles.summaryVal}>{formatLkr(materials)}</Text>
                    </View>
                  ) : null}
                  {boost > 0 ? (
                    <View style={styles.summaryRow}>
                      <Text style={styles.summaryKey}>{t('priorityBoostLabel')}</Text>
                      <Text style={styles.summaryVal}>{formatLkr(boost)}</Text>
                    </View>
                  ) : null}
                </>
              )}

              {promoDiscount > 0 ? (
                <View style={styles.summaryRow}>
                  <Text style={styles.summaryKey}>Promo ({appliedPromoCode})</Text>
                  <Text style={[styles.summaryVal, { color: Colors.success }]}>
                    - {formatLkr(promoDiscount)}
                  </Text>
                </View>
              ) : null}

              {!isGigMode ? (
                <View style={styles.summaryRow}>
                  <Text style={styles.summaryKey}>{t('taxLevy5')}</Text>
                  <Text style={styles.summaryVal}>{formatLkr(taxLkr)}</Text>
                </View>
              ) : null}

              <View style={styles.invoiceDivider} />
              <View style={styles.summaryRow}>
                <Text style={styles.totalLabel}>
                  {isGigMode
                    ? t('totalDueToPost')
                    : effectiveMethod === 'cash'
                      ? t('totalDueCompletion')
                      : t('totalEstimate')}
                </Text>
                <Text style={styles.totalVal}>{formatLkr(totalAmount)}</Text>
              </View>
            </View>
          </View>

          <View style={styles.secureNote}>
            <ShieldCheck size={16} color={Colors.secondary} />
            <Text style={styles.secureText}>
              {isGigMode ? t('gigBroadcastNote') : t('fairBillingNote')}
            </Text>
          </View>

        </ScrollView>
      </KeyboardAvoidingView>

      <View style={[styles.stickyFooter, { paddingBottom: Math.max(16, insets.bottom + 8) }]}>
        <Button
          label={
            isGigMode
              ? `${t('payAndPostGig')} • ${formatLkr(totalAmount)}`
              : effectiveMethod === 'cash'
                ? `${t('confirmCashBooking')} • ${formatLkr(totalAmount)}`
                : `${t('completePayment')} • ${formatLkr(totalAmount)}`
          }
          onPress={() => void handlePay()}
        />
      </View>

      {/* Cash on Completion Info Dropup */}
      <BottomSheetModal visible={cashInfoOpen} onClose={() => setCashInfoOpen(false)}>
        <View style={styles.dragHandle} />
        <View style={styles.sheetHeader}>
          <View style={styles.sheetHeaderLeft}>
            <View style={styles.sheetHeaderIcon}>
              <Banknote size={17} color={Colors.secondary} />
            </View>
            <Text numberOfLines={1} style={styles.sheetTitle}>
              {t('cashInfoTitle')}
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('close')}
            onPress={() => setCashInfoOpen(false)}
            style={styles.sheetCloseBtn}
            hitSlop={8}>
            <X size={18} color={Colors.textPrimary} />
          </Pressable>
        </View>

        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.sheetBody}>
          <View style={styles.sheetRuleCard}>
            <View style={styles.sheetRuleBadge}>
              <Clock3 size={15} color={Colors.primary} />
            </View>
            <View style={styles.sheetRuleCopy}>
              <Text style={styles.sheetRuleTitle}>{t('cashInfoRule1Title')}</Text>
              <Text style={styles.sheetRuleBody}>{t('cashInfoRule1Body')}</Text>
            </View>
          </View>

          <View style={styles.sheetRuleCard}>
            <View style={[styles.sheetRuleBadge, { backgroundColor: Colors.secondarySoft, borderColor: Colors.secondaryBorder }]}>
              <CheckCircle2 size={15} color={Colors.secondary} />
            </View>
            <View style={styles.sheetRuleCopy}>
              <Text style={styles.sheetRuleTitle}>{t('cashInfoRule2Title')}</Text>
              <Text style={styles.sheetRuleBody}>{t('cashInfoRule2Body')}</Text>
            </View>
          </View>

          <View style={styles.sheetRuleCard}>
            <View style={[styles.sheetRuleBadge, { backgroundColor: Colors.successBg, borderColor: Colors.successBorder }]}>
              <ShieldCheck size={15} color={Colors.success} />
            </View>
            <View style={styles.sheetRuleCopy}>
              <Text style={styles.sheetRuleTitle}>{t('cashInfoRule3Title')}</Text>
              <Text style={styles.sheetRuleBody}>{t('cashInfoRule3Body')}</Text>
            </View>
          </View>

          <View style={styles.sheetFooterBtn}>
            <Button label={t('close')} onPress={() => setCashInfoOpen(false)} />
          </View>
        </ScrollView>
      </BottomSheetModal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  flex: {
    flex: 1,
  },
  fullWidth: {
    width: '100%',
  },
  centerRoot: {
    flex: 1,
    backgroundColor: Colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.xxl,
  },
  paidScrollContent: {
    flexGrow: 1,
    backgroundColor: Colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.xxl,
  },
  scrollContent: {
    padding: Spacing.xl,
    gap: Spacing.md,
  },
  sectionBlock: {
    gap: Spacing.sm,
  },
  gigSummaryCard: {
    borderRadius: 18,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
    backgroundColor: Colors.surfaceTint,
    padding: Spacing.lg,
    gap: Spacing.sm,
  },
  gigTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
    flexWrap: 'wrap',
  },
  gigCategoryPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radii.pill,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
    maxWidth: '55%',
  },
  gigCategoryText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 11.5,
    color: Colors.primary,
  },
  gigPriorityPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radii.pill,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
  },
  gigEmergencyPill: {
    backgroundColor: Colors.dangerBg,
    borderColor: Colors.errorBorder,
  },
  gigPriorityText: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 11.5,
    color: Colors.primaryBright,
  },
  gigEmergencyText: {
    color: Colors.danger,
  },
  gigTitleText: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.h3,
    color: Colors.textPrimary,
  },
  gigDescText: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.caption,
    color: Colors.textSecondary,
    lineHeight: 18,
  },
  gigMetaList: {
    gap: 5,
    marginTop: 2,
  },
  gigMetaRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 7,
  },
  gigMetaText: {
    flex: 1,
    minWidth: 0,
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: 12,
    color: Colors.textPrimary,
  },
  sectionTitle: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.h3,
    color: Colors.textPrimary,
  },
  methodGrid: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  methodBtnCard: {
    flex: 1,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.sm,
    gap: 5,
    alignItems: 'center',
    position: 'relative',
  },
  methodBtnCardActive: {
    borderColor: Colors.primaryBright,
    backgroundColor: Colors.surfaceTint,
  },
  methodInfoCorner: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.secondaryBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  methodIconBox: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  methodIconBoxActive: {
    backgroundColor: Colors.primaryBright,
  },
  methodBtnTitle: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 14,
    color: Colors.textPrimary,
  },
  methodBtnTitleActive: {
    color: Colors.primary,
  },
  methodBtnSub: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: 11.5,
    color: Colors.textSecondary,
  },
  radio: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: Colors.borderInput,
    backgroundColor: Colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioActive: {
    borderColor: Colors.primaryBright,
    backgroundColor: Colors.primaryBright,
  },
  cardListWrap: {
    gap: Spacing.sm,
  },
  savedCardRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    padding: Spacing.md,
    borderRadius: Radii.input,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.background,
  },
  savedCardRowActive: {
    borderColor: Colors.primaryBright,
    backgroundColor: Colors.surfaceTint,
  },
  savedCardText: {
    flex: 1,
    minWidth: 0,
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
  },
  savedCardExp: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.caption,
    color: Colors.textSecondary,
  },
  addCardNavBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    padding: Spacing.md,
    borderRadius: Radii.input,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
    backgroundColor: Colors.surfaceTint,
  },
  addCardPlusCircle: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: Colors.primaryBright,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addCardLink: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.primary,
  },
  errorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: Colors.dangerBg,
    borderWidth: 1,
    borderColor: Colors.errorBorder,
  },
  errorText: {
    flex: 1,
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: Typography.sizes.caption,
    color: Colors.danger,
  },
  cashInstructionsCard: {
    borderRadius: Radii.card,
    borderWidth: 1,
    borderColor: Colors.secondaryBorder,
    backgroundColor: Colors.secondarySoft,
    padding: Spacing.lg,
    gap: Spacing.xs,
  },
  cashHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
    marginBottom: 4,
  },
  cashHeaderLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minWidth: 0,
  },
  cashHeaderTitle: {
    flexShrink: 1,
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.callout,
    color: Colors.secondary,
  },
  infoPillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radii.pill,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.secondaryBorder,
    flexShrink: 0,
  },
  cashInfoPillText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 11.5,
    color: Colors.secondary,
  },
  cashStep: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.caption,
    color: Colors.textSecondary,
    lineHeight: 19,
  },
  promoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  promoInputBox: {
    flex: 1,
    height: 48,
    borderRadius: Radii.input,
    borderWidth: 1.25,
    borderColor: Colors.borderInput,
    backgroundColor: Colors.surface,
    paddingHorizontal: Spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  promoTextInput: {
    flex: 1,
    height: '100%',
    paddingVertical: 0,
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
  },
  promoApplyBtn: {
    height: 48,
    paddingHorizontal: Spacing.lg,
    borderRadius: Radii.pill,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  promoApplyText: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.textInverse,
  },
  promoFeedback: {
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: 12,
    color: Colors.primary,
  },
  activePromosBlock: {
    gap: 8,
    marginTop: 4,
  },
  activePromosLabel: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 12,
    color: Colors.textSecondary,
  },
  promoSliderRow: {
    gap: Spacing.md,
    paddingRight: Spacing.sm,
  },
  uberPromoCard: {
    width: 224,
    borderRadius: 16,
    borderWidth: 1.25,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    padding: Spacing.md,
    gap: 8,
    justifyContent: 'space-between',
  },
  uberPromoCardApplied: {
    borderColor: Colors.successBorder,
    backgroundColor: Colors.successBg,
  },
  uberPromoTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.xs,
  },
  uberPromoBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radii.pill,
    backgroundColor: Colors.surfaceTint,
  },
  uberPromoBadgeApplied: {
    backgroundColor: Colors.success,
  },
  uberPromoBadgeText: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 10.5,
    color: Colors.primary,
  },
  uberPromoBadgeTextApplied: {
    color: Colors.textInverse,
  },
  uberPromoAction: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 12,
    color: Colors.primaryBright,
  },
  uberPromoActionApplied: {
    color: Colors.success,
  },
  uberPromoTitle: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: 13,
    color: Colors.textPrimary,
    lineHeight: 18,
    minHeight: 36,
  },
  uberPromoCodeBar: {
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 7,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  uberPromoCodeText: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 11,
    color: Colors.textSecondary,
    letterSpacing: 0.7,
  },
  invoiceCard: {
    borderRadius: Radii.card,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    padding: Spacing.lg,
    gap: Spacing.sm,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: Spacing.md,
  },
  summaryKey: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.callout,
    color: Colors.textSecondary,
    flexShrink: 0,
  },
  summaryVal: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
    textAlign: 'right',
    flexShrink: 1,
  },
  summaryValWrap: {
    flex: 1,
    minWidth: 0,
    textAlign: 'right',
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
  },
  invoiceDivider: {
    height: 1,
    backgroundColor: Colors.border,
    marginVertical: 4,
  },
  totalLabel: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.body,
    color: Colors.textPrimary,
    flexShrink: 1,
  },
  totalVal: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 20,
    color: Colors.primary,
  },
  secureNote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: 12,
    backgroundColor: Colors.secondarySoft,
  },
  secureText: {
    flex: 1,
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: Typography.sizes.caption,
    color: Colors.secondary,
  },
  glowAuraWrap: {
    width: 120,
    height: 120,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    marginBottom: Spacing.sm,
  },
  glowSvgWrap: {
    position: 'absolute',
    width: 120,
    height: 120,
  },
  successIcon: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: Colors.successBg,
    borderWidth: 2,
    borderColor: Colors.successBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  successTitle: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 25,
    color: Colors.textPrimary,
    textAlign: 'center',
  },
  successSub: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.body,
    color: Colors.textSecondary,
    textAlign: 'center',
    marginTop: Spacing.xs,
    marginBottom: Spacing.xxl,
    lineHeight: 22,
  },
  receiptCard: {
    width: '100%',
    gap: Spacing.md,
    marginBottom: Spacing.xl,
  },
  successActions: {
    width: '100%',
    gap: Spacing.md,
  },
  downloadPdfBtn: {
    height: 50,
    borderRadius: Radii.pill,
    borderWidth: 1.25,
    borderColor: Colors.accentBorder,
    backgroundColor: Colors.surfaceTint,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  downloadPdfBtnDone: {
    borderColor: Colors.successBorder,
    backgroundColor: Colors.successBg,
  },
  downloadPdfText: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: Typography.sizes.body,
    color: Colors.primary,
  },
  pdfFeedbackText: {
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: 12.5,
    color: Colors.secondary,
    textAlign: 'center',
  },
  dragHandle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: Colors.borderInput,
    alignSelf: 'center',
    marginTop: Spacing.sm,
    marginBottom: Spacing.xs,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.md,
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  sheetHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    flex: 1,
    minWidth: 0,
  },
  sheetHeaderIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: Colors.secondarySoft,
    borderWidth: 1,
    borderColor: Colors.secondaryBorder,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  sheetTitle: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.h3,
    color: Colors.textPrimary,
    flexShrink: 1,
  },
  sheetCloseBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  sheetBody: {
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.lg,
    paddingBottom: Spacing.md,
    gap: Spacing.md,
  },
  sheetRuleCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.md,
    padding: Spacing.md,
    borderRadius: 16,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  sheetRuleBadge: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: Colors.surfaceTint,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    marginTop: 1,
  },
  sheetRuleCopy: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  sheetRuleTitle: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
  },
  sheetRuleBody: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.caption,
    color: Colors.textSecondary,
    lineHeight: 19,
  },
  sheetFooterBtn: {
    marginTop: Spacing.xs,
  },
  stickyFooter: {
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    backgroundColor: Colors.background,
  },
});
