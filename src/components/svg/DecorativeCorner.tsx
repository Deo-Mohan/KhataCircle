/**
 * KhataCircle — DecorativeCorner Component
 * Faithful implementation of Uiverse.io by marcelodolza:
 * Repeating interlocking diagonal wavy ribbons with 3D drop-shadows,
 * bounded by smooth scalloped wavy corners instead of rigid squares.
 *
 * Implemented using pure native SVG paths for 100% Android, iOS, and Web compatibility
 * (avoiding react-native-svg <Pattern> issues on Android native canvas).
 */

import React, { useId, useMemo } from 'react';
import { View, StyleSheet, ViewStyle } from 'react-native';
import Svg, { Rect, Path, Defs, ClipPath, G } from 'react-native-svg';

export type DecorativeCornerVariant = 'receive' | 'pay' | 'brand' | 'neutral' | 'accent' | 'uiverse';

interface DecorativeCornerProps {
  variant?: DecorativeCornerVariant;
  size?: number;
  tileSize?: number;
  position?: 'top-right' | 'bottom-left' | 'both';
  c1?: string;
  c2?: string;
  opacity?: number;
  style?: ViewStyle;
}

const variantColorMap: Record<DecorativeCornerVariant, { c1: string; c2: string }> = {
  // marcelodolza Uiverse signature palette: warm peach & deep twilight indigo
  brand: {
    c1: '#f8b195',
    c2: '#355c7d',
  },
  uiverse: {
    c1: '#f8b195',
    c2: '#355c7d',
  },
  receive: {
    c1: '#A7F3D0',
    c2: '#065F46',
  },
  pay: {
    c1: '#FECDD3',
    c2: '#9F1239',
  },
  neutral: {
    c1: '#E2E8F0',
    c2: '#475569',
  },
  accent: {
    c1: '#FDE68A',
    c2: '#B45309',
  },
};

/**
 * Generates an undulating wavy path cutting diagonally across the corner,
 * replacing the rigid square boundary with smooth wavy scallops.
 */
function getWavyDiagonalPaths(
  size: number,
  isTopRight: boolean,
  amplitude = 8,
  waves = 3.5
): { clipD: string; edgeD: string } {
  const steps = Math.round(waves * 2);
  const dt = 1 / steps;
  let waveCurve = '';

  for (let i = steps - 1; i >= 0; i--) {
    const tNext = i * dt;
    const tMid = (i + 0.5) * dt;
    const sign = i % 2 === 0 ? 1 : -1;

    const nextBaseX = tNext * size;
    const nextBaseY = tNext * size;
    const midBaseX = tMid * size;
    const midBaseY = tMid * size;

    // Normal vector perpendicular to diagonal (-1, 1) normalized
    const ctrlX = midBaseX - sign * amplitude * 0.7071;
    const ctrlY = midBaseY + sign * amplitude * 0.7071;

    waveCurve += `Q ${ctrlX.toFixed(2)} ${ctrlY.toFixed(2)}, ${nextBaseX.toFixed(2)} ${nextBaseY.toFixed(2)} `;
  }

  const edgeD = `M ${size} ${size} ` + waveCurve;

  let clipD = '';
  if (isTopRight) {
    clipD = `M 0 0 L ${size} 0 L ${size} ${size} ` + waveCurve + 'Z';
  } else {
    clipD = `M 0 0 L 0 ${size} L ${size} ${size} ` + waveCurve + 'Z';
  }

  return { clipD, edgeD };
}

