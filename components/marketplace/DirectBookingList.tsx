import { useRouter } from 'expo-router';
import { ChevronRight, MessageCircle } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { StatusBanner } from '@/components/ui/StatusBanner';
import { Colors, Spacing, Typography } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { useLanguage } from '@/context/LanguageContext';
import { bookingStatusLabel, listDirectBookings, type BookingList } from '@/lib/directBookings';
import { useFocusedBookingQuery } from './useDirectBookings';

export function DirectBookingList({ list, chat = false, showEmpty = false, search = '' }: {
  list: BookingList;
  chat?: boolean;
  showEmpty?: boolean;
  search?: string;
}) {
  const { sessionId } = useAuth();
  return <ScopedList key={`${sessionId}:${list}`} list={list} chat={chat} showEmpty={showEmpty} search={search} />;
}

function ScopedList({ list, chat, showEmpty, search }: {
  list: BookingList; chat: boolean; showEmpty: boolean; search: string;
}) {
  const { client, profile } = useAuth();
  const { t } = useLanguage();
  const router = useRouter();
  const [limit, setLimit] = useState(20);
  const read = useCallback(() => listDirectBookings(client, list, limit), [client, list, limit]);
  const { data, failed, unavailable, loading, refreshing, refresh } = useFocusedBookingQuery(read);
  const searchText = search.trim().toLocaleLowerCase();
  const matches = data?.bookings.filter((booking) => !searchText || [
    booking.title, booking.request_worker_name, booking.issue_description, booking.area,
  ].some((value) => value.toLocaleLowerCase().includes(searchText))) ?? [];

  if (!failed && !loading && matches.length === 0 && !showEmpty && !data?.hasMore) return null;

  return (
    <View style={styles.list}>
      {!showEmpty ? <Text style={styles.heading}>{t('directRequests')}</Text> : null}
      {loading ? <ActivityIndicator color={Colors.primaryBright} accessibilityLabel={t('loadingText')} /> : null}
      {failed ? (
        <>
          <StatusBanner message={t(unavailable ? 'directBackendUnavailable' : 'directReadFailed')} tone="error" />
          <Button label={t('retry')} variant="outline" loading={refreshing} onPress={() => void refresh(true)} />
        </>
      ) : null}
      {showEmpty && data && matches.length === 0 ? (
        <Card><Text style={styles.secondary}>{t(chat ? 'directNoConversations' : 'directNoRequests')}</Text></Card>
      ) : null}
      {matches.map((booking) => (
        <Pressable
          key={booking.id}
          accessibilityRole="button"
          onPress={() => chat
            ? router.push({ pathname: '/chat/[id]', params: { id: booking.id, direct: '1' } })
            : router.push({ pathname: '/booking-detail', params: { requestId: booking.id } })}>
          <Card surface="secondary">
            <View style={styles.row}>
              <View style={styles.copy}>
                <Text style={styles.title} numberOfLines={1}>
                  {profile?.role === 'worker' ? booking.title : booking.request_worker_name}
                </Text>
                <Text style={styles.secondary} numberOfLines={1}>{booking.issue_description}</Text>
                <Text style={styles.status} numberOfLines={2}>{t(bookingStatusLabel[booking.status])} · {booking.area}</Text>
              </View>
              {chat ? <MessageCircle size={20} color={Colors.primaryBright} /> : <ChevronRight size={20} color={Colors.textSecondary} />}
            </View>
          </Card>
        </Pressable>
      ))}
      {data?.hasMore ? <Button label={t('directLoadMore')} variant="outline" onPress={() => setLimit(limit + 20)} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: Spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  copy: { flex: 1, gap: Spacing.xs },
  heading: { color: Colors.textPrimary, fontFamily: Typography.fonts.headingBold, fontSize: Typography.sizes.h3 },
  title: { color: Colors.textPrimary, fontFamily: Typography.fonts.bodySemiBold, fontSize: Typography.sizes.body },
  secondary: { color: Colors.textSecondary, fontFamily: Typography.fonts.bodyRegular },
  status: { color: Colors.primary, fontFamily: Typography.fonts.bodyMedium, fontSize: Typography.sizes.caption },
});
