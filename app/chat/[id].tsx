import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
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
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import Animated, { FadeIn } from 'react-native-reanimated';
import {
  ArrowLeft,
  CheckCircle2,
  CreditCard,
  FileText,
  Flag,
  Handshake,
  ImagePlus,
  Info,
  Send,
  ShieldAlert,
  X,
  XCircle,
} from 'lucide-react-native';
import { BottomSheetModal } from '@/components/ui/BottomSheetModal';
import { Button } from '@/components/ui/Button';
import { Colors, Radii, Spacing, Typography } from '@/constants/theme';
import { useAppState } from '@/context/AppStateContext';
import { useLanguage } from '@/context/LanguageContext';
import type { DirectoryWorker as Worker } from '@/types/database';
import { hapticLight, hapticSelect, hapticSuccess, hapticWarning } from '@/utils/haptics';
import { useAndroidKeyboardLift } from '@/utils/useAndroidKeyboardLift';
import { formatLkr } from '@/utils/validation';

import { DirectBookingChat } from '@/components/marketplace/DirectBookingChat';
import { useAuth } from '@/context/AuthContext';
import { isBookingId } from '@/lib/directBookings';

const REPORT_REASONS = [
  'reportReasonBehavior',
  'reportReasonOffPlatform',
  'reportReasonDispute',
  'reportReasonSpam',
] as const;

export default function FullScreenChatPage() {
  const { id, direct } = useLocalSearchParams<{ id?: string; direct?: string }>();
  const { profile } = useAuth();
  const normalizedId = Array.isArray(id) ? (id[0] ?? '') : (id ?? '');
  if (direct === '1' || profile?.role === 'worker' || isBookingId(normalizedId)) {
    return <DirectBookingChat id={normalizedId} />;
  }
  return <DemoChatPage />;
}

