import { useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '@/components/ui/Button';
import { ConstructionLoader } from '@/components/ui/ConstructionLoader';
import { Input } from '@/components/ui/Input';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { StatusBanner } from '@/components/ui/StatusBanner';
import { Colors, Radii, Spacing, Typography } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { useLanguage } from '@/context/LanguageContext';
import { getBookingConversation, isClosedBooking, listBookingMessages, type BookingMessage } from '@/lib/directBookings';
import { useDirectBookingAction, useFocusedBookingQuery } from './useDirectBookings';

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

  const read = useCallback(async () => {
    const [job, page] = await Promise.all([getBookingConversation(client, id), listBookingMessages(client, id)]);
    return job ? { job, ...page } : null;
  }, [client, id]);
  const { data, loading, failed, refreshing, refresh } = useFocusedBookingQuery(read, 7000);
  const { run, feedback, pending } = useDirectBookingAction(id, refresh);
  const hasOverlap = data?.messages.some(({ id: messageId }) => older?.messages.some((message) => message.id === messageId));
  const olderPage = hasOverlap ? older : undefined;
  const messages = data ? [...new Map([...data.messages, ...(olderPage?.messages ?? [])].map((message) => [message.id, message])).values()] : [];
  const worker = profile?.role === 'worker';
  const closed = data && isClosedBooking(data.job.status);

  async function loadEarlier() {
    const last = messages.at(-1);
    if (!last || loadingOlder) return;
    setLoadingOlder(true);
    setOlderFailed(false);
    try {
      const previousPage = await listBookingMessages(client, id, last);
      setOlder({ messages: [...messages, ...previousPage.messages], hasMore: previousPage.hasMore });
    } catch {
      setOlderFailed(true);
    } finally {
      setLoadingOlder(false);
    }
  }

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
            <StatusBanner message={t('directReadFailed')} />
            <Button label={t('retry')} variant="outline" onPress={() => void refresh(true)} />
          </> : null}
          {data === null ? <StatusBanner message={t('directUnavailable')} tone="info" /> : null}
          {data ? <>
            <Button label={t('directRequestDetails')} variant="outline" onPress={() => router.push({
              pathname: '/booking-detail', params: { requestId: id },
            })} />
            <FlatList
              inverted data={messages} keyExtractor={(item) => item.id} style={styles.fill}
              contentContainerStyle={styles.messageList} keyboardShouldPersistTaps="handled"
              refreshing={refreshing} onRefresh={() => void refresh(true)}
              ListEmptyComponent={<Text style={[styles.secondary, styles.empty]}>{t('directNoMessages')}</Text>}
              ListFooterComponent={(olderPage?.hasMore ?? data.hasMore) || olderFailed ? (
                <Button label={t(olderFailed ? 'retry' : 'directLoadMore')} loading={loadingOlder}
                  variant="ghost" onPress={() => void loadEarlier()} />
              ) : null}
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
                    if (await run('send_message', { content: draft.trim() })) setDraft('');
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
  bubble: { alignSelf: 'flex-start', maxWidth: '86%', backgroundColor: Colors.surface, padding: Spacing.md, borderRadius: Radii.input, gap: Spacing.xs },
  mine: { alignSelf: 'flex-end', backgroundColor: Colors.surfaceTint },
  message: { fontFamily: Typography.fonts.bodyRegular, color: Colors.textPrimary, fontSize: Typography.sizes.body },
  secondary: { fontFamily: Typography.fonts.bodyRegular, color: Colors.textSecondary, fontSize: Typography.sizes.caption },
  empty: { textAlign: 'center' },
  composer: { flexDirection: 'row', alignItems: 'flex-end', gap: Spacing.sm },
  input: { minHeight: 46, maxHeight: 150 },
});
