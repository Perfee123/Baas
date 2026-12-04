
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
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
  CalendarClock,
  CheckCircle2,
  Clock3,
  FileText,
  Info,
  Send,
  Sparkles,
  Wallet,
  X,
  XCircle,
} from 'lucide-react-native';

import { Button } from '@/components/ui/Button';
import { BottomSheetModal } from '@/components/ui/BottomSheetModal';
import { Input } from '@/components/ui/Input';
import { ConstructionLoader } from '@/components/ui/ConstructionLoader';
import { StatusBanner } from '@/components/ui/StatusBanner';
import { Colors, Radii, Spacing, Typography } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { useLanguage } from '@/context/LanguageContext';
import { aiErrorLabel, replyLabels, requestBookingAssistant } from '@/lib/bookingAssistant';
import { replyActions, type AiQuote, type ReplyAction } from '@/supabase/functions/booking-assistant/contract';
import type { TranslationKey } from '@/constants/translations';

import {
  getDirectBooking,
  getBookingPaymentPreview,
  listBookingMessages,
  parseBookingSchedule,
  type BookingMessage,
  type BookingPayload,
} from '@/lib/directBookings';

import type {
  BookingQuotation,
  DirectBookingAction,
  SimulatedPaymentStage,
} from '@/types/database';

import { formatLkrMinorUnits } from '@/utils/validation';
import {
  useDirectBookingAction,
  useFocusedBookingQuery,
} from './useDirectBookings';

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
    };

export function DirectBookingChat({ id }: { id: string }) {
  const { sessionId } = useAuth();

  return <ScopedChat key={`${sessionId}:${id}`} id={id} />;
}

