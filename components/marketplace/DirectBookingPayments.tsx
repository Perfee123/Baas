import { randomUUID } from 'expo-crypto';
import { useCallback, useRef, useState } from 'react';
import { Wallet } from 'lucide-react-native';
import { StyleSheet, Text, View } from 'react-native';
import { BottomSheetModal } from '@/components/ui/BottomSheetModal';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { StatusBanner } from '@/components/ui/StatusBanner';
import { Colors, Spacing, Typography } from '@/constants/theme';
import type { TranslationKey } from '@/constants/translations';
import { useAuth } from '@/context/AuthContext';
import { useLanguage } from '@/context/LanguageContext';
import { backendErrorCode } from '@/lib/backendErrors';
import { getBookingPaymentPreview, listSimulatedPayments, simulateBookingPayment } from '@/lib/directBookings';
import type { DirectBookingPayment, DirectBookingStatus, SimulatedPaymentOutcome, SimulatedPaymentStage } from '@/types/database';
import { formatLkrMinorUnits } from '@/utils/validation';
import { useFocusedBookingQuery } from './useDirectBookings';

const stageLabel = { deposit: 'directPaymentDeposit', balance: 'directPaymentBalance' } as const;
const payLabel = { deposit: 'directPayDeposit', balance: 'directPayBalance' } as const;
const outcomeLabel = { succeeded: 'directPaymentSucceeded', failed: 'directPaymentFailed' } as const;

