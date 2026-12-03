import {
  Droplets,
  Hammer,
  HardHat,
  Paintbrush,
  Trees,
  Wind,
  Zap,
} from 'lucide-react-native';

export const CATEGORY_ICON_MAP: Record<string, typeof Zap> = {
  electrician: Zap,
  plumber: Droplets,
  carpenter: Hammer,
  painter: Paintbrush,
  gardener: Trees,
  contractor: HardHat,
  'ac-technician': Wind,
};
