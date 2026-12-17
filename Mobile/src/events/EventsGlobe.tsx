import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { GestureDetector, useManualGesture } from 'react-native-gesture-handler';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useI18n } from '@/i18n';
import { radius as R, space } from '@/theme/tokens';
import { Icon } from '@/ui/Icon';
import { usePageHold } from '@/ui/Layout';
import { Text } from '@/ui/Text';
import { tick } from '@/ui/haptics';
import { EventsMap, MapButton, Stack, type EventsMapProps, type MapHandle } from './EventsMap';
import { homeLng, type Spot } from './geo';
import { Globe, GlobeMark, type GlobeCamera } from './globe/Globe';
import { flightPlan, globeSizes, LAT_MAX, limit, radiusForZoom, turn, zoomForRadius } from './globe/math';

const REST_MS = 5000;

type Props = Omit<EventsMapProps, 'handle' | 'start' | 'onSettle' | 'onLanded' | 'onGlobe'> & {
  /** gone back out to the globe */
  onLeaveMap?: () => void;
};

/**
 * Events near you, as the website shows them: a 3D Earth lit by the real sun that turns slowly at rest. A scan
 * turns it to face the place (a ping marks it) and dives in; the flat map (EventsMap.tsx) takes over from there
 * for the ring, the radar beam and the album prints. Pinch or zoom out of the map and you're back on the globe.
 */
