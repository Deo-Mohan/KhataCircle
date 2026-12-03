import React from 'react';
import { View, ViewStyle } from 'react-native';
import Svg, { Path, Circle } from 'react-native-svg';

interface IconProps {
  size?: number;
  color?: string;
  style?: ViewStyle;
}

/**
 * Clean arrow up-right indicating money given / liability / debit
 */
export const ArrowGaveIcon: React.FC<IconProps> = ({ size = 20, color = '#EF4444', style }) => {
  return (
    <View style={[{ width: size, height: size }, style]}>
      <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
        <Path
          d="M7 17L17 7M17 7H9M17 7V15"
          stroke={color}
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>
    </View>
  );
};

/**
 * Clean arrow down-left indicating money received / asset / credit
 */
export const ArrowReceivedIcon: React.FC<IconProps> = ({ size = 20, color = '#10B981', style }) => {
  return (
    <View style={[{ width: size, height: size }, style]}>
      <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
        <Path
          d="M17 7L7 17M7 17H15M7 17V9"
          stroke={color}
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>
    </View>
  );
};

/**
 * Geometric KhataCircle mark
 */
export const HubMarkIcon: React.FC<IconProps> = ({ size = 24, color = '#4F46E5', style }) => {
  return (
    <View style={[{ width: size, height: size }, style]}>
      <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
        <Circle cx="12" cy="12" r="9" stroke={color} strokeWidth="2" strokeDasharray="3 3" />
        <Circle cx="12" cy="12" r="4.5" fill={color} />
        <Circle cx="6" cy="12" r="2" fill="#10B981" />
        <Circle cx="18" cy="12" r="2" fill="#EF4444" />
      </Svg>
    </View>
  );
};

/**
 * QR Code Icon for UPI payment buttons
 */
export const QrCodeIcon: React.FC<IconProps> = ({ size = 20, color = '#4F46E5', style }) => {
  return (
    <View style={[{ width: size, height: size }, style]}>
      <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
        {/* Top-left finder */}
        <Path d="M3 3H9V9H3V3Z" stroke={color} strokeWidth="2" strokeLinejoin="round" />
        <Path d="M5.5 5.5H6.5V6.5H5.5V5.5Z" fill={color} />
        {/* Top-right finder */}
        <Path d="M15 3H21V9H15V3Z" stroke={color} strokeWidth="2" strokeLinejoin="round" />
        <Path d="M17.5 5.5H18.5V6.5H17.5V5.5Z" fill={color} />
        {/* Bottom-left finder */}
        <Path d="M3 15H9V21H3V15Z" stroke={color} strokeWidth="2" strokeLinejoin="round" />
        <Path d="M5.5 17.5H6.5V18.5H5.5V17.5Z" fill={color} />
        {/* Data modules */}
        <Path d="M14 14H16V16H14V14Z" fill={color} />
        <Path d="M18 14H20V18H18V14Z" fill={color} />
        <Path d="M14 18H18V20H14V20Z" fill={color} />
        <Path d="M11 5H13M11 9H13M5 11V13M9 11V13M15 11H17M11 15V19" stroke={color} strokeWidth="1.5" strokeLinecap="round" />
      </Svg>
    </View>
  );
};

/**
 * WhatsApp Wired-Lineal Circle Logo (from wired-lineal-2543-logo-whatsapp-morph-circle.svg)
 */
