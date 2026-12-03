import React from 'react';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { Colors } from '@/constants/theme';

interface CategorySvgIconProps {
  slug: string;
  size?: number;
}

/**
 * Custom multi-color SVG icons for Uber-style Home category blocks.
 */
export function CategorySvgIcon({ slug, size = 34 }: CategorySvgIconProps) {
  switch (slug) {
    case 'electrician':
      return (
        <Svg width={size} height={size} viewBox="0 0 40 40" fill="none">
          <Circle cx="20" cy="20" r="17" fill="#FEF3C7" />
          <Path
            d="M22.5 7L12 22.5H19.5L17.5 33L28 17.5H20.5L22.5 7Z"
            fill={Colors.amber}
            stroke={Colors.primary}
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
        </Svg>
      );
    case 'plumber':
      return (
        <Svg width={size} height={size} viewBox="0 0 40 40" fill="none">
          <Circle cx="20" cy="20" r="17" fill="#DBEAFE" />
          <Path
            d="M20 9C20 9 12 18.2 12 23.5C12 27.9 15.6 31.5 20 31.5C24.4 31.5 28 27.9 28 23.5C28 18.2 20 9 20 9Z"
            fill={Colors.primaryBright}
          />
          <Path
            d="M16.5 24C16.5 26 18 27.5 20 27.5"
            stroke="#FFFFFF"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </Svg>
      );
    case 'carpenter':
      return (
        <Svg width={size} height={size} viewBox="0 0 40 40" fill="none">
          <Circle cx="20" cy="20" r="17" fill="#FFEDD5" />
          <Rect x="17.5" y="16" width="5" height="16" rx="2" fill="#9A3412" />
          <Path
            d="M11 12H26L29 15L26 18H11V12Z"
            fill={Colors.primary}
          />
          <Rect x="13" y="13.5" width="6" height="3" rx="1" fill="#93C5FD" />
        </Svg>
      );
    case 'painter':
      return (
        <Svg width={size} height={size} viewBox="0 0 40 40" fill="none">
          <Circle cx="20" cy="20" r="17" fill="#E0E7FF" />
          <Rect x="10" y="10" width="17" height="8" rx="3" fill={Colors.secondary} />
          <Path
            d="M27 14H30V19L20 22V25"
            stroke={Colors.primary}
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <Rect x="17.5" y="24" width="5" height="8" rx="2" fill={Colors.amber} />
        </Svg>
      );
    case 'gardener':
      return (
        <Svg width={size} height={size} viewBox="0 0 40 40" fill="none">
          <Circle cx="20" cy="20" r="17" fill="#D1FAE5" />
          <Path
            d="M20 31V18"
            stroke="#065F46"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
          <Path
            d="M20 21C14 21 10.5 16.5 11.5 10.5C17.5 10.5 21 14 20 21Z"
            fill={Colors.success}
          />
          <Path
            d="M20 19C20 13 24 9.5 29.5 10.5C29.5 16 25.5 19.5 20 19Z"
            fill={Colors.secondary}
          />
        </Svg>
      );
    case 'contractor':
      return (
        <Svg width={size} height={size} viewBox="0 0 40 40" fill="none">
          <Circle cx="20" cy="20" r="17" fill="#FEF3C7" />
          <Path
            d="M11 22C11 15.9 15 11.5 20 11.5C25 11.5 29 15.9 29 22H11Z"
            fill={Colors.amber}
          />
          <Rect x="9" y="21.5" width="22" height="3.5" rx="1.75" fill={Colors.primary} />
          <Rect x="18" y="11" width="4" height="9" rx="1.5" fill="#FDE68A" />
        </Svg>
      );
    case 'ac-technician':
      return (
        <Svg width={size} height={size} viewBox="0 0 40 40" fill="none">
          <Circle cx="20" cy="20" r="17" fill="#CCFBF1" />
          <Rect x="9" y="12" width="22" height="11" rx="3" fill={Colors.primary} />
          <Rect x="12" y="18.5" width="16" height="2" rx="1" fill="#BAE6FD" />
          <Path
            d="M14 26.5C14 28 13 29 13 30.5M20 26.5C20 28 20 29 20 30.5M26 26.5C26 28 27 29 27 30.5"
            stroke={Colors.secondary}
            strokeWidth="2.2"
            strokeLinecap="round"
          />
        </Svg>
      );
    default:
      return (
        <Svg width={size} height={size} viewBox="0 0 40 40" fill="none">
          <Circle cx="20" cy="20" r="17" fill={Colors.surfaceTint} />
          <Rect x="11" y="11" width="7.5" height="7.5" rx="2.5" fill={Colors.primary} />
          <Rect x="21.5" y="11" width="7.5" height="7.5" rx="2.5" fill={Colors.primaryBright} />
          <Rect x="11" y="21.5" width="7.5" height="7.5" rx="2.5" fill={Colors.secondary} />
          <Rect x="21.5" y="21.5" width="7.5" height="7.5" rx="2.5" fill={Colors.amber} />
        </Svg>
      );
  }
}
