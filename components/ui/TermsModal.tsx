import React from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { X } from 'lucide-react-native';
import { Colors, Radii, Spacing, Typography } from '@/constants/theme';

interface TermsModalProps {
  visible: boolean;
  initialTab?: 'terms' | 'privacy';
  onClose: () => void;
}

export function TermsModal({ visible, initialTab = 'terms', onClose }: TermsModalProps) {
  const insets = useSafeAreaInsets();
  const [tab, setTab] = React.useState<'terms' | 'privacy'>(initialTab);

  React.useEffect(() => {
    if (visible) {
      setTab(initialTab);
    }
  }, [initialTab, visible]);

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />

        <View
          style={[
            styles.sheet,
            { paddingBottom: Math.max(Spacing.xl, insets.bottom + 12) },
          ]}>
          <View style={styles.handleRow}>
            <View style={styles.handle} />
          </View>

          <View style={styles.topControls}>
            <View style={styles.switcher}>
              <Pressable
                onPress={() => setTab('terms')}
                style={[styles.switchPill, tab === 'terms' && styles.switchPillActive]}>
                <Text style={[styles.switchText, tab === 'terms' && styles.switchTextActive]}>
                  Terms of Service
                </Text>
              </Pressable>
              <Pressable
                onPress={() => setTab('privacy')}
                style={[styles.switchPill, tab === 'privacy' && styles.switchPillActive]}>
                <Text style={[styles.switchText, tab === 'privacy' && styles.switchTextActive]}>
                  Privacy Policy
                </Text>
              </Pressable>
            </View>

            <Pressable onPress={onClose} style={styles.closeBtn} hitSlop={8}>
              <X size={19} color={Colors.textPrimary} strokeWidth={2} />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
            {tab === 'terms' ? (
              <>
                <Text style={styles.sectionTitle}>1. Marketplace Overview</Text>
                <Text style={styles.paragraph}>
                  බාස් connects homeowners and businesses in Sri Lanka with independent verified
                  tradespeople (electricians, plumbers, carpenters, painters, gardeners, contractors,
                  and AC technicians).
                </Text>

                <Text style={styles.sectionTitle}>2. Transparent Pricing & Billing</Text>
                <Text style={styles.paragraph}>
                  Workers list hourly rates in LKR. Partial hours worked beyond full hours are
                  billed at half the hourly rate. There is no default 20% upfront charge—upfront
                  material requests appear in-chat for your explicit approval before work begins.
                </Text>

                <Text style={styles.sectionTitle}>3. Bookings, Payments & Completion</Text>
                <Text style={styles.paragraph}>
                  You can settle approved jobs via Card or Cash. A job is finalized when both you
                  and the assigned worker confirm completion in the app.
                </Text>
              </>
            ) : (
              <>
                <Text style={styles.sectionTitle}>1. Information We Collect</Text>
                <Text style={styles.paragraph}>
                  බාස් collects your email address (via Clerk authentication), full name, Sri Lankan
                  phone number (+94), optional profile picture, and service location address to
                  match you with nearby professionals.
                </Text>

                <Text style={styles.sectionTitle}>2. Location & Photos</Text>
                <Text style={styles.paragraph}>
                  Device GPS location is requested only when you tap Detect in onboarding or address
                  settings. Your address and phone number are shared only with professionals
                  assigned to your confirmed bookings.
                </Text>

                <Text style={styles.sectionTitle}>3. Security & Account Control</Text>
                <Text style={styles.paragraph}>
                  Authentication tokens are stored securely on-device via Expo SecureStore. You can
                  update your profile details or sign out at any time from the Profile tab.
                </Text>
              </>
            )}
            <Text style={styles.updatedNote}>Last updated: December 2026 • බාස් v1.0.0</Text>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(17, 24, 39, 0.36)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: Colors.background,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    maxHeight: '82%',
    borderTopWidth: 1,
    borderColor: Colors.border,
  },
  handleRow: {
    alignItems: 'center',
    paddingTop: Spacing.md,
    paddingBottom: Spacing.sm,
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: Colors.border,
  },
  topControls: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.xl,
    paddingBottom: Spacing.md,
    gap: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  switcher: {
    flex: 1,
    flexDirection: 'row',
    padding: 4,
    borderRadius: Radii.pill,
    backgroundColor: Colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  switchPill: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: Radii.pill,
    alignItems: 'center',
  },
  switchPillActive: {
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  switchText: {
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: Typography.sizes.caption,
    color: Colors.textSecondary,
  },
  switchTextActive: {
    fontFamily: Typography.fonts.bodySemiBold,
    color: Colors.textPrimary,
  },
  closeBtn: {
    width: 38,
    height: 38,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.xl,
    gap: Spacing.md,
  },
  sectionTitle: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: Typography.sizes.body,
    color: Colors.textPrimary,
    marginTop: Spacing.xs,
  },
  paragraph: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.callout,
    color: Colors.textSecondary,
    lineHeight: 22,
  },
  updatedNote: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.micro,
    color: Colors.textTertiary,
    marginTop: Spacing.lg,
  },
});
