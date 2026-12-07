
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BottomSheetModal } from '@/components/ui/BottomSheetModal';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ConstructionLoader } from '@/components/ui/ConstructionLoader';
import { Input } from '@/components/ui/Input';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { StatusBanner } from '@/components/ui/StatusBanner';

import {
  Colors,
  Radii,
  Spacing,
  Typography,
} from '@/constants/theme';

import type { TranslationKey } from '@/constants/translations';

import { useAuth } from '@/context/AuthContext';
import { useLanguage } from '@/context/LanguageContext';

import {
  bookingStatusLabel,
  getDirectBooking,
  getIssuePhotoUrls,
  type BookingPayload,
} from '@/lib/directBookings';

import type {
  DirectBookingAction,
  DirectBookingSnapshot,
  SimulatedPaymentStage,
} from '@/types/database';

import {
  useDirectBookingAction,
  useFocusedBookingQuery,
} from './useDirectBookings';
import { DirectBookingPayments } from './DirectBookingPayments';

const eventLabels = {
  request_created: 'directSent',
  accept_request: 'directWorkerAccepted',
  reject_request: 'directRejected',
  cancel_request: 'directCancelled',
  submit_quotation: 'directQuoteSent',
  accept_quotation: 'directQuoteAccepted',
  decline_quotation: 'directQuoteDeclined',
  start_work: 'directInProgress',
  finish_work: 'directAwaitingConfirmation',
  confirm_work: 'directAwaitingBalance',
  simulated_deposit_succeeded: 'directDepositPaid',
  simulated_balance_succeeded: 'directBalancePaid',
} satisfies Record<
  DirectBookingSnapshot['events'][number]['action'],
  TranslationKey
>;

export function DirectBookingDetails({
  id,
  initialPayment,
}: {
  id: string;
  initialPayment?: SimulatedPaymentStage;
}) {
  const { sessionId } = useAuth();

  return (
    <ScopedDetails
      key={`${sessionId}:${id}:${initialPayment ?? ''}`}
      id={id}
      initialPayment={initialPayment}
    />
  );
}