export const WhatsAppLogoIcon: React.FC<{ size?: number; style?: ViewStyle }> = ({ size = 20, style }) => {
  return (
    <View style={[{ width: size, height: size }, style]}>
      <Svg width={size} height={size} viewBox="0 0 430 430" fill="none">
        <Circle cx={215} cy={215} r={167.5} fill="#2ca58d" />
        <Path
          fill="#2ca58d"
          opacity={0.5}
          d="M298.007 360.518c-15.208 4.542-31.323 6.981-48.007 6.981-92.508 0-167.5-74.992-167.5-167.5 0-62.305 34.018-116.664 84.493-145.518C97.881 75.12 47.5 139.176 47.5 214.999c0 92.508 74.992 167.5 167.5 167.5 30.203 0 58.538-7.993 83.007-21.981"
        />
        <Circle cx={215} cy={215} r={167.5} stroke="#121331" strokeWidth={7} />
        <Path
          fill="#ebe6ef"
          d="M180.326 152.926c-1.672-2.341-10.364 5.874-19.343 18.291s-1.098 37.635 17.528 56.261l29.037 29.038c18.626 18.626 43.796 26.41 56.117 17.336 12.322-9.074 20.728-17.575 18.77-19.008s-7.88-5.731-13.229-9.647-11.033-8.024-12.657-9.218c-1.623-1.194-6.161 1.003-10.077 4.919s-8.549 5.636-10.316 3.869l-22.638-22.638-23.306-23.307c-2.149-2.149-.717-7.068 3.2-10.984 3.916-3.917 6.017-8.597 4.68-10.412a1763 1763 0 0 0-8.597-11.796c-3.343-4.633-7.45-10.364-9.169-12.704"
        />
        <Path
          fill="#ebe6ef"
          fillRule="evenodd"
          clipRule="evenodd"
          d="M219.5 117.75c-53.575 0-97.006 43.431-97.006 97.006 0 21.369 6.898 41.098 18.591 57.12l2.549 3.493-5.967 31.756 28.936-10.901 4.11 2.397c14.324 8.352 30.981 13.141 48.787 13.141 53.575 0 97.006-43.431 97.006-97.006S273.075 117.75 219.5 117.75m-117.006 97.006c0-64.621 52.385-117.006 117.006-117.006s117.006 52.385 117.006 117.006c0 64.62-52.385 117.006-117.006 117.006-19.715 0-38.315-4.884-54.631-13.513l-48.424 15.126 5.957-53.312c-12.569-18.655-19.908-41.137-19.908-65.307"
        />
        <Path
          stroke="#121331"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={7}
          d="M180.326 152.926c-1.672-2.341-10.364 5.874-19.343 18.291s-1.098 37.635 17.528 56.261l29.037 29.038c18.626 18.626 43.796 26.41 56.118 17.336 12.321-9.074 20.727-17.575 18.769-19.008s-7.88-5.731-13.229-9.647-11.033-8.024-12.657-9.218c-1.623-1.194-6.161 1.003-10.077 4.919s-8.549 5.636-10.316 3.869l-22.638-22.638-23.306-23.307c-2.149-2.149-.717-7.068 3.2-10.984 3.916-3.917 6.017-8.597 4.68-10.412a1763 1763 0 0 0-8.597-11.796c-3.343-4.633-7.45-10.364-9.169-12.704"
        />
        <Path
          stroke="#121331"
          strokeLinejoin="round"
          strokeWidth={7}
          clipRule="evenodd"
          d="M219.5 117.75c-53.575 0-97.006 43.431-97.006 97.006 0 21.369 6.898 41.098 18.591 57.12l2.549 3.493-5.967 31.756 28.936-10.901 4.11 2.397c14.324 8.352 30.981 13.141 48.787 13.141 53.575 0 97.006-43.431 97.006-97.006S273.075 117.75 219.5 117.75Zm-117.006 97.006c0-64.621 52.385-117.006 117.006-117.006s117.006 52.385 117.006 117.006c0 64.62-52.385 117.006-117.006 117.006-19.715 0-38.315-4.884-54.631-13.513l-48.424 15.126 5.957-53.312c-12.569-18.655-19.908-41.137-19.908-65.307Z"
        />
      </Svg>
    </View>
  );
};

/**
 * Telegram Wired-Flat Circle Logo (from wired-flat-2559-logo-telegram.svg)
 */
