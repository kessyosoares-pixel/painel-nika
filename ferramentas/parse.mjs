// Converte a exportação "Visão contas a pagar" do Conta Azul (.xls/.xlsx) em um "lote" JSON
// no mesmo formato que o painel usa. Uso: node parse.mjs <planilha.xls> <saida.json> [nome exibido]
// Mesma lógica de leitura do painel (template.html → parseWorkbook/makeLote).
import XLSX from 'xlsx';
import fs from 'node:fs';
import path from 'node:path';

const norm = s => String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
function toDate(v) {
  if (v == null || v === '') return null;
  if (v instanceof Date && !isNaN(v)) return new Date(v.getFullYear(), v.getMonth(), v.getDate());
  if (typeof v === 'number') { const d = new Date(Math.round((v - 25569) * 86400000)); return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()); }
  const s = String(v).trim();
  let m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/);
  if (m) { let y = +m[3]; if (y < 100) y += 2000; return new Date(y, +m[2] - 1, +m[1]); }
  m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return new Date(+m[1], +m[2] - 1, +m[3]);
  return null;
}
function toNum(v) {
  if (v == null || v === '') return 0;
  if (typeof v === 'number') return v;
  let s = String(v).replace(/[R$\s]/g, '');
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  const n = parseFloat(s); return isNaN(n) ? 0 : n;
}
export function parseWorkbook(wb) {
  const ws = wb.Sheets[wb.SheetNames[0]];
  const aoa = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: null, blankrows: false });
  let h = -1;
  for (let i = 0; i < Math.min(aoa.length, 25); i++) {
    const r = (aoa[i] || []).map(norm);
    if (r.includes('categoria 1') || (r.some(c => c.startsWith('categoria')) && r.some(c => c.startsWith('descri')))) { h = i; break; }
  }
  if (h < 0) throw new Error('não encontrei as colunas do relatório (Categoria 1, Descrição…).');
  const head = aoa[h].map(norm);
  const idx = (...names) => { for (const n of names) { const i = head.indexOf(norm(n)); if (i >= 0) return i; } return -1; };
  const C = {
    forn: idx('Nome do fornecedor', 'Fornecedor', 'Cliente/Fornecedor'),
    doc: idx('Identificador do fornecedor', 'CNPJ/CPF Cliente/Fornecedor'),
    comp: idx('Data de competência'), venc: idx('Data de vencimento'), pag: idx('Data do último pagamento', 'Data de pagamento'),
    desc: idx('Descrição'), sit: idx('Situação'),
    orig: idx('Valor original da parcela (R$)', 'Valor original da parcela', 'Valor'),
    pago: idx('Valor total pago da parcela (R$)'), aberto: idx('Valor total da parcela em aberto (R$)'),
    nf: idx('Nota fiscal'), obs: idx('Observações'), conta: idx('Conta bancária'), forma: idx('Forma de pagamento'),
    jur: idx('Juros realizado (R$)'), mul: idx('Multa realizado (R$)'), dsc: idx('Desconto realizado (R$)'),
  };
  const cats = [];
  head.forEach((c, i) => { const m = c.match(/^categoria\s*(\d+)$/); if (m) cats.push([i, head.indexOf('valor na categoria ' + m[1])]); });
  if (!cats.length) { const ci = idx('Categoria'); if (ci >= 0) cats.push([ci, -1]); }
  const out = []; let n = 0;
  for (let i = h + 1; i < aoa.length; i++) {
    const r = aoa[i]; if (!r) continue;
    const g = k => C[k] >= 0 ? r[C[k]] : null;
    const orig = Math.abs(toNum(g('orig')));
    const desc = String(g('desc') ?? '').trim(), forn = String(g('forn') ?? '').trim();
    if (!desc && !forn && !orig) continue;
    if (norm(r[0]).startsWith('total')) continue;
    n++;
    const base = { li: n, forn, doc: String(g('doc') ?? '').replace(/\D/g, ''), desc, sit: String(g('sit') ?? '').trim() || '—',
      comp: toDate(g('comp')), venc: toDate(g('venc')), pag: toDate(g('pag')),
      orig, pago: Math.abs(toNum(g('pago'))), aberto: Math.abs(toNum(g('aberto'))),
      nf: String(g('nf') ?? '').trim(), obs: String(g('obs') ?? '').trim(), conta: String(g('conta') ?? '').trim(), forma: String(g('forma') ?? '').trim(),
      jur: Math.abs(toNum(g('jur'))), mul: Math.abs(toNum(g('mul'))), dsc: Math.abs(toNum(g('dsc'))) };
    let parts = [];
    for (const [ci, vi] of cats) { const cn = String(r[ci] ?? '').trim(); if (!cn) continue; parts.push({ cat: cn, val: vi >= 0 ? Math.abs(toNum(r[vi])) : null }); }
    if (!parts.length) parts = [{ cat: 'Sem categoria', val: orig }];
    if (parts.length === 1 && !parts[0].val) parts[0].val = orig;
    parts.forEach(p => out.push({ ...base, cat: p.cat, val: p.val || 0, split: parts.length > 1 }));
  }
  return { rows: out, count: n };
}
const F = ['forn','doc','desc','sit','comp','venc','pag','orig','pago','aberto','nf','obs','conta','forma','cat','val','split','li','jur','mul','dsc'];
const DATEF = new Set(['comp','venc','pag']);
const iso = d => d ? d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') : '';
export function makeLote(name, rows, count, batch) {
  return { batch: batch || 'b' + Date.now().toString(36), name, at: new Date().toISOString(), count,
    rows: rows.map(r => F.map(k => DATEF.has(k) ? iso(r[k]) : k === 'split' ? (r.split ? 1 : 0) : (r[k] ?? ''))) };
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)) {
  const [, , inFile, outFile, nome, batch] = process.argv;
  if (!inFile || !outFile) { console.error('uso: node parse.mjs <planilha.xls> <saida.json> [nome] [batch]'); process.exit(1); }
  const wb = XLSX.read(fs.readFileSync(inFile), { type: 'buffer', cellDates: true });
  const { rows, count } = parseWorkbook(wb);
  const lote = makeLote(nome || path.basename(inFile), rows, count, batch);
  fs.writeFileSync(outFile, JSON.stringify(lote));
  const tot = rows.reduce((s, r) => s + r.val, 0);
  console.log(JSON.stringify({ lancamentos: count, linhas: rows.length, total: Math.round(tot * 100) / 100 }));
}
