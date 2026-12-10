import { useEffect, useRef, useState } from 'react';
import {
  BadgeCheck,
  CalendarClock,
  CheckCircle2,
  Flame,
  MapPin,
  MessageCircle,
  Navigation,
  Phone,
  Tag,
  Trash2,
  Users,
  X,
  Zap,
} from 'lucide-react-native';
import { Image } from 'expo-image';
import {
  Keyboard,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BottomSheetModal } from '@/components/ui/BottomSheetModal';
import { Button } from '@/components/ui/Button';
import { StatusBanner } from '@/components/ui/StatusBanner';
import { Colors, Radii, Spacing, Typography } from '@/constants/theme';
import { getCategoryLabel } from '@/constants/translations';
import { type GigOfferItem, useAppState } from '@/context/AppStateContext';
import { useLanguage } from '@/context/LanguageContext';
import type { OpenCustomerGig } from '@/lib/openGigs';
import {
  contactPreferenceLabelKey,
  formatSriLankaDisplayPhone,
  openPhoneDialer,
  openWhatsAppChat,
} from '@/utils/contactLinks';
import { hapticLight, hapticSelect, hapticSuccess, hapticWarning } from '@/utils/haptics';
import { formatLkr } from '@/utils/validation';

const ETA_PRESETS = ['etaWithin1Hr', 'etaToday4Pm', 'etaTomorrowAm', 'etaFlexible'] as const;

interface GigDetailModalProps {
  gig: OpenCustomerGig | null;
  visible: boolean;
  onClose: () => void;
  workerView?: boolean;
  workerId?: string;
  workerName?: string;
  workerAvatar?: string | null;
  workerCategory?: string;
  workerRating?: number;
}