export const TelegramLogoIcon: React.FC<{ size?: number; style?: ViewStyle }> = ({ size = 20, style }) => {
  return (
    <View style={[{ width: size, height: size }, style]}>
      <Svg width={size} height={size} viewBox="0 0 430 430" fill="none">
        <Circle cx={215} cy={215} r={167.5} fill="#4bb3fd" />
        <Path
          fill="#4bb3fd"
          opacity={0.5}
          d="M298.007 360.518c-15.208 4.542-31.323 6.981-48.007 6.981-92.508 0-167.5-74.992-167.5-167.5 0-62.305 34.018-116.664 84.493-145.518C97.881 75.12 47.5 139.176 47.5 214.999c0 92.508 74.992 167.5 167.5 167.5 30.203 0 58.538-7.993 83.007-21.981"
        />
        <Path
          fill="#ebe6ef"
          d="m142.609 233.296 25.897 81.974c.679 2.151 3.4 2.811 4.989 1.211l39.147-39.417 7.858-27.511h-19L276 159l-115.5 44-24 12z"
        />
        <Path
          fill="#cbd5e1"
          d="m168.506 315.27-25.897-81.974L136.5 215l24-12L276 159l-74.5 90.553h-26.377l-4.915 67.582a2.96 2.96 0 0 1-1.702-1.865"
        />
        <Path
          fill="#ebe6ef"
          d="m258.319 302.139 45.286-166.375c1.088-3.997-2.877-7.507-6.712-5.943l-200.23 81.647c-4.426 1.805-4.04 8.196.572 9.453l45.374 12.375 108.38-59.609-75.866 75.866 75.415 55.305c2.829 2.074 6.86.666 7.781-2.719"
        />
      </Svg>
    </View>
  );
};

/**
 * Google Wired-Lineal Circle Logo (from wired-lineal-2557-logo-google-morph-circle.svg)
 */
export const GoogleLogoIcon: React.FC<{ size?: number; style?: ViewStyle }> = ({ size = 24, style }) => {
  return (
    <View style={[{ width: size, height: size }, style]}>
      <Svg width={size} height={size} viewBox="0 0 430 430" fill="none">
        <Circle cx={215} cy={215} r={167.5} fill="#ebe6ef" />
        <Path
          fill="#4bb3fd"
          d="M320.35 236.498A108 108 0 0 0 322.5 215c0-7.362-.74-14.552-2.15-21.498v-.002H223.6v43h46.494c-5.143 13.169-14.871 24.042-27.222 30.656l35.841 34.437c21.053-15.516 36.244-38.526 41.637-65.093z"
        />
        <Path
          fill="#f24c00"
          d="m158.564 197.319-38.681-32.456C137.903 130.749 173.736 107.5 215 107.5c26.44 0 50.65 9.545 69.373 25.377l-34.155 34.627c-9.837-7.306-22.023-11.629-35.218-11.629-26.495 0-48.92 17.427-56.436 41.444"
        />
        <Path
          fill="#ffc738"
          d="M119.883 164.862C111.977 179.832 107.5 196.893 107.5 215c0 18.731 4.791 36.344 13.214 51.679l38.429-32.245A59 59 0 0 1 155.875 215c0-6.159.942-12.098 2.689-17.681z"
        />
        <Path
          fill="#2ca58d"
          d="m284.347 297.145-34.428-34.428c-9.785 7.173-21.857 11.408-34.919 11.408-25.846 0-47.818-16.583-55.857-39.69l-38.429 32.245c18.275 33.27 53.647 55.82 94.286 55.82 26.427 0 50.628-9.536 69.347-25.355"
        />
        <Circle cx={215} cy={215} r={167.5} stroke="#121331" strokeWidth={7} />
        <Path
          stroke="#121331"
          strokeLinejoin="round"
          strokeWidth={7}
          d="M320.35 236.498A108 108 0 0 0 322.5 215c0-7.362-.74-14.552-2.15-21.498v-.002H223.6v43h46.494c-8.6 22.023-30.025 37.625-55.094 37.625-32.654 0-59.125-26.471-59.125-59.125s26.471-59.125 59.125-59.125c13.195 0 25.381 4.323 35.218 11.629l34.155-34.627C265.65 117.045 241.44 107.5 215 107.5c-59.371 0-107.5 48.129-107.5 107.5S155.629 322.5 215 322.5c52.008 0 95.389-36.932 105.35-86z"
        />
      </Svg>
    </View>
  );
};

