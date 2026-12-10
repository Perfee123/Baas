import { randomUUID } from 'expo-crypto';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Banknote,
  Check,
  CheckCircle2,
  Clock3,
  CreditCard,
  Info,
  Plus,
  ShieldCheck,
  Wallet,
  X,
  XCircle,
} from 'lucide-react-native';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { BottomSheetModal } from '@/components/ui/BottomSheetModal';
import { Button } from '@/components/ui/Button';
import { StatusBanner } from '@/components/ui/StatusBanner';
import { Colors, Radii, Spacing, Typography } from '@/constants/theme';
import type { TranslationKey } from '@/constants/translations';
import { useAppState } from '@/context/AppStateContext';
import { useAuth } from '@/context/AuthContext';
import { useLanguage } from '@/context/LanguageContext';
import { backendErrorCode } from '@/lib/backendErrors';
import { getBookingPaymentPreview, listSimulatedPayments, simulateBookingPayment } from '@/lib/directBookings';
import type { DirectBookingPayment, DirectBookingStatus, SimulatedPaymentOutcome, SimulatedPaymentStage } from '@/types/database';
import { hapticLight, hapticSelect, hapticSuccess } from '@/utils/haptics';
import { formatLkrMinorUnits } from '@/utils/validation';
import { useFocusedBookingQuery } from './useDirectBookings';

const stageLabel = { deposit: 'directPaymentDeposit', balance: 'directPaymentBalance' } as const;
const payLabel = { deposit: 'directPayDeposit', balance: 'directPayBalance' } as const;
const outcomeLabel = { succeeded: 'directPaymentSucceeded', failed: 'directPaymentFailed' } as const;

type PaymentChoice = 'card' | 'cash';

