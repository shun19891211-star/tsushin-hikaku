// data/plans.json の形をチェックする。公開前と PR で実行される。
import { readFile } from 'node:fs/promises';

const plans = JSON.parse(await readFile(new URL('../data/plans.json', import.meta.url), 'utf8'));
const TYPES = ['大手', '格安SIM', 'サブブランド'];
const errs = [], ids = new Set();
const num = v => typeof v === 'number' && Number.isFinite(v) && v >= 0;
if (!Array.isArray(plans)) errs.push('配列ではありません');
for (const [i, x] of plans.entries()) {
  const at = `${i + 1}件目 (${x?.id ?? 'idなし'})`;
  if (typeof x.id !== 'string' || !x.id) errs.push(`${at}: id がありません`);
  else if (ids.has(x.id)) errs.push(`${at}: id が重複しています`);
  ids.add(x.id);
  for (const k of ['c', 'n', 'net']) if (typeof x[k] !== 'string' || !x[k]) errs.push(`${at}: ${k} がありません`);
  if (!TYPES.includes(x.t)) errs.push(`${at}: t は ${TYPES.join('/')} のどれか`);
  if (!num(x.gb)) errs.push(`${at}: gb が数値ではありません（無制限は 999）`);
  if (!num(x.p) || x.p > 30000) errs.push(`${at}: p（月額）がおかしい値です`);
  for (const k of ['c5', 'cf']) if (x[k] != null && !num(x[k])) errs.push(`${at}: ${k} は数値か null`);
  if (typeof x.k !== 'boolean') errs.push(`${at}: k（繰り越し）は true か false`);
  if (x.old != null && typeof x.old !== 'boolean') errs.push(`${at}: old（受付終了）は true か false`);
  for (const k of ['end', 'vt']) if (x[k] != null && (typeof x[k] !== 'string' || !x[k])) errs.push(`${at}: ${k} は文字列`);
  for (const k of ['u', 'v']) if (x[k] != null && !/^https:\/\//.test(x[k])) errs.push(`${at}: ${k} は https:// で始まる URL`);
}
if (errs.length) { console.error(errs.join('\n')); process.exit(1); }
console.log(`OK: ${plans.length} プラン`);