/**
 * Vertical Bar Chart Illustration (from wired-lineal-153-bar-chart-vertical-grow.svg)
 */
export const BarChartGrowIcon: React.FC<{ size?: number; isDark?: boolean; style?: ViewStyle }> = ({
  size = 84,
  isDark = false,
  style,
}) => {
  const stroke = isDark ? '#E2E8F0' : '#121331';
  const baseline = isDark ? '#64748B' : '#3a3347';
  return (
    <View style={[{ width: size, height: size }, style]}>
      <Svg width={size} height={size} viewBox="0 0 430 431" fill="none">
        <Path fill="#ffc738" d="M80 246h70v130H80z" />
        <Path fill="#f24c00" d="M180 141h70v235h-70z" />
        <Path fill="#f28ba8" d="M280 56h70v320h-70z" />
        <Path fill="#e11d48" opacity={0.35} d="M350 56h-35v320h35z" />
        <Path fill="#c2410c" opacity={0.35} d="M250 141h-35v235h35z" />
        <Path fill="#d97706" opacity={0.35} d="M150 246h-35v130h35z" />
        <Path stroke={baseline} strokeLinecap="round" strokeLinejoin="round" strokeWidth={7} d="M375 376H55" />
        <Path stroke={stroke} strokeLinejoin="round" strokeWidth={7} d="M80 246h70v130H80zm100-105h70v235h-70zm100-85h70v320h-70z" />
      </Svg>
    </View>
  );
};

/**
 * Piggy Bank Illustration (from wired-lineal-453-piggy-bank.svg)
 */
export const PiggyBankIllustration: React.FC<{ size?: number; isDark?: boolean; style?: ViewStyle }> = ({
  size = 112,
  isDark = false,
  style,
}) => {
  const stroke = isDark ? '#E2E8F0' : '#121331';
  return (
    <View style={[{ width: size, height: size }, style]}>
      <Svg width={size} height={size} viewBox="0 0 430 430" fill="none">
        <Path
          fill="#f28ba8"
          d="M386 230.25v19c0 10.6-8.6 19.3-19.3 19.3h-5.1c-4.7 22.1-15.7 42-31.2 57.4-7.9 7.9-17 14.7-27 20v37.8h-22.7c-8 0-14.4-6.4-14.4-14.4v-11.1c-1.1.2-2.3.3-3.5.5-4.4.5-9 .8-13.6.8h-35.6c-6.2 0-12.2-.5-18.2-1.4-1.2-.2-2.3-.4-3.4-.6v26.2h-22.7c-8 0-14.4-6.4-14.4-14.4v-26c-33.6-20-56.1-56.7-56.1-98.7 0-31.7 12.9-60.4 33.6-81.2 16-16 37.4-27.6 64.2-32.9l80.3-23.6c14.8-10.4 35.9-12.3 53.6-10.5-23.3 18.2-21.8 50-21.8 50 23.8 14.5 42 37.4 50.3 64.6h7.6c10.7 0 19.4 8.6 19.4 19.2"
        />
        <Path
          fill="#e11d48"
          opacity={0.35}
          d="M172.4 369.35v-26c-33.6-20-56.1-56.7-56.1-98.7 0-31.7 12.9-60.4 33.6-81.2 16-16 37.4-27.6 64.2-32.9h-17.4c-26.8 5.3-48.2 16.9-64.2 32.9-20.8 20.8-33.6 49.5-33.6 81.2 0 41.9 22.5 78.6 56.1 98.7v26c0 7.9 6.4 14.4 14.4 14.4h17.4c-8 0-14.4-6.4-14.4-14.4"
        />
        <Path
          fill="#ffc738"
          d="M229.7 46.25c-28.2 0-51 22.8-51 51s22.8 51 51 51 51-22.8 51-51-22.9-51-51-51"
        />
        <Path
          fill="#d97706"
          opacity={0.35}
          d="M188.6 97.25c0-26.5 20.2-48.2 46-50.8-1.6-.2-3.3-.2-5-.2-28.2 0-51 22.8-51 51s22.8 51 51 51c1.7 0 3.4-.1 5-.2-25.8-2.6-46-24.3-46-50.8"
        />
        <Path
          stroke={stroke}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={7}
          d="M192.1 357.45c7 1.4 14.2 2 21.6 2h35.6c5.8 0 11.5-.4 17.1-1.3m-163.6-147H83.9s-25.6-.9-25.6-27.6c0-24 33.3-23.1 33.3-2.2 0 17.4-22.9 16.9-22.9 16.9H44m235.9-92.1c14.8-10.4 33-11.5 50.7-9.7-23.3 18.2-21.8 50-21.8 50 23.8 14.5 42 37.4 50.3 64.6h7.6c10.6 0 19.3 8.6 19.3 19.3v19c0 10.6-8.6 19.3-19.3 19.3h-5.1c-4.7 22.1-15.7 41.9-31.2 57.4-7.9 7.9-17 14.7-27 20v37.7h-22.7c-8 0-14.4-6.5-14.4-14.4v-25.2m-74.2 0v39.6h-22.7c-8 0-14.4-6.5-14.4-14.4v-26c-33.6-20-56.1-56.7-56.1-98.7 0-31.7 12.9-60.4 33.6-81.2 16-16 36.6-27.3 59.7-31.6"
        />
        <Path
          stroke={stroke}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={7}
          d="M229.7 46.25c-28.2 0-51 22.8-51 51s22.8 51 51 51 51-22.8 51-51-22.9-51-51-51m-35.7 114s7.1-3.5 34.6-3.5 37 3.5 37 3.5"
        />
        <Circle cx={303.4} cy={191.65} r={10.2} fill={stroke} />
      </Svg>
    </View>
  );
};

