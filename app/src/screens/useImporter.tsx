import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Progress as EngineProgress } from '../engine/client';
import { EngineFailure, type ImportInput } from '../engine/protocol';
import { isCopyFile, restoreCopy, type Restored } from '../copy/restore';
import { describeProblem, importAndStore, inputFromFile, SAMPLE_NAME, storeSample, type ImportProblem } from '../flows/importChat';
import { useI18n } from '../i18n';
import { navigate, routeHref } from '../router';
import { useServices } from '../services';
import { useSession } from '../session';
import { Page } from '../shell/Page';
import { Banner } from '../ui/Banner';
import { Button } from '../ui/Button';
import { ImportProgress } from './ImportProgress';

type Stage =
  | { at: 'idle'; problem?: ImportProblem }
  | { at: 'working'; fileName: string; progress: EngineProgress | null }
  | { at: 'restored'; result: Restored };

export interface Importer {
  /** What to show INSTEAD of the screen while something is being read, or when it needs an
   *  answer; null while the screen itself should show. */
  instead: ReactNode | null;
  /** What went wrong last, as a banner; null when nothing did. */
  problem: ReactNode | null;
  clearProblem(): void;
  /** A file that was picked, dropped, or shared into the app. */
  file(file: File): void;
  paste(text: string): void;
  sample(): void;
}

/**
 * Bringing something into RUMU, the same way wherever it starts: the import screen, the end of
 * a guide, the start screen, or a file another app handed over. A chat goes on to "which one
 * is you"; the sample, whose "you" RUMU knows, opens at once; a copy of RUMU's own data goes
 * back where it was.
 */
export function useImporter(): Importer {
  const { t, f, join } = useI18n();
  const services = useServices();
  const session = useSession();
  const [stage, setStage] = useState<Stage>({ at: 'idle' });
  /** Identifies the running import so a cancelled one cannot finish into the screen. */
  const run = useRef(0);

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
  useEffect(() => () => void run.current++, []);

  async function work(fileName: string, job: (cancelled: () => boolean, onProgress: (progress: EngineProgress) => void) => Promise<void>) {
    const mine = ++run.current;
    const cancelled = () => run.current !== mine;
    setStage({ at: 'working', fileName, progress: null });
    try {
      await job(cancelled, (progress) => {
        if (!cancelled()) setStage({ at: 'working', fileName, progress });
      });
    } catch (error) {
      if (!cancelled()) setStage({ at: 'idle', problem: describeProblem(error) });
    }
  }

  function read(fileName: string, load: () => Promise<ImportInput>) {
    void work(fileName, async (cancelled, onProgress) => {
      const input = await load();
      if (cancelled()) return;
      const chat = await importAndStore(services, input, { cancelled, onProgress });
      if (!chat || cancelled()) return;
      // Where the work actually ran ('worker' or 'in-process'), for the browser smoke test.
      document.documentElement.dataset.engine = services.engine.mode;
      await session.refreshChats();
      navigate({ name: 'who', chatId: chat.id });
    });
  }

  function restore(file: File) {
    void work(file.name, async (cancelled) => {
      const result = await restoreCopy(services, file);
      await session.refreshChats();
      if (result.open && !session.settings.lastChatId) await session.setSetting('lastChatId', result.open);
      if (!cancelled()) setStage({ at: 'restored', result });
    });
  }

  const params =
    stage.at === 'idle' && stage.problem?.params ? Object.fromEntries(Object.entries(stage.problem.params).map(([k, v]) => [k, typeof v === 'number' ? f.int(v) : v])) : undefined;

  let instead: ReactNode | null = null;
  if (stage.at === 'working') {
    instead = (
      <ImportProgress
        fileName={stage.fileName}
        progress={stage.progress}
        onCancel={() => {
          run.current++;
          setStage({ at: 'idle' });
        }}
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
    problem:
      stage.at === 'idle' && stage.problem ? (
        <Banner tone="bad" title={t(stage.problem.title, params)}>
          {stage.problem.body && t(stage.problem.body, params)}
        </Banner>
      ) : null,
    clearProblem: () => setStage((now) => (now.at === 'idle' ? { at: 'idle' } : now)),
    file(file) {
      void isCopyFile(file).then((copy) => (copy ? restore(file) : read(file.name, () => inputFromFile(file))));
    },
    paste(text) {
      read(t('import.paste.label'), async () => {
        if (text.trim() === '') throw new EngineFailure({ code: 'empty', detail: 'nothing pasted' });
        return { kind: 'text', name: 'pasted.txt', text };
      });
    },
    sample() {
      void work(SAMPLE_NAME, async (cancelled, onProgress) => {
        const chat = await storeSample(services, session.chats, { cancelled, onProgress });
        if (!chat || cancelled()) return;
        document.documentElement.dataset.engine = services.engine.mode;
        await session.setSetting('lastChatId', chat.id);
        await session.refreshChats();
        navigate({ name: 'overview', chatId: chat.id });
      });
    },
  };
}
