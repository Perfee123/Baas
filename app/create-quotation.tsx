import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  ActivityIndicator,
  Keyboard,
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
  Clock,
  MapPin,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
} from 'lucide-react-native';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ClockTimePickerModal } from '@/components/ui/ClockTimePickerModal';
import { ConstructionLoader } from '@/components/ui/ConstructionLoader';
import { Input } from '@/components/ui/Input';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { StatusBanner } from '@/components/ui/StatusBanner';
import { Colors, Radii, Spacing, Typography } from '@/constants/theme';
import type { TranslationKey } from '@/constants/translations';
import { useAuth } from '@/context/AuthContext';
import { useLanguage } from '@/context/LanguageContext';
import { aiErrorLabel, requestBookingAssistant } from '@/lib/bookingAssistant';
import { getDirectBooking, parseBookingSchedule } from '@/lib/directBookings';
import {
  useDirectBookingAction,
  useFocusedBookingQuery,
} from '@/components/marketplace/useDirectBookings';
import { hapticLight, hapticSelect, hapticSuccess } from '@/utils/haptics';
import { formatLkr } from '@/utils/validation';

const DURATION_PRESETS = [30, 60, 120, 180, 240] as const;

function colomboDatePlusDays(days: number) {
  const d = new Date(Date.now() + 330 * 60_000 + days * 86_400_000);
  return d.toISOString().slice(0, 10);
}

const WEEKDAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function buildColomboCalendarDays(count = 14) {
  return Array.from({ length: count }, (_, idx) => {
    const offset = idx + 1;
    const d = new Date(Date.now() + 330 * 60_000 + offset * 86_400_000);
    return {
      key: d.toISOString().slice(0, 10),
      weekday: WEEKDAYS_SHORT[d.getUTCDay()],
      dayNum: String(d.getUTCDate()),
      month: MONTHS_SHORT[d.getUTCMonth()],
    };
  });
}

function clockLabelTo24Hour(clock: string) {
  const match = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i.exec(clock.trim());
  if (!match) return clock.trim();
  let hour = Number(match[1]);
  const minute = match[2];
  const period = match[3].toUpperCase();
  if (period === 'PM' && hour < 12) hour += 12;
  if (period === 'AM' && hour === 12) hour = 0;
  return `${String(hour).padStart(2, '0')}:${minute}`;
}

export default function CreateQuotationScreen() {
  const { bookingId } = useLocalSearchParams<{ bookingId?: string }>();
  const { sessionId } = useAuth();
  return <ScopedQuotation key={`${sessionId}:${bookingId ?? ''}`} bookingId={bookingId ?? ''} />;
}