export const DecorativeCorner: React.FC<DecorativeCornerProps> = ({
  variant = 'brand',
  size = 140,
  tileSize: customTileSize,
  position = 'top-right',
  c1: customC1,
  c2: customC2,
  opacity = 0.5,
  style,
}) => {
  const uniqueId = useId().replace(/:/g, '_');
  const palette = variantColorMap[variant] || variantColorMap.brand;
  const c1 = customC1 || palette.c1;
  const c2 = customC2 || palette.c2;

  // Tile size controls wave ribbon frequency (approx 3 tiles per corner size)
  const tileSize = customTileSize || Math.max(38, Math.round(size / 3));

  const isTopRight = position === 'top-right' || position === 'both';
  const isBottomLeft = position === 'bottom-left' || position === 'both';

  // Intervals from Uiverse marcelodolza CSS specification
  const intervals = useMemo(
    () => [
      { r1: 0.0, r2: 0.04, color: c1 },
      { r1: 0.04, r2: 0.14, color: c2 },
      { r1: 0.14, r2: 0.24, color: c1 },
      { r1: 0.24, r2: 0.34, color: c2 },
      { r1: 0.34, r2: 0.44, color: c1 },
      { r1: 0.44, r2: 0.56, color: c2 },
      { r1: 0.56, r2: 0.66, color: c1 },
      { r1: 0.66, r2: 0.76, color: c2 },
      { r1: 0.76, r2: 0.86, color: c1 },
      { r1: 0.86, r2: 0.96, color: c2 },
    ],
    [c1, c2]
  );

  // Pre-generate grid cells with pure native SVG paths for 100% Android/iOS/Web reliability
  const patternElements = useMemo(() => {
    const elements: React.ReactNode[] = [];
    const cols = Math.ceil(size / tileSize) + 1;
    const rows = Math.ceil(size / tileSize) + 1;

    for (let row = -1; row < rows; row++) {
      for (let col = -1; col < cols; col++) {
        const keyPrefix = `cell_${col}_${row}`;
        const x0 = col * tileSize;
        const y0 = row * tileSize;
        const x1 = x0 + tileSize;
        const y1 = y0 + tileSize;

        // 1. Cell background
        elements.push(
          <Rect
            key={`${keyPrefix}_bg`}
            x={x0}
            y={y0}
            width={tileSize}
            height={tileSize}
            fill={c1}
          />
        );

        // 2. Center B (bottom-left) at (x0, y1)
        intervals.forEach((item, i) => {
          const r1 = item.r1 * tileSize;
          const r2 = item.r2 * tileSize;
          const d =
            r1 === 0
              ? `M ${x0} ${(y1 - r2).toFixed(2)} A ${r2.toFixed(2)} ${r2.toFixed(2)} 0 0 1 ${(x0 + r2).toFixed(2)} ${y1} L ${x0} ${y1} Z`
              : `M ${x0} ${(y1 - r2).toFixed(2)} A ${r2.toFixed(2)} ${r2.toFixed(2)} 0 0 1 ${(x0 + r2).toFixed(2)} ${y1} L ${(x0 + r1).toFixed(2)} ${y1} A ${r1.toFixed(2)} ${r1.toFixed(2)} 0 0 0 ${x0} ${(y1 - r1).toFixed(2)} Z`;

          elements.push(
            <Path
              key={`${keyPrefix}_b_${i}`}
              d={d}
              fill={item.color}
            />
          );
        });

        // Center B subtle center shadow
        const bShadowR = 0.04 * tileSize;
        elements.push(
          <Path
            key={`${keyPrefix}_b_sh`}
            d={`M ${x0} ${(y1 - bShadowR).toFixed(2)} A ${bShadowR.toFixed(2)} ${bShadowR.toFixed(2)} 0 0 1 ${(x0 + bShadowR).toFixed(2)} ${y1} L ${x0} ${y1} Z`}
            fill="rgba(0,0,0,0.32)"
          />
        );

        // 3. Center A (top-right) at (x1, y0)
        intervals.forEach((item, i) => {
          const r1 = item.r1 * tileSize;
          const r2 = item.r2 * tileSize;
          const d =
            r1 === 0
              ? `M ${x1} ${(y0 + r2).toFixed(2)} A ${r2.toFixed(2)} ${r2.toFixed(2)} 0 0 1 ${(x1 - r2).toFixed(2)} ${y0} L ${x1} ${y0} Z`
              : `M ${x1} ${(y0 + r2).toFixed(2)} A ${r2.toFixed(2)} ${r2.toFixed(2)} 0 0 1 ${(x1 - r2).toFixed(2)} ${y0} L ${(x1 - r1).toFixed(2)} ${y0} A ${r1.toFixed(2)} ${r1.toFixed(2)} 0 0 0 ${x1} ${(y0 + r1).toFixed(2)} Z`;

          elements.push(
            <Path
              key={`${keyPrefix}_a_${i}`}
              d={d}
              fill={item.color}
            />
          );
        });

        // 4. Center A 3D drop shadow bands along outer arc (r ≈ 0.94 - 1.03)
        const rS1 = 0.94 * tileSize;
        const rS2 = 0.97 * tileSize;
        const rS3 = 1.0 * tileSize;
        const rS4 = 1.03 * tileSize;
        const dSh1 = `M ${x1} ${(y0 + rS3).toFixed(2)} A ${rS3.toFixed(2)} ${rS3.toFixed(2)} 0 0 1 ${(x1 - rS3).toFixed(2)} ${y0} L ${(x1 - rS1).toFixed(2)} ${y0} A ${rS1.toFixed(2)} ${rS1.toFixed(2)} 0 0 0 ${x1} ${(y0 + rS1).toFixed(2)} Z`;
        const dSh2 = `M ${x1} ${(y0 + rS4).toFixed(2)} A ${rS4.toFixed(2)} ${rS4.toFixed(2)} 0 0 1 ${(x1 - rS4).toFixed(2)} ${y0} L ${(x1 - rS2).toFixed(2)} ${y0} A ${rS2.toFixed(2)} ${rS2.toFixed(2)} 0 0 0 ${x1} ${(y0 + rS2).toFixed(2)} Z`;

        elements.push(
          <Path
            key={`${keyPrefix}_a_sh1`}
            d={dSh1}
            fill="rgba(0,0,0,0.22)"
          />
        );
        elements.push(
          <Path
            key={`${keyPrefix}_a_sh2`}
            d={dSh2}
            fill="rgba(0,0,0,0.28)"
          />
        );
      }
    }

    return elements;
  }, [size, tileSize, c1, c2, intervals]);

  const renderWavyCornerSvg = (topRightMode: boolean) => {
    const { clipD, edgeD } = getWavyDiagonalPaths(size, topRightMode, 8, 3.5);
    const clipId = `wavy-clip-${topRightMode ? 'tr' : 'bl'}-${uniqueId}`;

    return (
      <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <Defs>
          {/* Wavy Scalloped ClipPath: Replaces rigid square edge with undulating waves */}
          <ClipPath id={clipId}>
            <Path d={clipD} />
          </ClipPath>
        </Defs>

        {/* Wavy-clipped marcelodolza ribbon pattern with 3D drop-shadows */}
        <G clipPath={`url(#${clipId})`}>
          {patternElements}
        </G>

        {/* Crisp wavy contour edge accents */}
        <Path
          d={edgeD}
          stroke={c2}
          strokeWidth={2}
          strokeOpacity={0.65}
          fill="none"
        />
        <Path
          d={edgeD}
          stroke={c1}
          strokeWidth={1}
          strokeOpacity={0.9}
          fill="none"
        />
      </Svg>
    );
  };

  return (
    <>
      {isTopRight && (
        <View
          style={[styles.topRightContainer, { width: size, height: size, opacity }, style]}
          pointerEvents="none"
        >
          {renderWavyCornerSvg(true)}
        </View>
      )}

      {isBottomLeft && (
        <View
          style={[styles.bottomLeftContainer, { width: size, height: size, opacity }, style]}
          pointerEvents="none"
        >
          {renderWavyCornerSvg(false)}
        </View>
      )}
    </>
  );
};

const styles = StyleSheet.create({
  topRightContainer: {
    position: 'absolute',
    top: 0,
    right: 0,
    overflow: 'hidden',
    borderTopRightRadius: 16,
    zIndex: 0,
  },
  bottomLeftContainer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    overflow: 'hidden',
    borderBottomLeftRadius: 16,
    zIndex: 0,
  },
});
