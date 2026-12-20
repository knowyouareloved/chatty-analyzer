import { useEffect, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import type { Progress as EngineProgress } from '../engine/client';
import { EngineFailure, type ImportInput } from '../engine/protocol';
import { describeProblem, importAndStore, inputFromFile, type ImportProblem } from '../flows/importChat';
import { useI18n } from '../i18n';
import { navigate } from '../router';
import { useServices } from '../services';
import { useSession } from '../session';
import { Page } from '../shell/Page';
import { InlineNote } from '../shell/Promise';
import { Banner } from '../ui/Banner';
import { Button } from '../ui/Button';
import { Field } from '../ui/Field';
import { Icon } from '../ui/Icon';
import { ImportProgress } from './ImportProgress';

/** The bundled sample is fictional (reference/examples/sample_chat.txt). */
const SAMPLE_NAME = 'sample_chat.txt';

type Job = { fileName: string; progress: EngineProgress | null };

/**
 * Import (PRODUCT.md 6.2): choose or drop a .zip/.txt, or paste the text. The picker is the
 * main action, paste the second, the how-to is folded away. Errors appear above the picker,
 * which stays usable.
 */
export function Import() {
  const { t, f } = useI18n();
  const services = useServices();
  const session = useSession();
  const [mode, setMode] = useState<'pick' | 'paste'>('pick');
  const [pasted, setPasted] = useState('');
  const [over, setOver] = useState(false);
  const [problem, setProblem] = useState<ImportProblem | null>(null);
  const [job, setJob] = useState<Job | null>(null);
  /** Identifies the running import so a cancelled one cannot finish into the UI. */
  const run = useRef(0);
  const fileInput = useRef<HTMLInputElement>(null);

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

  async function start(fileName: string, load: () => Promise<ImportInput>, sample = false) {
    const mine = ++run.current;
    const cancelled = () => run.current !== mine;
    setProblem(null);
    setJob({ fileName, progress: null });
    try {
      const input = await load();
      if (cancelled()) return;
      const chat = await importAndStore(services, input, {
        sample,
        cancelled,
        onProgress: (progress) => {
          if (!cancelled()) setJob({ fileName, progress });
        },
      });
      if (!chat || cancelled()) return;
      // Where the work actually ran ('worker' or 'in-process'), for the browser smoke test.
      document.documentElement.dataset.engine = services.engine.mode;
      await session.refreshChats();
      navigate({ name: 'who', chatId: chat.id });
    } catch (error) {
      if (cancelled()) return;
      setJob(null);
      setProblem(describeProblem(error));
    }
  }

  function onFile(file: File | undefined | null) {
    if (file) void start(file.name, () => inputFromFile(file));
  }

  function onPick(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    // Reset so choosing the same file again after an error still fires a change.
    event.currentTarget.value = '';
    onFile(file);
  }

  function onDrop(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    setOver(false);
    onFile(event.dataTransfer.files[0]);
  }

  function onPaste() {
    const text = pasted;
    void start(t('import.paste.label'), async () => {
      if (text.trim() === '') throw new EngineFailure({ code: 'empty', detail: 'nothing pasted' });
      return { kind: 'text', name: 'pasted.txt', text };
    });
  }

  function onSample() {
    void start(
      SAMPLE_NAME,
      async () => {
        let text: string;
        try {
          text = await services.loadSample();
        } catch (error) {
          throw new EngineFailure({ code: 'unreadable-file', detail: String(error) });
        }
        return { kind: 'text', name: SAMPLE_NAME, text };
      },
      true,
    );
  }

  if (job) {
    return (
      <ImportProgress
        fileName={job.fileName}
        progress={job.progress}
        onCancel={() => {
          run.current++;
          setJob(null);
        }}
      />
    );
  }

  const params = problem?.params
    ? Object.fromEntries(Object.entries(problem.params).map(([k, v]) => [k, typeof v === 'number' ? f.int(v) : v]))
    : undefined;

  return (
    <Page title={t('import.title')} back={session.chats.length > 0 ? { name: 'chats' } : undefined}>
      <div className="stack" style={{ '--gap': 'var(--space-5)' } as React.CSSProperties}>
        <div className="page-head">
          <h1>{t('import.title')}</h1>
          <p className="muted">{t('import.lead')}</p>
        </div>

        {problem && (
          <Banner tone="bad" title={t(problem.title, params)}>
            {problem.body && t(problem.body, params)}
          </Banner>
        )}

        {mode === 'pick' ? (
          <>
            <label
              className="picker"
              data-over={over ? 'true' : undefined}
              onDragEnter={(e) => {
                e.preventDefault();
                setOver(true);
              }}
              onDragOver={(e) => {
                e.preventDefault();
                setOver(true);
              }}
              onDragLeave={() => setOver(false)}
              onDrop={onDrop}
            >
              <Icon name="file" />
              <span className="picker__title">{t('import.pick')}</span>
              <span className="picker__meta">{t('import.pick.meta')}</span>
              <span className="picker__meta picker__drop">{t('import.pick.drop')}</span>
              <input
                ref={fileInput}
                type="file"
                accept=".zip,.txt,text/plain,application/zip"
                onChange={onPick}
              />
            </label>
            <InlineNote>{t('import.private')}</InlineNote>
            <Button
              block
              onClick={() => {
                setProblem(null);
                setMode('paste');
              }}
            >
              <Icon name="paste" />
              {t('import.paste.open')}
            </Button>
          </>
        ) : (
          <>
            <Field
              label={t('import.paste.label')}
              hint={t('import.paste.hint')}
              value={pasted}
              onChange={setPasted}
              multiline
              rows={7}
            />
            <Button variant="primary" block onClick={onPaste}>
              {t('import.paste.go')}
            </Button>
            <InlineNote>{t('import.private')}</InlineNote>
            <Button
              block
              onClick={() => {
                setProblem(null);
                setMode('pick');
              }}
            >
              <Icon name="file" />
              {t('import.pick')}
            </Button>
          </>
        )}

        <div className="stack stack--tight sample">
          <Button variant="quiet" block onClick={onSample} describedBy="sample-meta">
            {t('import.sample')}
          </Button>
          <p className="small muted sample__meta" id="sample-meta">
            {t('import.sample.meta')}
          </p>
        </div>

        <details className="disclosure">
          <summary>
            {t('import.how.title')}
            <Icon name="chevron" />
          </summary>
          <ol className="disclosure__body" role="list">
            <li>{t('import.how.wa.ios')}</li>
            <li>{t('import.how.wa.android')}</li>
            <li>{t('import.how.line')}</li>
            <li>{t('import.how.save')}</li>
          </ol>
        </details>
      </div>
    </Page>
  );
}
