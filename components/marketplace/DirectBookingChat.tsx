import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { randomUUID } from 'expo-crypto';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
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
import {
  ArrowLeft,
  BadgeCheck,
  Briefcase,
  Calendar,
  CalendarClock,
  Camera,
  Check,
  CheckCheck,
  CheckCircle2,
  ChevronRight,
  Clock3,
  FileText,
  Flag,
  HelpCircle,
  Info,
  Languages,
  Lock,
  MapPin,
  MessageCircle,
  Phone,
  RotateCcw,
  Send,
  ShieldCheck,
  Sparkles,
  Star,
  User as UserIcon,
  Wallet,
  Wrench,
  X,
  XCircle,
} from 'lucide-react-native';

import { markUnreadNotificationsByFilter } from '@/components/home/NotificationsSheet';
import { Button } from '@/components/ui/Button';
import { BottomSheetModal } from '@/components/ui/BottomSheetModal';
import { ConstructionLoader } from '@/components/ui/ConstructionLoader';
import { Input } from '@/components/ui/Input';
import { StatusBanner } from '@/components/ui/StatusBanner';
import { Colors, Radii, Spacing, Typography } from '@/constants/theme';
import type { TranslationKey } from '@/constants/translations';
import { useAppState } from '@/context/AppStateContext';
import { useAuth } from '@/context/AuthContext';
import { useLanguage } from '@/context/LanguageContext';
import { aiErrorLabel, replyLabels, requestBookingAssistant } from '@/lib/bookingAssistant';
import type { AppLanguage } from '@/lib/customerPrefs';
import {
  bookingStatusLabel,
  getDirectBooking,
  getBookingPaymentPreview,
  listBookingMessages,
  submitBookingIssueReport,
  type BookingMessage,
} from '@/lib/directBookings';
import { replyActions, type ReplyAction } from '@/supabase/functions/booking-assistant/contract';
import type {
  BookingQuotation,
  DirectBookingAction,
  SimulatedPaymentStage,
} from '@/types/database';
import { hapticLight, hapticSelect } from '@/utils/haptics';
import {
  contactPreferenceLabelKey,
  formatSriLankaDisplayPhone,
  openPhoneDialer,
  openWhatsAppChat,
} from '@/utils/contactLinks';
import { formatLkrMinorUnits } from '@/utils/validation';
import { useAndroidKeyboardLift } from '@/utils/useAndroidKeyboardLift';
import {
  useDirectBookingAction,
  useFocusedBookingQuery,
} from './useDirectBookings';
import { ReviewWorkerSheet } from './ReviewWorkerSheet';

const TRANSLATE_LANGUAGES: { code: AppLanguage; label: string; native: string }[] = [
  { code: 'en', label: 'English', native: 'English' },
  { code: 'si', label: 'සිංහල', native: 'Sinhala' },
  { code: 'ta', label: 'தமிழ்', native: 'Tamil' },
];

const REPLY_ICONS: Record<ReplyAction, typeof HelpCircle> = {
  more_information: HelpCircle,
  photos: Camera,
  issue: Wrench,
  quotation: FileText,
  appointment: CalendarClock,
  professional: Sparkles,
};

type TimelineItem =
  | {
      type: 'message';
      id: string;
      created_at: string;
      message: BookingMessage;
    }
  | {
      type: 'quotation';
      id: string;
      created_at: string;
      quotation: BookingQuotation;
    }
  | {
      type: 'completion';
      id: string;
      created_at: string;
    };

export function DirectBookingChat({ id }: { id: string }) {
  const { sessionId } = useAuth();
  return <ScopedChat key={`${sessionId}:${id}`} id={id} />;
}

