import React, { useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  Briefcase,
  Check,
  ChevronRight,
  Home,
  LocateFixed,
  MapPin,
  Plus,
  Tag,
  Trash2,
  X,
} from 'lucide-react-native';
import { BottomSheetModal } from '@/components/ui/BottomSheetModal';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { StatusBanner } from '@/components/ui/StatusBanner';
import { COLOMBO_REGION, Colors, Radii, Spacing, Typography } from '@/constants/theme';
import type { TranslationKey } from '@/constants/translations';
import { useAppState } from '@/context/AppStateContext';
import { useLanguage } from '@/context/LanguageContext';
import { detectCurrentDeviceLocation } from '@/utils/locationHelper';
import { sanitizeTextInput } from '@/utils/validation';

interface LocationSheetProps {
  visible: boolean;
  onClose: () => void;
}

const PRESET_CHIPS: { id: 'home' | 'work' | 'moms' | 'custom'; key: TranslationKey }[] = [
  { id: 'home', key: 'chipHome' },
  { id: 'work', key: 'chipWork' },
  { id: 'moms', key: 'chipMomsPlace' },
  { id: 'custom', key: 'chipCustom' },
];

export function LocationSheet({ visible, onClose }: LocationSheetProps) {
  const { t } = useLanguage();
  const { savedAddresses, activeAddress, selectAddress, addAddress, removeAddress } = useAppState();

  const labelInputRef = useRef<TextInput>(null);

  const [addingMode, setAddingMode] = useState(false);
  const [label, setLabel] = useState(() => t('chipHome'));
  const [streetLine, setStreetLine] = useState('');
  const [coords, setCoords] = useState({
    latitude: COLOMBO_REGION.latitude,
    longitude: COLOMBO_REGION.longitude,
  });
  const [detecting, setDetecting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [sheetError, setSheetError] = useState<string | null>(null);
  const [labelError, setLabelError] = useState<string | null>(null);
  const [addressError, setAddressError] = useState<string | null>(null);

  const resetAddForm = () => {
    setAddingMode(false);
    setLabel(t('chipHome'));
    setStreetLine('');
    setSheetError(null);
    setLabelError(null);
    setAddressError(null);
  };

  const handleClose = () => {
    resetAddForm();
    onClose();
  };

  const handleDetectGps = async () => {
    setDetecting(true);
    setAddressError(null);
    setSheetError(null);
    try {
      const { result, error } = await detectCurrentDeviceLocation();
      if (error || !result) {
        setAddressError(error ?? t('errDetectGps'));
        return;
      }
      setCoords({ latitude: result.latitude, longitude: result.longitude });
      setStreetLine(result.address);
    } catch {
      setAddressError(t('errLocationAccess'));
    } finally {
      setDetecting(false);
    }
  };

  const handleSelectAddress = async (id: string) => {
    setSheetError(null);
    try {
      await selectAddress(id);
      handleClose();
    } catch {
      setSheetError(t('errSwitchAddress'));
    }
  };

  const handleRemoveAddress = async (id: string) => {
    setSheetError(null);
    try {
      await removeAddress(id);
    } catch {
      setSheetError(t('errRemoveAddress'));
    }
  };

  const handleSelectPresetChip = (chip: (typeof PRESET_CHIPS)[number]) => {
    setLabelError(null);
    if (chip.id === 'custom') {
      const isPreset = PRESET_CHIPS.some(
        (p) => p.id !== 'custom' && t(p.key).toLowerCase() === label.trim().toLowerCase()
      );
      if (isPreset || label.trim().toLowerCase() === 'home') {
        setLabel('');
      }
      setTimeout(() => labelInputRef.current?.focus(), 40);
      return;
    }
    setLabel(t(chip.key));
  };

  const handleSaveAddress = async () => {
    if (saving) return;
    const cleanLabel = sanitizeTextInput(label);
    const cleanLine = sanitizeTextInput(streetLine);

    let hasErr = false;
    if (!cleanLabel) {
      setLabelError(t('errAddressNameRequired'));
      hasErr = true;
    }
    if (cleanLine.length < 5) {
      setAddressError(t('errStreetAddressInvalid'));
      hasErr = true;
    }
    if (hasErr) return;

    setSaving(true);
    setAddressError(null);
    try {
      await addAddress({
        label: cleanLabel,
        line: cleanLine,
        latitude: coords.latitude,
        longitude: coords.longitude,
      });
      handleClose();
    } catch {
      setAddressError(t('errSaveAddress'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <BottomSheetModal visible={visible} onClose={handleClose} avoidKeyboard>
      <View style={styles.header}>
        <Text style={styles.title}>
          {addingMode ? t('addNewAddress') : t('savedAddresses')}
        </Text>
        <Pressable onPress={handleClose} style={styles.closeBtn} hitSlop={8}>
          <X size={18} color={Colors.textPrimary} strokeWidth={2} />
        </Pressable>
      </View>

      {!addingMode ? (
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.listContent}>
          {sheetError ? <StatusBanner message={sheetError} tone="error" /> : null}
          {savedAddresses.map((addr) => {
            const selected = addr.id === activeAddress.id;
            const lowerLabel = addr.label.toLowerCase();
            const IconComp =
              lowerLabel.includes('work') || lowerLabel.includes('office')
                ? Briefcase
                : lowerLabel.includes('home')
                  ? Home
                  : MapPin;
            return (
              <Pressable
                key={addr.id}
                onPress={() => void handleSelectAddress(addr.id)}
                style={[styles.addrCard, selected && styles.addrCardSelected]}>
                <View style={[styles.addrIcon, selected && styles.addrIconSelected]}>
                  <IconComp
                    size={18}
                    color={selected ? Colors.textInverse : Colors.primary}
                    strokeWidth={2}
                  />
                </View>
                <View style={styles.addrCopy}>
                  <Text numberOfLines={1} style={styles.addrLabel}>
                    {addr.label}
                  </Text>
                  <Text numberOfLines={2} style={styles.addrLine}>
                    {addr.line}
                  </Text>
                </View>
                <View style={styles.addrRight}>
                  {savedAddresses.length > 1 && !selected ? (
                    <Pressable
                      onPress={() => void handleRemoveAddress(addr.id)}
                      hitSlop={8}
                      style={styles.trashBtn}>
                      <Trash2 size={15} color={Colors.textMuted} />
                    </Pressable>
                  ) : null}
                  <View style={[styles.radio, selected && styles.radioSelected]}>
                    {selected ? <Check size={12} color={Colors.textInverse} strokeWidth={3} /> : null}
                  </View>
                </View>
              </Pressable>
            );
          })}

          <Pressable
            onPress={() => {
              setLabel(t('chipHome'));
              setAddingMode(true);
            }}
            style={({ pressed }) => [
              styles.addTrigger,
              pressed && styles.addTriggerPressed,
            ]}>
            <View style={styles.addPlusCircle}>
              <Plus size={18} color={Colors.textInverse} strokeWidth={2.4} />
            </View>
            <Text style={styles.addTriggerText}>{t('addNewAddress')}</Text>
            <ChevronRight size={17} color={Colors.primary} />
          </Pressable>
        </ScrollView>
      ) : (
        <ScrollView
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.addFormContent}>
          <Text style={styles.fieldGroupLabel}>{t('addressLabelTitle')}</Text>
          <View style={styles.chipsRow}>
            {PRESET_CHIPS.map((chip) => {
              const isCustomChip = chip.id === 'custom';
              const matchesPreset = PRESET_CHIPS.some(
                (p) => p.id !== 'custom' && t(p.key).toLowerCase() === label.trim().toLowerCase()
              );
              const active = isCustomChip
                ? !matchesPreset
                : label.trim().toLowerCase() === t(chip.key).toLowerCase();
              return (
                <Pressable
                  key={chip.id}
                  onPress={() => handleSelectPresetChip(chip)}
                  style={[styles.labelChip, active && styles.labelChipActive]}>
                  <Text style={[styles.labelChipText, active && styles.labelChipTextActive]}>
                    {t(chip.key)}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Input
            ref={labelInputRef}
            label={t('customNameLabel')}
            placeholder={t('customNamePlaceholder')}
            value={label}
            onChangeText={(txt) => {
              setLabel(txt);
              if (labelError) setLabelError(null);
            }}
            error={labelError}
            autoCapitalize="words"
            leftAdornment={<Tag size={17} color={Colors.textSecondary} />}
          />

          <Input
            label={t('streetAddressTitle')}
            placeholder={t('streetAddressPlaceholder')}
            value={streetLine}
            onChangeText={(txt) => {
              setStreetLine(txt);
              if (addressError) setAddressError(null);
            }}
            error={addressError}
            leftAdornment={<MapPin size={18} color={Colors.textSecondary} />}
          />

          <Pressable
            onPress={handleDetectGps}
            disabled={detecting}
            style={({ pressed }) => [
              styles.detectExternalBtn,
              pressed && styles.detectExternalBtnPressed,
            ]}>
            {detecting ? (
              <ActivityIndicator size="small" color={Colors.primaryBright} />
            ) : (
              <LocateFixed size={16} color={Colors.primaryBright} strokeWidth={2.2} />
            )}
            <Text style={styles.detectExternalText}>
              {detecting ? t('detecting') : t('detectLocation')}
            </Text>
          </Pressable>

          <View style={styles.addActions}>
            <Button
              label={t('cancel')}
              variant="outline"
              fullWidth={false}
              style={styles.cancelBtn}
              onPress={resetAddForm}
            />
            <Button
              label={t('saveAddress')}
              loading={saving}
              fullWidth={false}
              style={styles.saveBtn}
              onPress={() => void handleSaveAddress()}
            />
          </View>
        </ScrollView>
      )}
    </BottomSheetModal>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.lg,
    paddingBottom: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  title: {
    flex: 1,
    marginRight: Spacing.sm,
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.h3,
    color: Colors.textPrimary,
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
  },
  listContent: {
    padding: Spacing.xl,
    gap: Spacing.md,
  },
  addrCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    padding: Spacing.lg,
    borderRadius: Radii.card,
    borderWidth: 1.25,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  addrCardSelected: {
    borderColor: Colors.primaryBright,
    backgroundColor: Colors.surfaceTint,
  },
  addrIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: Colors.surfaceTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addrIconSelected: {
    backgroundColor: Colors.primaryBright,
  },
  addrCopy: {
    flex: 1,
    minWidth: 0,
  },
  addrLabel: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: Typography.sizes.body,
    color: Colors.textPrimary,
  },
  addrLine: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.caption,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  addrRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  trashBtn: {
    padding: 4,
  },
  radio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    borderColor: Colors.borderInput,
    backgroundColor: Colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioSelected: {
    borderColor: Colors.primaryBright,
    backgroundColor: Colors.primaryBright,
  },
  addTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingHorizontal: Spacing.lg,
    paddingVertical: 14,
    borderRadius: Radii.card,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
    backgroundColor: Colors.surfaceTint,
    marginTop: Spacing.xs,
  },
  addTriggerPressed: {
    backgroundColor: '#DBEAFE',
  },
  addPlusCircle: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: Colors.primaryBright,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addTriggerText: {
    flex: 1,
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: Typography.sizes.body,
    color: Colors.primary,
  },
  addFormContent: {
    padding: Spacing.xl,
    gap: Spacing.md,
  },
  fieldGroupLabel: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  labelChip: {
    paddingHorizontal: Spacing.md,
    paddingVertical: 7,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  labelChipActive: {
    backgroundColor: Colors.primaryBright,
    borderColor: Colors.primaryBright,
  },
  labelChipText: {
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: Typography.sizes.caption,
    color: Colors.textSecondary,
  },
  labelChipTextActive: {
    color: Colors.textInverse,
    fontFamily: Typography.fonts.bodySemiBold,
  },
  detectExternalBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 44,
    borderRadius: Radii.input,
    backgroundColor: Colors.surfaceTint,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
  },
  detectExternalBtnPressed: {
    backgroundColor: '#DBEAFE',
  },
  detectExternalText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.primary,
  },
  addActions: {
    flexDirection: 'row',
    gap: Spacing.md,
    marginTop: Spacing.sm,
  },
  cancelBtn: {
    flex: 1,
    minHeight: 52,
    height: undefined,
    paddingVertical: 12,
  },
  saveBtn: {
    flex: 1.3,
    minHeight: 52,
    height: undefined,
    paddingVertical: 12,
  },
});