/**
 * Minimal 3-Node Share Network Icon (hollow nodes + connecting strokes)
 */
export const ShareNetworkIcon: React.FC<IconProps> = ({ size = 20, color = '#0F172A', style }) => {
  return (
    <View style={[{ width: size, height: size }, style]}>
      <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
        <Circle cx="18" cy="5.5" r="2.75" stroke={color} strokeWidth="2" />
        <Circle cx="6" cy="12" r="2.75" stroke={color} strokeWidth="2" />
        <Circle cx="18" cy="18.5" r="2.75" stroke={color} strokeWidth="2" />
        <Path
          d="M8.45 10.67L15.55 6.83M8.45 13.33L15.55 17.17"
          stroke={color}
          strokeWidth="2"
          strokeLinecap="round"
        />
      </Svg>
    </View>
  );
};

/**
 * Minimal Users / Groups Silhouette Icon
 */
export const GroupsUsersIcon: React.FC<IconProps> = ({ size = 20, color = '#0F172A', style }) => {
  return (
    <View style={[{ width: size, height: size }, style]}>
      <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
        <Circle cx="9.5" cy="7.5" r="3" stroke={color} strokeWidth="2" />
        <Path
          d="M3.5 19C3.5 15.96 6.19 13.5 9.5 13.5C12.81 13.5 15.5 15.96 15.5 19"
          stroke={color}
          strokeWidth="2"
          strokeLinecap="round"
        />
        <Circle cx="16.5" cy="9" r="2.25" stroke={color} strokeWidth="1.9" />
        <Path
          d="M16.5 14C18.95 14 21 15.8 21 18.2"
          stroke={color}
          strokeWidth="1.9"
          strokeLinecap="round"
        />
      </Svg>
    </View>
  );
};

/**
 * Minimal Members Icon (Circle members badge)
 */
export const MembersIcon: React.FC<IconProps> = ({ size = 20, color = '#0F172A', style }) => {
  return (
    <View style={[{ width: size, height: size }, style]}>
      <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
        <Circle cx="12" cy="8" r="3.2" stroke={color} strokeWidth="2" />
        <Path
          d="M6.5 19C6.5 15.96 8.96 13.5 12 13.5C15.04 13.5 17.5 15.96 17.5 19"
          stroke={color}
          strokeWidth="2"
          strokeLinecap="round"
        />
        <Path
          d="M19 8V12M17 10H21"
          stroke={color}
          strokeWidth="1.9"
          strokeLinecap="round"
        />
      </Svg>
    </View>
  );
};