export function GigDetailModal({
  gig,
  visible,
  onClose,
  workerView = true,
  workerId = 'worker-local',
  workerName = 'Baas Pro',
  workerAvatar = null,
  workerCategory = 'Specialist',
  workerRating = 4.9,
}: GigDetailModalProps) {
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const { t, language } = useLanguage();
  const { gigOffers, submitGigOffer, withdrawGigOffer } = useAppState();

  const existingOffer: GigOfferItem | undefined = gig
    ? gigOffers.find((o) => o.gigId === gig.id && o.workerId === workerId)
    : undefined;

  const [quotedPrice, setQuotedPrice] = useState('');
  const [selectedEtaKey, setSelectedEtaKey] = useState<(typeof ETA_PRESETS)[number]>('etaToday4Pm');
  const [proposalNote, setProposalNote] = useState('');
  const [editingOffer, setEditingOffer] = useState(false);
  const [offerBanner, setOfferBanner] = useState<{ message: string; tone: 'success' | 'info' } | null>(null);
  const [zoomPhotoUri, setZoomPhotoUri] = useState<string | null>(null);
  const lastInitKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (!visible) {
      lastInitKeyRef.current = null;
      return;
    }
    if (!gig) return;
    const initKey = `${gig.id}:${workerId}`;
    if (lastInitKeyRef.current === initKey) return;
    lastInitKeyRef.current = initKey;

    setOfferBanner(null);
    setEditingOffer(false);
    setZoomPhotoUri(null);
    if (existingOffer) {
      setQuotedPrice(String(existingOffer.quotedLkr));
      setProposalNote(existingOffer.note);
      const matchedEta = ETA_PRESETS.find((k) => t(k) === existingOffer.etaLabel);
      setSelectedEtaKey(matchedEta ?? 'etaToday4Pm');
    } else {
      const midpoint = Math.round((gig.budgetMinLkr + gig.budgetMaxLkr) / 2);
      setQuotedPrice(String(midpoint));
      setProposalNote('');
      setSelectedEtaKey(gig.urgency === 'emergency' ? 'etaWithin1Hr' : 'etaToday4Pm');
    }
  }, [existingOffer, gig, t, visible, workerId]);

  if (!gig) return null;

  const isEmergency = gig.urgency === 'emergency';
  const isUrgent = gig.urgency === 'urgent';
  const isPriority = isEmergency || isUrgent;
  const parsedAmount = Number(quotedPrice.replace(/[^0-9]/g, ''));
  const validAmount = Number.isFinite(parsedAmount) && parsedAmount >= 500;

  function handleStartEditOffer() {
    if (!existingOffer) return;
    hapticLight();
    setOfferBanner(null);
    setQuotedPrice(String(existingOffer.quotedLkr));
    setProposalNote(existingOffer.note);
    const matchedEta = ETA_PRESETS.find((k) => t(k) === existingOffer.etaLabel);
    setSelectedEtaKey(matchedEta ?? 'etaToday4Pm');
    setEditingOffer(true);
  }

  function handleCancelEditOffer() {
    if (!existingOffer) {
      setEditingOffer(false);
      return;
    }
    hapticLight();
    setQuotedPrice(String(existingOffer.quotedLkr));
    setProposalNote(existingOffer.note);
    const matchedEta = ETA_PRESETS.find((k) => t(k) === existingOffer.etaLabel);
    setSelectedEtaKey(matchedEta ?? 'etaToday4Pm');
    setEditingOffer(false);
  }

  function handleSendOffer() {
    if (!gig) return;
    if (!validAmount) {
      hapticWarning();
      return;
    }
    Keyboard.dismiss();
    submitGigOffer({
      gigId: gig.id,
      workerId,
      workerName,
      workerAvatar,
      workerRating,
      workerCategory,
      quotedLkr: parsedAmount,
      etaLabel: t(selectedEtaKey),
      note: proposalNote.trim(),
    });
    hapticSuccess();
    setEditingOffer(false);
    setOfferBanner({ message: t('gigOfferSubmittedBanner'), tone: 'success' });
  }

  function handleWithdrawOffer() {
    if (!gig) return;
    Keyboard.dismiss();
    hapticLight();
    withdrawGigOffer(gig.id, workerId);
    const midpoint = Math.round((gig.budgetMinLkr + gig.budgetMaxLkr) / 2);
    setQuotedPrice(String(midpoint));
    setProposalNote('');
    setSelectedEtaKey(gig.urgency === 'emergency' ? 'etaWithin1Hr' : 'etaToday4Pm');
    setEditingOffer(false);
    setOfferBanner({ message: t('gigWithdrawOfferBtn'), tone: 'info' });
  }

  const isComposingOffer = Boolean(workerView && (!existingOffer || editingOffer));
  const scrollMaxHeight = Math.round(windowHeight * (isComposingOffer ? 0.62 : 0.74));

  return (
    <>
      <BottomSheetModal
        visible={visible}
        onClose={onClose}
        maxHeight="92%"
        bottomInsetPadding={0}
        avoidKeyboard
        sheetStyle={styles.sheet}>
        <View style={styles.dragHandleWrap}>
          <View style={styles.dragHandle} />
        </View>
        <View style={styles.header}>
          <Text numberOfLines={1} style={styles.headerTitle}>
            {t('gigDetailTitle')}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('cancel')}
            hitSlop={8}
            onPress={() => {
              hapticLight();
              onClose();
            }}
            style={styles.closeBtn}>
            <X size={18} color={Colors.textPrimary} />
          </Pressable>
        </View>

        <ScrollView
          style={{ maxHeight: scrollMaxHeight }}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          bounces={false}
          overScrollMode="never"
          contentContainerStyle={[
            styles.body,
            !isComposingOffer && { paddingBottom: Math.max(Spacing.xl, insets.bottom + Spacing.md) },
          ]}>
              {/* Priority Banner */}
              {isPriority ? (
                <View
                  style={[
                    styles.priorityCallout,
                    isEmergency ? styles.priorityEmergencyBox : styles.priorityUrgentBox,
                  ]}>
                  <View style={styles.priorityCalloutLeft}>
                    {isEmergency ? (
                      <Zap size={16} color={Colors.danger} fill={Colors.danger} />
                    ) : (
                      <Flame size={16} color={Colors.amber} />
                    )}
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.priorityCalloutTitle,
                        isEmergency ? styles.emergencyText : styles.urgentText,
                      ]}>
                      {t(isEmergency ? 'priorityEmergency' : 'priorityUrgent')}
                    </Text>
                  </View>
                  {gig.priorityBoostLkr > 0 ? (
                    <View style={styles.boostChip}>
                      <Text
                        numberOfLines={1}
                        style={[
                          styles.boostChipText,
                          isEmergency ? styles.emergencyText : styles.urgentText,
                        ]}>
                        +{formatLkr(gig.priorityBoostLkr)} {t('gigPrioritySurgeLabel')}
                      </Text>
                    </View>
                  ) : null}
                </View>
              ) : null}

              {/* Title & Trade */}
              <View style={styles.titleBlock}>
                <View style={styles.chipsRow}>
                  <View style={styles.categoryChip}>
                    <Tag size={12} color={Colors.primary} />
                    <Text style={styles.categoryChipText}>
                      {getCategoryLabel(gig.categorySlug, gig.categoryName, language)}
                    </Text>
                  </View>
                  <View style={styles.neutralChip}>
                    <MapPin size={12} color={Colors.textSecondary} />
                    <Text style={styles.neutralChipText}>
                      {gig.area} · {gig.distanceKm.toFixed(1)} km
                    </Text>
                  </View>
                  <View style={styles.neutralChip}>
                    <Users size={12} color={Colors.textSecondary} />
                    <Text style={styles.neutralChipText}>
                      {gig.responsesCount + (existingOffer ? 1 : 0)}
                    </Text>
                  </View>
                </View>

                <Text style={styles.gigTitle}>{gig.title}</Text>
                <Text style={styles.postedTime}>{gig.postedAgoLabel}</Text>
              </View>

              {/* Description */}
              <View style={styles.sectionBox}>
                <Text style={styles.descriptionText}>{gig.description}</Text>
                {gig.notes ? (
                  <View style={styles.noteCallout}>
                    <Text style={styles.noteText}>{gig.notes}</Text>
                  </View>
                ) : null}
              </View>

              {/* Inspectable Photos */}
              {gig.photoUrls.length > 0 ? (
                <View style={styles.photosBlock}>
                  <Text style={styles.sectionEyebrow}>{t('gigPhotosTitle')}</Text>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.photosStrip}>
                    {gig.photoUrls.map((uri, index) => (
                      <Pressable
                        key={`${uri}-${index}`}
                        onPress={() => {
                          hapticLight();
                          setZoomPhotoUri(uri);
                        }}
                        style={styles.photoThumbWrap}>
                        <Image
                          source={{ uri }}
                          style={styles.photoThumb}
                          contentFit="cover"
                          cachePolicy="memory-disk"
                        />
                      </Pressable>
                    ))}
                  </ScrollView>
                </View>
              ) : null}

              {/* Budget, Location & Timeline Card */}
              <View style={styles.infoGridCard}>
                <View style={styles.infoTwoCol}>
                  <View style={styles.infoCol}>
                    <Text style={styles.infoLabel}>{t('gigBudgetRange')}</Text>
                    <Text style={styles.budgetBigVal}>
                      {formatLkr(gig.budgetMinLkr)} – {formatLkr(gig.budgetMaxLkr)}
                    </Text>
                  </View>
                  <View style={styles.infoCol}>
                    <Text style={styles.infoLabel}>{t('timelineLabel')}</Text>
                    <View style={styles.timelineBadge}>
                      <CalendarClock size={13} color={Colors.primary} />
                      <Text numberOfLines={1} style={styles.timelineBadgeText}>
                        {gig.timelineLabel}
                      </Text>
                    </View>
                  </View>
                </View>

                <View style={styles.divider} />

                <View style={styles.addressRow}>
                  <View style={styles.addressCopy}>
                    <Text style={styles.infoLabel}>{t('locationLabel')}</Text>
                    <Text style={styles.addressVal}>{gig.address}</Text>
                  </View>
                  <Pressable
                    onPress={() => {
                      hapticLight();
                      void Linking.openURL(
                        `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(gig.address)}`
                      );
                    }}
                    style={styles.directionsPill}>
                    <Navigation size={13} color={Colors.primary} />
                    <Text style={styles.directionsText}>{t('openDirectionsMaps')}</Text>
                  </Pressable>
                </View>
              </View>

              {/* Customer Info & Preferred Contact (Worker View) or Offers Summary (Customer View) */}
              {workerView ? (
                <View style={styles.customerCard}>
                  <View style={styles.customerTop}>
                    <View style={styles.customerAvatar}>
                      <Text style={styles.customerInitials}>
                        {gig.customerName.trim().slice(0, 2).toUpperCase()}
                      </Text>
                    </View>
                    <View style={styles.customerCopy}>
                      <View style={styles.customerNameRow}>
                        <Text numberOfLines={1} style={styles.customerName}>
                          {gig.customerName}
                        </Text>
                        {gig.customerVerified ? (
                          <BadgeCheck size={15} color={Colors.primaryBright} />
                        ) : null}
                      </View>
                      <Text numberOfLines={1} style={styles.customerSub}>
                        {gig.customerCompletedJobs} {t('customerCompletedBookings').toLowerCase()} ·{' '}
                        {t(contactPreferenceLabelKey(gig.contactPreference))}
                      </Text>
                    </View>
                  </View>

                  {gig.customerPhone ? (
                    <View style={styles.contactBtnsRow}>
                      <Pressable
                        onPress={() => {
                          hapticSuccess();
                          void openPhoneDialer(gig.customerPhone);
                        }}
                        style={[styles.contactBtn, styles.callBtn]}>
                        <Phone size={15} color={Colors.primary} />
                        <Text numberOfLines={1} style={styles.callBtnText}>
                          {t('callCustomerBtn')} · {formatSriLankaDisplayPhone(gig.customerPhone)}
                        </Text>
                      </Pressable>
                      <Pressable
                        onPress={() => {
                          hapticSuccess();
                          void openWhatsAppChat(
                            gig.customerPhone,
                            `Hi ${gig.customerName}, I saw your gig "${gig.title}" on Baas (${formatLkr(gig.budgetMinLkr)}-${formatLkr(gig.budgetMaxLkr)}) and can help!`
                          );
                        }}
                        style={[styles.contactBtn, styles.waBtn]}>
                        <MessageCircle size={15} color={Colors.textInverse} />
                        <Text numberOfLines={1} style={styles.waBtnText}>
                          {t('whatsappCustomerBtn')}
                        </Text>
                      </Pressable>
                    </View>
                  ) : null}
                </View>
              ) : (
                <View style={styles.offersSummaryCard}>
                  <View style={styles.offersSummaryIcon}>
                    <Users size={18} color={Colors.primaryBright} />
                  </View>
                  <View style={styles.offersSummaryCopy}>
                    <Text style={styles.offersSummaryTitle}>{t('proOffersTitle')}</Text>
                    <Text style={styles.offersSummarySub}>
                      {gig.responsesCount > 0
                        ? `${gig.responsesCount} ${gig.responsesCount === 1 ? 'pro offer received' : 'pro offers received'}`
                        : t('noRemainingOffers')}
                    </Text>
                  </View>
                </View>
              )}

              {offerBanner ? (
                <StatusBanner message={offerBanner.message} tone={offerBanner.tone} />
              ) : null}

              {/* Worker Submit / Update / Withdraw Offer Section */}
              {workerView ? (
                existingOffer && !editingOffer ? (
                  <View style={styles.sentOfferCard}>
                    <View style={styles.sentOfferHeader}>
                      <View style={styles.sentOfferBadge}>
                        <CheckCircle2 size={14} color={Colors.success} />
                        <Text style={styles.sentOfferBadgeText}>{t('gigOfferAlreadySentBadge')}</Text>
                      </View>
                      <Text style={styles.sentOfferPrice}>{formatLkr(existingOffer.quotedLkr)}</Text>
                    </View>
                    <Text style={styles.sentOfferEta}>{existingOffer.etaLabel}</Text>
                    {existingOffer.note ? (
                      <Text style={styles.sentOfferNote}>{existingOffer.note}</Text>
                    ) : null}
                    <View style={styles.sentOfferActions}>
                      <Pressable
                        accessibilityRole="button"
                        onPress={handleStartEditOffer}
                        style={({ pressed }) => [styles.sentEditBtn, pressed && { opacity: 0.85 }]}>
                        <Text numberOfLines={1} style={styles.sentEditBtnText}>
                          {t('gigUpdateOfferBtn')}
                        </Text>
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        onPress={handleWithdrawOffer}
                        style={({ pressed }) => [
                          styles.sentWithdrawBtn,
                          pressed && { opacity: 0.85 },
                        ]}>
                        <Trash2 size={14} color={Colors.danger} />
                        <Text numberOfLines={1} style={styles.sentWithdrawText}>
                          {t('gigWithdrawOfferBtn')}
                        </Text>
                      </Pressable>
                    </View>
                  </View>
                ) : (
                  <View style={styles.offerComposerCard}>
                    <View style={styles.offerComposerHeader}>
                      <Text style={styles.offerComposerTitle}>
                        {editingOffer ? t('gigUpdateOfferBtn') : t('gigSubmitOfferTitle')}
                      </Text>
                      {editingOffer ? (
                        <Pressable
                          accessibilityRole="button"
                          hitSlop={8}
                          onPress={handleCancelEditOffer}
                          style={styles.cancelEditPill}>
                          <Text style={styles.cancelEditText}>{t('cancel')}</Text>
                        </Pressable>
                      ) : null}
                    </View>

                    <View style={styles.inputGroup}>
                      <Text style={styles.fieldLabel}>{t('gigQuotedPriceLabel')}</Text>
                      <TextInput
                        value={quotedPrice}
                        onChangeText={(txt) => setQuotedPrice(txt.replace(/[^0-9]/g, ''))}
                        keyboardType="numeric"
                        placeholder="5000"
                        placeholderTextColor={Colors.textMuted}
                        style={styles.priceInput}
                      />
                    </View>

                    <View style={styles.inputGroup}>
                      <Text style={styles.fieldLabel}>{t('gigEtaLabel')}</Text>
                      <View style={styles.etaGrid}>
                        {ETA_PRESETS.map((key) => {
                          const active = selectedEtaKey === key;
                          return (
                            <Pressable
                              key={key}
                              onPress={() => {
                                hapticSelect();
                                setSelectedEtaKey(key);
                              }}
                              style={[styles.etaChip, active && styles.etaChipActive]}>
                              <Text
                                numberOfLines={1}
                                style={[styles.etaChipText, active && styles.etaChipTextActive]}>
                                {t(key)}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>
                    </View>

                    <View style={styles.inputGroup}>
                      <Text style={styles.fieldLabel}>{t('gigProposalNoteLabel')}</Text>
                      <TextInput
                        value={proposalNote}
                        onChangeText={setProposalNote}
                        multiline
                        numberOfLines={3}
                        placeholder={t('gigProposalNotePlaceholder')}
                        placeholderTextColor={Colors.textMuted}
                        style={styles.noteInput}
                      />
                    </View>
                  </View>
                )
              ) : null}
            </ScrollView>

            {isComposingOffer ? (
              <View
                style={[
                  styles.stickySendFooter,
                  { paddingBottom: Math.max(Spacing.md, insets.bottom + Spacing.xs) },
                ]}>
                <Button
                  label={editingOffer ? t('gigUpdateOfferBtn') : t('gigSendOfferBtn')}
                  disabled={!validAmount}
                  onPress={handleSendOffer}
                />
              </View>
            ) : null}
      </BottomSheetModal>

      {/* Enlarged Photo Lightbox */}
      <Modal
        visible={Boolean(zoomPhotoUri)}
        transparent
        animationType="none"
        onRequestClose={() => setZoomPhotoUri(null)}>
        <View style={[styles.lightboxBackdrop, { paddingTop: insets.top + Spacing.md }]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('cancel')}
            onPress={() => setZoomPhotoUri(null)}
            style={styles.lightboxClose}>
            <X size={22} color={Colors.textInverse} />
          </Pressable>
          {zoomPhotoUri ? (
            <Image source={{ uri: zoomPhotoUri }} style={styles.lightboxImage} contentFit="contain" />
          ) : null}
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  sheet: {
    paddingBottom: 0,
    overflow: 'hidden',
  },
  stickySendFooter: {
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    backgroundColor: Colors.background,
  },
  dragHandleWrap: {
    alignItems: 'center',
    paddingTop: Spacing.sm,
    paddingBottom: 2,
    backgroundColor: Colors.background,
  },
  dragHandle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: Colors.border,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.md,
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    backgroundColor: Colors.background,
  },
  offersSummaryCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    padding: Spacing.md,
    borderRadius: 16,
    backgroundColor: Colors.surfaceTint,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
  },
  offersSummaryIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  offersSummaryCopy: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  offersSummaryTitle: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: 14,
    color: Colors.textPrimary,
  },
  offersSummarySub: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: 12.5,
    color: Colors.textSecondary,
  },
  headerTitle: {
    flex: 1,
    minWidth: 0,
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.h3,
    color: Colors.textPrimary,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  emergencyText: { color: Colors.danger },
  urgentText: { color: Colors.amber },
  body: {
    padding: Spacing.xl,
    gap: Spacing.md,
  },
  priorityCallout: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
    paddingVertical: 10,
    borderRadius: 14,
    borderWidth: 1,
  },
  priorityEmergencyBox: {
    backgroundColor: Colors.dangerBg,
    borderColor: Colors.borderError,
  },
  priorityUrgentBox: {
    backgroundColor: Colors.warningBg,
    borderColor: Colors.warningBorder,
  },
  priorityCalloutLeft: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  priorityCalloutTitle: {
    flex: 1,
    minWidth: 0,
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: 13,
  },
  boostChip: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: Radii.pill,
    backgroundColor: Colors.background,
    flexShrink: 0,
  },
  boostChipText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 11,
  },
  titleBlock: {
    gap: 6,
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  categoryChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radii.pill,
    backgroundColor: Colors.surfaceTint,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
  },
  categoryChipText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 11.5,
    color: Colors.primary,
  },
  neutralChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: Radii.pill,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  neutralChipText: {
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: 11.5,
    color: Colors.textSecondary,
  },
  gigTitle: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 20,
    lineHeight: 26,
    color: Colors.textPrimary,
  },
  postedTime: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: 12,
    color: Colors.textMuted,
  },
  sectionBox: {
    padding: Spacing.lg,
    borderRadius: 16,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    gap: Spacing.sm,
  },
  descriptionText: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.callout,
    lineHeight: 21,
    color: Colors.textPrimary,
  },
  noteCallout: {
    padding: Spacing.sm,
    borderRadius: 10,
    backgroundColor: Colors.surfaceTint,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
  },
  noteText: {
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: 12.5,
    color: Colors.primary,
    lineHeight: 18,
  },
  photosBlock: {
    gap: Spacing.xs,
  },
  sectionEyebrow: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 12,
    color: Colors.textSecondary,
  },
  photosStrip: {
    gap: Spacing.sm,
  },
  photoThumbWrap: {
    width: 116,
    height: 86,
    borderRadius: 14,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  photoThumb: {
    width: '100%',
    height: '100%',
  },
  infoGridCard: {
    padding: Spacing.lg,
    borderRadius: 18,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
    gap: Spacing.md,
  },
  infoTwoCol: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.md,
  },
  infoCol: {
    flex: 1,
    minWidth: 0,
    gap: 5,
  },
  infoLabel: {
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: 11.5,
    color: Colors.textSecondary,
  },
  budgetBigVal: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 15.5,
    lineHeight: 21,
    color: Colors.success,
  },
  timelineBadge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radii.pill,
    backgroundColor: Colors.surfaceTint,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
    maxWidth: '100%',
  },
  timelineBadgeText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 12,
    color: Colors.primary,
    flexShrink: 1,
  },
  divider: {
    height: 1,
    backgroundColor: Colors.border,
  },
  addressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  addressCopy: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  addressVal: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
  },
  directionsPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: Radii.pill,
    backgroundColor: Colors.surfaceTint,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
    flexShrink: 0,
  },
  directionsText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 12,
    color: Colors.primary,
  },
  customerCard: {
    padding: Spacing.lg,
    borderRadius: 18,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    gap: Spacing.md,
  },
  customerTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  customerAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.surfaceTint,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  customerInitials: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 15,
    color: Colors.primary,
  },
  customerCopy: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  customerNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  customerName: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.body,
    color: Colors.textPrimary,
    flexShrink: 1,
  },
  customerSub: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: 12,
    color: Colors.textSecondary,
  },
  contactBtnsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  contactBtn: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 42,
    paddingHorizontal: 12,
    borderRadius: Radii.pill,
  },
  callBtn: {
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
  },
  callBtnText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 12.5,
    color: Colors.primary,
    flexShrink: 1,
  },
  waBtn: {
    backgroundColor: Colors.success,
  },
  waBtnText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 12.5,
    color: Colors.textInverse,
    flexShrink: 1,
  },
  sentOfferCard: {
    padding: Spacing.lg,
    borderRadius: 18,
    backgroundColor: Colors.successBg,
    borderWidth: 1,
    borderColor: Colors.successBorder,
    gap: 8,
  },
  sentOfferHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  sentOfferBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radii.pill,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.successBorder,
    flexShrink: 1,
  },
  sentOfferBadgeText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 12,
    color: Colors.success,
  },
  sentOfferPrice: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 18,
    color: Colors.success,
    flexShrink: 0,
  },
  sentOfferEta: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 13,
    color: Colors.textPrimary,
  },
  sentOfferNote: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: 12.5,
    color: Colors.textSecondary,
    lineHeight: 18,
  },
  sentOfferActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    marginTop: Spacing.xs,
  },
  sentEditBtn: {
    flex: 1,
    minWidth: 0,
    height: 42,
    paddingHorizontal: 12,
    borderRadius: Radii.pill,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.successBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sentEditBtnText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 12.5,
    color: Colors.textPrimary,
  },
  sentWithdrawBtn: {
    flex: 1,
    minWidth: 0,
    height: 42,
    paddingHorizontal: 12,
    borderRadius: Radii.pill,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.errorBorder,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  sentWithdrawText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 12.5,
    color: Colors.danger,
  },
  offerComposerCard: {
    padding: Spacing.lg,
    borderRadius: 20,
    backgroundColor: Colors.surfaceTint,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
    gap: Spacing.md,
  },
  offerComposerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  offerComposerTitle: {
    flex: 1,
    minWidth: 0,
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.body,
    color: Colors.primary,
  },
  cancelEditPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radii.pill,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  cancelEditText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 12,
    color: Colors.textSecondary,
  },
  inputGroup: {
    gap: 6,
  },
  fieldLabel: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 12,
    color: Colors.textPrimary,
  },
  priceInput: {
    height: 46,
    borderRadius: Radii.input,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
    backgroundColor: Colors.background,
    paddingHorizontal: Spacing.md,
    fontFamily: Typography.fonts.headingBold,
    fontSize: 16,
    color: Colors.textPrimary,
  },
  etaGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 8,
  },
  etaChip: {
    width: '48.5%',
    minHeight: 38,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: Radii.pill,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  etaChipActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  etaChipText: {
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: 12,
    color: Colors.textSecondary,
  },
  etaChipTextActive: {
    fontFamily: Typography.fonts.bodySemiBold,
    color: Colors.textInverse,
  },
  noteInput: {
    minHeight: 74,
    borderRadius: Radii.input,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
    backgroundColor: Colors.background,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
    textAlignVertical: 'top',
  },
  lightboxBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(11, 19, 36, 0.94)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.xl,
  },
  lightboxClose: {
    position: 'absolute',
    top: 52,
    right: 20,
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  lightboxImage: {
    width: '100%',
    height: '78%',
  },
});
