import React, { useMemo, useRef, useState } from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import Animated, { FadeInDown } from 'react-native-reanimated';
import {
  ArrowLeft,
  CheckCircle2,
  CreditCard,
  KeyRound,
  Lock,
  ShieldCheck,
  Tag,
  User as UserIcon,
  X,
} from 'lucide-react-native';
import { BottomSheetModal } from '@/components/ui/BottomSheetModal';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { StatusBanner } from '@/components/ui/StatusBanner';
import { Colors, Radii, Spacing, Typography } from '@/constants/theme';
import { useAppState } from '@/context/AppStateContext';
import { useLanguage } from '@/context/LanguageContext';
import { sanitizeTextInput } from '@/utils/validation';

function formatCardNumberDisplay(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 16);
  const groups = digits.match(/.{1,4}/g);
  return groups ? groups.join(' ') : '';
}

function formatExpiryInput(raw: string, prev: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 4);
  if (digits.length === 0) return '';
  if (digits.length <= 2) {
    // Allow user to backspace cleanly past the slash
    if (prev.length === 3 && raw.length === 2) {
      return digits.slice(0, 1);
    }
    return digits;
  }
  return `${digits.slice(0, 2)}/${digits.slice(2)}`;
}

function detectCardBrand(digits: string): 'Visa' | 'Mastercard' {
  if (/^(5[1-5]|2[2-7])/.test(digits)) {
    return 'Mastercard';
  }
  return 'Visa';
}

function buildPreviewNumber(digits: string): string {
  const padded = digits.padEnd(16, '•');
  return `${padded.slice(0, 4)}  ${padded.slice(4, 8)}  ${padded.slice(8, 12)}  ${padded.slice(12, 16)}`;
}

