import { createContext, useContext, useState } from 'react';
import { Briefcase, ClipboardList, Mail, Search } from 'lucide-react-native';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { TranslationKey } from '@/constants/translations';
import { Colors, Radii, Spacing, Typography } from '@/constants/theme';
import { useLanguage } from '@/context/LanguageContext';
import type { BookingList } from '@/lib/directBookings';
import { Button } from '@/components/ui/Button';
import { ConstructionLoader } from '@/components/ui/ConstructionLoader';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { StatusBanner } from '@/components/ui/StatusBanner';
import { DirectBookingList } from './DirectBookingList';
import type { WorkerApplication } from '@/components/auth/WorkerRegistrationForm';

export const WorkerApplicationContext = createContext<{
  data?: WorkerApplication | null;
  loading: boolean;
  failed: boolean;
  unavailable: boolean;
  refresh: () => Promise<void>;
} | null>(null);

export function WorkerRequestsScreen({ title, list, chat, bookingTabs, initialBookingTab = 'active' }: {
  title: TranslationKey; list: BookingList; chat?: boolean; bookingTabs?: boolean;
  initialBookingTab?: 'active' | 'completed' | 'cancelled';
}) {
  const { t } = useLanguage();
  const insets = useSafeAreaInsets();
  const [search, setSearch] = useState('');
  const [bookingTab, setBookingTab] = useState(initialBookingTab);
  const application = useContext(WorkerApplicationContext);
  const worker = application?.data;
  const approved = worker?.verification === 'approved';
  const HeaderIcon = chat ? Mail : bookingTabs ? Briefcase : ClipboardList;
  return (
    <ScrollView style={styles.screen} contentContainerStyle={[styles.content, {
      paddingTop: insets.top + Spacing.xl, paddingBottom: insets.bottom + 108,
    }]} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
      <View style={styles.header}>
        <Text accessibilityRole="header" style={[styles.title, styles.grow]}>{t(title)}</Text>
        <View style={styles.headerIcon}><HeaderIcon size={19} color={Colors.primaryBright} /></View>
      </View>
      {application?.loading ? <ConstructionLoader size="sm" message={t('loadingText')} /> : null}
      {application?.failed ? <>
        <StatusBanner message={t(application.unavailable ? 'workerRegistrationUnavailable' : 'workerStatusFailed')} />
        <Button label={t('retry')} variant="outline" onPress={() => void application.refresh()} />
      </> : null}
      {approved ? <>
        {bookingTabs ? (
          <SegmentedControl value={bookingTab} onChange={setBookingTab} options={[
            { key: 'active', label: t('activeTab') },
            { key: 'completed', label: t('completedTab') },
            { key: 'cancelled', label: t('showCancelledBtn') },
          ]} />
        ) : null}
        {chat ? (
          <View style={styles.search}>
            <Search size={17} color={Colors.textSecondary} />
            <TextInput accessibilityLabel={t('searchConversationsPlaceholder')} placeholder={t('searchConversationsPlaceholder')}
              placeholderTextColor={Colors.textSecondary} value={search} onChangeText={setSearch}
              returnKeyType="search" style={styles.searchInput} />
          </View>
        ) : null}
        <DirectBookingList
          list={bookingTabs ? bookingTab : list}
          workerId={bookingTabs || list === 'incoming' ? worker.id : undefined}
          chat={chat}
          bookingCards={bookingTabs}
          search={search}
          showEmpty
        />
      </> : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  content: { width: '100%', maxWidth: 680, alignSelf: 'center', padding: Spacing.xl, gap: Spacing.lg },
  header: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  grow: { flex: 1, minWidth: 0 },
  title: { fontFamily: Typography.fonts.headingBold, fontSize: Typography.sizes.h1, color: Colors.textPrimary },
  headerIcon: { width: 40, height: 40, borderRadius: Radii.pill, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.surface },
  search: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, paddingHorizontal: Spacing.md, borderRadius: Radii.input, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.surface },
  searchInput: { flex: 1, minWidth: 0, paddingVertical: Spacing.md, fontFamily: Typography.fonts.bodyRegular, color: Colors.textPrimary },
});
