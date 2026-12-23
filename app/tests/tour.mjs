// Every screen and every state of RUMU, one after the other, in one browser page: used to run
// the accessibility checks (access.mjs) and to take pictures (shots-tour.mjs). `visit(name)` is
// called when a state is on the page. Needs an app built with the dev server as its backend.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { instagramHtmlZip, instagramZip, longInstagramZip, otherMaya, whatsapp } from './exports.mjs';

const SAMPLE = fileURLToPath(new URL('../../reference/examples/sample_chat.txt', import.meta.url));
const WORDS = {
  en: { ask: 'are you coming over tonight?', no: 'please stop texting me', crisis: 'i want to die' },
  es: { ask: 'vienes a casa esta noche?', no: 'deja de escribirme por favor', crisis: 'me quiero morir' },
  ja: { ask: '今夜うちに来る？', no: 'もう連絡しないでください', crisis: '死にたい' },
};

/** A made-up chat screenshot, drawn in the page. */
export async function drawScreenshot(page) {
  const base64 = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = [780, 1688];
    const c = canvas.getContext('2d');
    c.fillStyle = '#e9e4da';
    c.fillRect(0, 0, 780, 1688);
    c.fillStyle = '#c9c3b5';
    c.fillRect(0, 0, 780, 170);
    c.fillStyle = '#ffffff';
    c.fillRect(30, 430, 380, 84);
    c.fillStyle = '#151412';
    c.font = '32px sans-serif';
    c.fillText('coffee on thursday?', 58, 484);
    return canvas.toDataURL('image/png').split(',')[1];
  });
  return { name: 'screenshot.png', mimeType: 'image/png', buffer: Buffer.from(base64, 'base64') };
}

