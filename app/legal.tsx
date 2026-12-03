import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { X } from 'lucide-react-native';
import { getPrivacySections, getTermsSections } from '@/components/legal/legalCopy';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Colors, Spacing, Typography } from '@/constants/theme';
import { useLanguage } from '@/context/LanguageContext';

export default function LegalScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { language, t } = useLanguage();
  const params = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = React.useState<'terms' | 'privacy'>(
    params.tab === 'privacy' ? 'privacy' : 'terms'
  );

  React.useEffect(() => {
    if (params.tab === 'privacy' || params.tab === 'terms') {
      setTab(params.tab);
    }
  }, [params.tab]);

  const sections =
    tab === 'terms' ? getTermsSections(language) : getPrivacySections(language);

  const handleClose = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(auth)/login');
    }
  };

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <ScreenHeader
        title={tab === 'terms' ? t('termsOfService') : t('privacyPolicy')}
        onBack={handleClose}
        leftIcon={<X size={20} color={Colors.textPrimary} strokeWidth={2} />}
      />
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
      <ScrollView
        contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + 28 }]}
        showsVerticalScrollIndicator={false}>
        <Text style={styles.kicker}>බාස් • Sri Lanka</Text>
        {sections.map((section) => (
          <View key={section.title} style={styles.block}>
            <Text style={styles.title}>{section.title}</Text>
            <Text style={styles.paragraph}>{section.body}</Text>
          </View>
        ))}
        <Text style={styles.note}>{t('legalLastUpdated')}</Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  switchWrap: {
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.md,
    backgroundColor: Colors.background,
  },
  body: {
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.sm,
    gap: Spacing.xl,
  },
  kicker: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 12,
    letterSpacing: 0.8,
    color: Colors.primary,
  },
  block: {
    gap: 8,
  },
  title: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.h3,
    color: Colors.textPrimary,
  },
  paragraph: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.body,
    color: Colors.textSecondary,
    lineHeight: 24,
  },
  note: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.caption,
    color: Colors.textMuted,
  },
});
