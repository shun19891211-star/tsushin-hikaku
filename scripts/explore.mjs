// 料金ページ探し：指定したページを開き、金額と「料金・プラン」関連のリンクを一覧にする。
// 使い方: node scripts/explore.mjs https://example.jp/ https://example.jp/plan/
import { chromium } from 'playwright';

const urls = process.argv.slice(2).flatMap(s => s.split(/\s+/)).filter(Boolean);
const norm = s => s.normalize('NFKC').replace(/[,\s]/g, '');
const browser = await chromium.launch();
const ctx = await browser.newContext({ locale: 'ja-JP' });
for (const url of urls) {
  const page = await ctx.newPage();
  try {
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForLoadState('load', { timeout: 20000 }).catch(() => {});
    await page.waitForTimeout(4000);
    const t = norm(await page.evaluate(() => document.body.innerText));
    const yen = [...new Set(t.match(/\d{3,5}円/g) || [])];
    const links = await page.evaluate(() => [...document.querySelectorAll('a[href]')]
      .map(a => [a.innerText.replace(/\s+/g, ' ').trim().slice(0, 40), a.href])
      .filter(([t, h]) => /料金|プラン|plan|price|charge|fee|ギガ/i.test(t + ' ' + h) && h.startsWith('http')));
    const seen = new Set();
    console.log(`\n=== ${url}\n→ ${page.url()}「${(await page.title()).slice(0, 50)}」${t.length}文字\n金額: ${yen.slice(0, 80).join(' ') || 'なし'}`);
    for (const [txt, h] of links) if (!seen.has(h)) { seen.add(h); console.log(`  ${h}  ${txt}`); }
  } catch (e) {
    console.log(`\n=== ${url}\n読み込み失敗: ${e.message.split('\n')[0]}`);
  } finally { await page.close(); }
}
await browser.close();
