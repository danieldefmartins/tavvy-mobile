/** Staff start and stop work here. Works without internet: the hook keeps the time and sends it later. */
import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { Heading, Hint, Main, Note, Quiet, Row, StepScreen, Title, useStepColors } from '../components/steps/StepScreen';
import { useAuth } from '../contexts/AuthContext';
import { useReleaseCopy } from '../hooks/useReleaseCopy';
import { useTimeClock } from '../hooks/useTimeClock';

/** Server answers are for developers; this says what to do. */
const problemFor = (error = '') => /already clocked in/i.test(error) ? 'You are already clocked in.' : /no open entry/i.test(error) ? 'You are already clocked out.' : /job not found/i.test(error) ? 'That job is not open anymore. Pick another one.' : /no active employee/i.test(error) ? 'You are not on a team yet. Ask your boss to send you an invite.' : 'That did not save. Check your internet and try again.';
export default function TimeClockScreen() {
  const navigation = useNavigation<any>(), copy = useReleaseCopy(), c = useStepColors(), { user } = useAuth(), locale = useTranslation().i18n.language || 'en';
  const { loading, submitting, employee, openEntry, jobs, pendingSync, refused, error, clockIn, clockOut, reload } = useTimeClock();
  const [job, setJob] = useState<string | null>(null), [problem, setProblem] = useState(''), [away, setAway] = useState(false), [, tick] = useState(0);
  // Keep the time worked moving while the clock runs.
  useEffect(() => { if (!openEntry) return; const timer = setInterval(() => tick(value => value + 1), 30000); return () => clearInterval(timer); }, [openEntry]);
  useEffect(() => { if (jobs.length && !jobs.some(item => item.id === job)) setJob(jobs[0].id); }, [jobs, job]);
  const punch = async () => {
    if (submitting) return; setProblem(''); setAway(false);
    try {
      const starting = !openEntry, answer = starting ? await clockIn(job) : await clockOut();
      if (!answer.ok) { setProblem(problemFor(answer.error)); if (/already clocked in|no open entry/i.test(answer.error || '')) void reload(); } else if (starting && answer.in_geofence === false) setAway(true);
    } catch { setProblem('We could not find where you are. Turn on location on your phone and try again.'); }
  };
  const screen = (children: React.ReactNode) => <StepScreen step={0} of={0} onBack={() => navigation.goBack()}>{children}</StepScreen>;
  if (loading && !employee) return screen(<Hint>{copy('Loading…')}</Hint>);
  if (!user) return screen(<><Title>{copy('Time clock')}</Title><Hint>{copy('Please log in to use the time clock.')}</Hint><Main text={copy('Sign in')} onPress={() => navigation.navigate('Login', { returnTo: 'TimeClock' })} /></>);
  if (error && !employee) return screen(<><Title>{copy('Time clock')}</Title><Note>{copy('We could not load this. Check your internet and try again.')}</Note>{pendingSync && <Note>{copy('Your time is saved on this phone. Open this screen again when you have internet, so we can send it.')}</Note>}<Main text={copy('Try again')} onPress={() => void reload()} /></>);
  if (!employee) return screen(<><Title>{copy('Time clock')}</Title><Note>{copy('You are not on a team yet. Ask your boss to send you an invite.')}</Note><Quiet text={copy('Try again')} onPress={() => void reload()} /></>);
  const started = openEntry ? new Date(openEntry.clock_in_at) : null, minutes = started ? Math.max(0, Math.floor((Date.now() - started.getTime()) / 60000)) : 0;
  return screen(<>
    <Title kicker={copy('Hi, {{name}}').replace('{{name}}', () => employee.full_name)}>{copy(started ? 'On the clock' : "You're clocked out")}</Title>
    {!!started && <View style={{ backgroundColor: c.panel, borderRadius: 20, padding: 20 }}>
      <Text style={{ color: c.text, fontSize: 40, lineHeight: 46, fontWeight: '700', letterSpacing: -1 }}>{copy('{{h}} h {{m}} min').replace('{{h}}', String(Math.floor(minutes / 60))).replace('{{m}}', String(minutes % 60))}</Text>
      <Text style={{ color: c.muted, fontSize: 16, lineHeight: 23, marginTop: 4 }}>{[copy('Since {{time}}').replace('{{time}}', started.toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit' })), openEntry?.job?.name || jobs.find(item => item.id === openEntry?.job_id)?.name].filter(Boolean).join(' · ')}</Text>
      {openEntry?.in_geofence != null && <Text style={{ color: c.text, fontSize: 16, lineHeight: 23, marginTop: 4 }}>{copy(openEntry.in_geofence ? 'On site' : 'Off site')}</Text>}
    </View>}
    {!started && <><Heading>{copy('Where are you working?')}</Heading>{jobs.length ? jobs.map(item => <Row key={item.id} role="radio" on={job === item.id} text={[item.name, item.address].filter(Boolean).join('\n')} onPress={() => setJob(item.id)} />) : <Hint>{copy('There are no jobs on the list. You can still clock in.')}</Hint>}</>}
    {away && <Note>{copy('You clocked in away from the job site. Your supervisor will see this.')}</Note>}
    {!!refused && <Note>{copy('One time you saved without internet was not accepted: {{time}}. Tell your boss, so they can add it.').replace('{{time}}', new Date(refused).toLocaleString(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' }))}</Note>}{pendingSync && <Note>{copy('Your time is saved on this phone. Open this screen again when you have internet, so we can send it.')}</Note>}
    {!!problem && <Note>{copy(problem)}</Note>}
    <Main text={copy(submitting ? 'Getting your location…' : started ? 'Clock out' : 'Clock in')} disabled={submitting || loading} onPress={() => void punch()} />
    <Hint center>{copy('We save where you are when you clock in and out. Your boss can see it.')}</Hint>
    {pendingSync && <Quiet text={copy('Send it now')} onPress={() => void reload()} />}
  </>);
}
