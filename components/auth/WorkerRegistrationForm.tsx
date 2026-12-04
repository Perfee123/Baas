import { Image } from 'expo-image';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { toByteArray } from 'base64-js';
import { CheckCircle2, IdCard, ShieldCheck, Upload } from 'lucide-react-native';
import { useCallback, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { AuthScaffold } from '@/components/auth/AuthScaffold';
import { useFocusedBookingQuery } from '@/components/marketplace/useDirectBookings';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { StatusBanner } from '@/components/ui/StatusBanner';
import { Colors, Radii, Spacing, Typography } from '@/constants/theme';
import { getCategoryLabel } from '@/constants/translations';
import { useAuth } from '@/context/AuthContext';
import { useLanguage } from '@/context/LanguageContext';
import { formatSriLankaLocalInput, sanitizeTextInput, toSriLankaE164, validateFullName, validateSriLankaPhone } from '@/utils/validation';

const nicSides = ['front', 'back'] as const;
type NicSide = (typeof nicSides)[number];
type NicStatus = Record<NicSide, boolean>;
const nicLimit = 5 * 1024 * 1024;

export interface WorkerApplication {
  id: string;
  full_name: string;
  phone: string | null;
  location_area: string;
  hourly_rate_lkr: number;
  bio: string;
  category_ids: string[];
  verification: 'pending' | 'approved' | 'rejected';
}

export function WorkerRegistrationForm({ application, onBack, onSaved, bottomPadding }: {
  application?: WorkerApplication;
  onBack: () => void;
  onSaved?: () => void;
  bottomPadding?: number;
}) {
  const { client, profile, saveWorkerRegistration } = useAuth();
  const { t, language } = useLanguage();
  const [name, setName] = useState(application?.full_name ?? profile?.fullName ?? '');
  const [phone, setPhone] = useState(formatSriLankaLocalInput(application?.phone ?? profile?.phone ?? ''));
  const [area, setArea] = useState(application?.location_area ?? '');
  const [rate, setRate] = useState(application ? String(application.hourly_rate_lkr) : '');
  const [bio, setBio] = useState(application?.bio ?? '');
  const [photo, setPhoto] = useState(profile?.avatarUrl ?? null);
  const [selected, setSelected] = useState(application?.category_ids ?? []);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();
  const [nicImages, setNicImages] = useState<Partial<Record<NicSide, string>>>({});
  const inFlight = useRef(false);
  const approved = application?.verification === 'approved';
  const needsNic = !application;
  const readNic = useCallback(async () => {
    if (!needsNic) return null;
    const { data, error: loadError } = await client.rpc('get_my_worker_nic_status').retry(false);
    if (loadError || typeof data?.front !== 'boolean' || typeof data?.back !== 'boolean') {
      throw loadError ?? new Error('NIC upload status unavailable');
    }
    return data as NicStatus;
  }, [client, needsNic]);
  const nic = useFocusedBookingQuery(readNic, 0);
  const readCategories = useCallback(async () => {
    const { data, error: loadError } = await client.from('service_categories').select('id,name,slug')
      .eq('is_active', true).order('sort_order');
    if (loadError) throw loadError;
    return data;
  }, [client]);
  const categories = useFocusedBookingQuery(readCategories, 0);

  async function selectPhoto() {
    setError(undefined);
    try {
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.8 });
      if (!result.canceled) setPhoto(result.assets[0].uri);
    } catch {
      setError(t('errOpenPhotoLib'));
    }
  }

  async function selectNic(side: NicSide) {
    setError(undefined);
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'], quality: 0.9, base64: Platform.OS !== 'web', exif: false,
      });
      if (result.canceled) return;
      const asset = result.assets[0];
      let image = asset.base64;
      // SDK 53's web picker returns the original file format. Normalize it to JPEG.
      if (Platform.OS === 'web') {
        const editor = ImageManipulator.manipulate(asset.uri);
        try {
          const rendered = await editor.renderAsync();
          try {
            const saved = await rendered.saveAsync({ format: SaveFormat.JPEG, compress: 0.9, base64: true });
            image = saved.base64;
            URL.revokeObjectURL(saved.uri);
          } finally {
            rendered.release();
          }
        } finally {
          editor.release();
        }
      }
      if (!image?.startsWith('/9j/') || image.length > Math.ceil(nicLimit / 3) * 4) {
        setError(t('workerNicInvalid'));
        return;
      }
      setNicImages((current) => ({ ...current, [side]: image }));
    } catch {
      setError(t('errOpenPhotoLib'));
    }
  }

  async function save() {
    if (inFlight.current) return;
    const cleanName = sanitizeTextInput(name);
    const cleanArea = sanitizeTextInput(area);
    const cleanBio = sanitizeTextInput(bio);
    const amount = rate.trim().replace(',', '.');
    const activeSelection = selected.filter((id) => categories.data?.some((category) => category.id === id));
    if (validateFullName(cleanName) || validateSriLankaPhone(phone) || cleanArea.length < 2 || !cleanBio
        || !/^\d{1,8}(?:\.\d{1,2})?$/.test(amount) || Number(amount) <= 0 || (!approved && !activeSelection.length)) {
      setError(t('workerRequired'));
      return;
    }
    if (needsNic && (!profile?.id || !nic.data || nicSides.some((side) => !nic.data?.[side] && !nicImages[side]))) {
      setError(t('workerNicRequired'));
      return;
    }
    inFlight.current = true;
    setSaving(true);
    setError(undefined);
    try {
      if (needsNic && profile?.id) {
        const bucket = client.storage.from('worker-nic');
        for (const side of nicSides) {
          const image = nicImages[side];
          if (nic.data?.[side] || !image) continue;
          const bytes = toByteArray(image);
          if (bytes.byteLength > nicLimit) {
            setError(t('workerNicInvalid'));
            return;
          }
          const { error: uploadError } = await bucket.upload(`${profile.id}/${side}.jpg`, bytes.buffer as ArrayBuffer, {
            contentType: 'image/jpeg', cacheControl: '0', upsert: false,
          });
          if (uploadError) {
            await nic.refresh(true);
            setError(t('workerNicUploadFailed'));
            return;
          }
          setNicImages((current) => ({ ...current, [side]: undefined }));
        }
      }
      await saveWorkerRegistration({ fullName: cleanName, phone: toSriLankaE164(phone), workArea: cleanArea,
        hourlyRate: Number(amount), bio: cleanBio, categoryIds: activeSelection, avatarUri: photo });
      onSaved?.();
    } catch (error) {
      if (needsNic) await nic.refresh(true);
      setError(error instanceof Error && error.message === t('workerRegistrationUnavailable')
        ? error.message : t('authSaveProfileError'));
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  }

  return (
    <AuthScaffold showBack onBack={() => { if (!inFlight.current) onBack(); }} contentStyle={bottomPadding ? { paddingBottom: bottomPadding } : undefined}>
      <View style={styles.form}>
        <Text style={styles.title}>{t('workerApplicationTitle')}</Text>
        {!application ? <Text style={styles.text}>{t('workerApplicationInfo')}</Text> : null}
        <Pressable accessibilityRole="button" accessibilityLabel={t('tapChangePhoto')} style={styles.photoRow}
          disabled={saving} onPress={() => void selectPhoto()}>
          {photo ? <Image source={{ uri: photo }} style={styles.photo} /> : null}
          <Text style={styles.text}>{t('tapChangePhoto')}</Text>
        </Pressable>
        <Input label={t('fullNameLabel')} value={name} onChangeText={setName} maxLength={200} autoComplete="name" editable={!saving} />
        <Input label={t('phoneNumberLabel')} value={phone} onChangeText={(value) => setPhone(formatSriLankaLocalInput(value))}
          keyboardType="phone-pad" autoComplete="tel" editable={!saving} />
        <Input label={t('workerArea')} value={area} onChangeText={setArea} maxLength={120} editable={!saving} />
        <Input label={t('workerRate')} value={rate} onChangeText={setRate} maxLength={11} keyboardType="decimal-pad" editable={!saving} />
        <Input label={t('workerBio')} value={bio} onChangeText={setBio} maxLength={4000} multiline editable={!saving} />
        <Text style={styles.label}>{t('workerCategories')}</Text>
        {!approved ? <Text style={styles.text}>{t('workerCategoriesHint')}</Text> : null}
        {categories.loading ? <Text style={styles.text}>{t('loadingText')}</Text> : null}
        {categories.failed ? <Button label={t('retry')} variant="outline" onPress={() => void categories.refresh(true)} /> : null}
        {categories.data?.filter((category) => !approved || selected.includes(category.id)).map((category) => {
          const checked = selected.includes(category.id);
          const label = getCategoryLabel(category.slug, category.name, language);
          return <Pressable key={category.id} accessibilityRole="checkbox" accessibilityState={{ checked, disabled: approved || saving }}
            disabled={approved || saving}
            onPress={() => setSelected((current) => current.includes(category.id) ? current.filter((id) => id !== category.id)
              : current.length < 10 ? [...current, category.id] : current)} style={[styles.category, checked && styles.checked]}>
            <Text style={styles.text}>{label}{selected[0] === category.id ? ` · ${t('workerPrimaryCategory')}` : ''}</Text>
          </Pressable>;
        })}
        {needsNic ? (
          <Card surface="secondary" radius="lg" style={styles.nicCard}>
            <View style={styles.nicHeader}>
              <ShieldCheck size={21} color={Colors.primaryBright} />
              <Text style={styles.label}>{t('workerNicTitle')}</Text>
            </View>
            <Text style={styles.text}>{t('workerNicHelp')}</Text>
            {nic.loading ? <Text style={styles.text}>{t('loadingText')}</Text> : null}
            {nic.failed ? (
              <>
                <StatusBanner message={t('workerNicUnavailable')} />
                <Button label={t('retry')} variant="outline" loading={nic.refreshing} onPress={() => void nic.refresh(true)} />
              </>
            ) : null}
            {nic.data ? nicSides.map((side) => {
              const uploaded = nic.data?.[side];
              const selected = Boolean(nicImages[side]);
              const label = t(side === 'front' ? 'workerNicFront' : 'workerNicBack');
              return (
                <Pressable key={side} accessibilityRole="button" accessibilityLabel={label}
                  disabled={Boolean(uploaded || saving)} onPress={() => void selectNic(side)} style={styles.nicRow}>
                  <IdCard size={18} color={Colors.primary} />
                  <View style={styles.nicLabel}>
                    <Text style={styles.label}>{label}</Text>
                    <Text style={styles.text}>{t(uploaded ? 'workerNicUploaded' : selected ? 'workerNicSelected' : 'workerNicChoose')}</Text>
                  </View>
                  {uploaded || selected ? <CheckCircle2 size={18} color={Colors.success} /> : <Upload size={17} color={Colors.primaryBright} />}
                </Pressable>
              );
            }) : null}
          </Card>
        ) : null}
        <StatusBanner message={error} />
        <Button label={t(application ? 'saveChanges' : 'workerSubmit')} loading={saving}
          disabled={(!approved && !categories.data?.length) || (needsNic && !nic.data)} onPress={() => void save()} />
      </View>
    </AuthScaffold>
  );
}

const styles = StyleSheet.create({
  form: { gap: Spacing.md },
  title: { color: Colors.textPrimary, fontSize: Typography.sizes.h1, fontFamily: Typography.fonts.headingBold },
  label: { color: Colors.textPrimary, fontFamily: Typography.fonts.bodySemiBold },
  text: { color: Colors.textSecondary, fontFamily: Typography.fonts.bodyRegular },
  photoRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, paddingVertical: Spacing.sm },
  photo: { width: 60, height: 60, borderRadius: Radii.pill, backgroundColor: Colors.surface },
  category: { borderColor: Colors.border, borderWidth: 1, padding: Spacing.md, borderRadius: Radii.input },
  checked: { borderColor: Colors.primaryBright, backgroundColor: Colors.surfaceTint },
  nicCard: { gap: Spacing.md },
  nicHeader: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  nicRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, padding: Spacing.md, borderRadius: Radii.input, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.background },
  nicLabel: { flex: 1, gap: Spacing.xs },
});
