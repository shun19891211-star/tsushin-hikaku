// 料金ページ探し：指定したページを開き、金額と「料金・プラン」関連のリンクを一覧にする。
// 使い方: node scripts/explore.mjs https://example.jp/ https://example.jp/plan/
import { chromium } from 'playwright';

const urls = process.argv.slice(2).flatMap(s => s.split(/\s+/)).filter(Boolean);
const norm = s => s.normalize('NFKC').replace(/[,\s]/g, '');
// 料金を画像で載せているサイトがあるので、画像の代替テキストも含める
const PAGE_TEXT = () => document.body.innerText + '\n' + [...document.querySelectorAll('img[alt],[aria-label]')].map(e => e.alt || e.getAttribute('aria-label')).filter(Boolean).join('\n');
const browser = await chromium.launch();
const ctx = await browser.newContext({ locale: 'ja-JP' });
for (const url of urls) {
  const page = await ctx.newPage();
  try {
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForLoadState('load', { timeout: 20000 }).catch(() => {});
    await page.waitForTimeout(4000);
    const t = norm(await page.evaluate(PAGE_TEXT));
    const yen = [...new Set(t.match(/\d{3,5}円/g) || [])];
    const links = await page.evaluate(() => [...document.querySelectorAll('a[href]')]
      .map(a => [a.innerText.replace(/\s+/g, ' ').trim().slice(0, 40), a.href])
      .filter(([t, h]) => /料金|プラン|plan|price|charge|fee|ギガ/i.test(t + ' ' + h) && h.startsWith('http')));
    const seen = new Set();
    console.log(`\n=== ${url}\n→ ${page.url()}「${(await page.title()).slice(0, 50)}」${t.length}文字\n金額: ${yen.slice(0, 80).join(' ') || 'なし'}`);
    // 金額を含む行をそのまま出す（どの金額が何の料金かを読むため）
    const lines = [...new Set((await page.evaluate(PAGE_TEXT)).split('\n').map(l => l.replace(/\s+/g, ' ').trim()).filter(l => /[0-9０-９,，]{3,}\s*円/.test(l) && l.length < 160))];
    if (process.env.FULL === '1') {
      console.log('--- 本文');
      for (const l of (await page.evaluate(PAGE_TEXT)).split('\n').map(l => l.trim()).filter(Boolean)) console.log('  | ' + l.slice(0, 200));
      continue;
    }
    console.log('--- 金額のある行');
    for (const l of lines.slice(0, 120)) console.log('  | ' + l);
    if (process.env.LINKS !== '0') for (const [txt, h] of links) if (!seen.has(h)) { seen.add(h); console.log(`  ${h}  ${txt}`); }
  } catch (e) {
    console.log(`\n=== ${url}\n読み込み失敗: ${e.message.split('\n')[0]}`);
  } finally { await page.close(); }
}
await browser.close();
