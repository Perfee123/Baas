import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDownLeft,
  Calendar,
  CheckCircle2,
  Clock,
  Info,
  TrendingUp,
  Wallet,
} from 'lucide-react-native';
import { ActivityIndicator as Spinner, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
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
import { hapticLight, hapticSelect } from '@/utils/haptics';
import { formatLkrMinorUnits } from '@/utils/validation';
import type { SimulatedPaymentStage, SimulatedPaymentOutcome } from '@/types/database';

type Period = 'daily' | 'weekly' | 'monthly';
type DatePreset = 'all' | '7d' | '30d' | 'custom';

type History = {
  id: string;
  created_at: string;
  stage: SimulatedPaymentStage;
  amount_minor_units: number;
  outcome: SimulatedPaymentOutcome;
  title: string;
  customer_name: string | null;
};

type Earnings = {
  today: number;
  week: number;
  month: number;
  lifetime: number;
  outstanding: number;
  completed: number;
  chart: { day: string; amount: number }[];
  history: History[];
};

function colomboDateStr(offsetDays = 0) {
  const now = new Date(Date.now() + 330 * 60_000 + offsetDays * 86_400_000);
  return now.toISOString().slice(0, 10);
}

function compactAmount(minorUnits: number) {
  const lkr = minorUnits / 100;
  if (lkr <= 0) return '';
  if (lkr >= 1000) return `${(lkr / 1000).toFixed(lkr >= 10000 ? 0 : 1)}k`;
  return String(Math.round(lkr));
}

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
  const [datePreset, setDatePreset] = useState<DatePreset>('all');
  const [fromInput, setFromInput] = useState('');
  const [toInput, setToInput] = useState('');
  const [dates, setDates] = useState({ from: '', to: '' });
  const [invalid, setInvalid] = useState(false);
  const [selectedBarDay, setSelectedBarDay] = useState<string | null>(null);
  const [older, setOlder] = useState<History[]>([]);
  const [more, setMore] = useState<boolean>();
  const [olderFailed, setOlderFailed] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const revision = useRef(0);

  const read = useCallback(async (cursor?: History) => {
    const { data, error } = await client.rpc('worker_earnings', {
      period,
      date_from: dates.from || null,
      date_to: dates.to || null,
      payment_stage: stage === 'all' ? null : stage,
      before_time: cursor?.created_at ?? null,
      before_id: cursor?.id ?? null,
    }).retry(false);
    if (error) throw error;
    return data as Earnings;
  }, [client, dates.from, dates.to, period, stage]);

  const initial = useCallback(() => read(), [read]);
  const { data: liveData, loading, failed, unavailable, refreshing, refresh } = useFocusedBookingQuery(initial, 0);
  const [cachedData, setCachedData] = useState<Earnings | null>(null);
  useEffect(() => {
    if (liveData) setCachedData(liveData);
  }, [liveData]);
  const data = liveData ?? cachedData;
  const isUpdating = Boolean(data && loading);
  const money = (value: number) => formatLkrMinorUnits(value, `${language}-LK`);

  const transactions = useMemo(
    () => [...new Map([...(data?.history.slice(0, 20) ?? []), ...older].map((row) => [row.id, row])).values()],
    [data?.history, older]
  );

  const chartStats = useMemo(() => {
    const bars = data?.chart ?? [];
    const maxVal = Math.max(1, ...bars.map((b) => b.amount));
    const totalVal = bars.reduce((sum, b) => sum + b.amount, 0);
    const activeBar =
      bars.find((b) => b.day === selectedBarDay) ??
      bars.reduce<{ day: string; amount: number } | null>(
        (best, cur) => (!best || cur.amount >= best.amount ? cur : best),
        null
      );
    return { maxVal, totalVal, activeBar };
  }, [data?.chart, selectedBarDay]);

  function resetHistory() {
    revision.current += 1;
    setOlder([]);
    setMore(undefined);
    setOlderFailed(false);
    setLoadingMore(false);
  }

  function applyPreset(preset: DatePreset) {
    hapticSelect();
    setDatePreset(preset);
    setInvalid(false);
    if (preset === 'all') {
      if (dates.from || dates.to) {
        resetHistory();
        setDates({ from: '', to: '' });
      }
      return;
    }
    if (preset === '7d') {
      const next = { from: colomboDateStr(-6), to: colomboDateStr(0) };
      resetHistory();
      setDates(next);
      return;
    }
    if (preset === '30d') {
      const next = { from: colomboDateStr(-29), to: colomboDateStr(0) };
      resetHistory();
      setDates(next);
    }
  }

  function applyDates() {
    const from = fromInput.trim();
    const to = toInput.trim();
    const valid = (value: string) => {
      const date = new Date(`${value}T00:00:00Z`);
      return (
        !value ||
        (/^\d{4}-\d{2}-\d{2}$/.test(value) &&
          Number(value.slice(0, 4)) > 0 &&
          Number.isFinite(date.getTime()) &&
          date.toISOString().slice(0, 10) === value)
      );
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
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + Spacing.lg, paddingBottom: insets.bottom + 108 },
      ]}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          tintColor={Colors.primaryBright}
          onRefresh={() => void refresh(true)}
        />
      }>
      <View style={styles.header}>
        <View style={styles.headerCopy}>
          <Text accessibilityRole="header" style={styles.heading}>{t('earningsTitle')}</Text>
          <View style={styles.headerSubRow}>
            <View style={styles.simPill}>
              <Info size={12} color={Colors.primary} />
              <Text numberOfLines={1} style={styles.simPillText}>{t('directPaymentSimulated')}</Text>
            </View>
            {isUpdating ? (
              <View style={styles.updatingPill}>
                <Spinner size="small" color={Colors.primaryBright} />
                <Text style={styles.updatingText}>{t('earningsUpdating')}</Text>
              </View>
            ) : null}
          </View>
        </View>
        <View style={styles.headerIcon}>
          <Wallet size={20} color={Colors.primaryBright} strokeWidth={2.1} />
        </View>
      </View>

      {!data && loading ? <ConstructionLoader size="sm" message={t('loadingText')} /> : null}
      {failed && !data ? (
        <View style={styles.stack}>
          <StatusBanner message={t(unavailable ? 'earningsUnavailable' : 'directReadFailed')} />
          <Button label={t('retry')} variant="outline" loading={refreshing} onPress={() => void refresh(true)} />
        </View>
      ) : null}

      {data ? (
        <>
          {/* 1. Crisp Vivid Cobalt Wallet Card (no overflowing circles) */}
          <View style={styles.heroCard}>
            <View style={styles.heroTop}>
              <View style={styles.heroTopLeft}>
                <Text style={styles.heroLabel}>{t('earningsLifetime')}</Text>
                <Text numberOfLines={1} adjustsFontSizeToFit style={styles.heroAmount}>
                  {money(data.lifetime)}
                </Text>
              </View>
              <View style={styles.heroCountPill}>
                <CheckCircle2 size={13} color="#34D399" />
                <Text style={styles.heroCountText}>
                  {data.completed.toLocaleString(language)} {t('jobsLabel')}
                </Text>
              </View>
            </View>

            <View style={styles.heroSubRow}>
              <View style={styles.heroSubBox}>
                <Text style={styles.heroSubLabel}>{t('workerTodayEarnings')}</Text>
                <Text numberOfLines={1} adjustsFontSizeToFit style={styles.heroSubVal}>
                  {money(data.today)}
                </Text>
              </View>
              <View style={styles.heroSubBox}>
                <Text style={styles.heroSubLabel}>{t('earningsOutstanding')}</Text>
                <Text numberOfLines={1} adjustsFontSizeToFit style={styles.heroSubVal}>
                  {money(data.outstanding)}
                </Text>
              </View>
            </View>
          </View>

          {/* 2. Non-Redundant 2x2 Summary Cards (no Android elevation grey box) */}
          <View style={styles.grid}>
            <View style={styles.gridRow}>
              <View style={styles.metricCard}>
                <View style={[styles.metricIconBadge, { backgroundColor: Colors.surfaceTint }]}>
                  <Calendar size={17} color={Colors.primaryBright} />
                </View>
                <Text style={styles.metricLabel}>{t('earningsWeek')}</Text>
                <Text numberOfLines={1} adjustsFontSizeToFit style={styles.metricAmount}>{money(data.week)}</Text>
              </View>

              <View style={styles.metricCard}>
                <View style={[styles.metricIconBadge, { backgroundColor: Colors.secondarySoft }]}>
                  <TrendingUp size={17} color={Colors.secondary} />
                </View>
                <Text style={styles.metricLabel}>{t('earningsMonth')}</Text>
                <Text numberOfLines={1} adjustsFontSizeToFit style={styles.metricAmount}>{money(data.month)}</Text>
              </View>
            </View>

            <View style={styles.gridRow}>
              <View style={styles.metricCard}>
                <View style={[styles.metricIconBadge, { backgroundColor: Colors.successBg }]}>
                  <CheckCircle2 size={17} color={Colors.success} />
                </View>
                <Text style={styles.metricLabel}>{t('earningsCompleted')}</Text>
                <Text style={styles.metricAmount}>{data.completed.toLocaleString(language)}</Text>
              </View>

              <View style={styles.metricCard}>
                <View style={[styles.metricIconBadge, { backgroundColor: Colors.warningBg }]}>
                  <Clock size={17} color={Colors.amber} />
                </View>
                <Text style={styles.metricLabel}>{t('earningsAvgPerJob')}</Text>
                <Text numberOfLines={1} adjustsFontSizeToFit style={styles.metricAmount}>
                  {money(data.completed > 0 ? Math.round(data.lifetime / data.completed) : 0)}
                </Text>
              </View>
            </View>
          </View>

          {/* 3. Interactive Earnings Chart Card */}
          <Card radius="lg" padding="lg" style={styles.elevatedCard}>
            <View style={styles.chartHeader}>
              <View style={styles.chartHeaderCopy}>
                <Text accessibilityRole="header" style={styles.sectionTitle}>{t('earningsChart')}</Text>
                <Text style={styles.secondary}>{t('earningsTapBarHint')}</Text>
              </View>
              <View style={styles.chartTotalBadge}>
                <Text style={styles.chartTotalLabel}>{t('earningsPeriodTotal')}</Text>
                <Text style={styles.chartTotalVal}>{money(chartStats.totalVal)}</Text>
              </View>
            </View>

            <SegmentedControl
              value={period}
              onChange={(next) => {
                resetHistory();
                setSelectedBarDay(null);
                setPeriod(next);
              }}
              options={[
                { key: 'daily', label: t('earningsDaily') },
                { key: 'weekly', label: t('earningsWeekly') },
                { key: 'monthly', label: t('earningsMonthly') },
              ]}
            />

            {chartStats.activeBar ? (
              <View style={styles.selectedBarPill}>
                <Text style={styles.selectedBarDate}>
                  {new Date(`${chartStats.activeBar.day}T00:00:00+05:30`).toLocaleDateString(`${language}-LK`, {
                    dateStyle: 'medium',
                    timeZone: 'Asia/Colombo',
                  })}
                </Text>
                <Text style={styles.selectedBarAmount}>{money(chartStats.activeBar.amount)}</Text>
              </View>
            ) : null}

            <View style={styles.chart}>
              {data.chart.map((bar) => {
                const label = new Date(`${bar.day}T00:00:00+05:30`).toLocaleDateString(`${language}-LK`, {
                  month: period === 'monthly' ? 'short' : 'numeric',
                  ...(period === 'monthly' ? {} : { day: 'numeric' }),
                  timeZone: 'Asia/Colombo',
                });
                const isSelected = chartStats.activeBar?.day === bar.day;
                const isPeak = bar.amount > 0 && bar.amount === chartStats.maxVal;
                const barHeight = bar.amount > 0 ? Math.max(10, (100 * bar.amount) / chartStats.maxVal) : 5;
                const shortAmt = compactAmount(bar.amount);
                return (
                  <Pressable
                    key={bar.day}
                    accessible
                    accessibilityRole="button"
                    accessibilityLabel={`${label}, ${money(bar.amount)}`}
                    onPress={() => {
                      hapticLight();
                      setSelectedBarDay(bar.day);
                    }}
                    style={styles.column}>
                    <Text numberOfLines={1} style={[styles.barValueLabel, (isPeak || isSelected) && styles.barValueLabelPeak]}>
                      {shortAmt}
                    </Text>
                    <View style={styles.barTrack}>
                      <View
                        style={[
                          styles.bar,
                          {
                            height: barHeight,
                            backgroundColor: isSelected
                              ? Colors.primary
                              : isPeak
                                ? Colors.primaryBright
                                : bar.amount > 0
                                  ? '#60A5FA'
                                  : '#E2E8F0',
                          },
                        ]}
                      />
                    </View>
                    <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.axis, (isPeak || isSelected) && styles.axisPeak]}>
                      {label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </Card>

          {/* 4. Payment History */}
          <Text accessibilityRole="header" style={styles.sectionTitle}>{t('directPaymentHistory')}</Text>
          <Card radius="lg" padding="lg" style={styles.elevatedCard}>
            <SegmentedControl
              value={stage}
              onChange={(next) => {
                resetHistory();
                setStage(next);
              }}
              options={[
                { key: 'all', label: t('earningsAllStages') },
                { key: 'deposit', label: t('directPaymentDeposit') },
                { key: 'balance', label: t('directPaymentBalance') },
              ]}
            />

            {/* Quick Date Presets */}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.presetsRow}>
              {(
                [
                  { key: 'all', label: t('earningsPresetAll') },
                  { key: '7d', label: t('earningsPreset7d') },
                  { key: '30d', label: t('earningsPreset30d') },
                  { key: 'custom', label: t('earningsPresetCustom') },
                ] as const
              ).map((preset) => {
                const active = datePreset === preset.key;
                return (
                  <Pressable
                    key={preset.key}
                    onPress={() => applyPreset(preset.key)}
                    style={[styles.presetChip, active && styles.presetChipActive]}>
                    <Text style={[styles.presetChipText, active && styles.presetChipTextActive]}>
                      {preset.label}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            {datePreset === 'custom' ? (
              <View style={styles.customDatesBox}>
                <View style={styles.dateFilterRow}>
                  <View style={styles.dateInputWrap}>
                    <Input label={t('earningsFrom')} value={fromInput} onChangeText={setFromInput} placeholder="YYYY-MM-DD" maxLength={10} />
                  </View>
                  <View style={styles.dateInputWrap}>
                    <Input label={t('earningsTo')} value={toInput} onChangeText={setToInput} placeholder="YYYY-MM-DD" maxLength={10} />
                  </View>
                </View>
                {invalid ? <StatusBanner message={t('earningsInvalidDates')} /> : null}
                <Button label={t('earningsApply')} variant="outline" onPress={applyDates} />
              </View>
            ) : null}

            {!transactions.length ? (
              <View style={styles.emptyHistory}>
                <View style={styles.emptyHistoryIcon}>
                  <Wallet size={22} color={Colors.primaryBright} />
                </View>
                <Text style={styles.secondary}>{t('directNoPayments')}</Text>
              </View>
            ) : null}

            {transactions.map((row) => {
              const ok = row.outcome === 'succeeded';
              return (
                <View key={row.id} style={styles.historyRow}>
                  <View style={[styles.historyIconBox, ok ? styles.historyIconOk : styles.historyIconFail]}>
                    {ok ? (
                      <ArrowDownLeft size={18} color={Colors.success} strokeWidth={2.2} />
                    ) : (
                      <AlertCircle size={18} color={Colors.danger} strokeWidth={2.2} />
                    )}
                  </View>
                  <View style={styles.historyCenter}>
                    <Text numberOfLines={1} style={styles.historyTitle}>{row.title}</Text>
                    <Text numberOfLines={1} style={styles.secondary}>
                      {row.customer_name || t('directCustomer')} ·{' '}
                      {new Date(row.created_at).toLocaleString(`${language}-LK`, {
                        month: 'short',
                        day: 'numeric',
                        hour: 'numeric',
                        minute: '2-digit',
                        timeZone: 'Asia/Colombo',
                      })}
                    </Text>
                  </View>
                  <View style={styles.historyRight}>
                    <Text style={[styles.historyAmount, !ok && { color: Colors.danger }]}>
                      {money(row.amount_minor_units)}
                    </Text>
                    <View style={[styles.stagePill, ok ? styles.stagePillOk : styles.stagePillFail]}>
                      <Text style={[styles.stagePillText, { color: ok ? Colors.success : Colors.danger }]}>
                        {t(row.stage === 'deposit' ? 'directPaymentDeposit' : 'directPaymentBalance')}
                      </Text>
                    </View>
                  </View>
                </View>
              );
            })}

            {olderFailed ? <StatusBanner message={t('directReadFailed')} /> : null}
            {(more ?? data.history.length > 20) ? (
              <Button
                label={t(olderFailed ? 'retry' : 'directLoadMore')}
                variant="outline"
                loading={loadingMore}
                onPress={() => void loadMore()}
              />
            ) : null}
          </Card>
        </>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  content: {
    alignSelf: 'center',
    width: '100%',
    maxWidth: 720,
    paddingHorizontal: Spacing.xl,
    gap: Spacing.lg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.md,
  },
  headerCopy: {
    flex: 1,
    gap: 5,
  },
  headerSubRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    flexWrap: 'wrap',
  },
  updatingPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: Radii.pill,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  updatingText: {
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: 11,
    color: Colors.textSecondary,
  },
  heading: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 28,
    color: Colors.textPrimary,
    letterSpacing: -0.6,
  },
  simPill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: Radii.pill,
    backgroundColor: Colors.surfaceTint,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
  },
  simPillText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 11,
    color: Colors.primary,
  },
  headerIcon: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: Colors.accentBorder,
    backgroundColor: Colors.surfaceTint,
  },
  stack: { gap: Spacing.md },
  heroCard: {
    borderRadius: 24,
    backgroundColor: '#1D4ED8',
    padding: Spacing.xl,
    gap: Spacing.md,
    borderWidth: 1,
    borderColor: '#1E40AF',
  },
  heroTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: Spacing.md,
  },
  heroTopLeft: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  heroLabel: {
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: Typography.sizes.caption,
    color: 'rgba(255,255,255,0.82)',
  },
  heroAmount: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 30,
    color: Colors.textInverse,
    letterSpacing: -0.6,
  },
  heroCountPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radii.pill,
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  heroCountText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 11.5,
    color: Colors.textInverse,
  },
  heroSubRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  heroSubBox: {
    flex: 1,
    padding: Spacing.md,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.15)',
    gap: 2,
  },
  heroSubLabel: {
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: 11,
    color: 'rgba(255,255,255,0.82)',
  },
  heroSubVal: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 15.5,
    color: Colors.textInverse,
  },
  grid: { gap: Spacing.sm },
  gridRow: { flexDirection: 'row', gap: Spacing.sm },
  metricCard: {
    flex: 1,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.background,
    padding: Spacing.lg,
    gap: Spacing.xs,
  },
  metricIconBadge: {
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  metricLabel: {
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: Typography.sizes.caption,
    color: Colors.textSecondary,
  },
  metricAmount: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 17.5,
    color: Colors.textPrimary,
  },
  elevatedCard: {
    gap: Spacing.md,
    borderRadius: 22,
  },
  chartHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  chartHeaderCopy: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  chartTotalBadge: {
    alignItems: 'flex-end',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    backgroundColor: Colors.surfaceTint,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
  },
  chartTotalLabel: {
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: 10,
    color: Colors.textSecondary,
  },
  chartTotalVal: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 13.5,
    color: Colors.primary,
  },
  selectedBarPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.md,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  selectedBarDate: {
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: Typography.sizes.caption,
    color: Colors.textSecondary,
  },
  selectedBarAmount: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.callout,
    color: Colors.primary,
  },
  sectionTitle: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 18,
    color: Colors.textPrimary,
  },
  secondary: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.caption,
    color: Colors.textSecondary,
  },
  chart: {
    flexDirection: 'row',
    gap: Spacing.xs,
    paddingTop: Spacing.xs,
  },
  column: { flex: 1, minWidth: 0, gap: 4, alignItems: 'center' },
  barValueLabel: {
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: 9.5,
    color: Colors.textMuted,
    height: 13,
  },
  barValueLabelPeak: {
    fontFamily: Typography.fonts.bodySemiBold,
    color: Colors.primary,
  },
  barTrack: {
    width: '100%',
    height: 104,
    backgroundColor: Colors.surface,
    borderRadius: 10,
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  bar: {
    width: '100%',
    borderRadius: 10,
  },
  axis: {
    textAlign: 'center',
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: 10,
    color: Colors.textSecondary,
  },
  axisPeak: {
    fontFamily: Typography.fonts.bodySemiBold,
    color: Colors.primary,
  },
  presetsRow: {
    gap: Spacing.xs,
  },
  presetChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  presetChipActive: {
    borderColor: Colors.primaryBright,
    backgroundColor: Colors.surfaceTint,
  },
  presetChipText: {
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: Typography.sizes.caption,
    color: Colors.textSecondary,
  },
  presetChipTextActive: {
    fontFamily: Typography.fonts.bodySemiBold,
    color: Colors.primary,
  },
  customDatesBox: {
    gap: Spacing.sm,
    paddingTop: Spacing.xs,
  },
  dateFilterRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  dateInputWrap: {
    flex: 1,
    minWidth: 0,
  },
  emptyHistory: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.xl,
    gap: Spacing.sm,
  },
  emptyHistoryIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: Colors.surfaceTint,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  historyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    paddingTop: Spacing.md,
  },
  historyIconBox: {
    width: 40,
    height: 40,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    flexShrink: 0,
  },
  historyIconOk: {
    backgroundColor: Colors.successBg,
    borderColor: Colors.successBorder,
  },
  historyIconFail: {
    backgroundColor: Colors.dangerBg,
    borderColor: Colors.errorBorder,
  },
  historyCenter: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  historyTitle: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
  },
  historyRight: {
    alignItems: 'flex-end',
    gap: 4,
    flexShrink: 0,
  },
  historyAmount: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
  },
  stagePill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: Radii.pill,
    borderWidth: 1,
  },
  stagePillOk: {
    backgroundColor: Colors.successBg,
    borderColor: Colors.successBorder,
  },
  stagePillFail: {
    backgroundColor: Colors.dangerBg,
    borderColor: Colors.errorBorder,
  },
  stagePillText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 10.5,
  },
});
