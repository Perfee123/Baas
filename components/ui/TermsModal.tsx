import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { X } from 'lucide-react-native';
import { getPrivacySections, getTermsSections } from '@/components/legal/legalCopy';
import { BottomSheetModal } from '@/components/ui/BottomSheetModal';
import { Button } from '@/components/ui/Button';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Colors, Radii, Spacing, Typography } from '@/constants/theme';
import { useLanguage } from '@/context/LanguageContext';

interface TermsModalProps {
  visible: boolean;
  initialTab?: 'terms' | 'privacy';
  onClose: () => void;
}

export function TermsModal({ visible, initialTab = 'terms', onClose }: TermsModalProps) {
  const router = useRouter();
  const { language, t } = useLanguage();
  const [tab, setTab] = React.useState<'terms' | 'privacy'>(initialTab);

  React.useEffect(() => {
    if (visible) {
      setTab(initialTab);
    }
  }, [initialTab, visible]);

  const sections =
    tab === 'terms' ? getTermsSections(language) : getPrivacySections(language);

  return (
    <BottomSheetModal
      visible={visible}
      onClose={onClose}
      maxHeight="86%"
      backdropColor="rgba(15, 23, 42, 0.36)"
      bottomInsetPadding={14}>
      <View style={styles.topRow}>
        <Text style={styles.topTitle}>
          {tab === 'terms' ? t('termsOfService') : t('privacyPolicy')}
        </Text>
        <Pressable onPress={onClose} style={styles.closeBtn} hitSlop={8}>
          <X size={19} color={Colors.textPrimary} strokeWidth={2} />
        </Pressable>
      </View>

      <View style={styles.switchWrap}>
        <SegmentedControl
          value={tab}
          onChange={setTab}
          options={[
            { key: 'terms', label: t('termsOfService') },
            { key: 'privacy', label: t('privacyPolicy') },
          ]}
        />
      </View>

      <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        {sections.map((section) => (
          <View key={section.title} style={styles.sectionBlock}>
            <Text style={styles.sectionTitle}>{section.title}</Text>
            <Text style={styles.paragraph}>{section.body}</Text>
          </View>
        ))}
        <Text style={styles.updatedNote}>{t('legalLastUpdated')}</Text>
        <Button
          label={tab === 'terms' ? t('openFullTerms') : t('openFullPrivacy')}
          onPress={() => {
            onClose();
            router.push({ pathname: '/legal', params: { tab } });
          }}
        />
      </ScrollView>
    </BottomSheetModal>
  );
}

const styles = StyleSheet.create({
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.lg,
    paddingBottom: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  topTitle: {
    flex: 1,
    minWidth: 0,
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.h3,
    color: Colors.textPrimary,
    flexShrink: 1,
  },
  switchWrap: {
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.md,
    paddingBottom: Spacing.md,
  },
  closeBtn: {
    width: 38,
    height: 38,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.surfaceSecondary,
    flexShrink: 0,
  },
  body: {
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.lg,
    gap: Spacing.lg,
  },
  sectionBlock: {
    gap: 6,
  },
  sectionTitle: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: Typography.sizes.body,
    color: Colors.textPrimary,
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
  },
});
