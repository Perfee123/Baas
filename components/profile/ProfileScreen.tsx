import { useContext, useEffect, useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import Constants from 'expo-constants';
import { Image } from 'expo-image';
import {
  AlertCircle,
  BadgeCheck,
  ArrowLeftRight,
  Bell,
  Camera,
  Check,
  ChevronRight,
  Clock,
  CreditCard,
  Edit3,
  Eye,
  FileText,
  Globe,
  HelpCircle,
  History,
  Images,
  LogOut,
  MapPin,
  MessageSquareWarning,
  Plus,
  Settings,
  Shield,
  Trash2,
  User as UserIcon,
  Wrench,
  X,
} from 'lucide-react-native';
import { LocationSheet } from '@/components/home/LocationSheet';
import { WorkerRegistrationForm, type WorkerApplication } from '@/components/auth/WorkerRegistrationForm';
import { WorkerApplicationContext } from '@/components/marketplace/WorkerRequestsScreen';
import { BottomSheetModal } from '@/components/ui/BottomSheetModal';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { HelpModal } from '@/components/ui/HelpModal';
import { Input } from '@/components/ui/Input';
import { StatusBanner } from '@/components/ui/StatusBanner';
import { Colors, Radii, Spacing, Typography } from '@/constants/theme';
import { useAppState } from '@/context/AppStateContext';
import { useAuth } from '@/context/AuthContext';
import { useLanguage } from '@/context/LanguageContext';
import type { AppLanguage, SavedCard } from '@/lib/customerPrefs';
import { hapticLight, hapticMedium, hapticSelect } from '@/utils/haptics';
import { sanitizeTextInput } from '@/utils/validation';

const LANGUAGE_OPTIONS: { code: AppLanguage; label: string; native: string }[] = [
  { code: 'en', label: 'English', native: 'English (LK)' },
  { code: 'si', label: 'සිංහල', native: 'Sinhala' },
  { code: 'ta', label: 'தமிழ்', native: 'Tamil' },
];

export default function ProfileScreen({ workerMode = false }: { workerMode?: boolean }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user, profile, signOut, setRole } = useAuth();
  const { language, setLanguage, languageLabel, t } = useLanguage();
  const { activeAddress, savedCards, updateCard, removeCard } = useAppState();
  const workerApplication = useContext(WorkerApplicationContext);
  const worker = workerApplication?.data;
  const workerApproved = worker?.verification === 'approved';
  const canEditWorker = worker !== undefined;
  const [editingWorker, setEditingWorker] = useState<WorkerApplication | null>();
  const [editingStep, setEditingStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [workerSaved, setWorkerSaved] = useState(false);
  const [switchingRole, setSwitchingRole] = useState(false);

  const [signingOut, setSigningOut] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [notificationsEnabled, setNotificationsEnabled] = useState(true);
  const [languageSheetOpen, setLanguageSheetOpen] = useState(false);
  const [locationSheetOpen, setLocationSheetOpen] = useState(false);
  const [cardsSheetOpen, setCardsSheetOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);

  // Saved Cards CRUD state (max 2 cards)
  const [cardMode, setCardMode] = useState<'list' | 'edit'>('list');
  const [editingCard, setEditingCard] = useState<SavedCard | null>(null);
  const [cardBrand, setCardBrand] = useState<'Visa' | 'Mastercard'>('Visa');
  const [cardExpInput, setCardExpInput] = useState('');
  const [cardNickInput, setCardNickInput] = useState('');
  const [cardFormErr, setCardFormErr] = useState<string | null>(null);
  const [savingCard, setSavingCard] = useState(false);

  useEffect(() => {
    setAvatarFailed(false);
  }, [profile?.avatarUrl]);

  const openAccountSecurity = () => {
    hapticLight();
    router.push(workerMode ? '/change-password' : '/account-security');
  };

  function openWorkerEditor(initialStep: 1 | 2 | 3 | 4 | 5 = 1) {
    if (!canEditWorker || switchingRole || signingOut) return;
    setWorkerSaved(false);
    setEditingStep(initialStep);
    setEditingWorker(worker);
  }

  async function switchToCustomer() {
    if (switchingRole || signingOut) return;
    setProfileError(null);
    setSwitchingRole(true);
    try {
      await setRole('customer');
      router.replace('/(tabs)');
    } catch {
      setProfileError(t('authSaveRoleError'));
    } finally {
      setSwitchingRole(false);
    }
  }

  const openCardsSheet = () => {
    hapticLight();
    setCardMode('list');
    setEditingCard(null);
    setCardFormErr(null);
    setCardsSheetOpen(true);
  };

  const handleOpenAddCard = () => {
    hapticLight();
    if (savedCards.length >= 2) {
      setCardFormErr(t('maxCardsError'));
      return;
    }
    setCardsSheetOpen(false);
    router.push('/add-card');
  };

  const startEditCard = (card: SavedCard) => {
    hapticLight();
    setEditingCard(card);
    setCardBrand(card.brand);
    setCardExpInput(card.exp);
    setCardNickInput(card.nickname);
    setCardFormErr(null);
    setCardMode('edit');
  };

  const handleSaveCard = async () => {
    const cleanNick = sanitizeTextInput(cardNickInput) || 'Personal';
    const cleanExp = sanitizeTextInput(cardExpInput);
    const match = /^(\d{2})\s*\/\s*(\d{2})$/.exec(cleanExp);
    if (!match) {
      setCardFormErr(t('errExpiryFormat'));
      return;
    }
    const month = Number(match[1]);
    if (month < 1 || month > 12) {
      setCardFormErr(t('errExpiryMonth'));
      return;
    }

    if (cardMode === 'edit' && editingCard) {
      setSavingCard(true);
      setCardFormErr(null);
      try {
        await updateCard(editingCard.id, {
          brand: cardBrand,
          exp: `${match[1]}/${match[2]}`,
          nickname: cleanNick,
        });
        setCardMode('list');
        setEditingCard(null);
      } catch (err) {
        setCardFormErr(
          err instanceof Error && err.message ? err.message : t('errUpdateCard')
        );
      } finally {
        setSavingCard(false);
      }
    }
  };

  const handleRemoveCard = async (cardId: string) => {
    setCardFormErr(null);
    try {
      await removeCard(cardId);
    } catch (err) {
      setCardFormErr(
        err instanceof Error && err.message ? err.message : t('errRemoveCard')
      );
    }
  };

  const initials = useMemo(() => {
    const parts = (profile?.fullName ?? '').trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return '';
    if (parts.length === 1) return parts[0][0].toUpperCase();
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }, [profile?.fullName]);

  const emailDisplay =
    profile?.email ?? user?.primaryEmailAddress?.emailAddress ?? '—';
  const showAvatar = Boolean(profile?.avatarUrl) && !avatarFailed;
  const appVersion = Constants.expoConfig?.version ?? '1.0.0';

  const handleSignOut = async () => {
    hapticMedium();
    setSigningOut(true);
    setProfileError(null);
    try {
      await signOut();
    } catch (err) {
      setProfileError(
        err instanceof Error && err.message ? err.message : t('errSignOut')
      );
    } finally {
      setSigningOut(false);
    }
  };

  if (workerMode && editingWorker !== undefined) {
    return (
      <WorkerRegistrationForm application={editingWorker ?? undefined} initialStep={editingStep} bottomPadding={insets.bottom + 108}
        onBack={() => setEditingWorker(undefined)} onSaved={() => {
          setEditingWorker(undefined);
          setWorkerSaved(true);
          void workerApplication?.refresh();
        }} />
    );
  }

  return (
    <>
      <View style={[styles.safeArea, { paddingTop: insets.top }]}>
        <ScrollView
          contentContainerStyle={[
            styles.content,
            { paddingBottom: insets.bottom + 108 },
          ]}
          showsVerticalScrollIndicator={false}>
          <View style={styles.topHeader}>
            <Text style={styles.heading}>{t('profileTitle')}</Text>
            {!workerMode ? (
              <Pressable
                onPress={openAccountSecurity}
                style={styles.gearBtn}
                hitSlop={8}
                accessibilityLabel={t('accountSecurityTitle')}>
                <Settings size={19} color={Colors.textPrimary} strokeWidth={2} />
              </Pressable>
            ) : null}
          </View>

          {/* Identity Header */}
          <View style={styles.identityRow}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('tapChangePhoto')}
                disabled={workerMode && !canEditWorker}
                onPress={() => workerMode ? openWorkerEditor(1) : router.push('/(auth)/about-you')}
                style={styles.avatarWrap}>
              <View style={styles.avatarCircle}>
                {showAvatar && profile?.avatarUrl ? (
                  <Image
                    source={{ uri: profile.avatarUrl }}
                    style={styles.avatarImg}
                    contentFit="cover"
                    onError={() => setAvatarFailed(true)}
                  />
                ) : initials ? (
                  <Text style={styles.avatarInitials}>{initials}</Text>
                ) : (
                  <UserIcon size={30} color={Colors.primaryBright} strokeWidth={1.9} />
                )}
              </View>
              <View style={styles.cameraDot}>
                <Camera size={12} color={Colors.textInverse} strokeWidth={2.2} />
              </View>
            </Pressable>

            <View style={styles.identityMeta}>
              <View style={styles.nameRow}>
                <Text numberOfLines={1} style={styles.name}>
                  {profile?.fullName ?? t('baasMember')}
                </Text>
                {!workerMode || workerApproved ? <View style={styles.verifiedBadge}>
                  <BadgeCheck size={17} color={Colors.primaryBright} strokeWidth={2.2} />
                </View> : null}
              </View>
              <Text style={styles.contactLine}>{profile?.phone ?? '+94 —'}</Text>
              <Text numberOfLines={1} style={styles.contactLine}>
                {emailDisplay}
              </Text>
            </View>
          </View>

          {workerMode && workerSaved ? <View style={styles.errorBannerWrap}><StatusBanner message={t('directActionSaved')} tone="success" /></View> : null}
          {workerMode && workerApplication?.failed ? (
            <View style={styles.workerStatus}>
              <StatusBanner message={t(workerApplication.unavailable ? 'workerRegistrationUnavailable' : 'workerStatusFailed')} />
              <Button label={t('retry')} variant="outline" onPress={() => void workerApplication.refresh()} />
            </View>
          ) : null}
          {workerMode && !workerApproved && (worker || worker === null) ? (
            (() => {
              const isRejected = worker?.verification === 'rejected';
              const isMissing = !worker;
              const adminNote = worker?.admin_review_note?.trim() || '';
              return (
                <View
                  style={[
                    styles.verificationCard,
                    isRejected
                      ? styles.verificationCardRejected
                      : isMissing
                        ? styles.verificationCardNeutral
                        : styles.verificationCardPending,
                  ]}>
                  <View style={styles.verificationTopRow}>
                    <View
                      style={[
                        styles.verificationIconCircle,
                        isRejected
                          ? styles.verificationIconRejected
                          : styles.verificationIconPending,
                      ]}>
                      {isRejected ? (
                        <AlertCircle size={20} color={Colors.danger} strokeWidth={2.2} />
                      ) : (
                        <Clock size={20} color={Colors.amber} strokeWidth={2.2} />
                      )}
                    </View>
                    <View style={styles.verificationCopy}>
                      <View style={styles.verificationPillRow}>
                        <View
                          style={[
                            styles.verificationPill,
                            isRejected
                              ? styles.verificationPillRejected
                              : styles.verificationPillPending,
                          ]}>
                          <Text
                            style={[
                              styles.verificationPillText,
                              isRejected
                                ? styles.verificationPillTextRejected
                                : styles.verificationPillTextPending,
                            ]}>
                            {t(
                              isMissing
                                ? 'workerVerificationIncompleteBadge'
                                : isRejected
                                  ? 'workerVerificationBadgeRejected'
                                  : 'workerVerificationBadgePending'
                            )}
                          </Text>
                        </View>
                      </View>
                      <Text style={styles.verificationTitle}>
                        {t(
                          isMissing
                            ? 'workerVerificationCardTitleIncomplete'
                            : isRejected
                              ? 'workerVerificationCardTitleRejected'
                              : 'workerVerificationCardTitlePending'
                        )}
                      </Text>
                    </View>
                  </View>

                  <Text style={styles.verificationBody}>
                    {t(
                      isMissing
                        ? 'workerRecordUnavailable'
                        : isRejected
                          ? 'workerRejected'
                          : 'workerPendingTimeline'
                    )}
                  </Text>

                  {adminNote ? (
                    <View style={styles.adminNoteBox}>
                      <View style={styles.adminNoteBoxHeader}>
                        <MessageSquareWarning size={15} color={Colors.amber} strokeWidth={2.2} />
                        <Text style={styles.adminNoteBoxTitle}>{t('workerAdminMessageTitle')}</Text>
                      </View>
                      <Text style={styles.adminNoteBoxText}>{adminNote}</Text>
                    </View>
                  ) : null}

                  <View style={styles.verificationActions}>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => openWorkerEditor(1)}
                      style={styles.verificationPrimaryBtn}>
                      <Edit3 size={15} color={Colors.textInverse} strokeWidth={2.2} />
                      <Text style={styles.verificationPrimaryBtnText}>
                        {t(adminNote ? 'workerFixAndResubmitBtn' : worker === null ? 'workerCompleteProfile' : 'editProfileBtn')}
                      </Text>
                    </Pressable>
                    {worker ? (
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => {
                          hapticLight();
                          router.push('/(worker)');
                        }}
                        style={styles.verificationGhostBtn}>
                        <Text style={styles.verificationGhostBtnText}>
                          {t('workerViewStatusBtn')}
                        </Text>
                      </Pressable>
                    ) : null}
                  </View>
                </View>
              );
            })()
          ) : null}

          {!workerMode || workerApproved ? <Pressable
            accessibilityRole="button"
            onPress={() => {
              hapticLight();
              router.push(workerMode ? '/(worker)/worker-bookings' : '/(tabs)/bookings');
            }}
            style={styles.historyCard}>
            <View style={styles.historyIconBox}>
              <History size={20} color={Colors.primary} strokeWidth={2} />
            </View>
            <View style={styles.historyCopy}>
              <Text style={styles.historyTitle}>{t('bookingHistory')}</Text>
              <Text style={styles.historySub}>{t(workerMode ? 'workerBookingHistorySub' : 'bookingHistorySub')}</Text>
            </View>
            <ChevronRight size={18} color={Colors.textSecondary} />
          </Pressable> : null}

          {/* Account Settings */}
          <Text style={styles.sectionEyebrow}>{t('accountSettings')}</Text>
          <Card surface="primary" radius="lg" padding="none" style={styles.groupCard}>
            <Pressable
              accessibilityRole="button"
              disabled={workerMode && !canEditWorker}
              onPress={() => workerMode ? openWorkerEditor(1) : router.push('/(auth)/choose-role')}
              style={({ pressed }) => [styles.menuRow, pressed && styles.menuRowPressed]}>
              <View style={styles.menuIconBox}>
                <Wrench size={18} color={Colors.primary} strokeWidth={1.9} />
              </View>
              <View style={styles.menuCopy}>
                <Text style={styles.menuLabel}>{t(workerMode
                  ? worker === null ? 'workerCompleteProfile' : 'workerEdit'
                  : profile?.hasWorkerOnboarding ? 'resumeWorkerAccount' : 'enrollWorkerAccount')}</Text>
              </View>
              <ChevronRight size={17} color={Colors.textMuted} />
            </Pressable>

            {workerMode && worker ? (
              <>
                <View style={styles.divider} />
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    hapticLight();
                    openWorkerEditor(3);
                  }}
                  style={({ pressed }) => [styles.menuRow, pressed && styles.menuRowPressed]}>
                  <View style={styles.menuIconBox}>
                    <MapPin size={18} color={Colors.primary} strokeWidth={1.9} />
                  </View>
                  <View style={styles.menuCopy}>
                    <Text style={styles.menuLabel}>{t('serviceAreasSummaryLabel')}</Text>
                    <Text numberOfLines={1} style={styles.menuSub}>
                      {worker.location_area}
                      {worker.work_places && worker.work_places.length > 1
                        ? ` (+${worker.work_places.length - 1})`
                        : ''}
                    </Text>
                  </View>
                  <ChevronRight size={17} color={Colors.textMuted} />
                </Pressable>

                <View style={styles.divider} />
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    hapticLight();
                    router.push('/manage-portfolio' as never);
                  }}
                  style={({ pressed }) => [styles.menuRow, pressed && styles.menuRowPressed]}>
                  <View style={styles.menuIconBox}>
                    <Images size={18} color={Colors.primary} strokeWidth={1.9} />
                  </View>
                  <View style={styles.menuCopy}>
                    <Text style={styles.menuLabel}>{t('managePortfolioTitle')}</Text>
                    <Text numberOfLines={1} style={styles.menuSub}>
                      {(worker.portfolio_items?.length || worker.portfolio_urls?.length || 0)} {t('attachedCount')}
                    </Text>
                  </View>
                  <ChevronRight size={17} color={Colors.textMuted} />
                </Pressable>

                <View style={styles.divider} />
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    hapticLight();
                    router.push({ pathname: '/worker-portfolio', params: { workerId: worker.id } });
                  }}
                  style={({ pressed }) => [styles.menuRow, pressed && styles.menuRowPressed]}>
                  <View style={styles.menuIconBox}>
                    <Eye size={18} color={Colors.primary} strokeWidth={1.9} />
                  </View>
                  <View style={styles.menuCopy}>
                    <Text style={styles.menuLabel}>{t('previewPublicGallery')}</Text>
                    <Text numberOfLines={1} style={styles.menuSub}>
                      {t('pastWork')}
                    </Text>
                  </View>
                  <ChevronRight size={17} color={Colors.textMuted} />
                </Pressable>
              </>
            ) : null}

            <View style={styles.divider} />

            <Pressable
              onPress={openAccountSecurity}
              style={({ pressed }) => [styles.menuRow, pressed && styles.menuRowPressed]}>
              <View style={styles.menuIconBox}>
                <Shield size={18} color={Colors.primary} strokeWidth={1.9} />
              </View>
              <View style={styles.menuCopy}>
                <Text style={styles.menuLabel}>{t('accountSecurityTitle')}</Text>
                <Text style={styles.menuSub}>{t(workerMode ? 'changePasswordTitle' : 'accountSecuritySub')}</Text>
              </View>
              <ChevronRight size={17} color={Colors.textMuted} />
            </Pressable>

            {workerMode && profile?.canReturnToCustomer ? (
              <>
                <View style={styles.divider} />
                <ProfileMenuRow icon={ArrowLeftRight} label={t('returnToCustomerAccount')}
                  onPress={() => void switchToCustomer()} disabled={switchingRole || signingOut} />
              </>
            ) : null}

            {!workerMode ? (
              <>
                <View style={styles.divider} />

                <Pressable
                  onPress={openCardsSheet}
                  style={({ pressed }) => [styles.menuRow, pressed && styles.menuRowPressed]}>
                  <View style={styles.menuIconBox}>
                    <CreditCard size={18} color={Colors.primary} strokeWidth={1.9} />
                  </View>
                  <View style={styles.menuCopy}>
                    <Text style={styles.menuLabel}>{t('paymentMethods')}</Text>
                    <Text style={styles.menuSub}>{`${savedCards.length}/2`}</Text>
                  </View>
                  <ChevronRight size={17} color={Colors.textMuted} />
                </Pressable>

                <View style={styles.divider} />

                <Pressable
                  onPress={() => {
                    hapticLight();
                    setLocationSheetOpen(true);
                  }}
                  style={({ pressed }) => [styles.menuRow, pressed && styles.menuRowPressed]}>
                  <View style={styles.menuIconBox}>
                    <MapPin size={18} color={Colors.primary} strokeWidth={1.9} />
                  </View>
                  <View style={styles.menuCopy}>
                    <Text style={styles.menuLabel}>{t('savedAddressesLabel')}</Text>
                    <Text style={styles.menuSub}>{activeAddress.label}</Text>
                  </View>
                  <ChevronRight size={17} color={Colors.textMuted} />
                </Pressable>

                <View style={styles.divider} />

                <View style={styles.menuRow}>
                  <View style={styles.menuIconBox}>
                    <Bell size={18} color={Colors.primary} strokeWidth={1.9} />
                  </View>
                  <View style={styles.menuCopy}>
                    <Text style={styles.menuLabel}>{t('notificationsLabel')}</Text>
                    <Text style={styles.menuSub}>{t('notificationsSub')}</Text>
                  </View>
                  <Switch
                    value={notificationsEnabled}
                    onValueChange={(next) => {
                      hapticSelect();
                      setNotificationsEnabled(next);
                    }}
                    trackColor={{ false: Colors.border, true: Colors.primaryBright }}
                    thumbColor={Colors.background}
                  />
                </View>
              </>
            ) : null}
          </Card>

          {/* General & Support */}
          <Text style={styles.sectionEyebrow}>{t('generalSupport')}</Text>
          <Card surface="primary" radius="lg" padding="none" style={styles.groupCard}>
            <Pressable
              onPress={() => {
                hapticLight();
                setLanguageSheetOpen(true);
              }}
              style={({ pressed }) => [styles.menuRow, pressed && styles.menuRowPressed]}>
              <View style={styles.menuIconBox}>
                <Globe size={18} color={Colors.primary} strokeWidth={1.9} />
              </View>
              <View style={styles.menuCopy}>
                <Text style={styles.menuLabel}>{t('languageLabel')}</Text>
                <Text style={styles.menuSub}>{languageLabel}</Text>
              </View>
              <ChevronRight size={17} color={Colors.textMuted} />
            </Pressable>

            <View style={styles.divider} />

            <Pressable
              onPress={() => {
                hapticLight();
                setHelpOpen(true);
              }}
              style={({ pressed }) => [styles.menuRow, pressed && styles.menuRowPressed]}>
              <View style={styles.menuIconBox}>
                <HelpCircle size={18} color={Colors.primary} strokeWidth={1.9} />
              </View>
              <View style={styles.menuCopy}>
                <Text style={styles.menuLabel}>{t('helpSupport')}</Text>
                <Text style={styles.menuSub}>{t('helpSupportSub')}</Text>
              </View>
              <ChevronRight size={17} color={Colors.textMuted} />
            </Pressable>

            <View style={styles.divider} />

            <Pressable
              onPress={() => {
                hapticLight();
                router.push({ pathname: '/legal', params: { tab: 'terms' } });
              }}
              style={({ pressed }) => [styles.menuRow, pressed && styles.menuRowPressed]}>
              <View style={styles.menuIconBox}>
                <FileText size={18} color={Colors.primary} strokeWidth={1.9} />
              </View>
              <View style={styles.menuCopy}>
                <Text style={styles.menuLabel}>{t('termsPrivacy')}</Text>
                <Text style={styles.menuSub}>{t('termsPrivacySub')}</Text>
              </View>
              <ChevronRight size={17} color={Colors.textMuted} />
            </Pressable>
          </Card>

          {profileError ? (
            <View style={styles.errorBannerWrap}>
              <StatusBanner message={profileError} tone="error" />
            </View>
          ) : null}

          <Button
            label={t('logOut')}
            variant="outline"
            loading={signingOut}
            disabled={switchingRole}
            onPress={() => void handleSignOut()}
            leftIcon={<LogOut size={18} color={Colors.danger} strokeWidth={2} />}
            style={styles.logoutBtn}
          />

          <Text style={styles.versionText}>බාස් APP V{appVersion}</Text>
        </ScrollView>
      </View>

      {/* Trilingual Language Picker Sheet */}
      <BottomSheetModal
        visible={languageSheetOpen}
        onClose={() => setLanguageSheetOpen(false)}>
        <View style={styles.sheetHeader}>
          <Text style={styles.sheetTitle}>{t('chooseLanguage')}</Text>
          <Pressable onPress={() => setLanguageSheetOpen(false)} style={styles.closeBtn}>
            <X size={18} color={Colors.textPrimary} />
          </Pressable>
        </View>
        <View style={styles.sheetBody}>
          {LANGUAGE_OPTIONS.map((opt) => {
            const selected = language === opt.code;
            return (
              <Pressable
                key={opt.code}
                onPress={async () => {
                  hapticSelect();
                  setProfileError(null);
                  try {
                    await setLanguage(opt.code);
                    setLanguageSheetOpen(false);
                  } catch {
                    setLanguageSheetOpen(false);
                    setProfileError(t('errUpdateLanguage'));
                  }
                }}
                style={[styles.langCard, selected && styles.langCardActive]}>
                <View style={styles.langCopy}>
                  <Text style={styles.langLabel}>{opt.label}</Text>
                  <Text style={styles.langSub}>{opt.native}</Text>
                </View>
                <View style={[styles.radio, selected && styles.radioActive]}>
                  {selected ? <Check size={12} color={Colors.textInverse} strokeWidth={3} /> : null}
                </View>
              </Pressable>
            );
          })}
        </View>
      </BottomSheetModal>

      {/* Saved Cards CRUD Sheet (Edit / Remove up to 2 Cards; Add opens /add-card) */}
      {!workerMode ? (
        <>
          <BottomSheetModal
            visible={cardsSheetOpen}
            onClose={() => setCardsSheetOpen(false)}
            avoidKeyboard={cardMode === 'edit'}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>
                {cardMode === 'edit'
                  ? t('editSavedCard')
                  : `${t('paymentMethods')} (${savedCards.length}/2)`}
              </Text>
              <Pressable onPress={() => setCardsSheetOpen(false)} style={styles.closeBtn}>
                <X size={18} color={Colors.textPrimary} />
              </Pressable>
            </View>

            <ScrollView
              contentContainerStyle={styles.sheetBody}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}>
              {cardFormErr ? <StatusBanner message={cardFormErr} tone="error" /> : null}

              {cardMode === 'list' ? (
                <>
                  {savedCards.map((card, index) => (
                    <View key={card.id} style={styles.savedCardRow}>
                      <View style={styles.cardIconBox}>
                        <CreditCard size={18} color={Colors.primary} strokeWidth={2} />
                      </View>
                      <View style={styles.cardMeta}>
                        <View style={styles.cardTitleLine}>
                          <Text numberOfLines={1} style={styles.langLabel}>
                            {card.brand} •••• {card.last4}
                          </Text>
                          {index === 0 ? (
                            <View style={styles.defaultCardPill}>
                              <Text style={styles.defaultCardPillText}>{t('defaultBadge')}</Text>
                            </View>
                          ) : null}
                        </View>
                        <Text style={styles.langSub}>
                          {card.nickname} • {t('expShort')} {card.exp}
                        </Text>
                      </View>
                      <View style={styles.cardActionIcons}>
                        <Pressable
                          onPress={() => startEditCard(card)}
                          style={styles.cardIconCircle}
                          hitSlop={6}>
                          <Edit3 size={14} color={Colors.primary} />
                        </Pressable>
                        <Pressable
                          onPress={() => void handleRemoveCard(card.id)}
                          style={[styles.cardIconCircle, styles.cardDeleteCircle]}
                          hitSlop={6}>
                          <Trash2 size={14} color={Colors.danger} />
                        </Pressable>
                      </View>
                    </View>
                  ))}

                  {savedCards.length < 2 ? (
                    <Pressable
                      onPress={handleOpenAddCard}
                      style={({ pressed }) => [
                        styles.addCardBtn,
                        pressed && styles.addCardBtnPressed,
                      ]}>
                      <View style={styles.addCardPlusBadge}>
                        <Plus size={16} color={Colors.textInverse} strokeWidth={2.5} />
                      </View>
                      <View style={styles.addCardCopy}>
                        <Text style={styles.addCardBtnTitle}>{t('addNewCard')}</Text>
                        <Text style={styles.addCardBtnSub}>
                          {t('addNewCardSub')} ({savedCards.length}/2)
                        </Text>
                      </View>
                      <ChevronRight size={17} color={Colors.primary} />
                    </Pressable>
                  ) : (
                    <View style={styles.maxCardsBanner}>
                      <Text style={styles.maxCardsHint}>{t('maxCardsHint')}</Text>
                    </View>
                  )}

                  <Button
                    label={t('close')}
                    onPress={() => setCardsSheetOpen(false)}
                    style={styles.sheetCloseCta}
                  />
                </>
              ) : (
                <>
                  <View style={styles.lockedCardPreview}>
                    <View style={styles.cardIconBox}>
                      <CreditCard size={18} color={Colors.primary} strokeWidth={2} />
                    </View>
                    <View style={styles.cardMeta}>
                      <Text style={styles.langLabel}>
                        {cardBrand} •••• {editingCard?.last4}
                      </Text>
                      <Text style={styles.langSub}>{t('cardNumberLockedHint')}</Text>
                    </View>
                  </View>

                  <View style={styles.twoCol}>
                    <View style={styles.colHalf}>
                      <Input
                        label={t('expiryLabel')}
                        placeholder="08/28"
                        value={cardExpInput}
                        onChangeText={setCardExpInput}
                        maxLength={7}
                      />
                    </View>
                    <View style={styles.colHalf}>
                      <Input
                        label={t('nicknameLabel')}
                        placeholder={t('nicknamePlaceholder')}
                        value={cardNickInput}
                        onChangeText={setCardNickInput}
                      />
                    </View>
                  </View>

                  <View style={styles.twoColActions}>
                    <Button
                      label={t('cancel')}
                      variant="outline"
                      fullWidth={false}
                      style={styles.colCancel}
                      onPress={() => {
                        setCardMode('list');
                        setCardFormErr(null);
                      }}
                    />
                    <Button
                      label={t('saveChanges')}
                      loading={savingCard}
                      fullWidth={false}
                      style={styles.colSave}
                      onPress={() => void handleSaveCard()}
                    />
                  </View>
                </>
              )}
            </ScrollView>
          </BottomSheetModal>

          <LocationSheet
            visible={locationSheetOpen}
            onClose={() => setLocationSheetOpen(false)}
          />
        </>
      ) : null}

      <HelpModal visible={helpOpen} onClose={() => setHelpOpen(false)} />
    </>
  );
}