export default function AddCardScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { t } = useLanguage();
  const { savedCards, addCard } = useAppState();

  const cardNumRef = useRef<TextInput>(null);
  const expiryRef = useRef<TextInput>(null);
  const cvcRef = useRef<TextInput>(null);
  const nicknameRef = useRef<TextInput>(null);

  const [cardholderName, setCardholderName] = useState('');
  const [cardNumber, setCardNumber] = useState('');
  const [expiry, setExpiry] = useState('');
  const [cvc, setCvc] = useState('');
  const [nickname, setNickname] = useState('');
  const [isDefault, setIsDefault] = useState(true);

  const [nameError, setNameError] = useState<string | null>(null);
  const [numberError, setNumberError] = useState<string | null>(null);
  const [expiryError, setExpiryError] = useState<string | null>(null);
  const [cvcError, setCvcError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [securitySheetOpen, setSecuritySheetOpen] = useState(false);

  const rawDigits = useMemo(() => cardNumber.replace(/\D/g, ''), [cardNumber]);
  const inferredBrand = useMemo(() => detectCardBrand(rawDigits), [rawDigits]);
  const previewNumber = useMemo(() => buildPreviewNumber(rawDigits), [rawDigits]);
  const isAtCardLimit = savedCards.length >= 2;

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)/profile');
    }
  };

  const validateExpiry = (val: string): string | null => {
    const clean = val.trim();
    const match = /^(\d{2})\/(\d{2})$/.exec(clean);
    if (!match) {
      return t('errExpiryShort');
    }
    const month = Number(match[1]);
    const year = 2000 + Number(match[2]);
    if (month < 1 || month > 12) {
      return t('errExpiryMonthShort');
    }
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth() + 1;
    if (year < currentYear || (year === currentYear && month < currentMonth)) {
      return t('errCardExpired');
    }
    return null;
  };

  const handleSave = async () => {
    if (saving) return;
    if (isAtCardLimit) {
      setFormError(t('maxCardsWarning'));
      return;
    }

    const cleanName = sanitizeTextInput(cardholderName);
    const cleanCvc = cvc.replace(/\D/g, '');
    const cleanNick = sanitizeTextInput(nickname) || cleanName.split(/\s+/)[0] || 'Personal';

    const nextNameErr = cleanName.length < 2 ? t('errCardholderName') : null;
    const nextNumberErr =
      rawDigits.length < 13 || rawDigits.length > 16 ? t('errCardNumber') : null;
    const nextExpiryErr = validateExpiry(expiry);
    const nextCvcErr = cleanCvc.length < 3 || cleanCvc.length > 4 ? t('errCvc') : null;

    setNameError(nextNameErr);
    setNumberError(nextNumberErr);
    setExpiryError(nextExpiryErr);
    setCvcError(nextCvcErr);
    setFormError(null);

    if (nextNameErr || nextNumberErr || nextExpiryErr || nextCvcErr) {
      return;
    }

    Keyboard.dismiss();
    setSaving(true);
    try {
      await addCard({
        brand: inferredBrand,
        last4: rawDigits.slice(-4),
        exp: expiry.trim(),
        nickname: cleanNick,
        isDefault: savedCards.length === 0 ? true : isDefault,
      });
      handleBack();
    } catch (err) {
      setFormError(
        err instanceof Error && err.message ? err.message : t('errSaveCard')
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.root}>
      {/* Clean Header */}
      <View style={[styles.headerBar, { paddingTop: insets.top + Spacing.sm }]}>
        <Pressable
          onPress={handleBack}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={t('back')}
          style={({ pressed }) => [styles.backBtn, pressed && styles.backBtnPressed]}>
          <ArrowLeft size={20} color={Colors.textPrimary} strokeWidth={2} />
        </Pressable>
        <Text style={styles.headerTitle}>{t('addPaymentCardTitle')}</Text>
        <Pressable
          onPress={() => setSecuritySheetOpen(true)}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Card security and encryption details"
          style={({ pressed }) => [styles.headerBadge, pressed && { opacity: 0.78 }]}>
          <Lock size={17} color={Colors.primaryBright} strokeWidth={2} />
        </Pressable>
      </View>

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          style={styles.flex}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: Math.max(32, insets.bottom + 24) },
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>
          {/* Live Card Preview */}
          <Animated.View
            entering={FadeInDown.duration(220)}
            style={[
              styles.previewWrap,
              inferredBrand === 'Mastercard' ? styles.previewWrapMc : styles.previewWrapVisa,
            ]}>
            <View
              pointerEvents="none"
              style={[
                styles.cardBgAccent,
                inferredBrand === 'Mastercard' ? styles.cardBgAccentMc : styles.cardBgAccentVisa,
              ]}
            />
            <View pointerEvents="none" style={styles.cardOrbTopRight} />
            <View pointerEvents="none" style={styles.cardOrbBottomLeft} />

            <View style={styles.cardTopRow}>
              <View style={styles.chipBox}>
                <View style={styles.chipLineH} />
                <View style={styles.chipInner} />
              </View>
              <View style={styles.cardTopRight}>
                {(savedCards.length === 0 || isDefault) && (
                  <View style={styles.previewDefaultPill}>
                    <Text style={styles.previewDefaultText}>{t('defaultUpper')}</Text>
                  </View>
                )}
                {inferredBrand === 'Mastercard' ? (
                  <View style={styles.mcCircles}>
                    <View style={[styles.mcDot, { backgroundColor: '#EB001B' }]} />
                    <View style={[styles.mcDot, { backgroundColor: '#F79E1B', marginLeft: -8 }]} />
                  </View>
                ) : (
                  <Text style={styles.previewBrand}>VISA</Text>
                )}
              </View>
            </View>

            <View style={styles.cardNumberWrap}>
              <Text style={styles.previewNumber} numberOfLines={1} adjustsFontSizeToFit>
                {previewNumber}
              </Text>
            </View>

            <View style={styles.cardBottomRow}>
              <View style={styles.cardHolderCol}>
                <Text style={styles.previewLabel}>{t('cardholderUpper')}</Text>
                <Text numberOfLines={1} style={styles.previewValue}>
                  {cardholderName.trim() ? cardholderName.trim().toUpperCase() : t('yourNameUpper')}
                </Text>
              </View>
              <View style={styles.cardExpiryCol}>
                <Text style={styles.previewLabel}>{t('expiresUpper')}</Text>
                <Text style={styles.previewValue}>{expiry || 'MM/YY'}</Text>
              </View>
            </View>
          </Animated.View>

          {isAtCardLimit ? (
            <View style={styles.bannerWrap}>
              <StatusBanner message={t('maxCardsWarning')} tone="warning" />
            </View>
          ) : formError ? (
            <View style={styles.bannerWrap}>
              <StatusBanner message={formError} tone="error" />
            </View>
          ) : null}

          {/* Card Form */}
          <Animated.View entering={FadeInDown.delay(60).duration(220)}>
            <Card surface="primary" radius="lg" padding="lg" style={styles.formCard}>
              <View style={styles.fieldsStack}>
                <Input
                  label={t('cardholderNameLabel')}
                  placeholder={t('fullNamePlaceholder')}
                  value={cardholderName}
                  onChangeText={(txt) => {
                    setCardholderName(txt);
                    if (nameError) setNameError(null);
                    if (formError) setFormError(null);
                  }}
                  error={nameError}
                  autoCapitalize="words"
                  autoComplete="name"
                  returnKeyType="next"
                  onSubmitEditing={() => cardNumRef.current?.focus()}
                  leftAdornment={<UserIcon size={18} color={Colors.textSecondary} strokeWidth={1.9} />}
                />

                <Input
                  ref={cardNumRef}
                  label={t('cardNumberLabel')}
                  placeholder="4532 8890 1234 5678"
                  value={cardNumber}
                  onChangeText={(txt) => {
                    setCardNumber(formatCardNumberDisplay(txt));
                    if (numberError) setNumberError(null);
                    if (formError) setFormError(null);
                  }}
                  error={numberError}
                  keyboardType="number-pad"
                  maxLength={19}
                  returnKeyType="next"
                  onSubmitEditing={() => expiryRef.current?.focus()}
                  leftAdornment={
                    <CreditCard size={18} color={Colors.textSecondary} strokeWidth={1.9} />
                  }
                  rightAdornment={
                    rawDigits.length > 0 ? (
                      <View style={styles.brandChip}>
                        <Text style={styles.brandChipText}>{inferredBrand}</Text>
                      </View>
                    ) : null
                  }
                />

                <View style={styles.twoCol}>
                  <View style={styles.colHalf}>
                    <Input
                      ref={expiryRef}
                      label={t('expiryLabel')}
                      placeholder="08/28"
                      value={expiry}
                      onChangeText={(txt) => {
                        setExpiry(formatExpiryInput(txt, expiry));
                        if (expiryError) setExpiryError(null);
                        if (formError) setFormError(null);
                      }}
                      error={expiryError}
                      keyboardType="number-pad"
                      maxLength={5}
                      returnKeyType="next"
                      onSubmitEditing={() => cvcRef.current?.focus()}
                    />
                  </View>
                  <View style={styles.colHalf}>
                    <Input
                      ref={cvcRef}
                      label={t('cvcLabel')}
                      placeholder="123"
                      value={cvc}
                      onChangeText={(txt) => {
                        setCvc(txt.replace(/\D/g, '').slice(0, 4));
                        if (cvcError) setCvcError(null);
                        if (formError) setFormError(null);
                      }}
                      error={cvcError}
                      keyboardType="number-pad"
                      secureTextEntry
                      maxLength={4}
                      returnKeyType="next"
                      onSubmitEditing={() => nicknameRef.current?.focus()}
                    />
                  </View>
                </View>

                <Input
                  ref={nicknameRef}
                  label={t('cardNicknameOptionalLabel')}
                  placeholder={t('cardNicknamePlaceholder')}
                  value={nickname}
                  onChangeText={setNickname}
                  autoCapitalize="words"
                  returnKeyType="done"
                  onSubmitEditing={() => void handleSave()}
                  leftAdornment={<Tag size={17} color={Colors.textSecondary} strokeWidth={1.9} />}
                />

                <View style={styles.defaultToggleRow}>
                  <View style={styles.defaultToggleCopy}>
                    <Text style={styles.defaultToggleTitle}>{t('setAsDefaultCard')}</Text>
                    <Text style={styles.defaultToggleSub}>
                      {savedCards.length === 0
                        ? t('firstCardDefaultSub')
                        : t('useCardFirstSub')}
                    </Text>
                  </View>
                  <Switch
                    value={savedCards.length === 0 ? true : isDefault}
                    disabled={savedCards.length === 0}
                    onValueChange={setIsDefault}
                    trackColor={{ false: Colors.border, true: Colors.primaryBright }}
                    thumbColor={Colors.background}
                  />
                </View>
              </View>
            </Card>
          </Animated.View>

          <Pressable
            onPress={() => setSecuritySheetOpen(true)}
            style={({ pressed }) => [styles.securityNoteRow, pressed && { opacity: 0.78 }]}>
            <ShieldCheck size={16} color={Colors.success} strokeWidth={2.2} />
            <Text style={styles.securityNoteText}>{t('cardSecurityNote')}</Text>
          </Pressable>

          <Button
            label={t('saveCardBtn')}
            loading={saving}
            disabled={isAtCardLimit}
            onPress={() => void handleSave()}
            style={styles.saveBtn}
          />
        </ScrollView>
      </KeyboardAvoidingView>

      <BottomSheetModal
        visible={securitySheetOpen}
        onClose={() => setSecuritySheetOpen(false)}>
        <View style={styles.sheetHeader}>
          <View style={styles.sheetTitleRow}>
            <View style={styles.sheetLockBadge}>
              <ShieldCheck size={18} color={Colors.success} strokeWidth={2.2} />
            </View>
            <Text style={styles.sheetTitle}>Bank-Grade Encryption</Text>
          </View>
          <Pressable
            onPress={() => setSecuritySheetOpen(false)}
            hitSlop={8}
            style={styles.sheetCloseBtn}>
            <X size={18} color={Colors.textPrimary} />
          </Pressable>
        </View>

        <View style={styles.sheetBody}>
          <View style={styles.secFeatureRow}>
            <View style={styles.secFeatureIcon}>
              <Lock size={17} color={Colors.primaryBright} />
            </View>
            <View style={styles.secFeatureCopy}>
              <Text style={styles.secFeatureTitle}>256-Bit TLS & AES-256 Encryption</Text>
              <Text style={styles.secFeatureSub}>
                Your card details are encrypted in transit and tokenized before storage.
              </Text>
            </View>
          </View>

          <View style={styles.secFeatureRow}>
            <View style={styles.secFeatureIcon}>
              <KeyRound size={17} color={Colors.primaryBright} />
            </View>
            <View style={styles.secFeatureCopy}>
              <Text style={styles.secFeatureTitle}>CVV Never Stored</Text>
              <Text style={styles.secFeatureSub}>
                We never store your 3- or 4-digit security code on your device or our servers.
              </Text>
            </View>
          </View>

          <View style={styles.secFeatureRow}>
            <View style={styles.secFeatureIcon}>
              <CheckCircle2 size={17} color={Colors.success} />
            </View>
            <View style={styles.secFeatureCopy}>
              <Text style={styles.secFeatureTitle}>PCI-DSS Level 1 Compliant</Text>
              <Text style={styles.secFeatureSub}>
                Only the last 4 digits and expiry are kept for quick checkout. Remove anytime.
              </Text>
            </View>
          </View>

          <Button
            label="Got it"
            onPress={() => setSecuritySheetOpen(false)}
            style={styles.sheetDoneBtn}
          />
        </View>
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
  headerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.xl,
    paddingBottom: Spacing.md,
    backgroundColor: Colors.background,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backBtnPressed: {
    backgroundColor: Colors.surfaceMuted,
  },
  headerTitle: {
    flex: 1,
    textAlign: 'center',
    paddingHorizontal: Spacing.sm,
    fontFamily: Typography.fonts.headingBold,
    fontSize: 18,
    color: Colors.textPrimary,
    letterSpacing: -0.3,
  },
  headerBadge: {
    width: 40,
    height: 40,
    borderRadius: Radii.pill,
    backgroundColor: Colors.surfaceTint,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: {
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.xl,
  },
  previewWrap: {
    minHeight: 204,
    borderRadius: 20,
    padding: 22,
    justifyContent: 'space-between',
    overflow: 'hidden',
    marginBottom: Spacing.xl,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
    shadowColor: '#0B1324',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.14,
    shadowRadius: 12,
    elevation: 3,
  },
  previewWrapVisa: {
    backgroundColor: '#1E40AF',
  },
  previewWrapMc: {
    backgroundColor: '#0F172A',
  },
  cardBgAccent: {
    position: 'absolute',
    top: -40,
    right: -40,
    width: '72%',
    height: '130%',
    borderRadius: 999,
  },
  cardBgAccentVisa: {
    backgroundColor: '#2563EB',
    opacity: 0.72,
  },
  cardBgAccentMc: {
    backgroundColor: '#1E293B',
    opacity: 0.85,
  },
  cardOrbTopRight: {
    position: 'absolute',
    top: -54,
    right: -36,
    width: 176,
    height: 176,
    borderRadius: 88,
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  cardOrbBottomLeft: {
    position: 'absolute',
    bottom: -56,
    left: -28,
    width: 136,
    height: 136,
    borderRadius: 68,
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  chipBox: {
    width: 44,
    height: 30,
    borderRadius: 7,
    backgroundColor: 'rgba(253, 224, 71, 0.25)',
    borderWidth: 1,
    borderColor: 'rgba(253, 224, 71, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
    overflow: 'hidden',
  },
  chipLineH: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: 1,
    backgroundColor: 'rgba(253, 224, 71, 0.38)',
  },
  chipInner: {
    width: 22,
    height: 16,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: 'rgba(253, 224, 71, 0.55)',
  },
  cardTopRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  mcCircles: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  mcDot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    opacity: 0.92,
  },
  previewDefaultPill: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: Radii.pill,
    backgroundColor: 'rgba(255,255,255,0.18)',
  },
  previewDefaultText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 10,
    letterSpacing: 0.7,
    color: Colors.textInverse,
  },
  previewBrand: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 18,
    fontStyle: 'italic',
    letterSpacing: 1.2,
    color: Colors.textInverse,
  },
  cardNumberWrap: {
    paddingVertical: Spacing.md,
  },
  previewNumber: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: 19,
    letterSpacing: 1.6,
    color: Colors.textInverse,
    fontVariant: ['tabular-nums'],
  },
  cardBottomRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: Spacing.lg,
  },
  cardHolderCol: {
    flex: 1,
    minWidth: 0,
  },
  cardExpiryCol: {
    alignItems: 'flex-end',
    minWidth: 64,
  },
  previewLabel: {
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: 10,
    letterSpacing: 0.9,
    color: 'rgba(255,255,255,0.72)',
    marginBottom: 2,
  },
  previewValue: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: 14,
    color: Colors.textInverse,
    letterSpacing: 0.5,
  },
  bannerWrap: {
    marginBottom: Spacing.lg,
  },
  formCard: {
    marginBottom: Spacing.lg,
  },
  fieldsStack: {
    gap: Spacing.lg,
  },
  brandChip: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: Radii.pill,
    backgroundColor: Colors.surfaceTint,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
  },
  brandChipText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 11,
    color: Colors.primary,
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
  defaultToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.md,
    paddingTop: Spacing.xs,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  defaultToggleCopy: {
    flex: 1,
    minWidth: 0,
  },
  defaultToggleTitle: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: Typography.sizes.body,
    color: Colors.textPrimary,
  },
  defaultToggleSub: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.caption,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  securityNoteRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    marginBottom: Spacing.lg,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: Radii.pill,
    backgroundColor: Colors.successBg,
    borderWidth: 1,
    borderColor: Colors.successBorder,
    alignSelf: 'center',
  },
  securityNoteText: {
    flexShrink: 1,
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.caption,
    color: Colors.success,
    textAlign: 'center',
  },
  saveBtn: {
    marginBottom: Spacing.sm,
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
  sheetTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  sheetLockBadge: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: Colors.successBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetTitle: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.h3,
    color: Colors.textPrimary,
  },
  sheetCloseBtn: {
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
    gap: Spacing.lg,
  },
  secFeatureRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.md,
  },
  secFeatureIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: Colors.surfaceTint,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secFeatureCopy: {
    flex: 1,
    gap: 2,
  },
  secFeatureTitle: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: Typography.sizes.body,
    color: Colors.textPrimary,
  },
  secFeatureSub: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.caption,
    color: Colors.textSecondary,
    lineHeight: 19,
  },
  sheetDoneBtn: {
    marginTop: Spacing.xs,
  },
});
