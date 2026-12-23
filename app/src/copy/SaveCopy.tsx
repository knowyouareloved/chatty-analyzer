import { useState } from 'react';
import { useI18n } from '../i18n';
import { useServices } from '../services';
import { Banner } from '../ui/Banner';
import { Button } from '../ui/Button';
import { Icon } from '../ui/Icon';
import { Sheet } from '../ui/Sheet';
import { makeCopy } from './save';

type State = { at: 'idle' } | { at: 'asking' } | { at: 'busy' } | { at: 'done'; file: string } | { at: 'failed' };

/**
 * "Save a copy of my data" (PRODUCT.md 10.5): what the file holds is said before it is made.
 * The file is made on this device and handed to the browser's download, or to the phone's own
 * share sheet; "ready" is only said when it was handed over.
 */
export function SaveCopy() {
  const { t } = useI18n();
  const services = useServices();
  const [state, setState] = useState<State>({ at: 'idle' });

  async function save() {
    setState({ at: 'busy' });
    try {
      const file = await makeCopy(services);
      const saved = await services.saveFile(file);
      setState(saved ? { at: 'done', file: file.name } : { at: 'idle' });
    } catch {
      setState({ at: 'failed' });
    }
  }

  const open = state.at === 'asking' || state.at === 'busy';
  return (
    <>
      <button className="row" type="button" aria-haspopup="dialog" onClick={() => setState({ at: 'asking' })} data-copy={state.at}>
        <span className="row__lead" aria-hidden="true">
          <Icon name="download" />
        </span>
        <span className="row__body">
          <span className="row__title row__title--wrap">{t('data.copy')}</span>
          <span className="row__meta">{t('data.copy.meta')}</span>
        </span>
        <span className="row__trail">
          <Icon name="chevron" />
        </span>
      </button>
      {state.at === 'done' && <Banner tone="good">{t('data.copy.done', { file: state.file })}</Banner>}
      {state.at === 'failed' && <Banner tone="bad">{t('data.copy.fail')}</Banner>}
      <Sheet
        open={open}
        variant="dialog"
        title={state.at === 'busy' ? t('data.copy.busy') : t('data.copy.title')}
        busy={state.at === 'busy'}
        onClose={() => setState({ at: 'idle' })}
        actions={
          <>
            <Button block onClick={() => setState({ at: 'idle' })} disabled={state.at === 'busy'} autoFocus>
              {t('common.cancel')}
            </Button>
            <Button block onClick={() => void save()} busy={state.at === 'busy'}>
              <Icon name="download" />
              {t('data.copy.yes')}
            </Button>
          </>
        }
      >
        <p>{t('data.copy.body')}</p>
        <p>{t('data.copy.back')}</p>
      </Sheet>
    </>
  );
}