function DemoChatPage() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { t } = useLanguage();
  const {
    threads,
    workers,
    jobs,
    markThreadRead,
    sendTextMessage,
    sendImageMessage,
    respondToApproval,
    sendNegotiation,
  } = useAppState();

  const scrollRef = useRef<ScrollView>(null);
  const { keyboardLift, onRootLayout } = useAndroidKeyboardLift();
  const [draft, setDraft] = useState('');
  const [negotiatingApprovalId, setNegotiatingApprovalId] = useState<string | null>(null);
  const [counterOfferAmount, setCounterOfferAmount] = useState('');
  const [counterOfferNote, setCounterOfferNote] = useState('');
  const [previewImageUri, setPreviewImageUri] = useState<string | null>(null);
  const [infoSheetOpen, setInfoSheetOpen] = useState(false);
  const [reportMode, setReportMode] = useState(false);
  const [selectedReportReason, setSelectedReportReason] = useState<string>(REPORT_REASONS[0]);
  const [reportSubmitted, setReportSubmitted] = useState(false);

  const thread = useMemo(
    () => threads.find((item) => item.id === id) ?? threads[0] ?? null,
    [id, threads]
  );

  const worker: Worker | null = useMemo(() => {
    if (!thread) return null;
    const found = workers.find((w) => w.id === thread.workerId);
    if (found) return found;
    return {
      id: thread.workerId,
      user_id: null,
      full_name: thread.workerName,
      category_id: '',
      hourly_rate_lkr: 2000,
      rating: 4.92,
      completed_jobs: 148,
      distance_km: 1.4,
      location_area: 'Colombo',
      phone: null,
      avatar_url: thread.workerAvatar,
      is_verified: true,
      is_available: true,
      bio: 'Verified Baas specialist serving Colombo homes and businesses with transparent LKR rates.',
      portfolio_urls: [
        'https://wtqiciatreddlwwjdgrk.supabase.co/storage/v1/object/public/worker-portfolio/3134c0b4-dae0-400c-9903-0f8e6956108e/work-1.jpg?v=20261209',
      ],
      created_at: '',
      updated_at: '',
    };
  }, [thread, workers]);

  const linkedJob = useMemo(
    () => (thread ? jobs.find((j) => j.id === thread.jobId) ?? null : null),
    [jobs, thread]
  );

  useEffect(() => {
    setNegotiatingApprovalId(null);
    setCounterOfferAmount('');
    setCounterOfferNote('');
    setDraft('');
  }, [id]);

  useEffect(() => {
    if (thread && thread.unread > 0) {
      markThreadRead(thread.id);
    }
  }, [markThreadRead, thread]);

  if (!thread) {
    return (
      <View style={[styles.emptyRoot, { paddingTop: insets.top }]}>
        <Text style={styles.emptyTitle}>{t('conversationNotFound')}</Text>
        <Pressable onPress={() => router.back()} style={styles.backFallbackBtn}>
          <Text style={styles.backFallbackText}>{t('back')}</Text>
        </Pressable>
      </View>
    );
  }

  const handleSend = () => {
    const clean = draft.trim();
    if (!clean) return;
    hapticLight();
    sendTextMessage(thread.id, clean);
    setDraft('');
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 60);
  };

  const handlePickImage = async () => {
    hapticLight();
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) return;
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 0.75,
      });
      if (!result.canceled && result.assets[0]?.uri) {
        sendImageMessage(thread.id, result.assets[0].uri);
        hapticSuccess();
        setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 60);
      }
    } catch {
      // ignore picker error
    }
  };

  const handleApproval = (approvalId: string, decision: 'approved' | 'declined') => {
    if (decision === 'approved') {
      hapticSuccess();
    } else {
      hapticWarning();
    }
    setNegotiatingApprovalId(null);
    const updatedJob = respondToApproval(thread.id, approvalId, decision);
    if (decision === 'approved') {
      router.push({
        pathname: '/checkout',
        params: { jobId: updatedJob?.id ?? thread.jobId },
      });
    }
  };

  const handleSubmitNegotiation = (approvalId: string, fallbackTotal: number) => {
    hapticSuccess();
    const parsed = Number(counterOfferAmount.replace(/[^0-9]/g, ''));
    const proposed = parsed >= 500 ? parsed : Math.max(500, fallbackTotal - 300);
    sendNegotiation(thread.id, approvalId, proposed, counterOfferNote);
    setNegotiatingApprovalId(null);
    setCounterOfferAmount('');
    setCounterOfferNote('');
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 60);
  };

  const openWorkerProfile = () => {
    if (!worker) return;
    hapticLight();
    router.push({ pathname: '/worker/[id]', params: { id: worker.id } });
  };

  const openInfoDropup = () => {
    hapticLight();
    setReportMode(false);
    setReportSubmitted(false);
    setInfoSheetOpen(true);
  };

  const handleSubmitReport = () => {
    hapticWarning();
    if (thread) {
      sendTextMessage(
        thread.id,
        `[Issue Reported] (${t(selectedReportReason as (typeof REPORT_REASONS)[number])})`
      );
    }
    setReportSubmitted(true);
    setReportMode(false);
  };

  if (!thread) {
    return (
      <View style={[styles.root, { paddingTop: insets.top }]}>
        <View style={styles.chatHeader}>
          <Pressable
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/chats'))}
            style={styles.headerBtn}
            hitSlop={8}>
            <ArrowLeft size={20} color={Colors.textPrimary} strokeWidth={2} />
          </Pressable>
          <View style={styles.headerMeta}>
            <Text numberOfLines={1} style={styles.headerName}>
              {t('chatsTitle')}
            </Text>
          </View>
          <View style={styles.headerBtn} />
        </View>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: Spacing.xl }}>
          <Text style={{ fontFamily: Typography.fonts.bodyMedium, fontSize: Typography.sizes.body, color: Colors.textSecondary, textAlign: 'center' }}>
            {t('directUnavailable')}
          </Text>
        </View>
      </View>
    );
  }

  return (
    <View onLayout={onRootLayout} style={[styles.root, { paddingTop: insets.top }]}>
      {/* Dedicated Full-Screen Chat Header */}
      <View style={styles.chatHeader}>
        <Pressable
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/chats'))}
          style={styles.headerBtn}
          hitSlop={8}>
          <ArrowLeft size={20} color={Colors.textPrimary} strokeWidth={2} />
        </Pressable>

        <Pressable
          onPress={openWorkerProfile}
          style={styles.headerCenter}>
          <Image
            source={{ uri: thread.workerAvatar }}
            style={styles.headerAvatar}
            contentFit="cover"
          />
          <View style={styles.headerMeta}>
            <Text numberOfLines={1} style={styles.headerName}>
              {thread.workerName}
            </Text>
            <Text numberOfLines={1} style={styles.headerRole}>
              {thread.workerRole.toUpperCase()}
            </Text>
          </View>
        </Pressable>

        <Pressable
          onPress={openInfoDropup}
          style={styles.headerBtn}
          hitSlop={8}
          accessibilityLabel={t('chatSafetyTitle')}>
          <Info size={19} color={Colors.primary} strokeWidth={2} />
        </Pressable>
      </View>

      <KeyboardAvoidingView
        style={[styles.flex, keyboardLift > 0 && { paddingBottom: keyboardLift }]}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          ref={scrollRef}
          style={styles.flex}
          contentContainerStyle={styles.messagesContent}
          onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: false })}
          showsVerticalScrollIndicator={false}>
          <View style={styles.dayDivider}>
            <Text style={styles.dayDividerText}>{t('todayUpper')}</Text>
          </View>

          {thread.messages.map((msg) => {
            const isCustomer = msg.senderRole === 'customer';

            if (msg.type === 'approval_card' && msg.approval) {
              const appr = msg.approval;
              const isApproved = appr.status === 'approved';
              const isDeclined = appr.status === 'declined';
              const isPaid =
                linkedJob?.paymentStatus === 'paid' ||
                linkedJob?.paymentStatus === 'cash_deposited';
              return (
                <View key={msg.id} style={styles.approvalWrap}>
                  <View
                    style={[
                      styles.approvalCard,
                      isApproved && styles.approvalCardApproved,
                      isDeclined && styles.approvalCardDeclined,
                    ]}>
                    <View style={styles.approvalHeader}>
                      <View
                        style={[
                          styles.approvalIconBox,
                          isApproved && styles.approvalIconBoxApproved,
                          isDeclined && styles.approvalIconBoxDeclined,
                        ]}>
                        {isApproved ? (
                          <CheckCircle2 size={15} color={Colors.textInverse} strokeWidth={2.4} />
                        ) : isDeclined ? (
                          <XCircle size={15} color={Colors.textInverse} strokeWidth={2.4} />
                        ) : (
                          <FileText size={15} color={Colors.textInverse} strokeWidth={2.2} />
                        )}
                      </View>
                      <Text
                        numberOfLines={1}
                        style={[
                          styles.approvalTitle,
                          isApproved && styles.approvalTitleApproved,
                          isDeclined && styles.approvalTitleDeclined,
                        ]}>
                        {t('approvalRequestTitle')}
                      </Text>
                      <View
                        style={[
                          styles.approvalStatusTag,
                          isApproved && styles.approvalStatusTagApproved,
                          isDeclined && styles.approvalStatusTagDeclined,
                        ]}>
                        <Text
                          style={[
                            styles.approvalStatusTagText,
                            isApproved && styles.approvalStatusTagTextApproved,
                            isDeclined && styles.approvalStatusTagTextDeclined,
                          ]}>
                          {isApproved
                            ? t('acceptedUpper')
                            : isDeclined
                              ? t('declinedUpper')
                              : t('pendingUpper')}
                        </Text>
                      </View>
                    </View>

                    <View style={styles.approvalRows}>
                      <View style={styles.approvalRow}>
                        <Text style={styles.approvalKey}>{t('dateTimeLabel')}</Text>
                        <Text style={styles.approvalVal}>{appr.dateTimeLabel}</Text>
                      </View>
                      <View style={styles.approvalRow}>
                        <Text style={styles.approvalKey}>{t('baseServiceRate')}</Text>
                        <Text style={styles.approvalVal}>
                          {formatLkr(appr.baseRateLkr)}{' '}
                          <Text style={styles.approvalSub}>
                            ({t('estLabelPrefix')} {appr.estimatedHours} {t('hrsUnit')})
                          </Text>
                        </Text>
                      </View>
                    </View>

                    {appr.items.length > 0 ? (
                      <View
                        style={[
                          styles.approvalItemsSection,
                          isApproved && styles.approvalDividerApproved,
                          isDeclined && styles.approvalDividerDeclined,
                        ]}>
                        <Text
                          style={[
                            styles.approvalItemsHeading,
                            isApproved && styles.approvalHeadingApproved,
                            isDeclined && styles.approvalHeadingDeclined,
                          ]}>
                          {t('additionalItemsRequired')}
                        </Text>
                        {appr.items.map((item) => (
                          <View key={item.name} style={styles.approvalRow}>
                            <Text style={styles.approvalKey}>{item.name}</Text>
                            <Text style={styles.approvalVal}>{formatLkr(item.priceLkr)}</Text>
                          </View>
                        ))}
                      </View>
                    ) : null}

                    <View
                      style={[
                        styles.approvalTotalRow,
                        isApproved && styles.approvalDividerApproved,
                        isDeclined && styles.approvalDividerDeclined,
                      ]}>
                      <Text style={styles.approvalTotalLabel}>{t('totalEstimate')}</Text>
                      <Text
                        style={[
                          styles.approvalTotalValue,
                          isApproved && styles.approvalTotalApproved,
                          isDeclined && styles.approvalTotalDeclined,
                        ]}>
                        {formatLkr(appr.totalEstimateLkr)}
                      </Text>
                    </View>

                    {appr.status === 'pending' ? (
                      <View style={styles.approvalPendingWrap}>
                        <View style={styles.approvalActions}>
                          <Pressable
                            onPress={() => handleApproval(appr.id, 'declined')}
                            style={styles.denyBtn}>
                            <XCircle size={15} color={Colors.danger} />
                            <Text numberOfLines={2} style={styles.denyText}>{t('deny')}</Text>
                          </Pressable>
                          <Pressable
                            onPress={() => handleApproval(appr.id, 'approved')}
                            style={styles.approveBtn}>
                            <CheckCircle2 size={15} color={Colors.textInverse} />
                            <Text numberOfLines={2} style={styles.approveText}>{t('approve')}</Text>
                          </Pressable>
                        </View>

                        <Pressable
                          onPress={() => {
                            if (negotiatingApprovalId === appr.id) {
                              setNegotiatingApprovalId(null);
                            } else {
                              setNegotiatingApprovalId(appr.id);
                              setCounterOfferAmount(String(Math.max(500, appr.totalEstimateLkr - 350)));
                              setCounterOfferNote('');
                            }
                          }}
                          style={[
                            styles.negotiateBtn,
                            negotiatingApprovalId === appr.id && styles.negotiateBtnActive,
                          ]}>
                          <Handshake size={15} color={Colors.primary} />
                          <Text numberOfLines={2} style={styles.negotiateText}>
                            {negotiatingApprovalId === appr.id
                              ? t('hideCounterOfferBtn')
                              : t('negotiateEstimateBtn')}
                          </Text>
                        </Pressable>

                        {negotiatingApprovalId === appr.id ? (
                          <Animated.View
                            entering={FadeIn.duration(120)}
                            style={styles.negotiatePanel}>
                            <Text style={styles.negotiateLabel}>{t('proposeCounterOffer')}</Text>
                            <TextInput
                              value={counterOfferAmount}
                              onChangeText={(txt) => setCounterOfferAmount(txt.replace(/[^0-9]/g, ''))}
                              placeholder={t('counterOfferAmountPlaceholder')}
                              placeholderTextColor={Colors.textMuted}
                              keyboardType="number-pad"
                              style={styles.negotiateInput}
                            />
                            <TextInput
                              value={counterOfferNote}
                              onChangeText={setCounterOfferNote}
                              placeholder={t('counterOfferNotePlaceholder')}
                              placeholderTextColor={Colors.textMuted}
                              style={styles.negotiateInput}
                            />
                            <Pressable
                              onPress={() =>
                                handleSubmitNegotiation(appr.id, appr.totalEstimateLkr)
                              }
                              style={styles.sendCounterBtn}>
                              <Text style={styles.sendCounterBtnText}>{t('sendCounterOfferBtn')}</Text>
                            </Pressable>
                          </Animated.View>
                        ) : null}
                      </View>
                    ) : isApproved ? (
                      <View style={styles.approvedFooter}>
                        <View style={styles.decisionBannerApproved}>
                          <View style={styles.decisionIconCircleApproved}>
                            <CheckCircle2 size={20} color={Colors.textInverse} strokeWidth={2.4} />
                          </View>
                          <View style={styles.decisionBannerCopy}>
                            <Text style={styles.decisionBannerTitleApproved}>
                              {t('acceptedUpper')}
                            </Text>
                            <Text style={styles.decisionBannerSubApproved}>
                              {t('approvedStatus')}
                            </Text>
                          </View>
                        </View>
                        {!isPaid ? (
                          <Pressable
                            onPress={() => {
                              hapticLight();
                              router.push({
                                pathname: '/checkout',
                                params: { jobId: linkedJob?.id ?? thread.jobId },
                              });
                            }}
                            style={styles.payNowBtn}>
                            <CreditCard size={15} color={Colors.textInverse} />
                            <Text numberOfLines={2} style={styles.payNowText}>
                              {t('payNowBtn')}
                            </Text>
                          </Pressable>
                        ) : null}
                      </View>
                    ) : (
                      <View style={styles.decisionBannerDeclined}>
                        <View style={styles.decisionIconCircleDeclined}>
                          <XCircle size={22} color={Colors.textInverse} strokeWidth={2.4} />
                        </View>
                        <View style={styles.decisionBannerCopy}>
                          <Text style={styles.decisionBannerTitleDeclined}>
                            {t('declinedUpper')}
                          </Text>
                          <Text style={styles.decisionBannerSubDeclined}>
                            {t('declinedBannerSub')}
                          </Text>
                        </View>
                      </View>
                    )}
                  </View>
                  <Text style={styles.timeLeft}>{msg.timeLabel}</Text>
                </View>
              );
            }

            if (msg.type === 'image' && msg.imageUri) {
              const imageUri = msg.imageUri;
              return (
                <View
                  key={msg.id}
                  style={[styles.msgGroup, isCustomer ? styles.msgGroupRight : styles.msgGroupLeft]}>
                  <Pressable
                    onPress={() => {
                      hapticLight();
                      setPreviewImageUri(imageUri);
                    }}
                    style={[
                      styles.imageBubble,
                      isCustomer ? styles.bubbleOutgoing : styles.bubbleIncoming,
                    ]}>
                    <Image
                      source={{ uri: imageUri }}
                      style={styles.attachedImage}
                      contentFit="cover"
                    />
                  </Pressable>
                  <Text style={isCustomer ? styles.timeRight : styles.timeLeft}>
                    {msg.timeLabel}
                  </Text>
                </View>
              );
            }

            return (
              <View
                key={msg.id}
                style={[styles.msgGroup, isCustomer ? styles.msgGroupRight : styles.msgGroupLeft]}>
                <View style={isCustomer ? styles.bubbleOutgoing : styles.bubbleIncoming}>
                  <Text style={isCustomer ? styles.bubbleOutgoingText : styles.bubbleIncomingText}>
                    {msg.text}
                  </Text>
                </View>
                <Text style={isCustomer ? styles.timeRight : styles.timeLeft}>
                  {msg.timeLabel}
                </Text>
              </View>
            );
          })}
        </ScrollView>

        {/* Bottom Composer with Image Attachment + Text Input + Send */}
        <View
          style={[
            styles.composerBar,
            { paddingBottom: keyboardLift > 0 ? 12 : Math.max(12, insets.bottom + 8) },
          ]}>
          <View style={styles.composerBox}>
            <Pressable
              onPress={() => void handlePickImage()}
              style={styles.attachBtn}
              hitSlop={6}
              accessibilityLabel="Attach photo">
              <ImagePlus size={20} color={Colors.primary} strokeWidth={2} />
            </Pressable>

            <TextInput
              value={draft}
              onChangeText={setDraft}
              placeholder={t('typeMessage')}
              placeholderTextColor={Colors.textMuted}
              cursorColor={Colors.primaryBright}
              selectionColor="rgba(37, 99, 235, 0.22)"
              multiline
              style={styles.composerInput}
            />

            <Pressable
              onPress={handleSend}
              style={[styles.sendBtn, !draft.trim() && styles.sendBtnMuted]}>
              <Send size={17} color={Colors.textInverse} strokeWidth={2.1} />
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>

      <BottomSheetModal
        visible={previewImageUri !== null}
        onClose={() => setPreviewImageUri(null)}
        variant="fullscreen"
        backdropColor="rgba(11, 19, 36, 0.92)"
        sheetStyle={styles.lightboxRoot}>
        <Pressable
          onPress={() => setPreviewImageUri(null)}
          style={[styles.lightboxCloseBtn, { top: Math.max(16, insets.top + 8) }]}
          hitSlop={10}>
          <X size={22} color={Colors.textInverse} />
        </Pressable>
        {previewImageUri ? (
          <Image
            source={{ uri: previewImageUri }}
            style={styles.lightboxImg}
            contentFit="contain"
          />
        ) : null}
      </BottomSheetModal>

      {/* Info & Moderation Drop-up */}
      <BottomSheetModal
        visible={infoSheetOpen}
        onClose={() => setInfoSheetOpen(false)}
        sheetStyle={styles.infoSheetInner}>
        <View style={styles.infoSheetHeader}>
          <View style={styles.infoSheetTitleRow}>
            <View style={styles.infoIconCircle}>
              <ShieldAlert size={18} color={Colors.primaryBright} strokeWidth={2.2} />
            </View>
            <Text style={styles.infoSheetTitle}>{t('chatSafetyTitle')}</Text>
          </View>
          <Pressable
            onPress={() => setInfoSheetOpen(false)}
            style={styles.infoCloseBtn}
            hitSlop={8}>
            <X size={18} color={Colors.textPrimary} />
          </Pressable>
        </View>

        <View style={styles.infoNoticeBox}>
          <Text style={styles.infoNoticeText}>{t('chatSafetyNoticeBody')}</Text>
        </View>

        {reportSubmitted ? (
          <View style={styles.reportSuccessBox}>
            <CheckCircle2 size={18} color={Colors.success} />
            <Text style={styles.reportSuccessText}>{t('reportSubmittedMsg')}</Text>
          </View>
        ) : reportMode ? (
          <View style={styles.reportPickerBox}>
            <Text style={styles.reportPickerLabel}>{t('selectReportReason')}</Text>
            <View style={styles.reportChipsWrap}>
              {REPORT_REASONS.map((reasonKey) => {
                const active = selectedReportReason === reasonKey;
                return (
                  <Pressable
                    key={reasonKey}
                    onPress={() => {
                      hapticSelect();
                      setSelectedReportReason(reasonKey);
                    }}
                    style={[styles.reportChip, active && styles.reportChipActive]}>
                    <Text
                      style={[
                        styles.reportChipText,
                        active && styles.reportChipTextActive,
                      ]}>
                      {t(reasonKey)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <View style={styles.reportActionsRow}>
              <Button
                label={t('cancel')}
                variant="outline"
                fullWidth={false}
                style={{ flex: 1 }}
                onPress={() => setReportMode(false)}
              />
              <Button
                label={t('submitReportBtn')}
                variant="danger"
                fullWidth={false}
                style={{ flex: 1.4 }}
                onPress={handleSubmitReport}
              />
            </View>
          </View>
        ) : (
          <View style={styles.infoActionsStack}>
            <Pressable
              onPress={() => {
                hapticWarning();
                setReportMode(true);
              }}
              style={styles.reportTriggerBtn}>
              <Flag size={16} color={Colors.danger} strokeWidth={2.1} />
              <Text style={styles.reportTriggerText}>{t('reportChatBtn')}</Text>
            </Pressable>
            <Button label={t('close')} onPress={() => setInfoSheetOpen(false)} />
          </View>
        )}
      </BottomSheetModal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  flex: {
    flex: 1,
  },
  emptyRoot: {
    flex: 1,
    backgroundColor: Colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.md,
  },
  emptyTitle: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.h3,
    color: Colors.textPrimary,
  },
  backFallbackBtn: {
    paddingHorizontal: Spacing.xl,
    paddingVertical: 10,
    borderRadius: Radii.pill,
    backgroundColor: Colors.primaryBright,
  },
  backFallbackText: {
    fontFamily: Typography.fonts.bodySemiBold,
    color: Colors.textInverse,
  },
  chatHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    backgroundColor: Colors.background,
    gap: Spacing.md,
  },
  headerBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerCenter: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
  },
  headerAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.surfaceTint,
  },
  headerMeta: {
    flexShrink: 1,
    alignItems: 'flex-start',
  },
  headerName: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.body,
    color: Colors.textPrimary,
  },
  headerRole: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 10,
    letterSpacing: 0.5,
    color: Colors.primaryBright,
  },
  messagesContent: {
    padding: Spacing.xl,
    gap: Spacing.md,
  },
  dayDivider: {
    alignItems: 'center',
    marginBottom: Spacing.xs,
  },
  dayDividerText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 11,
    letterSpacing: 1,
    color: Colors.textMuted,
  },
  msgGroup: {
    gap: 4,
    maxWidth: '84%',
  },
  msgGroupLeft: {
    alignSelf: 'flex-start',
  },
  msgGroupRight: {
    alignSelf: 'flex-end',
    alignItems: 'flex-end',
  },
  bubbleIncoming: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    borderBottomRightRadius: 16,
    borderBottomLeftRadius: 6,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
  },
  bubbleIncomingText: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
    lineHeight: 20,
  },
  bubbleOutgoing: {
    backgroundColor: Colors.primaryBright,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    borderBottomLeftRadius: 16,
    borderBottomRightRadius: 6,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
  },
  bubbleOutgoingText: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.callout,
    color: Colors.textInverse,
    lineHeight: 20,
  },
  imageBubble: {
    padding: 6,
  },
  attachedImage: {
    width: 210,
    height: 150,
    borderRadius: 12,
  },
  timeLeft: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 10,
    color: Colors.textMuted,
    marginLeft: 4,
  },
  timeRight: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 10,
    color: Colors.textMuted,
    marginRight: 4,
  },
  approvalWrap: {
    alignSelf: 'flex-start',
    width: '94%',
    gap: 4,
  },
  approvalCard: {
    borderRadius: Radii.card,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    borderBottomRightRadius: 16,
    borderBottomLeftRadius: 6,
    borderWidth: 1.25,
    borderColor: Colors.accentBorder,
    backgroundColor: Colors.surfaceTint,
    padding: Spacing.lg,
    gap: Spacing.md,
  },
  approvalCardApproved: {
    backgroundColor: Colors.successBg,
    borderColor: Colors.successBorder,
    borderWidth: 1.5,
  },
  approvalCardDeclined: {
    backgroundColor: Colors.dangerBg,
    borderColor: Colors.errorBorder,
    borderWidth: 1.5,
  },
  approvalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  approvalIconBox: {
    width: 28,
    height: 28,
    borderRadius: 10,
    backgroundColor: Colors.primaryBright,
    alignItems: 'center',
    justifyContent: 'center',
  },
  approvalIconBoxApproved: {
    backgroundColor: Colors.success,
  },
  approvalIconBoxDeclined: {
    backgroundColor: Colors.danger,
  },
  approvalTitle: {
    flex: 1,
    minWidth: 0,
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.callout,
    color: Colors.primary,
  },
  approvalTitleApproved: {
    color: Colors.success,
  },
  approvalTitleDeclined: {
    color: Colors.danger,
  },
  approvalStatusTag: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radii.pill,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
  },
  approvalStatusTagApproved: {
    backgroundColor: Colors.success,
    borderColor: Colors.success,
  },
  approvalStatusTagDeclined: {
    backgroundColor: Colors.danger,
    borderColor: Colors.danger,
  },
  approvalStatusTagText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 10,
    letterSpacing: 0.6,
    color: Colors.primary,
  },
  approvalStatusTagTextApproved: {
    color: Colors.textInverse,
  },
  approvalStatusTagTextDeclined: {
    color: Colors.textInverse,
  },
  approvalRows: {
    gap: 8,
  },
  approvalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: Spacing.sm,
  },
  approvalKey: {
    flex: 1,
    minWidth: 0,
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: Typography.sizes.caption,
    color: Colors.textSecondary,
  },
  approvalVal: {
    flexShrink: 0,
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.caption,
    color: Colors.textPrimary,
    textAlign: 'right',
  },
  approvalSub: {
    fontFamily: Typography.fonts.bodyRegular,
    color: Colors.textSecondary,
  },
  approvalItemsSection: {
    borderTopWidth: 1,
    borderTopColor: Colors.accentBorder,
    paddingTop: Spacing.md,
    gap: 6,
  },
  approvalDividerApproved: {
    borderTopColor: Colors.successBorder,
  },
  approvalDividerDeclined: {
    borderTopColor: Colors.errorBorder,
  },
  approvalItemsHeading: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 12,
    color: Colors.primary,
    marginBottom: 2,
  },
  approvalHeadingApproved: {
    color: Colors.success,
  },
  approvalHeadingDeclined: {
    color: Colors.danger,
  },
  approvalTotalRow: {
    borderTopWidth: 1,
    borderTopColor: Colors.accentBorder,
    paddingTop: Spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  approvalTotalLabel: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
  },
  approvalTotalValue: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 18,
    color: Colors.primary,
  },
  approvalTotalApproved: {
    color: Colors.success,
  },
  approvalTotalDeclined: {
    color: Colors.danger,
  },
  approvalPendingWrap: {
    gap: Spacing.sm,
  },
  approvalActions: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: Spacing.sm,
    paddingTop: 2,
  },
  denyBtn: {
    flex: 1,
    minHeight: 44,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 9,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Colors.errorBorder,
    backgroundColor: Colors.background,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  denyText: {
    flexShrink: 1,
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.caption,
    color: Colors.danger,
    textAlign: 'center',
  },
  negotiateBtn: {
    minHeight: 42,
    paddingHorizontal: Spacing.md,
    paddingVertical: 9,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
    backgroundColor: Colors.background,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  negotiateBtnActive: {
    backgroundColor: Colors.surface,
  },
  negotiateText: {
    flexShrink: 1,
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.caption,
    color: Colors.primary,
    textAlign: 'center',
  },
  approveBtn: {
    flex: 1,
    minHeight: 44,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 9,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Colors.primaryBright,
    backgroundColor: Colors.primaryBright,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  approveText: {
    flexShrink: 1,
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.caption,
    color: Colors.textInverse,
    textAlign: 'center',
  },
  negotiatePanel: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
    backgroundColor: Colors.background,
    padding: Spacing.md,
    gap: Spacing.sm,
  },
  negotiateLabel: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.caption,
    color: Colors.primary,
  },
  negotiateInput: {
    height: 42,
    borderRadius: Radii.input,
    borderWidth: 1,
    borderColor: Colors.borderInput,
    backgroundColor: Colors.surface,
    paddingHorizontal: Spacing.md,
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
  },
  sendCounterBtn: {
    height: 40,
    borderRadius: Radii.pill,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendCounterBtnText: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: Typography.sizes.caption,
    color: Colors.textInverse,
  },
  approvedFooter: {
    gap: Spacing.sm,
  },
  decisionBannerApproved: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.md,
    borderRadius: 16,
    backgroundColor: Colors.background,
    borderWidth: 1.5,
    borderColor: Colors.successBorder,
  },
  decisionIconCircleApproved: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.success,
    alignItems: 'center',
    justifyContent: 'center',
  },
  decisionBannerCopy: {
    flex: 1,
    minWidth: 0,
  },
  decisionBannerTitleApproved: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 15,
    letterSpacing: 1,
    color: Colors.success,
  },
  decisionBannerSubApproved: {
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: 12,
    color: Colors.textSecondary,
    marginTop: 1,
  },
  payNowBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 44,
    paddingHorizontal: Spacing.md,
    paddingVertical: 10,
    borderRadius: Radii.pill,
    backgroundColor: Colors.success,
  },
  payNowText: {
    flexShrink: 1,
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.textInverse,
    textAlign: 'center',
  },
  decisionBannerDeclined: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.md,
    borderRadius: 16,
    backgroundColor: Colors.background,
    borderWidth: 1.5,
    borderColor: Colors.errorBorder,
  },
  decisionIconCircleDeclined: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: Colors.danger,
    alignItems: 'center',
    justifyContent: 'center',
  },
  decisionBannerTitleDeclined: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 16,
    letterSpacing: 1.1,
    color: Colors.danger,
  },
  decisionBannerSubDeclined: {
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: 12,
    color: Colors.textSecondary,
    marginTop: 1,
  },
  lightboxRoot: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.xl,
  },
  lightboxCloseBtn: {
    position: 'absolute',
    right: Spacing.xl,
    zIndex: 10,
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  lightboxImg: {
    width: '100%',
    height: '78%',
  },
  composerBar: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.sm,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    backgroundColor: Colors.background,
  },
  composerBox: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.sm,
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 24,
    borderWidth: 1.25,
    borderColor: Colors.borderInput,
    backgroundColor: Colors.surface,
  },
  attachBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: Colors.surfaceTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  composerInput: {
    flex: 1,
    maxHeight: 100,
    minHeight: 38,
    paddingVertical: 8,
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
  },
  sendBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: Colors.primaryBright,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendBtnMuted: {
    opacity: 0.5,
  },
  infoSheetInner: {
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.xl,
    gap: Spacing.md,
  },
  infoSheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  infoSheetTitleRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  infoIconCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: Colors.surfaceTint,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoSheetTitle: {
    flex: 1,
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.h3,
    color: Colors.textPrimary,
  },
  infoCloseBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoNoticeBox: {
    padding: Spacing.lg,
    borderRadius: Radii.card,
    backgroundColor: Colors.surfaceTint,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
  },
  infoNoticeText: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.callout,
    color: Colors.textSecondary,
    lineHeight: 21,
  },
  infoActionsStack: {
    gap: Spacing.sm,
  },
  reportTriggerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 48,
    borderRadius: Radii.pill,
    backgroundColor: Colors.dangerBg,
    borderWidth: 1,
    borderColor: Colors.errorBorder,
  },
  reportTriggerText: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.danger,
  },
  reportPickerBox: {
    gap: Spacing.md,
  },
  reportPickerLabel: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
  },
  reportChipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  reportChip: {
    paddingHorizontal: Spacing.md,
    paddingVertical: 8,
    borderRadius: Radii.pill,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  reportChipActive: {
    backgroundColor: Colors.danger,
    borderColor: Colors.danger,
  },
  reportChipText: {
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: Typography.sizes.caption,
    color: Colors.textPrimary,
  },
  reportChipTextActive: {
    color: Colors.textInverse,
    fontFamily: Typography.fonts.bodySemiBold,
  },
  reportActionsRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  reportSuccessBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    padding: Spacing.lg,
    borderRadius: Radii.card,
    backgroundColor: Colors.successBg,
    borderWidth: 1,
    borderColor: Colors.successBorder,
  },
  reportSuccessText: {
    flex: 1,
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.success,
    lineHeight: 20,
  },
});
