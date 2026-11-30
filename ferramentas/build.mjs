// Monta o index.html do site a partir do template, do acessos.json (chave pública) e dos lotes (dados).
// Uso: node build.mjs <template.html> <acessos.json> <pasta-dos-lotes> <saida index.html>
// Não precisa de nenhuma senha: os dados são cifrados com a chave pública dos acessos.
import fs from 'node:fs';
import path from 'node:path';
const { subtle } = globalThis.crypto;
const b64 = buf => Buffer.from(buf).toString('base64');
const rnd = n => globalThis.crypto.getRandomValues(new Uint8Array(n));
const RSA = { name: 'RSA-OAEP', hash: 'SHA-256' };

async function hyEnc(pub, obj) {
  const pk = await subtle.importKey('jwk', { kty: pub.kty, n: pub.n, e: pub.e, alg: 'RSA-OAEP-256', ext: true }, RSA, false, ['encrypt']);
  const raw = rnd(32);
  const k = await subtle.importKey('raw', raw, { name: 'AES-GCM' }, false, ['encrypt']);
  const iv = rnd(12);
  const ct = await subtle.encrypt({ name: 'AES-GCM', iv }, k, new TextEncoder().encode(JSON.stringify(obj)));
  const wk = await subtle.encrypt({ name: 'RSA-OAEP' }, pk, raw);
  return { wk: b64(wk), iv: b64(iv), ct: b64(ct) };
}
const slice = (t, a, b) => { const i = t.indexOf(a); const j = t.indexOf(b, i + a.length); if (i < 0 || j < 0) throw new Error('marcador não encontrado: ' + a); return t.slice(i + a.length, j); };

const [, , tplF, accF, lotesDir, outF] = process.argv;
if (!outF) { console.error('uso: node build.mjs <template.html> <acessos.json> <pasta-lotes> <index.html>'); process.exit(1); }
const tpl = fs.readFileSync(tplF, 'utf8');
const acc = JSON.parse(fs.readFileSync(accF, 'utf8'));
if (acc.v !== 2 || !acc.pub || !acc.users?.length) throw new Error('acessos.json inválido');
const docs = fs.readdirSync(lotesDir).filter(f => f.endsWith('.json')).sort().map(f => JSON.parse(fs.readFileSync(path.join(lotesDir, f), 'utf8')));
// Privacidade (LGPD): CPF/CNPJ dos fornecedores não vão para o site publicado (coluna 1 = 'doc').
const DOC_COL = 1;
docs.forEach(d => d.rows.forEach(r => { r[DOC_COL] = ''; }));
if (!docs.length) throw new Error('nenhum lote em ' + lotesDir);

const style = slice(tpl, '<style id="app-style">', '</style>');
const root = slice(tpl, '<!--ROOT-START-->', '<!--ROOT-END-->');
const script = slice(tpl, '<script id="app-script">', '</script>');
const logo = (root.match(/src="(data:image\/jpeg;base64,[^"]+)"/) || [])[1] || '';
const at = new Date().toISOString();
const payload = { v: 2, kid: acc.kid, at, users: acc.users, data: await hyEnc(acc.pub, { docs, at }) };
const SC = '</' + 'script>';
const html = '<!DOCTYPE html>\n<html lang="pt-BR">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<meta name="robots" content="noindex,nofollow">\n<title>Nika Baby — Painel Financeiro</title>\n' +
  (logo ? '<link rel="icon" href="' + logo + '">\n' : '') +
  '<link rel="preconnect" href="https://fonts.googleapis.com">\n<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@500;600&display=swap" rel="stylesheet">\n' +
  '<style id="app-style">' + style + '</style>\n</head>\n<body>\n' + root + '\n' +
  '<script id="payload" type="application/json">' + JSON.stringify(payload) + SC + '\n' +
  '<script id="app-script">' + script + SC + '\n</body>\n</html>\n';
fs.writeFileSync(outF, html);
console.log(JSON.stringify({ lotes: docs.map(d => d.name), usuarios: acc.users.length, kb: Math.round(html.length / 1024) }));
