import { createContext, useContext, useState } from 'react';
import { useRouter } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { TranslationKey } from '@/constants/translations';
import { Colors, Spacing, Typography } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { useLanguage } from '@/context/LanguageContext';
import type { BookingList } from '@/lib/directBookings';
import { Button } from '@/components/ui/Button';
import { StatusBanner } from '@/components/ui/StatusBanner';
import { DirectBookingList } from './DirectBookingList';
import { WorkerRegistrationForm, type WorkerApplication } from '@/components/auth/WorkerRegistrationForm';

export const WorkerApplicationContext = createContext<{
  data?: WorkerApplication | null;
  loading: boolean;
  failed: boolean;
  unavailable: boolean;
  refresh: () => Promise<void>;
} | null>(null);

export function WorkerRequestsScreen({ title, list, chat, home }: {
  title: TranslationKey; list: BookingList; chat?: boolean; home?: boolean;
}) {
  const { t } = useLanguage();
  const { profile, signOut, setRole } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [signingOut, setSigningOut] = useState(false);
  const [failed, setFailed] = useState(false);
  const [editing, setEditing] = useState<WorkerApplication | null>();
  const [saved, setSaved] = useState(false);
  const [switching, setSwitching] = useState(false);
  const [switchFailed, setSwitchFailed] = useState(false);
  const application = useContext(WorkerApplicationContext);
  const worker = application?.data;

  async function logOut() {
    setFailed(false);
    setSigningOut(true);
    try {
      await signOut();
    } catch {
      setFailed(true);
    } finally {
      setSigningOut(false);
    }
  }

  async function returnToCustomer() {
    setSwitching(true);
    setSwitchFailed(false);
    try {
      await setRole('customer');
      router.replace('/(tabs)');
    } catch {
      setSwitchFailed(true);
    } finally {
      setSwitching(false);
    }
  }

  if (editing !== undefined) return <WorkerRegistrationForm application={editing ?? undefined} onBack={() => setEditing(undefined)}
    onSaved={() => { setEditing(undefined); setSaved(true); void application?.refresh(); }} />;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={[styles.content, { paddingTop: insets.top + Spacing.xl }]}>
      <View style={styles.header}>
        <View style={styles.headerCopy}>
          <Text style={styles.title}>{t(title)}</Text>
          {home && profile?.fullName ? <Text style={styles.name}>{profile.fullName}</Text> : null}
        </View>
        {home ? <Button label={t('logOut')} variant="outline" fullWidth={false} loading={signingOut} disabled={switching} onPress={() => void logOut()} /> : null}
      </View>
      {failed ? <StatusBanner message={t('directActionFailed')} tone="error" /> : null}
      {switchFailed ? <StatusBanner message={t('authSaveRoleError')} tone="error" /> : null}
      {home && profile?.canReturnToCustomer ? (
        <Button label={t('returnToCustomerAccount')} variant="outline" loading={switching} disabled={signingOut} onPress={() => void returnToCustomer()} />
      ) : null}
      {saved ? <StatusBanner message={t('directActionSaved')} tone="success" /> : null}
      {application?.loading ? <Text style={styles.name}>{t('loadingText')}</Text> : null}
      {application?.failed ? <>
        <StatusBanner message={t(application.unavailable ? 'workerRegistrationUnavailable' : 'workerStatusFailed')} />
        <Button label={t('retry')} variant="outline" onPress={() => void application.refresh()} />
      </> : null}
      {home && application?.data === null ? <>
        <StatusBanner message={t('workerRecordUnavailable')} tone="info" />
        <Button label={t('workerCompleteProfile')} variant="outline" onPress={() => setEditing(null)} />
      </> : null}
      {home && worker ? <>
        <StatusBanner message={t(worker.verification === 'approved' ? 'workerApproved' : worker.verification === 'rejected'
          ? 'workerRejected' : 'workerPending')} tone={worker.verification === 'approved' ? 'success' : 'info'} />
        <Button label={t('workerEdit')} variant="outline" onPress={() => { setSaved(false); setEditing(worker); }} />
      </> : null}
      {worker?.verification === 'approved' ? <>
        {home ? <Text style={styles.sectionTitle}>{t('directIncoming')}</Text> : null}
        <DirectBookingList list={list} chat={chat} showEmpty />
      </> : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  content: { width: '100%', maxWidth: 680, alignSelf: 'center', padding: Spacing.xl, gap: Spacing.lg },
  header: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  headerCopy: { flex: 1 },
  title: { fontFamily: Typography.fonts.headingBold, fontSize: Typography.sizes.h1, color: Colors.textPrimary },
  sectionTitle: { fontFamily: Typography.fonts.headingBold, fontSize: Typography.sizes.h3, color: Colors.textPrimary },
  name: { fontFamily: Typography.fonts.bodyRegular, color: Colors.textSecondary },
});