/**
 * Minimal Circular Repeat / Recurring Icon
 */
export const RecurringRepeatIcon: React.FC<IconProps> = ({ size = 20, color = '#0F172A', style }) => {
  return (
    <View style={[{ width: size, height: size }, style]}>
      <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
        <Path
          d="M17 2.5L20.5 6L17 9.5"
          stroke={color}
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <Path
          d="M4 11V9C4 7.34 5.34 6 7 6H20"
          stroke={color}
          strokeWidth="2"
          strokeLinecap="round"
        />
        <Path
          d="M7 21.5L3.5 18L7 14.5"
          stroke={color}
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <Path
          d="M20 13V15C20 16.66 18.66 18 17 18H4"
          stroke={color}
          strokeWidth="2"
          strokeLinecap="round"
        />
      </Svg>
    </View>
  );
};

/**
 * Minimal Circular Reset Arrow Icon (for Reset App Lock)
 */
export const ResetArrowIcon: React.FC<IconProps> = ({ size = 18, color = '#DC2626', style }) => {
  return (
    <View style={[{ width: size, height: size }, style]}>
      <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
        <Path
          d="M3 12C3 7.03 7.03 3 12 3C15.18 3 17.97 4.65 19.57 7.15"
          stroke={color}
          strokeWidth="2"
          strokeLinecap="round"
        />
        <Path
          d="M20 3.5V7.5H16"
          stroke={color}
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <Path
          d="M21 12C21 16.97 16.97 21 12 21C8.82 21 6.03 19.35 4.43 16.85"
          stroke={color}
          strokeWidth="2"
          strokeLinecap="round"
        />
      </Svg>
    </View>
  );
};

/**
 * Clean Pushpin SVG Icon (for SlideActionCard Pin / Unpin without text)
 */
export const PinActionIcon: React.FC<IconProps & { filled?: boolean }> = ({
  size = 22,
  color = '#D97706',
  filled = false,
  style,
}) => {
  return (
    <View style={[{ width: size, height: size }, style]}>
      <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
        <Path
          d="M15.5 3.5L20.5 8.5L18.5 10.5L17.5 9.5L13.5 13.5L14.5 16.5L13 18L9.5 14.5L4.5 19.5L3.5 20.5L4.5 19.5L9.5 14.5L6 11L7.5 9.5L10.5 10.5L14.5 6.5L13.5 5.5L15.5 3.5Z"
          fill={filled ? color : 'none'}
          stroke={color}
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>
    </View>
  );
};

/**
 * Clean Trash Bin SVG Icon (for SlideActionCard Delete without text)
 */
export const TrashActionIcon: React.FC<IconProps> = ({
  size = 22,
  color = '#EF4444',
  style,
}) => {
  return (
    <View style={[{ width: size, height: size }, style]}>
      <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
        <Path
          d="M4 7H20"
          stroke={color}
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <Path
          d="M9.5 4H14.5C15.05 4 15.5 4.45 15.5 5V7H8.5V5C8.5 4.45 8.95 4 9.5 4Z"
          stroke={color}
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <Path
          d="M6.5 7L7.4 18.5C7.48 19.62 8.42 20.5 9.54 20.5H14.46C15.58 20.5 16.52 19.62 16.6 18.5L17.5 7"
          stroke={color}
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <Path
          d="M10.25 11V16.5M13.75 11V16.5"
          stroke={color}
          strokeWidth="1.9"
          strokeLinecap="round"
        />
      </Svg>
    </View>
  );
};

/**
 * Clean Ledger Book / Khata SVG Icon (for Personal Khata tab)
 */