function ScopedChat({ id }: { id: string }) {
  const { client, profile } = useAuth();
  const { t, language } = useLanguage();

  const insets = useSafeAreaInsets();
  const router = useRouter();
  const isWeb = Platform.OS === 'web';
  const listRef = useRef<FlatList<TimelineItem>>(null);
  const followLatest = useRef(true);

  const [draft, setDraft] = useState('');
  const [olderMessages, setOlderMessages] = useState<BookingMessage[]>([]);
  const [olderHasMore, setOlderHasMore] = useState<boolean | null>(null);
  const [loadingOlder, setLoadingOlder] = useState(false);

  const [quoteComposerOpen, setQuoteComposerOpen] = useState(false);
  const [translations, setTranslations] = useState<Record<string, { text: string; visible: boolean }>>({});
  const [assistantError, setAssistantError] = useState<TranslationKey>();
  const [assistantBusy, setAssistantBusy] = useState(false);
  const [translatingMessage, setTranslatingMessage] = useState<string>();
  const [replyOpen, setReplyOpen] = useState(false);
  const [replyPreview, setReplyPreview] = useState('');
  const assistantLock = useRef(false);

  async function runAssistant(options: Parameters<typeof requestBookingAssistant>[3]) {
    if (assistantLock.current) return;
    assistantLock.current = true;
    setAssistantBusy(true);
    setAssistantError(undefined);
    try {
      return await requestBookingAssistant(client, id, language, options);
    } catch (error) {
      setAssistantError(aiErrorLabel(error));
    } finally {
      assistantLock.current = false;
      setAssistantBusy(false);
    }
  }

  async function toggleTranslation(message: BookingMessage) {
    const key = message.id + ':' + language;
    const cached = translations[key];
    if (cached) {
      setTranslations((all) => ({ ...all, [key]: { ...cached, visible: !cached.visible } }));
      return;
    }
    if (assistantLock.current) return;
    setTranslatingMessage(message.id);
    try {
      const result = await runAssistant({ mode: 'translate', messageId: message.id });
      if (result?.text) setTranslations((all) => ({ ...all, [key]: { text: result.text, visible: true } }));
    } finally {
      setTranslatingMessage(undefined);
    }
  }

  async function generateReply(action: ReplyAction) {
    const result = await runAssistant({ mode: 'reply', action });
    if (result?.text) setReplyPreview(result.text);
  }

  // Load booking information, quotations and messages.
  const read = useCallback(async () => {
    const [snapshot, page] = await Promise.all([
      getDirectBooking(client, id),
      listBookingMessages(client, id),
    ]);

    return snapshot
      ? { snapshot, ...page }
      : null;
  }, [client, id]);

  const {
    data,
    loading,
    failed,
    refreshing,
    refresh,
  } = useFocusedBookingQuery(read, 7000);

  const { run, feedback, pending } =
    useDirectBookingAction(id, refresh);

  // Merge older and current messages without duplicates.
  const messages = useMemo(() => {
    const unique = new Map<string, BookingMessage>();

    [...olderMessages, ...(data?.messages ?? [])].forEach(message => {
      unique.set(message.id, message);
    });

    return [...unique.values()].sort(
      (a, b) =>
        Date.parse(b.created_at) - Date.parse(a.created_at)
    );
  }, [data?.messages, olderMessages]);

  // Messages and quotations share one conversation timeline.
  const timeline = useMemo<TimelineItem[]>(() => {
    if (!data) return [];

    return [
      ...messages.map(message => ({
        type: 'message' as const,
        id: message.id,
        created_at: message.created_at,
        message,
      })),

      ...data.snapshot.quotations.map(quotation => ({
        type: 'quotation' as const,
        id: quotation.id,
        created_at: quotation.created_at,
        quotation,
      })),
    ].sort(
      (a, b) =>
        Date.parse(b.created_at) - Date.parse(a.created_at)
    );
  }, [data, messages]);

  const displayedTimeline = useMemo(
    () => isWeb ? [...timeline].reverse() : timeline,
    [isWeb, timeline],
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
  const paymentPreview = customerOwnsBooking ? getBookingPaymentPreview(snapshot?.job.status, snapshot?.payment) : null;
  const paymentAction = paymentPreview?.stage === 'deposit' ? 'directPayDeposit' : 'directPayBalance';

  function openPayment(stage: SimulatedPaymentStage) {
    router.push({ pathname: '/booking-detail', params: { requestId: id, payment: stage } });
  }

  const closed = snapshot
    ? ['cancelled', 'rejected', 'completed'].includes(
        snapshot.job.status
      )
    : false;

  // Only an accepted worker can send or revise quotations.
  const canSendQuote = Boolean(
    worker &&
    snapshot?.job.worker_accepted_at &&
    (
      snapshot.job.status === 'discussing' ||
      snapshot.job.status === 'awaiting_deposit'
    )
  );

  const latestQuote = snapshot?.quotations[0];

  const displayName = snapshot
    ? worker
      ? t('directCustomer')
      : snapshot.job.request_worker_name
    : t('chatsTitle');

  const initials =
    displayName.trim().slice(0, 2).toUpperCase() || 'BA';

  const displayTime = (value: string) =>
    new Date(value).toLocaleTimeString(`${language}-LK`, {
      hour: 'numeric',
      minute: '2-digit',
      timeZone: 'Asia/Colombo',
    });

  const displaySchedule = (value: string) =>
    new Date(value).toLocaleString(`${language}-LK`, {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: 'Asia/Colombo',
    });

  // Load previous messages.
  async function loadEarlier() {
    const oldest = messages[messages.length - 1];

    if (!oldest || loadingOlder) return;

    setLoadingOlder(true);

    try {
      const page = await listBookingMessages(
        client,
        id,
        oldest
      );

      setOlderMessages(current => {
        const unique = new Map<string, BookingMessage>();

        [...current, ...page.messages].forEach(message => {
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

  // Send normal chat message.
  async function sendMessage() {
    const content = draft.trim();

    if (!content || pending) return;

    followLatest.current = true;
    if (
      await run('send_message', { content })
    ) {
      setDraft('');
    }
  }

  function goBack() {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace(
        worker
          ? '/(worker)/worker-chats'
          : '/(tabs)/chats'
      );
    }
  }

  // Render message or quotation.
  function renderItem({ item }: { item: TimelineItem }) {
    if (item.type === 'quotation' && snapshot) {
      const isLatest =
        snapshot.quotations[0]?.id === item.quotation.id;

      const canRespond =
        customerOwnsBooking &&
        isLatest &&
        snapshot.job.status === 'discussing' &&
        !item.quotation.decision;
      const canPayAfterAccepting = snapshot.payment !== undefined && Boolean(item.quotation.deposit_minor_units);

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
            void run('decline_quotation', {
              quotation_id: item.quotation.id,
            })
          }
          displaySchedule={displaySchedule}
        />
      );
    }

    if (item.type === 'message') {
      const mine =
        item.message.sender_role === profile?.role;
      const translation = translations[item.message.id + ':' + language];

      return (
        <View
          style={[
            styles.messageRow,
            mine && styles.messageRowMine,
          ]}
        >
          <View
            style={[
              styles.messageBubble,
              mine
                ? styles.myBubble
                : styles.theirBubble,
            ]}
          >
            <Text
              style={[
                styles.messageText,
                mine && styles.myMessageText,
              ]}
            >
              {translation?.visible ? translation.text : item.message.body ?? ''}
            </Text>
          </View>

          <Text
            style={[
              styles.messageTime,
              mine && styles.messageTimeMine,
            ]}
          >
            {displayTime(item.created_at)}
          </Text>
          {item.message.body ? (
            <Pressable accessibilityRole="button" hitSlop={6}
              disabled={assistantBusy && !translation}
              onPress={() => void toggleTranslation(item.message)}>
              <Text style={styles.aiLink}>{t(translatingMessage === item.id ? 'loadingText'
                : translation?.visible ? 'aiOriginal' : 'aiTranslate')}</Text>
            </Pressable>
          ) : null}
        </View>
      );
    }

    return null;
  }

  const loadOlderButton = (olderHasMore ?? data?.hasMore) ? (
    <Button
      label={t('directLoadMore')}
      variant="ghost"
      loading={loadingOlder}
      onPress={() => void loadEarlier()}
      style={styles.loadOlder}
    />
  ) : null;

  return (
    <View
      style={[
        styles.screen,
        { paddingTop: insets.top },
      ]}
    >
      {/* CHAT HEADER */}
      <View style={styles.header}>
        <Pressable
          onPress={goBack}
          style={styles.headerButton}
          accessibilityRole="button"
          accessibilityLabel={t('back')}
        >
          <ArrowLeft
            size={20}
            color={Colors.textPrimary}
          />
        </Pressable>

        <View style={styles.headerPerson}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>
              {initials}
            </Text>
          </View>

          <View style={styles.headerCopy}>
            <Text
              numberOfLines={1}
              style={styles.headerName}
            >
              {displayName}
            </Text>

            <Text
              numberOfLines={1}
              style={styles.headerSubtitle}
            >
              {snapshot?.job.title.toUpperCase() ??
                t('chatsTitle')}
            </Text>
          </View>
        </View>

        <Pressable
          onPress={() =>
            router.push({
              pathname: '/booking-detail',
              params: { requestId: id },
            })
          }
          style={styles.headerButton}
          accessibilityRole="button"
          accessibilityLabel={t('directRequestDetails')}
        >
          <Info
            size={19}
            color={Colors.primaryBright}
          />
        </Pressable>
      </View>

      <KeyboardAvoidingView
        style={styles.fill}
        behavior={
          Platform.OS === 'ios'
            ? 'padding'
            : undefined
        }
      >
        {loading ? (
          <View style={styles.centerState}>
            <ConstructionLoader
              message={t('loadingText')}
            />
          </View>
        ) : null}

        {failed ? (
          <View style={styles.centerState}>
            <StatusBanner
              message={t('directReadFailed')}
              tone="error"
            />

            <Button
              label={t('retry')}
              variant="outline"
              onPress={() => void refresh(true)}
            />
          </View>
        ) : null}

        {data === null ? (
          <View style={styles.centerState}>
            <StatusBanner
              message={t('directUnavailable')}
              tone="info"
            />
          </View>
        ) : null}

        {data ? (
          <>
            {paymentPreview ? (
              <Button label={t(paymentAction)} variant="secondary"
                style={styles.feedback}
                leftIcon={<Wallet size={17} color={Colors.primary} />}
                onPress={() => openPayment(paymentPreview.stage)} />
            ) : null}
            {/* DAY DIVIDER */}
            <View style={styles.dayDivider}>
              <View style={styles.dayLine} />

              <Text style={styles.dayText}>
                {t('todayUpper')}
              </Text>

              <View style={styles.dayLine} />
            </View>

            {/* CONVERSATION */}
            <FlatList<TimelineItem>
              ref={listRef}
              inverted={!isWeb}
              data={displayedTimeline}
              keyExtractor={item =>
                item.type + ':' + item.id
              }
              renderItem={renderItem}
              style={styles.fill}
              contentContainerStyle={styles.messageList}
              keyboardShouldPersistTaps="handled"
              refreshing={refreshing}
              onRefresh={() => void refresh(true)}
              onScroll={isWeb ? ({ nativeEvent }) => {
                const { contentSize, contentOffset, layoutMeasurement } = nativeEvent;
                followLatest.current = contentSize.height - contentOffset.y - layoutMeasurement.height < 96;
              } : undefined}
              scrollEventThrottle={isWeb ? 32 : undefined}
              initialNumToRender={25}
              ListEmptyComponent={
                <Text style={styles.emptyText}>
                  {t('directNoMessages')}
                </Text>
              }
              ListHeaderComponent={isWeb ? loadOlderButton : null}
              ListFooterComponent={isWeb ? null : loadOlderButton}
            />

            {/* ACTION FEEDBACK */}
            {feedback ? (
              <View style={styles.feedback}>
                <StatusBanner
                  message={t(feedback.message)}
                  tone={
                    feedback.error
                      ? 'error'
                      : 'success'
                  }
                />
              </View>
            ) : null}

            {assistantError && !replyOpen ? <View style={styles.feedback}>
              <StatusBanner message={t(assistantError)} />
            </View> : null}
            {/* QUOTATION COMPOSER */}
            {quoteComposerOpen && canSendQuote ? (
              <QuotationComposer
                quote={latestQuote}
                generate={async (regenerate) => (await runAssistant({ mode: 'quote', regenerate }))?.quote}
                generating={assistantBusy}
                paymentsEnabled={snapshot?.payment !== undefined}
                pending={pending}
                onClose={() =>
                  setQuoteComposerOpen(false)
                }
                onSubmit={async payload => {
                  if (
                    await run(
                      'submit_quotation',
                      payload
                    )
                  ) {
                    setQuoteComposerOpen(false);
                  }
                }}
              />
            ) : null}

            {/* MESSAGE INPUT */}
            {closed ? (
              <View style={styles.closedNotice}>
                <StatusBanner
                  message={t('directChatClosed')}
                  tone="info"
                />
              </View>
            ) : (
              <View
                style={[
                  styles.composer,
                  {
                    paddingBottom: Math.max(
                      insets.bottom,
                      Spacing.sm
                    ),
                  },
                ]}
              >
                <View style={styles.composerRow}>
                  {worker && snapshot?.job.worker_accepted_at && snapshot.job.status !== 'disputed' ? (
                    <Pressable accessibilityRole="button" accessibilityLabel={t('aiReply')}
                      onPress={() => { setReplyPreview(''); setAssistantError(undefined); setReplyOpen(true); }} style={styles.quoteButton}>
                      <Sparkles size={18} color={Colors.primaryBright} />
                    </Pressable>
                  ) : null}
                  {canSendQuote ? (
                    <Pressable
                      onPress={() =>
                        setQuoteComposerOpen(
                          open => !open
                        )
                      }
                      style={[
                        styles.quoteButton,
                        quoteComposerOpen &&
                          styles.quoteButtonActive,
                      ]}
                      accessibilityRole="button"
                      accessibilityLabel={t(
                        latestQuote
                          ? 'directReviseQuote'
                          : 'directSubmitQuote'
                      )}
                    >
                      {quoteComposerOpen ? (
                        <X
                          size={18}
                          color={Colors.primary}
                        />
                      ) : (
                        <FileText
                          size={18}
                          color={Colors.primary}
                        />
                      )}
                    </Pressable>
                  ) : null}

                  <TextInput
                    value={draft}
                    onChangeText={setDraft}
                    placeholder={t(
                      'directMessagePlaceholder'
                    )}
                    placeholderTextColor={Colors.textMuted}
                    multiline
                    maxLength={4000}
                    editable={!pending}
                    style={styles.composerInput}
                  />

                  <Pressable
                    onPress={() => void sendMessage()}
                    disabled={
                      !draft.trim() || Boolean(pending)
                    }
                    style={[
                      styles.sendButton,
                      (!draft.trim() || Boolean(pending)) &&
                        styles.sendButtonDisabled,
                    ]}
                    accessibilityRole="button"
                    accessibilityLabel={t(
                      'directSendMessage'
                    )}
                  >
                    <Send
                      size={18}
                      color={Colors.textInverse}
                    />
                  </Pressable>
                </View>
              </View>
            )}
            <BottomSheetModal visible={replyOpen} onClose={() => setReplyOpen(false)}>
              <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.aiSheet}>
                <Text style={styles.quoteComposerTitle}>{t('aiReply')}</Text>
                <Text style={styles.aiHint}>{t('aiDraftNotice')}</Text>
                {assistantError ? <StatusBanner message={t(assistantError)} /> : null}
                {assistantBusy ? <Text style={styles.aiHint}>{t('loadingText')}</Text> : null}
                {replyActions.map((action) => (
                  <Button key={action} label={t(replyLabels[action])} variant="outline" disabled={assistantBusy}
                    onPress={() => void generateReply(action)} />
                ))}
                {replyPreview ? <>
                  <Input label={t('aiReply')} value={replyPreview} onChangeText={setReplyPreview} multiline maxLength={4000} />
                  <Button label={t('aiUseDraft')} disabled={assistantBusy} onPress={() => {
                    setDraft(replyPreview);
                    setReplyOpen(false);
                  }} />
                </> : null}
                <Button label={t('cancel')} variant="ghost" onPress={() => setReplyOpen(false)} />
              </ScrollView>
            </BottomSheetModal>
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

  const statusKey =
    quotation.decision === 'accepted'
      ? 'directQuoteAccepted'
      : quotation.decision === 'declined'
        ? 'directQuoteDeclined'
        : isLatest
          ? 'directQuotePending'
          : 'directSuperseded';

  return (
    <View style={styles.quoteMessageRow}>
      <View
        style={[
          styles.quoteCard,
          quotation.decision === 'accepted' &&
            styles.quoteCardAccepted,
        ]}
      >
        <View style={styles.quoteHeader}>
          <View style={styles.quoteTitleGroup}>
            <View style={styles.quoteIcon}>
              <CheckCircle2
                size={16}
                color={Colors.success}
              />
            </View>

            <Text style={styles.quoteTitle}>
              {t('directQuoteVersion')} {quotation.version}
            </Text>
          </View>

          <View
            style={[
              styles.quoteStatus,
              quotation.decision === 'accepted' &&
                styles.quoteStatusAccepted,
              quotation.decision === 'declined' &&
                styles.quoteStatusDeclined,
            ]}
          >
            <Text
              style={[
                styles.quoteStatusText,
                quotation.decision &&
                  styles.quoteStatusTextInverse,
              ]}
            >
              {t(statusKey).toUpperCase()}
            </Text>
          </View>
        </View>

        <Text style={styles.quoteDescription}>
          {quotation.work_description}
        </Text>

        <View style={styles.quoteMetaRow}>
          <View style={styles.quoteMetaLabel}>
            <Clock3
              size={14}
              color={Colors.textSecondary}
            />
            <Text style={styles.quoteMetaText}>
              {t('directDuration')}
            </Text>
          </View>

          <Text style={styles.quoteMetaValue}>
            {quotation.duration_minutes} {t('directMinutes')}
          </Text>
        </View>

        {quotation.proposed_schedule ? (
          <View style={styles.quoteMetaRow}>
            <View style={styles.quoteMetaLabel}>
              <CalendarClock
                size={14}
                color={Colors.textSecondary}
              />
              <Text style={styles.quoteMetaText}>
                {t('directProposedSchedule')}
              </Text>
            </View>

            <Text style={styles.quoteMetaValue}>
              {displaySchedule(
                quotation.proposed_schedule
              )}
            </Text>
          </View>
        ) : null}

        {quotation.notes ? (
          <View style={styles.quoteNotes}>
            <Text style={styles.quoteMetaText}>
              {t('directNotes')}
            </Text>

            <Text style={styles.quoteDescription}>
              {quotation.notes}
            </Text>
          </View>
        ) : null}

        <View style={styles.quoteTotalRow}>
          <Text style={styles.quoteTotalLabel}>
            {t('totalEstimate')}
          </Text>

          <Text style={styles.quoteTotal}>
            {formatLkrMinorUnits(Math.round(quotation.total_lkr * 100))}
          </Text>
        </View>

        {quotation.deposit_minor_units != null ? (
          <View style={styles.quoteMetaRow}>
            <Text style={styles.quoteMetaText}>{t('directPaymentDeposit')}</Text>
            <Text style={styles.quoteMetaValue}>{formatLkrMinorUnits(quotation.deposit_minor_units)}</Text>
          </View>
        ) : null}

        {quotation.decision === 'accepted' ? (
          <View style={styles.quoteDecision}>
            <CheckCircle2
              size={18}
              color={Colors.success}
            />

            <View style={styles.quoteDecisionCopy}>
              <Text style={styles.quoteDecisionTitle}>
                {t('acceptedUpper')}
              </Text>

              <Text style={styles.quoteMetaText}>
                {t('approvedStatus')}
              </Text>
            </View>
          </View>
        ) : null}

        {quotation.decision === 'declined' ? (
          <View
            style={[
              styles.quoteDecision,
              styles.quoteDecisionDeclined,
            ]}
          >
            <XCircle
              size={18}
              color={Colors.danger}
            />

            <Text style={styles.quoteDecisionTitleDeclined}>
              {t('declinedUpper')}
            </Text>
          </View>
        ) : null}

        {/* CUSTOMER QUOTATION ACTIONS */}
        {canRespond && depositRequired ? <StatusBanner message={t('directDepositNeedsQuote')} tone="info" /> : null}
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
              loading={
                pending === 'decline_quotation'
              }
              onPress={onDecline}
              style={styles.quoteActionButton}
            />
          </View>
        ) : null}
      </View>
    </View>
  );
}

// WORKER QUOTATION FORM
function QuotationComposer({
  quote,
  generate,
  generating,
  paymentsEnabled,
  pending,
  onClose,
  onSubmit,
}: {
  quote?: BookingQuotation;
  generate: (regenerate: boolean) => Promise<AiQuote | undefined>;
  generating: boolean;
  paymentsEnabled: boolean;
  pending: DirectBookingAction | null;
  onClose: () => void;
  onSubmit: (payload: BookingPayload) => Promise<void>;
}) {
  const { t } = useLanguage();

  const existingSchedule = quote?.proposed_schedule
    ? new Date(
        Date.parse(quote.proposed_schedule) +
          330 * 60_000
      ).toISOString()
    : '';

  const [price, setPrice] = useState(
    quote ? String(quote.total_lkr) : ''
  );
  const [deposit, setDeposit] = useState(
    quote?.deposit_minor_units != null ? String(quote.deposit_minor_units / 100) : ''
  );

  const [details, setDetails] = useState(
    quote?.work_description ?? ''
  );

  const [duration, setDuration] = useState(
    quote ? String(quote.duration_minutes) : ''
  );

  const [notes, setNotes] = useState(
    quote?.notes ?? ''
  );

  const [date, setDate] = useState(
    existingSchedule.slice(0, 10)
  );

  const [time, setTime] = useState(
    existingSchedule.slice(11, 16)
  );

  const [invalid, setInvalid] = useState(false);
  const [depositInvalid, setDepositInvalid] = useState(false);
  const [scheduleInvalid, setScheduleInvalid] =
    useState(false);
  const original = useRef<{ price: string; details: string; duration: string; notes: string } | null>(null);
  const [costs, setCosts] = useState<{ labour: string; transport: string; materials: { name: string; cost: string }[] }>();
  const validMoney = (text: string) => /^\d{1,8}(?:[.,]\d{1,2})?$/.test(text.trim());
  const toMoney = (text: string) => Number(text.replace(',', '.'));

  function updateCosts(next: NonNullable<typeof costs>) {
    setCosts(next);
    const amounts = [next.labour, next.transport, ...next.materials.map((item) => item.cost)];
    if (amounts.every(validMoney)) {
      setPrice(String(amounts.reduce((sum, amount) => sum + Math.round(toMoney(amount) * 100), 0) / 100));
    }
  }

  async function generateQuote() {
    const result = await generate(Boolean(original.current));
    if (!result) return;
    original.current ??= { price, details, duration, notes };
    setDetails(result.issue_summary + '\n\n' + result.recommended_solution);
    setDuration(String(result.duration_minutes));
    const sections = [
      ['aiPossibleCauses', result.possible_causes], ['aiTools', result.tools], ['aiSafety', result.safety],
      ['aiQuestions', result.questions], ['aiAssumptions', result.assumptions],
    ] as const;
    setNotes(sections.filter(([, rows]) => rows.length).map(([label, rows]) => t(label) + '\n• ' + rows.join('\n• ')).join('\n\n'));
    updateCosts({
      labour: String(Math.round(result.labour_lkr * 100) / 100),
      transport: String(Math.round(result.transport_lkr * 100) / 100),
      materials: result.materials.map((item) => ({ name: item.name, cost: String(Math.round(item.cost_lkr * 100) / 100) })),
    });
  }

  function discardQuote() {
    if (!original.current) return;
    setPrice(original.current.price);
    setDetails(original.current.details);
    setDuration(original.current.duration);
    setNotes(original.current.notes);
    original.current = null;
    setCosts(undefined);
  }

  function submit() {
    const amount = price.trim().replace(',', '.');
    const depositAmount = deposit.trim().replace(',', '.');
    const minutes = duration.trim();
    const badCosts = costs && (!validMoney(costs.labour) || !validMoney(costs.transport)
      || costs.materials.some((item) => !item.name.trim() || !validMoney(item.cost)));
    const costNotes = costs ? [
      t('aiEstimateNotice'),
      t('aiLabour') + ' — LKR ' + costs.labour,
      ...costs.materials.map((item) => item.name.trim() + ' — LKR ' + item.cost),
      t('aiTransport') + ' — LKR ' + costs.transport,
    ].join('\n') : '';
    const finalNotes = [notes.trim(), costNotes].filter(Boolean).join('\n\n');

    const schedule =
      date.trim() || time.trim()
        ? parseBookingSchedule(
            date.trim(),
            time.trim()
          )
        : null;

    const badSchedule = Boolean(
      (date.trim() || time.trim()) &&
        (!schedule || Date.parse(schedule) <= Date.now())
    );

    const badTerms =
      !/^\d{1,8}(?:\.\d{1,2})?$/.test(amount) ||
      Number(amount) <= 0 ||
      !details.trim() ||
      details.trim().length > 4000 || finalNotes.length > 4000 || Boolean(badCosts) ||
      !/^\d{1,6}$/.test(minutes) ||
      Number(minutes) < 1 ||
      Number(minutes) > 525600;
    const badDeposit = paymentsEnabled && (
      !/^\d{1,8}(?:\.\d{1,2})?$/.test(depositAmount) ||
      Number(depositAmount) <= 0 || Number(depositAmount) >= Number(amount)
    );

    setInvalid(badTerms);
    setDepositInvalid(badDeposit);
    setScheduleInvalid(badSchedule);

    if (badTerms || badDeposit || badSchedule) return;

    void onSubmit({
      total_lkr: Number(amount),
      work_description: details.trim(),
      duration_minutes: Number(minutes),
      proposed_schedule: schedule,
      notes: finalNotes || null,
      ...(paymentsEnabled ? { deposit_lkr: Number(depositAmount) } : {}),
    });
  }

  return (
    <ScrollView style={styles.quoteComposer} contentContainerStyle={styles.aiSheet}
      nestedScrollEnabled keyboardShouldPersistTaps="handled">
      <View style={styles.quoteComposerHeader}>
        <Text style={styles.quoteComposerTitle}>
          {t(
            quote
              ? 'directReviseQuote'
              : 'directSubmitQuote'
          )}
        </Text>

        <Pressable
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel={t('cancel')}
        >
          <X
            size={18}
            color={Colors.textSecondary}
          />
        </Pressable>
      </View>

      {quote?.decision === 'accepted' ? (
        <StatusBanner
          message={t('directReacceptInfo')}
          tone="info"
        />
      ) : null}
      <Button label={t(costs ? 'aiRegenerate' : 'aiGenerateQuote')} variant="outline"
        loading={generating} disabled={Boolean(pending)} onPress={() => void generateQuote()} />
      <Text style={styles.aiHint}>{t('aiQuotePrivacy')}</Text>
      {costs ? <>
        <StatusBanner tone="info" message={t('aiEstimateNotice')} />
        <Input label={t('aiLabour')} value={costs.labour} keyboardType="decimal-pad"
          onChangeText={(labour) => updateCosts({ ...costs, labour })} />
        <Input label={t('aiTransport')} value={costs.transport} keyboardType="decimal-pad"
          onChangeText={(transport) => updateCosts({ ...costs, transport })} />
        <Text style={styles.quoteComposerTitle}>{t('aiMaterials')}</Text>
        {costs.materials.map((item, index) => (
          <View key={index} style={styles.quoteFields}>
            <Input label={t('aiMaterialName')} value={item.name} maxLength={150} onChangeText={(name) => {
              updateCosts({ ...costs, materials: costs.materials.map((row, at) => at === index ? { ...row, name } : row) });
            }} />
            <Input label={t('aiMaterialCost')} value={item.cost} keyboardType="decimal-pad" onChangeText={(cost) => {
              updateCosts({ ...costs, materials: costs.materials.map((row, at) => at === index ? { ...row, cost } : row) });
            }} />
            <Button label={t('aiRemoveItem')} variant="ghost"
              onPress={() => updateCosts({ ...costs, materials: costs.materials.filter((_, at) => at !== index) })} />
          </View>
        ))}
        <Button label={t('aiAddItem')} variant="outline" disabled={costs.materials.length >= 12}
          onPress={() => updateCosts({ ...costs, materials: [...costs.materials, { name: '', cost: '0' }] })} />
        <Button label={t('aiDiscard')} variant="ghost" disabled={generating} onPress={discardQuote} />
      </> : null}

      <View style={styles.quoteFields}>
        <TextInput
          value={price}
          onChangeText={setPrice}
          placeholder={t('directQuoteTotal')}
          placeholderTextColor={Colors.textMuted}
          keyboardType="decimal-pad"
          maxLength={11}
          editable={!pending}
          style={styles.quoteInput}
        />

        {paymentsEnabled ? (
          <TextInput
            value={deposit}
            onChangeText={setDeposit}
            placeholder={t('directFixedDeposit')}
            accessibilityLabel={t('directFixedDeposit')}
            placeholderTextColor={Colors.textMuted}
            keyboardType="decimal-pad"
            maxLength={11}
            editable={!pending}
            style={styles.quoteInput}
          />
        ) : null}

        <TextInput
          value={details}
          onChangeText={setDetails}
          placeholder={t('directWorkDescription')}
          placeholderTextColor={Colors.textMuted}
          multiline
          maxLength={4000}
          editable={!pending}
          style={[
            styles.quoteInput,
            styles.quoteMultiline,
          ]}
        />

        <TextInput
          value={duration}
          onChangeText={value =>
            setDuration(value.replace(/[^0-9]/g, ''))
          }
          placeholder={t('directDurationMinutes')}
          placeholderTextColor={Colors.textMuted}
          keyboardType="number-pad"
          maxLength={6}
          editable={!pending}
          style={styles.quoteInput}
        />

        <View style={styles.quoteDateRow}>
          <TextInput
            value={date}
            onChangeText={setDate}
            placeholder={t('directScheduleDate')}
            placeholderTextColor={Colors.textMuted}
            maxLength={10}
            editable={!pending}
            style={[
              styles.quoteInput,
              styles.quoteDateInput,
            ]}
          />

          <TextInput
            value={time}
            onChangeText={setTime}
            placeholder="HH:MM"
            placeholderTextColor={Colors.textMuted}
            maxLength={5}
            editable={!pending}
            style={[
              styles.quoteInput,
              styles.quoteTimeInput,
            ]}
          />
        </View>

        <TextInput
          value={notes}
          onChangeText={setNotes}
          placeholder={t('directNotesOptional')}
          placeholderTextColor={Colors.textMuted}
          multiline
          maxLength={4000}
          editable={!pending}
          style={[
            styles.quoteInput,
            styles.quoteMultiline,
          ]}
        />
      </View>

      {invalid ? (
        <StatusBanner
          message={t('directInvalidQuote')}
          tone="error"
        />
      ) : null}
      {depositInvalid ? <StatusBanner message={t('directInvalidDeposit')} tone="error" /> : null}

      {scheduleInvalid ? (
        <StatusBanner
          message={t('directFutureSchedule')}
          tone="error"
        />
      ) : null}

      <View style={styles.quoteComposerActions}>
        <Button
          label={t('cancel')}
          variant="outline"
          fullWidth={false}
          disabled={Boolean(pending) || generating}
          onPress={onClose}
        />

        <Button
          label={t('directSubmitQuote')}
          fullWidth={false}
          loading={pending === 'submit_quotation'}
          disabled={Boolean(pending) || generating}
          onPress={submit}
          style={styles.quoteComposerSubmit}
        />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: Colors.background,
  },

  fill: {
    flex: 1,
  },

  header: {
    minHeight: 62,
    paddingHorizontal: Spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    gap: Spacing.md,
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
    justifyContent: 'center',
    gap: Spacing.sm,
  },

  avatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: Colors.surfaceTint,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },

  avatarText: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 12,
    color: Colors.primary,
  },

  headerCopy: {
    maxWidth: '78%',
    minWidth: 0,
  },

  headerName: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
  },

  headerSubtitle: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 10,
    letterSpacing: 0.6,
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

  dayLine: {
    height: 1,
    width: 28,
    backgroundColor: Colors.border,
  },

  dayText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 10,
    letterSpacing: 0.7,
    color: Colors.textMuted,
  },

  messageList: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.md,
    paddingBottom: Spacing.lg,
    gap: Spacing.md,
  },

  messageRow: {
    width: '100%',
    alignItems: 'flex-start',
    gap: 3,
  },

  messageRowMine: {
    alignItems: 'flex-end',
  },

  messageBubble: {
    maxWidth: '86%',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.md,
    borderRadius: Radii.input,
  },

  theirBubble: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderTopLeftRadius: 6,
  },

  myBubble: {
    backgroundColor: Colors.primaryBright,
    borderTopRightRadius: 6,
  },

  messageText: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.callout,
    lineHeight: 20,
    color: Colors.textPrimary,
  },

  myMessageText: {
    color: Colors.textInverse,
  },

  messageTime: {
    paddingHorizontal: 3,
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: 10,
    color: Colors.textMuted,
  },

  messageTimeMine: {
    textAlign: 'right',
  },

  emptyText: {
    textAlign: 'center',
    padding: Spacing.xl,
    color: Colors.textSecondary,
    fontFamily: Typography.fonts.bodyRegular,
  },

  loadOlder: {
    alignSelf: 'center',
  },

  quoteMessageRow: {
    width: '100%',
    alignItems: 'stretch',
  },

  quoteCard: {
    width: '100%',
    padding: Spacing.md,
    borderRadius: Radii.input,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
    backgroundColor: Colors.surfaceTint,
    gap: Spacing.md,
  },

  quoteCardAccepted: {
    borderColor: Colors.successBorder,
    backgroundColor: Colors.successBg,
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

  quoteTitle: {
    flex: 1,
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.callout,
    color: Colors.primary,
  },

  quoteStatus: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: Radii.pill,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
  },

  quoteStatusAccepted: {
    backgroundColor: Colors.success,
    borderColor: Colors.success,
  },

  quoteStatusDeclined: {
    backgroundColor: Colors.danger,
    borderColor: Colors.danger,
  },

  quoteStatusText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 9,
    letterSpacing: 0.5,
    color: Colors.primary,
  },

  quoteStatusTextInverse: {
    color: Colors.textInverse,
  },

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

  quoteDecisionDeclined: {
    borderColor: Colors.errorBorder,
  },

  quoteDecisionCopy: {
    flex: 1,
    gap: 2,
  },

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

  quoteActions: {
    gap: Spacing.sm,
  },

  quoteActionButton: {
    height: 'auto',
    minHeight: 44,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.sm,
  },

  feedback: {
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.xs,
  },

  closedNotice: {
    padding: Spacing.lg,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },

  quoteComposer: {
    marginHorizontal: Spacing.lg,
    marginBottom: Spacing.sm,
    borderRadius: Radii.card,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
    backgroundColor: Colors.surface,
    flexGrow: 0,
    maxHeight: '52%',
  },
  aiSheet: { padding: Spacing.md, gap: Spacing.sm },
  aiHint: { color: Colors.textSecondary, fontFamily: Typography.fonts.bodyRegular, fontSize: Typography.sizes.caption },
  aiLink: { color: Colors.primary, fontFamily: Typography.fonts.bodySemiBold, fontSize: Typography.sizes.micro, paddingVertical: Spacing.xs },

  quoteComposerHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },

  quoteComposerTitle: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
  },

  quoteFields: {
    gap: Spacing.sm,
  },

  quoteInput: {
    minHeight: 42,
    borderRadius: Radii.input,
    borderWidth: 1,
    borderColor: Colors.borderInput,
    backgroundColor: Colors.background,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
  },

  quoteMultiline: {
    minHeight: 58,
    textAlignVertical: 'top',
  },

  quoteDateRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },

  quoteDateInput: {
    flex: 1,
  },

  quoteTimeInput: {
    width: 92,
  },

  quoteComposerActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: Spacing.sm,
  },

  quoteComposerSubmit: {
    minWidth: 150,
  },

  composer: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.sm,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    backgroundColor: Colors.background,
  },

  composerRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.sm,
    paddingHorizontal: 7,
    paddingVertical: 6,
    borderRadius: Radii.cardLg,
    borderWidth: 1.25,
    borderColor: Colors.borderInput,
    backgroundColor: Colors.surface,
  },

  quoteButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.surfaceTint,
  },

  quoteButtonActive: {
    backgroundColor: Colors.accentBorder,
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

  sendButtonDisabled: {
    opacity: 0.45,
  },
});
