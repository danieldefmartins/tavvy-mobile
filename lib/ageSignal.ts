/**
 * Asks the phone for the person's age group, only where a law requires it. Tavvy never asks for an age itself.
 * Same rules as the shared piece of our games (games/_shared/age-signal/INSTALL.md), adapted to Expo.
 *
 *   startAgeSignal(() => homeIsInFrontAndNothingIsOpen)   once per start. Nothing waits for it.
 *   isTooYoungForAccount()                                asked when somebody makes an account (lib/agePhone.ts)
 *
 * The group stays in memory, is never sent or logged, and may be used only for the law and age-appropriate use,
 * never for ads or statistics. Only "already asked" is saved on the phone.
 */
export type AgeGroup = 'unknown' | 'under13' | '13-15' | '16-17' | 'adult';
type Answer = { result?: string; group?: string };
export type AgePhone = { check(): Promise<Answer>; ask(): Promise<Answer>; stop(): Promise<unknown> };
export type AgeNote = { getItem(key: string): Promise<string | null>; setItem(key: string, value: string): Promise<unknown> };

const NOTE = 'agesignal.asked', TRIES = 5, GROUPS: AgeGroup[] = ['under13', '13-15', '16-17', 'adult'];
export function createAgeSignal(phone: AgePhone | null, note: AgeNote, sleep = (ms: number) => new Promise<void>(done => setTimeout(done, ms))) {
  let group: AgeGroup = 'unknown', running: Promise<AgeGroup> | null = null, answered = false;
  const calms = new Set<() => boolean>(), calm = () => [...calms].some(one => one());
  const asked = async () => { try { return await note.getItem(NOTE) === '1'; } catch { return false; } };
  const call = async (method: keyof AgePhone): Promise<Answer> => { try { return (await phone![method]() as Answer) ?? {}; } catch { return { result: 'error' }; } };

  async function run(again: boolean): Promise<AgeGroup> {
    if (!phone || answered || (!again && await asked())) return group;
    if (!again) await sleep(1000); // the first screen stands for a moment
    if ((await call('check')).result !== 'yes') return group; // not required, or no answer: nothing. The next start looks again.
    for (let back = 0; back < TRIES;) {
      while (!calm()) await sleep(250);
      let waiting = true, stopped = false;
      const question = call('ask').finally(() => { waiting = false; });
      // The phone is slow and the person went on. The question must not come up there.
      void (async () => { while (waiting && !stopped) { await sleep(100); if (waiting && !calm()) { stopped = true; back++; void call('stop'); } } })();
      const answer = await question;
      if (answer.result === 'shared' || answer.result === 'refused') {
        answered = true;
        if (answer.result === 'shared' && GROUPS.includes(answer.group as AgeGroup)) group = answer.group as AgeGroup;
        try { await note.setItem(NOTE, '1'); } catch { /* asks again at the next start */ }
        return group;
      }
      if (answer.result !== 'later' && !stopped) return group;
      await sleep(2000); // another window was in the way, or the person went on: once more when it is calm
    }
    return group;
  }
  /** calm: true while a question may appear. again: also when an earlier start was answered, because a new start does not know the group. */
  function start(calmHere: () => boolean, again = false): Promise<AgeGroup> {
    calms.add(calmHere);
    if (running) return again ? running.then(known => answered || known !== 'unknown' ? known : start(calmHere, true)) : running;
    running = run(again).catch(() => group).finally(() => { running = null; calms.clear(); });
    return running;
  }
  return {
    start, group: () => group,
    /**
     * Before an account is made. Only a clear "under 13" stops it: no law there, no answer, a refusal or a slow
     * phone do not, or nobody with an older phone could join.
     */
    async under13(calmHere: () => boolean, patience = 8000): Promise<boolean> {
      let here = true;
      const known = await Promise.race([start(() => here && calmHere(), true), sleep(patience).then(() => group)]);
      here = false;
      return known === 'under13';
    },
  };
}
