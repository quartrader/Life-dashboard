import { Pressable, View } from 'react-native';
import { useColors } from '@/theme/AppProvider';
import { T, Row } from './ui';
import { ISODate, WEEKDAYS_MIN, addDays, eachDay, endOfMonth, parseISODate, startOfMonth, startOfWeek } from '@/lib/dates';

/** Month grid with up to 3 colored dots per day. */
export function MonthGrid({
  month,
  selected,
  today,
  markers,
  onSelect,
  weekStartsOn,
  width,
}: {
  month: ISODate;
  selected: ISODate;
  today: ISODate;
  markers: Record<string, string[]>;
  onSelect: (d: ISODate) => void;
  weekStartsOn: number;
  width: number;
}) {
  const c = useColors();
  const first = startOfMonth(month);
  const last = endOfMonth(month);
  const days = eachDay(startOfWeek(first, weekStartsOn), addDays(startOfWeek(last, weekStartsOn), 6));
  const cell = Math.floor(width / 7);
  return (
    <View>
      <Row gap={0}>
        {Array.from({ length: 7 }, (_, i) => (
          <View key={i} style={{ width: cell, alignItems: 'center', paddingBottom: 4 }}>
            <T variant="caption" faint>
              {WEEKDAYS_MIN[(i + weekStartsOn) % 7]}
            </T>
          </View>
        ))}
      </Row>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', width: cell * 7 }}>
        {days.map((d) => {
          const inMonth = d >= first && d <= last;
          const isSel = d === selected;
          const isToday = d === today;
          const dots = markers[d] ?? [];
          return (
            <Pressable key={d} onPress={() => onSelect(d)} style={{ width: cell, height: cell * 0.92, alignItems: 'center', paddingTop: 4 }} accessibilityLabel={`${d}${dots.length ? `, ${dots.length} items` : ''}`}>
              <View
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 16,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: isSel ? c.primary : isToday ? c.primarySoft : 'transparent',
                }}
              >
                <T variant="label" color={isSel ? c.onPrimary : !inMonth ? c.textFaint : isToday ? c.primary : c.text}>
                  {parseISODate(d).getDate()}
                </T>
              </View>
              <Row gap={3} style={{ marginTop: 3, height: 6 }}>
                {dots.slice(0, 3).map((col, i) => (
                  <View key={i} style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: inMonth ? col : c.border }} />
                ))}
              </Row>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
