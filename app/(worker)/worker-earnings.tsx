import { useCallback, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ConstructionLoader } from '@/components/ui/ConstructionLoader';
import { Input } from '@/components/ui/Input';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { StatusBanner } from '@/components/ui/StatusBanner';
import { Colors, Radii, Spacing, Typography } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { useLanguage } from '@/context/LanguageContext';
import { useFocusedBookingQuery } from '@/components/marketplace/useDirectBookings';
import { formatLkrMinorUnits } from '@/utils/validation';
import type { SimulatedPaymentStage, SimulatedPaymentOutcome } from '@/types/database';

type Period = 'daily' | 'weekly' | 'monthly';
type History = { id: string; created_at: string; stage: SimulatedPaymentStage; amount_minor_units: number;
  outcome: SimulatedPaymentOutcome; title: string; customer_name: string | null };
type Earnings = { today: number; week: number; month: number; lifetime: number; outstanding: number; completed: number;
  chart: { day: string; amount: number }[]; history: History[] };
const summary = [
  ['today', 'workerTodayEarnings'], ['week', 'earningsWeek'], ['month', 'earningsMonth'],
  ['lifetime', 'earningsLifetime'], ['outstanding', 'earningsOutstanding'], ['completed', 'earningsCompleted'],
] as const;

export default function WorkerEarnings() {
  const { sessionId } = useAuth();
  return <ScopedEarnings key={sessionId} />;
}

