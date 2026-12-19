import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useI18n } from '@/i18n';
import { type Place } from '@/join/places';
import { usePlaceSearch } from '@/join/usePlaceSearch';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';
import { Card, Divider, ICON_ROW, Field, Row } from '@/ui/Layout';
import { Text } from '@/ui/Text';

/**
 * The venue's search box with its list of places right under it, as the website's (Audit #2, Issue 5): it looks once
 * typing pauses, shows that it's looking, and says so when nothing matches or the search can't be reached, rather
 * than showing nothing. Picking a place gives its name, address and position.
 */
export function VenueSearch({ query, onQuery, onChoose }: { query: string; onQuery: (q: string) => void; onChoose: (p: Place) => void }) {
  const { c } = useTheme();
  const { t, lang } = useI18n();
  const { state, places } = usePlaceSearch(query, { lang });
  const looking = state === 'loading';

  return (
    <View style={styles.wrap}>
      <Field label={t('Or search for the venue')} value={query} onChangeText={onQuery} placeholder={t('Name or address')}
        autoCorrect={false} returnKeyType="search" onSubmitEditing={() => { if (places[0] && !looking) onChoose(places[0]); }}
        right={looking ? <ActivityIndicator size="small" color={c.ink3} /> : undefined} />
      {state !== 'idle' && (
        <Card style={styles.list}>
          {places.map((p, i) => (
            <View key={`${p.placeId}|${p.lat},${p.lng}`}>
              {i > 0 && <Divider after={ICON_ROW} />}
              <Row icon="location" title={p.name} detail={p.address || undefined} onPress={() => onChoose(p)} />
            </View>
          ))}
          {/* what's going on, read out as it changes */}
          <View accessibilityLiveRegion="polite" style={styles.note}>
            {looking && !places.length ? (
              <Text variant="small" tone="ink2">{t('Searching…')}</Text>
            ) : state === 'found' && !places.length ? (
              <Text variant="small" tone="ink2">{t('No places found for “$1”. Try adding the town or suburb.', query.trim())}</Text>
            ) : state === 'failed' ? (
              <Text variant="small" tone="ink2">{t('Place search isn’t working right now. Check your connection, or use where you are now.')}</Text>
            ) : places.length ? (
              // OpenStreetMap's data comes with this credit (the website shows it too)
              <Text variant="caption" tone="ink3">{t('Places from OpenStreetMap')}</Text>
            ) : null}
          </View>
        </Card>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space[2] },
  list: { paddingHorizontal: 0, paddingVertical: space[1] },
  note: { paddingHorizontal: space[4], paddingVertical: space[2] },
});
