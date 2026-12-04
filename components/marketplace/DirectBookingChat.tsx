import { useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, StyleSheet, Text, View,
  type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '@/components/ui/Button';
import { ConstructionLoader } from '@/components/ui/ConstructionLoader';
import { Input } from '@/components/ui/Input';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { StatusBanner } from '@/components/ui/StatusBanner';
import { Colors, Radii, Spacing, Typography } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { useLanguage } from '@/context/LanguageContext';
import { getBookingConversation, isBookingId, isClosedBooking, listBookingMessages, type BookingMessage } from '@/lib/directBookings';
import { useDirectBookingAction, useFocusedBookingQuery } from './useDirectBookings';

const isWeb = Platform.OS === 'web';

export function DirectBookingChat({ id }: { id: string }) {
  const { sessionId } = useAuth();
  return <ScopedChat key={`${sessionId}:${id}`} id={id} />;
}

function ScopedChat({ id }: { id: string }) {
  const { client, profile } = useAuth();
  const { t, language } = useLanguage();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [draft, setDraft] = useState('');
  const [older, setOlder] = useState<{ messages: BookingMessage[]; hasMore: boolean }>();
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [olderFailed, setOlderFailed] = useState(false);
  const list = useRef<FlatList<BookingMessage>>(null);
  const webScroll = useRef({ height: 0, offset: 0, following: true, prependOffset: null as number | null });

  const read = useCallback(async () => {
    if (!isBookingId(id)) return null;
    const [job, page] = await Promise.all([getBookingConversation(client, id), listBookingMessages(client, id)]);
    return job ? { job, ...page } : null;
  }, [client, id]);
  const { data, loading, failed, unavailable, refreshing, refresh } = useFocusedBookingQuery(read, 7000);
  const { run, feedback, pending } = useDirectBookingAction(id, refresh);
  const hasOverlap = data?.messages.some(({ id: messageId }) => older?.messages.some((message) => message.id === messageId));
  const olderPage = hasOverlap ? older : undefined;
  const messages = data ? [...new Map([...data.messages, ...(olderPage?.messages ?? [])].map((message) => [message.id, message])).values()] : [];
  const worker = profile?.role === 'worker';
  const closed = data && isClosedBooking(data.job.status);

  function trackWebScroll({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) {
    const { contentOffset, contentSize, layoutMeasurement } = nativeEvent;
    webScroll.current.offset = contentOffset.y;
    webScroll.current.following = contentSize.height - layoutMeasurement.height - contentOffset.y <= 48;
  }

  function resizeWebList(_: number, height: number) {
    const scroll = webScroll.current;
    const addedHeight = height - scroll.height;
    scroll.height = height;
    if (scroll.prependOffset !== null) {
      list.current?.scrollToOffset({ offset: scroll.prependOffset + Math.max(0, addedHeight), animated: false });
      scroll.prependOffset = null;
    } else if (scroll.following) {
      list.current?.scrollToEnd({ animated: false });
    }
  }

  async function loadEarlier() {
    const last = messages.at(-1);
    if (!last || loadingOlder) return;
    setLoadingOlder(true);
    setOlderFailed(false);
    try {
      const previousPage = await listBookingMessages(client, id, last);
      if (isWeb && previousPage.messages.length > 0) webScroll.current.prependOffset = webScroll.current.offset;
      setOlder({ messages: [...messages, ...previousPage.messages], hasMore: previousPage.hasMore });
    } catch {
      setOlderFailed(true);
    } finally {
      setLoadingOlder(false);
    }
  }

  const earlierMessagesButton = data && ((olderPage?.hasMore ?? data.hasMore) || olderFailed) ? (
    <Button label={t(olderFailed ? 'retry' : 'directLoadMore')} loading={loadingOlder}
      variant="ghost" onPress={() => void loadEarlier()} />
  ) : null;

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <ScreenHeader title={data ? worker ? data.job.title : data.job.request_worker_name : t('chatsTitle')} onBack={() => {
        if (router.canGoBack()) router.back();
        else router.replace(worker ? '/(worker)/worker-chats' : '/(tabs)/chats');
      }} />
      <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={[styles.content, { paddingBottom: Math.max(insets.bottom, Spacing.sm) }]}>
          {loading ? <ConstructionLoader message={t('loadingText')} /> : null}
          {failed ? <>
            <StatusBanner message={t(unavailable ? 'directBackendUnavailable' : 'directReadFailed')} />
            <Button label={t('retry')} variant="outline" onPress={() => void refresh(true)} />
          </> : null}
          {data === null ? <StatusBanner message={t('directUnavailable')} tone="info" /> : null}
          {data ? <>
            <Button label={t('directRequestDetails')} variant="outline" onPress={() => router.push({
              pathname: '/booking-detail', params: { requestId: id },
            })} />
            <FlatList
              ref={list}
              inverted={!isWeb} data={isWeb ? [...messages].reverse() : messages}
              keyExtractor={(item) => item.id} style={styles.fill}
              contentContainerStyle={[styles.messageList, isWeb && styles.webMessageList]}
              keyboardShouldPersistTaps="handled"
              onContentSizeChange={isWeb ? resizeWebList : undefined}
              onScroll={isWeb ? trackWebScroll : undefined} scrollEventThrottle={isWeb ? 16 : undefined}
              refreshing={refreshing} onRefresh={() => void refresh(true)}
              ListEmptyComponent={<Text style={[styles.secondary, styles.empty]}>{t('directNoMessages')}</Text>}
              ListHeaderComponent={isWeb ? earlierMessagesButton : undefined}
              ListFooterComponent={isWeb ? undefined : earlierMessagesButton}
              renderItem={({ item }) => {
                const mine = item.sender_role === profile?.role;
                return (
                  <View style={[styles.bubble, mine && styles.mine]}>
                    <Text style={styles.message}>{item.body}</Text>
                    <Text style={styles.secondary}>{new Date(item.created_at).toLocaleString(`${language}-LK`, {
                      dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Colombo',
                    })}</Text>
                  </View>
                );
              }} />
            {feedback ? <StatusBanner message={t(feedback.message)} /> : null}
            {closed ? <StatusBanner message={t('directChatClosed')} tone="info" /> : (
              <View style={styles.composer}>
                <Input value={draft} onChangeText={setDraft} placeholder={t('directMessagePlaceholder')}
                  multiline maxLength={4000} editable={!pending} containerStyle={styles.fill} style={styles.input} />
                <Button label={t('directSendMessage')} fullWidth={false} loading={pending === 'send_message'}
                  disabled={!draft.trim()} onPress={async () => {
                    if (await run('send_message', { content: draft.trim() })) {
                      setDraft('');
                      if (isWeb) {
                        webScroll.current.following = true;
                        list.current?.scrollToEnd({ animated: false });
                      }
                    }
                  }} />
              </View>
            )}
          </> : null}
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  fill: { flex: 1 },
  content: { flex: 1, alignSelf: 'center', width: '100%', maxWidth: 680, padding: Spacing.lg, gap: Spacing.sm },
  messageList: { paddingVertical: Spacing.sm, gap: Spacing.sm },
  webMessageList: { flexGrow: 1, justifyContent: 'flex-end' },
  bubble: { alignSelf: 'flex-start', maxWidth: '86%', backgroundColor: Colors.surface, padding: Spacing.md, borderRadius: Radii.input, gap: Spacing.xs },
  mine: { alignSelf: 'flex-end', backgroundColor: Colors.surfaceTint },
  message: { fontFamily: Typography.fonts.bodyRegular, color: Colors.textPrimary, fontSize: Typography.sizes.body },
  secondary: { fontFamily: Typography.fonts.bodyRegular, color: Colors.textSecondary, fontSize: Typography.sizes.caption },
  empty: { textAlign: 'center' },
  composer: { flexDirection: 'row', alignItems: 'flex-end', gap: Spacing.sm },
  input: { minHeight: 46, maxHeight: 150 },
});