function ScopedEarnings() {
  const insets = useSafeAreaInsets();
  const { client } = useAuth();
  const { t, language } = useLanguage();
  const [period, setPeriod] = useState<Period>('daily');
  const [stage, setStage] = useState<'all' | SimulatedPaymentStage>('all');
  const [fromInput, setFromInput] = useState('');
  const [toInput, setToInput] = useState('');
  const [dates, setDates] = useState({ from: '', to: '' });
  const [invalid, setInvalid] = useState(false);
  const [older, setOlder] = useState<History[]>([]);
  const [more, setMore] = useState<boolean>();
  const [olderFailed, setOlderFailed] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const revision = useRef(0);
  const read = useCallback(async (cursor?: History) => {
    const { data, error } = await client.rpc('worker_earnings', {
      period, date_from: dates.from || null, date_to: dates.to || null, payment_stage: stage === 'all' ? null : stage,
      before_time: cursor?.created_at ?? null, before_id: cursor?.id ?? null,
    }).retry(false);
    if (error) throw error;
    return data as Earnings;
  }, [client, dates.from, dates.to, period, stage]);
  const initial = useCallback(() => read(), [read]);
  const { data, loading, failed, unavailable, refreshing, refresh } = useFocusedBookingQuery(initial, 0);
  const money = (value: number) => formatLkrMinorUnits(value, language + '-LK');
  const transactions = [...new Map([...(data?.history.slice(0, 20) ?? []), ...older].map((row) => [row.id, row])).values()];
  const max = Math.max(1, ...(data?.chart.map((bar) => bar.amount) ?? []));

  function resetHistory() {
    revision.current += 1;
    setOlder([]);
    setMore(undefined);
    setOlderFailed(false);
    setLoadingMore(false);
  }

  function applyDates() {
    const from = fromInput.trim();
    const to = toInput.trim();
    const valid = (value: string) => {
      const date = new Date(value + 'T00:00:00Z');
      return !value || (/^\d{4}-\d{2}-\d{2}$/.test(value) && Number(value.slice(0, 4)) > 0 && Number.isFinite(date.getTime())
        && date.toISOString().slice(0, 10) === value);
    };
    if (!valid(from) || !valid(to) || (from && to && from > to)) {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    if (from !== dates.from || to !== dates.to) {
      resetHistory();
      setDates({ from, to });
    }
  }

  async function loadMore() {
    if (loadingMore || !transactions.length) return;
    const request = ++revision.current;
    setLoadingMore(true);
    setOlderFailed(false);
    try {
      const next = await read(transactions[transactions.length - 1]);
      if (revision.current !== request) return;
      setOlder((rows) => [...rows, ...next.history.slice(0, 20)]);
      setMore(next.history.length > 20);
    } catch {
      if (revision.current === request) setOlderFailed(true);
    } finally {
      if (revision.current === request) setLoadingMore(false);
    }
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={[styles.content, {
      paddingTop: insets.top + Spacing.xl, paddingBottom: insets.bottom + 108,
    }]} keyboardShouldPersistTaps="handled">
      <Text accessibilityRole="header" style={styles.heading}>{t('earningsTitle')}</Text>
      <StatusBanner tone="info" message={t('directPaymentNotice')} />
      {loading ? <ConstructionLoader size="sm" message={t('loadingText')} /> : null}
      {failed ? <>
        <StatusBanner message={t(unavailable ? 'earningsUnavailable' : 'directReadFailed')} />
        <Button label={t('retry')} variant="outline" loading={refreshing} onPress={() => void refresh(true)} />
      </> : null}
      {data ? <>
        <View style={styles.grid}>
          {summary.map(([field, label]) => (
            <Card key={field} style={styles.metric} padding="md">
              <Text style={styles.secondary}>{t(label)}</Text>
              <Text style={styles.amount}>{field === 'completed' ? data[field].toLocaleString(language) : money(data[field])}</Text>
            </Card>
          ))}
        </View>
        <Card style={styles.stack}>
          <Text accessibilityRole="header" style={styles.sectionTitle}>{t('earningsChart')}</Text>
          <SegmentedControl value={period} onChange={(next) => { resetHistory(); setPeriod(next); }} options={[
            { key: 'daily', label: t('earningsDaily') }, { key: 'weekly', label: t('earningsWeekly') },
            { key: 'monthly', label: t('earningsMonthly') },
          ]} />
          <View style={styles.chart}>
            {data.chart.map((bar) => {
              const label = new Date(bar.day + 'T00:00:00+05:30').toLocaleDateString(language + '-LK', {
                month: period === 'monthly' ? 'short' : 'numeric',
                ...(period === 'monthly' ? {} : { day: 'numeric' }), timeZone: 'Asia/Colombo',
              });
              return <View key={bar.day} accessible accessibilityLabel={label + ', ' + money(bar.amount)} style={styles.column}>
                <View style={styles.barTrack}><View style={[styles.bar, { height: 100 * bar.amount / max }]} /></View>
                <Text numberOfLines={1} adjustsFontSizeToFit style={styles.axis}>{label}</Text>
              </View>;
            })}
          </View>
        </Card>
        <Text accessibilityRole="header" style={styles.sectionTitle}>{t('directPaymentHistory')}</Text>
        <Card style={styles.stack}>
          <SegmentedControl value={stage} onChange={(next) => { resetHistory(); setStage(next); }} options={[
            { key: 'all', label: t('earningsAllStages') }, { key: 'deposit', label: t('directPaymentDeposit') },
            { key: 'balance', label: t('directPaymentBalance') },
          ]} />
          <View style={styles.grid}>
            <View style={styles.metric}><Input label={t('earningsFrom')} value={fromInput} onChangeText={setFromInput} placeholder="YYYY-MM-DD" maxLength={10} /></View>
            <View style={styles.metric}><Input label={t('earningsTo')} value={toInput} onChangeText={setToInput} placeholder="YYYY-MM-DD" maxLength={10} /></View>
          </View>
          {invalid ? <StatusBanner message={t('earningsInvalidDates')} /> : null}
          <Button label={t('earningsApply')} variant="outline" onPress={applyDates} />
          {!transactions.length ? <Text style={styles.secondary}>{t('directNoPayments')}</Text> : null}
          {transactions.map((row) => (
            <View key={row.id} style={styles.historyRow}>
              <Text style={styles.sectionTitle}>{row.title}</Text>
              <Text style={styles.secondary}>{row.customer_name || t('directCustomer')}</Text>
              <Text style={styles.secondary}>{new Date(row.created_at).toLocaleString(language + '-LK', {
                dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Colombo',
              })}</Text>
              <Text style={styles.amount}>{money(row.amount_minor_units)}</Text>
              <Text style={styles.secondary}>{t(row.stage === 'deposit' ? 'directPaymentDeposit' : 'directPaymentBalance')}
                {' · '}{t(row.outcome === 'succeeded' ? 'directPaymentSucceeded' : 'directPaymentFailed')}</Text>
            </View>
          ))}
          {olderFailed ? <StatusBanner message={t('directReadFailed')} /> : null}
          {(more ?? data.history.length > 20) ? (
            <Button label={t(olderFailed ? 'retry' : 'directLoadMore')} variant="outline" loading={loadingMore}
              onPress={() => void loadMore()} />
          ) : null}
        </Card>
      </> : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.surfaceMuted },
  content: { alignSelf: 'center', width: '100%', maxWidth: 760, paddingHorizontal: Spacing.lg, gap: Spacing.md },
  heading: { fontFamily: Typography.fonts.headingBold, fontSize: Typography.sizes.h1, color: Colors.textPrimary },
  sectionTitle: { fontFamily: Typography.fonts.headingSemiBold, fontSize: Typography.sizes.body, color: Colors.textPrimary },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  metric: { flexBasis: '46%', flexGrow: 1, minWidth: 105, gap: Spacing.sm },
  stack: { gap: Spacing.md },
  secondary: { fontFamily: Typography.fonts.bodyRegular, color: Colors.textSecondary },
  amount: { fontFamily: Typography.fonts.headingBold, fontSize: Typography.sizes.h3, color: Colors.textPrimary },
  chart: { flexDirection: 'row', gap: Spacing.xs },
  column: { flex: 1, minWidth: 0, gap: Spacing.xs },
  barTrack: { height: 100, backgroundColor: Colors.surfaceTint, borderRadius: Radii.sm, justifyContent: 'flex-end', overflow: 'hidden' },
  bar: { backgroundColor: Colors.primaryBright, borderRadius: Radii.sm },
  axis: { textAlign: 'center', fontFamily: Typography.fonts.bodyMedium, fontSize: 10, color: Colors.textSecondary },
  historyRow: { borderTopWidth: 1, borderTopColor: Colors.border, paddingTop: Spacing.md, gap: Spacing.xs },
});
