import { useCallback, useEffect, useState } from 'react';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Camera,
  CheckCircle2,
  Eye,
  Images,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react-native';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { WorkerApplication } from '@/components/auth/WorkerRegistrationForm';
import { useFocusedBookingQuery } from '@/components/marketplace/useDirectBookings';
import { Button } from '@/components/ui/Button';
import { ConstructionLoader } from '@/components/ui/ConstructionLoader';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { StatusBanner } from '@/components/ui/StatusBanner';
import { Colors, Radii, Spacing, Typography } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { useLanguage } from '@/context/LanguageContext';
import { isMissingBackendFeature } from '@/lib/backendErrors';
import { uploadWorkerPortfolioPhoto } from '@/lib/portfolioStorage';
import {
  DEFAULT_WORKER_HOURS,
  getWorkerExtendedDetails,
  saveWorkerExtendedDetails,
} from '@/lib/workerPrefs';
import type { WorkerPortfolioItem } from '@/types/database';
import { hapticLight, hapticSelect, hapticSuccess, hapticWarning } from '@/utils/haptics';

export default function ManagePortfolioScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { client, profile } = useAuth();
  const { t } = useLanguage();

  const readWorker = useCallback(async () => {
    const { data, error } = await client.rpc('get_my_worker_profile').retry(false);
    if (error) throw error;
    return data as WorkerApplication | null;
  }, [client]);

  const workerQuery = useFocusedBookingQuery(readWorker, 0);
  const worker = workerQuery.data;

  const [items, setItems] = useState<WorkerPortfolioItem[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedBanner, setSavedBanner] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!worker || hydrated) return;
    let active = true;
    void (async () => {
      const local = profile?.id ? await getWorkerExtendedDetails(profile.id) : null;
      if (!active) return;
      if (worker.portfolio_items && worker.portfolio_items.length > 0) {
        setItems(
          worker.portfolio_items.map((item) => ({
            url: item.url,
            title: item.title ?? '',
            description: item.description ?? '',
          }))
        );
      } else if (local?.portfolioItems && local.portfolioItems.length > 0) {
        setItems(
          local.portfolioItems.map((item) => ({
            url: item.url,
            title: item.title ?? '',
            description: item.description ?? '',
          }))
        );
      } else if (worker.portfolio_urls && worker.portfolio_urls.length > 0) {
        setItems(
          worker.portfolio_urls.map((url, idx) => ({
            url,
            title: `${t('pastWork')} #${idx + 1}`,
            description: '',
          }))
        );
      }
      setHydrated(true);
    })();
    return () => {
      active = false;
    };
  }, [hydrated, profile?.id, t, worker]);

  async function pickPhotos() {
    if (items.length >= 10) return;
    hapticLight();
    setSavedBanner(false);
    setErrorMsg(null);
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: true,
      selectionLimit: Math.max(1, 10 - items.length),
      quality: 0.8,
    });
    if (result.canceled || !result.assets?.length) return;
    const picked: WorkerPortfolioItem[] = result.assets.map((asset, idx) => ({
      url: asset.uri,
      title: `${t('pastWork')} #${items.length + idx + 1}`,
      description: '',
    }));
    setItems((prev) => [...prev, ...picked].slice(0, 10));
    hapticSelect();
  }

  function moveItem(index: number, direction: -1 | 1) {
    const nextIdx = index + direction;
    if (nextIdx < 0 || nextIdx >= items.length) return;
    hapticSelect();
    setSavedBanner(false);
    setItems((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(index, 1);
      copy.splice(nextIdx, 0, moved);
      return copy;
    });
  }

  function removeItem(index: number) {
    hapticWarning();
    setSavedBanner(false);
    setErrorMsg(null);
    setItems((prev) => prev.filter((_, i) => i !== index));
  }

  async function handleSave() {
    if (!profile?.id || !worker || saving) return;
    const missingDesc = items.some((item) => item.description.trim().length < 3);
    if (missingDesc) {
      hapticWarning();
      setErrorMsg(t('portfolioPhotoDescRequired'));
      return;
    }

    hapticLight();
    setSaving(true);
    setErrorMsg(null);
    setSavedBanner(false);

    try {
      const uploaded = await Promise.all(
        items.map(async (item, idx) => {
          const uploadedUrl = await uploadWorkerPortfolioPhoto(
            client,
            profile.id,
            item.url,
            `portfolio-${idx}`
          );
          if (!uploadedUrl) return null;
          return {
            url: uploadedUrl,
            title: (item.title ?? '').trim() || `${t('pastWork')} #${idx + 1}`,
            description: item.description.trim(),
          };
        })
      );

      const finalItems = uploaded.filter(
        (row): row is { url: string; title: string; description: string } => Boolean(row)
      );
      const finalUrls = finalItems.map((row) => row.url);

      const existingLocal = await getWorkerExtendedDetails(profile.id);
      await saveWorkerExtendedDetails(profile.id, {
        nicNumber: existingLocal?.nicNumber ?? worker.nic_number ?? '',
        nicFrontUri: existingLocal?.nicFrontUri ?? null,
        nicBackUri: existingLocal?.nicBackUri ?? null,
        homeAddress: existingLocal?.homeAddress ?? worker.home_address ?? '',
        district: existingLocal?.district,
        workPlaces: worker.work_places ?? existingLocal?.workPlaces ?? [worker.location_area],
        workingHours: worker.working_hours ?? existingLocal?.workingHours ?? DEFAULT_WORKER_HOURS,
        yearsExperience: worker.years_experience ?? existingLocal?.yearsExperience ?? '',
        pastWorkPhotos: finalUrls,
        portfolioItems: finalItems,
        extraRoleSlugs: existingLocal?.extraRoleSlugs ?? [],
      });

      const { error: rpcErr } = await client
        .rpc('save_worker_portfolio', {
          portfolio: finalUrls,
          portfolio_meta: finalItems,
        })
        .retry(false);

      if (rpcErr && isMissingBackendFeature(rpcErr)) {
        const nic = existingLocal?.nicNumber ?? worker.nic_number ?? '';
        const addr = existingLocal?.homeAddress ?? worker.home_address ?? '';
        if (nic && addr) {
          const { error: extErr } = await client
            .rpc('save_worker_extended_profile', {
              nic,
              private_address: addr,
              places: worker.work_places ?? [worker.location_area],
              hours: worker.working_hours ?? DEFAULT_WORKER_HOURS,
              experience: worker.years_experience ?? '',
              portfolio: finalUrls,
              portfolio_meta: finalItems,
            })
            .retry(false);
          if (extErr) throw extErr;
        }
      } else if (rpcErr) {
        throw rpcErr;
      }

      setItems(finalItems);
      setSavedBanner(true);
      hapticSuccess();
    } catch {
      hapticWarning();
      setErrorMsg(t('pastWorkSaveError'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <ScreenHeader
        title={t('managePortfolioTitle')}
        onBack={() => (router.canGoBack() ? router.back() : router.replace('/(worker)/worker-profile'))}
        right={
          worker?.id ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                hapticLight();
                router.push({ pathname: '/worker-portfolio', params: { workerId: worker.id } });
              }}
              style={styles.previewPill}>
              <Eye size={14} color={Colors.primary} />
              <Text style={styles.previewPillText}>{t('previewPublicGallery')}</Text>
            </Pressable>
          ) : undefined
        }
      />

      <KeyboardAvoidingView
        style={styles.fill}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: insets.bottom + 110 },
          ]}>
          {workerQuery.loading && !worker ? (
            <ConstructionLoader size="sm" message={t('loadingText')} />
          ) : null}

          <View style={styles.introBanner}>
            <View style={styles.introIconBox}>
              <Images size={20} color={Colors.primary} />
            </View>
            <View style={styles.introCopy}>
              <View style={styles.introTopLine}>
                <Text style={styles.introTitle}>{t('pastWork')}</Text>
                <View style={styles.countBadge}>
                  <Text style={styles.countBadgeText}>{items.length} / 10</Text>
                </View>
              </View>
              <Text style={styles.introSub}>{t('pastWorkEditSubtitle')}</Text>
            </View>
          </View>

          {savedBanner ? <StatusBanner message={t('pastWorkSavedToast')} tone="success" /> : null}
          {errorMsg ? <StatusBanner message={errorMsg} tone="error" /> : null}

          {items.length === 0 && hydrated ? (
            <Pressable onPress={() => void pickPhotos()} style={styles.emptyUploadCard}>
              <View style={styles.emptyUploadBadge}>
                <Plus size={26} color={Colors.textInverse} strokeWidth={2.4} />
              </View>
              <Text style={styles.emptyUploadTitle}>{t('addPhotos')}</Text>
              <Text style={styles.emptyUploadSub}>{t('workerPastWorkTip')}</Text>
            </Pressable>
          ) : null}

          {items.map((item, idx) => {
            const hasDescError = Boolean(errorMsg) && item.description.trim().length < 3;
            return (
              <View key={`${item.url}-${idx}`} style={styles.projectCard}>
                <View style={styles.projectImageWrap}>
                  <Image
                    source={{ uri: item.url }}
                    style={styles.projectImage}
                    contentFit="cover"
                  />
                  <View style={styles.projectIndexPill}>
                    <Text style={styles.projectIndexText}>#{idx + 1}</Text>
                  </View>
                  <View style={styles.projectOverlayBtns}>
                    {idx > 0 ? (
                      <Pressable
                        onPress={() => moveItem(idx, -1)}
                        style={styles.overlayCircleBtn}
                        hitSlop={6}>
                        <ArrowUp size={14} color={Colors.textPrimary} />
                      </Pressable>
                    ) : null}
                    {idx < items.length - 1 ? (
                      <Pressable
                        onPress={() => moveItem(idx, 1)}
                        style={styles.overlayCircleBtn}
                        hitSlop={6}>
                        <ArrowDown size={14} color={Colors.textPrimary} />
                      </Pressable>
                    ) : null}
                    <Pressable
                      onPress={() => removeItem(idx)}
                      style={[styles.overlayCircleBtn, styles.overlayDeleteBtn]}
                      hitSlop={6}>
                      <Trash2 size={14} color={Colors.danger} />
                    </Pressable>
                  </View>
                </View>

                <View style={styles.projectFields}>
                  <View style={styles.fieldGroup}>
                    <Text style={styles.fieldLabel}>{t('projectTitleLabel')}</Text>
                    <TextInput
                      value={item.title ?? ''}
                      onChangeText={(title) => {
                        setSavedBanner(false);
                        setItems((prev) =>
                          prev.map((row, at) => (at === idx ? { ...row, title } : row))
                        );
                      }}
                      placeholder={t('portfolioPhotoTitlePlaceholder')}
                      placeholderTextColor={Colors.textMuted}
                      maxLength={80}
                      style={styles.textInput}
                    />
                  </View>

                  <View style={styles.fieldGroup}>
                    <Text style={styles.fieldLabel}>{t('portfolioPhotoDescLabel')}</Text>
                    <TextInput
                      value={item.description}
                      onChangeText={(description) => {
                        setSavedBanner(false);
                        setErrorMsg(null);
                        setItems((prev) =>
                          prev.map((row, at) => (at === idx ? { ...row, description } : row))
                        );
                      }}
                      placeholder={t('portfolioPhotoDescPlaceholder')}
                      placeholderTextColor={Colors.textMuted}
                      multiline
                      maxLength={240}
                      style={[
                        styles.textInput,
                        styles.textArea,
                        hasDescError && styles.textInputError,
                      ]}
                    />
                    {hasDescError ? (
                      <View style={styles.inlineErrRow}>
                        <AlertCircle size={13} color={Colors.danger} />
                        <Text style={styles.inlineErrText}>{t('portfolioPhotoDescRequired')}</Text>
                      </View>
                    ) : null}
                  </View>
                </View>
              </View>
            );
          })}

          {items.length > 0 && items.length < 10 ? (
            <Pressable onPress={() => void pickPhotos()} style={styles.addMoreBtn}>
              <Camera size={18} color={Colors.primaryBright} />
              <Text style={styles.addMoreText}>{t('addPhotos')}</Text>
            </Pressable>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>

      <View style={[styles.footerBar, { paddingBottom: Math.max(16, insets.bottom + 10) }]}>
        <Button
          label={t('savePastWorkBtn')}
          loading={saving}
          disabled={!hydrated || saving}
          leftIcon={
            savedBanner ? (
              <CheckCircle2 size={17} color={Colors.textInverse} />
            ) : (
              <Sparkles size={17} color={Colors.textInverse} />
            )
          }
          onPress={() => void handleSave()}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background },
  fill: { flex: 1 },
  previewPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radii.pill,
    backgroundColor: Colors.surfaceTint,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
  },
  previewPillText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 11.5,
    color: Colors.primary,
  },
  scrollContent: {
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
    padding: Spacing.xl,
    gap: Spacing.lg,
  },
  introBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.md,
    padding: Spacing.lg,
    borderRadius: 18,
    backgroundColor: Colors.surfaceTint,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
  },
  introIconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: Colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  introCopy: {
    flex: 1,
    gap: 4,
  },
  introTopLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  introTitle: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.body,
    color: Colors.textPrimary,
  },
  countBadge: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: Radii.pill,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
  },
  countBadgeText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 11.5,
    color: Colors.primary,
  },
  introSub: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: 12.5,
    lineHeight: 18,
    color: Colors.textSecondary,
  },
  emptyUploadCard: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.xxl,
    borderRadius: 22,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: Colors.primaryBright,
    backgroundColor: Colors.surfaceTint,
    gap: Spacing.sm,
  },
  emptyUploadBadge: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: Colors.primaryBright,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  emptyUploadTitle: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.body,
    color: Colors.primary,
  },
  emptyUploadSub: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: 12.5,
    color: Colors.textSecondary,
    textAlign: 'center',
  },
  projectCard: {
    borderRadius: 20,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.background,
    overflow: 'hidden',
  },
  projectImageWrap: {
    width: '100%',
    height: 184,
    backgroundColor: Colors.surface,
    position: 'relative',
  },
  projectImage: {
    width: '100%',
    height: '100%',
  },
  projectIndexPill: {
    position: 'absolute',
    top: 10,
    left: 10,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radii.pill,
    backgroundColor: 'rgba(11, 19, 36, 0.72)',
  },
  projectIndexText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 11.5,
    color: Colors.textInverse,
  },
  projectOverlayBtns: {
    position: 'absolute',
    top: 10,
    right: 10,
    flexDirection: 'row',
    gap: 6,
  },
  overlayCircleBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.92)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  overlayDeleteBtn: {
    backgroundColor: '#FEF2F2',
  },
  projectFields: {
    padding: Spacing.lg,
    gap: Spacing.md,
  },
  fieldGroup: {
    gap: 5,
  },
  fieldLabel: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 11.5,
    color: Colors.textSecondary,
  },
  textInput: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    paddingHorizontal: Spacing.md,
    paddingVertical: 10,
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
  },
  textArea: {
    minHeight: 74,
    textAlignVertical: 'top',
  },
  textInputError: {
    borderColor: Colors.danger,
  },
  inlineErrRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
  },
  inlineErrText: {
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: 11.5,
    color: Colors.danger,
  },
  addMoreBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 48,
    borderRadius: Radii.pill,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: Colors.primaryBright,
    backgroundColor: Colors.surfaceTint,
  },
  addMoreText: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.primary,
  },
  footerBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.md,
    backgroundColor: Colors.background,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
});
