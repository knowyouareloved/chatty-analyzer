import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Progress as EngineProgress } from '../engine/client';
import { EngineFailure, type ImportInput } from '../engine/protocol';
import { isCopyFile, restoreCopy, type Restored } from '../copy/restore';
import { findKnown, findUnanswered, keepRead, leaveNote, nothingNew, openBrought, updateKnown, type Choice, type Known, type Read } from '../flows/bringIn';
import { describeProblem, inputFromFile, SAMPLE_NAME, storeSample, type ImportProblem } from '../flows/importChat';
import { useI18n } from '../i18n';
import { useDesk } from '../reply/DeskContext';
import { navigate, routeHref } from '../router';
import { useServices } from '../services';
import { useSession } from '../session';
import { Page } from '../shell/Page';
import { Banner } from '../ui/Banner';
import { Button } from '../ui/Button';
import { ChooseChat } from './ChooseChat';
import { ImportProgress } from './ImportProgress';
import { KnownChat } from './KnownChat';

/** Where the user is when nothing is being read. */
type Resting =
  | { at: 'idle'; problem?: ImportProblem }
  /** The file holds several chats. */
  | { at: 'choose'; choice: Choice; problem?: ImportProblem };

type Stage =
  | Resting
  | { at: 'working'; fileName: string; progress: EngineProgress | null; long: boolean; from: Resting }
  /** The chat has the same two names as one that is stored. */
  | { at: 'known'; known: Known; saving: boolean }
  | { at: 'restored'; result: Restored };

export interface Importer {
  /** What to show INSTEAD of the screen while something is being read, or when it needs an
   *  answer; null while the screen itself should show. */
  instead: ReactNode | null;
  /** What went wrong last, as a banner; null when nothing did. */
  problem: ReactNode | null;
  clearProblem(): void;
  /** A file that was picked, dropped, or shared into the app. Resolves when RUMU is through with
   *  it: stored, refused, or given up, with every question in between answered. */
  file(file: File): Promise<void>;
  /** The same for bytes or text that are already in memory. */
  startImport(input: ImportInput): void;
  paste(text: string): void;
  sample(): void;
}

/** Text this long is a chat that takes a while: some 100,000 messages. */
const LONG_BYTES = 8 * 1024 * 1024;
const isLong = (input: ImportInput) => {
  if (input.kind === 'text') return input.text.length > LONG_BYTES;
  // A large zip is mostly photos.
  return !/\.zip$/i.test(input.name) && (input.kind === 'blob' ? input.blob.size : input.bytes.byteLength) > LONG_BYTES;
};

/**
 * Bringing something into RUMU, the same way wherever it starts: the import screen, the end of
 * a guide, the start screen, or a file another app handed over. When the file holds several
 * chats, the user says which; when the chat has the names of one that is stored, whether to
 * update that one. A new chat goes on to "which one is you"; the sample, whose "you" RUMU
 * knows, opens at once; a copy of RUMU's own data goes back where it was.
 */
