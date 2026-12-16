/**
 * Small SVG charts drawn from real data. Thin marks with rounded data ends,
 * recessive axes, one sequential hue for intensity, tap-to-inspect values.
 */
import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import Svg, { Circle, Rect, Line, Text as SvgText } from 'react-native-svg';
import { useColors } from '@/theme/AppProvider';
import { T, Row, Dot } from './ui';
import { ISODate, WEEKDAYS_MIN, addDays, formatShortDate, parseISODate, startOfWeek, eachDay, endOfMonth, startOfMonth } from '@/lib/dates';

export function ProgressRing({
  value,
  size = 64,
  stroke = 7,
  color,
  track,
  children,
}: {
  value: number;
  size?: number;
  stroke?: number;
  color?: string;
  track?: string;
  children?: React.ReactNode;
}) {
  const c = useColors();
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(1, value || 0));
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ position: 'absolute' }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={track ?? c.surfaceAlt} strokeWidth={stroke} fill="none" />
        {pct > 0 ? (
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            stroke={color ?? c.primary}
            strokeWidth={stroke}
            fill="none"
            strokeLinecap="round"
            strokeDasharray={`${circ * pct} ${circ}`}
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        ) : null}
      </Svg>
      {children}
    </View>
  );
}

export interface BarSeries {
  name: string;
  color: string;
  values: number[];
}

/**
 * Grouped vertical bars (1–2 series). Tap a column to see its exact values.
 */
export function BarChart({
  labels,
  series,
  height = 150,
  width,
  detailLabels,
}: {
  labels: string[];
  series: BarSeries[];
  height?: number;
  width: number;
  /** Full labels for the tap tooltip (e.g. dates) */
  detailLabels?: string[];
}) {
  const c = useColors();
  const [sel, setSel] = useState<number | null>(null);
  const n = labels.length;
  const max = Math.max(1, ...series.flatMap((s) => s.values));
  const axisH = 18;
  const plotH = height - axisH;
  const colW = width / Math.max(1, n);
  const gap = 2;
  const barW = Math.max(3, Math.min(14, (colW * 0.62 - gap * (series.length - 1)) / series.length));
  const groupW = barW * series.length + gap * (series.length - 1);
  const showEvery = n > 14 ? Math.ceil(n / 7) : 1;

  return (
    <View>
      <View style={{ minHeight: 20, marginBottom: 6 }}>
        {sel !== null ? (
          <Row gap={12}>
            <T variant="caption" muted>
              {detailLabels?.[sel] ?? labels[sel]}
            </T>
            {series.map((s) => (
              <Row key={s.name} gap={4}>
                <Dot color={s.color} />
                <T variant="caption">
                  {s.name}: {s.values[sel]}
                </T>
              </Row>
            ))}
          </Row>
        ) : series.length > 1 ? (
          <Row gap={12}>
            {series.map((s) => (
              <Row key={s.name} gap={4}>
                <Dot color={s.color} />
                <T variant="caption" muted>
                  {s.name}
                </T>
              </Row>
            ))}
          </Row>
        ) : (
          <T variant="caption" faint>
            Tap a bar for details
          </T>
        )}
      </View>
      <View style={{ width, height }}>
        <Svg width={width} height={height}>
          <Line x1={0} x2={width} y1={plotH + 0.5} y2={plotH + 0.5} stroke={c.border} strokeWidth={1} />
          <Line x1={0} x2={width} y1={plotH / 2} y2={plotH / 2} stroke={c.border} strokeWidth={1} strokeDasharray="3 4" />
          <SvgText x={width} y={plotH / 2 - 4} fontSize={10} fill={c.textFaint} textAnchor="end">
            {String(Math.round(max / 2))}
          </SvgText>
          {labels.map((l, i) => {
            const x0 = i * colW + (colW - groupW) / 2;
            return (
              <React.Fragment key={i}>
                {sel === i ? <Rect x={i * colW + 1} y={0} width={colW - 2} height={plotH} rx={6} fill={c.surfaceAlt} /> : null}
                {series.map((s, si) => {
                  const v = s.values[i] ?? 0;
                  const h = v > 0 ? Math.max(3, (v / max) * (plotH - 8)) : 0;
                  return h > 0 ? <Rect key={si} x={x0 + si * (barW + gap)} y={plotH - h} width={barW} height={h} rx={Math.min(4, barW / 2)} fill={s.color} /> : null;
                })}
                {i % showEvery === 0 ? (
                  <SvgText x={i * colW + colW / 2} y={height - 4} fontSize={10.5} fill={sel === i ? c.text : c.textFaint} textAnchor="middle">
                    {l}
                  </SvgText>
                ) : null}
              </React.Fragment>
            );
          })}
        </Svg>
        <View style={{ position: 'absolute', left: 0, top: 0, width, height, flexDirection: 'row' }}>
          {labels.map((_, i) => (
            <Pressable key={i} style={{ width: colW, height }} onPress={() => setSel(sel === i ? null : i)} accessibilityLabel={`${detailLabels?.[i] ?? labels[i]}: ${series.map((s) => `${s.name} ${s.values[i]}`).join(', ')}`} />
          ))}
        </View>
      </View>
    </View>
  );
}