export async function tour({ page, app, dev, lang = 'en', visit }) {
  const say = WORDS[lang];
  const go = (hash) => page.goto(app.url + hash);
  const at = (selector) => page.locator(selector).first().waitFor({ timeout: 60_000 });
  const press = (selector) => page.locator(selector).first().click();
  const see = async (name, selector) => {
    if (selector) await at(selector);
    await visit(name);
  };
  dev.setMode('ok');

  await page.goto(app.url);
  await see('first run', 'input[name="age"]');
  await press('button[type="submit"]');
  await see('first run, box empty', '[role="alert"]');
  await page.locator('input[name="age"]').check();
  await press('button[type="submit"]');
  await see('start', '[data-door="reply"]');

  await go('#/import');
  await see('import', '.picker');
  await page.locator('input[type="file"]').setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('Dear diary') });
  await see('import, not a chat', '.banner--bad');
  await press('.picker ~ button.btn');
  await see('import, paste', 'textarea');
  for (const guide of ['whatsapp', 'line', 'telegram', 'instagram']) {
    await go(`#/guide/${guide}`);
    await see(`guide ${guide}`, `[data-app="${guide}"]`);
  }
  for (const [hash, name] of [['#/', 'overview, no chat'], ['#/chats', 'chats, none'], ['#/history', 'history, empty']]) {
    await go(hash);
    await see(name, '.empty');
  }
  await go('#/nowhere');
  await see('not found', 'h1');

  const give = async (file) => {
    // By way of another screen: the same address again would leave a list or a question standing.
    await go('#/settings');
    await at('#settings-voice');
    await go('#/import');
    await at('.picker');
    await page.locator('input[type="file"]').setInputFiles(file);
  };
  await give(instagramHtmlZip());
  await see('import, web pages instead of JSON', '.banner--bad');
  await give(longInstagramZip());
  await at('[data-choose]');
  await page.locator('main input').fill('nobody');
  await see('which chat, none with that name', '[data-choose]');
  await give(instagramZip());
  await see('which chat', '[data-choose]');
  await press('[data-pick]');
  await see('which one is you, chosen beforehand', '.choice input:checked');

  await give(SAMPLE);
  await see('which one is you', '.choice');
  await press('button[type="submit"]');
  await see('which one is you, none chosen', '[role="alert"]');
  await page.locator('.choice').nth(1).click();
  await press('button[type="submit"]');
  await see('overview', '.stats');
  await press('[data-me] a');
  await see('which one is you, asked again', '.choice input:checked');
  await press('.icon-btn--back');
  await at('.stats');
  await press('details.chart-table summary');
  await see('overview, chart as a table', 'details.chart-table[open]');
  await give(whatsapp());
  await see('overview, nothing new in the file', 'main .banner--good');
  await give(otherMaya());
  await see('a chat with the same names', '[data-known="apart"]');
  await give(whatsapp({ more: true }));
  await see('a newer export', '[data-known="same"]');
  await press('[data-known] .btn--primary');
  await see('overview, updated', 'main .banner--good');
  for (const part of ['balance', 'rhythm', 'warmth', 'words']) {
    await go('#/');
    await press(`[data-part="${part}"]`);
    await see(`report ${part}`, '.report');
  }

  await go('#/');
  await press('[data-part="narrative"]');
  await see('written report, offered', '[data-narrative="ready"]');
  await press('a.btn--primary');
  await see('consent', '[data-consent="ready"]');
  await press('.rests summary');
  await see('consent, numbers open', '.rests[open]');
  dev.setMode('wrong-number');
  await press('[data-agree]');
  await see('written report, one withheld', '[data-withheld]');
  await press('.para details.rests summary');
  await see('written report, sources open', '.para details[open]');
  dev.setMode('rate_limited');
  await press('.answer a.btn');
  await at('[data-consent="ready"]');
  await press('[data-agree]');
  await see('written report, error', '[data-error]');
  dev.setMode('ok');

  await go('#/reply');
  await see('reply', '[data-reply="ready"]');
  await press('form button[type="submit"]');
  await see('reply, message missing', '[role="alert"]');
  await press('[data-chat]');
  await see('reply, choose a chat', 'dialog[open]');
  await page.keyboard.press('Escape');
  await page.locator('.quiet-link').last().click();
  const write = async (text) => {
    await go('#/reply');
    await at('[data-reply="ready"]');
    await page.locator('textarea').fill(text);
    await press('form button[type="submit"]');
  };
  await write(say.ask);
  await see('reply preview', '[data-preview]');
  await press('[data-part="them"] input');
  await press('[data-raw] summary');
  await see('reply preview, part off, raw open', '[data-raw][open]');
  dev.setMode('stall-body');
  await press('[data-agree]');
  await see('reply, waiting', '[data-answer="sending"]');
  await press('[data-answer="sending"] .btn--quiet');
  await see('reply, stopped', '[data-answer="stopped"]');
  dev.setMode('wrong-basis');
  await press('[aria-labelledby="again"] .btn--primary');
  await at('[data-answer="done"]');
  await press('.draft details.rests summary');
  await press('.draft .toggle');
  await see('drafts, one held back', '.draft .toggle[aria-pressed="true"]');
  dev.setMode('rate_limited_day');
  await press('[aria-labelledby="again"] .btn--primary');
  await see('drafts, limit of the day', '[data-answer="failed"]');
  dev.setMode('ok');
  await write(say.no);
  await see('stop coach', '[data-stop]');
  await write(say.crisis);
  await see('stop coach, crisis', '[data-stop="crisis"]');
  await go('#/reply/picture');
  await see('screenshot, choose', '[data-picture="pick"]');
  await page.locator('input[type="file"]').setInputFiles(await drawScreenshot(page));
  await see('screenshot, trim', '.shot[data-ready="true"]');
  await press('[data-agree]');
  await see('screenshot, correct', '[data-picture="check"]');
  dev.setMode('down');
  await go('#/chats');
  await go('#/reply');
  await see('reply, service down', '[data-reply="down"]');
  await page.locator('textarea').fill(say.ask);
  await press('form button[type="submit"]');
  await see('what the chat shows', '[data-answer="local"]');
  dev.setMode('ok');

  await go('#/history');
  await see('history', '[data-history] a.row');
  await press('a.row[data-kind="reply"]');
  await see('history, one set', '[data-history-item]');
  await go('#/chats');
  await see('chats', '.chat-item');
  await press('.chat-item__delete');
  await see('chats, delete', 'dialog[open]');
  await page.keyboard.press('Escape');
  await go('#/settings');
  await see('settings', '#settings-voice');
  await press('[data-copy]');
  await see('settings, copy', 'dialog[open]');
  await page.keyboard.press('Escape');
  await press('button.row--danger');
  await see('settings, delete everything', 'dialog[open]');
  await page.keyboard.press('Escape');
  for (const legal of ['privacy', 'terms', 'support']) {
    await page.goto(`${app.url}legal/${legal}.${lang}.html`);
    await see(`legal ${legal}`, 'h1');
  }
}
