import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import {
  Bell,
  Briefcase,
  CheckCheck,
  ChevronRight,
  MessageSquare,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react-native';
import { BottomSheetModal } from '@/components/ui/BottomSheetModal';
import { Colors, Radii, Spacing, Typography } from '@/constants/theme';
import { useAppState } from '@/context/AppStateContext';
import { useLanguage } from '@/context/LanguageContext';
import { hapticLight, hapticSelect } from '@/utils/haptics';

interface NotificationsSheetProps {
  visible: boolean;
  onClose: () => void;
}

type NotifFilter = 'all' | 'job' | 'chat' | 'promo';

const KIND_ACCENT = {
  job: { bg: Colors.surfaceTint, border: Colors.accentBorder, color: Colors.primaryBright },
  chat: { bg: Colors.secondarySoft, border: Colors.secondaryBorder, color: Colors.secondary },
  promo: { bg: Colors.warningBg, border: Colors.warningBorder, color: Colors.amber },
  system: { bg: Colors.surfaceMuted, border: Colors.border, color: Colors.textSecondary },
} as const;

export function NotificationsSheet({ visible, onClose }: NotificationsSheetProps) {
  const router = useRouter();
  const { t } = useLanguage();
  const {
    notifications,
    unreadNotificationCount,
    markAllNotificationsRead,
    markNotificationRead,
    dismissNotification,
  } = useAppState();

  const [filter, setFilter] = useState<NotifFilter>('all');

  const filtered = useMemo(() => {
    if (filter === 'all') return notifications;
    return notifications.filter((n) => n.kind === filter);
  }, [filter, notifications]);

  const handleTapNotification = (id: string, kind: 'job' | 'chat' | 'promo' | 'system') => {
    hapticLight();
    markNotificationRead(id);
    onClose();
    if (kind === 'job') {
      router.push('/(tabs)/bookings');
    } else if (kind === 'chat') {
      router.push('/(tabs)/chats');
    } else if (kind === 'promo') {
      router.push({ pathname: '/promo/[id]', params: { id: 'promo-1' } });
    }
  };

  return (
    <BottomSheetModal
      visible={visible}
      onClose={onClose}
      maxHeight="82%"
      backdropColor="rgba(11, 19, 36, 0.36)"
      bottomInsetPadding={14}>
      <View style={styles.header}>
        <View style={styles.titleRow}>
          <Text style={styles.title}>{t('notificationsLabel')}</Text>
          {unreadNotificationCount > 0 ? (
            <View style={styles.unreadPill}>
              <Text style={styles.unreadPillText}>{unreadNotificationCount}</Text>
            </View>
          ) : null}
        </View>
        <View style={styles.headerRight}>
          {unreadNotificationCount > 0 ? (
            <Pressable
              onPress={() => {
                hapticSelect();
                markAllNotificationsRead();
              }}
              hitSlop={8}
              style={styles.markReadBtn}>
              <CheckCheck size={14} color={Colors.primaryBright} />
              <Text style={styles.markReadText} numberOfLines={2}>
                {t('markAllRead')}
              </Text>
            </Pressable>
          ) : null}
          <Pressable
            onPress={() => {
              hapticLight();
              onClose();
            }}
            style={styles.closeBtn}
            hitSlop={8}>
            <X size={18} color={Colors.textPrimary} strokeWidth={2} />
          </Pressable>
        </View>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.filterRow}
        style={styles.filterScroll}>
        {(
          [
            { key: 'all', label: t('presetAll') },
            { key: 'job', label: t('tabJobs') },
            { key: 'chat', label: t('tabChats') },
            { key: 'promo', label: t('offersFilterLabel') },
          ] as const
        ).map((tab) => {
          const active = filter === tab.key;
          return (
            <Pressable
              key={tab.key}
              onPress={() => {
                hapticSelect();
                setFilter(tab.key);
              }}
              style={[styles.filterChip, active && styles.filterChipActive]}>
              <Text style={[styles.filterChipText, active && styles.filterChipTextActive]}>
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <ScrollView contentContainerStyle={styles.list} showsVerticalScrollIndicator={false}>
        {filtered.length === 0 ? (
          <View style={styles.emptyBox}>
            <View style={styles.emptyIcon}>
              <Bell size={22} color={Colors.primaryBright} />
            </View>
            <Text style={styles.emptyTitle}>{t('noNotificationsTitle')}</Text>
            <Text style={styles.emptyBody}>{t('noNotificationsBody')}</Text>
          </View>
        ) : (
          filtered.map((item) => {
            const IconComp =
              item.kind === 'chat'
                ? MessageSquare
                : item.kind === 'promo'
                  ? Sparkles
                  : item.kind === 'job'
                    ? Briefcase
                    : Bell;
            const palette = KIND_ACCENT[item.kind] ?? KIND_ACCENT.system;

            return (
              <Pressable
                key={item.id}
                onPress={() => handleTapNotification(item.id, item.kind)}
                style={({ pressed }) => [
                  styles.card,
                  item.unread && styles.cardUnread,
                  pressed && { opacity: 0.86 },
                ]}>
                <View
                  style={[
                    styles.iconWrap,
                    { backgroundColor: palette.bg, borderColor: palette.border },
                  ]}>
                  <IconComp size={18} color={palette.color} strokeWidth={2.1} />
                </View>

                <View style={styles.copy}>
                  <View style={styles.topLine}>
                    <View style={styles.titleDotWrap}>
                      {item.unread ? <View style={styles.unreadDot} /> : null}
                      <Text numberOfLines={1} style={styles.itemTitle}>
                        {item.title}
                      </Text>
                    </View>
                    <Text style={styles.time}>{item.time}</Text>
                  </View>
                  <Text style={styles.itemBody}>{item.body}</Text>
                  <View style={styles.cardFooter}>
                    <View style={styles.openHint}>
                      <Text style={styles.openHintText}>{t('viewAction')}</Text>
                      <ChevronRight size={13} color={Colors.primaryBright} />
                    </View>
                    <Pressable
                      onPress={(e) => {
                        e.stopPropagation();
                        hapticLight();
                        dismissNotification(item.id);
                      }}
                      hitSlop={10}
                      style={styles.dismissBtn}
                      accessibilityLabel="Dismiss notification">
                      <Trash2 size={14} color={Colors.textMuted} />
                    </Pressable>
                  </View>
                </View>
              </Pressable>
            );
          })
        )}
      </ScrollView>
    </BottomSheetModal>
  );
}

const styles = StyleSheet.create({
  header: {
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
  titleRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    minWidth: 0,
  },
  title: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.h3,
    color: Colors.textPrimary,
    flexShrink: 1,
  },
  unreadPill: {
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    paddingHorizontal: 6,
    backgroundColor: Colors.primaryBright,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unreadPillText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 11,
    color: Colors.textInverse,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    flexShrink: 0,
  },
  markReadBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    maxWidth: 160,
    flexShrink: 1,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radii.pill,
    backgroundColor: Colors.surfaceTint,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
  },
  markReadText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 11.5,
    color: Colors.primaryBright,
    flexShrink: 1,
    textAlign: 'center',
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: Radii.pill,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  filterScroll: {
    flexGrow: 0,
    borderBottomWidth: 1,
    borderBottomColor: Colors.surfaceMuted,
  },
  filterRow: {
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.sm + 2,
    gap: Spacing.sm,
  },
  filterChip: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: Radii.pill,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  filterChipActive: {
    backgroundColor: Colors.primaryBright,
    borderColor: Colors.primaryBright,
  },
  filterChipText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 12,
    color: Colors.textSecondary,
  },
  filterChipTextActive: {
    color: Colors.textInverse,
  },
  list: {
    padding: Spacing.xl,
    gap: Spacing.md,
  },
  emptyBox: {
    alignItems: 'center',
    paddingVertical: Spacing.xxl,
    gap: 6,
  },
  emptyIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: Colors.surfaceTint,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  emptyTitle: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: Typography.sizes.body,
    color: Colors.textPrimary,
  },
  emptyBody: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.caption,
    color: Colors.textSecondary,
    textAlign: 'center',
  },
  card: {
    flexDirection: 'row',
    gap: Spacing.md,
    padding: Spacing.lg,
    borderRadius: Radii.card,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.background,
  },
  cardUnread: {
    backgroundColor: Colors.surfaceTint,
    borderColor: Colors.accentBorder,
  },
  iconWrap: {
    width: 42,
    height: 42,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  copy: {
    flex: 1,
    gap: 4,
    minWidth: 0,
  },
  topLine: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  titleDotWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minWidth: 0,
  },
  unreadDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: Colors.primaryBright,
    flexShrink: 0,
  },
  itemTitle: {
    flex: 1,
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
  },
  time: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: 11,
    color: Colors.textMuted,
    flexShrink: 0,
  },
  itemBody: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.caption,
    color: Colors.textSecondary,
    lineHeight: 19,
  },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  openHint: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  openHintText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 11.5,
    color: Colors.primaryBright,
  },
  dismissBtn: {
    padding: 4,
  },
});
