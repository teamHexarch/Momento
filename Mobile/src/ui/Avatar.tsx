import { Image, View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts } from '@/theme/tokens';
import { Text } from './Text';
import { imageUri } from './imageUri';

/** A round picture of a person, or their initial on the paper colour */
export function Avatar({ name, uri: raw, size = 44 }: { name?: string; uri?: unknown; size?: number }) {
  const { c } = useTheme();
  // Only a real address reaches <Image>: anything else from the server shows the initial instead of crashing
  const uri = imageUri(raw);
  const letter = (name || '?').trim().charAt(0).toUpperCase() || '?';
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden', backgroundColor: c.paper2, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: c.rule }}>
      {uri ? <Image source={{ uri }} style={{ width: size, height: size }} /> : (
        <Text style={{ fontFamily: fonts.bodySemibold, fontSize: size * 0.45, lineHeight: size * 0.55, color: c.ink2 }}>{letter}</Text>
      )}
    </View>
  );
}
