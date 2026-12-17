import { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, type ReactNode, type Ref } from 'react';
import { Animated, Easing, Image, Pressable, StyleSheet, View, type ViewStyle } from 'react-native';
import { Camera, GeoJSONSource, Layer, Map, Marker, type CameraRef, type StyleSpecification, type ViewStateChangeEvent } from '@maplibre/maplibre-react-native';
import type { NearbyEvent } from '@/api';
import { useI18n } from '@/i18n';
import { useTheme } from '@/theme/ThemeProvider';
import { radius as R, space } from '@/theme/tokens';
import { Icon } from '@/ui/Icon';
import { Text } from '@/ui/Text';
import { tick } from '@/ui/haptics';
import { imageUri } from '@/ui/imageUri';
import {
  area, boundsAround, crowded, distanceM, extend, fitZoom, flightMs, fmtRange, homeLng, metersPerPixel, nightness, pinScale, sunAlt, sunNow,
  type AreaFeature, type Bounds, type Spot,
} from './geo';

/**
 * The Events map close up: native MapLibre with the website's imagery (Esri, no key). Far out, the app's own
 * globe takes its place (EventsGlobe.tsx), because MapLibre's React Native library can't draw one.
 *
 * The same scan as the website (fly in, the range ring grows out, a radar beam sweeps until the results arrive),
 * an album print per event that gathers into one stack when crowded, each event's zone, your position and how
 * exact it is, and night dimming from the real sun.
 */

const ESRI = 'https://server.arcgisonline.com/ArcGIS/rest/services/';
const fade = (...stops: number[]) => ['interpolate', ['linear'], ['zoom'], ...stops] as unknown as number;
const STYLE: StyleSpecification = {
  version: 8,
  sources: {
    sat: { type: 'raster', tiles: [`${ESRI}World_Imagery/MapServer/tile/{z}/{y}/{x}`], tileSize: 256, maxzoom: 19,
      attribution: 'Imagery © Esri, Maxar, Earthstar Geographics' },
    places: { type: 'raster', tiles: [`${ESRI}Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}`], tileSize: 256, maxzoom: 19 },
    roads: { type: 'raster', tiles: [`${ESRI}Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}`], tileSize: 256, maxzoom: 19 },
  },
  layers: [
    { id: 'space', type: 'background', paint: { 'background-color': '#0B1424' } },
    { id: 'sat', type: 'raster', source: 'sat', paint: { 'raster-fade-duration': 200 } },
    { id: 'roads', type: 'raster', source: 'roads', minzoom: 9, paint: { 'raster-opacity': fade(9, 0, 11, 0.7, 15, 0.85) } },
    { id: 'places', type: 'raster', source: 'places', paint: { 'raster-opacity': fade(1, 0.4, 4, 0.75, 12, 1) } },
  ],
};

const FLY_MS = 1600, RING_MS = 700;
const SCAN_PX = 232;   // the box's height inside the padding a scan is fitted to (fit, below)
const PRINT = 46;   // a print's full size, in points
const START_ZOOM = 1.3;

type MapView = { lat: number; lng: number; zoom: number; bearing: number; pitch: number };

export type MapHandle = { jump: (lat: number, lng: number, zoom: number) => void };

export type EventsMapProps = {
  handle?: Ref<MapHandle>;
  /** where it opens */
  start?: { lat: number; lng: number; zoom: number };
  /** the map has come to rest */
  onSettle?: (view: { lat: number; lng: number; zoom: number }) => void;
  /** a scan's flight has arrived */
  onLanded?: () => void;
  /** back out to the whole planet */
  onGlobe?: () => void;
  /** the centre of the scan on the map (null before the first) */
  at: Spot | null;
  /** your own position (the dot), when it's known */
  me: Spot | null;
  radiusM: number;
  /** a scan is running: the beam sweeps */
  scanning: boolean;
  events: NearbyEvent[];
  selected: string | null;
  onPick: (ev: NearbyEvent) => void;
  /** over the bottom of the map (the picked event's card, the first Scan button) */
  footer?: ReactNode;
  style?: ViewStyle;
  reduceMotion?: boolean;
};

