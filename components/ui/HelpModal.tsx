import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Headphones, Mail, Phone, X } from 'lucide-react-native';
import { BottomSheetModal } from '@/components/ui/BottomSheetModal';
import { Button } from '@/components/ui/Button';
import { Colors, Radii, Spacing, Typography } from '@/constants/theme';
import { useLanguage } from '@/context/LanguageContext';

interface HelpModalProps {
  visible: boolean;
  onClose: () => void;
}

export function HelpModal({ visible, onClose }: HelpModalProps) {
  const { t } = useLanguage();

  return (
    <BottomSheetModal
      visible={visible}
      onClose={onClose}
      variant="center"
      backdropColor="rgba(15, 23, 42, 0.42)">
      <View style={styles.card}>
        <View style={styles.top}>
          <View style={styles.iconWrap}>
            <Headphones size={22} color={Colors.accent} strokeWidth={2.1} />
          </View>
          <Pressable onPress={onClose} style={styles.close} hitSlop={8}>
            <X size={18} color={Colors.textPrimary} />
          </Pressable>
        </View>
        <Text style={styles.title}>{t('helpSupport')}</Text>
        <Text style={styles.body}>{t('helpSupportBody')}</Text>

        <View style={styles.row}>
          <Mail size={16} color={Colors.accent} />
          <Text style={styles.rowText}>support@baas.lk</Text>
        </View>
        <View style={styles.row}>
          <Phone size={16} color={Colors.accent} />
          <Text style={styles.rowText}>+94 11 234 5600</Text>
        </View>

        <Button label={t('close')} onPress={onClose} style={styles.cta} />
      </View>
    </BottomSheetModal>
  );
}

const styles = StyleSheet.create({
  card: {
    width: '100%',
    maxWidth: 400,
    backgroundColor: Colors.background,
    borderRadius: Radii.cardLg,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.xxl,
  },
  top: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: Spacing.lg,
  },
  iconWrap: {
    width: 48,
    height: 48,
    borderRadius: Radii.card,
    backgroundColor: Colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  close: {
    width: 36,
    height: 36,
    borderRadius: Radii.pill,
    backgroundColor: Colors.surfaceSecondary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.h2,
    color: Colors.textPrimary,
    flexShrink: 1,
  },
  body: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.callout,
    color: Colors.textSecondary,
    lineHeight: 21,
    marginTop: Spacing.sm,
    marginBottom: Spacing.lg,
    flexShrink: 1,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    marginBottom: Spacing.sm,
  },
  rowText: {
    flex: 1,
    minWidth: 0,
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.body,
    color: Colors.textPrimary,
  },
  cta: {
    marginTop: Spacing.lg,
  },
});