export function DirectBookingPayments({ id, status, payment, canPay, initialStage: _initialStage, refreshBooking }: {
  id: string;
  status: DirectBookingStatus;
  payment: DirectBookingPayment;
  canPay: boolean;
  initialStage?: SimulatedPaymentStage;
  refreshBooking: () => Promise<void>;
}) {
  const router = useRouter();
  const { client } = useAuth();
  const { savedCards } = useAppState();
  const { t, language } = useLanguage();
  const [historyLimit, setHistoryLimit] = useState(20);
  const read = useCallback(() => listSimulatedPayments(client, id, historyLimit), [client, id, historyLimit]);
  const history = useFocusedBookingQuery(read);
  const available = canPay ? getBookingPaymentPreview(status, payment) : null;

  const [method, setMethod] = useState<PaymentChoice>('card');
  const [selectedCardId, setSelectedCardId] = useState<string>(savedCards[0]?.id ?? '');
  const [cardError, setCardError] = useState<string | null>(null);
  const [cashInfoOpen, setCashInfoOpen] = useState(false);

  const [pending, setPending] = useState<SimulatedPaymentOutcome | null>(null);
  const [feedback, setFeedback] = useState<{ label: TranslationKey; tone: 'success' | 'error' }>();
  const [confirmationError, setConfirmationError] = useState(false);
  const submitting = useRef(false);
  const retry = useRef<{ stage: SimulatedPaymentStage; version: number; outcome: SimulatedPaymentOutcome; key: string } | null>(null);
  const stage = status === 'awaiting_deposit' ? 'deposit' : status === 'awaiting_balance' ? 'balance' : null;
  const formatAmount = (value: number) => formatLkrMinorUnits(value, `${language}-LK`);
  const balanceRemaining = payment.status === 'paid' ? 0 : payment.balance_minor_units;

  useEffect(() => {
    if (savedCards.length === 0) {
      setSelectedCardId('');
    } else if (!selectedCardId || !savedCards.some((c) => c.id === selectedCardId)) {
      setSelectedCardId(savedCards[0].id);
      setCardError(null);
    }
  }, [savedCards, selectedCardId]);

  const isDepositStage = available?.stage === 'deposit';
  const effectiveMethod: PaymentChoice = isDepositStage ? 'cash' : method;

  async function submit(outcome: SimulatedPaymentOutcome) {
    if (!available || submitting.current) return;
    if (effectiveMethod === 'card' && !selectedCardId) {
      setCardError(t('selectCardError'));
      return;
    }
    hapticLight();
    setCardError(null);
    setFeedback(undefined);
    submitting.current = true;
    setPending(outcome);
    setConfirmationError(false);
    const { stage: payStage, version } = available;
    let attempt = retry.current;
    if (!attempt || attempt.stage !== payStage || attempt.version !== version || attempt.outcome !== outcome) {
      attempt = { stage: payStage, version, outcome, key: randomUUID() };
      retry.current = attempt;
    }
    try {
      const result = await simulateBookingPayment(client, id, attempt.key, version, payStage, outcome);
      retry.current = null;
      if (result === 'succeeded') {
        hapticSuccess();
      }
      setFeedback({ label: outcomeLabel[result], tone: result === 'succeeded' ? 'success' : 'error' });
      await Promise.all([refreshBooking(), history.refresh()]);
    } catch (error) {
      if (['55000', '42501'].includes(backendErrorCode(error) ?? '')) {
        retry.current = null;
        setFeedback({ label: 'directActionChanged', tone: 'error' });
        await Promise.all([refreshBooking(), history.refresh()]);
      } else {
        setConfirmationError(true);
      }
    } finally {
      submitting.current = false;
      setPending(null);
    }
  }

  return (
    <>
      {feedback ? (
        <View accessibilityLiveRegion="polite">
          <StatusBanner message={t(feedback.label)} tone={feedback.tone} />
        </View>
      ) : null}
      {payment.total_minor_units !== null || stage ? (
        <View style={styles.sectionCard}>
          <View style={styles.sectionHeaderRow}>
            <View style={styles.headerTitleGroup}>
              <View style={styles.sectionIconBadge}>
                <Wallet size={15} color={Colors.primary} />
              </View>
              <Text style={styles.heading}>{t(stage ? stageLabel[stage] : 'directPaymentSummary')}</Text>
            </View>
            <View
              style={[
                styles.statusPill,
                payment.status === 'paid'
                  ? { backgroundColor: Colors.successBg }
                  : payment.status === 'partially_paid'
                    ? { backgroundColor: Colors.surfaceTint }
                    : { backgroundColor: Colors.warningBg },
              ]}>
              <Text
                style={[
                  styles.statusPillText,
                  payment.status === 'paid'
                    ? { color: Colors.success }
                    : payment.status === 'partially_paid'
                      ? { color: Colors.primary }
                      : { color: Colors.amber },
                ]}>
                {t(
                  payment.status === 'paid'
                    ? 'completedTab'
                    : payment.status === 'partially_paid'
                      ? 'directDepositPaid'
                      : 'unpaidBadge'
                )}
              </Text>
            </View>
          </View>

          <View style={styles.moneyBreakdownBox}>
            {payment.total_minor_units !== null ? (
              <MoneyRow label={t('totalEstimate')} value={formatAmount(payment.total_minor_units)} />
            ) : null}
            {payment.deposit_minor_units !== null ? (
              <MoneyRow
                label={t(payment.deposit_paid ? 'directDepositPaid' : 'directPaymentDeposit')}
                value={formatAmount(payment.deposit_minor_units)}
                positive={payment.deposit_paid}
              />
            ) : null}
            {balanceRemaining !== null ? (
              <>
                <View style={styles.divider} />
                <MoneyRow
                  label={t('directRemainingBalance')}
                  value={formatAmount(balanceRemaining)}
                  bold
                />
              </>
            ) : null}
          </View>

          {stage === 'deposit' && payment.deposit_minor_units === null ? (
            <StatusBanner message={t('directDepositNeedsQuote')} tone="info" />
          ) : null}
          {available ? (
            <View style={styles.paymentMethodSection}>
              <Text style={styles.methodSectionTitle}>{t('paymentMethodTitle')}</Text>

              {isDepositStage ? (
                <View style={styles.cashInstructionsCard}>
                  <View style={styles.cashHeaderRow}>
                    <View style={styles.cashHeaderLeft}>
                      <Banknote size={18} color={Colors.secondary} />
                      <Text style={styles.cashHeaderTitle}>{t('cashUpfrontTitle')}</Text>
                    </View>
                  </View>
                  <Text style={styles.cashBodyText}>• {t('cashUpfrontDesc')}</Text>
                </View>
              ) : (
                <>
                  <View style={styles.methodGrid}>
                <Pressable
                  onPress={() => {
                    hapticSelect();
                    setMethod('card');
                  }}
                  style={[
                    styles.methodBtnCard,
                    method === 'card' && styles.methodBtnCardActive,
                  ]}>
                  <View
                    style={[
                      styles.methodIconBox,
                      method === 'card' && styles.methodIconBoxActive,
                    ]}>
                    <CreditCard
                      size={19}
                      color={method === 'card' ? Colors.textInverse : Colors.primary}
                    />
                  </View>
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.methodBtnTitle,
                      method === 'card' && styles.methodBtnTitleActive,
                    ]}>
                    {t('cardShort')}
                  </Text>
                  <Text numberOfLines={1} style={styles.methodBtnSub}>
                    {t('visaMcShort')}
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() => {
                    hapticSelect();
                    setMethod('cash');
                    setCardError(null);
                  }}
                  style={[
                    styles.methodBtnCard,
                    method === 'cash' && styles.methodBtnCardActive,
                  ]}>
                  <Pressable
                    onPress={(e) => {
                      e.stopPropagation();
                      hapticLight();
                      setCashInfoOpen(true);
                    }}
                    hitSlop={8}
                    style={styles.methodInfoCorner}
                    accessibilityLabel={t('cashInfoTitle')}>
                    <Info size={14} color={Colors.secondary} />
                  </Pressable>
                  <View
                    style={[
                      styles.methodIconBox,
                      method === 'cash' && styles.methodIconBoxActive,
                    ]}>
                    <Banknote
                      size={19}
                      color={method === 'cash' ? Colors.textInverse : Colors.secondary}
                    />
                  </View>
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.methodBtnTitle,
                      method === 'cash' && styles.methodBtnTitleActive,
                    ]}>
                    {t('cashShort')}
                  </Text>
                  <Text numberOfLines={1} style={styles.methodBtnSub}>
                    {t('onCompletionShort')}
                  </Text>
                </Pressable>
              </View>

              {method === 'card' ? (
                <View style={styles.cardListWrap}>
                  {savedCards.map((card) => {
                    const selected = selectedCardId === card.id;
                    return (
                      <Pressable
                        key={card.id}
                        onPress={() => {
                          hapticSelect();
                          setSelectedCardId(card.id);
                          setCardError(null);
                        }}
                        style={[styles.savedCardRow, selected && styles.savedCardRowActive]}>
                        <CreditCard size={17} color={selected ? Colors.primary : Colors.textSecondary} />
                        <Text numberOfLines={1} style={styles.savedCardText}>
                          {card.brand} •••• {card.last4} ({card.nickname})
                        </Text>
                        <Text style={styles.savedCardExp}>{card.exp}</Text>
                        <View style={[styles.radio, selected && styles.radioActive]}>
                          {selected ? (
                            <Check size={11} color={Colors.textInverse} strokeWidth={3} />
                          ) : null}
                        </View>
                      </Pressable>
                    );
                  })}

                  <Pressable
                    onPress={() => {
                      hapticLight();
                      setCardError(null);
                      router.push('/add-card');
                    }}
                    style={styles.addCardNavBtn}>
                    <View style={styles.addCardPlusCircle}>
                      <Plus size={15} color={Colors.textInverse} strokeWidth={2.5} />
                    </View>
                    <Text style={styles.addCardLink}>{t('addNewCard')}</Text>
                  </Pressable>

                  {cardError ? (
                    <View style={styles.errorRow}>
                      <AlertCircle size={14} color={Colors.danger} />
                      <Text style={styles.errorText}>{cardError}</Text>
                    </View>
                  ) : null}
                </View>
              ) : (
                <View style={styles.cashInstructionsCard}>
                  <View style={styles.cashHeaderRow}>
                    <View style={styles.cashHeaderLeft}>
                      <Banknote size={18} color={Colors.secondary} />
                      <Text style={styles.cashHeaderTitle}>{t('cashOnCompletionTitle')}</Text>
                    </View>
                  </View>
                  <Text style={styles.cashBodyText}>• {t('cashOnCompletionStep1')}</Text>
                  <Text style={styles.cashBodyText}>• {t('cashOnCompletionStep2')}</Text>
                </View>
              )}
                </>
              )}

              {confirmationError ? (
                <StatusBanner message={t('directActionFailed')} tone="error" />
              ) : null}

              <Button
                label={`${t(isDepositStage ? 'confirmCashUpfront' : effectiveMethod === 'cash' ? 'confirmCashBooking' : payLabel[available.stage])} · ${formatAmount(available.amount)}`}
                loading={Boolean(pending)}
                disabled={Boolean(pending)}
                leftIcon={
                  effectiveMethod === 'card' ? (
                    <CreditCard size={17} color={Colors.textInverse} />
                  ) : (
                    <Banknote size={17} color={Colors.textInverse} />
                  )
                }
                onPress={() => void submit('succeeded')}
              />
            </View>
          ) : null}
        </View>
      ) : null}

      <View style={styles.sectionCard}>
        <View style={styles.sectionHeaderRow}>
          <View style={styles.headerTitleGroup}>
            <View style={styles.sectionIconBadge}>
              <Clock3 size={15} color={Colors.primary} />
            </View>
            <Text style={styles.heading}>{t('directPaymentHistory')}</Text>
          </View>
          {history.data?.transactions.length ? (
            <View style={styles.countPill}>
              <Text style={styles.countPillText}>{history.data.transactions.length}</Text>
            </View>
          ) : null}
        </View>

        {history.loading ? <Text style={styles.secondary}>{t('loadingText')}</Text> : null}
        {history.failed ? (
          <>
            <StatusBanner message={t('directReadFailed')} tone="error" />
            <Button label={t('retry')} variant="outline" loading={history.refreshing} onPress={() => void history.refresh(true)} />
          </>
        ) : null}
        {history.data?.transactions.length === 0 ? (
          <View style={styles.emptyBox}>
            <Text style={styles.secondary}>{t('directNoPayments')}</Text>
          </View>
        ) : null}
        {history.data?.transactions.map((transaction) => {
          const ok = transaction.outcome === 'succeeded';
          return (
            <View key={transaction.id} style={styles.historyCard}>
              <View style={[styles.historyIcon, { backgroundColor: ok ? Colors.successBg : Colors.dangerBg }]}>
                {ok ? (
                  <CheckCircle2 size={16} color={Colors.success} />
                ) : (
                  <XCircle size={16} color={Colors.danger} />
                )}
              </View>
              <View style={styles.historyCopy}>
                <View style={styles.historyTitleRow}>
                  <Text style={styles.historyStage}>{t(stageLabel[transaction.stage])}</Text>
                  <View style={[styles.outcomeBadge, { backgroundColor: ok ? Colors.successBg : Colors.dangerBg }]}>
                    <Text style={[styles.outcomeBadgeText, { color: ok ? Colors.success : Colors.danger }]}>
                      {t(outcomeLabel[transaction.outcome])}
                    </Text>
                  </View>
                </View>
                <Text style={styles.historyMeta}>
                  Baas Pay ·{' '}
                  {new Date(transaction.created_at).toLocaleString(`${language}-LK`, {
                    dateStyle: 'medium',
                    timeStyle: 'short',
                    timeZone: 'Asia/Colombo',
                  })}
                </Text>
              </View>
              <Text style={[styles.historyAmount, !ok && { color: Colors.textSecondary }]}>
                {formatAmount(transaction.amount_minor_units)}
              </Text>
            </View>
          );
        })}
        {history.data?.hasMore ? (
          <Button label={t('directLoadMore')} variant="outline" onPress={() => setHistoryLimit((current) => current + 20)} />
        ) : null}
      </View>
      <BottomSheetModal visible={cashInfoOpen} onClose={() => setCashInfoOpen(false)}>
        <View style={styles.dragHandle} />
        <View style={styles.sheetHeader}>
          <View style={styles.sheetHeaderLeft}>
            <View style={styles.sheetHeaderIcon}>
              <Banknote size={17} color={Colors.secondary} />
            </View>
            <Text numberOfLines={1} style={styles.sheetTitle}>
              {t('cashInfoTitle')}
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('close')}
            onPress={() => setCashInfoOpen(false)}
            style={styles.sheetCloseBtn}
            hitSlop={8}>
            <X size={18} color={Colors.textPrimary} />
          </Pressable>
        </View>

        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.sheetBody}>
          <View style={styles.sheetRuleCard}>
            <View style={styles.sheetRuleBadge}>
              <Clock3 size={15} color={Colors.primary} />
            </View>
            <View style={styles.sheetRuleCopy}>
              <Text style={styles.sheetRuleTitle}>{t('cashInfoRule1Title')}</Text>
              <Text style={styles.sheetRuleBody}>{t('cashInfoRule1Body')}</Text>
            </View>
          </View>

          <View style={styles.sheetRuleCard}>
            <View style={[styles.sheetRuleBadge, { backgroundColor: Colors.secondarySoft, borderColor: Colors.secondaryBorder }]}>
              <CheckCircle2 size={15} color={Colors.secondary} />
            </View>
            <View style={styles.sheetRuleCopy}>
              <Text style={styles.sheetRuleTitle}>{t('cashInfoRule2Title')}</Text>
              <Text style={styles.sheetRuleBody}>{t('cashInfoRule2Body')}</Text>
            </View>
          </View>

          <View style={styles.sheetRuleCard}>
            <View style={[styles.sheetRuleBadge, { backgroundColor: Colors.successBg, borderColor: Colors.successBorder }]}>
              <ShieldCheck size={15} color={Colors.success} />
            </View>
            <View style={styles.sheetRuleCopy}>
              <Text style={styles.sheetRuleTitle}>{t('cashInfoRule3Title')}</Text>
              <Text style={styles.sheetRuleBody}>{t('cashInfoRule3Body')}</Text>
            </View>
          </View>

          <View style={styles.sheetFooterBtn}>
            <Button label={t('close')} onPress={() => setCashInfoOpen(false)} />
          </View>
        </ScrollView>
      </BottomSheetModal>
    </>
  );
}