export function EventsMap({ at, me, radiusM, scanning, events, selected, onPick, footer, style, reduceMotion, handle, start, onSettle, onLanded, onGlobe }: EventsMapProps) {
  const { t } = useI18n();
  const { c } = useTheme();
  const cam = useRef<CameraRef>(null);
  const [view, setView] = useState<MapView>({ lat: start?.lat ?? 16, lng: start?.lng ?? homeLng(), zoom: start?.zoom ?? START_ZOOM, bearing: 0, pitch: 0 });
  const [ready, setReady] = useState(false);
  const [landed, setLanded] = useState(false);   // the scan's flight has arrived: ring and beam show
  const [ringK, setRingK] = useState(1);
  const frame = useRef(0);
  const arrived = useRef(onLanded);
  arrived.current = onLanded;

  useImperativeHandle(handle, () => ({
    jump: (lat, lng, zoom) => {
      cam.current?.jumpTo({ center: [lng, lat], zoom, bearing: 0, pitch: 0 });
      setView({ lat, lng, zoom, bearing: 0, pitch: 0 });
    },
  }), []);

  // ---- The camera: one move at a time ----
  const fit = useCallback((b: Bounds, duration = reduceMotion ? 0 : FLY_MS) => {
    cam.current?.fitBounds(b, { padding: { top: 56, bottom: 72, left: 36, right: 36 }, pitch: 0, bearing: 0, duration, easing: duration ? 'fly' : undefined });
  }, [reduceMotion]);

  const eventPoints = useMemo(() => events.filter((e) => e.zone).map((e) => [e.zone!.lng, e.zone!.lat] as [number, number]), [events]);
  const scanBounds = useCallback(() => (at ? extend(boundsAround(at.lat, at.lng, radiusM), eventPoints) : null), [at, radiusM, eventPoints]);

  // A new scan: fly to it from where the map is, as long as the way there needs and no longer (Audit #2 Issue 17), then
  // the range ring grows out from the centre to its true size
  useEffect(() => {
    if (!at || !ready) return;
    setLanded(false);
    const ms = reduceMotion ? 0 : flightMs(distanceM(view, at), fitZoom(at.lat, radiusM, SCAN_PX) - view.zoom);
    fit(boundsAround(at.lat, at.lng, radiusM), ms);
    const land = setTimeout(() => {
      setLanded(true);
      arrived.current?.();
      if (reduceMotion) { setRingK(1); return; }
      const t0 = Date.now();
      const step = () => {
        const k = Math.min(1, (Date.now() - t0) / RING_MS);
        setRingK(1 - (1 - k) ** 3);
        if (k < 1) frame.current = requestAnimationFrame(step);
      };
      setRingK(0);
      frame.current = requestAnimationFrame(step);
    }, ms);
    return () => { clearTimeout(land); cancelAnimationFrame(frame.current); };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- from where the map is when the scan comes, not on every move
  }, [at, radiusM, ready, fit, reduceMotion]);

  // Results in: widen the view to take in any event whose zone sits past the scan's edge
  useEffect(() => {
    if (!landed || scanning) return;
    const b = scanBounds();
    if (b && eventPoints.length) fit(b, reduceMotion ? 0 : 600);
  }, [landed, scanning, eventPoints, scanBounds, fit, reduceMotion]);

  // Choosing an event (its print, or the list): fly to it
  useEffect(() => {
    const ev = selected ? events.find((e) => e.id === selected) : null;
    if (!ev?.zone || !ready) return;
    cam.current?.flyTo({ center: [ev.zone.lng, ev.zone.lat], zoom: Math.max(view.zoom, 15.5), duration: reduceMotion ? 0 : 1100 });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the choice changes, not on every move
  }, [selected, ready]);

  // Moving the map: keep the zoom (prints, stack, beam) and the view's centre (night) up to date, once a frame
  const pending = useRef<MapView | null>(null);
  const onMove = useCallback((e: { nativeEvent: ViewStateChangeEvent }) => {
    const n = e.nativeEvent;
    const first = !pending.current;
    pending.current = { lng: n.center[0], lat: n.center[1], zoom: n.zoom, bearing: n.bearing, pitch: n.pitch };
    if (first) requestAnimationFrame(() => { if (pending.current) setView(pending.current); pending.current = null; });
  }, []);

  // ---- Drawn on the surface: the scan, each event's zone, how exact your position is ----
  const areas = useMemo(() => {
    const f: AreaFeature[] = [];
    for (const e of events) if (e.zone) f.push(area(e.inside ? 'zone-in' : 'zone', e.zone.lat, e.zone.lng, Math.max(10, e.zone.radiusM)));
    if (at?.approx) f.push(area('approx', at.lat, at.lng, 5000));
    if (me?.accuracy && !me.approx) f.push(area('acc', me.lat, me.lng, Math.max(5, me.accuracy)));
    if (at && landed) f.push(area(scanning ? 'scanning' : 'scan', at.lat, at.lng, Math.max(1, radiusM * ringK)));
    return { type: 'FeatureCollection' as const, features: f };
  }, [events, at, me, landed, scanning, radiusM, ringK]);

  // Close in, the place's own sun decides: dimmed and cooler at night (rechecked as the view moves)
  const night = useMemo(() => nightness(sunAlt(sunNow(), view.lat, view.lng)), [Math.round(view.lat), Math.round(view.lng)]); // eslint-disable-line react-hooks/exhaustive-deps

  const k = pinScale(view.zoom);
  const stacked = !scanning && crowded(eventPoints, view.zoom);
  const beamPx = at ? Math.max(14, radiusM / metersPerPixel(at.lat, view.zoom)) : 0;
  const turned = Math.abs(view.bearing) > 1 || view.pitch > 1;

  return (
    <View style={[styles.box, { backgroundColor: '#0B1424' }, style]}>
      <Map
        style={StyleSheet.absoluteFill}
        androidView="texture"   // so the globe can fade over it
        mapStyle={STYLE}
        attribution attributionPosition={{ bottom: 6, left: 8 }}
        logo={false} compass={false} scaleBar={false}
        onDidFinishLoadingMap={() => setReady(true)}
        onRegionIsChanging={onMove}
        onRegionDidChange={(e) => { onMove(e); onSettle?.({ lat: e.nativeEvent.center[1], lng: e.nativeEvent.center[0], zoom: e.nativeEvent.zoom }); }}
        accessibilityLabel={t('Map of events near you')}
      >
        <Camera ref={cam} initialViewState={{ center: [start?.lng ?? view.lng, start?.lat ?? view.lat], zoom: start?.zoom ?? START_ZOOM }} minZoom={0.6} maxZoom={18.5} />

        <Layer id="night-dim" type="background"
          paint={{ 'background-color': '#0A1530', 'background-opacity': fade(5, 0, 7.5, 0.45 * night) }} />

        <GeoJSONSource id="areas" data={areas}>
          {/* Zones: a pane of colour (green when you're inside), with a dark under-edge so the line reads on any imagery */}
          <Layer id="area-fill" type="fill" paint={{
            'fill-color': ['match', ['get', 'kind'], 'zone-in', '#7FDCBE', 'scan', '#9DB8FF', 'scanning', '#9DB8FF', 'acc', '#6F98F0', 'approx', '#9DB8FF', '#CAE9E2'],
            'fill-opacity': ['match', ['get', 'kind'], 'scan', 0.09, 'scanning', 0.16, 'acc', 0.2, 'approx', 0.14, 0.2],
          }} />
          <Layer id="area-casing" type="line" filter={['in', ['get', 'kind'], ['literal', ['zone', 'zone-in', 'scan', 'scanning']]]}
            paint={{ 'line-color': 'rgba(16, 28, 25, 0.5)', 'line-width': 5, 'line-blur': 2 }} />
          <Layer id="zone-line" type="line" filter={['in', ['get', 'kind'], ['literal', ['zone', 'zone-in']]]}
            paint={{ 'line-color': ['match', ['get', 'kind'], 'zone-in', '#93E2C9', '#DBF2EC'], 'line-width': 2 }} />
          <Layer id="acc-line" type="line" filter={['==', ['get', 'kind'], 'acc']} paint={{ 'line-color': 'rgba(160, 190, 255, 0.75)', 'line-width': 1 }} />
          <Layer id="approx-line" type="line" filter={['==', ['get', 'kind'], 'approx']}
            paint={{ 'line-color': '#B9CCFF', 'line-width': 1.6, 'line-dasharray': [1, 2.5] }} />
          <Layer id="scan-line" type="line" filter={['in', ['get', 'kind'], ['literal', ['scan', 'scanning']]]}
            layout={{ 'line-cap': 'round' }} paint={{ 'line-color': '#C6D5FF', 'line-width': 2.8, 'line-dasharray': [2.4, 1.8] }} />
        </GeoJSONSource>

        {at && landed && scanning ? (
          <Marker id="sweep" lngLat={[at.lng, at.lat]} anchor="center">
            <Sweep size={beamPx * 2} still={!!reduceMotion} />
          </Marker>
        ) : null}

        {at && landed && !scanning ? (
          <Marker id="range" lngLat={[at.lng, at.lat + radiusM / 111320]} anchor="center">
            <View style={styles.rangeTag}><Text variant="caption" style={{ color: '#fff' }}>{fmtRange(radiusM)}</Text></View>
          </Marker>
        ) : null}

        {me && !me.approx ? (
          <Marker id="me" lngLat={[me.lng, me.lat]} anchor="center"><View style={styles.me} /></Marker>
        ) : null}

        {stacked && at ? (
          <Marker id="stack" lngLat={[at.lng, at.lat]} anchor="center"
            onPress={() => { tick(); const b = scanBounds(); if (b) cam.current?.fitBounds(b, { padding: { top: 48, bottom: 48, left: 48, right: 48 }, duration: reduceMotion ? 0 : 900 }); }}>
            <Stack events={events} label={t(events.length === 1 ? '%1 album' : '%1 albums', events.length)} />
          </Marker>
        ) : !scanning ? events.filter((e) => e.zone).map((e) => (
          <Marker key={e.id} id={`ev-${e.id}`} lngLat={[e.zone!.lng, e.zone!.lat]} anchor="center" selected={e.id === selected}
            onPress={() => { tick(); onPick(e); }}>
            <Print ev={e} scale={k} picked={e.id === selected} ring={c.paper} mark={c.scheme === 'dark' ? c.link : '#FFD27A'} />
          </Marker>
        )) : null}
      </Map>

      {/* Glass controls: zoom, back to the scan, the globe, north-up */}
      <View style={styles.controls} pointerEvents="box-none">
        <MapButton label={t('Zoom in')} onPress={() => cam.current?.zoomTo(Math.min(18.5, view.zoom + 1), { duration: 250 })}><Text style={styles.btnText}>+</Text></MapButton>
        <MapButton label={t('Zoom out')} onPress={() => cam.current?.zoomTo(Math.max(0.6, view.zoom - 1), { duration: 250 })}><Text style={styles.btnText}>−</Text></MapButton>
        {at ? <MapButton label={t('Back to your scan')} onPress={() => { const b = scanBounds(); if (b) fit(b, 700); }}><Icon name="radar" size={18} color="#fff" /></MapButton> : null}
        {onGlobe ? <MapButton label={t('Back to the globe')} onPress={onGlobe}><Icon name="globe" size={18} color="#fff" /></MapButton> : null}
        {turned ? <MapButton label={t('North up')} onPress={() => cam.current?.easeTo({ center: [view.lng, view.lat], bearing: 0, pitch: 0, duration: 400 })}><Text style={styles.btnText}>N</Text></MapButton> : null}
      </View>

      {footer ? <View style={styles.footer} pointerEvents="box-none">{footer}</View> : null}
    </View>
  );
}

