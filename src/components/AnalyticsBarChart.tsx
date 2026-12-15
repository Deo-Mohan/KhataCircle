/**
 * KhataCircle — High-Fidelity SVG Analytics Bar Chart
 * Inspired by modern Recharts UI with CartesianGrid, Legends, Axis Labels, and Stacked/Grouped Bars.
 * Built with react-native-svg for seamless iOS, Android, and Web rendering.
 */

import React, { useState } from 'react';
import { View, Text, StyleSheet, LayoutChangeEvent, Platform } from 'react-native';
import Svg, { Rect, Line, Text as SvgText, G } from 'react-native-svg';
import { formatCurrency, getCurrencySymbol, getActiveCurrency } from '../utils/money';
import { useApp } from '../context/AppContext';
import { EmptyGraphIllustration } from './EmptyGraphIllustration';

export interface BarChartSeries {
  key: string;
  label: string;
  color: string;
}

export interface BarChartDataPoint {
  monthLabel: string; // e.g. "Jan", "Feb", "Mar"
  fullDate?: Date | string;
  values: Record<string, number>; // e.g. { gave: 1200, got: 800 } or { A: 300, B: 200, C: 350 }
}

interface AnalyticsBarChartProps {
  data: BarChartDataPoint[];
  series: BarChartSeries[];
  mode?: 'grouped' | 'stacked';
  height?: number;
  yAxisLabel?: string;
  xAxisLabel?: string;
}

