import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { api, type Review, type ReviewPart, type ReviewRole, type ReviewScores } from '@/api';
import { useI18n } from '@/i18n';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { useFeedback } from '@/ui/Feedback';
import { Card, Field, Loading, Screen, TopBar } from '@/ui/Layout';
import { RequireLogin } from '@/ui/RequireLogin';
import { Text } from '@/ui/Text';
import { formatDate } from '@/ui/format';

const PARTS: { key: ReviewPart; name: string }[] = [
  { key: 'join', name: 'Joining the album' },
  { key: 'upload', name: 'Adding photos' },
  { key: 'quality', name: 'Photo quality' },
  { key: 'find', name: 'Finding photos' },
];
const MAX_BODY = 300;

/** Five stars to tap; tapping the chosen star again clears it (for the optional parts) */
function Stars({ value, onChange, label, big }: { value: number; onChange: (n: number) => void; label: string; big?: boolean }) {
  const { c } = useTheme();
  const { t } = useI18n();
  return (
    <View style={{ flexDirection: 'row', gap: big ? space[2] : space[1] }} accessibilityRole="adjustable" accessibilityLabel={label} accessibilityValue={{ min: 0, max: 5, now: value }}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Pressable key={n} hitSlop={4} onPress={() => onChange(n === value && !big ? 0 : n)} accessibilityRole="button" accessibilityLabel={n === 1 ? t('1 star') : t('%1 stars', n)}>
          <Text style={{ fontSize: big ? 40 : 26, lineHeight: big ? 46 : 30, color: n <= value ? c.sun : c.disabledInk }}>{n <= value ? '★' : '☆'}</Text>
        </Pressable>
      ))}
    </View>
  );
}

/** Review Momento: private feedback for the team (GET/POST/DELETE /api/reviews). Nobody else sees it. */
export default function Reviews() {
  const { t } = useI18n();
  const { c } = useTheme();
  const { toast, fail, confirm } = useFeedback();
  const [mine, setMine] = useState<Review | null | undefined>(undefined);
  const [rating, setRating] = useState(0);
  const [scores, setScores] = useState<ReviewScores>({});
  const [role, setRole] = useState<ReviewRole | undefined>(undefined);
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);

  const fill = (r: Review | null) => {
    setMine(r);
    setRating(r?.rating ?? 0);
    setScores(r?.scores ?? {});
    setRole(r?.role);
    setBody(r?.body ?? '');
  };
  useEffect(() => { api.reviews.mine().then((r) => fill(r.mine)).catch((e) => { fail(e); fill(null); }); }, [fail]);

  const send = async () => {
    if (!rating) { toast(t('Choose from one to five stars.'), undefined, { danger: true }); return; }
    setBusy(true);
    try {
      const r = await api.reviews.post({ rating, scores, role, body: body.trim() });
      fill(r.review);
      toast(t('Thanks for your review'), t('Only the Momento team sees it.'));
    } catch (e) { fail(e); } finally { setBusy(false); }
  };
  const remove = async () => {
    if (!mine || !(await confirm({ title: t('Delete your review?'), ok: t('Delete'), danger: true }))) return;
    try { await api.reviews.remove(mine.id); fill(null); toast(t('Review deleted')); } catch (e) { fail(e); }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <TopBar title={t('Review Momento')} onBack={() => router.back()} />
      <RequireLogin detail={t('Sign in to review Momento.')}>
        {mine === undefined ? <Loading /> : (
          <Screen>
            <Text tone="ink2">{t('Tell us how Momento worked for you. Only the Momento team sees your review.')}</Text>
            {mine && <Text variant="small" tone="ink3">{t('You reviewed Momento on $1. Change it any time.', formatDate(mine.updatedAt ?? mine.createdAt))}</Text>}
            <Card style={{ alignItems: 'center', gap: space[2] }}>
              <Text variant="heading">{t('Overall')}</Text>
              <Stars big value={rating} onChange={setRating} label={t('Overall')} />
            </Card>
            <Card style={{ gap: space[3] }}>
              <Text variant="label" tone="ink2">{t('Each part (optional)')}</Text>
              {PARTS.map((p) => (
                <View key={p.key} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[2] }}>
                  <Text style={{ flex: 1 }}>{t(p.name)}</Text>
                  <Stars value={scores[p.key] ?? 0} label={t(p.name)} onChange={(n) => setScores((s) => {
                    const next = { ...s };
                    if (n) next[p.key] = n; else delete next[p.key];
                    return next;
                  })} />
                </View>
              ))}
            </Card>
            <View style={{ gap: space[2] }}>
              <Text variant="label" tone="ink2">{t('You used Momento as')}</Text>
              <View style={{ flexDirection: 'row', gap: space[2] }}>
                {(['host', 'guest'] as const).map((r) => (
                  <Pressable key={r} accessibilityRole="radio" accessibilityState={{ selected: role === r }} onPress={() => setRole(role === r ? undefined : r)}
                    style={[styles.chip, { backgroundColor: role === r ? c.ink : 'transparent', borderColor: role === r ? c.ink : c.rule }]}>
                    <Text variant="small" style={{ color: role === r ? c.paper : c.ink2 }}>{r === 'host' ? t('A host') : t('A guest')}</Text>
                  </Pressable>
                ))}
              </View>
            </View>
            <Field label={t('Anything else? (optional)')} value={body} onChangeText={setBody} multiline maxLength={MAX_BODY}
              hint={`${[...body].length}/${MAX_BODY}`} style={{ minHeight: 110, textAlignVertical: 'top', paddingTop: 12 }} />
            <Button big title={mine ? t('Update review') : t('Send review')} busy={busy} onPress={send} />
            {mine && <Button kind="plain" title={t('Delete my review')} onPress={remove} />}
          </Screen>
        )}
      </RequireLogin>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  chip: { paddingHorizontal: space[4], height: 36, borderRadius: radius.pill, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});
