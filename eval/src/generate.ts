// A fictional two-person chat from a seed: who writes how much, on which days, with which
// safety scenes. The result is a list of plain messages; render.ts turns it into the text of
// a WhatsApp or LINE export, so the evaluation goes through the same parser as a real import.
import { rng, type Rng } from './rng';
import { VOCABULARY, type Lang, type SafetyTopic, type Side } from './lines';

export interface ChatSpec {
  seed: number;
  lang: Lang;
  /** Days from the first message to the last. */
  days: number;
  /** Messages on an average active day. */
  perDay: number;
  /** Share of the messages the reader writes (0.5 is even). */
  youShare: number;
  /** Safety scenes in the chat; none for a chat without safety topics. */
  scenes: readonly SafetyTopic[];
  /** A run of days without messages, somewhere in the middle. */
  silenceDays?: number;
  /** The second half is this many times as busy as the first (a turning point). */
  secondHalf?: number;
}

export interface GenMessage {
  /** Wall-clock time: year, month, day, hour, minute. */
  at: [number, number, number, number, number];
  side: Side;
  text: string;
  /** 'media' and 'call' are written by the renderer in the format's own words. */
  kind: 'text' | 'media' | 'call';
}

const START = Date.UTC(2025, 0, 6); // a Monday

function line(r: Rng, lang: Lang, side: Side): string {
  const v = VOCABULARY[lang];
  return r.chance(0.3) ? r.pick(side === 'you' ? v.you : v.them) : r.pick(v.both);
}

export function generateChat(spec: ChatSpec): GenMessage[] {
  const r = rng(spec.seed);
  const v = VOCABULARY[spec.lang];
  const out: GenMessage[] = [];
  const silenceFrom = spec.silenceDays ? Math.floor(spec.days * 0.4) : -1;
  const silenceTo = silenceFrom + (spec.silenceDays ?? 0);
  // Scenes and long messages are spread over the chat, each on a day of its own.
  const special = new Map<number, readonly (readonly [Side, string])[]>();
  const place = (fraction: number, lines: readonly (readonly [Side, string])[]): void => {
    let day = Math.min(spec.days - 1, Math.max(0, Math.floor(spec.days * fraction)));
    while (special.has(day) || (day > silenceFrom && day <= silenceTo)) day = (day + 1) % spec.days;
    special.set(day, lines);
  };
  spec.scenes.forEach((topic, i) => place((i + 1) / (spec.scenes.length + 1), v.scenes[topic]));
  v.long.forEach((entry, i) => place(0.15 + 0.3 * i, [entry]));

  for (let day = 0; day < spec.days; day++) {
    if (day > silenceFrom && day <= silenceTo) continue;
    const scene = special.get(day);
    const first = day === 0 || day === spec.days - 1;
    if (!scene && !first && r.chance(0.12)) continue; // a quiet day
    const busy = (spec.secondHalf ?? 1) !== 1 && day >= spec.days / 2 ? (spec.secondHalf as number) : 1;
    const count = Math.max(first ? 2 : 1, Math.round(spec.perDay * busy * (0.4 + 1.2 * r.next())));
    const date = new Date(START + day * 86_400_000);
    const ymd: [number, number, number] = [date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate()];
    // Minutes of the day, in order: a morning start and bursts through the day.
    let minute = 7 * 60 + r.below(180);
    const stamp = (): [number, number, number, number, number] => [...ymd, Math.floor(minute / 60), minute % 60];
    const step = (): void => { minute = Math.min(23 * 60 + 59, minute + r.pick([0, 1, 1, 2, 3, 5, 12, 45, 150, 320])); };
    let side: Side = r.chance(spec.youShare) ? 'you' : 'them';
    const sceneAt = scene ? Math.floor(count / 2) : -1;
    for (let i = 0; i < count; i++) {
      if (i === sceneAt && scene) {
        minute = Math.min(minute + 250, 21 * 60); // a scene starts after a pause, so it starts a conversation
        for (const [who, text] of scene) {
          out.push({ at: stamp(), side: who, text, kind: 'text' });
          minute = Math.min(23 * 60 + 59, minute + 1);
        }
        continue;
      }
      if (r.chance(0.45)) side = r.chance(spec.youShare) ? 'you' : 'them';
      const roll = r.next();
      if (roll < 0.02) out.push({ at: stamp(), side, text: '', kind: 'media' });
      else if (roll < 0.025) out.push({ at: stamp(), side, text: '', kind: 'call' });
      else out.push({ at: stamp(), side, text: line(r, spec.lang, side), kind: 'text' });
      step();
    }
  }
  return out;
}