export function useImporter(): Importer {
  const { t, f, join } = useI18n();
  const services = useServices();
  const session = useSession();
  const desk = useDesk();
  const [stage, setStage] = useState<Stage>({ at: 'idle' });
  /** Identifies the running import so a cancelled one cannot finish into the screen. */
  const run = useRef(0);

  /** Told when what was brought is stored, refused or given up. */
  const through = useRef<(() => void) | null>(null);
  const finish = () => {
    through.current?.();
    through.current = null;
  };

  // A file dropped beside the target must not make the browser navigate away to it.
  useEffect(() => {
    const stop = (event: globalThis.DragEvent) => event.preventDefault();
    window.addEventListener('dragover', stop);
    window.addEventListener('drop', stop);
    return () => {
      window.removeEventListener('dragover', stop);
      window.removeEventListener('drop', stop);
    };
  }, []);
  useEffect(
    () => () => {
      run.current++;
      finish();
    },
    [],
  );

  async function work(
    fileName: string,
    job: (cancelled: () => boolean, onProgress: (progress: EngineProgress) => void, takesLong: () => void) => Promise<void>,
    from: Resting = { at: 'idle' },
  ) {
    const mine = ++run.current;
    const cancelled = () => run.current !== mine;
    let long = false;
    let latest: EngineProgress | null = null;
    const show = () => {
      if (!cancelled()) setStage({ at: 'working', fileName, progress: latest, long, from });
    };
    show();
    try {
      await job(
        cancelled,
        (progress) => {
          latest = progress;
          show();
        },
        () => {
          long = true;
          show();
        },
      );
    } catch (error) {
      if (cancelled()) return;
      setStage({ ...from, problem: describeProblem(error) });
      if (from.at === 'idle') finish();
    }
  }

  /** On to a chat's screen, with the list of chats up to date. */
  async function open(chatId: string, name: 'who' | 'overview', cancelled: () => boolean) {
    // Where the work actually ran ('worker' or 'in-process'), for the browser smoke test.
    document.documentElement.dataset.engine = services.engine.mode;
    if (name === 'overview') await session.setSetting('lastChatId', chatId);
    await session.refreshChats();
    // They left this screen while it was being stored: do not pull them back.
    if (cancelled()) return;
    finish();
    services.shell.tap('success');
    navigate({ name, chatId });
  }

  /** A chat was read: is it here already? */
  async function settleOn(read: Read, cancelled: () => boolean, onProgress: (progress: EngineProgress) => void) {
    const known = await findKnown(services, read, { cancelled, onProgress });
    if (cancelled()) return;
    if (!known) {
      const chat = (await findUnanswered(services, read)) ?? (await keepRead(services, read, cancelled));
      return chat ? open(chat.id, 'who', cancelled) : undefined;
    }
    if (!nothingNew(known)) return setStage({ at: 'known', known, saving: false });
    leaveNote({ chatId: known.stored.id, added: 0, already: known.merged.already, changed: 0 });
    return open(known.stored.id, 'overview', cancelled);
  }

  function read(fileName: string, load: () => ImportInput) {
    void work(fileName, async (cancelled, onProgress, takesLong) => {
      const input = load();
      if (isLong(input)) takesLong();
      const opened = await openBrought(services, input, { cancelled, onProgress });
      if (!opened) return;
      if ('choose' in opened) setStage({ at: 'choose', choice: opened.choose });
      else await settleOn(opened.read, cancelled, onProgress);
    });
  }

  function pick(choice: Choice, chat: { id: string; name: string }) {
    const back: Resting = { at: 'choose', choice };
    void work(
      chat.name,
      async (cancelled, onProgress) => {
        const opened = await openBrought(services, choice.input, { cancelled, onProgress, pick: chat.id, ...(choice.owner === undefined ? {} : { owner: choice.owner }) });
        if (opened && 'read' in opened) await settleOn(opened.read, cancelled, onProgress);
      },
      back,
    );
  }

  /** The answer to "you already have this chat". */
  async function answer(known: Known, update: boolean) {
    const mine = ++run.current;
    const left = () => run.current !== mine;
    setStage({ at: 'known', known, saving: true });
    try {
      if (!update) {
        const kept = await keepRead(services, known.read, left);
        return kept ? await open(kept.id, 'who', left) : undefined;
      }
      const chat = await updateKnown(services, known);
      if (chat) {
        // A preview worked out before may still show words that the newer export took back.
        desk.forget(chat.id);
        const { added, already, changed } = known.merged;
        leaveNote({ chatId: chat.id, added, already, changed });
        return await open(chat.id, 'overview', left);
      }
      // Changed or deleted in another tab since the question was asked: look again.
      if (run.current === mine) void work(known.read.input.name, (cancelled, onProgress) => settleOn(known.read, cancelled, onProgress));
    } catch (error) {
      if (run.current !== mine) return;
      setStage({ at: 'idle', problem: describeProblem(error) });
      finish();
    }
  }

  function restore(file: File) {
    void work(file.name, async (cancelled) => {
      const result = await restoreCopy(services, file, { cancelled });
      if (!result) return;
      await session.refreshChats();
      if (result.open && !session.settings.lastChatId) await session.setSetting('lastChatId', result.open);
      if (!cancelled()) setStage({ at: 'restored', result });
      finish();
    });
  }

  const banner = (problem: ImportProblem | undefined): ReactNode | null => {
    if (!problem) return null;
    const params = problem.params ? Object.fromEntries(Object.entries(problem.params).map(([k, v]) => [k, typeof v === 'number' ? f.int(v) : v])) : undefined;
    return (
      <Banner tone="bad" title={t(problem.title, params)}>
        {problem.body && t(problem.body, params)}
      </Banner>
    );
  };
  const stop = (to: Resting) => {
    run.current++;
    setStage(to);
    if (to.at === 'idle') finish();
  };

  let instead: ReactNode | null = null;
  if (stage.at === 'working') {
    instead = (
      <ImportProgress
        fileName={stage.fileName}
        progress={stage.progress}
        long={stage.long}
        onCancel={() => stop(stage.from)}
      />
    );
  } else if (stage.at === 'choose') {
    const { choice, problem } = stage;
    instead = <ChooseChat choice={choice} problem={banner(problem)} onPick={(chat) => pick(choice, chat)} onCancel={() => stop({ at: 'idle' })} />;
  } else if (stage.at === 'known') {
    const { known, saving } = stage;
    instead = (
      <KnownChat
        known={known}
        busy={saving}
        onUpdate={() => void answer(known, true)}
        onKeep={() => void answer(known, false)}
        onCancel={() => stop({ at: 'idle' })}
      />
    );
  } else if (stage.at === 'restored') {
    const { back, here, open } = stage.result;
    const lines = [
      ...(back > 0 ? [back === 1 ? t('data.back.done.one') : t('data.back.done', { n: f.int(back) })] : []),
      ...(here > 0 ? [here === 1 ? t('data.back.some.one') : t('data.back.some', { n: f.int(here) })] : []),
    ];
    instead = (
      <Page title={t('chats.title')} nav="chats">
        <div className="stack" style={{ '--gap': 'var(--space-5)' } as React.CSSProperties} data-restored={`${back}/${here}`}>
          <h1>{t('chats.title')}</h1>
          <Banner tone="good">{join(...lines)}</Banner>
          <Button variant="primary" block href={routeHref(open ? { name: 'overview', chatId: open } : { name: 'chats' })}>
            {open ? t('nav.overview') : t('chats.title')}
          </Button>
        </div>
      </Page>
    );
  }

  return {
    instead,
    problem: stage.at === 'idle' ? banner(stage.problem) : null,
    clearProblem: () => setStage((now) => (now.at === 'idle' ? { at: 'idle' } : now)),
    async file(file) {
      finish(); // a file that comes while another one waits for an answer takes its place
      const done = new Promise<void>((resolve) => (through.current = resolve));
      if (await isCopyFile(file)) restore(file);
      else read(file.name, () => inputFromFile(file));
      return done;
    },
    startImport: (input) => read(input.name, () => input),
    paste(text) {
      read(t('import.paste.label'), () => {
        if (text.trim() === '') throw new EngineFailure({ code: 'empty', detail: 'nothing pasted' });
        return { kind: 'text', name: 'pasted.txt', text };
      });
    },
    sample() {
      void work(SAMPLE_NAME, async (cancelled, onProgress) => {
        const chat = await storeSample(services, session.chats, { cancelled, onProgress });
        if (!chat || cancelled()) return;
        await open(chat.id, 'overview', cancelled);
      });
    },
  };
}