export const AnalyticsBarChart: React.FC<AnalyticsBarChartProps> = ({
  data,
  series,
  mode = 'grouped',
  height = 240,
  yAxisLabel = 'Amount',
  xAxisLabel = 'Month',
}) => {
  const { colors } = useApp();
  const sym = getCurrencySymbol();
  const [containerWidth, setContainerWidth] = useState<number>(340);
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);

  const onLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    if (w > 0 && Math.abs(w - containerWidth) > 5) {
      setContainerWidth(w);
    }
  };

  if (!data || data.length === 0) {
    return (
      <View style={[styles.emptyContainer, { height, backgroundColor: colors.surface2 }]}>
        <EmptyGraphIllustration size={80} />
        <Text style={[styles.emptyText, { color: colors.inkSecondary }]}>
          No monthly activity recorded yet.
        </Text>
      </View>
    );
  }

  // Margins
  const marginLeft = 48;
  const marginRight = 16;
  const marginTop = 20;
  const marginBottom = 34;

  const chartWidth = Math.max(containerWidth - marginLeft - marginRight, 120);
  const chartHeight = Math.max(height - marginTop - marginBottom, 100);

  // Calculate Max Value for Y Scale
  let maxVal = 0;
  for (const dp of data) {
    if (mode === 'stacked') {
      const sum = series.reduce((acc, s) => acc + (dp.values[s.key] || 0), 0);
      if (sum > maxVal) maxVal = sum;
    } else {
      for (const s of series) {
        const val = dp.values[s.key] || 0;
        if (val > maxVal) maxVal = val;
      }
    }
  }

  // Ensure minimum scale headroom
  maxVal = Math.max(maxVal * 1.15, 100);

  // Y-axis ticks (4 ticks: 0, 33%, 66%, 100%)
  const yTicks = [0, maxVal * 0.33, maxVal * 0.66, maxVal];

  const formatShortAmount = (val: number): string => {
    const isInr = getActiveCurrency().grouping === 'indian';
    if (isInr) {
      if (val >= 10000000) return `${sym}${(val / 10000000).toFixed(1)}Cr`;
      if (val >= 100000) return `${sym}${(val / 100000).toFixed(1)}L`;
    } else if (val >= 1000000) {
      return `${sym}${(val / 1000000).toFixed(1)}M`;
    }
    if (val >= 1000) return `${sym}${Math.round(val / 1000)}k`;
    return `${sym}${Math.round(val)}`;
  };

  const count = data.length;
  const slotWidth = chartWidth / count;
  const barPadding = Math.max(slotWidth * 0.2, 4);
  const activeSlotWidth = slotWidth - barPadding;

  const selectedPoint = selectedIndex !== null && data[selectedIndex] ? data[selectedIndex] : null;

  return (
    <View
      style={[
        styles.wrapper,
        { backgroundColor: colors.surface2, borderColor: colors.borderSubtle, borderWidth: 1 },
      ]}
      onLayout={onLayout}
    >
      {/* Legend & Tooltip Header */}
      <View style={styles.topRow}>
        <View style={styles.legendRow}>
          {series.map((s) => (
            <View key={s.key} style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: s.color }]} />
              <Text style={[styles.legendText, { color: colors.inkSecondary }]}>{s.label}</Text>
            </View>
          ))}
          {yAxisLabel ? <Text style={[styles.unitText, { color: colors.inkTertiary }]}>({yAxisLabel})</Text> : null}
        </View>

        {selectedPoint ? (
          <View
            style={[
              styles.tooltipPill,
              { backgroundColor: colors.surface1, borderColor: colors.borderSubtle },
            ]}
          >
            <Text style={[styles.tooltipMonth, { color: colors.inkPrimary }]}>{selectedPoint.monthLabel}:</Text>
            {series.map((s) => (
              <Text key={s.key} style={[styles.tooltipVal, { color: s.color }]}>
                {formatCurrency(selectedPoint.values[s.key] || 0)}
              </Text>
            ))}
          </View>
        ) : null}
      </View>

      {/* SVG Canvas */}
      <Svg width={containerWidth} height={height}>
        {/* Horizontal Cartesian Grid Lines */}
        {yTicks.map((tickVal, idx) => {
          const yPos = marginTop + chartHeight - (tickVal / maxVal) * chartHeight;
          return (
            <G key={`grid_${idx}`}>
              <Line
                x1={marginLeft}
                y1={yPos}
                x2={marginLeft + chartWidth}
                y2={yPos}
                stroke={colors.borderSubtle}
                strokeWidth={1}
                strokeDasharray={idx === 0 ? undefined : '3, 3'}
              />
              <SvgText
                x={marginLeft - 8}
                y={yPos + 4}
                fontSize={9.5}
                fontWeight="600"
                fill={colors.inkTertiary}
                textAnchor="end"
              >
                {formatShortAmount(tickVal)}
              </SvgText>
            </G>
          );
        })}

        {/* Data Bars */}
        {data.map((dp, i) => {
          const slotX = marginLeft + i * slotWidth + barPadding / 2;
          const isSelected = selectedIndex === i;

          if (mode === 'stacked') {
            let currentStackedY = marginTop + chartHeight;
            const pressProps =
              Platform.OS === 'web'
                ? ({ onClick: () => setSelectedIndex(isSelected ? null : i) } as Record<string, unknown>)
                : { onPress: () => setSelectedIndex(isSelected ? null : i) };

            return (
              <G
                key={`stacked_${i}`}
                {...pressProps}
              >
                {isSelected && (
                  <Rect
                    x={slotX - 2}
                    y={marginTop}
                    width={activeSlotWidth + 4}
                    height={chartHeight}
                    fill="rgba(59, 130, 246, 0.08)"
                    rx={6}
                  />
                )}
                {series.map((s, sIdx) => {
                  const val = dp.values[s.key] || 0;
                  const bHeight = Math.max((val / maxVal) * chartHeight, val > 0 ? 3 : 0);
                  const bY = currentStackedY - bHeight;
                  currentStackedY = bY;
                  const isTopSegment = sIdx === series.length - 1 || sIdx === 0;

                  return (
                    <Rect
                      key={`${s.key}_${i}`}
                      x={slotX}
                      y={bY}
                      width={activeSlotWidth}
                      height={bHeight}
                      fill={s.color}
                      rx={isTopSegment ? 4 : 0}
                    />
                  );
                })}
                {/* X Axis Label */}
                <SvgText
                  x={slotX + activeSlotWidth / 2}
                  y={marginTop + chartHeight + 18}
                  fontSize={10.5}
                  fontWeight={isSelected ? '800' : '600'}
                  fill={isSelected ? colors.inkPrimary : colors.inkSecondary}
                  textAnchor="middle"
                >
                  {dp.monthLabel}
                </SvgText>
              </G>
            );
          } else {
            // Grouped bars side-by-side
            const numSeries = series.length;
            const singleBarWidth = Math.max(activeSlotWidth / numSeries, 4);

            const pressProps =
              Platform.OS === 'web'
                ? ({ onClick: () => setSelectedIndex(isSelected ? null : i) } as Record<string, unknown>)
                : { onPress: () => setSelectedIndex(isSelected ? null : i) };

            return (
              <G
                key={`grouped_${i}`}
                {...pressProps}
              >
                {isSelected && (
                  <Rect
                    x={slotX - 3}
                    y={marginTop}
                    width={activeSlotWidth + 6}
                    height={chartHeight}
                    fill="rgba(59, 130, 246, 0.08)"
                    rx={6}
                  />
                )}
                {series.map((s, sIdx) => {
                  const val = dp.values[s.key] || 0;
                  const bHeight = Math.max((val / maxVal) * chartHeight, val > 0 ? 3 : 0);
                  const bX = slotX + sIdx * singleBarWidth;
                  const bY = marginTop + chartHeight - bHeight;

                  return (
                    <Rect
                      key={`${s.key}_${i}`}
                      x={bX}
                      y={bY}
                      width={Math.max(singleBarWidth - 2, 2)}
                      height={bHeight}
                      fill={s.color}
                      rx={4}
                    />
                  );
                })}
                {/* X Axis Label */}
                <SvgText
                  x={slotX + activeSlotWidth / 2}
                  y={marginTop + chartHeight + 18}
                  fontSize={10.5}
                  fontWeight={isSelected ? '800' : '600'}
                  fill={isSelected ? colors.inkPrimary : colors.inkSecondary}
                  textAnchor="middle"
                >
                  {dp.monthLabel}
                </SvgText>
              </G>
            );
          }
        })}
      </Svg>

      <Text style={[styles.axisFootnote, { color: colors.inkTertiary }]}>
        {xAxisLabel} • Tap any month for detailed figures
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    width: '100%',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    paddingVertical: 12,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    marginBottom: 8,
    flexWrap: 'wrap',
    gap: 8,
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  legendDot: {
    width: 9,
    height: 9,
    borderRadius: 4.5,
  },
  legendText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#475569',
  },
  unitText: {
    fontSize: 10.5,
    color: '#94A3B8',
    fontStyle: 'italic',
  },
  tooltipPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#F8FAFC',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  tooltipMonth: {
    fontSize: 11,
    fontWeight: '800',
    color: '#0F172A',
  },
  tooltipVal: {
    fontSize: 11,
    fontWeight: '700',
  },
  axisFootnote: {
    fontSize: 10,
    fontWeight: '600',
    color: '#94A3B8',
    textAlign: 'center',
    marginTop: 4,
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: 16,
    gap: 8,
    padding: 16,
  },
  emptyText: {
    fontSize: 12,
    color: '#94A3B8',
    fontWeight: '500',
  },
});
