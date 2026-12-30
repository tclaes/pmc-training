import AsyncStorage from '@react-native-async-storage/async-storage';

// The publishable key is meant to be public: database rules only let it read the status and
// sessions, and register a phone for alerts.
const URL_ = 'https://uabafpbdfdvyrpvhwzid.supabase.co/rest/v1';
const KEY = 'sb_publishable_vh6MvjW2a4B_FT4ND8sdkw_mt6CWdt8';

export type State = 'on' | 'off' | 'doubt' | 'unknown';
export interface Status { state: State; label: string; trainer_updated_at: string | null; checked_at: string }
export interface Session { uid: string; title: string; group_name: string; location: string | null; starts_at: string; ends_at: string | null }
export interface Data { status: Status | null; sessions: Session[] }

async function call<T>(path: string, body?: object): Promise<T | null> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 15_000);
  try {
    const r = await fetch(URL_ + path, {
      method: body ? 'POST' : 'GET',
      headers: { apikey: KEY, 'Content-Type': 'application/json' },
      body: body && JSON.stringify(body),
      signal: ctl.signal,
    });
    if (!r.ok) throw new Error(`Server answered ${r.status}`);
    const t = await r.text();
    return t ? (JSON.parse(t) as T) : null;
  } finally {
    clearTimeout(timer);
  }
}

export async function load(): Promise<Data> {
  const from = new Date(); from.setHours(0, 0, 0, 0);
  const to = new Date(from.getTime() + 15 * 86_400_000);
  const [status, sessions] = await Promise.all([
    call<Status[]>('/training_status?select=state,label,trainer_updated_at,checked_at'),
    call<Session[]>(`/sessions?select=*&order=starts_at&starts_at=gte.${from.toISOString()}&starts_at=lt.${to.toISOString()}`),
  ]);
  const data = { status: status?.[0] ?? null, sessions: sessions ?? [] };
  await AsyncStorage.setItem('data', JSON.stringify(data));
  return data;
}

export async function loadGroups(): Promise<string[]> {
  const rows = (await call<{ group_name: string }[]>('/sessions?select=group_name')) ?? [];
  return [...new Set(rows.map((r) => r.group_name))].sort();
}

export const cached = async (): Promise<Data | null> => JSON.parse((await AsyncStorage.getItem('data')) ?? 'null');

/** null follows every group, an empty list turns alerts off. */
export const savedGroups = async (): Promise<string[] | null> => JSON.parse((await AsyncStorage.getItem('groups')) ?? 'null');

export const saveGroups = (g: string[] | null) => AsyncStorage.setItem('groups', JSON.stringify(g));

export const register = (token: string, groups: string[] | null) =>
  call('/rpc/register_device', { p_token: token, p_groups: groups });