export const PersonalLedgerIcon: React.FC<IconProps> = ({
  size = 16,
  color = '#0F172A',
  style,
}) => {
  return (
    <View style={[{ width: size, height: size }, style]}>
      <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
        <Path
          d="M5 4.5C5 3.67 5.67 3 6.5 3H18.5C19.33 3 20 3.67 20 4.5V19.5C20 20.33 19.33 21 18.5 21H6.5C5.67 21 5 20.33 5 19.5V4.5Z"
          stroke={color}
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <Path
          d="M9 3V21"
          stroke={color}
          strokeWidth="1.9"
          strokeLinecap="round"
        />
        <Path
          d="M12.5 8H16.5M12.5 12H16.5M12.5 16H15"
          stroke={color}
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      </Svg>
    </View>
  );
};

/**
 * Clean Camera SVG Icon (for Profile & Customer photo picker badges)
 */
export const CameraIcon: React.FC<IconProps> = ({
  size = 13,
  color = '#FFFFFF',
  style,
}) => {
  return (
    <View style={[{ width: size, height: size }, style]}>
      <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
        <Path
          d="M4 8.5C4 7.4 4.9 6.5 6 6.5H8.2L9.7 4.5C10.08 4 10.67 3.7 11.3 3.7H12.7C13.33 3.7 13.92 4 14.3 4.5L15.8 6.5H18C19.1 6.5 20 7.4 20 8.5V18C20 19.1 19.1 20 18 20H6C4.9 20 4 19.1 4 18V8.5Z"
          stroke={color}
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <Circle
          cx="12"
          cy="13"
          r="3.5"
          stroke={color}
          strokeWidth="2"
        />
      </Svg>
    </View>
  );
};

/**
 * Clean minimal Pencil / Edit icon
 */
export const EditPencilIcon: React.FC<IconProps> = ({ size = 14, color = '#4F46E5', style }) => {
  return (
    <View style={[{ width: size, height: size }, style]}>
      <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
        <Path
          d="M16.5 3.5a2.121 2.121 0 1 1 3 3L7 19l-4 1 1-4L16.5 3.5z"
          stroke={color}
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>
    </View>
  );
};

/**
 * Clean Copy / Clipboard icon
 */
export const CopyClipboardIcon: React.FC<IconProps> = ({ size = 16, color = '#4F46E5', style }) => {
  return (
    <View style={[{ width: size, height: size }, style]}>
      <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
        <Path
          d="M9 9H19C20.1 9 21 9.9 21 11V19C21 20.1 20.1 21 19 21H9C7.9 21 7 20.1 7 19V11C7 9.9 7.9 9 9 9Z"
          stroke={color}
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <Path
          d="M5 15H4C2.9 15 2 14.1 2 13V5C2 3.9 2.9 3 4 3H14C15.1 3 16 3.9 16 5V6"
          stroke={color}
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>
    </View>
  );
};

/**
 * Clean WhatsApp-style speech bubble icon
 */
export const WhatsAppBubbleIcon: React.FC<IconProps> = ({ size = 16, color = '#FFFFFF', style }) => {
  return (
    <View style={[{ width: size, height: size }, style]}>
      <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
        <Path
          d="M21 11.5C21 16.47 16.97 20.5 12 20.5C10.35 20.5 8.8 20.06 7.47 19.28L3 20.5L4.26 16.23C3.46 14.84 3 13.23 3 11.5C3 6.53 7.03 2.5 12 2.5C16.97 2.5 21 6.53 21 11.5Z"
          stroke={color}
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <Path
          d="M9.2 8.8C9 8.4 8.8 8.4 8.6 8.4C8.4 8.4 8.1 8.4 7.9 8.6C7.6 8.9 7.2 9.4 7.2 10.2C7.2 11 7.8 11.8 7.9 11.9C8 12.1 9.2 14 11.1 14.8C12.7 15.5 13 15.4 13.4 15.3C13.8 15.2 14.6 14.7 14.8 14.2C15 13.7 15 13.3 14.9 13.2C14.8 13.1 14.6 13 14.3 12.9C14 12.7 12.6 12 12.4 12C12.2 11.9 12 11.9 11.8 12.2C11.6 12.5 11.2 13 11 13.1C10.9 13.3 10.7 13.3 10.4 13.2C10.1 13 9.2 12.7 8.1 11.7"
          stroke={color}
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>
    </View>
  );
};
