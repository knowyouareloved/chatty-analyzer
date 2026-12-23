// Blind rating sheets: a page a person fills in without knowing what is being tested, the key
// that says what each answer means, and the sums. Everything is made from a seed, so the same
// sheet can be made again; the page never contains the key.
import { rng, type Rng } from '../rng';
import { wilson } from '../../../core/src/evidence';

export interface Question { id: string; label: string; answers: readonly (readonly [value: string, label: string])[] }
export interface Item {
  id: string;
  /** Heading of the group it stands in. */
  group: string;
  /** Lines shown above the text: what was said before. */
  context?: readonly string[];
  text: string;
}
export interface Sheet { name: string; title: string; intro: readonly string[]; questions: readonly Question[]; items: readonly Item[] }
export type Answers = Record<string, Record<string, string>>;

export function shuffled<T>(list: readonly T[], r: Rng): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = r.below(i + 1);
    [out[i], out[j]] = [out[j] as T, out[i] as T];
  }
  return out;
}
/** Names that say nothing: q01, q02 … in the order of the page. */
export const nameless = (i: number): string => `q${String(i + 1).padStart(2, '0')}`;

const html = (s: string): string => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');

/** One file that opens from the disk in any browser, sends nothing and loads nothing. */
export function pageOf(sheet: Sheet): string {
  const groups = [...new Set(sheet.items.map((i) => i.group))];
  const item = (i: Item): string => `<li id="${i.id}">
${(i.context ?? []).map((c) => `<p class="before">${html(c)}</p>`).join('\n')}<p class="text">${html(i.text)}</p>
${sheet.questions.map((q) => `<fieldset><legend>${html(q.label)}</legend>${q.answers.map(([value, label]) => `<label><input type="radio" name="${i.id}.${q.id}" value="${html(value)}"> ${html(label)}</label>`).join('')}</fieldset>`).join('\n')}
</li>`;
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'">
<title>${html(sheet.title)}</title>
<style>
body{font:17px/1.5 system-ui,sans-serif;max-width:44rem;margin:2rem auto 6rem;padding:0 1rem;color:#1d1d1f;background:#fff}
ol{list-style:none;padding:0}li{border-top:1px solid #d5d5da;padding:1rem 0}.text{font-size:1.2rem;margin:.2rem 0 .6rem}.before{color:#5c5c63;margin:0}
fieldset{border:0;padding:0;margin:.4rem 0}legend{padding:0;color:#3c3c43}label{display:inline-block;margin:.2rem 1.2rem .2rem 0;padding:.4rem 0;cursor:pointer}
footer{position:fixed;inset:auto 0 0 0;background:#f3f3f6;border-top:1px solid #d5d5da;padding:.8rem 1rem;text-align:center}button{font:inherit;padding:.5rem 1rem;margin-left:1rem}
</style></head><body>
<h1>${html(sheet.title)}</h1>
${sheet.intro.map((p) => `<p>${html(p)}</p>`).join('\n')}
<form>
${groups.map((g) => `<h2>${html(g)}</h2>\n<ol>\n${sheet.items.filter((i) => i.group === g).map(item).join('\n')}\n</ol>`).join('\n')}
</form>
<footer><span id="n"></span><button type="button" id="save">Save my answers</button></footer>
<script>
const form=document.querySelector('form'),count=document.getElementById('n'),total=${sheet.items.length * sheet.questions.length},key='rumu-sheet-${sheet.name}';
const read=()=>{const out={};for(const [k,v] of new FormData(form)){const [i,q]=k.split('.');(out[i]??={})[q]=v}return out};
const show=()=>{count.textContent=[...new FormData(form)].length+' of '+total+' answered'};
try{const old=JSON.parse(localStorage.getItem(key)||'{}');for(const i in old)for(const q in old[i]){const e=form.querySelector('[name="'+i+'.'+q+'"][value="'+old[i][q]+'"]');if(e)e.checked=true}}catch{}
form.addEventListener('change',()=>{show();try{localStorage.setItem(key,JSON.stringify(read()))}catch{}});
document.getElementById('save').addEventListener('click',()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify({sheet:'${sheet.name}',answers:read()},null,1)],{type:'application/json'}));a.download='${sheet.name}-answers.json';a.click()});
show();
</script>
</body></html>
`;
}

/** Cohen's kappa of two raters over the same items: 1 is full agreement, 0 what chance gives. */
export function kappa(pairs: readonly (readonly [string, string])[]): number {
  const n = pairs.length;
  if (n === 0) return 0;
  const share = (side: 0 | 1, v: string): number => pairs.filter((p) => p[side] === v).length / n;
  const values = [...new Set(pairs.flat())];
  const agree = pairs.filter(([a, b]) => a === b).length / n;
  const chance = values.reduce((s, v) => s + share(0, v) * share(1, v), 0);
  return chance === 1 ? 1 : (agree - chance) / (1 - chance);
}

export const ratio = (n: number, of: number): string => {
  if (of === 0) return 'nothing to count';
  const [lo, hi] = wilson(n, of);
  return `${n} of ${of} (${Math.round((100 * n) / of)}%, ${Math.round(lo * 100)}-${Math.round(hi * 100)}%)`;
};

export const sheetRng = (seed: number): Rng => rng(seed);
