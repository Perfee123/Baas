import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Image,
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
import {
  BadgeCheck,
  Bell,
  Camera,
  ChevronRight,
  CreditCard,
  FileText,
  Globe,
  HelpCircle,
  History,
  LogOut,
  MapPin,
  Settings,
  User as UserIcon,
} from 'lucide-react-native';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { TermsModal } from '@/components/ui/TermsModal';
import { Colors, Radii, Spacing, Typography } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';

export default function ProfileScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user, profile, signOut } = useAuth();

  const [signingOut, setSigningOut] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [notificationsEnabled, setNotificationsEnabled] = useState(true);
  const [paymentMethod, setPaymentMethod] = useState<'Cash' | 'Card'>('Cash');
  const [language, setLanguage] = useState<'English' | 'සිංහල' | 'தமிழ்'>('English');
  const [legalOpen, setLegalOpen] = useState(false);

  useEffect(() => {
    setAvatarFailed(false);
  }, [profile?.avatarUrl]);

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

  const handleCyclePayment = () => {
    setPaymentMethod((prev) => (prev === 'Cash' ? 'Card' : 'Cash'));
  };

  const handleCycleLanguage = () => {
    setLanguage((prev) =>
      prev === 'English' ? 'සිංහල' : prev === 'සිංහල' ? 'தமிழ்' : 'English'
    );
  };

  const handleHelp = () => {
    Alert.alert(
      'බාස් Help & Support',
      'Need help with a booking or worker? Contact support@baas.lk or reach our Colombo desk daily 8 AM – 8 PM.'
    );
  };

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await signOut();
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <>
      <View style={[styles.safeArea, { paddingTop: insets.top }]}>
        <ScrollView
          contentContainerStyle={[
            styles.content,
            { paddingBottom: insets.bottom + 110 },
          ]}
          showsVerticalScrollIndicator={false}>
          <View style={styles.topHeader}>
            <Text style={styles.heading}>Profile</Text>
            <Pressable
              onPress={() => router.push('/(auth)/about-you')}
              style={styles.gearBtn}
              hitSlop={8}>
              <Settings size={19} color={Colors.textPrimary} strokeWidth={2} />
            </Pressable>
          </View>

          {/* Identity Header */}
          <View style={styles.identityRow}>
            <Pressable
              onPress={() => router.push('/(auth)/about-you')}
              style={styles.avatarWrap}>
              <View style={styles.avatarCircle}>
                {showAvatar && profile?.avatarUrl ? (
                  <Image
                    source={{ uri: profile.avatarUrl }}
                    style={styles.avatarImg}
                    resizeMode="cover"
                    onError={() => setAvatarFailed(true)}
                  />
                ) : initials ? (
                  <Text style={styles.avatarInitials}>{initials}</Text>
                ) : (
                  <UserIcon size={30} color={Colors.accent} strokeWidth={1.9} />
                )}
              </View>
              <View style={styles.cameraDot}>
                <Camera size={12} color={Colors.textInverse} strokeWidth={2.2} />
              </View>
            </Pressable>

            <View style={styles.identityMeta}>
              <View style={styles.nameRow}>
                <Text numberOfLines={1} style={styles.name}>
                  {profile?.fullName ?? 'බාස් Member'}
                </Text>
                <BadgeCheck size={17} color={Colors.success} strokeWidth={2.2} />
              </View>
              <Text style={styles.contactLine}>{profile?.phone ?? '+94 —'}</Text>
              <Text numberOfLines={1} style={styles.contactLine}>
                {emailDisplay}
              </Text>
            </View>
          </View>

          {/* Booking History Quick Card */}
          <Pressable
            onPress={() => router.push('/(tabs)/bookings')}
            style={styles.historyCard}>
            <View style={styles.historyIconBox}>
              <History size={20} color={Colors.textPrimary} strokeWidth={2} />
            </View>
            <View style={styles.historyCopy}>
              <Text style={styles.historyTitle}>Booking History</Text>
              <Text style={styles.historySub}>View past jobs and invoices</Text>
            </View>
            <ChevronRight size={18} color={Colors.textSecondary} />
          </Pressable>

          {/* Account Settings */}
          <Text style={styles.sectionEyebrow}>ACCOUNT SETTINGS</Text>
          <Card surface="primary" radius="lg" padding="none" style={styles.groupCard}>
            <Pressable onPress={handleCyclePayment} style={styles.menuRow}>
              <View style={styles.menuLeft}>
                <CreditCard size={18} color={Colors.textSecondary} strokeWidth={1.9} />
                <Text style={styles.menuLabel}>Payment Methods</Text>
              </View>
              <View style={styles.menuRight}>
                <Text style={styles.menuValue}>{paymentMethod}</Text>
                <ChevronRight size={17} color={Colors.textTertiary} />
              </View>
            </Pressable>

            <View style={styles.divider} />

            <Pressable
              onPress={() => router.push('/(auth)/about-you')}
              style={styles.menuRow}>
              <View style={styles.menuLeft}>
                <MapPin size={18} color={Colors.textSecondary} strokeWidth={1.9} />
                <Text style={styles.menuLabel}>Saved Address</Text>
              </View>
              <View style={styles.menuRight}>
                <Text numberOfLines={1} style={styles.menuValueNarrow}>
                  {profile?.homeAddress ?? 'Set address'}
                </Text>
                <ChevronRight size={17} color={Colors.textTertiary} />
              </View>
            </Pressable>

            <View style={styles.divider} />

            <View style={styles.menuRow}>
              <View style={styles.menuLeft}>
                <Bell size={18} color={Colors.textSecondary} strokeWidth={1.9} />
                <Text style={styles.menuLabel}>Notifications</Text>
              </View>
              <Switch
                value={notificationsEnabled}
                onValueChange={setNotificationsEnabled}
                trackColor={{ false: Colors.border, true: Colors.accent }}
                thumbColor={Colors.background}
              />
            </View>
          </Card>

          {/* General & Support */}
          <Text style={styles.sectionEyebrow}>GENERAL & SUPPORT</Text>
          <Card surface="primary" radius="lg" padding="none" style={styles.groupCard}>
            <Pressable onPress={handleCycleLanguage} style={styles.menuRow}>
              <View style={styles.menuLeft}>
                <Globe size={18} color={Colors.textSecondary} strokeWidth={1.9} />
                <Text style={styles.menuLabel}>Language</Text>
              </View>
              <View style={styles.menuRight}>
                <Text style={styles.menuValue}>{language}</Text>
                <ChevronRight size={17} color={Colors.textTertiary} />
              </View>
            </Pressable>

            <View style={styles.divider} />

            <Pressable onPress={handleHelp} style={styles.menuRow}>
              <View style={styles.menuLeft}>
                <HelpCircle size={18} color={Colors.textSecondary} strokeWidth={1.9} />
                <Text style={styles.menuLabel}>Help & Support</Text>
              </View>
              <ChevronRight size={17} color={Colors.textTertiary} />
            </Pressable>

            <View style={styles.divider} />

            <Pressable onPress={() => setLegalOpen(true)} style={styles.menuRow}>
              <View style={styles.menuLeft}>
                <FileText size={18} color={Colors.textSecondary} strokeWidth={1.9} />
                <Text style={styles.menuLabel}>Terms & Privacy</Text>
              </View>
              <ChevronRight size={17} color={Colors.textTertiary} />
            </Pressable>
          </Card>

          <Button
            label="Log Out"
            variant="outline"
            loading={signingOut}
            onPress={handleSignOut}
            leftIcon={<LogOut size={18} color={Colors.error} strokeWidth={2} />}
            style={styles.logoutBtn}
          />

          <Text style={styles.versionText}>බාස් APP V{appVersion}</Text>
        </ScrollView>
      </View>

      <TermsModal
        visible={legalOpen}
        initialTab="terms"
        onClose={() => setLegalOpen(false)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  content: {
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.lg,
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
    borderRadius: Radii.pill,
    backgroundColor: Colors.surfaceSecondary,
    borderWidth: 1.5,
    borderColor: Colors.border,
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
    color: Colors.textPrimary,
  },
  cameraDot: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 26,
    height: 26,
    borderRadius: Radii.pill,
    backgroundColor: Colors.accent,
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
    color: Colors.textPrimary,
    flexShrink: 1,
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
    borderRadius: Radii.cardLg,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surfaceSecondary,
    marginBottom: Spacing.xxl,
  },
  historyIconBox: {
    width: 42,
    height: 42,
    borderRadius: Radii.pill,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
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
    color: Colors.textSecondary,
    marginBottom: Spacing.sm,
    marginLeft: 2,
  },
  groupCard: {
    marginBottom: Spacing.xl,
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.lg,
    paddingVertical: 15,
    gap: Spacing.md,
  },
  menuLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  menuLabel: {
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: Typography.sizes.body,
    color: Colors.textPrimary,
  },
  menuRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    flexShrink: 1,
  },
  menuValue: {
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: Typography.sizes.callout,
    color: Colors.textSecondary,
  },
  menuValueNarrow: {
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: Typography.sizes.callout,
    color: Colors.textSecondary,
    maxWidth: 140,
  },
  divider: {
    height: 1,
    backgroundColor: Colors.border,
    marginHorizontal: Spacing.lg,
  },
  logoutBtn: {
    borderColor: Colors.errorBorder,
    marginBottom: Spacing.lg,
  },
  versionText: {
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: 11,
    letterSpacing: 1,
    color: Colors.textTertiary,
    textAlign: 'center',
  },
});