function ScopedDetails({
  id,
  initialPayment,
}: {
  id: string;
  initialPayment?: SimulatedPaymentStage;
}) {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const { t, language } = useLanguage();
  const { client, profile } = useAuth();

  const read = useCallback(
    () => getDirectBooking(client, id),
    [client, id]
  );

  const {
    data,
    failed,
    unavailable,
    loading,
    refreshing,
    refresh,
  } = useFocusedBookingQuery(read);

  const { run, pending, feedback } =
    useDirectBookingAction(id, refresh);

  const [keyboardHeight, setKeyboardHeight] =
    useState(0);

  const [confirm, setConfirm] = useState<
    'reject_request' | 'cancel_request' | null
  >(null);

  const [reason, setReason] = useState('');

  useEffect(() => {
    if (Platform.OS !== 'android') return;

    const show = Keyboard.addListener(
      'keyboardDidShow',
      event =>
        setKeyboardHeight(event.endCoordinates.height)
    );

    const hide = Keyboard.addListener(
      'keyboardDidHide',
      () => setKeyboardHeight(0)
    );

    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  const worker = profile?.role === 'worker';

  const job = data?.job;

  const discussing = job?.status === 'discussing';

  const awaitingDeposit =
    job?.status === 'awaiting_deposit';

  const awaitingWorker =
    discussing && !job?.worker_accepted_at;

  const displayTime = (value: string) =>
    new Date(value).toLocaleString(`${language}-LK`, {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: 'Asia/Colombo',
    });

  function actionButton(
    action: DirectBookingAction,
    label: TranslationKey,
    payload?: BookingPayload,
    secondary = false
  ) {
    return (
      <Button
        label={t(label)}
        variant={secondary ? 'outline' : 'primary'}
        loading={pending === action}
        disabled={Boolean(pending)}
        onPress={() => {
          Keyboard.dismiss();
          void run(action, payload);
        }}
      />
    );
  }

  return (
    <View
      style={[
        styles.screen,
        { paddingTop: insets.top },
      ]}
    >
      <ScreenHeader
        title={t('directRequestDetails')}
        onBack={() => {
          if (router.canGoBack()) {
            router.back();
          } else {
            router.replace(
              worker
                ? '/(worker)/jobs'
                : '/(tabs)/bookings'
            );
          }
        }}
      />

      <KeyboardAvoidingView
        style={styles.fill}
        behavior={
          Platform.OS === 'ios'
            ? 'padding'
            : undefined
        }
      >
        <ScrollView
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void refresh(true)}
            />
          }
          contentContainerStyle={[
            styles.content,
            {
              paddingBottom:
                insets.bottom +
                Spacing.xl +
                keyboardHeight,
            },
          ]}
        >
          {loading ? (
            <ConstructionLoader
              message={t('loadingText')}
            />
          ) : null}

          {failed ? (
            <>
              <StatusBanner
                message={t(
                  unavailable
                    ? 'directBackendUnavailable'
                    : 'directReadFailed'
                )}
              />

              <Button
                label={t('retry')}
                variant="outline"
                onPress={() => void refresh(true)}
              />
            </>
          ) : null}

          {data === null ? (
            <StatusBanner
              message={t('directUnavailable')}
              tone="info"
            />
          ) : null}

          {job ? (
            <>
              {/* BOOKING INFORMATION */}
              <Card
                surface="secondary"
                style={styles.stack}
              >
                <Text style={styles.heading}>
                  {worker
                    ? job.title
                    : job.request_worker_name}
                </Text>

                <Text style={styles.status}>
                  {t(bookingStatusLabel[job.status])}
                </Text>

                {discussing ? (
                  <Text style={styles.secondary}>
                    {t(
                      awaitingWorker
                        ? 'directWorkerPending'
                        : 'directWorkerAccepted'
                    )}
                  </Text>
                ) : null}

                <Text style={styles.body}>
                  {job.issue_description}
                </Text>

                <Text style={styles.secondary}>
                  {t('directArea')} · {job.area}
                </Text>

                {job.scheduled_for ? (
                  <Text style={styles.secondary}>
                    {t('scheduleLabel')} ·{' '}
                    {displayTime(job.scheduled_for)}
                  </Text>
                ) : null}

                {data.address ? (
                  <Text style={styles.secondary}>
                    {t('locationLabel')} · {data.address}
                  </Text>
                ) : null}

                {job.rejection_reason ? (
                  <Text style={styles.body}>
                    {t('directReason')} ·{' '}
                    {job.rejection_reason}
                  </Text>
                ) : null}

                <Button
                  label={t('openChat')}
                  variant="outline"
                  onPress={() =>
                    router.push({
                      pathname: '/chat/[id]',
                      params: {
                        id,
                        direct: '1',
                      },
                    })
                  }
                />
              </Card>

              {/* ISSUE PHOTOS */}
              {job.shared_issue_photos.length ? (
                <IssuePhotos
                  pathKey={job.shared_issue_photos.join('|')}
                />
              ) : null}

              {/* ACTION FEEDBACK */}
              {feedback ? (
                <View accessibilityLiveRegion="polite">
                  <StatusBanner
                    message={t(feedback.message)}
                    tone={
                      feedback.error
                        ? 'error'
                        : 'success'
                    }
                  />
                </View>
              ) : null}

              {/* DEPOSIT STATUS */}
              {awaitingDeposit && !data.payment ? (
                <StatusBanner
                  message={t('directSimulatedPaymentsUnavailable')}
                  tone="info"
                />
              ) : null}

              {/* WORKER ACCEPT / REJECT */}
              {worker && awaitingWorker && !confirm ? (
                <>
                  {actionButton(
                    'accept_request',
                    'directAcceptRequest'
                  )}

                  <Button
                    label={t('directRejectRequest')}
                    variant="outline"
                    disabled={Boolean(pending)}
                    onPress={() =>
                      setConfirm('reject_request')
                    }
                  />
                </>
              ) : null}

              {/* CUSTOMER CANCEL */}
              {!worker &&
              (discussing || awaitingDeposit) &&
              !confirm ? (
                <Button
                  label={t('cancelBookingBtn')}
                  variant="outline"
                  disabled={Boolean(pending)}
                  onPress={() =>
                    setConfirm('cancel_request')
                  }
                />
              ) : null}

              {/* CONFIRMATION FORM */}
              {confirm &&
              (
                confirm === 'reject_request'
                  ? awaitingWorker
                  : discussing || awaitingDeposit
              ) ? (
                <Card style={styles.stack}>
                  {confirm === 'reject_request' ? (
                    <Input
                      label={t('directReasonOptional')}
                      value={reason}
                      onChangeText={setReason}
                      maxLength={1000}
                    />
                  ) : (
                    <Text style={styles.body}>
                      {t('cancelBookingConfirmTitle')}
                    </Text>
                  )}

                  <Button
                    label={t(
                      confirm === 'reject_request'
                        ? 'directRejectRequest'
                        : 'cancelBookingBtn'
                    )}
                    variant="danger"
                    loading={pending === confirm}
                    disabled={Boolean(pending)}
                    onPress={async () => {
                      Keyboard.dismiss();

                      if (
                        await run(
                          confirm,
                          confirm === 'reject_request'
                            ? { content: reason }
                            : {}
                        )
                      ) {
                        setConfirm(null);
                      }
                    }}
                  />

                  <Button
                    label={t('back')}
                    variant="ghost"
                    disabled={Boolean(pending)}
                    onPress={() => setConfirm(null)}
                  />
                </Card>
              ) : null}

              {/* WORK STATUS ACTIONS */}
              {worker && job.status === 'confirmed'
                ? actionButton(
                    'start_work',
                    'directStartWork'
                  )
                : null}

              {worker && job.status === 'in_progress'
                ? actionButton(
                    'finish_work',
                    'directFinishWork'
                  )
                : null}

              {!worker &&
              job.status === 'awaiting_customer_confirmation'
                ? actionButton(
                    'confirm_work',
                    'directConfirmWork'
                  )
                : null}

              {data.payment ? (
                <DirectBookingPayments
                  id={id}
                  status={job.status}
                  payment={data.payment}
                  canPay={profile?.role === 'customer' && profile.id === job.customer_id}
                  initialStage={initialPayment}
                  refreshBooking={refresh}
                />
              ) : null}

              {/* REQUEST HISTORY */}
              <Text style={styles.heading}>
                {t('directHistory')}
              </Text>

              <Card style={styles.stack}>
                {data.events.map(event => (
                  <View key={event.id}>
                    <Text style={styles.body}>
                      {t(
                        eventLabels[event.action] ??
                          'directActionSaved'
                      )}
                    </Text>

                    <Text style={styles.secondary}>
                      {t(
                        event.actor_role === 'worker'
                          ? 'directWorker'
                          : event.actor_role === 'customer'
                            ? 'directCustomer'
                            : 'directSystem'
                      )}{' '}
                      · {displayTime(event.created_at)}
                    </Text>
                  </View>
                ))}
              </Card>
            </>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

// ISSUE PHOTOS
function IssuePhotos({
  pathKey,
}: {
  pathKey: string;
}) {
  const { t } = useLanguage();
  const { client } = useAuth();

  const [previewIndex, setPreviewIndex] =
    useState<number | null>(null);

  const read = useCallback(
    () => getIssuePhotoUrls(client, pathKey.split('|')),
    [client, pathKey]
  );

  const {
    data,
    failed,
    loading,
    refresh,
  } = useFocusedBookingQuery(read, 90000);

  const preview =
    previewIndex === null
      ? null
      : data?.[previewIndex];

  return (
    <Card style={styles.stack}>
      <Text style={styles.heading}>
        {t('photosSection')}
      </Text>

      {loading ? (
        <Text style={styles.secondary}>
          {t('loadingText')}
        </Text>
      ) : null}

      {failed ? (
        <Button
          label={t('directPhotoRetry')}
          variant="outline"
          onPress={() => void refresh(true)}
        />
      ) : null}

      {data ? (
        <ScrollView
          horizontal
          contentContainerStyle={styles.photos}
        >
          {data.map((uri, index) => (
            <Pressable
              key={pathKey.split('|')[index]}
              accessibilityRole="button"
              accessibilityLabel={`${t('photosSection')} ${index + 1}`}
              onPress={() => setPreviewIndex(index)}
            >
              <Image
                source={{ uri }}
                style={styles.photo}
                contentFit="cover"
                cachePolicy="none"
              />
            </Pressable>
          ))}
        </ScrollView>
      ) : null}

      <BottomSheetModal
        visible={Boolean(preview)}
        onClose={() => setPreviewIndex(null)}
      >
        <View style={styles.photoPreview}>
          {preview ? (
            <Image
              source={{ uri: preview }}
              style={styles.previewImage}
              contentFit="contain"
              cachePolicy="none"
            />
          ) : null}

          <Button
            label={t('close')}
            variant="outline"
            onPress={() => setPreviewIndex(null)}
          />
        </View>
      </BottomSheetModal>
    </Card>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: Colors.background,
  },

  fill: {
    flex: 1,
  },

  content: {
    width: '100%',
    maxWidth: 680,
    alignSelf: 'center',
    padding: Spacing.xl,
    gap: Spacing.lg,
  },

  stack: {
    gap: Spacing.md,
  },

  heading: {
    color: Colors.textPrimary,
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.h3,
  },

  body: {
    color: Colors.textPrimary,
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.body,
  },

  status: {
    color: Colors.primary,
    fontFamily: Typography.fonts.bodySemiBold,
  },

  secondary: {
    color: Colors.textSecondary,
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.caption,
  },

  photos: {
    gap: Spacing.sm,
  },

  photo: {
    width: 160,
    height: 150,
    borderRadius: Radii.sm,
    backgroundColor: Colors.surface,
  },

  photoPreview: {
    padding: Spacing.lg,
    gap: Spacing.md,
  },

  previewImage: {
    width: '100%',
    aspectRatio: 1.15,
  },
});