function ScopedQuotation({ bookingId }: { bookingId: string }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { client } = useAuth();
  const { t, language } = useLanguage();

  const read = useCallback(() => getDirectBooking(client, bookingId), [bookingId, client]);
  const { data: snapshot, loading, failed, refresh } = useFocusedBookingQuery(read, 0);
  const { run, pending, feedback } = useDirectBookingAction(bookingId, refresh);

  const latestQuote = snapshot?.quotations[0];
  const paymentsEnabled = snapshot?.payment !== undefined;
  const initialized = useRef(false);

  const [price, setPrice] = useState('');
  const [deposit, setDeposit] = useState('');
  const [details, setDetails] = useState('');
  const [duration, setDuration] = useState('');
  const [notes, setNotes] = useState('');
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [timePickerOpen, setTimePickerOpen] = useState(false);

  const [invalid, setInvalid] = useState(false);
  const [depositInvalid, setDepositInvalid] = useState(false);
  const [scheduleInvalid, setScheduleInvalid] = useState(false);

  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState<TranslationKey>();
  const original = useRef<{ price: string; details: string; duration: string; notes: string } | null>(null);
  const [costs, setCosts] = useState<{
    labour: string;
    transport: string;
    materials: { name: string; cost: string }[];
  }>();

  useEffect(() => {
    if (!snapshot || initialized.current) return;
    initialized.current = true;
    const quote = snapshot.quotations[0];
    if (!quote) return;
    setPrice(String(quote.total_lkr));
    if (quote.deposit_minor_units != null) {
      setDeposit(String(quote.deposit_minor_units / 100));
    }
    setDetails(quote.work_description ?? '');
    setDuration(String(quote.duration_minutes));
    setNotes(quote.notes ?? '');
    if (quote.proposed_schedule) {
      const iso = new Date(Date.parse(quote.proposed_schedule) + 330 * 60_000).toISOString();
      setDate(iso.slice(0, 10));
      setTime(iso.slice(11, 16));
    }
  }, [snapshot]);

  const validMoney = (text: string) => {
    const trimmed = text.trim();
    return trimmed === '' || /^\d{1,8}(?:[.,]\d{1,2})?$/.test(trimmed);
  };
  const toMoney = (text: string) => {
    const trimmed = text.trim().replace(',', '.');
    return trimmed === '' ? 0 : Number(trimmed);
  };

  function updateCosts(next: NonNullable<typeof costs>) {
    setCosts(next);
    const amounts = [next.labour, next.transport, ...next.materials.map((item) => item.cost)];
    if (amounts.every(validMoney)) {
      const totalCents = amounts.reduce((sum, amount) => sum + Math.round(toMoney(amount) * 100), 0);
      if (totalCents > 0) {
        setPrice(String(totalCents / 100));
        setInvalid(false);
      }
    }
  }

  function startManualBreakdown() {
    hapticLight();
    setCosts({
      labour: validMoney(price) && toMoney(price) > 0 ? price.trim() : '0',
      transport: '0',
      materials: [{ name: '', cost: '0' }],
    });
  }

  async function generateAiQuote() {
    if (aiBusy) return;
    hapticLight();
    setAiBusy(true);
    setAiError(undefined);
    try {
      const response = await requestBookingAssistant(client, bookingId, language, {
        mode: 'quote',
        regenerate: Boolean(original.current),
      });
      const result = response.quote;
      if (!result) return;
      original.current ??= { price, details, duration, notes };
      setDetails(`${result.issue_summary}\n\n${result.recommended_solution}`);
      setDuration(String(result.duration_minutes));
      const sections = [
        ['aiPossibleCauses', result.possible_causes],
        ['aiTools', result.tools],
        ['aiSafety', result.safety],
        ['aiQuestions', result.questions],
        ['aiAssumptions', result.assumptions],
      ] as const;
      setNotes(
        sections
          .filter(([, rows]) => rows.length)
          .map(([label, rows]) => `${t(label)}\n• ${rows.join('\n• ')}`)
          .join('\n\n')
      );
      updateCosts({
        labour: String(Math.round(result.labour_lkr * 100) / 100),
        transport: String(Math.round(result.transport_lkr * 100) / 100),
        materials: result.materials.map((item) => ({
          name: item.name,
          cost: String(Math.round(item.cost_lkr * 100) / 100),
        })),
      });
      hapticSuccess();
    } catch (error) {
      setAiError(aiErrorLabel(error));
    } finally {
      setAiBusy(false);
    }
  }

  function discardAi() {
    if (!original.current) return;
    setPrice(original.current.price);
    setDetails(original.current.details);
    setDuration(original.current.duration);
    setNotes(original.current.notes);
    original.current = null;
    setCosts(undefined);
  }

  async function submitQuotation() {
    Keyboard.dismiss();
    const amount = price.trim().replace(',', '.');
    const depositAmount = deposit.trim().replace(',', '.');
    const minutes = duration.trim();
    const badCosts =
      costs &&
      (!validMoney(costs.labour) ||
        !validMoney(costs.transport) ||
        costs.materials.some((item) => !item.name.trim() || !validMoney(item.cost)));

    const costNotes = costs
      ? [
          ...(original.current ? [t('aiEstimateNotice')] : []),
          ...(toMoney(costs.labour) > 0 ? [`${t('quoteLabourFee')} — LKR ${costs.labour.trim()}`] : []),
          ...costs.materials.map(
            (item) => `${item.name.trim()} — LKR ${item.cost.trim() || '0'}`
          ),
          ...(toMoney(costs.transport) > 0
            ? [`${t('quoteTransportFee')} — LKR ${costs.transport.trim()}`]
            : []),
        ].join('\n')
      : '';
    const finalNotes = [notes.trim(), costNotes].filter(Boolean).join('\n\n');

    const schedule =
      date.trim() || time.trim() ? parseBookingSchedule(date.trim(), time.trim()) : null;
    const badSchedule = Boolean(
      (date.trim() || time.trim()) && (!schedule || Date.parse(schedule) <= Date.now())
    );
    const badTerms =
      !/^\d{1,8}(?:\.\d{1,2})?$/.test(amount) ||
      Number(amount) <= 0 ||
      !details.trim() ||
      details.trim().length > 4000 ||
      finalNotes.length > 4000 ||
      Boolean(badCosts) ||
      !/^\d{1,6}$/.test(minutes) ||
      Number(minutes) < 1 ||
      Number(minutes) > 525600;
    const badDeposit =
      paymentsEnabled &&
      (!/^\d{1,8}(?:\.\d{1,2})?$/.test(depositAmount) ||
        Number(depositAmount) <= 0 ||
        Number(depositAmount) >= Number(amount));

    setInvalid(badTerms);
    setDepositInvalid(badDeposit);
    setScheduleInvalid(badSchedule);
    if (badTerms || badDeposit || badSchedule) return;

    const ok = await run('submit_quotation', {
      total_lkr: Number(amount),
      work_description: details.trim(),
      duration_minutes: Number(minutes),
      proposed_schedule: schedule,
      notes: finalNotes || null,
      ...(paymentsEnabled ? { deposit_lkr: Number(depositAmount) } : {}),
    });
    if (ok) {
      hapticSuccess();
      if (router.canGoBack()) {
        router.back();
      } else {
        router.replace({ pathname: '/chat/[id]', params: { id: bookingId, direct: '1' } });
      }
    }
  }

  const parsedTotal = Number(price.trim().replace(',', '.'));
  const totalPreview = Number.isFinite(parsedTotal) && parsedTotal > 0 ? formatLkr(parsedTotal) : 'LKR 0';

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <ScreenHeader
        title={t(latestQuote ? 'directReviseQuote' : 'directSubmitQuote')}
        onBack={() => (router.canGoBack() ? router.back() : router.replace('/(worker)/jobs'))}
      />

      <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 120 }]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>
          {loading ? <ConstructionLoader size="sm" message={t('loadingText')} /> : null}
          {failed ? (
            <Card style={styles.stack}>
              <StatusBanner message={t('directReadFailed')} tone="error" />
              <Button label={t('retry')} variant="outline" onPress={() => void refresh(true)} />
            </Card>
          ) : null}

          {snapshot ? (
            <>
              {/* 1. Booking Summary Card */}
              <View style={styles.jobSummaryCard}>
                <View style={styles.jobSummaryTop}>
                  <Text style={styles.eyebrow}>{t('quotationJobSummary')}</Text>
                  <View style={styles.areaPill}>
                    <MapPin size={12} color={Colors.primary} />
                    <Text style={styles.areaPillText}>{snapshot.job.area}</Text>
                  </View>
                </View>
                <Text style={styles.jobTitle}>{snapshot.job.title}</Text>
                <Text numberOfLines={3} style={styles.jobBrief}>{snapshot.job.issue_description}</Text>
              </View>

              {latestQuote?.decision === 'accepted' ? (
                <StatusBanner message={t('directReacceptInfo')} tone="info" />
              ) : null}

              {/* 2. AI Copilot Card */}
              <View style={styles.aiCard}>
                <View style={styles.aiHeader}>
                  <View style={styles.aiIconCircle}>
                    <Sparkles size={18} color={Colors.primaryBright} />
                  </View>
                  <View style={styles.aiCopy}>
                    <Text style={styles.aiTitle}>{t('quotationAiCardTitle')}</Text>
                    <Text style={styles.aiSub}>{t('quotationAiCardSub')}</Text>
                  </View>
                </View>

                <Pressable
                  onPress={() => void generateAiQuote()}
                  disabled={aiBusy || Boolean(pending)}
                  style={({ pressed }) => [styles.aiActionBtn, pressed && { opacity: 0.85 }]}>
                  {aiBusy ? (
                    <ActivityIndicator size="small" color={Colors.textInverse} />
                  ) : (
                    <>
                      <Sparkles size={15} color={Colors.textInverse} />
                      <Text style={styles.aiActionText}>
                        {t(costs ? 'aiRegenerate' : 'aiGenerateQuote')}
                      </Text>
                    </>
                  )}
                </Pressable>

                <Text style={styles.aiPrivacy}>{t('aiQuotePrivacy')}</Text>
                {aiError ? <StatusBanner message={t(aiError)} tone="error" /> : null}
              </View>

              {/* 3. Pricing, Additional Items & Deposit Card */}
              <Card radius="lg" padding="lg" style={styles.formCard}>
                <Input
                  label={t('directQuoteTotal')}
                  value={price}
                  onChangeText={(v) => {
                    setPrice(v);
                    setInvalid(false);
                  }}
                  placeholder="3500"
                  keyboardType="decimal-pad"
                  maxLength={11}
                  editable={!pending}
                />

                {costs ? (
                  <View style={styles.costBreakdownBox}>
                    <View style={styles.breakdownHeaderRow}>
                      <Text style={styles.sectionLabel}>{t('quoteItemizedTitle')}</Text>
                      <Pressable
                        disabled={aiBusy || Boolean(pending)}
                        onPress={() => {
                          hapticLight();
                          if (original.current) {
                            discardAi();
                          } else {
                            setCosts(undefined);
                          }
                        }}
                        style={styles.clearBreakdownBtn}
                        hitSlop={6}>
                        {original.current ? (
                          <RotateCcw size={12} color={Colors.textSecondary} />
                        ) : null}
                        <Text
                          style={[
                            styles.clearBreakdownText,
                            original.current && { color: Colors.textSecondary },
                          ]}>
                          {t('aiDiscard')}
                        </Text>
                      </Pressable>
                    </View>
                    {original.current ? (
                      <StatusBanner tone="info" message={t('aiEstimateNotice')} />
                    ) : null}
                    <View style={styles.twoCol}>
                      <View style={styles.colHalf}>
                        <Input
                          label={t('quoteLabourFee')}
                          value={costs.labour}
                          keyboardType="decimal-pad"
                          placeholder="0"
                          onChangeText={(labour) => updateCosts({ ...costs, labour })}
                        />
                      </View>
                      <View style={styles.colHalf}>
                        <Input
                          label={t('quoteTransportFee')}
                          value={costs.transport}
                          keyboardType="decimal-pad"
                          placeholder="0"
                          onChangeText={(transport) => updateCosts({ ...costs, transport })}
                        />
                      </View>
                    </View>

                    <Text style={styles.miniLabel}>{t('aiMaterials')}</Text>
                    {costs.materials.map((item, index) => (
                      <View key={index} style={styles.materialItemCard}>
                        <View style={styles.materialItemHeader}>
                          <Text style={styles.materialItemIndex}>#{index + 1}</Text>
                          <Pressable
                            onPress={() =>
                              updateCosts({
                                ...costs,
                                materials: costs.materials.filter((_, at) => at !== index),
                              })
                            }
                            style={styles.removeMatBtn}
                            hitSlop={8}>
                            <Trash2 size={14} color={Colors.danger} />
                          </Pressable>
                        </View>
                        <View style={styles.materialInputsRow}>
                          <View style={styles.materialNameWrap}>
                            <Input
                              label={t('aiMaterialName')}
                              value={item.name}
                              placeholder={t('quoteItemNamePlaceholder')}
                              maxLength={150}
                              containerStyle={styles.noMarginBottom}
                              onChangeText={(name) =>
                                updateCosts({
                                  ...costs,
                                  materials: costs.materials.map((row, at) => (at === index ? { ...row, name } : row)),
                                })
                              }
                            />
                          </View>
                          <View style={styles.materialCostWrap}>
                            <Input
                              label={t('aiMaterialCost')}
                              value={item.cost}
                              placeholder="0"
                              keyboardType="decimal-pad"
                              containerStyle={styles.noMarginBottom}
                              onChangeText={(cost) =>
                                updateCosts({
                                  ...costs,
                                  materials: costs.materials.map((row, at) => (at === index ? { ...row, cost } : row)),
                                })
                              }
                            />
                          </View>
                        </View>
                      </View>
                    ))}

                    <View style={styles.aiSubActions}>
                      <Pressable
                        disabled={costs.materials.length >= 12 || Boolean(pending)}
                        onPress={() => {
                          hapticLight();
                          updateCosts({
                            ...costs,
                            materials: [...costs.materials, { name: '', cost: '0' }],
                          });
                        }}
                        style={styles.aiSubBtn}>
                        <Plus size={14} color={Colors.primary} />
                        <Text style={styles.aiSubBtnText}>{t('quoteAddItemBtn')}</Text>
                      </Pressable>
                    </View>
                  </View>
                ) : (
                  <View style={styles.addBreakdownRow}>
                    <Pressable
                      disabled={Boolean(pending)}
                      onPress={startManualBreakdown}
                      style={styles.aiSubBtn}>
                      <Plus size={14} color={Colors.primary} />
                      <Text style={styles.aiSubBtnText}>{t('quoteAddItemBtn')}</Text>
                    </Pressable>
                  </View>
                )}

                {paymentsEnabled ? (
                  <>
                    <Input
                      label={t('directFixedDeposit')}
                      value={deposit}
                      onChangeText={(v) => {
                        setDeposit(v);
                        setDepositInvalid(false);
                      }}
                      placeholder="1000"
                      keyboardType="decimal-pad"
                      maxLength={11}
                      editable={!pending}
                    />
                    {parsedTotal > 0 ? (
                      <View style={styles.presetsSection}>
                        <Text style={styles.miniLabel}>{t('quotationDepositPresets')}</Text>
                        <View style={styles.chipsRow}>
                          {[25, 40, 50].map((pct) => (
                            <Pressable
                              key={pct}
                              onPress={() => {
                                hapticSelect();
                                setDeposit(String(Math.max(1, Math.round((parsedTotal * pct) / 100))));
                                setDepositInvalid(false);
                              }}
                              style={styles.chip}>
                              <Text style={styles.chipText}>{pct}%</Text>
                            </Pressable>
                          ))}
                        </View>
                      </View>
                    ) : null}
                  </>
                ) : null}
              </Card>

              {/* 4. Work Scope & Duration Card */}
              <Card radius="lg" padding="lg" style={styles.formCard}>
                <View style={styles.fieldBlock}>
                  <Text style={styles.fieldLabel}>{t('directWorkDescription')}</Text>
                  <TextInput
                    value={details}
                    onChangeText={(v) => {
                      setDetails(v);
                      setInvalid(false);
                    }}
                    placeholder={t('directWorkDescription')}
                    placeholderTextColor={Colors.textMuted}
                    multiline
                    maxLength={4000}
                    editable={!pending}
                    style={styles.multilineInput}
                  />
                </View>

                <Input
                  label={t('directDurationMinutes')}
                  value={duration}
                  onChangeText={(value) => {
                    setDuration(value.replace(/[^0-9]/g, ''));
                    setInvalid(false);
                  }}
                  placeholder="90"
                  keyboardType="number-pad"
                  maxLength={6}
                  editable={!pending}
                />

                <View style={styles.presetsSection}>
                  <Text style={styles.miniLabel}>{t('quotationQuickDurations')}</Text>
                  <View style={styles.chipsRow}>
                    {DURATION_PRESETS.map((mins) => {
                      const active = duration === String(mins);
                      return (
                        <Pressable
                          key={mins}
                          onPress={() => {
                            hapticSelect();
                            setDuration(String(mins));
                            setInvalid(false);
                          }}
                          style={[styles.chip, active && styles.chipActive]}>
                          <Text style={[styles.chipText, active && styles.chipTextActive]}>
                            {mins < 60 ? `${mins}m` : `${mins / 60}h`}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              </Card>

              {/* 5. Proposed Schedule & Notes */}
              <Card radius="lg" padding="lg" style={styles.formCard}>
                <View style={styles.scheduleHeaderRow}>
                  <Text style={styles.sectionLabel}>{t('directProposedSchedule')}</Text>
                  {date || time ? (
                    <Pressable
                      onPress={() => {
                        hapticLight();
                        setDate('');
                        setTime('');
                        setScheduleInvalid(false);
                      }}
                      hitSlop={8}>
                      <Text style={styles.clearScheduleText}>{t('reset')}</Text>
                    </Pressable>
                  ) : null}
                </View>

                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.calendarStrip}>
                  {buildColomboCalendarDays(14).map((day) => {
                    const active = date === day.key;
                    return (
                      <Pressable
                        key={day.key}
                        onPress={() => {
                          hapticSelect();
                          setDate(day.key);
                          if (!time) setTime('09:00');
                          setScheduleInvalid(false);
                        }}
                        style={[styles.calendarDayCard, active && styles.calendarDayCardActive]}>
                        <Text style={[styles.calendarDayWeekday, active && styles.calendarDayTextActive]}>
                          {day.weekday}
                        </Text>
                        <Text style={[styles.calendarDayNum, active && styles.calendarDayTextActive]}>
                          {day.dayNum}
                        </Text>
                        <Text style={[styles.calendarDayMonth, active && styles.calendarDayTextActive]}>
                          {day.month}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>

                <View style={styles.fieldBlock}>
                  <Text style={styles.timeFieldLabel}>{t('directScheduleTime')}</Text>
                  <Pressable
                    onPress={() => {
                      hapticLight();
                      setTimePickerOpen(true);
                    }}
                    style={styles.timePickerBox}>
                    <Clock size={15} color={Colors.primaryBright} />
                    <Text style={[styles.timePickerText, !time && { color: Colors.textMuted }]}>
                      {time || 'HH:MM'}
                    </Text>
                  </Pressable>
                </View>

                <View style={styles.fieldBlock}>
                  <Text style={styles.fieldLabel}>{t('directNotesOptional')}</Text>
                  <TextInput
                    value={notes}
                    onChangeText={setNotes}
                    placeholder={t('directNotesOptional')}
                    placeholderTextColor={Colors.textMuted}
                    multiline
                    maxLength={4000}
                    editable={!pending}
                    style={styles.multilineInput}
                  />
                </View>
              </Card>

              {feedback ? (
                <StatusBanner
                  message={t(feedback.message)}
                  tone={feedback.error ? 'error' : 'success'}
                />
              ) : null}
              {invalid ? <StatusBanner message={t('directInvalidQuote')} tone="error" /> : null}
              {depositInvalid ? <StatusBanner message={t('directInvalidDeposit')} tone="error" /> : null}
              {scheduleInvalid ? <StatusBanner message={t('directFutureSchedule')} tone="error" /> : null}
            </>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>

      {snapshot ? (
        <View style={[styles.footerBar, { paddingBottom: Math.max(14, insets.bottom + 8) }]}>
          <View style={styles.footerPreview}>
            <Text style={styles.footerPreviewLabel}>{t('quotationTotalPreview')}</Text>
            <Text numberOfLines={1} style={styles.footerPreviewAmount}>{totalPreview}</Text>
          </View>
          <Button
            label={t(latestQuote ? 'directReviseQuote' : 'directSubmitQuote')}
            fullWidth={false}
            loading={pending === 'submit_quotation'}
            disabled={Boolean(pending) || aiBusy}
            onPress={() => void submitQuotation()}
            style={styles.submitBtn}
          />
        </View>
      ) : null}

      <ClockTimePickerModal
        visible={timePickerOpen}
        title={t('directScheduleTime')}
        initialTime="09:00 AM"
        cancelLabel={t('cancel')}
        confirmLabel={t('confirm')}
        onClose={() => setTimePickerOpen(false)}
        onConfirm={(clock) => {
          setTime(clockLabelTo24Hour(clock));
          if (!date) setDate(colomboDatePlusDays(1));
          setScheduleInvalid(false);
          setTimePickerOpen(false);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  fill: { flex: 1 },
  content: {
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
    padding: Spacing.xl,
    gap: Spacing.lg,
  },
  stack: { gap: Spacing.md },
  jobSummaryCard: {
    borderRadius: 20,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    padding: Spacing.lg,
    gap: 6,
  },
  jobSummaryTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  eyebrow: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 11,
    color: Colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  areaPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: Radii.pill,
    backgroundColor: Colors.surfaceTint,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
  },
  areaPillText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 11.5,
    color: Colors.primary,
  },
  jobTitle: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 17,
    color: Colors.textPrimary,
  },
  jobBrief: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.callout,
    color: Colors.textSecondary,
    lineHeight: 20,
  },
  aiCard: {
    borderRadius: 20,
    borderWidth: 1.25,
    borderColor: Colors.accentBorder,
    backgroundColor: Colors.surfaceTint,
    padding: Spacing.lg,
    gap: Spacing.md,
  },
  aiHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  aiIconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  aiCopy: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  aiTitle: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.body,
    color: Colors.primary,
  },
  aiSub: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.caption,
    color: Colors.textSecondary,
    lineHeight: 17,
  },
  aiActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    height: 44,
    borderRadius: Radii.pill,
    backgroundColor: Colors.primaryBright,
  },
  aiActionText: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.textInverse,
  },
  aiPrivacy: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: 11.5,
    color: Colors.textSecondary,
    lineHeight: 16,
  },
  costBreakdownBox: {
    gap: Spacing.sm,
    paddingTop: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  breakdownHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  clearBreakdownBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  clearBreakdownText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 12,
    color: Colors.danger,
  },
  addBreakdownRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  materialItemCard: {
    borderRadius: Radii.input,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    padding: Spacing.sm,
    gap: Spacing.xs,
  },
  materialItemHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  materialItemIndex: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.caption,
    color: Colors.textSecondary,
  },
  materialInputsRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.sm,
  },
  noMarginBottom: {
    marginBottom: 0,
  },
  materialNameWrap: { flex: 1.4, minWidth: 0 },
  materialCostWrap: { flex: 1, minWidth: 0 },
  removeMatBtn: {
    width: 28,
    height: 28,
    borderRadius: Radii.sm,
    borderWidth: 1,
    borderColor: Colors.borderError,
    backgroundColor: Colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  aiSubActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
    marginTop: 4,
  },
  aiSubBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: Radii.pill,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
  },
  aiSubBtnText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.caption,
    color: Colors.primary,
  },
  formCard: {
    borderRadius: 20,
    gap: Spacing.md,
  },
  twoCol: {
    flexDirection: 'row',
    gap: Spacing.sm,
    alignItems: 'flex-start',
  },
  colHalf: {
    flex: 1,
    minWidth: 0,
  },
  sectionLabel: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
  },
  presetsSection: {
    gap: 6,
  },
  miniLabel: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 11.5,
    color: Colors.textSecondary,
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.xs,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  chipActive: {
    borderColor: Colors.primaryBright,
    backgroundColor: Colors.surfaceTint,
  },
  chipText: {
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: Typography.sizes.caption,
    color: Colors.textPrimary,
  },
  chipTextActive: {
    fontFamily: Typography.fonts.bodySemiBold,
    color: Colors.primary,
  },
  fieldBlock: {
    gap: 6,
  },
  fieldLabel: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.caption,
    color: Colors.textPrimary,
  },
  multilineInput: {
    minHeight: 88,
    borderRadius: Radii.input,
    borderWidth: 1.25,
    borderColor: Colors.borderInput,
    backgroundColor: Colors.surface,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
    textAlignVertical: 'top',
  },
  timeFieldLabel: {
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: Typography.sizes.callout,
    color: Colors.textSecondary,
    marginBottom: 7,
    marginLeft: 2,
  },
  timePickerBox: {
    height: 52,
    borderRadius: Radii.input,
    borderWidth: 1.25,
    borderColor: Colors.borderInput,
    backgroundColor: Colors.surface,
    paddingHorizontal: Spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  scheduleHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  clearScheduleText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.caption,
    color: Colors.primaryBright,
  },
  calendarStrip: {
    gap: Spacing.sm,
    paddingVertical: 2,
  },
  calendarDayCard: {
    width: 58,
    paddingVertical: 10,
    borderRadius: Radii.input,
    borderWidth: 1.25,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    alignItems: 'center',
    gap: 2,
  },
  calendarDayCardActive: {
    borderColor: Colors.primaryBright,
    backgroundColor: Colors.surfaceTint,
  },
  calendarDayWeekday: {
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: 11,
    color: Colors.textSecondary,
  },
  calendarDayNum: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 17,
    color: Colors.textPrimary,
  },
  calendarDayMonth: {
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: 11,
    color: Colors.textSecondary,
  },
  calendarDayTextActive: {
    color: Colors.primary,
  },
  timePickerText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
  },
  footerBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.md,
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    backgroundColor: Colors.background,
  },
  footerPreview: {
    flex: 1,
    minWidth: 0,
  },
  footerPreviewLabel: {
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: 11.5,
    color: Colors.textSecondary,
  },
  footerPreviewAmount: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 19,
    color: Colors.primary,
  },
  submitBtn: {
    minWidth: 165,
  },
});