/** A print for one album: its cover, or a blank print with a picture mark until it has one */
function Print({ ev, scale, picked, ring, mark }: { ev: NearbyEvent; scale: number; picked: boolean; ring: string; mark: string }) {
  const cover = imageUri(ev.cover) ?? imageUri(ev.pics?.[0]);
  const s = Math.round(PRINT * scale * (picked ? 1.2 : 1));
  return (
    <View style={{ alignItems: 'center' }}>
      <View style={[styles.print, { width: s, height: s, borderColor: picked ? mark : ring }]}>
        {cover ? <Image source={{ uri: cover }} style={StyleSheet.absoluteFill} resizeMode="cover" />
          : <Icon name="image" size={Math.max(12, s * 0.45)} color="#5B6B72" />}
        {ev.live ? <View style={styles.live} /> : null}
      </View>
      {picked ? <View style={styles.tag}><Text variant="caption" numberOfLines={1} style={{ color: '#fff' }}>{ev.name}</Text></View> : null}
    </View>
  );
}

/** Far out, the albums of one scan sit in a single stack: a few covers and how many there are */
export function Stack({ events, label }: { events: NearbyEvent[]; label: string }) {
  return (
    <View style={styles.stack}>
      <View style={{ flexDirection: 'row' }}>
        {events.slice(0, 3).map((e, i) => {
          const cover = imageUri(e.cover) ?? imageUri(e.pics?.[0]);
          return (
            <View key={e.id} style={[styles.face, { marginLeft: i ? -14 : 0, transform: [{ rotate: `${(i - 1) * 6}deg` }] }]}>
              {cover ? <Image source={{ uri: cover }} style={StyleSheet.absoluteFill} /> : <Icon name="image" size={16} color="#5B6B72" />}
            </View>
          );
        })}
      </View>
      <Text variant="caption" style={{ color: '#fff', marginTop: 2 }}>{label}</Text>
    </View>
  );
}