function MoneyRow({
  label,
  value,
  positive = false,
  bold = false,
}: {
  label: string;
  value: string;
  positive?: boolean;
  bold?: boolean;
}) {
  return (
    <View style={styles.row}>
      <Text style={[styles.secondary, styles.label, bold && styles.boldLabel]}>{label}</Text>
      <Text
        style={[
          styles.amount,
          positive && { color: Colors.success },
          bold && styles.boldAmount,
        ]}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  sectionCard: {
    padding: Spacing.lg,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.background,
    gap: Spacing.md,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  headerTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    flex: 1,
    minWidth: 0,
  },
  sectionIconBadge: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: Colors.surfaceTint,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heading: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.body,
    color: Colors.textPrimary,
    flexShrink: 1,
  },
  statusPill: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: Radii.pill,
  },
  statusPillText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 10.5,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  countPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radii.pill,
    backgroundColor: Colors.surfaceTint,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
  },
  countPillText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 11,
    color: Colors.primary,
  },
  moneyBreakdownBox: {
    padding: Spacing.md,
    borderRadius: 14,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    gap: Spacing.sm,
  },
  divider: {
    height: 1,
    backgroundColor: Colors.border,
  },
  paymentMethodSection: {
    gap: Spacing.sm,
  },
  methodSectionTitle: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
  },
  methodGrid: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  methodBtnCard: {
    flex: 1,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.sm,
    gap: 5,
    alignItems: 'center',
    position: 'relative',
  },
  methodBtnCardActive: {
    borderColor: Colors.primaryBright,
    backgroundColor: Colors.surfaceTint,
  },
  methodInfoCorner: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.secondaryBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  methodIconBox: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  methodIconBoxActive: {
    backgroundColor: Colors.primaryBright,
  },
  methodBtnTitle: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 14,
    color: Colors.textPrimary,
  },
  methodBtnTitleActive: {
    color: Colors.primary,
  },
  methodBtnSub: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: 11.5,
    color: Colors.textSecondary,
  },
  radio: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: Colors.borderInput,
    backgroundColor: Colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioActive: {
    borderColor: Colors.primaryBright,
    backgroundColor: Colors.primaryBright,
  },
  cardListWrap: {
    gap: Spacing.sm,
  },
  savedCardRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    padding: Spacing.md,
    borderRadius: Radii.input,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.background,
  },
  savedCardRowActive: {
    borderColor: Colors.primaryBright,
    backgroundColor: Colors.surfaceTint,
  },
  savedCardText: {
    flex: 1,
    minWidth: 0,
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
  },
  savedCardExp: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.caption,
    color: Colors.textSecondary,
  },
  addCardNavBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    padding: Spacing.md,
    borderRadius: Radii.input,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
    backgroundColor: Colors.surfaceTint,
  },
  addCardPlusCircle: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: Colors.primaryBright,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addCardLink: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.primary,
  },
  errorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: Colors.dangerBg,
    borderWidth: 1,
    borderColor: Colors.errorBorder,
  },
  errorText: {
    flex: 1,
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: Typography.sizes.caption,
    color: Colors.danger,
  },
  cashInstructionsCard: {
    borderRadius: Radii.card,
    borderWidth: 1,
    borderColor: Colors.secondaryBorder,
    backgroundColor: Colors.secondarySoft,
    padding: Spacing.lg,
    gap: Spacing.xs,
  },
  cashHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  cashHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  cashHeaderTitle: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.callout,
    color: Colors.secondary,
  },
  cashBodyText: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.caption,
    color: Colors.textSecondary,
    lineHeight: 18,
  },
  dragHandle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: Colors.borderInput,
    alignSelf: 'center',
    marginTop: Spacing.sm,
    marginBottom: Spacing.xs,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.md,
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  sheetHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    flex: 1,
    minWidth: 0,
  },
  sheetHeaderIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: Colors.secondarySoft,
    borderWidth: 1,
    borderColor: Colors.secondaryBorder,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  sheetTitle: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.h3,
    color: Colors.textPrimary,
    flexShrink: 1,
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
    flexShrink: 0,
  },
  sheetBody: {
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.lg,
    paddingBottom: Spacing.md,
    gap: Spacing.md,
  },
  sheetRuleCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.md,
    borderRadius: 16,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.md,
  },
  sheetRuleBadge: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: Colors.surfaceTint,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    marginTop: 1,
  },
  sheetRuleCopy: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  sheetRuleTitle: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
  },
  sheetRuleBody: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.caption,
    color: Colors.textSecondary,
    lineHeight: 19,
  },
  sheetFooterBtn: {
    marginTop: Spacing.xs,
  },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: Spacing.sm },
  label: { flexShrink: 1 },
  boldLabel: {
    fontFamily: Typography.fonts.headingSemiBold,
    color: Colors.textPrimary,
  },
  amount: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
  },
  boldAmount: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.body,
  },
  secondary: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.caption,
    color: Colors.textSecondary,
  },
  emptyBox: {
    padding: Spacing.md,
    borderRadius: 12,
    backgroundColor: Colors.surface,
    alignItems: 'center',
  },
  historyCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    padding: Spacing.md,
    borderRadius: 14,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  historyIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  historyCopy: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  historyTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  historyStage: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
  },
  outcomeBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: Radii.pill,
  },
  outcomeBadgeText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 10,
  },
  historyMeta: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: 11.5,
    color: Colors.textSecondary,
  },
  historyAmount: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
    flexShrink: 0,
  },
});
