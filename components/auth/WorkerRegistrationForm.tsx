import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useCallback, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { AuthScaffold } from '@/components/auth/AuthScaffold';
import { useFocusedBookingQuery } from '@/components/marketplace/useDirectBookings';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { StatusBanner } from '@/components/ui/StatusBanner';
import { Colors, Radii, Spacing, Typography } from '@/constants/theme';
import { getCategoryLabel } from '@/constants/translations';
import { useAuth } from '@/context/AuthContext';
import { useLanguage } from '@/context/LanguageContext';
import { formatSriLankaLocalInput, sanitizeTextInput, toSriLankaE164, validateFullName, validateSriLankaPhone } from '@/utils/validation';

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

export function WorkerRegistrationForm({ application, onBack, onSaved }: {
  application?: WorkerApplication;
  onBack: () => void;
  onSaved?: () => void;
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
  const inFlight = useRef(false);
  const approved = application?.verification === 'approved';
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
    inFlight.current = true;
    setSaving(true);
    setError(undefined);
    try {
      await saveWorkerRegistration({ fullName: cleanName, phone: toSriLankaE164(phone), workArea: cleanArea,
        hourlyRate: Number(amount), bio: cleanBio, categoryIds: activeSelection, avatarUri: photo });
      onSaved?.();
    } catch (error) {
      setError(error instanceof Error && error.message === t('workerRegistrationUnavailable')
        ? error.message : t('authSaveProfileError'));
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  }

  return (
    <AuthScaffold showBack onBack={() => { if (!inFlight.current) onBack(); }}>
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
        <StatusBanner message={error} />
        <Button label={t(application ? 'saveChanges' : 'workerSubmit')} loading={saving}
          disabled={!approved && !categories.data?.length} onPress={() => void save()} />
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
});