export function EventsGlobe({ at, me, radiusM, scanning, events, selected, onPick, footer, style, reduceMotion, onLeaveMap }: Props) {
  const { t } = useI18n();
  const [size, setSize] = useState({ width: 0, height: 0 });
  const sizes = globeSizes(size.width, size.height);
  const [mode, setMode] = useState<'globe' | 'map'>('globe');
  const [start, setStart] = useState<{ lat: number; lng: number; zoom: number } | null>(null);   // set once the map is needed
  const [mapAt, setMapAt] = useState<Spot | null>(null);   // the scan the map has been handed
  const [holding, setHolding] = useState(false);   // results wait until the flight has arrived
  const [flying, setFlying] = useState<Spot | null>(null);
  const [touched, setTouched] = useState(false);
  const [focused, setFocused] = useState(true);
  const map = useRef<MapHandle>(null);
  const mapZoom = useRef(0);
  const mapView = useRef<{ lat: number; lng: number; zoom: number } | undefined>(undefined);
  const seen = useRef<{ at: Spot; radiusM: number } | null>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const rest = useRef<ReturnType<typeof setTimeout>>(undefined);

  const camera: GlobeCamera = { lat: useSharedValue(16), lng: useSharedValue(homeLng()), radius: useSharedValue(0) };
  const fadeOut = useSharedValue(0);   // 0: the globe shows, 1: the map does
  useEffect(() => { if (size.width && !camera.radius.value) camera.radius.value = sizes.rest; }, [size.width]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { fadeOut.value = withTiming(mode === 'map' ? 1 : 0, { duration: reduceMotion ? 0 : 350 }); }, [mode, reduceMotion, fadeOut]);
  useFocusEffect(useCallback(() => { setFocused(true); return () => setFocused(false); }, []));

  const later = (fn: () => void, ms: number) => { timers.current.push(setTimeout(fn, ms)); };
  const clearTimers = () => { timers.current.forEach(clearTimeout); timers.current = []; };
  useEffect(() => () => { clearTimers(); clearTimeout(rest.current); }, []);

  const handOver = useCallback((spot: { lat: number; lng: number }, zoom: number) => {
    setStart((s) => s ?? { lat: spot.lat, lng: spot.lng, zoom });
    map.current?.jump(spot.lat, spot.lng, zoom);
    mapZoom.current = zoom;
    setMode('map');
  }, []);

  /** Into the flat map where the globe is looking */
  const dive = useCallback(() => {
    const lat = camera.lat.value, lng = camera.lng.value;
    handOver({ lat, lng }, zoomForRadius(camera.radius.value, lat));
    setMapAt(at);
  }, [at, handOver]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Back out to the planet, facing what the map was showing */
  const toGlobe = useCallback((view?: { lat: number; lng: number; zoom: number }) => {
    const from = view ?? (mapAt ? { ...mapAt, zoom: 0 } : null);
    if (from) {
      camera.lat.set(limit(from.lat, -LAT_MAX, LAT_MAX));
      camera.lng.set(from.lng);
      camera.radius.set(view ? limit(radiusForZoom(view.zoom, view.lat), sizes.rest, sizes.handoff * 0.8) : sizes.handoff * 0.8);
    }
    camera.radius.value = withTiming(sizes.rest * 1.1, { duration: reduceMotion ? 0 : 700, easing: Easing.out(Easing.cubic) });
    setMode('globe');
    onLeaveMap?.();   // so choosing the same event again brings the map back
  }, [mapAt, sizes.rest, sizes.handoff, reduceMotion, onLeaveMap]); // eslint-disable-line react-hooks/exhaustive-deps

  /**
   * The scan's flight: the globe turns to face the place and dives in at the same time, straight from the view as it is
   * (no going back out to the whole planet first), then the map takes over (Audit #2 Issue 17)
   */
  const fly = useCallback((spot: Spot) => {
    clearTimers();
    setHolding(true);
    setFlying(spot);
    setMapAt(null);   // handed over again on arrival, so the map flies in even to a spot it has shown before
    setMode('globe');
    const lat = limit(spot.lat, -LAT_MAX, LAT_MAX);
    // the map loads, out of sight, while the globe turns
    setStart((s) => s ?? { lat, lng: spot.lng, zoom: zoomForRadius(sizes.handoff, lat) });
    const plan = flightPlan({ lat: camera.lat.get(), lng: camera.lng.get(), radius: camera.radius.get() }, { lat, lng: spot.lng }, sizes);
    const move = { duration: plan.ms, easing: Easing.inOut(Easing.cubic) };
    cancelAnimation(camera.lat);
    cancelAnimation(camera.lng);
    cancelAnimation(camera.radius);
    camera.lat.set(withTiming(lat, move));
    camera.lng.set(withTiming(camera.lng.get() + turn(camera.lng.get(), spot.lng), move));
    const plunge = (duration: number) => withTiming(sizes.handoff, { duration, easing: Easing.in(Easing.cubic) });
    camera.radius.set(plan.dip
      ? withSequence(withTiming(plan.dip, { duration: plan.ms * 0.45, easing: Easing.out(Easing.quad) }), plunge(plan.ms * 0.55))
      : plunge(plan.ms));
    later(() => { handOver({ lat, lng: spot.lng }, zoomForRadius(sizes.handoff, lat)); setMapAt(spot); setFlying(null); }, plan.ms);
    later(() => setHolding(false), plan.ms + 5000);   // in case the map never reports in
  }, [sizes.rest, sizes.handoff, handOver]); // eslint-disable-line react-hooks/exhaustive-deps

  // A new scan. Already on the map, the map moves straight there from where it is (Follow me, a place, a range), never
  // by way of the whole planet (Audit #2 Issue 17); from the globe it flies in. A quiet one (following you) never pulls
  // you off the globe.
  useEffect(() => {
    if (!at || !size.width) return;
    const last = seen.current;
    if (last && last.at === at && last.radiusM === radiusM) return;
    seen.current = { at, radiusM };
    if (!scanning || mode === 'map') { setMapAt(at); return; }
    if (reduceMotion) { handOver(at, zoomForRadius(sizes.handoff, at.lat)); setMapAt(at); return; }
    fly(at);
  }, [at, radiusM, scanning, size.width]); // eslint-disable-line react-hooks/exhaustive-deps

  // Choosing an event in the list shows it on the map
  useEffect(() => {
    const ev = selected ? events.find((e) => e.id === selected) : null;
    if (ev?.zone && mode === 'globe') { handOver(ev.zone, 15.5); setMapAt(at); }
  }, [selected]); // eslint-disable-line react-hooks/exhaustive-deps

  const onTouch = useCallback((down: boolean) => {
    clearTimeout(rest.current);
    if (down) { clearTimers(); setFlying(null); setHolding(false); setTouched(true); }
    else rest.current = setTimeout(() => setTouched(false), REST_MS);
  }, []);

  const onLanded = useCallback(() => { later(() => setHolding(false), 700); }, []);
  const onSettle = useCallback((view: { lat: number; lng: number; zoom: number }) => {
    const wasAbove = mapZoom.current;
    mapZoom.current = view.zoom;
    mapView.current = view;
    // zoomed out past where the globe takes over
    const edge = zoomForRadius(sizes.handoff, view.lat) - 0.7;
    if (mode === 'map' && !holding && view.zoom < edge && view.zoom < wasAbove) toGlobe(view);
  }, [mode, holding, sizes.handoff, toGlobe]);

  const zoomGlobe = (factor: number) => {
    const to = limit(camera.radius.value * factor, sizes.min, sizes.handoff);
    camera.radius.value = withTiming(to, { duration: 300 }, (done) => {
      'worklet';
      if (done && to >= sizes.handoff * 0.9) scheduleOnRN(dive);
    });
  };

  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setSize((s) => (s.width === width && s.height === height ? s : { width, height }));
  };

  const globeStyle = useAnimatedStyle(() => ({ opacity: 1 - fadeOut.value }));
  // The map shows only as the map: round the globe there is only the page, never the map where it was last (Audit #2
  // Issue 16: after zooming in and back out to the globe, the map's last view stayed behind it)
  const mapStyle = useAnimatedStyle(() => ({ opacity: fadeOut.value }));

  // A finger on the globe or the map holds the page still, so up and down move them rather than scroll the page
  // (Audit #2 Issue 16). Set as the finger lands, on the UI thread: the map is native and the page would take the
  // touch from it otherwise. This never takes the touch itself, so the globe's own gestures, the map and the buttons
  // all work as they did.
  const page = usePageHold();
  const hold = useManualGesture({
    onTouchesDown: () => { 'worklet'; page?.set(1); },
    onTouchesUp: (e) => { 'worklet'; if (e.numberOfTouches === 0) page?.set(0); },
    onTouchesCancel: () => { 'worklet'; page?.set(0); },
    onFinalize: () => { 'worklet'; page?.set(0); },
  });
  useEffect(() => () => page?.set(0), [page]);
  const mine = me && !me.approx ? me : null;
  const spinning = mode === 'globe' && focused && !touched && !flying && !at && !reduceMotion;

  return (
    <GestureDetector gesture={hold}>
      <View onLayout={onLayout} style={[styles.box, style]} accessibilityLabel={t('Globe showing events near you')}>
        {start ? (
          <Animated.View style={[StyleSheet.absoluteFill, mapStyle]} pointerEvents={mode === 'map' ? 'auto' : 'none'}>
            <EventsMap
              handle={map} start={start} style={styles.fill}
              at={mapAt} me={me} radiusM={radiusM} scanning={scanning || holding} events={events} selected={selected} onPick={onPick}
              reduceMotion={reduceMotion} onLanded={onLanded} onSettle={onSettle}
              onGlobe={mode === 'map' ? () => toGlobe(mapView.current) : undefined}
            />
          </Animated.View>
        ) : null}

        {size.width ? (
          <Animated.View style={[StyleSheet.absoluteFill, globeStyle]} pointerEvents={mode === 'globe' ? 'auto' : 'none'}>
            <Globe camera={camera} width={size.width} height={size.height} sizes={sizes} spinning={spinning} onTouch={onTouch} onZoomedIn={dive}>
              {flying ? <GlobeMark at={flying} camera={camera} width={size.width} height={size.height}><Ping /></GlobeMark> : null}
              {mine ? <GlobeMark at={mine} camera={camera} width={size.width} height={size.height}><View style={styles.me} /></GlobeMark> : null}
              {at && !flying && !scanning && !holding && events.length ? (
                <GlobeMark at={at} camera={camera} width={size.width} height={size.height}>
                  <Pressable accessibilityRole="button" accessibilityLabel={t('Zoom in to see the events')}
                    onPress={() => { tick(); fly(at); setHolding(false); }}>
                    <Stack events={events} label={t(events.length === 1 ? '%1 album' : '%1 albums', events.length)} />
                  </Pressable>
                </GlobeMark>
              ) : null}
            </Globe>
            <View style={styles.controls} pointerEvents="box-none">
              <MapButton label={t('Zoom in')} onPress={() => zoomGlobe(1.7)}><Text style={styles.btnText}>+</Text></MapButton>
              <MapButton label={t('Zoom out')} onPress={() => zoomGlobe(1 / 1.7)}><Text style={styles.btnText}>−</Text></MapButton>
              {at ? <MapButton label={t('Back to your scan')} onPress={() => fly(at)}><Icon name="radar" size={18} color="#fff" /></MapButton> : null}
            </View>
            <Text variant="caption" tone="ink3" style={styles.credit}>{t('Earth imagery: NASA')}</Text>
          </Animated.View>
        ) : null}

        {footer ? <View style={styles.footer} pointerEvents="box-none">{footer}</View> : null}
      </View>
    </GestureDetector>
  );
}

