import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, AppState, Linking, Pressable, RefreshControl, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { requestPinWidget } from 'react-native-android-widget';
import { cached, Data, load, loadGroups, savedGroups, saveGroups, Session } from './src/api';
import { clock, dayName, moment, sameDay } from './src/format';
import { LOOK } from './src/look';
import { enablePush, PushState } from './src/push';
import { redrawWidget, WIDGET } from './src/widget';

export default function App() {
  const [data, setData] = useState<Data | null>(null);
  const [offline, setOffline] = useState(false);
  const [busy, setBusy] = useState(false);
  const [groups, setGroups] = useState<string[]>([]);
  const [mine, setMine] = useState<string[] | null>(null);
  const [push, setPush] = useState<PushState | null>(null);
  const mineRef = useRef<string[] | null>(null);

  const refresh = useCallback(async () => {
    setBusy(true);
    try {
      setData(await load());
      setGroups(await loadGroups());
      setOffline(false);
      redrawWidget().catch(console.warn);
    } catch {
      setOffline(true);
      const old = await cached();
      setData((d) => d ?? old);
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    (async () => {
      mineRef.current = await savedGroups();
      setMine(mineRef.current);
      refresh();
      setPush(await enablePush(mineRef.current));
    })();
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') refresh(); });
    return () => sub.remove();
  }, [refresh]);

  const choose = async (next: string[] | null) => {
    mineRef.current = next;
    setMine(next);
    await saveGroups(next);
    redrawWidget().catch(console.warn);
    setPush(await enablePush(next));
  };
  const toggle = (g: string, on: boolean) => {
    const now = mine ?? groups;
    const next = on ? [...now, g] : now.filter((x) => x !== g);
    choose(groups.every((x) => next.includes(x)) ? null : next);
  };

  const addWidget = async () => {
    if (!(await requestPinWidget({ widgetName: WIDGET }).catch(() => false))) {
      Alert.alert('Widget toevoegen', 'Houd een lege plek op je startscherm ingedrukt, kies Widgets en zoek PMC Training.');
    }
  };

  const status = data?.status;
  const look = LOOK[status?.state ?? 'unknown'];
  const today = data?.sessions.filter((s) => sameDay(s.starts_at, new Date())) ?? [];
  const later = data?.sessions.filter((s) => !sameDay(s.starts_at, new Date())) ?? [];

  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <SafeAreaView style={s.screen}>
        <ScrollView contentContainerStyle={s.content} refreshControl={<RefreshControl refreshing={busy} onRefresh={refresh} />}>
          <Text style={s.app}>PMC Training · BMX</Text>

          {offline && <Text style={s.warn}>Geen verbinding. Dit is de laatst bekende status. Trek omlaag om opnieuw te proberen.</Text>}

          <View style={[s.card, { backgroundColor: look.bg }]} accessible accessibilityRole="summary">
            <Text style={s.state}>{data ? look.title : 'Laden…'}</Text>
            {status && status.label !== look.title && <Text style={s.onCard}>{status.label}</Text>}
            {status?.trainer_updated_at && <Text style={s.onCard}>Door de trainers aangepast: {moment(status.trainer_updated_at)}</Text>}
            {status && <Text style={s.small}>Laatst gecontroleerd: {moment(status.checked_at)}</Text>}
          </View>
          {status?.trainer_updated_at && today.length > 0 && !sameDay(status.trainer_updated_at, new Date()) &&
            <Text style={s.warn}>De trainers hebben de status vandaag nog niet aangepast.</Text>}

          <Text style={s.h2} accessibilityRole="header">Vandaag</Text>
          {today.length ? today.map((x) => <Row key={x.uid} x={x} />) : <Text style={s.muted}>Geen BMX-training in de clubkalender.</Text>}

          <Text style={s.h2} accessibilityRole="header">Komende twee weken</Text>
          {later.length ? later.map((x, i) => (
            <View key={x.uid}>
              {(i === 0 || !sameDay(later[i - 1].starts_at, x.starts_at)) && <Text style={s.day}>{dayName(x.starts_at)}</Text>}
              <Row x={x} />
            </View>
          )) : <Text style={s.muted}>De club heeft nog geen trainingen in de kalender gezet.</Text>}

          <Text style={s.h2} accessibilityRole="header">Meldingen</Text>
          <Text style={s.muted}>Je krijgt een melding als de status verandert, vanaf 17:00 tot de laatste training begint.</Text>
          {push === 'denied' && <Button label="Meldingen staan uit. Open de instellingen" onPress={() => Linking.openSettings()} />}
          {push === 'failed' && <Button label="Meldingen instellen is niet gelukt. Probeer opnieuw" onPress={() => choose(mine)} />}
          {groups.map((g) => (
            <View key={g} style={s.row}>
              <Text style={s.rowText}>{g}</Text>
              <Switch accessibilityLabel={`Meldingen voor ${g}`} value={mine === null || mine.includes(g)} onValueChange={(v) => toggle(g, v)} />
            </View>
          ))}

          <Button label="Zet de widget op je startscherm" onPress={addWidget} />
          <Button label="Open de clubsite" onPress={() => Linking.openURL('https://pmccycling.be/verkeerslicht')} />
        </ScrollView>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const Row = ({ x }: { x: Session }) => (
  <View style={s.row}>
    <Text style={s.rowText}>{x.title}</Text>
    <Text style={s.time}>{clock(x.starts_at)}{x.ends_at ? `–${clock(x.ends_at)}` : ''}</Text>
  </View>
);

const Button = ({ label, onPress }: { label: string; onPress: () => void }) => (
  <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [s.button, pressed && { opacity: 0.6 }]}>
    <Text style={s.buttonText}>{label}</Text>
  </Pressable>
);

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F6F7F8' },
  content: { padding: 20, paddingBottom: 40 },
  app: { fontSize: 16, fontWeight: '600', color: '#4A5560', marginBottom: 12 },
  card: { borderRadius: 16, padding: 24, gap: 8 },
  state: { fontSize: 32, fontWeight: '700', color: '#FFF' },
  onCard: { fontSize: 16, color: '#FFF' },
  small: { fontSize: 14, color: '#FFF' },
  warn: { fontSize: 15, color: '#6B3A00', backgroundColor: '#FFF1DC', borderRadius: 10, padding: 12, marginVertical: 12 },
  h2: { fontSize: 20, fontWeight: '700', color: '#1B2127', marginTop: 28, marginBottom: 6 },
  day: { fontSize: 15, fontWeight: '600', color: '#4A5560', marginTop: 12 },
  muted: { fontSize: 15, color: '#4A5560' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 48, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: '#C5CCD3' },
  rowText: { fontSize: 16, color: '#1B2127', flexShrink: 1 },
  time: { fontSize: 16, color: '#1B2127', fontVariant: ['tabular-nums'] },
  button: { marginTop: 20, minHeight: 48, borderRadius: 10, borderWidth: 1, borderColor: '#4A5560', justifyContent: 'center', alignItems: 'center', paddingHorizontal: 16 },
  buttonText: { fontSize: 16, fontWeight: '600', color: '#1B2127', textAlign: 'center' },
});
