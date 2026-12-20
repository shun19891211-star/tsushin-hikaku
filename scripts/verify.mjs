// 各プランの料金が公式ページにまだ載っているかを確かめる。
// 公式ページを Playwright で開き、本文に「<月額>円」があるかを見る。
// 見つからないプランは「要確認」として data/status.json と report.md に記録する。
// 料金そのものは自動で書き換えない（誤検知で間違った料金を出さないため）。
import { readFile, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const root = new URL('..', import.meta.url);
const plans = JSON.parse(await readFile(new URL('data/plans.json', root), 'utf8'));
let prev = { results: {} };
try { prev = JSON.parse(await readFile(new URL('data/status.json', root), 'utf8')); } catch {}

// 全角数字・カンマ・空白の違いを吸収する
const norm = s => s.normalize('NFKC').replace(/[,\s]/g, '');
const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Tokyo' }).format(new Date());

// 料金を画像で載せているサイトがあるので、画像の代替テキストも含める
const PAGE_TEXT = () => document.body.innerText + '\n' + [...document.querySelectorAll('img[alt],[aria-label]')].map(e => e.alt || e.getAttribute('aria-label')).filter(Boolean).join('\n');
const browser = await chromium.launch();
const ctx = await browser.newContext({ locale: 'ja-JP' });
const pages = {};
async function text(url) {
  if (url in pages) return pages[url];
  const page = await ctx.newPage();
  try {
    // 解析タグなどで通信が止まないサイトがあるので、表示できた時点から少し待つ
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForLoadState('load', { timeout: 20000 }).catch(() => {});
    await page.waitForTimeout(4000);
    const t = norm(await page.evaluate(PAGE_TEXT));
    pages[url] = t;
    // 診断用：ページに載っている金額をログに出す（料金の更新作業にも使える）
    const yen = [...new Set(t.match(/\d{3,5}円/g) || [])];
    console.log(`[${url}] → ${page.url()} 「${(await page.title()).slice(0, 40)}」 ${t.length}文字\n   金額: ${yen.slice(0, 60).join(' ') || 'なし'}`);
  } catch (e) {
    console.error(`読み込み失敗: ${url} (${e.message.split('\n')[0]})`);
    pages[url] = null;
  } finally { await page.close(); }
  return pages[url];
}

const results = {}, bad = [];
for (const x of plans) {
  const url = x.v || x.u; // v: 料金が載っている別ページがあればそちら
  const t = await text(url);
  // vt: 月額以外の文字で照合したいとき（例：公式ページが割引後の金額しか大きく載せていない）
  const want = x.vt ? norm(x.vt) : `${x.p}円`;
  const ok = t != null && t.includes(want);
  const was = prev.results[x.id] || {};
  results[x.id] = { ok, lastOk: ok ? today : (was.lastOk || null), error: t == null ? 'ページを開けませんでした' : undefined };
  if (!ok) bad.push({ x, url, reason: t == null ? 'ページを開けませんでした' : (x.vt ? `「${x.vt}」がページに見つかりません` : `「${x.p.toLocaleString('ja-JP')}円」がページに見つかりません`) });
  console.log(`${ok ? 'OK ' : 'NG '} ${x.c} ${x.n} ${x.p}円`);
}
await browser.close();

await writeFile(new URL('data/status.json', root), JSON.stringify({ checkedAt: today, results }, null, 1) + '\n');
const report = bad.length
  ? `## 料金の確認が必要なプラン（${today}）\n\n公式ページに登録中の月額が見つかりませんでした。料金改定・プラン終了・ページ移動のいずれかの可能性があります。公式サイトを確認し、\`data/plans.json\` を直してください。\n\n| 会社 | プラン | 登録中の月額 | 理由 | ページ |\n|---|---|---|---|---|\n` +
    bad.map(({ x, url, reason }) => `| ${x.c} | ${x.n} | ${x.p.toLocaleString('ja-JP')}円 | ${reason} | ${url} |`).join('\n') + '\n'
  : '';
await writeFile(new URL('report.md', root), report);
console.log(`\n${plans.length - bad.length}/${plans.length} 件確認できました`);
