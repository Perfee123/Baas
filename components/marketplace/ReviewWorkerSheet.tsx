import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { Keyboard, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { BadgeCheck, Star, User as UserIcon, X } from 'lucide-react-native';
import { BottomSheetModal } from '@/components/ui/BottomSheetModal';
import { Button } from '@/components/ui/Button';
import { StatusBanner } from '@/components/ui/StatusBanner';
import { Colors, Radii, Spacing, Typography } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { useLanguage } from '@/context/LanguageContext';
import { hapticLight, hapticSelect, hapticSuccess } from '@/utils/haptics';

interface ReviewWorkerSheetProps {
  visible: boolean;
  jobId: string;
  workerName: string;
  workerAvatar?: string | null;
  workerRole?: string | null;
  verified?: boolean;
  initialRating?: number;
  initialComment?: string | null;
  onClose: () => void;
  onSubmitted: (review: { rating: number; comment: string | null }) => void;
}

export function ReviewWorkerSheet({
  visible,
  jobId,
  workerName,
  workerAvatar,
  workerRole,
  verified = false,
  initialRating,
  initialComment,
  onClose,
  onSubmitted,
}: ReviewWorkerSheetProps) {
  const { client } = useAuth();
  const { t } = useLanguage();
  const [rating, setRating] = useState(initialRating ?? 5);
  const [comment, setComment] = useState(initialComment ?? '');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setRating(initialRating ?? 5);
    setComment(initialComment ?? '');
    setError(null);
  }, [initialComment, initialRating, visible]);

  async function handleSubmit() {
    if (submitting) return;
    Keyboard.dismiss();
    setSubmitting(true);
    setError(null);
    try {
      const cleanComment = comment.trim() || null;
      const { error: rpcError } = await client.rpc('submit_job_review', {
        job: jobId,
        stars: rating,
        feedback: cleanComment,
      });
      if (rpcError) {
        setError(rpcError.message || t('directActionFailed'));
        return;
      }
      hapticSuccess();
      onSubmitted({ rating, comment: cleanComment });
      setComment('');
      setRating(5);
      onClose();
    } catch {
      setError(t('directActionFailed'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <BottomSheetModal visible={visible} onClose={onClose} avoidKeyboard>
      <View style={styles.header}>
        <Text style={styles.title}>{t('rateWorkerTitle')}</Text>
        <Pressable
          onPress={() => {
            hapticLight();
            onClose();
          }}
          style={styles.closeBtn}>
          <X size={18} color={Colors.textPrimary} />
        </Pressable>
      </View>

      <View style={styles.body}>
        <View style={styles.workerRow}>
          <View style={styles.avatar}>
            {workerAvatar ? (
              <Image source={{ uri: workerAvatar }} style={styles.avatarImg} contentFit="cover" />
            ) : (
              <UserIcon size={22} color={Colors.primary} />
            )}
          </View>
          <View style={styles.workerMeta}>
            <View style={styles.nameRow}>
              <Text numberOfLines={1} style={styles.workerName}>
                {workerName}
              </Text>
              {verified ? <BadgeCheck size={15} color={Colors.primaryBright} /> : null}
            </View>
            {workerRole ? (
              <Text numberOfLines={1} style={styles.workerRole}>
                {workerRole}
              </Text>
            ) : null}
          </View>
        </View>

        <View style={styles.starsRow}>
          {[1, 2, 3, 4, 5].map((star) => {
            const active = star <= rating;
            return (
              <Pressable
                key={star}
                hitSlop={6}
                onPress={() => {
                  hapticSelect();
                  setRating(star);
                }}
                style={styles.starBtn}>
                <Star
                  size={34}
                  color={active ? Colors.amber : Colors.borderInput}
                  fill={active ? Colors.amber : 'transparent'}
                  strokeWidth={1.8}
                />
              </Pressable>
            );
          })}
        </View>

        <View style={styles.inputBox}>
          <Text style={styles.inputLabel}>{t('writeReviewLabel')}</Text>
          <TextInput
            value={comment}
            onChangeText={setComment}
            placeholder={t('rateWritePlaceholder')}
            placeholderTextColor={Colors.textMuted}
            multiline
            maxLength={1000}
            style={styles.textArea}
          />
        </View>

        {error ? <StatusBanner message={error} tone="error" /> : null}

        <Button
          label={t('submitReviewCta')}
          loading={submitting}
          disabled={submitting}
          onPress={() => void handleSubmit()}
        />
      </View>
    </BottomSheetModal>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  title: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 18,
    color: Colors.textPrimary,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    padding: Spacing.xl,
    gap: Spacing.lg,
  },
  workerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    padding: Spacing.md,
    borderRadius: 16,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  avatar: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: Colors.surfaceTint,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarImg: { width: '100%', height: '100%' },
  workerMeta: { flex: 1, minWidth: 0, gap: 2 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  workerName: {
    flexShrink: 1,
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.body,
    color: Colors.textPrimary,
  },
  workerRole: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.caption,
    color: Colors.textSecondary,
  },
  starsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.md,
    paddingVertical: Spacing.xs,
  },
  starBtn: {
    padding: 4,
  },
  inputBox: { gap: 6 },
  inputLabel: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.caption,
    color: Colors.textPrimary,
  },
  textArea: {
    minHeight: 92,
    borderRadius: Radii.input,
    borderWidth: 1,
    borderColor: Colors.borderInput,
    backgroundColor: Colors.surface,
    padding: Spacing.md,
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
    textAlignVertical: 'top',
  },
});
