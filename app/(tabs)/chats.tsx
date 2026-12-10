import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { markUnreadNotificationsByFilter } from '@/components/home/NotificationsSheet';
import { DirectBookingList } from '@/components/marketplace/DirectBookingList';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import { Image } from 'expo-image';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import {
  BadgeCheck,
  Calendar,
  Check,
  ChevronRight,
  Clock,
  CreditCard,
  Download,
  ExternalLink,
  FileText,
  MapPin,
  MessageSquare,
  Search,
  Tag,
  X,
} from 'lucide-react-native';
import { BottomSheetModal } from '@/components/ui/BottomSheetModal';
import { getCategoryLabel } from '@/constants/translations';
import { Colors, Radii, Spacing, Typography } from '@/constants/theme';
import {
  type ChatThreadItem,
  type CustomerJobItem,
  useAppState,
} from '@/context/AppStateContext';
import { useAuth } from '@/context/AuthContext';
import { useLanguage } from '@/context/LanguageContext';
import { hapticLight, hapticSuccess } from '@/utils/haptics';
import { generateAndSharePdf } from '@/utils/pdfGenerator';
import { formatLkr } from '@/utils/validation';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

function HappeningNowCard({
  thread,
  job,
  estTotal,
  isPaid,
  isCarousel,
  cardWidth,
  eyebrowLabel,
  inProgressLabel,
  paidLiveLabel,
  gigAndInvoiceLabel,
  onPress,
}: {
  thread: ChatThreadItem;
  job?: CustomerJobItem;
  estTotal: number;
  isPaid: boolean;
  isCarousel: boolean;
  cardWidth: number;
  index: number;
  eyebrowLabel: string;
  inProgressLabel: string;
  paidLiveLabel: string;
  gigAndInvoiceLabel: string;
  onPress: () => void;
}) {
  const scale = useSharedValue(1);
  const beacon = useSharedValue(0);

  useEffect(() => {
    beacon.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 1000, easing: Easing.inOut(Easing.ease) }),
        withTiming(0, { duration: 1000, easing: Easing.inOut(Easing.ease) })
      ),
      -1,
      false
    );
  }, [beacon]);

  const cardPressStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const beaconRingStyle = useAnimatedStyle(() => ({
    transform: [{ scale: 1 + beacon.value * 0.55 }],
    opacity: 0.45 - beacon.value * 0.4,
  }));

  return (
    <AnimatedPressable
      onPress={() => {
        hapticLight();
        onPress();
      }}
      onPressIn={() => {
        scale.value = withTiming(0.985, { duration: 70 });
      }}
      onPressOut={() => {
        scale.value = withTiming(1, { duration: 90 });
      }}
      style={[
        styles.liveCard,
        isCarousel && { width: cardWidth, marginBottom: 0 },
        cardPressStyle,
      ]}>
      <View style={styles.liveHeaderStrip}>
        <View style={styles.liveEyebrowRow}>
          <View style={styles.liveBeaconSlot}>
            <Animated.View style={[styles.liveBeaconRing, beaconRingStyle]} />
            <View style={styles.liveBeaconCore} />
          </View>
          <Text numberOfLines={1} style={styles.liveEyebrow}>
            {eyebrowLabel}
          </Text>
        </View>

        <View style={styles.liveHeaderRight}>
          <View style={[styles.inProgressPill, isPaid && styles.paidPill]}>
            <Text numberOfLines={1} style={styles.inProgressText}>
              {isPaid ? paidLiveLabel : inProgressLabel}
            </Text>
          </View>
        </View>
      </View>

      <View style={styles.liveCardBody}>
        <View style={styles.liveWorkerRow}>
          <View style={styles.liveAvatarWrap}>
            <Image
              source={{ uri: thread.workerAvatar }}
              style={styles.liveAvatar}
              contentFit="cover"
              cachePolicy="memory-disk"
              transition={0}
            />
            <View style={styles.liveOnlineBadge} />
          </View>

          <View style={styles.liveWorkerMeta}>
            <Text numberOfLines={1} style={styles.liveName}>
              {job?.title ?? thread.workerName}
            </Text>
            <View style={styles.liveWorkerSubRow}>
              <Text numberOfLines={1} style={styles.liveRole}>
                {thread.workerName} • {thread.workerRole}
              </Text>
              <BadgeCheck size={13} color={Colors.primaryBright} style={styles.liveVerifiedIcon} />
            </View>
          </View>

          <View style={styles.livePriceBadge}>
            <Text numberOfLines={1} style={styles.livePriceText}>
              {formatLkr(estTotal)}
            </Text>
          </View>
        </View>

        <View style={styles.etaBox}>
          <Clock size={14} color={Colors.success} style={styles.etaIcon} />
          <Text numberOfLines={1} style={styles.etaText}>
            {thread.etaText}
          </Text>
          <View style={styles.liveInvoiceHint}>
            <FileText size={12} color={Colors.primary} style={styles.etaIcon} />
            <Text numberOfLines={1} style={styles.liveInvoiceHintText}>
              {gigAndInvoiceLabel}
            </Text>
            <ChevronRight size={13} color={Colors.primary} style={styles.etaIcon} />
          </View>
        </View>
      </View>
    </AnimatedPressable>
  );
}