/** The radar beam: a soft wedge turning round the scan's centre, sized to the circle on screen */
function Sweep({ size, still }: { size: number; still: boolean }) {
  const spin = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (still) return;
    const loop = Animated.loop(Animated.timing(spin, { toValue: 1, duration: 1800, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [spin, still]);
  const d = Math.min(Math.max(28, size), 1400);
  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  return (
    <Animated.View pointerEvents="none" style={{ width: d, height: d, transform: [{ rotate }] }}>
      <View style={[styles.beam, { width: d / 2, height: d / 2, borderTopLeftRadius: d / 2 }]} />
    </Animated.View>
  );
}

export function MapButton({ children, onPress, label }: { children: ReactNode; onPress: () => void; label: string }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={() => { tick(); onPress(); }}
      style={({ pressed }) => [styles.btn, pressed && { transform: [{ scale: 0.94 }], opacity: 0.85 }]}>
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  box: { height: 360, borderRadius: R.card, overflow: 'hidden' },
  controls: { position: 'absolute', top: space[3], right: space[3], gap: space[2] },
  btn: {
    width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center',
    backgroundColor: 'rgba(16, 24, 38, 0.55)', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.35)',
  },
  btnText: { color: '#fff', fontSize: 20, lineHeight: 22 },
  footer: { position: 'absolute', left: space[3], right: space[3], bottom: space[3] },
  print: {
    borderRadius: 8, borderWidth: 2.5, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: '#EEF3F1',
    shadowColor: '#000', shadowOpacity: 0.35, shadowRadius: 6, shadowOffset: { width: 0, height: 3 }, elevation: 5,
  },
  live: { position: 'absolute', top: 3, right: 3, width: 9, height: 9, borderRadius: 5, backgroundColor: '#FF5A4E', borderWidth: 1.5, borderColor: '#fff' },
  tag: { marginTop: 4, maxWidth: 160, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10, backgroundColor: 'rgba(12, 20, 32, 0.72)' },
  stack: { alignItems: 'center', padding: 6, borderRadius: 16, backgroundColor: 'rgba(12, 20, 32, 0.6)' },
  face: { width: 34, height: 34, borderRadius: 6, borderWidth: 2, borderColor: '#fff', overflow: 'hidden', backgroundColor: '#EEF3F1', alignItems: 'center', justifyContent: 'center' },
  me: { width: 16, height: 16, borderRadius: 8, backgroundColor: '#4C8DFF', borderWidth: 3, borderColor: '#fff', elevation: 4 },
  rangeTag: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10, backgroundColor: 'rgba(40, 60, 110, 0.75)' },
  beam: { backgroundColor: 'rgba(198, 213, 255, 0.22)' },
});