/** Sequential intensity: 0 = empty, then 4 steps of one hue. */
function intensityColor(base: string, v: number, max: number, empty: string) {
  if (v <= 0 || max <= 0) return empty;
  const steps = [0.3, 0.5, 0.75, 1];
  const idx = Math.min(3, Math.floor((v / max) * 3.999));
  const a = Math.round(steps[idx] * 255)
    .toString(16)
    .padStart(2, '0');
  return base + a;
}

/**
 * Month calendar heatmap. `values` maps ISO date → count; tap a day to see it.
 * `mode="binary"` colors done days, outlines missed ones (habit completion calendar).
 */
export function CalendarHeatmap({
  month,
  values,
  color,
  weekStartsOn = 1,
  width,
  missed,
  unit = 'activities',
  onDayPress,
  selected,
}: {
  month: ISODate;
  values: Record<string, number>;
  color: string;
  weekStartsOn?: number;
  width: number;
  missed?: Set<string>;
  unit?: string;
  onDayPress?: (d: ISODate) => void;
  selected?: ISODate | null;
}) {
  const c = useColors();
  const [sel, setSel] = useState<ISODate | null>(null);
  const first = startOfMonth(month);
  const last = endOfMonth(month);
  const gridStart = startOfWeek(first, weekStartsOn);
  const days = eachDay(gridStart, addDays(startOfWeek(last, weekStartsOn), 6));
  const cell = Math.floor(width / 7);
  const max = Math.max(1, ...Object.values(values));
  const headers = Array.from({ length: 7 }, (_, i) => WEEKDAYS_MIN[(i + weekStartsOn) % 7]);
  const active = selected !== undefined ? selected : sel;

  return (
    <View>
      <Row gap={0}>
        {headers.map((h, i) => (
          <View key={i} style={{ width: cell, alignItems: 'center' }}>
            <T variant="caption" faint>
              {h}
            </T>
          </View>
        ))}
      </Row>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', width: cell * 7, marginTop: 4 }}>
        {days.map((d) => {
          const inMonth = d >= first && d <= last;
          const v = values[d] ?? 0;
          const isMissed = missed?.has(d);
          const bg = inMonth ? intensityColor(color, v, max, c.surfaceAlt) : 'transparent';
          return (
            <Pressable
              key={d}
              disabled={!inMonth}
              onPress={() => (onDayPress ? onDayPress(d) : setSel(sel === d ? null : d))}
              accessibilityLabel={`${formatShortDate(d)}: ${v} ${unit}${isMissed ? ', missed' : ''}`}
              style={{ width: cell, height: cell, padding: 2 }}
            >
              <View
                style={{
                  flex: 1,
                  borderRadius: 8,
                  backgroundColor: bg,
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderWidth: active === d ? 2 : isMissed && inMonth ? 1.5 : 0,
                  borderColor: active === d ? c.text : c.danger + '99',
                  borderStyle: isMissed && active !== d ? 'dashed' : 'solid',
                }}
              >
                {inMonth ? (
                  <T variant="caption" color={v > 0 && v / max > 0.5 ? '#fff' : c.textMuted}>
                    {parseISODate(d).getDate()}
                  </T>
                ) : null}
              </View>
            </Pressable>
          );
        })}
      </View>
      {!onDayPress ? (
        <View style={{ minHeight: 20, marginTop: 6 }}>
          {sel ? (
            <T variant="caption" muted>
              {formatShortDate(sel)}: {values[sel] ?? 0} {unit}
              {missed?.has(sel) ? ' · missed' : ''}
            </T>
          ) : (
            <Row gap={6}>
              <T variant="caption" faint>
                Less
              </T>
              {[0, 1, 2, 3, 4].map((i) => (
                <View key={i} style={{ width: 12, height: 12, borderRadius: 3, backgroundColor: i === 0 ? c.surfaceAlt : intensityColor(color, i, 4, c.surfaceAlt) }} />
              ))}
              <T variant="caption" faint>
                More
              </T>
            </Row>
          )}
        </View>
      ) : null}
    </View>
  );
}

/** Horizontal ratio bars with labels (e.g. per-habit consistency, life areas). */
export function HBarList({ items, format }: { items: { label: string; value: number; max?: number; color: string; detail?: string }[]; format: (v: number) => string }) {
  const c = useColors();
  const max = Math.max(1e-9, ...items.map((i) => i.max ?? i.value));
  return (
    <View style={{ gap: 12 }}>
      {items.map((it, idx) => (
        <View key={idx}>
          <Row style={{ justifyContent: 'space-between', marginBottom: 5 }}>
            <Row gap={6} style={{ flex: 1 }}>
              <Dot color={it.color} />
              <T variant="label" numberOfLines={1} style={{ flex: 1 }}>
                {it.label}
              </T>
            </Row>
            <T variant="caption" muted>
              {format(it.value)}
              {it.detail ? ` · ${it.detail}` : ''}
            </T>
          </Row>
          <View style={{ height: 6, borderRadius: 3, backgroundColor: c.surfaceAlt, overflow: 'hidden' }}>
            <View style={{ width: `${Math.min(1, it.value / (it.max ?? max)) * 100}%`, height: 6, borderRadius: 3, backgroundColor: it.color }} />
          </View>
        </View>
      ))}
    </View>
  );
}
