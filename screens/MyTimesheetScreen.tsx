/** Your own hours and pay, one pay period at a time. */
import React, { useState } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { Heading, Hint, Main, Note, Quiet, Row, StepScreen, Title, useStepColors } from '../components/steps/StepScreen';
import { useAuth } from '../contexts/AuthContext';
import { entryHours, MyPeriod, useMyTimesheet } from '../hooks/useMyTimesheet';
import { useReleaseCopy } from '../hooks/useReleaseCopy';

/** The hook reads who you are once, so trying again means starting it again. */
export default function MyTimesheetScreen() { const [turn, setTurn] = useState(0); return <Hours key={turn} again={() => setTurn(turn + 1)} />; }
function Hours({ again }: { again: () => void }) {
  const navigation = useNavigation<any>(), copy = useReleaseCopy(), c = useStepColors(), { user } = useAuth(), locale = useTranslation().i18n.language || 'en';
  const { loading, error, employee, periods, periodId, setPeriodId, entries, sheet, totalHours } = useMyTimesheet(), [choosing, setChoosing] = useState(false);
  const time = (hours: number) => { const minutes = Math.round((Number(hours) || 0) * 60); return copy('{{h}} h {{m}} min').replace('{{h}}', String(Math.floor(minutes / 60))).replace('{{m}}', String(minutes % 60)); };
  // Pay periods are plain dates, so they must not shift with the phone's time zone.
  const day = (date: string) => new Date(`${date.slice(0, 10)}T00:00:00Z`).toLocaleDateString(locale, { month: 'short', day: 'numeric', timeZone: 'UTC' }), dates = (period: MyPeriod) => `${day(period.starts_on)} – ${day(period.ends_on)}`;
  const clock = (iso: string) => new Date(iso).toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit' }), money = (value: number) => new Intl.NumberFormat(locale, { style: 'currency', currency: 'USD' }).format(Number(value) || 0);
  const screen = (children: React.ReactNode) => <StepScreen step={0} of={0} onBack={() => navigation.goBack()}><Title>{copy('My hours')}</Title>{children}</StepScreen>;
  if (loading) return screen(<Hint>{copy('Loading…')}</Hint>);
  if (!user) return screen(<><Hint>{copy('Please log in to see your hours.')}</Hint><Main text={copy('Sign in')} onPress={() => navigation.navigate('Login', { returnTo: 'MyTimesheet' })} /></>);
  if (error && !employee) return screen(<><Note>{copy('We could not load this. Check your internet and try again.')}</Note><Main text={copy('Try again')} onPress={again} /></>);
  if (!employee) return screen(<><Note>{copy('You are not on a team yet. Ask your boss to send you an invite.')}</Note><Quiet text={copy('Try again')} onPress={again} /></>);
  const period = periods.find(item => item.id === periodId); if (!period) return screen(<><Note>{copy('Your boss has not set up pay periods yet. Your hours will show here after that.')}</Note><Quiet text={copy('Try again')} onPress={again} /></>);
  const approved = sheet?.status === 'approved' || sheet?.status === 'exported', muted = { color: c.muted, fontSize: 15, lineHeight: 21 } as const;
  const line = (label: string, value: string) => <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12, marginTop: 10 }}><Text style={{ color: c.muted, fontSize: 16, flexShrink: 1 }}>{label}</Text><Text style={{ color: c.text, fontSize: 16, fontWeight: '600' }}>{value}</Text></View>;
  return screen(<>
    <TouchableOpacity accessibilityRole="button" accessibilityLabel={`${copy('Pay period')}: ${dates(period)}`} accessibilityState={{ expanded: choosing }} disabled={periods.length < 2} onPress={() => setChoosing(!choosing)} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, marginTop: -10 }}><Text style={{ color: c.text, fontSize: 17, fontWeight: '600' }}>{dates(period)}</Text>{periods.length > 1 && <Ionicons name={choosing ? 'chevron-up' : 'chevron-down'} size={18} color={c.muted} />}</TouchableOpacity>
    {choosing && periods.map(item => <Row key={item.id} role="radio" on={item.id === periodId} text={item.is_locked ? `${dates(item)} · ${copy('No more changes')}` : dates(item)} onPress={() => { setPeriodId(item.id); setChoosing(false); }} />)}
    <View style={{ backgroundColor: c.panel, borderRadius: 20, padding: 20, marginTop: 6 }}><Text style={{ color: c.muted, fontSize: 16 }}>{copy('Total hours')}</Text><Text style={{ color: c.text, fontSize: 40, lineHeight: 46, fontWeight: '700', letterSpacing: -1, marginTop: 2 }}>{time(totalHours)}</Text>
      {sheet ? <>{line(copy('Regular hours'), time(sheet.reg_hours))}{line(copy('Overtime'), time(sheet.ot_hours))}{employee.pay_type === 'hourly' && line(copy('Pay before taxes'), money(sheet.gross_pay))}<Text style={{ color: approved ? c.link : c.text, fontSize: 16, lineHeight: 23, fontWeight: '600', marginTop: 14 }}>{copy(approved ? 'Approved' : 'Awaiting approval')}</Text></> : <Text style={[muted, { marginTop: 8 }]}>{copy('Your boss has not added this up yet. These are the hours you clocked.')}</Text>}
    </View>
    <Heading>{copy('Days you worked')}</Heading>
    {!entries.length && <Hint>{copy('No hours logged this period.')}</Hint>}
    {entries.map(entry => <View key={entry.id} style={{ flexDirection: 'row', gap: 12, backgroundColor: c.panel, borderRadius: 18, padding: 16, marginBottom: 9 }}><View style={{ flex: 1 }}><Text style={{ color: c.text, fontSize: 17, lineHeight: 23, fontWeight: '600' }}>{new Date(entry.clock_in_at).toLocaleDateString(locale, { weekday: 'short', month: 'short', day: 'numeric' })}</Text>
      <Text style={muted}>{entry.clock_out_at ? `${clock(entry.clock_in_at)} – ${clock(entry.clock_out_at)}` : copy('Since {{time}}').replace('{{time}}', clock(entry.clock_in_at))}</Text>{!!entry.job?.name && <Text style={muted}>{entry.job.name}</Text>}{!!entry.break_minutes && <Text style={muted}>{copy('Break: {{m}} min').replace('{{m}}', String(entry.break_minutes))}</Text>}{entry.in_geofence === false && <Text style={muted}>{copy('Off site')}</Text>}</View>
      <Text style={{ color: c.text, fontSize: 17, lineHeight: 23, fontWeight: '700' }}>{entry.clock_out_at ? time(entryHours(entry)) : copy('On the clock')}</Text></View>)}
  </>);
}