export default function ChatsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const { language, t } = useLanguage();
  const { client } = useAuth();
  const { threads, jobs } = useAppState();

  const [segment, setSegment] = useState<'all' | 'active' | 'completed'>('all');
  const [query, setQuery] = useState('');
  const [selectedLiveThread, setSelectedLiveThread] = useState<ChatThreadItem | null>(null);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [pdfDone, setPdfDone] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      void markUnreadNotificationsByFilter(client, {
        kinds: ['message_received'],
      });
      return () => {
        setQuery('');
        setSelectedLiveThread(null);
      };
    }, [client])
  );

  const visibleThreads = useMemo(() => {
    const q = query.trim().toLowerCase();
    return threads.filter((item) => {
      if (segment !== 'all' && item.status !== segment) return false;
      if (!q) return true;
      return (
        item.workerName.toLowerCase().includes(q) ||
        item.lastMessage.toLowerCase().includes(q) ||
        item.workerRole.toLowerCase().includes(q)
      );
    });
  }, [query, segment, threads]);

  const liveThreads = useMemo(
    () => threads.filter((item) => item.status === 'active' && Boolean(item.etaText)),
    [threads]
  );

  const selectedJob: CustomerJobItem | null = useMemo(() => {
    if (!selectedLiveThread) return null;
    return (
      jobs.find((j) => j.id === selectedLiveThread.jobId) ??
      jobs.find((j) => j.workerId === selectedLiveThread.workerId && j.status !== 'completed') ??
      null
    );
  }, [jobs, selectedLiveThread]);

  const selectedInvoice = useMemo(() => {
    if (!selectedLiveThread) return null;
    const approvalCard = [...selectedLiveThread.messages]
      .reverse()
      .find((m) => m.type === 'approval_card' && m.approval)?.approval;

    const baseLabor = selectedJob
      ? selectedJob.hourlyRateLkr * selectedJob.estimatedHours
      : approvalCard?.baseRateLkr ?? 2000;
    const estimatedHours = selectedJob?.estimatedHours ?? approvalCard?.estimatedHours ?? 1;
    const hourlyRate = selectedJob?.hourlyRateLkr ?? Math.round(baseLabor / Math.max(1, estimatedHours));
    const lineItems =
      approvalCard?.items && approvalCard.items.length > 0
        ? approvalCard.items
        : selectedJob && selectedJob.upfrontMaterialLkr > 0
          ? [{ name: 'Approved Materials', priceLkr: selectedJob.upfrontMaterialLkr }]
          : [];
    const materialsTotal = lineItems.reduce((sum, item) => sum + item.priceLkr, 0);
    const boost = selectedJob?.priorityBoostLkr ?? 0;
    const subtotal = baseLabor + materialsTotal + boost;
    const tax = Math.round(subtotal * 0.05);
    const total = subtotal + tax;
    const isPaid =
      selectedJob?.paymentStatus === 'paid' || selectedJob?.paymentStatus === 'cash_deposited';

    return {
      invoiceId: `INV-${(selectedJob?.id ?? selectedLiveThread.jobId).slice(-6).toUpperCase()}`,
      baseLabor,
      estimatedHours,
      hourlyRate,
      lineItems,
      materialsTotal,
      boost,
      tax,
      total,
      isPaid,
      paymentLabel:
        selectedJob?.paymentStatus === 'paid'
          ? t('paidViaCard')
          : selectedJob?.paymentStatus === 'cash_deposited'
            ? t('cashSettlement')
            : t('paymentPending'),
    };
  }, [selectedJob, selectedLiveThread, t]);

  const openFullScreenChat = (threadId: string) => {
    setSelectedLiveThread(null);
    router.push({
      pathname: '/chat/[id]',
      params: { id: threadId },
    });
  };

  const handleShareLiveInvoice = async () => {
    if (!selectedLiveThread || !selectedInvoice) return;
    setPdfError(null);
    setDownloadingPdf(true);
    try {
      const lineItems = [
        {
          label: `Base Labor (${selectedInvoice.estimatedHours} hr × ${formatLkr(selectedInvoice.hourlyRate)}/hr)`,
          amountLkr: selectedInvoice.baseLabor,
        },
        ...selectedInvoice.lineItems.map((it) => ({ label: it.name, amountLkr: it.priceLkr })),
        ...(selectedInvoice.boost > 0
          ? [{ label: 'Priority Dispatch Boost', amountLkr: selectedInvoice.boost }]
          : []),
        { label: 'Tax & Service Levy (5%)', amountLkr: selectedInvoice.tax },
      ];
      const result = await generateAndSharePdf({
        kind: 'invoice',
        documentId: selectedInvoice.invoiceId,
        title: selectedJob?.title ?? `${selectedLiveThread.workerRole} Visit`,
        categoryName: selectedJob?.categoryName ?? selectedLiveThread.workerRole,
        workerName: selectedLiveThread.workerName,
        workerRole: selectedLiveThread.workerRole,
        address: selectedJob?.address,
        scheduledLabel: selectedJob
          ? `${selectedJob.scheduledDateLabel} • ${selectedJob.scheduledTimeLabel}`
          : 'Today',
        paymentMethodLabel:
          selectedJob?.paymentMethod === 'stripe'
            ? 'Card (Stripe)'
            : selectedJob?.paymentMethod === 'cash'
              ? 'Cash'
              : 'Pending Selection',
        paymentStatusLabel: selectedInvoice.isPaid ? 'PAID' : 'DUE',
        lineItems,
        totalLkr: selectedInvoice.total,
        notes: selectedJob?.description,
      });
      if (result.error) {
        setPdfError(result.error);
      } else {
        setPdfDone(true);
        hapticSuccess();
      }
    } finally {
      setDownloadingPdf(false);
    }
  };

  const renderLiveCard = (thread: ChatThreadItem, isCarousel: boolean, index: number) => {
    const job = jobs.find((j) => j.id === thread.jobId);
    const approvalCard = [...thread.messages]
      .reverse()
      .find((m) => m.type === 'approval_card' && m.approval)?.approval;
    const baseSubtotal = job
      ? job.hourlyRateLkr * job.estimatedHours + job.upfrontMaterialLkr + job.priorityBoostLkr
      : approvalCard?.totalEstimateLkr ?? 2500;
    const estTotal = baseSubtotal + Math.round(baseSubtotal * 0.05);
    const isPaid = job?.paymentStatus === 'paid' || job?.paymentStatus === 'cash_deposited';

    return (
      <HappeningNowCard
        key={thread.id}
        thread={thread}
        job={job}
        estTotal={estTotal}
        isPaid={isPaid}
        isCarousel={isCarousel}
        cardWidth={Math.min(316, windowWidth - 64)}
        index={index}
        eyebrowLabel={t('happeningNow')}
        inProgressLabel={t('inProgress')}
        paidLiveLabel={t('paidLiveBadge')}
        gigAndInvoiceLabel={t('gigAndInvoiceHint')}
        onPress={() => {
          setPdfError(null);
          setPdfDone(false);
          setSelectedLiveThread(thread);
        }}
      />
    );
  };

  return (
    <View style={[styles.safeArea, { paddingTop: insets.top }]}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 108 }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}>
        <View style={styles.headerRow}>
          <Text style={styles.heading}>{t('chatsTitle')}</Text>
        </View>

        <View style={styles.searchPillBar}>
          <Search size={17} color={Colors.textMuted} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder={t('searchConversationsPlaceholder')}
            placeholderTextColor={Colors.textMuted}
            cursorColor={Colors.primaryBright}
            selectionColor="rgba(37, 99, 235, 0.22)"
            returnKeyType="search"
            style={styles.searchInput}
          />
          {query.length > 0 ? (
            <Pressable onPress={() => setQuery('')} hitSlop={8}>
              <X size={16} color={Colors.textSecondary} />
            </Pressable>
          ) : null}
        </View>

        <View style={styles.filterPillsRow}>
          {(['all', 'active', 'completed'] as const).map((key) => {
            const activePill = segment === key;
            const label =
              key === 'all'
                ? t('chatsAllFilter')
                : key === 'active'
                  ? t('activeTab')
                  : t('completedTab');
            return (
              <Pressable
                key={key}
                onPress={() => {
                  hapticLight();
                  setSegment(key);
                }}
                style={[styles.inboxFilterPill, activePill && styles.inboxFilterPillActive]}>
                <Text style={[styles.inboxFilterText, activePill && styles.inboxFilterTextActive]}>
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {segment !== 'completed' && liveThreads.length > 0 ? (
          liveThreads.length > 1 ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.liveCarousel}
              style={styles.liveCarouselWrap}>
              {liveThreads.map((lt, idx) => renderLiveCard(lt, true, idx))}
            </ScrollView>
          ) : (
            renderLiveCard(liveThreads[0], false, 0)
          )
        ) : null}

        <DirectBookingList
          list={segment === 'completed' ? 'completed' : segment === 'active' ? 'active' : 'all'}
          chat
          showEmpty={visibleThreads.length === 0}
          search={query}
        />

        {visibleThreads.length > 0 ? (
          <View style={styles.threadListFlat}>
            {visibleThreads.map((thread) => (
              <Pressable
                key={thread.id}
                onPress={() => {
                  hapticLight();
                  openFullScreenChat(thread.id);
                }}
                style={({ pressed }) => [
                  styles.threadRowFlat,
                  pressed && styles.threadRowPressed,
                ]}>
                <View style={styles.threadAvatarWrap}>
                  <Text style={styles.threadAvatarInitials}>
                    {thread.workerName.slice(0, 2).toUpperCase()}
                  </Text>
                  <Image
                    source={{ uri: thread.workerAvatar }}
                    style={styles.threadAvatar}
                    contentFit="cover"
                    cachePolicy="memory-disk"
                    transition={0}
                  />
                </View>
                <View style={styles.threadMeta}>
                  <View style={styles.threadTopLine}>
                    <Text numberOfLines={1} style={styles.threadName}>
                      {thread.workerName}
                    </Text>
                    <Text style={styles.threadTime}>{thread.lastTime}</Text>
                  </View>
                  <Text numberOfLines={1} style={styles.threadRoleLine}>
                    {thread.workerRole}
                  </Text>
                  <View style={styles.threadBottomLine}>
                    <Text numberOfLines={1} style={styles.threadPreview}>
                      {thread.lastMessage}
                    </Text>
                    {thread.unread > 0 ? (
                      <View style={styles.unreadBadge}>
                        <Text style={styles.unreadText}>{thread.unread}</Text>
                      </View>
                    ) : null}
                  </View>
                </View>
              </Pressable>
            ))}
          </View>
        ) : null}
      </ScrollView>

      {/* Happening Right Now: Live Gig & Invoice Sheet */}
      <BottomSheetModal
        visible={selectedLiveThread !== null}
        onClose={() => {
          setPdfError(null);
          setSelectedLiveThread(null);
        }}
        sheetStyle={styles.sheetInner}>
        <View style={styles.modalHeader}>
          <View style={styles.modalTitleRow}>
            <View style={styles.liveDotLg} />
            <Text style={styles.modalTitle}>{t('liveGigInvoice')}</Text>
          </View>
          <Pressable
            onPress={() => {
              setPdfError(null);
              setSelectedLiveThread(null);
            }}
            style={styles.modalClose}
            hitSlop={8}>
            <X size={18} color={Colors.textPrimary} />
          </Pressable>
        </View>

        {selectedLiveThread && selectedInvoice ? (
          <>
            <ScrollView
              showsVerticalScrollIndicator={false}
              style={styles.sheetScrollContainer}
              contentContainerStyle={styles.sheetScroll}>
              {/* Live Status & ETA Banner */}
              <View style={styles.liveBanner}>
                <View style={styles.liveBannerLeft}>
                  <Clock size={15} color={Colors.primary} />
                  <Text style={styles.liveBannerText}>
                    {selectedLiveThread.etaText}
                  </Text>
                </View>
                <View
                  style={[
                    styles.statusChip,
                    selectedInvoice.isPaid && styles.statusChipPaid,
                  ]}>
                  <Text
                    style={[
                      styles.statusChipText,
                      selectedInvoice.isPaid && styles.statusChipTextPaid,
                    ]}>
                    {selectedInvoice.paymentLabel}
                  </Text>
                </View>
              </View>

              {/* Assigned Pro Row */}
              <Pressable
                onPress={() => {
                  const workerId = selectedLiveThread.workerId;
                  setSelectedLiveThread(null);
                  router.push({ pathname: '/worker/[id]', params: { id: workerId } });
                }}
                style={styles.workerSheetCard}>
                <Image
                  source={{ uri: selectedLiveThread.workerAvatar }}
                  style={styles.workerSheetAvatar}
                  contentFit="cover"
                />
                <View style={styles.workerSheetMeta}>
                  <View style={styles.workerSheetNameRow}>
                    <Text numberOfLines={1} style={styles.workerSheetName}>
                      {selectedLiveThread.workerName}
                    </Text>
                    <BadgeCheck size={15} color={Colors.primaryBright} />
                  </View>
                  <Text numberOfLines={1} style={styles.workerSheetRole}>
                    {selectedLiveThread.workerRole}
                  </Text>
                </View>
                <View style={styles.profileLinkChip}>
                  <Text style={styles.profileLinkText}>{t('profileShort')}</Text>
                  <ChevronRight size={13} color={Colors.primary} />
                </View>
              </Pressable>

              {/* Gig Details Card */}
              <View style={styles.detailCard}>
                <Text style={styles.detailSectionEyebrow}>{t('gigDetailsEyebrow')}</Text>
                <Text style={styles.detailTitle}>
                  {selectedJob?.title ?? `${selectedLiveThread.workerRole}`}
                </Text>
                {selectedJob?.description ? (
                  <Text style={styles.detailDesc}>{selectedJob.description}</Text>
                ) : null}

                <View style={styles.detailChipsRow}>
                  <View style={styles.detailChip}>
                    <Tag size={12} color={Colors.primary} />
                    <Text style={styles.detailChipText}>
                      {getCategoryLabel(
                        (selectedJob?.categoryName ?? selectedLiveThread.workerRole)
                          .toLowerCase()
                          .replace(/\s+/g, '-'),
                        selectedJob?.categoryName ?? selectedLiveThread.workerRole,
                        language
                      )}
                    </Text>
                  </View>
                  <View style={styles.detailChip}>
                    <Calendar size={12} color={Colors.primary} />
                    <Text style={styles.detailChipText}>
                      {selectedJob
                        ? `${selectedJob.scheduledDateLabel} • ${selectedJob.scheduledTimeLabel}`
                        : t('todayUpper')}
                    </Text>
                  </View>
                </View>

                {selectedJob?.address ? (
                  <View style={styles.detailAddressRow}>
                    <MapPin size={14} color={Colors.textSecondary} />
                    <Text style={styles.detailAddressText}>
                      {selectedJob.address}
                    </Text>
                  </View>
                ) : null}
              </View>

              {/* Itemized Invoice Breakdown */}
              <View style={styles.invoiceCard}>
                <View style={styles.invoiceHeaderRow}>
                  <Text style={styles.detailSectionEyebrow}>{t('itemizedInvoiceEyebrow')}</Text>
                  <Text style={styles.invoiceIdText}>{selectedInvoice.invoiceId}</Text>
                </View>

                <View style={styles.invRow}>
                  <Text style={styles.invKey}>
                    {t('baseRateLabel')} ({selectedInvoice.estimatedHours} {t('hrsUnit')} ×{' '}
                    {formatLkr(selectedInvoice.hourlyRate)})
                  </Text>
                  <Text style={styles.invVal}>
                    {formatLkr(selectedInvoice.baseLabor)}
                  </Text>
                </View>

                {selectedInvoice.lineItems.map((item) => (
                  <View key={item.name} style={styles.invRow}>
                    <Text style={styles.invKey}>{item.name}</Text>
                    <Text style={styles.invVal}>{formatLkr(item.priceLkr)}</Text>
                  </View>
                ))}

                {selectedInvoice.boost > 0 ? (
                  <View style={styles.invRow}>
                    <Text style={styles.invKey}>{t('priorityBoostLabel')}</Text>
                    <Text style={styles.invVal}>
                      {formatLkr(selectedInvoice.boost)}
                    </Text>
                  </View>
                ) : null}

                <View style={styles.invRow}>
                  <Text style={styles.invKey}>{t('taxLevy5Label')}</Text>
                  <Text style={styles.invVal}>{formatLkr(selectedInvoice.tax)}</Text>
                </View>

                <View style={styles.invDivider} />

                <View style={styles.invRow}>
                  <Text style={styles.invTotalKey}>
                    {selectedInvoice.isPaid ? t('totalSettledLabel') : t('totalDueLabel')}
                  </Text>
                  <Text style={styles.invTotalVal}>
                    {formatLkr(selectedInvoice.total)}
                  </Text>
                </View>
              </View>
            </ScrollView>

            {pdfError ? <Text style={styles.pdfErrorText}>{pdfError}</Text> : null}

            <View style={styles.sheetActionsRow}>
              {!selectedInvoice.isPaid && selectedJob ? (
                <Pressable
                  onPress={() => {
                    const targetJobId = selectedJob.id;
                    setSelectedLiveThread(null);
                    router.push({
                      pathname: '/checkout',
                      params: { jobId: targetJobId },
                    });
                  }}
                  style={styles.sheetOutlineBtn}>
                  <CreditCard size={16} color={Colors.primary} />
                  <Text numberOfLines={2} style={styles.sheetOutlineBtnText}>
                    {t('payNowBtn')}
                  </Text>
                </Pressable>
              ) : (
                <Pressable
                  onPress={() => void handleShareLiveInvoice()}
                  disabled={downloadingPdf}
                  style={[
                    styles.sheetOutlineBtn,
                    pdfDone && styles.sheetDoneBtn,
                    downloadingPdf && { opacity: 0.65 },
                  ]}>
                  {downloadingPdf ? (
                    <ActivityIndicator size="small" color={Colors.primary} />
                  ) : pdfDone ? (
                    <Check size={16} color={Colors.success} strokeWidth={2.5} />
                  ) : (
                    <Download size={16} color={Colors.primary} />
                  )}
                  <Text
                    numberOfLines={2}
                    style={[styles.sheetOutlineBtnText, pdfDone && { color: Colors.success }]}>
                    {downloadingPdf
                      ? t('creatingPdfFull')
                      : pdfDone
                        ? t('doneLabel')
                        : t('downloadPdfBtn')}
                  </Text>
                </Pressable>
              )}

              <Pressable
                onPress={() => {
                  hapticLight();
                  openFullScreenChat(selectedLiveThread.id);
                }}
                style={styles.sheetPrimaryBtn}>
                <MessageSquare size={16} color={Colors.textInverse} />
                <Text numberOfLines={2} style={styles.sheetPrimaryBtnText}>{t('openChat')}</Text>
              </Pressable>
            </View>
            {selectedJob ? (
              <Pressable
                onPress={() => {
                  hapticLight();
                  setSelectedLiveThread(null);
                  router.push('/(tabs)/bookings');
                }}
                style={styles.fullDetailLinkBtn}>
                <ExternalLink size={14} color={Colors.primary} />
                <Text style={styles.fullDetailLinkText}>{t('viewFullBookingDetails')}</Text>
              </Pressable>
            ) : null}
          </>
        ) : null}
      </BottomSheetModal>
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
    paddingTop: Spacing.md,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.md,
  },
  heading: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 30,
    color: Colors.textPrimary,
    letterSpacing: -0.7,
  },
  searchPillBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    height: 44,
    borderRadius: Radii.pill,
    backgroundColor: Colors.surfaceMuted,
    paddingHorizontal: Spacing.md,
    marginBottom: Spacing.md,
  },
  filterPillsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    marginBottom: Spacing.md,
  },
  inboxFilterPill: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: Radii.pill,
    backgroundColor: Colors.surfaceMuted,
  },
  inboxFilterPillActive: {
    backgroundColor: Colors.primary,
  },
  inboxFilterText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 12.5,
    color: Colors.textSecondary,
  },
  inboxFilterTextActive: {
    color: Colors.textInverse,
  },
  threadListFlat: {
    marginHorizontal: -Spacing.xl,
  },
  threadRowFlat: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingHorizontal: Spacing.xl,
    paddingVertical: 14,
    backgroundColor: Colors.background,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.border,
  },
  threadRoleLine: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 12,
    color: Colors.primary,
    marginBottom: 1,
  },
  searchBtn: {
    width: 40,
    height: 40,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchBtnHidden: {
    opacity: 0,
  },
  searchRowOuter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    marginBottom: Spacing.lg,
  },
  searchInputWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    height: 44,
    borderRadius: Radii.pill,
    borderWidth: 1.25,
    borderColor: Colors.borderInput,
    backgroundColor: Colors.surface,
    paddingHorizontal: Spacing.md,
  },
  searchInput: {
    flex: 1,
    height: '100%',
    paddingVertical: 0,
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
    textAlignVertical: 'center',
  },
  cancelSearchText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.primary,
  },
  segmentWrap: {
    marginBottom: Spacing.xl,
  },
  liveCarouselWrap: {
    marginHorizontal: -Spacing.xl,
    marginBottom: Spacing.xxl,
  },
  liveCarousel: {
    paddingHorizontal: Spacing.xl,
    gap: Spacing.md,
  },
  liveCard: {
    borderRadius: Radii.cardLg,
    borderWidth: 1.25,
    borderColor: Colors.accentBorder,
    backgroundColor: Colors.background,
    overflow: 'hidden',
    marginBottom: Spacing.xxl,
    shadowColor: '#1E40AF',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 14,
    elevation: 4,
  },
  liveHeaderStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm + 2,
    backgroundColor: Colors.surfaceTint,
    borderBottomWidth: 1,
    borderBottomColor: Colors.accentBorder,
  },
  liveEyebrowRow: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  liveBeaconSlot: {
    width: 14,
    height: 14,
    flexShrink: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  liveBeaconRing: {
    position: 'absolute',
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: Colors.success,
  },
  liveBeaconCore: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: Colors.success,
  },
  liveEyebrow: {
    flexShrink: 1,
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 11,
    letterSpacing: 0.7,
    color: Colors.primary,
  },
  liveHeaderRight: {
    flexShrink: 0,
    maxWidth: '48%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  inProgressPill: {
    flexShrink: 1,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radii.pill,
    backgroundColor: Colors.primaryBright,
  },
  paidPill: {
    backgroundColor: Colors.success,
  },
  inProgressText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 10,
    color: Colors.textInverse,
    letterSpacing: 0.5,
  },
  liveCardBody: {
    padding: Spacing.lg,
    gap: Spacing.md,
  },
  liveWorkerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  liveAvatarWrap: {
    position: 'relative',
    flexShrink: 0,
  },
  liveAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: Colors.surfaceTint,
    borderWidth: 1.5,
    borderColor: Colors.accentBorder,
  },
  liveOnlineBadge: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 13,
    height: 13,
    borderRadius: 7,
    backgroundColor: Colors.success,
    borderWidth: 2,
    borderColor: Colors.background,
  },
  liveWorkerMeta: {
    flex: 1,
    minWidth: 0,
  },
  liveName: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.body,
    color: Colors.textPrimary,
  },
  liveWorkerSubRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
  },
  liveRole: {
    flexShrink: 1,
    minWidth: 0,
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.caption,
    color: Colors.textSecondary,
  },
  liveVerifiedIcon: {
    flexShrink: 0,
  },
  livePriceBadge: {
    flexShrink: 0,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radii.pill,
    backgroundColor: Colors.surfaceTint,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
  },
  livePriceText: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 12,
    color: Colors.primary,
  },
  etaBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
    paddingVertical: 10,
    borderRadius: Radii.input,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  etaIcon: {
    flexShrink: 0,
  },
  etaText: {
    flex: 1,
    minWidth: 0,
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
  },
  liveInvoiceHint: {
    flexShrink: 0,
    maxWidth: '54%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: Radii.pill,
    backgroundColor: Colors.surfaceTint,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
  },
  liveInvoiceHintText: {
    flexShrink: 1,
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 11,
    color: Colors.primary,
  },
  sectionTitle: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.h3,
    color: Colors.textPrimary,
    marginBottom: Spacing.md,
  },
  threadList: {
    gap: Spacing.xs,
  },
  threadRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.sm,
    borderRadius: Radii.card,
  },
  threadRowPressed: {
    backgroundColor: Colors.surface,
  },
  threadAvatarWrap: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: Colors.surfaceTint,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  threadAvatarInitials: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 16,
    color: Colors.primary,
  },
  threadAvatar: {
    ...StyleSheet.absoluteFillObject,
  },
  threadMeta: {
    flex: 1,
    gap: 4,
  },
  threadTopLine: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  threadName: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: Typography.sizes.body,
    color: Colors.textPrimary,
  },
  threadTime: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: 12,
    color: Colors.textMuted,
  },
  threadBottomLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  threadPreview: {
    flex: 1,
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.callout,
    color: Colors.textSecondary,
  },
  unreadBadge: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: Colors.primaryBright,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  unreadText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 11,
    color: Colors.textInverse,
  },
  sheetInner: {
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.xl,
    gap: Spacing.md,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  modalTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  liveDotLg: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: Colors.success,
  },
  modalTitle: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.h3,
    color: Colors.textPrimary,
  },
  modalClose: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetScrollContainer: {
    maxHeight: 430,
  },
  sheetScroll: {
    gap: Spacing.md,
    paddingBottom: Spacing.sm,
  },
  liveBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.md,
    borderRadius: Radii.card,
    backgroundColor: Colors.surfaceTint,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
  },
  liveBannerLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  liveBannerText: {
    flex: 1,
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.primary,
  },
  statusChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radii.pill,
    backgroundColor: Colors.warningBg,
    borderWidth: 1,
    borderColor: Colors.warningBorder,
  },
  statusChipPaid: {
    backgroundColor: Colors.successBg,
    borderColor: Colors.successBorder,
  },
  statusChipText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 11,
    color: Colors.amber,
  },
  statusChipTextPaid: {
    color: Colors.success,
  },
  workerSheetCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    padding: Spacing.md,
    borderRadius: Radii.card,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  workerSheetAvatar: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: Colors.surfaceTint,
  },
  workerSheetMeta: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  workerSheetNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  workerSheetName: {
    flexShrink: 1,
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: Typography.sizes.body,
    color: Colors.textPrimary,
  },
  workerSheetRole: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.caption,
    color: Colors.textSecondary,
  },
  profileLinkChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radii.pill,
    backgroundColor: Colors.surfaceTint,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
  },
  profileLinkText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 11.5,
    color: Colors.primary,
  },
  detailCard: {
    padding: Spacing.lg,
    borderRadius: Radii.card,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.background,
    gap: Spacing.sm,
  },
  detailSectionEyebrow: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 11,
    letterSpacing: 0.6,
    color: Colors.textMuted,
  },
  detailTitle: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.body,
    color: Colors.textPrimary,
  },
  detailDesc: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.caption,
    color: Colors.textSecondary,
    lineHeight: 19,
  },
  detailChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
    marginTop: 2,
  },
  detailChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radii.pill,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  detailChipText: {
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: 12,
    color: Colors.textPrimary,
  },
  detailAddressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingTop: Spacing.xs,
  },
  detailAddressText: {
    flex: 1,
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.caption,
    color: Colors.textSecondary,
  },
  invoiceCard: {
    padding: Spacing.lg,
    borderRadius: Radii.card,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    gap: Spacing.sm,
  },
  invoiceHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 2,
  },
  invoiceIdText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 12,
    color: Colors.primary,
  },
  invRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: Spacing.md,
  },
  invKey: {
    flex: 1,
    minWidth: 0,
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.callout,
    color: Colors.textSecondary,
  },
  invVal: {
    flexShrink: 0,
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
    textAlign: 'right',
  },
  pdfErrorText: {
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: Typography.sizes.caption,
    color: Colors.danger,
    textAlign: 'center',
  },
  invDivider: {
    height: 1,
    backgroundColor: Colors.border,
    marginVertical: 4,
  },
  invTotalKey: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.body,
    color: Colors.textPrimary,
  },
  invTotalVal: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 18,
    color: Colors.primary,
  },
  sheetActionsRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: Spacing.sm,
    paddingTop: Spacing.xs,
  },
  sheetOutlineBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 46,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 10,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
    backgroundColor: Colors.surfaceTint,
  },
  sheetDoneBtn: {
    borderColor: Colors.successBorder,
    backgroundColor: Colors.successBg,
  },
  fullDetailLinkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
  },
  fullDetailLinkText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 13,
    color: Colors.primary,
  },
  sheetOutlineBtnText: {
    flexShrink: 1,
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.primary,
    textAlign: 'center',
  },
  sheetPrimaryBtn: {
    flex: 1.1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 46,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 10,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Colors.primaryBright,
    backgroundColor: Colors.primaryBright,
  },
  sheetPrimaryBtnText: {
    flexShrink: 1,
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.textInverse,
    textAlign: 'center',
  },
});
