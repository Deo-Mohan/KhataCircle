/**
 * KhataCircle / KhataCircle — Wavy Ticket Edge SVG
 * Inspired by Uiverse.io ticket style.
 * Displays a tactile scalloped/wavy edge:
 * - Red on the left side for "YOU GAVE" transactions
 * - Green on the right side for "YOU GOT" transactions
 */

import React from 'react';
import { View, StyleSheet, ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';

interface WavyTicketEdgeProps {
  side: 'left' | 'right';
  color?: string;
  width?: number;
  style?: ViewStyle;
}

export const WavyTicketEdge: React.FC<WavyTicketEdgeProps> = ({
  side,
  color = side === 'left' ? '#EF4444' : '#10B981',
  width = 12,
  style,
}) => {
  const isRight = side === 'right';

  return (
    <View
      style={[
        styles.container,
        isRight ? styles.rightPosition : styles.leftPosition,
        { width },
        style,
      ]}
      pointerEvents="none"
    >
      <Svg
        width={width}
        height="100%"
        viewBox="0 0 16 96"
        preserveAspectRatio="none"
        style={isRight ? styles.flipHorizontal : undefined}
      >
        <Path
          d="M 8 0 
             Q 4 4.8, 8 9.6 
             T 8 19.2 
             Q 4 24, 8 28.8 
             T 8 38.4 
             Q 4 43.2, 8 48 
             T 8 57.6 
             Q 4 62.4, 8 67.2 
             T 8 76.8 
             Q 4 81.6, 8 86.4 
             T 8 96 
             L 0 96 
             L 0 0 
             Z"
          fill={color}
          stroke={color}
          strokeWidth={1.5}
          strokeLinecap="round"
        />
      </Svg>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    zIndex: 10,
    overflow: 'hidden',
  },
  leftPosition: {
    left: 0,
  },
  rightPosition: {
    right: 0,
  },
  flipHorizontal: {
    transform: [{ scaleX: -1 }],
  },
});