function ScopedChat({ id }: { id: string }) {
  const { client, profile } = useAuth();
  const { workers } = useAppState();
  const { t, language } = useLanguage();

  const insets = useSafeAreaInsets();
  const router = useRouter();
  const isWeb = Platform.OS === 'web';
  const listRef = useRef<FlatList<TimelineItem>>(null);
  const followLatest = useRef(true);
  const { keyboardLift, onRootLayout } = useAndroidKeyboardLift();

  const [draft, setDraft] = useState('');
  const [olderMessages, setOlderMessages] = useState<BookingMessage[]>([]);
  const [olderHasMore, setOlderHasMore] = useState<boolean | null>(null);
  const [loadingOlder, setLoadingOlder] = useState(false);

  // Translation cache per message + chosen target language
  const [translations, setTranslations] = useState<
    Record<string, { lang: AppLanguage; text: string; visible: boolean }>
  >({});
  const [translateModalMsg, setTranslateModalMsg] = useState<BookingMessage | null>(null);
  const [translatingMessage, setTranslatingMessage] = useState<string>();

  // Customer profile modal for workers
  const [customerSheetOpen, setCustomerSheetOpen] = useState(false);

  // Worker decline-request sheet
  const [declineSheetOpen, setDeclineSheetOpen] = useState(false);
  const [declineReason, setDeclineReason] = useState('');

  // Issue report escalation to admins & chat
  const [reportSheetOpen, setReportSheetOpen] = useState(false);
  const [reportReasonKey, setReportReasonKey] = useState<TranslationKey>('reportReasonDispute');
  const [reportDetails, setReportDetails] = useState('');
  const [reportBusy, setReportBusy] = useState(false);
  const [reportStatusBanner, setReportStatusBanner] = useState<'sent' | 'error' | null>(null);

  // Customer worker review sheet
  const [reviewSheetOpen, setReviewSheetOpen] = useState(false);
  const [localReview, setLocalReview] = useState<{ rating: number; comment: string | null } | null>(null);

  // AI reply assistant state
  const [replyOpen, setReplyOpen] = useState(false);
  const [replyLang, setReplyLang] = useState<AppLanguage>(language);
  const [replyActionSelected, setReplyActionSelected] = useState<ReplyAction | null>(null);
  const [replyPreview, setReplyPreview] = useState('');
  const [assistantError, setAssistantError] = useState<TranslationKey>();
  const [assistantBusy, setAssistantBusy] = useState(false);
  const assistantLock = useRef(false);

  async function runAssistant(
    options: Parameters<typeof requestBookingAssistant>[3],
    targetLang: AppLanguage = language
  ) {
    if (assistantLock.current) return;
    assistantLock.current = true;
    setAssistantBusy(true);
    setAssistantError(undefined);
    try {
      return await requestBookingAssistant(client, id, targetLang, options);
    } catch (error) {
      setAssistantError(aiErrorLabel(error));
    } finally {
      assistantLock.current = false;
      setAssistantBusy(false);
    }
  }

  async function translateToLanguage(message: BookingMessage, targetLang: AppLanguage) {
    const cacheKey = `${message.id}:${targetLang}`;
    const cached = translations[cacheKey];
    setTranslateModalMsg(null);
    if (cached) {
      setTranslations((all) => ({
        ...all,
        [message.id]: { lang: targetLang, text: cached.text, visible: true },
        [cacheKey]: { ...cached, visible: true },
      }));
      return;
    }
    if (assistantLock.current) return;
    setTranslatingMessage(message.id);
    try {
      const result = await runAssistant({ mode: 'translate', messageId: message.id }, targetLang);
      if (result?.text) {
        setTranslations((all) => ({
          ...all,
          [message.id]: { lang: targetLang, text: result.text, visible: true },
          [cacheKey]: { lang: targetLang, text: result.text, visible: true },
        }));
      }
    } finally {
      setTranslatingMessage(undefined);
    }
  }

  function handleTranslatePress(message: BookingMessage) {
    hapticLight();
    const active = translations[message.id];
    if (active?.visible) {
      setTranslations((all) => ({
        ...all,
        [message.id]: { ...active, visible: false },
      }));
      return;
    }
    setAssistantError(undefined);
    setTranslateModalMsg(message);
  }

  async function generateReply(action: ReplyAction, langOverride?: AppLanguage) {
    setReplyActionSelected(action);
    const result = await runAssistant({ mode: 'reply', action }, langOverride ?? replyLang);
    if (result?.text) setReplyPreview(result.text);
  }

  const read = useCallback(async () => {
    const [snapshot, page] = await Promise.all([
      getDirectBooking(client, id),
      listBookingMessages(client, id),
    ]);
    return snapshot ? { snapshot, ...page } : null;
  }, [client, id]);

  const {
    data,
    loading,
    failed,
    refreshing,
    refresh,
  } = useFocusedBookingQuery(read, 7000);

  const { run, feedback, pending } = useDirectBookingAction(id, refresh);

  useEffect(() => {
    void markUnreadNotificationsByFilter(client, {
      kinds: ['message_received'],
      jobId: id,
    });
  }, [client, id, data?.messages?.length]);

  const messages = useMemo(() => {
    const unique = new Map<string, BookingMessage>();
    [...olderMessages, ...(data?.messages ?? [])].forEach((message) => {
      unique.set(message.id, message);
    });
    return [...unique.values()].sort(
      (a, b) => Date.parse(b.created_at) - Date.parse(a.created_at)
    );
  }, [data?.messages, olderMessages]);

  const timeline = useMemo<TimelineItem[]>(() => {
    if (!data) return [];
    const completionEvent = (data.snapshot.events ?? []).find(
      (event) => event.action === 'finish_work' || event.action === 'confirm_work'
    );
    const items: TimelineItem[] = [
      ...messages.map((message) => ({
        type: 'message' as const,
        id: message.id,
        created_at: message.created_at,
        message,
      })),
      ...(data.snapshot.quotations ?? []).map((quotation) => ({
        type: 'quotation' as const,
        id: quotation.id,
        created_at: quotation.created_at,
        quotation,
      })),
    ];
    if (completionEvent) {
      items.push({
        type: 'completion' as const,
        id: `completion:${completionEvent.id}`,
        created_at: completionEvent.created_at,
      });
    }
    return items.sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
  }, [data, messages]);

  const displayedTimeline = useMemo(
    () => (isWeb ? [...timeline].reverse() : timeline),
    [isWeb, timeline]
  );
  const latestId = timeline[0]?.id;

  useEffect(() => {
    if (!isWeb || !latestId || !followLatest.current) return;
    const frame = requestAnimationFrame(() => listRef.current?.scrollToEnd({ animated: false }));
    return () => cancelAnimationFrame(frame);
  }, [isWeb, latestId]);

  const snapshot = data?.snapshot;
  const worker = profile?.role === 'worker';
  const customerOwnsBooking = profile?.role === 'customer' && profile.id === snapshot?.job.customer_id;
  const paymentPreview = customerOwnsBooking
    ? getBookingPaymentPreview(snapshot?.job.status, snapshot?.payment)
    : null;
  const paymentAction = paymentPreview?.stage === 'deposit' ? 'directPayDeposit' : 'directPayBalance';

  const directoryWorker = useMemo(
    () => (snapshot?.job.worker_id ? workers.find((w) => w.id === snapshot.job.worker_id) : undefined),
    [snapshot?.job.worker_id, workers]
  );

  const displayName = snapshot
    ? worker
      ? snapshot.customer_profile?.full_name || t('directCustomer')
      : snapshot.worker_profile?.full_name || snapshot.job.request_worker_name || t('chatsTitle')
    : t('chatsTitle');

  const displayAvatar = snapshot
    ? worker
      ? snapshot.customer_profile?.avatar_url ?? null
      : snapshot.worker_profile?.avatar_url ?? directoryWorker?.avatar_url ?? null
    : null;

  const displaySubtitle = snapshot
    ? worker
      ? `${snapshot.job.title} · ${snapshot.job.area}`
      : snapshot.worker_profile?.category_name || directoryWorker?.category?.name || snapshot.job.title
    : t('chatsTitle');

  const initials = String(displayName || 'BA').trim().slice(0, 2).toUpperCase() || 'BA';

  const canSendQuote = Boolean(
    worker &&
      snapshot?.job.worker_accepted_at &&
      (snapshot.job.status === 'discussing' || snapshot.job.status === 'awaiting_deposit')
  );

  const awaitingWorker = Boolean(
    snapshot && snapshot.job.status === 'discussing' && !snapshot.job.worker_accepted_at
  );

  function openPayment(stage: SimulatedPaymentStage) {
    router.push({ pathname: '/booking-detail', params: { requestId: id, payment: stage } });
  }

  function handleHeaderPersonPress() {
    if (!snapshot) return;
    hapticLight();
    if (worker) {
      setCustomerSheetOpen(true);
    } else if (snapshot.job.worker_id) {
      router.push({ pathname: '/worker/[id]', params: { id: snapshot.job.worker_id } });
    }
  }

  const displayTime = (value: string) => {
    const parsed = new Date(value);
    if (!value || Number.isNaN(parsed.getTime())) return '';
    try {
      return parsed.toLocaleTimeString(`${language}-LK`, {
        hour: 'numeric',
        minute: '2-digit',
        timeZone: 'Asia/Colombo',
      });
    } catch {
      return parsed.toLocaleTimeString();
    }
  };

  const displaySchedule = (value: string) => {
    const parsed = new Date(value);
    if (!value || Number.isNaN(parsed.getTime())) return value || '';
    try {
      return parsed.toLocaleString(`${language}-LK`, {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone: 'Asia/Colombo',
      });
    } catch {
      return parsed.toLocaleString();
    }
  };

  async function loadEarlier() {
    const oldest = messages[messages.length - 1];
    if (!oldest || loadingOlder) return;
    setLoadingOlder(true);
    try {
      const page = await listBookingMessages(client, id, oldest);
      setOlderMessages((current) => {
        const unique = new Map<string, BookingMessage>();
        [...current, ...page.messages].forEach((message) => {
          unique.set(message.id, message);
        });
        return [...unique.values()];
      });
      setOlderHasMore(page.hasMore);
    } catch {
      setOlderHasMore(true);
    } finally {
      setLoadingOlder(false);
    }
  }

  async function sendMessage() {
    const content = draft.trim();
    if (!content || pending) return;
    followLatest.current = true;
    if (await run('send_message', { content })) {
      setDraft('');
    }
  }

  function goBack() {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace(worker ? '/(worker)/worker-chats' : '/(tabs)/chats');
    }
  }

  const arrivedMarked = useMemo(
    () =>
      messages.some(
        (m) =>
          m.sender_role === 'worker' &&
          typeof m.body === 'string' &&
          (m.body.startsWith('📍 ') || m.body.toLowerCase().includes('arrived at the job location'))
      ),
    [messages]
  );

  function renderItem({ item }: { item: TimelineItem }) {
    if (item.type === 'completion' && snapshot) {
      const latestAcceptedQuote = snapshot.quotations.find((q) => q.decision === 'accepted');
      const totalMinor =
        snapshot.payment?.total_minor_units ??
        (latestAcceptedQuote ? Math.round(latestAcceptedQuote.total_lkr * 100) : null);
      const customerConfirmed = snapshot.job.status !== 'awaiting_customer_confirmation';
      return (
        <View style={styles.completionCard}>
          <View style={styles.completionCardTop}>
            <View style={styles.completionCheckBadge}>
              <CheckCircle2 size={20} color={Colors.success} strokeWidth={2.3} />
            </View>
            <View style={styles.completionCopy}>
              <Text style={styles.completionCardTitle}>{t('customerWorkDoneHeroTitle')}</Text>
              <Text style={styles.completionCardSub}>{t('customerWorkDoneHeroSub')}</Text>
            </View>
          </View>
          <View style={styles.completionMetaBox}>
            <Text numberOfLines={1} style={styles.completionJobTitle}>
              {snapshot.job.title}
            </Text>
            {totalMinor != null ? (
              <Text style={styles.completionAmount}>
                {formatLkrMinorUnits(totalMinor, `${language}-LK`)}
              </Text>
            ) : null}
          </View>
          <Button
            label={
              customerConfirmed
                ? t('workerReviewCompletionBtn')
                : worker
                  ? t('workerReviewCompletionBtn')
                  : t('markWorkAsDoneBtn')
            }
            variant={customerConfirmed || worker ? 'outline' : 'primary'}
            onPress={() => {
              hapticLight();
              router.push({ pathname: '/job-completion', params: { bookingId: id } });
            }}
          />
        </View>
      );
    }

    if (item.type === 'quotation' && snapshot) {
      const isLatest = snapshot.quotations[0]?.id === item.quotation.id;
      const canRespond =
        customerOwnsBooking &&
        isLatest &&
        snapshot.job.status === 'discussing' &&
        !item.quotation.decision;
      const canPayAfterAccepting =
        snapshot.payment !== undefined && Boolean(item.quotation.deposit_minor_units);

      return (
        <QuotationMessage
          quotation={item.quotation}
          isLatest={isLatest}
          canRespond={canRespond}
          depositRequired={snapshot.payment !== undefined && !canPayAfterAccepting}
          acceptAndPay={canPayAfterAccepting}
          pending={pending}
          onAccept={async () => {
            const accepted = await run('accept_quotation', { quotation_id: item.quotation.id });
            if (accepted && canPayAfterAccepting) openPayment('deposit');
          }}
          onDecline={() =>
            void run('decline_quotation', { quotation_id: item.quotation.id })
          }
          displaySchedule={displaySchedule}
        />
      );
    }

    if (item.type === 'message') {
      const rawBody = item.message.body ?? '';
      const isAdminNotice =
        item.message.sender_role === 'system' || /^\[Admin Notice\]/i.test(rawBody);
      const isIssueReport = !isAdminNotice && /^\[Issue Reported\]/i.test(rawBody);
      const displayBody = isAdminNotice
        ? rawBody.replace(/^\[Admin Notice\]\s*/i, '').trim()
        : isIssueReport
          ? rawBody.replace(/^\[Issue Reported\]\s*/i, '').trim()
          : rawBody;
      const mine = !isAdminNotice && item.message.sender_role === profile?.role;
      const translation = translations[item.message.id];
      const langMeta = translation
        ? TRANSLATE_LANGUAGES.find((l) => l.code === translation.lang)
        : null;

      if (isIssueReport) {
        if (item.message.sender_role !== profile?.role) return null;
        return (
          <View style={styles.adminNoticeWrap}>
            <View style={styles.issueReportCard}>
              <View style={styles.adminNoticeHeader}>
                <View style={styles.reportHeaderLeft}>
                  <Flag size={13} color={Colors.danger} strokeWidth={2.2} />
                  <Text style={styles.issueReportBadgeText}>{t('issueReportedBadge')}</Text>
                </View>
                <Text style={styles.adminNoticeTime}>{displayTime(item.created_at)}</Text>
              </View>
              <Text style={styles.adminNoticeBody}>
                {translation?.visible ? translation.text : displayBody}
              </Text>
              <Text style={styles.reportPrivateHint}>Private · Visible only to you & Baas Support</Text>
            </View>
          </View>
        );
      }

      if (isAdminNotice) {
        return (
          <View style={styles.adminNoticeWrap}>
            <View style={styles.adminNoticeCard}>
              <View style={styles.adminNoticeHeader}>
                <View style={styles.adminHeaderLeft}>
                  <ShieldCheck size={14} color={Colors.primary} strokeWidth={2.2} />
                  <Text style={styles.adminNoticeSender}>{t('adminNoticeSender')}</Text>
                </View>
                <Text style={styles.adminNoticeTime}>{displayTime(item.created_at)}</Text>
              </View>
              <Text style={styles.adminNoticeBody}>
                {translation?.visible ? translation.text : displayBody}
              </Text>
              {translation?.visible && langMeta ? (
                <View style={styles.translatedTag}>
                  <Languages size={11} color={Colors.primary} />
                  <Text style={styles.translatedTagText}>
                    {t('chatTranslatedIn')} {langMeta.label}
                  </Text>
                </View>
              ) : null}
            </View>
            {displayBody ? (
              <View style={styles.translateActionsRow}>
                <Pressable
                  accessibilityRole="button"
                  hitSlop={6}
                  disabled={assistantBusy && translatingMessage === item.id}
                  onPress={() => handleTranslatePress(item.message)}
                  style={styles.translatePillBtn}>
                  <Languages size={11} color={Colors.primary} />
                  <Text style={styles.aiLink}>
                    {translatingMessage === item.id
                      ? t('loadingText')
                      : translation?.visible
                        ? t('aiOriginal')
                        : t('aiTranslate')}
                  </Text>
                </Pressable>
              </View>
            ) : null}
          </View>
        );
      }

      return (
        <View style={[styles.messageRow, mine && styles.messageRowMine]}>
          <View style={[styles.messageBubble, mine ? styles.myBubble : styles.theirBubble]}>
            <Text style={[styles.messageText, mine && styles.myMessageText]}>
              {translation?.visible ? translation.text : displayBody}
            </Text>
            {translation?.visible && langMeta ? (
              <View style={[styles.translatedTag, mine && styles.translatedTagMine]}>
                <Languages size={11} color={mine ? 'rgba(255,255,255,0.85)' : Colors.primary} />
                <Text style={[styles.translatedTagText, mine && styles.translatedTagTextMine]}>
                  {t('chatTranslatedIn')} {langMeta.label}
                </Text>
              </View>
            ) : null}
            <View style={styles.bubbleFooterRow}>
              <Text style={[styles.bubbleTime, mine && styles.bubbleTimeMine]}>
                {displayTime(item.created_at)}
              </Text>
              {mine ? (
                <CheckCheck size={13} color="rgba(255,255,255,0.85)" strokeWidth={2.2} />
              ) : null}
            </View>
          </View>

          {!mine && item.message.body ? (
            <View style={styles.translateActionsRow}>
              <Pressable
                accessibilityRole="button"
                hitSlop={6}
                disabled={assistantBusy && translatingMessage === item.id}
                onPress={() => handleTranslatePress(item.message)}
                style={styles.translatePillBtn}>
                <Languages size={11} color={Colors.primary} />
                <Text style={styles.aiLink}>
                  {translatingMessage === item.id
                    ? t('loadingText')
                    : translation?.visible
                      ? t('aiOriginal')
                      : t('aiTranslate')}
                </Text>
              </Pressable>
              {translation?.visible ? (
                <Pressable
                  accessibilityRole="button"
                  hitSlop={6}
                  onPress={() => {
                    hapticLight();
                    setTranslateModalMsg(item.message);
                  }}
                  style={styles.translatePillBtn}>
                  <Text style={styles.aiLink}>{t('chatChangeTranslateLang')}</Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}
        </View>
      );
    }

    return null;
  }

  const loadOlderButton =
    olderHasMore ?? data?.hasMore ? (
      <Button
        label={t('directLoadMore')}
        variant="ghost"
        loading={loadingOlder}
        onPress={() => void loadEarlier()}
        style={styles.loadOlder}
      />
    ) : null;

  return (
    <View onLayout={onRootLayout} style={[styles.screen, { paddingTop: insets.top }]}>
      {/* CHAT HEADER */}
      <View style={styles.header}>
        <Pressable
          onPress={goBack}
          style={styles.headerButton}
          accessibilityRole="button"
          accessibilityLabel={t('back')}>
          <ArrowLeft size={20} color={Colors.textPrimary} />
        </Pressable>

        <Pressable
          accessibilityRole="button"
          onPress={handleHeaderPersonPress}
          disabled={!snapshot}
          style={({ pressed }) => [styles.headerPerson, pressed && { opacity: 0.78 }]}>
          <View style={styles.avatar}>
            {displayAvatar ? (
              <Image source={{ uri: displayAvatar }} style={styles.avatarImg} contentFit="cover" />
            ) : (
              <Text style={styles.avatarText}>{initials}</Text>
            )}
          </View>

          <View style={styles.headerCopy}>
            <View style={styles.headerNameRow}>
              <Text numberOfLines={1} style={styles.headerName}>
                {displayName}
              </Text>
              {!worker && (snapshot?.worker_profile?.is_verified ?? directoryWorker?.is_verified) ? (
                <BadgeCheck size={14} color={Colors.primaryBright} />
              ) : null}
              <ChevronRight size={14} color={Colors.textMuted} />
            </View>
            <Text numberOfLines={1} style={styles.headerSubtitle}>
              {displaySubtitle}
            </Text>
          </View>
        </Pressable>

        {snapshot ? (
          <Pressable
            onPress={() => {
              hapticLight();
              setReportStatusBanner(null);
              setReportSheetOpen(true);
            }}
            style={styles.headerButton}
            accessibilityRole="button"
            accessibilityLabel={t('reportAnIssueBtn')}>
            <Flag size={18} color={Colors.danger} />
          </Pressable>
        ) : null}

        <Pressable
          onPress={() =>
            router.push({
              pathname: '/booking-detail',
              params: { requestId: id },
            })
          }
          style={styles.headerButton}
          accessibilityRole="button"
          accessibilityLabel={t('directRequestDetails')}>
          <Info size={19} color={Colors.primaryBright} />
        </Pressable>
      </View>

      {reportStatusBanner === 'sent' ? (
        <View style={styles.feedback}>
          <StatusBanner message={t('issueReportSentToast')} tone="success" />
        </View>
      ) : null}

      <KeyboardAvoidingView
        style={[styles.fill, keyboardLift > 0 && { paddingBottom: keyboardLift }]}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {loading ? (
          <View style={styles.centerState}>
            <ConstructionLoader message={t('loadingText')} />
          </View>
        ) : null}

        {failed ? (
          <View style={styles.centerState}>
            <StatusBanner message={t('directReadFailed')} tone="error" />
            <Button label={t('retry')} variant="outline" onPress={() => void refresh(true)} />
          </View>
        ) : null}

        {data === null ? (
          <View style={styles.centerState}>
            <StatusBanner message={t('directUnavailable')} tone="info" />
          </View>
        ) : null}

        {data ? (
          <>
            {worker && awaitingWorker && snapshot ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  hapticLight();
                  router.push({ pathname: '/booking-detail', params: { requestId: id } });
                }}
                style={({ pressed }) => [styles.requestActionCard, pressed && { opacity: 0.96 }]}>
                <View style={styles.requestCardTop}>
                  <View style={styles.requestNewBadge}>
                    <Text style={styles.requestNewBadgeText}>{t('chatIncomingRequestBadge')}</Text>
                  </View>
                  <View style={styles.overviewLinkBtn}>
                    <Text style={styles.overviewLinkText}>{t('chatViewJobOverview')}</Text>
                    <ChevronRight size={13} color={Colors.primary} />
                  </View>
                </View>

                <Text numberOfLines={2} style={styles.requestCardTitle}>
                  {snapshot.job.title}
                </Text>
                {snapshot.job.issue_description ? (
                  <Text numberOfLines={2} style={styles.requestCardDesc}>
                    {snapshot.job.issue_description}
                  </Text>
                ) : null}

                <View style={styles.requestMetaRow}>
                  <View style={styles.requestMetaChip}>
                    <MapPin size={12} color={Colors.primary} />
                    <Text numberOfLines={1} style={styles.requestMetaText}>
                      {snapshot.job.area}
                    </Text>
                  </View>
                  {snapshot.job.scheduled_for ? (
                    <View style={styles.requestMetaChip}>
                      <CalendarClock size={12} color={Colors.primary} />
                      <Text numberOfLines={1} style={styles.requestMetaText}>
                        {displaySchedule(snapshot.job.scheduled_for)}
                      </Text>
                    </View>
                  ) : null}
                  {(snapshot.customer_profile?.contact_preference ?? snapshot.job.contact_preference) ? (
                    <View style={styles.requestMetaChip}>
                      <Phone size={12} color={Colors.primary} />
                      <Text numberOfLines={1} style={styles.requestMetaText}>
                        {t(
                          contactPreferenceLabelKey(
                            snapshot.customer_profile?.contact_preference ?? snapshot.job.contact_preference
                          )
                        )}
                      </Text>
                    </View>
                  ) : null}
                  {(snapshot.job.shared_issue_photos ?? []).length > 0 ? (
                    <View style={styles.requestMetaChip}>
                      <Camera size={12} color={Colors.primary} />
                      <Text style={styles.requestMetaText}>
                        {(snapshot.job.shared_issue_photos ?? []).length}
                      </Text>
                    </View>
                  ) : null}
                </View>

                <View style={styles.requestActionRow}>
                  <Button
                    label={t('chatDeclineShort')}
                    variant="outline"
                    disabled={Boolean(pending)}
                    leftIcon={<XCircle size={16} color={Colors.danger} />}
                    onPress={() => {
                      hapticLight();
                      setDeclineReason('');
                      setDeclineSheetOpen(true);
                    }}
                    style={[styles.requestActionBtn, styles.declineActionBtn]}
                  />
                  <Button
                    label={t('chatAcceptShort')}
                    loading={pending === 'accept_request'}
                    disabled={Boolean(pending)}
                    leftIcon={<Check size={16} color={Colors.textInverse} />}
                    onPress={() => {
                      hapticLight();
                      void run('accept_request');
                    }}
                    style={styles.requestActionBtn}
                  />
                </View>
              </Pressable>
            ) : snapshot ? (
              (() => {
                const status = snapshot.job.status;
                const activeQuote = snapshot.quotations[0];
                const isCompletedDone = status === 'completed';
                const isAwaitingConfirm = status === 'awaiting_customer_confirmation';
                const isInProgress = status === 'in_progress';
                const isConfirmed = status === 'confirmed';
                const isDeclinedOrCancelled = status === 'rejected' || status === 'cancelled';

                const dockTint = isCompletedDone || isAwaitingConfirm
                  ? { bg: Colors.successBg, border: Colors.successBorder, iconBg: Colors.background, accent: Colors.success }
                  : isDeclinedOrCancelled
                    ? { bg: Colors.dangerBg, border: Colors.borderError, iconBg: Colors.background, accent: Colors.danger }
                    : paymentPreview || awaitingWorker
                      ? { bg: Colors.warningBg, border: '#FDE68A', iconBg: Colors.background, accent: Colors.amber }
                      : { bg: Colors.surfaceTint, border: Colors.accentBorder, iconBg: Colors.background, accent: Colors.primary };

                const dockHeadline = awaitingWorker
                  ? t('directWorkerPending')
                  : isConfirmed && arrivedMarked
                    ? t('stageArrived')
                    : isInProgress
                      ? t('directInProgress')
                      : isAwaitingConfirm
                        ? t('directAwaitingConfirmation')
                        : isCompletedDone
                          ? t('completedTab')
                          : bookingStatusLabel[status]
                            ? t(bookingStatusLabel[status])
                            : String(status ?? '').replace(/_/g, ' ');

                const dockSub = snapshot.job.scheduled_for
                  ? `${snapshot.job.area} · ${displaySchedule(snapshot.job.scheduled_for)}`
                  : activeQuote && activeQuote.decision !== 'declined'
                    ? `${snapshot.job.area} · ${formatLkrMinorUnits(Math.round(activeQuote.total_lkr * 100), `${language}-LK`)}`
                    : `${snapshot.job.title} · ${snapshot.job.area}`;

                const StatusIcon = isCompletedDone || isAwaitingConfirm
                  ? CheckCircle2
                  : isDeclinedOrCancelled
                    ? XCircle
                    : isInProgress
                      ? Wrench
                      : paymentPreview
                        ? Wallet
                        : isConfirmed
                          ? ShieldCheck
                          : Clock3;

                return (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => {
                      hapticLight();
                      router.push({ pathname: '/booking-detail', params: { requestId: id } });
                    }}
                    style={({ pressed }) => [
                      styles.statusDockCard,
                      { backgroundColor: dockTint.bg, borderColor: dockTint.border },
                      pressed && { opacity: 0.94 },
                    ]}>
                    <View style={styles.statusDockTop}>
                      <View style={[styles.statusDockIconBadge, { borderColor: dockTint.border, backgroundColor: dockTint.iconBg }]}>
                        <StatusIcon size={16} color={dockTint.accent} strokeWidth={2.2} />
                      </View>
                      <View style={styles.statusDockCopy}>
                        <Text numberOfLines={1} style={styles.statusDockHeadline}>
                          {dockHeadline}
                        </Text>
                        <Text numberOfLines={1} style={styles.statusDockSub}>
                          {dockSub}
                        </Text>
                      </View>
                      <View style={styles.overviewChipBtn}>
                        <Text style={styles.overviewLinkText}>{t('chatTapForOverview')}</Text>
                        <ChevronRight size={13} color={Colors.primary} />
                      </View>
                    </View>

                    {canSendQuote ? (
                      <View style={styles.dockActionsRow}>
                        <Pressable
                          disabled={Boolean(pending)}
                          onPress={(e) => {
                            e.stopPropagation();
                            hapticLight();
                            router.push({ pathname: '/create-quotation', params: { bookingId: id } });
                          }}
                          style={styles.dockPrimaryBtn}>
                          <FileText size={14} color={Colors.textInverse} />
                          <Text style={styles.dockPrimaryBtnText}>
                            {t(snapshot.quotations.length > 0 ? 'directReviseQuote' : 'directSubmitQuote')}
                          </Text>
                        </Pressable>
                      </View>
                    ) : worker && isConfirmed ? (
                      <View style={styles.dockActionsRow}>
                        {!arrivedMarked ? (
                          <Pressable
                            disabled={Boolean(pending)}
                            onPress={(e) => {
                              e.stopPropagation();
                              hapticLight();
                              void run('send_message', { content: `📍 ${t('workerArrivedMsg')}` });
                            }}
                            style={styles.dockOutlineBtn}>
                            <MapPin size={14} color={Colors.primary} />
                            <Text style={styles.dockOutlineBtnText}>{t('workerArrivedBtn')}</Text>
                          </Pressable>
                        ) : null}
                        <Pressable
                          disabled={Boolean(pending)}
                          onPress={(e) => {
                            e.stopPropagation();
                            hapticLight();
                            void run('start_work');
                          }}
                          style={styles.dockPrimaryBtn}>
                          <Wrench size={14} color={Colors.textInverse} />
                          <Text style={styles.dockPrimaryBtnText}>{t('directStartWork')}</Text>
                        </Pressable>
                      </View>
                    ) : worker && isInProgress ? (
                      <View style={styles.dockActionsRow}>
                        <Pressable
                          disabled={Boolean(pending)}
                          onPress={(e) => {
                            e.stopPropagation();
                            hapticLight();
                            router.push({ pathname: '/job-completion', params: { bookingId: id } });
                          }}
                          style={[styles.dockPrimaryBtn, { backgroundColor: Colors.success }]}>
                          <CheckCircle2 size={14} color={Colors.textInverse} />
                          <Text style={styles.dockPrimaryBtnText}>{t('markWorkAsDoneBtn')}</Text>
                        </Pressable>
                      </View>
                    ) : isAwaitingConfirm ? (
                      <View style={styles.dockActionsRow}>
                        <Pressable
                          disabled={Boolean(pending)}
                          onPress={(e) => {
                            e.stopPropagation();
                            hapticLight();
                            router.push({ pathname: '/job-completion', params: { bookingId: id } });
                          }}
                          style={[styles.dockPrimaryBtn, { backgroundColor: Colors.success }]}>
                          <CheckCircle2 size={14} color={Colors.textInverse} />
                          <Text style={styles.dockPrimaryBtnText}>
                            {worker ? t('workerReviewCompletionBtn') : t('markWorkAsDoneBtn')}
                          </Text>
                        </Pressable>
                      </View>
                    ) : paymentPreview ? (
                      <View style={styles.dockActionsRow}>
                        <Pressable
                          disabled={Boolean(pending)}
                          onPress={(e) => {
                            e.stopPropagation();
                            hapticLight();
                            openPayment(paymentPreview.stage);
                          }}
                          style={styles.dockPrimaryBtn}>
                          <Wallet size={14} color={Colors.textInverse} />
                          <Text style={styles.dockPrimaryBtnText}>{t(paymentAction)}</Text>
                        </Pressable>
                      </View>
                    ) : customerOwnsBooking && (isCompletedDone || status === 'awaiting_balance') ? (
                      <View style={styles.dockActionsRow}>
                        {snapshot.review || localReview ? (
                          <View style={styles.dockRatedPill}>
                            <Star size={14} color={Colors.amber} fill={Colors.amber} />
                            <Text style={styles.dockRatedText}>
                              {t('ratedLabel')} ★ {(snapshot.review ?? localReview)!.rating}
                            </Text>
                          </View>
                        ) : (
                          <Pressable
                            onPress={(e) => {
                              e.stopPropagation();
                              hapticLight();
                              setReviewSheetOpen(true);
                            }}
                            style={styles.dockOutlineBtn}>
                            <Star size={14} color={Colors.amber} fill={Colors.amber} />
                            <Text style={styles.dockOutlineBtnText}>{t('leaveReview')}</Text>
                          </Pressable>
                        )}
                      </View>
                    ) : null}
                  </Pressable>
                );
              })()
            ) : null}

            <View style={styles.chatCanvas}>
              <FlatList<TimelineItem>
                ref={listRef}
                inverted={!isWeb}
                data={displayedTimeline}
                keyExtractor={(item) => `${item.type}:${item.id}`}
                renderItem={renderItem}
                style={styles.fill}
                contentContainerStyle={styles.messageList}
                keyboardShouldPersistTaps="handled"
                refreshing={refreshing}
                onRefresh={() => void refresh(true)}
                onScroll={
                  isWeb
                    ? ({ nativeEvent }) => {
                        const { contentSize, contentOffset, layoutMeasurement } = nativeEvent;
                        followLatest.current =
                          contentSize.height - contentOffset.y - layoutMeasurement.height < 96;
                      }
                    : undefined
                }
                scrollEventThrottle={isWeb ? 32 : undefined}
                initialNumToRender={25}
                ListEmptyComponent={<Text style={styles.emptyText}>{t('directNoMessages')}</Text>}
                ListHeaderComponent={isWeb ? loadOlderButton : null}
                ListFooterComponent={isWeb ? null : loadOlderButton}
              />
            </View>

            {feedback ? (
              <View style={styles.feedback}>
                <StatusBanner
                  message={t(feedback.message)}
                  tone={feedback.error ? 'error' : 'success'}
                />
              </View>
            ) : null}

            {assistantError && !replyOpen ? (
              <View style={styles.feedback}>
                <StatusBanner message={t(assistantError)} />
              </View>
            ) : null}

            <View
              style={[
                styles.composer,
                { paddingBottom: keyboardLift > 0 ? Spacing.sm : Math.max(insets.bottom, Spacing.sm) },
              ]}>
              <View style={styles.composerRow}>
                  {worker &&
                  snapshot?.job.worker_accepted_at &&
                  snapshot.job.status !== 'disputed' ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={t('aiReply')}
                      onPress={() => {
                        hapticLight();
                        setReplyPreview('');
                        setReplyActionSelected(null);
                        setReplyLang(language);
                        setAssistantError(undefined);
                        setReplyOpen(true);
                      }}
                      style={styles.quoteButton}>
                      <Sparkles size={18} color={Colors.primaryBright} />
                    </Pressable>
                  ) : null}
                  {canSendQuote ? (
                    <Pressable
                      onPress={() => {
                        hapticLight();
                        router.push({ pathname: '/create-quotation', params: { bookingId: id } });
                      }}
                      style={styles.quoteButton}
                      accessibilityRole="button"
                      accessibilityLabel={t(
                        snapshot?.quotations[0] ? 'directReviseQuote' : 'directSubmitQuote'
                      )}>
                      <FileText size={18} color={Colors.primary} />
                    </Pressable>
                  ) : null}

                  <TextInput
                    value={draft}
                    onChangeText={setDraft}
                    placeholder={t('directMessagePlaceholder')}
                    placeholderTextColor={Colors.textMuted}
                    multiline
                    maxLength={4000}
                    editable={!pending}
                    style={styles.composerInput}
                  />

                  <Pressable
                    onPress={() => void sendMessage()}
                    disabled={!draft.trim() || Boolean(pending)}
                    style={[
                      styles.sendButton,
                      (!draft.trim() || Boolean(pending)) && styles.sendButtonDisabled,
                    ]}
                    accessibilityRole="button"
                    accessibilityLabel={t('directSendMessage')}>
                    <Send size={18} color={Colors.textInverse} />
                  </Pressable>
                </View>
              </View>

            {/* Translate Language Selection Sheet */}
            <BottomSheetModal
              visible={Boolean(translateModalMsg)}
              onClose={() => setTranslateModalMsg(null)}>
              <View style={styles.sheetHeader}>
                <View style={styles.sheetTitleGroup}>
                  <View style={styles.sheetBadge}>
                    <Languages size={17} color={Colors.primaryBright} />
                  </View>
                  <Text style={styles.sheetTitle}>{t('chatTranslateToTitle')}</Text>
                </View>
                <Pressable onPress={() => setTranslateModalMsg(null)} style={styles.sheetCloseBtn}>
                  <X size={18} color={Colors.textPrimary} />
                </Pressable>
              </View>
              <View style={styles.sheetBody}>
                {translateModalMsg?.body ? (
                  <View style={styles.sourceSnippetBox}>
                    <Text numberOfLines={3} style={styles.sourceSnippetText}>
                      {translateModalMsg.body}
                    </Text>
                  </View>
                ) : null}
                {TRANSLATE_LANGUAGES.map((opt) => {
                  const isCurrent =
                    translateModalMsg &&
                    translations[translateModalMsg.id]?.lang === opt.code &&
                    translations[translateModalMsg.id]?.visible;
                  return (
                    <Pressable
                      key={opt.code}
                      onPress={() =>
                        translateModalMsg && void translateToLanguage(translateModalMsg, opt.code)
                      }
                      style={({ pressed }) => [
                        styles.langOptionCard,
                        isCurrent && styles.langOptionCardActive,
                        pressed && { opacity: 0.84 },
                      ]}>
                      <View style={styles.langOptionCopy}>
                        <Text style={styles.langOptionTitle}>{opt.label}</Text>
                        <Text style={styles.langOptionSub}>{opt.native}</Text>
                      </View>
                      {isCurrent ? (
                        <Check size={17} color={Colors.primaryBright} strokeWidth={2.5} />
                      ) : (
                        <ChevronRight size={16} color={Colors.textMuted} />
                      )}
                    </Pressable>
                  );
                })}
              </View>
            </BottomSheetModal>

            {/* Upgraded AI Reply Assistant Sheet */}
            <BottomSheetModal visible={replyOpen} onClose={() => setReplyOpen(false)} avoidKeyboard>
              <View style={styles.sheetHeader}>
                <View style={styles.sheetTitleGroup}>
                  <View style={styles.sheetBadge}>
                    <Sparkles size={17} color={Colors.primaryBright} />
                  </View>
                  <Text style={styles.sheetTitle}>{t('aiReply')}</Text>
                </View>
                <Pressable onPress={() => setReplyOpen(false)} style={styles.sheetCloseBtn}>
                  <X size={18} color={Colors.textPrimary} />
                </Pressable>
              </View>

              <ScrollView
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={styles.aiSheet}>
                <Text style={styles.aiHint}>{t('aiDraftNotice')}</Text>

                {/* Reply Output Language Selector */}
                <View style={styles.aiLangSection}>
                  <Text style={styles.aiSectionLabel}>{t('aiReplyLangLabel')}</Text>
                  <View style={styles.aiLangRow}>
                    {TRANSLATE_LANGUAGES.map((opt) => {
                      const active = replyLang === opt.code;
                      return (
                        <Pressable
                          key={opt.code}
                          onPress={() => {
                            hapticSelect();
                            setReplyLang(opt.code);
                            if (replyActionSelected) {
                              void generateReply(replyActionSelected, opt.code);
                            }
                          }}
                          style={[styles.aiLangPill, active && styles.aiLangPillActive]}>
                          <Text style={[styles.aiLangPillText, active && styles.aiLangPillTextActive]}>
                            {opt.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>

                {assistantError ? <StatusBanner message={t(assistantError)} tone="error" /> : null}

                {/* 2-Column Intent Grid */}
                <View style={styles.aiIntentGrid}>
                  {replyActions.map((action) => {
                    const Icon = REPLY_ICONS[action];
                    const selected = replyActionSelected === action;
                    return (
                      <Pressable
                        key={action}
                        disabled={assistantBusy}
                        onPress={() => {
                          hapticLight();
                          void generateReply(action);
                        }}
                        style={({ pressed }) => [
                          styles.aiIntentCard,
                          selected && styles.aiIntentCardActive,
                          pressed && { opacity: 0.85 },
                        ]}>
                        <View style={[styles.aiIntentIcon, selected && styles.aiIntentIconActive]}>
                          <Icon size={15} color={selected ? Colors.textInverse : Colors.primary} />
                        </View>
                        <Text
                          numberOfLines={2}
                          style={[styles.aiIntentLabel, selected && styles.aiIntentLabelActive]}>
                          {t(replyLabels[action])}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                {assistantBusy ? (
                  <View style={styles.aiLoadingBox}>
                    <ActivityIndicator size="small" color={Colors.primaryBright} />
                    <Text style={styles.aiLoadingText}>{t('loadingText')}</Text>
                  </View>
                ) : null}

                {replyPreview ? (
                  <View style={styles.aiPreviewCard}>
                    <View style={styles.aiPreviewHeader}>
                      <Text style={styles.aiSectionLabel}>{t('aiDraftPreviewLabel')}</Text>
                      {replyActionSelected ? (
                        <Pressable
                          disabled={assistantBusy}
                          onPress={() => void generateReply(replyActionSelected)}
                          style={styles.aiRegenPill}>
                          <RotateCcw size={12} color={Colors.primary} />
                          <Text style={styles.aiRegenText}>{t('aiRegenerateBtn')}</Text>
                        </Pressable>
                      ) : null}
                    </View>
                    <TextInput
                      value={replyPreview}
                      onChangeText={setReplyPreview}
                      multiline
                      maxLength={4000}
                      style={styles.aiPreviewInput}
                    />
                    <Button
                      label={t('aiUseDraft')}
                      disabled={assistantBusy}
                      onPress={() => {
                        setDraft(replyPreview);
                        setReplyOpen(false);
                      }}
                    />
                  </View>
                ) : null}
              </ScrollView>
            </BottomSheetModal>

            {/* Customer Profile Sheet (when worker clicks customer header) */}
            <BottomSheetModal
              visible={customerSheetOpen && Boolean(worker)}
              onClose={() => setCustomerSheetOpen(false)}>
              <View style={styles.sheetHeader}>
                <Text style={styles.sheetTitle}>{t('customerProfileTitle')}</Text>
                <Pressable onPress={() => setCustomerSheetOpen(false)} style={styles.sheetCloseBtn}>
                  <X size={18} color={Colors.textPrimary} />
                </Pressable>
              </View>
              {snapshot ? (
                <View style={styles.sheetBody}>
                  <View style={styles.profileSheetTop}>
                    <View style={styles.profileSheetAvatar}>
                      {displayAvatar ? (
                        <Image
                          source={{ uri: displayAvatar }}
                          style={styles.avatarImg}
                          contentFit="cover"
                        />
                      ) : (
                        <UserIcon size={28} color={Colors.primary} />
                      )}
                    </View>
                    <View style={styles.profileSheetMeta}>
                      <Text style={styles.profileSheetName}>{displayName}</Text>
                      <View style={styles.verifiedTag}>
                        <ShieldCheck size={13} color={Colors.success} />
                        <Text style={styles.verifiedTagText}>{t('customerVerifiedAccount')}</Text>
                      </View>
                    </View>
                  </View>

                  <View style={styles.profileInfoCard}>
                    <View style={styles.profileInfoRow}>
                      <MapPin size={15} color={Colors.primary} />
                      <Text style={styles.profileInfoText}>
                        {snapshot.address || snapshot.customer_profile?.area || snapshot.job.area}
                      </Text>
                    </View>
                    {snapshot.customer_profile?.member_since ? (
                      <View style={styles.profileInfoRow}>
                        <Calendar size={15} color={Colors.secondary} />
                        <Text style={styles.profileInfoText}>
                          {t('customerMemberSince')}{' '}
                          {(() => {
                            const d = new Date(snapshot.customer_profile.member_since);
                            if (Number.isNaN(d.getTime())) return '';
                            try {
                              return d.toLocaleDateString(`${language}-LK`, {
                                month: 'short',
                                year: 'numeric',
                              });
                            } catch {
                              return d.toLocaleDateString();
                            }
                          })()}
                        </Text>
                      </View>
                    ) : null}
                    {snapshot.customer_profile?.completed_bookings !== undefined ? (
                      <View style={styles.profileInfoRow}>
                        <Briefcase size={15} color={Colors.amber} />
                        <Text style={styles.profileInfoText}>
                          {snapshot.customer_profile.completed_bookings} {t('customerCompletedBookings')}
                        </Text>
                      </View>
                    ) : null}
                    <View style={styles.profileInfoRow}>
                      {(snapshot.customer_profile?.contact_preference ?? snapshot.job.contact_preference) === 'whatsapp' ? (
                        <MessageCircle size={15} color={Colors.success} />
                      ) : (
                        <Phone size={15} color={Colors.primary} />
                      )}
                      <Text style={styles.profileInfoText}>
                        {t('preferredContactTitle')}:{' '}
                        {t(
                          contactPreferenceLabelKey(
                            snapshot.customer_profile?.contact_preference ?? snapshot.job.contact_preference
                          )
                        )}
                      </Text>
                    </View>
                    {snapshot.customer_profile?.phone ? (
                      <View style={styles.profileInfoRow}>
                        <Phone size={15} color={Colors.textPrimary} />
                        <Text style={styles.profileInfoText}>
                          {formatSriLankaDisplayPhone(snapshot.customer_profile.phone)}
                        </Text>
                      </View>
                    ) : awaitingWorker ? (
                      <View style={styles.profileInfoRow}>
                        <Lock size={14} color={Colors.textMuted} />
                        <Text style={styles.profileInfoText}>{t('contactMethodLockedHint')}</Text>
                      </View>
                    ) : null}
                  </View>

                  {snapshot.customer_profile?.phone ? (
                    <View style={styles.requestActionRow}>
                      <Pressable
                        onPress={() => {
                          hapticLight();
                          void openPhoneDialer(snapshot.customer_profile?.phone);
                        }}
                        style={[styles.sheetContactBtn, styles.sheetCallBtn]}>
                        <Phone size={15} color={Colors.primary} />
                        <Text style={styles.sheetCallText}>{t('callCustomerBtn')}</Text>
                      </Pressable>
                      <Pressable
                        onPress={() => {
                          hapticLight();
                          void openWhatsAppChat(
                            snapshot.customer_profile?.phone,
                            `Hi ${displayName}, reaching out regarding your Baas booking (${snapshot.job.title}).`
                          );
                        }}
                        style={[styles.sheetContactBtn, styles.sheetWaBtn]}>
                        <MessageCircle size={15} color={Colors.textInverse} />
                        <Text style={styles.sheetWaText}>{t('whatsappCustomerBtn')}</Text>
                      </Pressable>
                    </View>
                  ) : null}

                  <Button
                    label={t('directRequestDetails')}
                    onPress={() => {
                      setCustomerSheetOpen(false);
                      router.push({ pathname: '/booking-detail', params: { requestId: id } });
                    }}
                  />
                </View>
              ) : null}
            </BottomSheetModal>

            {/* Decline Request Sheet (for workers in chat) */}
            <BottomSheetModal
              visible={declineSheetOpen && Boolean(worker)}
              onClose={() => setDeclineSheetOpen(false)}
              avoidKeyboard>
              <View style={styles.sheetHeader}>
                <View style={styles.sheetTitleGroup}>
                  <View style={[styles.sheetBadge, { backgroundColor: Colors.dangerBg }]}>
                    <XCircle size={17} color={Colors.danger} />
                  </View>
                  <Text style={styles.sheetTitle}>{t('chatDeclineSheetTitle')}</Text>
                </View>
                <Pressable
                  onPress={() => setDeclineSheetOpen(false)}
                  style={styles.sheetCloseBtn}>
                  <X size={18} color={Colors.textPrimary} />
                </Pressable>
              </View>
              <View style={styles.sheetBody}>
                <Text style={styles.declineHint}>{t('chatDeclineSheetHint')}</Text>
                <Input
                  label={t('directReasonOptional')}
                  value={declineReason}
                  onChangeText={setDeclineReason}
                  maxLength={1000}
                  multiline
                />
                <View style={styles.requestActionRow}>
                  <Button
                    label={t('back')}
                    variant="outline"
                    disabled={Boolean(pending)}
                    onPress={() => setDeclineSheetOpen(false)}
                    style={styles.requestActionBtn}
                  />
                  <Button
                    label={t('chatDeclineShort')}
                    variant="danger"
                    loading={pending === 'reject_request'}
                    disabled={Boolean(pending)}
                    onPress={async () => {
                      if (await run('reject_request', { content: declineReason })) {
                        setDeclineSheetOpen(false);
                      }
                    }}
                    style={styles.requestActionBtn}
                  />
                </View>
              </View>
            </BottomSheetModal>

            {/* Report Issue to Admins Sheet */}
            <BottomSheetModal
              visible={reportSheetOpen}
              onClose={() => setReportSheetOpen(false)}
              avoidKeyboard>
              <View style={styles.sheetHeader}>
                <View style={styles.sheetTitleGroup}>
                  <View style={[styles.sheetBadge, { backgroundColor: Colors.dangerBg }]}>
                    <Flag size={16} color={Colors.danger} />
                  </View>
                  <Text style={styles.sheetTitle}>{t('reportIssueSheetTitle')}</Text>
                </View>
                <Pressable
                  onPress={() => setReportSheetOpen(false)}
                  style={styles.sheetCloseBtn}>
                  <X size={18} color={Colors.textPrimary} />
                </Pressable>
              </View>
              <View style={styles.sheetBody}>
                <Text style={styles.declineHint}>{t('reportIssueHint')}</Text>
                {reportStatusBanner === 'error' ? (
                  <StatusBanner message={t('directActionFailed')} tone="error" />
                ) : null}
                <View style={styles.reportReasonsGrid}>
                  {(
                    [
                      'reportReasonDispute',
                      'reportReasonBehavior',
                      'reportReasonOffPlatform',
                      'reportReasonSpam',
                    ] as const
                  ).map((key) => {
                    const active = reportReasonKey === key;
                    return (
                      <Pressable
                        key={key}
                        onPress={() => {
                          hapticSelect();
                          setReportReasonKey(key);
                        }}
                        style={[styles.reportReasonChip, active && styles.reportReasonChipActive]}>
                        <Text
                          style={[
                            styles.reportReasonChipText,
                            active && styles.reportReasonChipTextActive,
                          ]}>
                          {t(key)}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
                <Input
                  label={t('issueReportDetailsLabel')}
                  value={reportDetails}
                  onChangeText={setReportDetails}
                  placeholder={t('issueReportDetailsPlaceholder')}
                  maxLength={1000}
                  multiline
                />
                <Button
                  label={t('sendIssueReportBtn')}
                  variant="danger"
                  loading={reportBusy}
                  disabled={!reportDetails.trim() || reportBusy}
                  onPress={async () => {
                    if (!reportDetails.trim() || reportBusy) return;
                    hapticLight();
                    setReportBusy(true);
                    setReportStatusBanner(null);
                    try {
                      await submitBookingIssueReport(
                        client,
                        id,
                        randomUUID(),
                        t(reportReasonKey),
                        reportDetails
                      );
                      setReportDetails('');
                      setReportSheetOpen(false);
                      setReportStatusBanner('sent');
                      await refresh(true);
                    } catch {
                      setReportStatusBanner('error');
                    } finally {
                      setReportBusy(false);
                    }
                  }}
                />
              </View>
            </BottomSheetModal>

            {snapshot && !worker ? (
              <ReviewWorkerSheet
                visible={reviewSheetOpen}
                jobId={id}
                workerName={snapshot.worker_profile?.full_name || snapshot.job.request_worker_name}
                workerAvatar={displayAvatar}
                workerRole={snapshot.worker_profile?.category_name}
                verified={Boolean(snapshot.worker_profile?.is_verified ?? directoryWorker?.is_verified)}
                onClose={() => setReviewSheetOpen(false)}
                onSubmitted={(rev) => {
                  setLocalReview(rev);
                  void refresh(true);
                }}
              />
            ) : null}
          </>
        ) : null}
      </KeyboardAvoidingView>
    </View>
  );
}

// QUOTATION MESSAGE CARD
function QuotationMessage({
  quotation,
  isLatest,
  canRespond,
  depositRequired,
  acceptAndPay,
  pending,
  onAccept,
  onDecline,
  displaySchedule,
}: {
  quotation: BookingQuotation;
  isLatest: boolean;
  canRespond: boolean;
  depositRequired: boolean;
  acceptAndPay: boolean;
  pending: DirectBookingAction | null;
  onAccept: () => void;
  onDecline: () => void;
  displaySchedule: (value: string) => string;
}) {
  const { t } = useLanguage();

  const isOldQuote = !isLatest || quotation.decision === 'declined';
  const isAcceptedQuote = quotation.decision === 'accepted' && isLatest;

  const statusKey =
    quotation.decision === 'accepted'
      ? 'directQuoteAccepted'
      : quotation.decision === 'declined'
        ? 'directQuoteDeclined'
        : isLatest
          ? 'directQuotePending'
          : 'quoteOutdatedRedBadge';

  return (
    <View style={styles.quoteMessageRow}>
      <View
        style={[
          styles.quoteCard,
          isAcceptedQuote && styles.quoteCardAccepted,
          isOldQuote && styles.quoteCardOutdated,
        ]}>
        <View style={styles.quoteHeader}>
          <View style={styles.quoteTitleGroup}>
            <View style={[styles.quoteIcon, isOldQuote && styles.quoteIconOutdated]}>
              {isOldQuote ? (
                <XCircle size={16} color={Colors.danger} />
              ) : (
                <CheckCircle2
                  size={16}
                  color={isAcceptedQuote ? Colors.success : Colors.primary}
                />
              )}
            </View>
            <Text style={[styles.quoteTitle, isOldQuote && styles.quoteTitleOutdated]}>
              {t('directQuoteVersion')} {quotation.version}
            </Text>
          </View>

          <View
            style={[
              styles.quoteStatus,
              isAcceptedQuote && styles.quoteStatusAccepted,
              isOldQuote && styles.quoteStatusDeclined,
            ]}>
            <Text
              style={[
                styles.quoteStatusText,
                (isAcceptedQuote || isOldQuote) && styles.quoteStatusTextInverse,
              ]}>
              {t(statusKey).toUpperCase()}
            </Text>
          </View>
        </View>

        {!isLatest && quotation.decision !== 'accepted' ? (
          <View style={styles.quoteOutdatedBanner}>
            <Text style={styles.quoteOutdatedBannerText}>{t('quoteOutdatedHint')}</Text>
          </View>
        ) : null}

        <Text style={styles.quoteDescription}>{quotation.work_description}</Text>

        <View style={styles.quoteMetaRow}>
          <View style={styles.quoteMetaLabel}>
            <Clock3 size={14} color={Colors.textSecondary} />
            <Text style={styles.quoteMetaText}>{t('directDuration')}</Text>
          </View>
          <Text style={styles.quoteMetaValue}>
            {quotation.duration_minutes} {t('directMinutes')}
          </Text>
        </View>

        {quotation.proposed_schedule ? (
          <View style={styles.quoteMetaRow}>
            <View style={styles.quoteMetaLabel}>
              <CalendarClock size={14} color={Colors.textSecondary} />
              <Text style={styles.quoteMetaText}>{t('directProposedSchedule')}</Text>
            </View>
            <Text style={styles.quoteMetaValue}>
              {displaySchedule(quotation.proposed_schedule)}
            </Text>
          </View>
        ) : null}

        {quotation.notes ? (
          <View style={styles.quoteNotes}>
            <Text style={styles.quoteMetaText}>{t('directNotes')}</Text>
            <Text style={styles.quoteDescription}>{quotation.notes}</Text>
          </View>
        ) : null}

        <View style={[styles.quoteTotalRow, isOldQuote && styles.quoteTotalRowOutdated]}>
          <Text style={styles.quoteTotalLabel}>{t('totalEstimate')}</Text>
          <Text style={[styles.quoteTotal, isOldQuote && styles.quoteTotalOutdated]}>
            {formatLkrMinorUnits(Math.round(quotation.total_lkr * 100))}
          </Text>
        </View>

        {quotation.deposit_minor_units != null ? (
          <View style={styles.quoteMetaRow}>
            <Text style={styles.quoteMetaText}>{t('directPaymentDeposit')}</Text>
            <Text style={styles.quoteMetaValue}>
              {formatLkrMinorUnits(quotation.deposit_minor_units)}
            </Text>
          </View>
        ) : null}

        {quotation.decision === 'accepted' ? (
          <View style={styles.quoteDecision}>
            <CheckCircle2 size={18} color={Colors.success} />
            <View style={styles.quoteDecisionCopy}>
              <Text style={styles.quoteDecisionTitle}>{t('acceptedUpper')}</Text>
              <Text style={styles.quoteMetaText}>{t('approvedStatus')}</Text>
            </View>
          </View>
        ) : null}

        {quotation.decision === 'declined' ? (
          <View style={[styles.quoteDecision, styles.quoteDecisionDeclined]}>
            <XCircle size={18} color={Colors.danger} />
            <Text style={styles.quoteDecisionTitleDeclined}>{t('declinedUpper')}</Text>
          </View>
        ) : null}

        {canRespond && depositRequired ? (
          <StatusBanner message={t('directDepositNeedsQuote')} tone="info" />
        ) : null}
        {canRespond ? (
          <View style={styles.quoteActions}>
            {!depositRequired ? (
              <Button
                label={t(acceptAndPay ? 'directAcceptAndPayDeposit' : 'directAcceptQuote')}
                disabled={Boolean(pending)}
                loading={pending === 'accept_quotation'}
                onPress={onAccept}
                style={styles.quoteActionButton}
              />
            ) : null}
            <Button
              label={t('directDeclineQuote')}
              variant="outline"
              disabled={Boolean(pending)}
              loading={pending === 'decline_quotation'}
              onPress={onDecline}
              style={styles.quoteActionButton}
            />
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  fill: { flex: 1 },
  header: {
    minHeight: 64,
    paddingHorizontal: Spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    gap: Spacing.sm,
  },
  headerButton: {
    width: 40,
    height: 40,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerPerson: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    minWidth: 0,
    paddingHorizontal: 4,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Colors.surfaceTint,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    flexShrink: 0,
  },
  avatarImg: {
    width: '100%',
    height: '100%',
  },
  avatarText: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 13,
    color: Colors.primary,
  },
  headerCopy: {
    flex: 1,
    minWidth: 0,
  },
  headerNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  headerName: {
    flexShrink: 1,
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.body,
    color: Colors.textPrimary,
  },
  headerSubtitle: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 11,
    color: Colors.primaryBright,
  },
  centerState: {
    flex: 1,
    justifyContent: 'center',
    padding: Spacing.xl,
    gap: Spacing.md,
  },
  dayDivider: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.md,
    paddingTop: Spacing.md,
  },
  dayLine: { height: 1, width: 28, backgroundColor: Colors.border },
  dayText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 10,
    letterSpacing: 0.7,
    color: Colors.textMuted,
  },
  chatCanvas: {
    flex: 1,
    backgroundColor: '#F3F6FB',
  },
  reviewDoneStrip: {
    marginHorizontal: Spacing.md,
    marginTop: Spacing.xs,
    marginBottom: Spacing.xs,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 7,
    borderRadius: Radii.pill,
    backgroundColor: Colors.warningBg,
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  reviewDoneStripText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 12,
    color: Colors.textPrimary,
  },
  messageList: {
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.md,
    paddingBottom: Spacing.lg,
    gap: Spacing.sm,
  },
  messageRow: {
    width: '100%',
    alignItems: 'flex-start',
    gap: 4,
  },
  messageRowMine: { alignItems: 'flex-end' },
  messageBubble: {
    maxWidth: '82%',
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 8,
    borderRadius: 18,
    gap: 4,
  },
  theirBubble: {
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
    borderBottomLeftRadius: 4,
  },
  myBubble: {
    backgroundColor: Colors.primaryBright,
    borderBottomRightRadius: 4,
  },
  bubbleFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 4,
    marginTop: 1,
  },
  bubbleTime: {
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: 10,
    color: Colors.textMuted,
  },
  bubbleTimeMine: {
    color: 'rgba(255,255,255,0.78)',
  },
  messageText: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.callout,
    lineHeight: 20,
    color: Colors.textPrimary,
  },
  myMessageText: { color: Colors.textInverse },
  translatedTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingTop: 4,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  translatedTagMine: {
    borderTopColor: 'rgba(255,255,255,0.24)',
  },
  translatedTagText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 10.5,
    color: Colors.primary,
  },
  translatedTagTextMine: {
    color: 'rgba(255,255,255,0.9)',
  },
  messageMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingHorizontal: 3,
  },
  messageMetaRowMine: {
    flexDirection: 'row-reverse',
  },
  messageTime: {
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: 10.5,
    color: Colors.textMuted,
  },
  translateActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  translatePillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radii.pill,
    backgroundColor: Colors.surfaceTint,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
  },
  aiLink: {
    color: Colors.primary,
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 10.5,
  },
  emptyText: {
    textAlign: 'center',
    padding: Spacing.xl,
    color: Colors.textSecondary,
    fontFamily: Typography.fonts.bodyRegular,
  },
  adminNoticeWrap: {
    width: '100%',
    gap: 5,
    marginVertical: 4,
  },
  adminNoticeCard: {
    width: '100%',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
    borderLeftWidth: 3.5,
    borderLeftColor: Colors.primaryBright,
    backgroundColor: Colors.surfaceTint,
    paddingHorizontal: Spacing.md + 2,
    paddingVertical: Spacing.md,
    gap: 6,
  },
  adminNoticeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  adminHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  reportHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  adminNoticeTime: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: 11,
    color: Colors.textMuted,
  },
  adminNoticeSender: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: 13,
    color: Colors.primary,
  },
  adminNoticeBody: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.callout,
    lineHeight: 20,
    color: Colors.textPrimary,
  },
  issueReportCard: {
    width: '100%',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    borderLeftWidth: 3.5,
    borderLeftColor: Colors.danger,
    backgroundColor: Colors.surface,
    paddingHorizontal: Spacing.md + 2,
    paddingVertical: Spacing.md,
    gap: 6,
  },
  issueReportBadgeText: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: 13,
    color: Colors.danger,
  },
  reportPrivateHint: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: 11,
    color: Colors.textMuted,
    marginTop: 2,
  },
  reportReasonsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  reportReasonChip: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  reportReasonChipActive: {
    borderColor: Colors.danger,
    backgroundColor: Colors.dangerBg,
  },
  reportReasonChipText: {
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: 12,
    color: Colors.textSecondary,
  },
  reportReasonChipTextActive: {
    fontFamily: Typography.fonts.bodySemiBold,
    color: Colors.danger,
  },
  loadOlder: { alignSelf: 'center' },
  quoteMessageRow: { width: '100%', alignItems: 'stretch' },
  quoteCard: {
    width: '100%',
    padding: Spacing.lg,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
    backgroundColor: Colors.surfaceTint,
    gap: Spacing.md,
  },
  quoteCardAccepted: {
    borderColor: Colors.successBorder,
    backgroundColor: Colors.successBg,
  },
  quoteCardOutdated: {
    borderColor: Colors.borderError,
    backgroundColor: Colors.dangerBg,
    borderWidth: 1.25,
  },
  quoteHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  quoteTitleGroup: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  quoteIcon: {
    width: 28,
    height: 28,
    borderRadius: 9,
    backgroundColor: Colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quoteIconOutdated: {
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.borderError,
  },
  quoteTitle: {
    flex: 1,
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.callout,
    color: Colors.primary,
  },
  quoteTitleOutdated: {
    color: Colors.danger,
  },
  quoteOutdatedBanner: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.borderError,
  },
  quoteOutdatedBannerText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 11.5,
    color: Colors.danger,
  },
  quoteStatus: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: Radii.pill,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
  },
  quoteStatusAccepted: { backgroundColor: Colors.success, borderColor: Colors.success },
  quoteStatusDeclined: { backgroundColor: Colors.danger, borderColor: Colors.danger },
  quoteStatusText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 9,
    letterSpacing: 0.5,
    color: Colors.primary,
  },
  quoteStatusTextInverse: { color: Colors.textInverse },
  quoteDescription: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.callout,
    lineHeight: 20,
    color: Colors.textPrimary,
  },
  quoteMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: Spacing.md,
  },
  quoteMetaLabel: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  quoteMetaText: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.caption,
    color: Colors.textSecondary,
  },
  quoteMetaValue: {
    flexShrink: 1,
    textAlign: 'right',
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.caption,
    color: Colors.textPrimary,
  },
  quoteNotes: {
    borderTopWidth: 1,
    borderTopColor: Colors.accentBorder,
    paddingTop: Spacing.sm,
    gap: Spacing.xs,
  },
  quoteTotalRow: {
    borderTopWidth: 1,
    borderTopColor: Colors.accentBorder,
    paddingTop: Spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  quoteTotalRowOutdated: {
    borderTopColor: Colors.borderError,
  },
  quoteTotalLabel: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
  },
  quoteTotal: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 18,
    color: Colors.success,
  },
  quoteTotalOutdated: {
    color: Colors.danger,
    textDecorationLine: 'line-through',
  },
  quoteDecision: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    padding: Spacing.sm,
    borderRadius: Radii.input,
    borderWidth: 1,
    borderColor: Colors.successBorder,
    backgroundColor: Colors.background,
  },
  quoteDecisionDeclined: { borderColor: Colors.errorBorder },
  quoteDecisionCopy: { flex: 1, gap: 2 },
  quoteDecisionTitle: {
    fontFamily: Typography.fonts.headingBold,
    color: Colors.success,
    letterSpacing: 0.6,
  },
  quoteDecisionTitleDeclined: {
    fontFamily: Typography.fonts.headingBold,
    color: Colors.danger,
    letterSpacing: 0.6,
  },
  quoteActions: { gap: Spacing.sm },
  quoteActionButton: {
    height: 'auto',
    minHeight: 44,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.sm,
  },
  feedback: { paddingHorizontal: Spacing.lg, paddingBottom: Spacing.xs },
  closedNotice: { padding: Spacing.lg, borderTopWidth: 1, borderTopColor: Colors.border },
  composer: {
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.sm,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    backgroundColor: Colors.background,
  },
  composerRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 6,
    paddingHorizontal: 6,
    paddingVertical: 5,
    borderRadius: 26,
    backgroundColor: Colors.surfaceMuted,
  },
  quoteButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.surfaceTint,
  },
  composerInput: {
    flex: 1,
    minHeight: 38,
    maxHeight: 100,
    paddingVertical: 8,
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
  },
  sendButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: Colors.primaryBright,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendButtonDisabled: { opacity: 0.45 },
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
  sheetTitleGroup: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  sheetBadge: {
    width: 34,
    height: 34,
    borderRadius: 12,
    backgroundColor: Colors.surfaceTint,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetTitle: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.h3,
    color: Colors.textPrimary,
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
  },
  sheetBody: {
    padding: Spacing.xl,
    gap: Spacing.md,
  },
  sourceSnippetBox: {
    padding: Spacing.md,
    borderRadius: Radii.input,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  sourceSnippetText: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.caption,
    color: Colors.textSecondary,
    lineHeight: 18,
  },
  langOptionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: Spacing.md,
    borderRadius: 16,
    borderWidth: 1.25,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  langOptionCardActive: {
    borderColor: Colors.primaryBright,
    backgroundColor: Colors.surfaceTint,
  },
  langOptionCopy: {
    gap: 2,
  },
  langOptionTitle: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: Typography.sizes.body,
    color: Colors.textPrimary,
  },
  langOptionSub: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.caption,
    color: Colors.textSecondary,
  },
  aiSheet: {
    padding: Spacing.xl,
    gap: Spacing.md,
  },
  aiHint: {
    color: Colors.textSecondary,
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.caption,
  },
  aiLangSection: {
    gap: 6,
  },
  aiSectionLabel: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 11.5,
    color: Colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  aiLangRow: {
    flexDirection: 'row',
    gap: Spacing.xs,
  },
  aiLangPill: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    alignItems: 'center',
  },
  aiLangPillActive: {
    borderColor: Colors.primaryBright,
    backgroundColor: Colors.surfaceTint,
  },
  aiLangPillText: {
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: Typography.sizes.caption,
    color: Colors.textSecondary,
  },
  aiLangPillTextActive: {
    fontFamily: Typography.fonts.headingSemiBold,
    color: Colors.primary,
  },
  aiIntentGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: Spacing.sm,
  },
  aiIntentCard: {
    width: '48.5%',
    padding: Spacing.md,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    gap: Spacing.xs,
  },
  aiIntentCardActive: {
    borderColor: Colors.primaryBright,
    backgroundColor: Colors.surfaceTint,
  },
  aiIntentIcon: {
    width: 30,
    height: 30,
    borderRadius: 10,
    backgroundColor: Colors.surfaceTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  aiIntentIconActive: {
    backgroundColor: Colors.primaryBright,
  },
  aiIntentLabel: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: Typography.sizes.caption,
    color: Colors.textPrimary,
    lineHeight: 17,
  },
  aiIntentLabelActive: {
    color: Colors.primary,
  },
  aiLoadingBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    padding: Spacing.md,
    borderRadius: 14,
    backgroundColor: Colors.surfaceTint,
  },
  aiLoadingText: {
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: Typography.sizes.caption,
    color: Colors.primary,
  },
  aiPreviewCard: {
    padding: Spacing.md,
    borderRadius: 18,
    borderWidth: 1.25,
    borderColor: Colors.accentBorder,
    backgroundColor: Colors.surfaceTint,
    gap: Spacing.sm,
  },
  aiPreviewHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  aiRegenPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: Radii.pill,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
  },
  aiRegenText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 11,
    color: Colors.primary,
  },
  aiPreviewInput: {
    minHeight: 84,
    borderRadius: Radii.input,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
    backgroundColor: Colors.background,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
    textAlignVertical: 'top',
  },
  profileSheetTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  profileSheetAvatar: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: Colors.surfaceTint,
    borderWidth: 1.5,
    borderColor: Colors.accentBorder,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  profileSheetMeta: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  profileSheetName: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 20,
    color: Colors.textPrimary,
  },
  verifiedTag: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: Radii.pill,
    backgroundColor: Colors.successBg,
    borderWidth: 1,
    borderColor: Colors.successBorder,
  },
  verifiedTagText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 11,
    color: Colors.success,
  },
  profileInfoCard: {
    padding: Spacing.md,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    gap: Spacing.sm,
  },
  profileInfoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  profileInfoText: {
    flex: 1,
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
  },
  requestActionCard: {
    marginHorizontal: Spacing.md,
    marginTop: Spacing.sm,
    padding: Spacing.md,
    borderRadius: Radii.card,
    backgroundColor: Colors.surfaceTint,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
    gap: 8,
  },
  requestCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  requestNewBadge: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: Radii.pill,
    backgroundColor: Colors.primaryBright,
  },
  requestNewBadgeText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 10.5,
    color: Colors.textInverse,
    letterSpacing: 0.3,
  },
  overviewLinkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  overviewLinkText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 12,
    color: Colors.primary,
  },
  requestCardTitle: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.body,
    color: Colors.textPrimary,
  },
  requestCardDesc: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.caption,
    lineHeight: 18,
    color: Colors.textSecondary,
  },
  requestMetaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  requestMetaChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: Radii.pill,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
  },
  requestMetaText: {
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: 11,
    color: Colors.textPrimary,
  },
  requestActionRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginTop: 2,
  },
  requestActionBtn: {
    flex: 1,
  },
  declineActionBtn: {
    borderColor: Colors.borderError,
  },
  statusStrip: {
    marginHorizontal: Spacing.md,
    marginTop: Spacing.sm,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: Radii.input,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  statusStripCopy: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minWidth: 0,
  },
  statusStripText: {
    flex: 1,
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: 12,
    color: Colors.textPrimary,
  },
  stripActionPill: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: Radii.pill,
    backgroundColor: Colors.primary,
    flexShrink: 0,
  },
  stripActionPillText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 11.5,
    color: Colors.textInverse,
  },
  declineHint: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.callout,
    lineHeight: 20,
    color: Colors.textSecondary,
  },
  statusDockCard: {
    marginHorizontal: Spacing.md,
    marginTop: Spacing.sm,
    marginBottom: 4,
    padding: Spacing.md,
    borderRadius: 18,
    borderWidth: 1,
    gap: Spacing.sm,
  },
  statusDockTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  statusDockIconBadge: {
    width: 34,
    height: 34,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  statusDockCopy: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  statusDockHeadline: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 13.5,
    color: Colors.textPrimary,
  },
  statusDockSub: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: 11.5,
    color: Colors.textSecondary,
  },
  overviewChipBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: Radii.pill,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
    flexShrink: 0,
  },
  dockActionsRow: {
    flexDirection: 'row',
    gap: Spacing.xs,
    paddingTop: 2,
  },
  dockPrimaryBtn: {
    flex: 1,
    height: 38,
    borderRadius: Radii.pill,
    backgroundColor: Colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 12,
  },
  dockPrimaryBtnText: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: 12.5,
    color: Colors.textInverse,
  },
  dockOutlineBtn: {
    flex: 1,
    height: 38,
    borderRadius: Radii.pill,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 12,
  },
  dockOutlineBtnText: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: 12.5,
    color: Colors.primary,
  },
  dockRatedPill: {
    flex: 1,
    height: 36,
    borderRadius: Radii.pill,
    backgroundColor: Colors.warningBg,
    borderWidth: 1,
    borderColor: '#FDE68A',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  dockRatedText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 12,
    color: Colors.textPrimary,
  },
  stripActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 0,
  },
  stripSecondaryPill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radii.pill,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
  },
  stripSecondaryPillText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 11.5,
    color: Colors.primary,
  },
  completionCard: {
    width: '100%',
    padding: Spacing.lg,
    borderRadius: 20,
    backgroundColor: Colors.successBg,
    borderWidth: 1,
    borderColor: Colors.successBorder,
    gap: Spacing.md,
  },
  completionCardTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.md,
  },
  completionCheckBadge: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.successBorder,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  completionCopy: {
    flex: 1,
    gap: 2,
  },
  completionCardTitle: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
  },
  completionCardSub: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: 12,
    lineHeight: 17,
    color: Colors.textSecondary,
  },
  completionMetaBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.successBorder,
  },
  completionJobTitle: {
    flex: 1,
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.caption,
    color: Colors.textPrimary,
  },
  completionAmount: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.callout,
    color: Colors.success,
  },
  sheetContactBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 44,
    borderRadius: Radii.pill,
  },
  sheetCallBtn: {
    backgroundColor: Colors.surfaceTint,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
  },
  sheetCallText: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.primary,
  },
  sheetWaBtn: {
    backgroundColor: Colors.success,
  },
  sheetWaText: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.textInverse,
  },
});