function ProfileMenuRow({ icon: Icon, label, onPress, disabled }: {
  icon: typeof Wrench; label: string; onPress: () => void; disabled?: boolean;
}) {
  return (
    <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress}
      style={({ pressed }) => [styles.menuRow, pressed && styles.menuRowPressed, disabled && styles.rowDisabled]}>
      <View style={styles.menuIconBox}><Icon size={18} color={Colors.primary} strokeWidth={1.9} /></View>
      <View style={styles.menuCopy}><Text style={styles.menuLabel}>{label}</Text></View>
      <ChevronRight size={17} color={Colors.textMuted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  content: {
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.md,
  },
  topHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.xl,
  },
  heading: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 28,
    color: Colors.textPrimary,
    letterSpacing: -0.7,
  },
  gearBtn: {
    width: 40,
    height: 40,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  identityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.lg,
    marginBottom: Spacing.xl,
  },
  avatarWrap: {
    position: 'relative',
  },
  avatarCircle: {
    width: 74,
    height: 74,
    borderRadius: 37,
    backgroundColor: Colors.surfaceTint,
    borderWidth: 1.5,
    borderColor: Colors.accentBorder,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarImg: {
    width: '100%',
    height: '100%',
  },
  avatarInitials: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 24,
    color: Colors.primary,
  },
  cameraDot: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: Colors.primaryBright,
    borderWidth: 2,
    borderColor: Colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  identityMeta: {
    flex: 1,
    gap: 2,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  name: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 20,
    lineHeight: 24,
    color: Colors.textPrimary,
    flexShrink: 1,
    includeFontPadding: false,
  },
  verifiedBadge: {
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
    flexShrink: 0,
  },
  contactLine: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.callout,
    color: Colors.textSecondary,
  },
  historyCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    padding: Spacing.lg,
    borderRadius: Radii.card,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
    backgroundColor: Colors.surfaceTint,
    marginBottom: Spacing.xxl,
  },
  historyIconBox: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: Colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  historyCopy: {
    flex: 1,
  },
  historyTitle: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: Typography.sizes.body,
    color: Colors.textPrimary,
  },
  historySub: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.caption,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  sectionEyebrow: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 11,
    letterSpacing: 0.9,
    color: Colors.textMuted,
    marginBottom: Spacing.sm,
    marginLeft: 2,
  },
  groupCard: {
    marginBottom: Spacing.xl,
    overflow: 'hidden',
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 60,
    paddingHorizontal: Spacing.lg,
    paddingVertical: 11,
    gap: Spacing.md,
  },
  menuRowPressed: {
    backgroundColor: Colors.surface,
  },
  menuIconBox: {
    width: 38,
    height: 38,
    borderRadius: 11,
    backgroundColor: Colors.surfaceTint,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  menuCopy: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  menuLabel: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: Typography.sizes.body,
    color: Colors.textPrimary,
  },
  menuSub: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.caption,
    color: Colors.textSecondary,
    lineHeight: 18,
  },
  divider: {
    height: 1,
    backgroundColor: Colors.border,
    marginHorizontal: Spacing.lg,
  },
  errorBannerWrap: {
    marginBottom: Spacing.md,
  },
  workerStatus: { gap: Spacing.sm, marginBottom: Spacing.xl },
  verificationCard: {
    borderRadius: 20,
    borderWidth: 1.25,
    padding: Spacing.lg,
    gap: Spacing.md,
    marginBottom: Spacing.xl,
  },
  verificationCardPending: {
    backgroundColor: Colors.warningBg,
    borderColor: Colors.warningBorder,
  },
  verificationCardRejected: {
    backgroundColor: Colors.dangerBg,
    borderColor: Colors.errorBorder,
  },
  verificationCardNeutral: {
    backgroundColor: Colors.surfaceTint,
    borderColor: Colors.accentBorder,
  },
  verificationTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  verificationIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1.5,
    backgroundColor: Colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  verificationIconPending: {
    borderColor: Colors.warningBorder,
  },
  verificationIconRejected: {
    borderColor: Colors.errorBorder,
  },
  verificationCopy: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  verificationPillRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  verificationPill: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: Radii.pill,
    borderWidth: 1,
    backgroundColor: Colors.background,
  },
  verificationPillPending: {
    borderColor: Colors.warningBorder,
  },
  verificationPillRejected: {
    borderColor: Colors.errorBorder,
  },
  verificationPillText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 10.5,
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  verificationPillTextPending: {
    color: Colors.amber,
  },
  verificationPillTextRejected: {
    color: Colors.danger,
  },
  verificationTitle: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.h3,
    color: Colors.textPrimary,
  },
  verificationBody: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.callout,
    lineHeight: 20,
    color: Colors.textSecondary,
  },
  adminNoteBox: {
    padding: Spacing.md,
    borderRadius: 14,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.warningBorder,
    gap: 6,
  },
  adminNoteBoxHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  adminNoteBoxTitle: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: Typography.sizes.caption,
    color: Colors.textPrimary,
  },
  adminNoteBoxText: {
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: Typography.sizes.callout,
    lineHeight: 19,
    color: Colors.textPrimary,
  },
  verificationActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  verificationPrimaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: Spacing.lg,
    paddingVertical: 11,
    borderRadius: Radii.pill,
    backgroundColor: Colors.primaryBright,
  },
  verificationPrimaryBtnText: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.textInverse,
  },
  verificationGhostBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.lg,
    paddingVertical: 11,
    borderRadius: Radii.pill,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  verificationGhostBtnText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
  },
  rowDisabled: { opacity: 0.55 },
  logoutBtn: {
    borderColor: Colors.errorBorder,
    marginBottom: Spacing.lg,
  },
  versionText: {
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: 11,
    letterSpacing: 1,
    color: Colors.textMuted,
    textAlign: 'center',
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.lg,
    paddingBottom: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  sheetTitle: {
    flex: 1,
    marginRight: Spacing.sm,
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
  },
  sheetBody: {
    padding: Spacing.xl,
    gap: Spacing.md,
  },
  langCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: Spacing.lg,
    borderRadius: Radii.card,
    borderWidth: 1.25,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    gap: Spacing.md,
  },
  langCardActive: {
    borderColor: Colors.primaryBright,
    backgroundColor: Colors.surfaceTint,
  },
  langCopy: {
    flex: 1,
    minWidth: 0,
  },
  savedCardRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: Spacing.lg,
    borderRadius: Radii.card,
    borderWidth: 1.25,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    gap: Spacing.md,
  },
  cardIconBox: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: Colors.surfaceTint,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardMeta: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  cardTitleLine: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  defaultCardPill: {
    flexShrink: 0,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: Radii.pill,
    backgroundColor: Colors.surfaceTint,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
  },
  defaultCardPillText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 10,
    color: Colors.primary,
  },
  cardActionIcons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 0,
  },
  cardIconCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
    backgroundColor: Colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardDeleteCircle: {
    borderColor: Colors.errorBorder,
  },
  addCardBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingHorizontal: Spacing.lg,
    paddingVertical: 14,
    borderRadius: Radii.card,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
    backgroundColor: Colors.surfaceTint,
  },
  addCardBtnPressed: {
    backgroundColor: '#DBEAFE',
  },
  addCardPlusBadge: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: Colors.primaryBright,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addCardCopy: {
    flex: 1,
    minWidth: 0,
  },
  addCardBtnTitle: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: Typography.sizes.body,
    color: Colors.primary,
  },
  addCardBtnSub: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.caption,
    color: Colors.textSecondary,
    marginTop: 1,
  },
  maxCardsBanner: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: Radii.input,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  maxCardsHint: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.caption,
    color: Colors.textSecondary,
    textAlign: 'center',
  },
  sheetCloseCta: {
    marginTop: Spacing.xs,
  },
  lockedCardPreview: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    padding: Spacing.md,
    borderRadius: Radii.card,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  twoCol: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.md,
  },
  colHalf: {
    flex: 1,
    minWidth: 0,
  },
  twoColActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    marginTop: Spacing.xs,
  },
  colCancel: {
    flex: 1,
    minHeight: 52,
    height: undefined,
    paddingVertical: 12,
  },
  colSave: {
    flex: 1.35,
    minHeight: 52,
    height: undefined,
    paddingVertical: 12,
  },
  langLabel: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: Typography.sizes.body,
    color: Colors.textPrimary,
    flexShrink: 1,
  },
  langSub: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.caption,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  radio: {
    width: 22,
    height: 22,
    borderRadius: 11,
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
});
