import { useEffect, useMemo, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { I18nManager, Modal, Pressable, ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { Easing, FadeIn, FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { dateLocale, useI18n } from '@/i18n';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, radius, space } from '@/theme/tokens';
import { Button, IconButton } from './Button';
import { GlassBackground, GlassSurface } from './glass';
import { LiquidPane, snapApp, type Snapshot } from './glass/Liquid';
import { Text } from './Text';
import { tick } from './haptics';
import { allowed, dayOf, monthGrid, onDay, sameDay, shiftMonth } from './calendar';
import { scrollFor } from './direction';

export type PickerMode = 'date' | 'time' | 'datetime';
type Request = { mode: PickerMode; value: Date; min?: Date; max?: Date; years?: boolean; done: (d: Date | null) => void };
type Shown = Request & { id: number; snap: Snapshot | null };

let show: ((r: Request) => void | Promise<void>) | null = null;

/**
 * The app's own calendar, in its glass, as a promise: the chosen value, or null when put away. `years` opens on the
 * list of years (a birthday is decades back). PickerHost, in the root layout, draws it.
 */
export function openPicker(r: Omit<Request, 'done'>): Promise<Date | null> {
  return new Promise((done) => {
    if (!show) { done(null); return; }
    show({ ...r, done });
  });
}

export function PickerHost() {
  const [req, setReq] = useState<Shown | null>(null);
  const seq = useRef(0);
  useEffect(() => {
    // a picture of the screen first, for the glass to look through
    show = async (r) => { const snap = await snapApp(); seq.current += 1; setReq({ ...r, id: seq.current, snap }); };
    return () => { show = null; };
  }, []);
  if (!req) return null;
  const finish = (d: Date | null) => { setReq(null); req.snap?.image.dispose(); req.done(d); };
  return (
    <Modal transparent visible animationType="none" statusBarTranslucent navigationBarTranslucent onRequestClose={() => finish(null)}>
      <Sheet key={req.id} req={req} finish={finish} />
    </Modal>
  );
}

const STEP = 15;   // minutes between the times on offer

function Sheet({ req, finish }: { req: Shown; finish: (d: Date | null) => void }) {
  const { c, still } = useTheme();
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const [value, setValue] = useState(req.value);
  const [view, setView] = useState({ year: req.value.getFullYear(), month: req.value.getMonth() });
  const [years, setYears] = useState(!!req.years && req.mode !== 'time');
  const today = useMemo(() => new Date(), []);
  const hasDate = req.mode !== 'time';
  const hasTime = req.mode !== 'date';

  const grid = useMemo(() => monthGrid(view.year, view.month), [view]);
  const weekdays = useMemo(() => Array.from({ length: 7 }, (_, i) => new Date(2026, 10, 29 + i).toLocaleDateString(dateLocale(), { weekday: 'narrow' })), []);
  const monthTitle = new Date(view.year, view.month, 1).toLocaleDateString(dateLocale(), { month: 'long', year: 'numeric' });
  const prev = shiftMonth(view.year, view.month, -1);
  const next = shiftMonth(view.year, view.month, 1);
  const canPrev = !req.min || new Date(prev.year, prev.month + 1, 0) >= dayOf(req.min);
  const canNext = !req.max || new Date(next.year, next.month, 1) <= req.max;

  // the times of the chosen day, every quarter of an hour; those before the earliest moment can't be picked
  const times = useMemo(() => Array.from({ length: (24 * 60) / STEP }, (_, i) => {
    const d = new Date(value.getFullYear(), value.getMonth(), value.getDate(), 0, i * STEP);
    return { d, off: (!!req.min && d < req.min) || (!!req.max && d > req.max) };
  }), [value, req.min, req.max]);
  const timeRow = useRef<ComponentRef<typeof ScrollView>>(null);
  const chosenTime = Math.floor((value.getHours() * 60 + value.getMinutes()) / STEP);
  // opens with the chosen time in sight. Right to left the earliest time is at the right end, and a scroll position is
  // counted from the left, so it waits for the strip's sizes (Audit #2 Issue 23)
  const strip = useRef({ view: 0, content: 0, placed: false });
  const placeTimes = (size: { view?: number; content?: number }) => {
    const m = Object.assign(strip.current, size);
    if (!hasTime || m.placed || !m.view || !m.content) return;
    m.placed = true;
    timeRow.current?.scrollTo({ x: scrollFor(chosenTime * 92 - 120, m.content, m.view, I18nManager.isRTL), animated: false });
  };

  const firstYear = req.min ? req.min.getFullYear() : today.getFullYear() - 100;
  const lastYear = req.max ? req.max.getFullYear() : today.getFullYear() + 10;
  const yearList = useMemo(() => Array.from({ length: lastYear - firstYear + 1 }, (_, i) => lastYear - i), [firstYear, lastYear]);

  const pickDay = (d: Date) => {
    tick();
    const moved = onDay(value, d);
    setValue(req.min && moved < req.min ? new Date(req.min) : moved);
  };

  const heading = hasDate ? value.toLocaleDateString(dateLocale(), { weekday: 'short', day: 'numeric', month: 'short' }) : '';
  const clock = value.toLocaleTimeString(dateLocale(), { hour: 'numeric', minute: '2-digit' });
  const night = c.scheme === 'dark';
  // through the glass the screen shows, frosted; without a picture of it, the solid card
  const snap = req.snap;
  const tint: [number, number, number, number] = night ? [0.08, 0.16, 0.18, 0.42] : [1, 1, 0.98, 0.3];
  // the glass is measured where it stands, so it fades in rather than rising
  const rise = still ? undefined : snap ? FadeIn.duration(220) : FadeInDown.duration(320).easing(Easing.bezier(0.16, 1, 0.3, 1)).withInitialValues({ transform: [{ translateY: 16 }] });

  return (
    <View style={styles.fill}>
      <Animated.View entering={still ? undefined : FadeIn.duration(200)} style={StyleSheet.absoluteFill}>
        <Pressable style={[styles.fill, { backgroundColor: c.backdrop }, snap && styles.lighter]} onPress={() => finish(null)} accessibilityLabel={t('Cancel')} />
      </Animated.View>
      <View pointerEvents="box-none" style={[styles.wrap, { paddingTop: insets.top + space[4], paddingBottom: insets.bottom + space[4] }]}>
        <Animated.View entering={rise} style={styles.box} accessibilityViewIsModal>
          <GlassSurface variant="card" surface={snap ? 'rgba(255,255,255,0)' : c.ground} style={styles.card}>
            {snap && <LiquidPane snap={snap} radius={radius.card} tint={tint} />}
            <GlassBackground color={c.lg.card}>
            {/* what's chosen so far, large, as the website's dialogs title themselves */}
            <View style={styles.head}>
              {hasDate && <Text variant="caption" tone="ink3">{value.getFullYear()}</Text>}
              <Text style={[styles.title, { color: c.ink }]} accessibilityRole="header">
                {hasDate && hasTime ? `${heading} · ${clock}` : hasDate ? heading : clock}
              </Text>
            </View>

            {hasDate && (
              <>
                <View style={styles.monthRow}>
                  <IconButton name="back" label={t('Previous month')} size={18} diameter={38} bare={false} disabled={years || !canPrev} onPress={() => setView(prev)} />
                  <Pressable accessibilityRole="button" accessibilityLabel={t('Choose the year')} onPress={() => { tick(); setYears((y) => !y); }} style={styles.monthTitle} hitSlop={8}>
                    <Text variant="heading">{years ? String(view.year) : monthTitle}</Text>
                  </Pressable>
                  <IconButton name="forward" label={t('Next month')} size={18} diameter={38} bare={false} disabled={years || !canNext} onPress={() => setView(next)} />
                </View>

                {years ? (
                  <ScrollView style={styles.years} contentContainerStyle={styles.yearGrid}>
                    {yearList.map((y) => {
                      const on = y === view.year;
                      return (
                        <Pressable key={y} accessibilityRole="button" accessibilityState={{ selected: on }}
                          onPress={() => { tick(); setView((v) => ({ ...v, year: y })); setYears(false); }}
                          style={styles.year}>
                          <Bead on={on} style={styles.yearFace}>
                            <Text variant="bodyStrong" style={{ color: on ? c.lg.accentInk : c.ink }}>{y}</Text>
                          </Bead>
                        </Pressable>
                      );
                    })}
                  </ScrollView>
                ) : (
                  <View>
                    <View style={styles.week}>
                      {weekdays.map((w, i) => <Text key={i} variant="caption" tone="ink3" style={styles.weekday}>{w}</Text>)}
                    </View>
                    {[0, 1, 2, 3, 4, 5].map((row) => (
                      <View key={row} style={styles.week}>
                        {grid.slice(row * 7, row * 7 + 7).map(({ date, inMonth }) => {
                          const on = sameDay(date, value);
                          const now = sameDay(date, today);
                          const ok = allowed(date, req.min, req.max);
                          return (
                            <Pressable
                              key={date.getTime()} disabled={!ok} onPress={() => { if (!inMonth) setView({ year: date.getFullYear(), month: date.getMonth() }); pickDay(date); }}
                              accessibilityRole="button" accessibilityState={{ selected: on, disabled: !ok }}
                              accessibilityLabel={date.toLocaleDateString(dateLocale(), { weekday: 'long', day: 'numeric', month: 'long' })}
                              style={styles.cell}
                            >
                              <Bead on={on} style={[styles.day, now && !on && { borderWidth: 1.5, borderColor: c.tide }]}>
                                <Text variant="body" style={[
                                  { color: on ? c.lg.accentInk : inMonth ? c.ink : c.ink3, fontFamily: on || now ? fonts.bodySemibold : fonts.body },
                                  !inMonth && !on && styles.faint, !ok && styles.off,
                                ]}>{date.getDate()}</Text>
                              </Bead>
                            </Pressable>
                          );
                        })}
                      </View>
                    ))}
                  </View>
                )}
              </>
            )}

            {hasTime && (
              <View style={styles.timeBox}>
                <Text variant="label" tone="ink3">{t('Time')}</Text>
                <ScrollView ref={timeRow} horizontal showsHorizontalScrollIndicator={false} style={styles.timeStrip} contentContainerStyle={styles.times}
                  onLayout={(e) => placeTimes({ view: e.nativeEvent.layout.width })} onContentSizeChange={(w) => placeTimes({ content: w })}>
                  {times.map(({ d, off }, i) => {
                    const on = i === chosenTime;
                    return (
                      <Pressable key={i} disabled={off} accessibilityRole="button" accessibilityState={{ selected: on, disabled: off }}
                        onPress={() => { tick(); setValue(d); }}
                        style={styles.timeCell}>
                        <Bead on={on} style={[styles.time, { borderColor: on ? 'transparent' : c.rule }]}>
                        <Text variant="small" style={[{ color: on ? c.lg.accentInk : c.ink, fontFamily: on ? fonts.bodySemibold : fonts.body }, off && styles.off]}>
                          {d.toLocaleTimeString(dateLocale(), { hour: 'numeric', minute: '2-digit' })}
                        </Text>
                        </Bead>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </View>
            )}

            <View style={styles.actions}>
              <Button kind="glass" title={t('Cancel')} onPress={() => finish(null)} style={styles.half} />
              <Button title={t('Done')} onPress={() => finish(value)} style={styles.half} />
            </View>
            </GlassBackground>
          </GlassSurface>
        </Animated.View>
      </View>
    </View>
  );
}

/** The chosen day, year or time: a small orange glass bead, as the app's buttons are; the rest, plain */
function Bead({ on, style, children }: { on: boolean; style: StyleProp<ViewStyle>; children: ReactNode }) {
  if (!on) return <View style={style}>{children}</View>;
  return <GlassSurface variant="primary" style={[style, styles.bead]}>{children}</GlassSurface>;
}

const styles = StyleSheet.create({
  bead: { borderWidth: 0 },
  lighter: { opacity: 0.55 },
  fill: { flex: 1 },
  wrap: { flex: 1, justifyContent: 'center', paddingHorizontal: space[4] },
  box: { width: '100%', maxWidth: 420, alignSelf: 'center' },
  card: { padding: space[5], gap: space[3] },
  head: { gap: 2, paddingHorizontal: 2 },
  title: { fontFamily: fonts.display, fontSize: 28, lineHeight: 32, letterSpacing: -0.5 },
  monthRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  monthTitle: { flex: 1, alignItems: 'center', paddingVertical: 6 },
  week: { flexDirection: 'row' },
  weekday: { flex: 1, textAlign: 'center', paddingVertical: 6 },
  cell: { flex: 1, alignItems: 'center', paddingVertical: 2 },
  day: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  faint: { opacity: 0.5 },
  off: { opacity: 0.3 },
  years: { maxHeight: 6 * 46 },
  yearGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2], justifyContent: 'center', paddingVertical: space[1] },
  year: { width: '30%', height: 40 },
  yearFace: { flex: 1, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  timeBox: { gap: space[2] },
  // the strip stays inside the card's padding: the times scroll within it and never cross the card's edge
  timeStrip: { borderRadius: radius.pill, overflow: 'hidden' },
  times: { gap: space[2], paddingVertical: 4 },
  timeCell: {},
  time: { minWidth: 84, height: 38, paddingHorizontal: 12, borderRadius: radius.pill, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  actions: { flexDirection: 'row', gap: space[3], marginTop: space[1] },
  half: { flex: 1 },
});
