import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useIsFocused } from 'expo-router';
import Animated, { useAnimatedRef, useScrollOffset } from 'react-native-reanimated';
import { store } from '@/store';
import { useBackdropScroll } from '@/ui/Backdrop';
import { Faq } from './Faq';
import { Features } from './Features';
import { Hero, type Phase } from './Hero';
import { HowItWorks } from './HowItWorks';
import { Intro } from './Intro';
import { PageScroll } from './scroll';

/** The website's home page as a phone shows it (Client/src/components/home), without its footer */
export default function HomeScreen() {
  const focused = useIsFocused();
  const backdrop = useBackdropScroll();
  const ref = useAnimatedRef<Animated.ScrollView>();
  const scroll = useScrollOffset(ref);
  const [phase, setPhase] = useState<Phase>(() => (store.get('intro') ? null : 'hold'));
  const [opening, setOpening] = useState(() => phase === 'hold');

  return (
    <PageScroll.Provider value={scroll}>
      <View style={styles.fill}>
        <Animated.ScrollView
          ref={ref} {...backdrop} showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.page}
        >
          <Hero phase={phase} focused={focused} />
          <HowItWorks focused={focused} />
          <Features focused={focused} />
          <Faq />
        </Animated.ScrollView>
        {opening && focused && <Intro onLand={() => setPhase('land')} onDone={() => setPhase(null)} onGone={() => setOpening(false)} />}
      </View>
    </PageScroll.Provider>
  );
}

// the header and the dock sit outside the screen; their soft veils reach 20 points into it
const styles = StyleSheet.create({ fill: { flex: 1 }, page: { paddingTop: 36, paddingBottom: 40 } });
