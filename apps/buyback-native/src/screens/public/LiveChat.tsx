import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { ScrollView, Text, TextInput, View } from 'react-native';
import { api, chatToken, saveChatToken } from '../../session';
import { useDocked, useIsFocused } from '../../nav';
import { useAiAsk } from '@almash/kit/native-app/AiAsk';
import { useMe } from '../../auth';
import { H1, Note, P, Pressy, Skeleton, Trouble, useTheme } from '../../ui';
import { HIT, ON_ACCENT, space, type } from '../../theme';

type Msg = { id: number; sender: 'visitor' | 'bot' | 'staff'; body: string; name: string | null };
type View1 = { status: 'open' | 'waiting' | 'closed'; messages: Msg[] };

/** The site's live chat: a price is read from the price table, other questions from our answers, and a person takes over when needed. */
export function LiveChat() {
  const { c } = useTheme(); const seller = useMe().roles.includes('seller') /* a chat of a seller opens for that seller only */; const front = useIsFocused(); useDocked(); const list = useRef<ComponentRef<typeof ScrollView>>(null); const end = useRef(true); // a new line scrolls into view only for someone who is at the end
  const [site, setSite] = useState<{ on: boolean; greeting: string } | null>(null); const [err, setErr] = useState<{ text: string; code: string } | null>(null);
  const ask = useAiAsk(); // the first words leave the phone only after a yes to the AI services that read them
  const [v, setV] = useState<View1>({ status: 'open', messages: [] }); const [body, setBody] = useState(''); const [busy, setBusy] = useState(false); const [bad, setBad] = useState('');
  const start = useCallback(async () => { const r = await api.get<{ on: boolean; greeting: string }>('public', '/chat'); if (r.ok) { setSite(r.data); setErr(null); } else setErr({ text: r.error, code: r.code }); }, []);
  const load = useCallback(async () => {
    const t = await chatToken(); if (!t) return;
    const r = await api.get<View1>(seller ? 'seller' : 'public', `/chat/${encodeURIComponent(t)}`);
    if ((await chatToken()) !== t) return; // signed out while it was on its way
    if (r.ok) { setV(r.data); if (r.data.status === 'closed') await saveChatToken(null); } else if (r.code === 'not_found') { await saveChatToken(null); setV({ status: 'open', messages: [] }); }
  }, [seller]);
  useEffect(() => () => setV({ status: 'open', messages: [] }), [seller]); // another person: their own chat, or an empty one
  useEffect(() => { void start(); }, [start]);
  useEffect(() => { if (!front) return; void load(); const t = setInterval(() => { void load(); }, 5000); return () => clearInterval(t); }, [front, load]);
  const send = async () => {
    const text = body.trim(); if (!text || busy) return;
    setBusy(true); setBad('');
    const r = await api.post<{ token: string }>(seller ? 'seller' : 'public', '/chat', { token: await chatToken(), body: text });
    if (r.ok) { await saveChatToken(r.data.token); setBody(''); end.current = true; await load(); } else setBad(r.error);
    setBusy(false);
  };
  if (err) return <View style={{ flex: 1, padding: space.l, backgroundColor: c.bg }}><Trouble text={err.text} code={err.code} retry={start} /></View>;
  if (!site) return <View style={{ flex: 1, padding: space.l, backgroundColor: c.bg }}><Skeleton lines={3} /></View>;
  if (!site.on) return <View style={{ flex: 1, padding: space.l, backgroundColor: c.bg }}><Trouble text="The chat is closed right now. Write to us from the Contact page." code="refused" /></View>;
  const bubble = (k: string | number, mine: boolean, text: string, name?: string | null) => (
    <View key={k} style={{ alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '85%', borderRadius: 16, paddingHorizontal: space.m, paddingVertical: space.s + 2, backgroundColor: mine ? c.ink : c.surface }}>
      {name ? <Text style={{ color: c.text2, fontSize: type.small, fontWeight: '600' }}>{name}</Text> : null}<Text selectable style={{ color: mine ? c.onInk : c.text, fontSize: type.body, lineHeight: 22 }}>{text}</Text></View>);
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView ref={list} style={{ flex: 1 }} contentContainerStyle={{ padding: space.l, gap: space.s }} keyboardShouldPersistTaps="handled" scrollEventThrottle={32}
        onScroll={({ nativeEvent: e }) => { end.current = e.contentOffset.y + e.layoutMeasurement.height >= e.contentSize.height - 60; }} onContentSizeChange={() => { if (end.current) list.current?.scrollToEnd({ animated: true }); }}>
        <H1>Chat with us</H1>
        {bubble('hi', false, site.greeting || 'Hi. Ask me what your device is worth, or anything about selling it.')}
        {v.messages.map((m) => bubble(m.id, m.sender === 'visitor', m.body, m.sender === 'staff' ? m.name : null))}
        {v.status === 'waiting' ? <P quiet>A person on our team will reply here or by email.</P> : v.status === 'closed' ? <P quiet>This chat has ended. Send a line to start a new one.</P> : null}
        {bad ? <Note kind="bad">{bad}</Note> : null}
        {ask.note ? <P quiet>{ask.note}</P> : null}
      </ScrollView>
      {ask.card ? <View style={{ padding: space.l, borderTopWidth: 1, borderColor: c.line, backgroundColor: c.card }}>{ask.card}</View> : (
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: space.s, padding: space.s, borderTopWidth: 1, borderColor: c.line, backgroundColor: c.card }}>
        <TextInput accessibilityLabel="Your message" placeholder="Your message" placeholderTextColor={c.text2} value={body} onChangeText={setBody} maxLength={1000} multiline style={{ flex: 1, minWidth: 0, minHeight: HIT, maxHeight: 120, borderRadius: 22, borderWidth: 1, borderColor: c.line, paddingHorizontal: space.l, paddingVertical: 10, fontSize: type.input, color: c.text, backgroundColor: c.bg }} />
        <Pressy label="Send" disabled={busy || !body.trim()} onPress={() => ask.first(() => { void send(); })}><View style={{ minHeight: HIT, paddingHorizontal: space.l, borderRadius: 22, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center', opacity: busy || !body.trim() ? 0.5 : 1 }}><Text style={{ color: ON_ACCENT, fontWeight: '700', fontSize: type.body }}>Send</Text></View></Pressy>
      </View>)}
    </View>
  );
}
