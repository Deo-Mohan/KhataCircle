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
