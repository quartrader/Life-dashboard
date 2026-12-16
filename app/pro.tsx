import { useEffect, useState } from 'react';
import { Alert, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '@/theme/AppProvider';
import { PRO_FEATURES, getProPrice, purchasePro, restorePro } from '@/lib/pro';
import { Button, Card, Row, Screen, T, haptic, space } from '@/components/ui';

export default function ProScreen() {
  const { isPro, colors: c } = useApp();
  const [price, setPrice] = useState<string | null>(null);
  const [busy, setBusy] = useState<'buy' | 'restore' | null>(null);

  useEffect(() => {
    if (!isPro) getProPrice().then(setPrice);
  }, [isPro]);

  const buy = async () => {
    setBusy('buy');
    try {
      const ok = await purchasePro();
      if (ok) {
        haptic('success');
        Alert.alert('Welcome to Pro', 'Thank you! All Pro features are now unlocked.', [{ text: 'Great', onPress: () => router.back() }]);
      }
    } catch (e: any) {
      Alert.alert('Purchase not completed', e?.message ?? 'Please try again.');
    } finally {
      setBusy(null);
    }
  };

  const restore = async () => {
    setBusy('restore');
    try {
      const ok = await restorePro();
      Alert.alert(ok ? 'Purchase restored' : 'No purchase found', ok ? 'Pro is active on this device.' : 'We could not find a Pro purchase for this store account.');
    } catch (e: any) {
      Alert.alert('Could not restore', e?.message ?? 'Please try again.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <Screen back>
      <View style={{ alignItems: 'center', marginTop: space.md }}>
        <View style={{ width: 76, height: 76, borderRadius: 38, backgroundColor: c.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="sparkles" size={36} color={c.primary} />
        </View>
        <T variant="display" center style={{ marginTop: space.md }}>
          Life Dashboard Pro
        </T>
        <T muted center style={{ marginTop: 6, maxWidth: 320 }}>
          {isPro ? 'Pro is active. Thank you for supporting Life Dashboard.' : 'One purchase, yours forever. No subscription.'}
        </T>
      </View>
      <Card style={{ marginTop: space.xl }}>
        {PRO_FEATURES.map((f, i) => (
          <Row key={f.title} gap={space.md} style={{ paddingVertical: 10, alignItems: 'flex-start', borderTopWidth: i ? 1 : 0, borderTopColor: c.border }}>
            <Ionicons name={f.icon as any} size={22} color={c.primary} style={{ marginTop: 2 }} />
            <View style={{ flex: 1 }}>
              <T variant="label">{f.title}</T>
              <T variant="caption" muted>
                {f.body}
              </T>
            </View>
            {isPro ? <Ionicons name="checkmark-circle" size={20} color={c.success} /> : null}
          </Row>
        ))}
      </Card>
      <T variant="caption" muted center style={{ marginTop: space.md }}>
        Free always includes tasks, calendar, notes, important-info reminders, the standard dashboard and weekly statistics.
      </T>
      {!isPro ? (
        <View style={{ marginTop: space.xl, gap: space.sm }}>
          <Button title={price ? `Upgrade for ${price}` : 'Upgrade to Pro'} icon="lock-open-outline" onPress={buy} loading={busy === 'buy'} disabled={!!busy} />
          <Button title="Restore purchase" variant="ghost" onPress={restore} loading={busy === 'restore'} disabled={!!busy} />
        </View>
      ) : null}
    </Screen>
  );
}