export function DirectBookingPayments({ id, status, payment, canPay, initialStage, refreshBooking }: {
  id: string;
  status: DirectBookingStatus;
  payment: DirectBookingPayment;
  canPay: boolean;
  initialStage?: SimulatedPaymentStage;
  refreshBooking: () => Promise<void>;
}) {
  const { client } = useAuth();
  const { t, language } = useLanguage();
  const [historyLimit, setHistoryLimit] = useState(20);
  const read = useCallback(() => listSimulatedPayments(client, id, historyLimit), [client, id, historyLimit]);
  const history = useFocusedBookingQuery(read);
  const available = canPay ? getBookingPaymentPreview(status, payment) : null;
  const [preview, setPreview] = useState(() => available?.stage === initialStage ? available : null);
  const [pending, setPending] = useState<SimulatedPaymentOutcome | null>(null);
  const [feedback, setFeedback] = useState<{ label: TranslationKey; tone: 'success' | 'error' }>();
  const [confirmationError, setConfirmationError] = useState(false);
  const submitting = useRef(false);
  const retry = useRef<{ stage: SimulatedPaymentStage; version: number; outcome: SimulatedPaymentOutcome; key: string } | null>(null);
  const stage = status === 'awaiting_deposit' ? 'deposit' : status === 'awaiting_balance' ? 'balance' : null;
  const formatAmount = (value: number) => formatLkrMinorUnits(value, `${language}-LK`);
  const balanceRemaining = payment.status === 'paid' ? 0 : payment.balance_minor_units;

  async function submit(outcome: SimulatedPaymentOutcome) {
    if (!preview || submitting.current) return;
    submitting.current = true;
    setPending(outcome);
    setConfirmationError(false);
    const { stage, version } = preview;
    let attempt = retry.current;
    if (!attempt || attempt.stage !== stage || attempt.version !== version || attempt.outcome !== outcome) {
      attempt = { stage, version, outcome, key: randomUUID() };
      retry.current = attempt;
    }
    try {
      const result = await simulateBookingPayment(client, id, attempt.key, version, stage, outcome);
      retry.current = null;
      setPreview(null);
      setFeedback({ label: outcomeLabel[result], tone: result === 'succeeded' ? 'success' : 'error' });
      await Promise.all([refreshBooking(), history.refresh()]);
    } catch (error) {
      if (['55000', '42501'].includes(backendErrorCode(error) ?? '')) {
        retry.current = null;
        setPreview(null);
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
        <Card style={styles.stack}>
          <Text style={styles.heading}>{t(stage ? stageLabel[stage] : 'directPaymentSummary')}</Text>
          {payment.total_minor_units !== null ? <MoneyRow label={t('totalEstimate')} value={formatAmount(payment.total_minor_units)} /> : null}
          {payment.deposit_minor_units !== null ? (
            <MoneyRow label={t(payment.deposit_paid ? 'directDepositPaid' : 'directPaymentDeposit')} value={formatAmount(payment.deposit_minor_units)} />
          ) : null}
          {balanceRemaining !== null ? <MoneyRow label={t('directRemainingBalance')} value={formatAmount(balanceRemaining)} /> : null}
          {stage === 'deposit' && payment.deposit_minor_units === null ? <StatusBanner message={t('directDepositNeedsQuote')} tone="info" /> : null}
          {available ? (
            <>
              <StatusBanner message={t('directPaymentNotice')} tone="info" />
              <Button label={t(payLabel[available.stage])} disabled={Boolean(pending)}
                leftIcon={<Wallet size={17} color={Colors.textInverse} />} onPress={() => {
                setFeedback(undefined);
                setConfirmationError(false);
                setPreview(available);
              }} />
            </>
          ) : null}
        </Card>
      ) : null}
      <Text style={styles.heading}>{t('directPaymentHistory')}</Text>
      <Card style={styles.stack}>
        {history.loading ? <Text style={styles.secondary}>{t('loadingText')}</Text> : null}
        {history.failed ? (
          <>
            <StatusBanner message={t('directReadFailed')} tone="error" />
            <Button label={t('retry')} variant="outline" loading={history.refreshing} onPress={() => void history.refresh(true)} />
          </>
        ) : null}
        {history.data?.transactions.length === 0 ? <Text style={styles.secondary}>{t('directNoPayments')}</Text> : null}
        {history.data?.transactions.map((transaction) => (
          <View key={transaction.id} style={styles.historyRow}>
            <MoneyRow label={t(stageLabel[transaction.stage])} value={formatAmount(transaction.amount_minor_units)} />
            <Text style={styles.secondary}>
              {t(outcomeLabel[transaction.outcome])} · {t('directPaymentSimulated')}
            </Text>
            <Text style={styles.secondary}>
              {new Date(transaction.created_at).toLocaleString(`${language}-LK`, {
                dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Colombo',
              })}
            </Text>
          </View>
        ))}
        {history.data?.hasMore ? (
          <Button label={t('directLoadMore')} variant="outline" onPress={() => setHistoryLimit((current) => current + 20)} />
        ) : null}
      </Card>
      <BottomSheetModal visible={preview !== null} closeOnBackdropPress={!pending}
        onClose={() => { if (!submitting.current) setPreview(null); }}>
        {preview ? (
          <View style={styles.confirmation}>
            <View style={styles.row}>
              <Text style={[styles.heading, styles.label]}>{t(payLabel[preview.stage])}</Text>
              <Wallet size={21} color={Colors.primaryBright} />
            </View>
            <MoneyRow label={t(stageLabel[preview.stage])} value={formatAmount(preview.amount)} />
            <StatusBanner message={t('directPaymentNotice')} tone="info" />
            {confirmationError ? <StatusBanner message={t('directPaymentUnconfirmed')} tone="error" /> : null}
            <Button label={t('directSimulateSuccess')} loading={pending === 'succeeded'}
              disabled={Boolean(pending)} onPress={() => void submit('succeeded')} />
            <Button label={t('directSimulateFailure')} variant="outline" loading={pending === 'failed'}
              disabled={Boolean(pending)} onPress={() => void submit('failed')} />
            <Button label={t('cancel')} variant="ghost" disabled={Boolean(pending)} onPress={() => setPreview(null)} />
          </View>
        ) : null}
      </BottomSheetModal>
    </>
  );
}

function MoneyRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <Text style={[styles.secondary, styles.label]}>{label}</Text>
      <Text style={styles.amount}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  heading: { fontFamily: Typography.fonts.headingBold, fontSize: Typography.sizes.h3, color: Colors.textPrimary },
  stack: { gap: Spacing.md },
  confirmation: { padding: Spacing.xl, gap: Spacing.md },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: Spacing.sm },
  label: { flexShrink: 1 },
  amount: { fontFamily: Typography.fonts.bodySemiBold, color: Colors.textPrimary },
  secondary: { fontFamily: Typography.fonts.bodyRegular, color: Colors.textSecondary },
  historyRow: { gap: Spacing.xs, paddingBottom: Spacing.sm, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: Colors.border },
});
