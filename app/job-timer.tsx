import { Image } from 'expo-image';
import { randomUUID } from 'expo-crypto';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  ExternalLink,
  MapPin,
  MessageCircle,
  MessageSquare,
  Navigation,
  Phone,
  Timer,
  User as UserIcon,
} from 'lucide-react-native';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useDirectBookingAction, useFocusedBookingQuery } from '@/components/marketplace/useDirectBookings';
import { Button } from '@/components/ui/Button';
import { ConstructionLoader } from '@/components/ui/ConstructionLoader';
import { StatusBanner } from '@/components/ui/StatusBanner';
import { Colors, Radii, Spacing, Typography } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { useLanguage } from '@/context/LanguageContext';
import { actOnBooking, getDirectBooking } from '@/lib/directBookings';
import { formatSriLankaDisplayPhone, openPhoneDialer, openWhatsAppChat } from '@/utils/contactLinks';
import { hapticLight, hapticSuccess } from '@/utils/haptics';
import { formatDurationSummary, openGoogleMapsDirections } from '@/utils/locationCoords';
import { formatLkrMinorUnits } from '@/utils/validation';

function formatElapsedClock(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
}

export default function JobTimerScreen() {
  const { bookingId } = useLocalSearchParams<{ bookingId?: string }>();
  const id = Array.isArray(bookingId) ? bookingId[0] : bookingId;
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { client, profile } = useAuth();
  const { t, language } = useLanguage();

  const read = useCallback(() => {
    if (!id) return Promise.resolve(null);
    return getDirectBooking(client, id);
  }, [client, id]);

  const { data, loading, failed, refreshing, refresh } = useFocusedBookingQuery(read, 10000);
  const { run, pending, feedback } = useDirectBookingAction(id ?? '', refresh);

  const [nowMs, setNowMs] = useState(() => Date.now());
  const [markingDone, setMarkingDone] = useState(false);

  const job = data?.job;
  const worker = profile?.role === 'worker';
  const latestQuote = data?.quotations?.[0];
  const validQuote = latestQuote?.decision === 'declined' ? undefined : latestQuote;

  const startEvent = useMemo(
    () => data?.events.find((e) => e.action === 'start_work'),
    [data?.events]
  );
  const finishEvent = useMemo(
    () => data?.events.find((e) => e.action === 'finish_work'),
    [data?.events]
  );

  const startedAtIso = startEvent?.created_at ?? job?.arrived_at ?? job?.updated_at ?? null;
  const startedAtMs = useMemo(() => {
    if (!startedAtIso) return null;
    const parsed = Date.parse(startedAtIso);
    return Number.isFinite(parsed) ? parsed : null;
  }, [startedAtIso]);

  const isInProgress = job?.status === 'in_progress';

  useEffect(() => {
    if (!isInProgress) return;
    setNowMs(Date.now());
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [isInProgress]);

  const elapsedMs = useMemo(() => {
    if (!startedAtMs) return 0;
    if (!isInProgress && finishEvent?.created_at) {
      const endMs = Date.parse(finishEvent.created_at);
      if (Number.isFinite(endMs)) return Math.max(0, endMs - startedAtMs);
    }
    return Math.max(0, nowMs - startedAtMs);
  }, [finishEvent?.created_at, isInProgress, nowMs, startedAtMs]);

  const estimatedMinutes = validQuote?.duration_minutes ?? null;
  const progressRatio = useMemo(() => {
    if (!estimatedMinutes || estimatedMinutes <= 0) return null;
    return Math.min(1, elapsedMs / (estimatedMinutes * 60_000));
  }, [elapsedMs, estimatedMinutes]);

  const partyName = worker
    ? data?.customer_profile?.full_name || t('directCustomer')
    : data?.worker_profile?.full_name || job?.request_worker_name || '';
  const partyAvatar = worker
    ? data?.customer_profile?.avatar_url
    : data?.worker_profile?.avatar_url;

  const labels = useMemo(() => {
    if (language === 'si') {
      return {
        title: 'සජීවී කාල සටහන',
        elapsed: 'ගත වූ කාලය',
        startedAt: 'ආරම්භ කළ වේලාව',
        estimated: 'ඇස්තමේන්තු කාලය',
        viewDetails: 'සම්පූර්ණ විස්තර බලන්න',
        notInProgress: 'මෙම කාර්යය දැනටමත් අවසන් හෝ ක්‍රියාත්මක නොවේ.',
        reviewCompletion: 'අවසන් සාරාංශය බලන්න',
      };
    }
    if (language === 'ta') {
      return {
        title: 'நேரடி பணி நேரம்',
        elapsed: 'கழிந்த நேரம்',
        startedAt: 'தொடங்கிய நேரம்',
        estimated: 'மதிப்பிடப்பட்ட நேரம்',
        viewDetails: 'முழு விவரங்களைப் பார்க்கவும்',
        notInProgress: 'இந்த பணி ஏற்கனவே முடிந்தது அல்லது செயல்பாட்டில் இல்லை.',
        reviewCompletion: 'நிறைவு சுருக்கத்தைப் பார்க்கவும்',
      };
    }
    return {
      title: 'Live Job Timer',
      elapsed: 'Elapsed Time',
      startedAt: 'Started at',
      estimated: 'Est. duration',
      viewDetails: 'View Full Job Details',
      notInProgress: 'This job is no longer in progress.',
      reviewCompletion: 'View Completion Summary',
    };
  }, [language]);

  const startedTimeDisplay = useMemo(() => {
    if (!startedAtIso) return '—';
    return new Date(startedAtIso).toLocaleTimeString(`${language}-LK`, {
      timeStyle: 'short',
      timeZone: 'Asia/Colombo',
    });
  }, [language, startedAtIso]);

  async function handleMarkAsDone() {
    if (!id || markingDone) return;
    hapticLight();
    setMarkingDone(true);
    try {
      const ok = await run('finish_work', {});
      if (ok) {
        hapticSuccess();
        try {
          await actOnBooking(client, id, randomUUID(), 'send_message', {
            content: t('workerChatWorkDoneMessage'),
          });
        } catch {
          // Non-fatal if chat notification fails after status update
        }
        router.replace({ pathname: '/job-completion', params: { bookingId: id } });
      }
    } finally {
      setMarkingDone(false);
    }
  }

  function goBack() {
    if (router.canGoBack()) {
      router.back();
    } else if (id) {
      router.replace({ pathname: '/booking-detail', params: { requestId: id } });
    } else {
      router.replace(worker ? '/(worker)/jobs' : '/(tabs)/bookings');
    }
  }

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <View style={styles.topBar}>
        <Pressable
          onPress={goBack}
          style={styles.backBtn}
          accessibilityRole="button"
          accessibilityLabel={t('back')}>
          <ArrowLeft size={20} color={Colors.textPrimary} />
        </Pressable>
        <Text numberOfLines={1} style={styles.topTitle}>
          {labels.title}
        </Text>
        <View style={styles.topSpacer} />
      </View>

      {loading ? (
        <View style={styles.center}>
          <ConstructionLoader message={t('loadingText')} />
        </View>
      ) : failed || !job ? (
        <View style={styles.center}>
          <StatusBanner message={t('directReadFailed')} tone="error" />
          <Button label={t('retry')} variant="outline" onPress={() => void refresh(true)} />
        </View>
      ) : (
        <>
          <ScrollView
            style={styles.fill}
            contentContainerStyle={styles.scrollContent}
            refreshControl={
              <RefreshControl refreshing={refreshing} onRefresh={() => void refresh(true)} />
            }
            showsVerticalScrollIndicator={false}>
            {/* LIVE TIMER HERO CARD */}
            <View style={styles.timerCard}>
              <View style={styles.liveBadge}>
                <View
                  style={[
                    styles.liveDot,
                    !isInProgress && { backgroundColor: Colors.textMuted },
                  ]}
                />
                <Text
                  style={[
                    styles.liveBadgeText,
                    !isInProgress && { color: Colors.textSecondary },
                  ]}>
                  {isInProgress
                    ? t('workerFinishSpotlightBadge')
                    : t('completedStatus')}
                </Text>
              </View>

              <Text style={styles.elapsedLabel}>{labels.elapsed}</Text>
              <Text style={styles.timerDigits}>{formatElapsedClock(elapsedMs)}</Text>

              {progressRatio !== null ? (
                <View style={styles.progressWrap}>
                  <View style={styles.progressTrack}>
                    <View
                      style={[
                        styles.progressFill,
                        { width: `${Math.max(4, Math.round(progressRatio * 100))}%` },
                      ]}
                    />
                  </View>
                </View>
              ) : null}

              <View style={styles.timerMetaRow}>
                <View style={styles.timerMetaItem}>
                  <Clock size={14} color={Colors.primary} />
                  <Text style={styles.timerMetaText}>
                    {labels.startedAt}: {startedTimeDisplay}
                  </Text>
                </View>
                {estimatedMinutes ? (
                  <View style={styles.timerMetaItem}>
                    <Timer size={14} color={Colors.secondary} />
                    <Text style={styles.timerMetaText}>
                      {labels.estimated}: {formatDurationSummary(estimatedMinutes)}
                    </Text>
                  </View>
                ) : null}
              </View>
            </View>

            {feedback ? (
              <StatusBanner
                message={t(feedback.message)}
                tone={feedback.error ? 'error' : 'success'}
              />
            ) : null}

            {!isInProgress ? (
              <StatusBanner message={labels.notInProgress} tone="info" />
            ) : null}

            {/* JOB OVERVIEW CARD */}
            <View style={styles.infoCard}>
              <View style={styles.jobTitleRow}>
                <Text style={styles.jobTitle}>{job.title}</Text>
                <Text style={styles.refId}>#{job.id.slice(0, 6).toUpperCase()}</Text>
              </View>

              <View style={styles.locationRow}>
                <MapPin size={14} color={Colors.primary} />
                <Text numberOfLines={2} style={styles.locationText}>
                  {data.address ? `${job.area} · ${data.address}` : job.area}
                </Text>
              </View>

              {validQuote ? (
                <View style={styles.quotePill}>
                  <Text style={styles.quotePillText}>
                    {formatLkrMinorUnits(Math.round(validQuote.total_lkr * 100), `${language}-LK`)}
                  </Text>
                </View>
              ) : null}
            </View>

            {/* CUSTOMER / WORKER CARD */}
            <View style={styles.partyCard}>
              <View style={styles.partyAvatar}>
                {partyAvatar ? (
                  <Image
                    source={{ uri: partyAvatar }}
                    style={styles.partyAvatarImg}
                    contentFit="cover"
                  />
                ) : (
                  <UserIcon size={20} color={Colors.primary} />
                )}
              </View>
              <View style={styles.partyMeta}>
                <Text style={styles.partyLabel}>
                  {worker ? t('customerForLabel') : t('servicedByLabel')}
                </Text>
                <Text numberOfLines={1} style={styles.partyName}>
                  {partyName}
                </Text>
                {worker && data.customer_profile?.phone ? (
                  <Text style={styles.partyPhone}>
                    {formatSriLankaDisplayPhone(data.customer_profile.phone)}
                  </Text>
                ) : null}
              </View>
              <View style={styles.partyActions}>
                <Pressable
                  onPress={() => {
                    hapticLight();
                    router.push({ pathname: '/chat/[id]', params: { id: job.id, direct: '1' } });
                  }}
                  style={styles.partyIconBtn}
                  accessibilityRole="button"
                  accessibilityLabel={t('openChat')}>
                  <MessageSquare size={17} color={Colors.primary} />
                </Pressable>
                <Pressable
                  onPress={() => {
                    hapticLight();
                    void openGoogleMapsDirections(job.area, data.address);
                  }}
                  style={styles.partyIconBtn}
                  accessibilityRole="button"
                  accessibilityLabel={t('openDirectionsMaps')}>
                  <Navigation size={17} color={Colors.primaryBright} />
                </Pressable>
              </View>
            </View>

            {/* QUICK CALL / WHATSAPP FOR WORKER */}
            {worker && data.customer_profile?.phone ? (
              <View style={styles.contactRow}>
                <Pressable
                  onPress={() => {
                    hapticLight();
                    void openPhoneDialer(data.customer_profile?.phone);
                  }}
                  style={({ pressed }) => [styles.callBtn, pressed && { opacity: 0.85 }]}>
                  <Phone size={15} color={Colors.primary} />
                  <Text style={styles.callBtnText}>{t('callCustomerBtn')}</Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    hapticLight();
                    void openWhatsAppChat(
                      data.customer_profile?.phone,
                      `Hi ${partyName}, I'm currently working on your Baas booking (${job.title}).`
                    );
                  }}
                  style={({ pressed }) => [styles.whatsappBtn, pressed && { opacity: 0.85 }]}>
                  <MessageCircle size={15} color={Colors.textInverse} />
                  <Text style={styles.whatsappBtnText}>{t('whatsappCustomerBtn')}</Text>
                </Pressable>
              </View>
            ) : null}
          </ScrollView>

          {/* STICKY BOTTOM BAR */}
          <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, Spacing.md) }]}>
            {worker && isInProgress ? (
              <Button
                label={t('markWorkAsDoneBtn')}
                loading={markingDone || pending === 'finish_work'}
                disabled={Boolean(pending) || markingDone}
                leftIcon={<CheckCircle2 size={18} color={Colors.textInverse} />}
                onPress={() => void handleMarkAsDone()}
              />
            ) : !isInProgress ? (
              <Button
                label={labels.reviewCompletion}
                leftIcon={<CheckCircle2 size={18} color={Colors.textInverse} />}
                onPress={() =>
                  router.replace({ pathname: '/job-completion', params: { bookingId: job.id } })
                }
              />
            ) : null}

            <Button
              label={labels.viewDetails}
              variant="outline"
              rightIcon={<ExternalLink size={15} color={Colors.primary} />}
              onPress={() =>
                router.replace({ pathname: '/booking-detail', params: { requestId: job.id } })
              }
            />
          </View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  fill: { flex: 1 },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.xl,
    gap: Spacing.md,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.surface,
  },
  topTitle: {
    flex: 1,
    textAlign: 'center',
    fontFamily: Typography.fonts.headingBold,
    fontSize: 16,
    color: Colors.textPrimary,
  },
  topSpacer: { width: 40 },
  scrollContent: {
    padding: Spacing.xl,
    gap: Spacing.lg,
    maxWidth: 640,
    width: '100%',
    alignSelf: 'center',
  },
  timerCard: {
    alignItems: 'center',
    paddingVertical: Spacing.xxl,
    paddingHorizontal: Spacing.lg,
    borderRadius: Radii.cardLg,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    gap: Spacing.sm,
  },
  liveBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: Radii.pill,
    backgroundColor: Colors.successBg,
    borderWidth: 1,
    borderColor: Colors.successBorder,
  },
  liveDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: Colors.success,
  },
  liveBadgeText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 11,
    color: Colors.success,
    letterSpacing: 0.5,
  },
  elapsedLabel: {
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: Typography.sizes.caption,
    color: Colors.textSecondary,
    marginTop: Spacing.xs,
  },
  timerDigits: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 44,
    lineHeight: 52,
    color: Colors.textPrimary,
    fontVariant: ['tabular-nums'],
    letterSpacing: 1,
  },
  progressWrap: {
    width: '100%',
    paddingHorizontal: Spacing.md,
    marginTop: Spacing.xs,
  },
  progressTrack: {
    height: 6,
    borderRadius: Radii.pill,
    backgroundColor: Colors.surfaceMuted,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: Radii.pill,
    backgroundColor: Colors.primaryBright,
  },
  timerMetaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: Spacing.md,
    marginTop: Spacing.xs,
  },
  timerMetaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  timerMetaText: {
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: Typography.sizes.caption,
    color: Colors.textSecondary,
  },
  infoCard: {
    padding: Spacing.lg,
    borderRadius: Radii.card,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    gap: Spacing.sm,
  },
  jobTitleRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  jobTitle: {
    flex: 1,
    fontFamily: Typography.fonts.headingBold,
    fontSize: 17,
    color: Colors.textPrimary,
  },
  refId: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 12,
    color: Colors.textMuted,
    marginTop: 2,
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  locationText: {
    flex: 1,
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.callout,
    color: Colors.textSecondary,
  },
  quotePill: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radii.pill,
    backgroundColor: Colors.successBg,
  },
  quotePillText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 12.5,
    color: Colors.success,
  },
  partyCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    padding: Spacing.md,
    borderRadius: Radii.card,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  partyAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.surfaceTint,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  partyAvatarImg: { width: '100%', height: '100%' },
  partyMeta: { flex: 1, minWidth: 0, gap: 2 },
  partyLabel: {
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: 11,
    color: Colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  partyName: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: 15,
    color: Colors.textPrimary,
  },
  partyPhone: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: 12.5,
    color: Colors.textSecondary,
  },
  partyActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  partyIconBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  contactRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  callBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingVertical: 11,
    borderRadius: Radii.input,
    backgroundColor: Colors.surfaceTint,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
  },
  callBtnText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.primary,
  },
  whatsappBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingVertical: 11,
    borderRadius: Radii.input,
    backgroundColor: Colors.success,
  },
  whatsappBtnText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.textInverse,
  },
  footer: {
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    backgroundColor: Colors.background,
    gap: Spacing.sm,
  },
});