/** Rings rippling out from where you're headed */
function Ping() {
  const k = useSharedValue(0);
  useEffect(() => {
    k.value = withDelay(150, withRepeat(withTiming(1, { duration: 900, easing: Easing.out(Easing.quad) }), -1));
    return () => cancelAnimation(k);
  }, [k]);
  const ring = useAnimatedStyle(() => ({ opacity: 1 - k.value, transform: [{ scale: 0.2 + k.value * 1.4 }] }));
  return (
    <View pointerEvents="none" style={styles.pingBox}>
      <Animated.View style={[styles.ping, ring]} />
      <View style={styles.pingDot} />
    </View>
  );
}

const styles = StyleSheet.create({
  // No box of night sky: the globe floats on the page's water (the map, when it takes over, fills the same corners)
  box: { height: 360, borderRadius: R.card, overflow: 'hidden' },
  fill: { flex: 1, height: '100%', borderRadius: 0 },
  controls: { position: 'absolute', top: space[3], right: space[3], gap: space[2] },
  btnText: { color: '#fff', fontSize: 20, lineHeight: 22 },
  credit: { position: 'absolute', left: space[3], bottom: 6 },
  footer: { position: 'absolute', left: space[3], right: space[3], bottom: space[3] },
  me: { width: 12, height: 12, borderRadius: 6, backgroundColor: '#4C8DFF', borderWidth: 2, borderColor: '#fff' },
  pingBox: { width: 60, height: 60, alignItems: 'center', justifyContent: 'center' },
  ping: { position: 'absolute', width: 52, height: 52, borderRadius: 26, borderWidth: 2, borderColor: '#C6D5FF' },
  pingDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#C6D5FF' },
});
