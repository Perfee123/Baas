import React, { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import Animated, {
  FadeIn,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { Check, User, Wrench } from 'lucide-react-native';
import { AuthScaffold } from '@/components/auth/AuthScaffold';
import { Button } from '@/components/ui/Button';
import { StatusBanner } from '@/components/ui/StatusBanner';
import { Colors, Radii, Spacing, Typography } from '@/constants/theme';
import type { TranslationKey } from '@/constants/translations';
import { useAuth, type BaasRole } from '@/context/AuthContext';
import { useLanguage } from '@/context/LanguageContext';
import { formatClerkError } from '@/utils/clerkErrors';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

interface RoleOption {
  role: BaasRole;
  titleKey: TranslationKey;
  subtitleKey: TranslationKey;
  badgeKey: TranslationKey;
  disabled?: boolean;
  Icon: typeof User;
}

const ROLE_OPTIONS: RoleOption[] = [
  {
    role: 'customer',
    titleKey: 'roleNeedProTitle',
    subtitleKey: 'roleNeedProSub',
    badgeKey: 'roleCustomer',
    Icon: User,
  },
  {
    role: 'worker',
    titleKey: 'roleSkilledProTitle',
    subtitleKey: 'roleSkilledProSub',
    badgeKey: 'roleUnderMaintenance',
    disabled: true,
    Icon: Wrench,
  },
];

function RoleCard({
  option,
  selected,
  index,
  onSelect,
}: {
  option: RoleOption;
  selected: boolean;
  index: number;
  onSelect: () => void;
}) {
  const { t } = useLanguage();
  const scale = useSharedValue(1);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const { Icon, disabled } = option;

  return (
    <Animated.View entering={FadeIn.delay(index * 50).duration(160)}>
      <AnimatedPressable
        disabled={disabled}
        onPress={() => {
          if (disabled) return;
          if (Platform.OS !== 'web') {
            void Haptics.selectionAsync();
          }
          onSelect();
        }}
        onPressIn={() => {
          if (disabled) return;
          scale.value = withTiming(0.985, { duration: 100 });
        }}
        onPressOut={() => {
          if (disabled) return;
          scale.value = withTiming(1, { duration: 120 });
        }}
        accessibilityRole="radio"
        accessibilityState={{ selected, disabled: Boolean(disabled) }}
        style={[
          styles.roleCard,
          selected && !disabled && styles.roleCardSelected,
          disabled && styles.roleCardDisabled,
          animatedStyle,
        ]}>
        <View style={styles.cardTopRow}>
          <View style={[styles.iconBox, selected && !disabled && styles.iconBoxSelected]}>
            <Icon
              size={22}
              color={
                disabled
                  ? Colors.textTertiary
                  : selected
                    ? Colors.textInverse
                    : Colors.textPrimary
              }
              strokeWidth={2}
            />
          </View>

          <View style={styles.cardTopRight}>
            <View
              style={[
                styles.badgePill,
                selected && !disabled && styles.badgePillSelected,
                disabled && styles.badgePillMaintenance,
              ]}>
              <Text
                style={[
                  styles.badgeText,
                  selected && !disabled && styles.badgeTextSelected,
                  disabled && styles.badgeTextMaintenance,
                ]}>
                {t(option.badgeKey)}
              </Text>
            </View>

            {!disabled ? (
              <View style={[styles.radioCircle, selected && styles.radioCircleSelected]}>
                {selected ? <Check size={13} color={Colors.textInverse} strokeWidth={3} /> : null}
              </View>
            ) : null}
          </View>
        </View>

        <Text style={[styles.cardTitle, disabled && styles.cardTitleDisabled]}>
          {t(option.titleKey)}
        </Text>
        <Text style={styles.cardSubtitle}>{t(option.subtitleKey)}</Text>
      </AnimatedPressable>
    </Animated.View>
  );
}

export default function ChooseRoleScreen() {
  const router = useRouter();
  const { t } = useLanguage();
  const { setRole, signOut } = useAuth();

  const [selectedRole, setSelectedRole] = useState<BaasRole>('customer');
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleBack = async () => {
    if (router.canGoBack()) {
      router.back();
      return;
    }
    await signOut();
    router.replace('/(auth)/login');
  };

  const handleContinue = async () => {
    setErrorMessage(null);
    setSaving(true);
    try {
      await setRole(selectedRole);
      router.replace('/(auth)/about-you');
    } catch (err) {
      setErrorMessage(formatClerkError(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <AuthScaffold
      showBack
      showHeaderPattern
      onBack={handleBack}
      header={
        <View style={styles.header}>
          <Text style={styles.eyebrow}>{t('step1Of2')}</Text>
          <Text style={styles.heading}>{t('howWillYouUse')}</Text>
          <Text style={styles.subheading}>{t('chooseRoleSub')}</Text>
        </View>
      }>
      <View style={styles.cardsStack}>
        {ROLE_OPTIONS.map((option, index) => (
          <RoleCard
            key={option.role}
            option={option}
            index={index}
            selected={selectedRole === option.role}
            onSelect={() => setSelectedRole(option.role)}
          />
        ))}
      </View>

      <View style={styles.actionWrap}>
        {errorMessage ? (
          <View style={styles.bannerWrap}>
            <StatusBanner message={errorMessage} tone="error" />
          </View>
        ) : null}
        <Button
          label={t('continue')}
          onPress={handleContinue}
          loading={saving}
        />
      </View>
    </AuthScaffold>
  );
}

const styles = StyleSheet.create({
  header: {
    width: '100%',
    alignItems: 'flex-start',
    paddingTop: Spacing.lg,
  },
  eyebrow: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 11,
    letterSpacing: 1,
    color: Colors.textSecondary,
    marginBottom: Spacing.xs,
  },
  heading: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 28,
    color: Colors.textPrimary,
    letterSpacing: -0.7,
  },
  subheading: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.body,
    color: Colors.textSecondary,
    lineHeight: 22,
    marginTop: Spacing.xs,
  },
  bannerWrap: {
    marginBottom: Spacing.lg,
  },
  cardsStack: {
    gap: Spacing.lg,
  },
  roleCard: {
    borderRadius: Radii.cardLg,
    borderWidth: 1.5,
    borderColor: Colors.border,
    backgroundColor: Colors.surfaceSecondary,
    padding: Spacing.xl,
  },
  roleCardSelected: {
    borderColor: Colors.accent,
    backgroundColor: Colors.background,
  },
  roleCardDisabled: {
    opacity: 0.72,
    backgroundColor: Colors.surfaceSecondary,
    borderColor: Colors.border,
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.lg,
  },
  iconBox: {
    width: 48,
    height: 48,
    borderRadius: Radii.card,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBoxSelected: {
    backgroundColor: Colors.accent,
    borderColor: Colors.accentPressed,
  },
  cardTopRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  badgePill: {
    paddingHorizontal: Spacing.md,
    paddingVertical: 4,
    borderRadius: Radii.pill,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  badgePillSelected: {
    backgroundColor: Colors.accentSoft,
    borderColor: Colors.accentBorder,
  },
  badgePillMaintenance: {
    backgroundColor: '#FEF3C7',
    borderColor: '#FDE68A',
  },
  badgeText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.micro,
    color: Colors.textSecondary,
  },
  badgeTextSelected: {
    color: Colors.textPrimary,
  },
  badgeTextMaintenance: {
    color: Colors.warning,
  },
  radioCircle: {
    width: 24,
    height: 24,
    borderRadius: Radii.pill,
    borderWidth: 1.5,
    borderColor: Colors.border,
    backgroundColor: Colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioCircleSelected: {
    borderColor: Colors.accent,
    backgroundColor: Colors.accent,
  },
  cardTitle: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.h2,
    color: Colors.textPrimary,
    letterSpacing: -0.3,
  },
  cardTitleDisabled: {
    color: Colors.textSecondary,
  },
  cardSubtitle: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.callout,
    color: Colors.textSecondary,
    lineHeight: 20,
    marginTop: 6,
  },
  actionWrap: {
    marginTop: Spacing.xxl,
  },
});
