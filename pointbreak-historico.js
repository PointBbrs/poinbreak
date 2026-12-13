/* Point Break: histórico permanente dos pedidos, base dos relatórios.
   Quando a cozinha tira um pedido da fila, ele é copiado para /historico/<AAAA-MM>/<chave>
   com o status final (entregue ou cancelado) e só então sai de /pedidos — na mesma gravação.
   Se o Firebase recusar /historico (regras ainda não publicadas), o pedido sai da fila do jeito
   antigo e a cozinha avisa que o relatório não registrou. */
(function () {
'use strict';
const TZ = 'America/Sao_Paulo';
const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' });
function partes(ms) {
  const o = {}; fmt.formatToParts(new Date(ms)).forEach(p => { o[p.type] = p.value; });
  return { ano: o.year, mes: o.month, dia: o.day, hora: Number(o.hour) % 24 };
}
const num = v => typeof v === 'number' && Number.isFinite(v) ? v : 0;
/* dia que conta no relatório: o agendado, se houver; senão quando o pedido foi feito */
const quando = p => num(p && p.agendadoPara) || num(p && p.timestamp) || num(p && p.finalizadoEm);
function mesDe(p) { const t = quando(p) || Date.now(); const x = partes(t); return x.ano + '-' + x.mes; }
function diaDe(p) { const t = quando(p); if (!t) return ''; const x = partes(t); return x.ano + '-' + x.mes + '-' + x.dia; }
function horaDe(p) { const t = quando(p); return t ? partes(t).hora : -1; }
const hoje = () => { const x = partes(Date.now()); return x.ano + '-' + x.mes + '-' + x.dia; };
const negado = e => /permission/i.test(String((e && (e.code || e.message)) || ''));

function limpo(raw) {
  const o = {};
  Object.keys(raw || {}).forEach(k => { if (k.charAt(0) !== '_' && raw[k] !== undefined) o[k] = raw[k]; });
  return o;
}

/* lista = [[chave, dadosBrutos], ...]; final = 'entregue' | 'cancelado' */
async function arquivar(db, lista, final) {
  const sv = window.firebase && firebase.database && firebase.database.ServerValue;
  const u = {}, so = {};
  lista.forEach(([k, raw]) => {
    if (!k) return;
    if (raw && typeof raw === 'object') u['historico/' + mesDe(raw) + '/' + k] = Object.assign(limpo(raw), { status: final, finalizadoEm: sv ? sv.TIMESTAMP : Date.now() });
    u['pedidos/' + k] = null; so[k] = null;
  });
  if (!Object.keys(so).length) return { arquivado: true };
  try { await db.ref().update(u); return { arquivado: true }; }
  catch (e) {
    if (!negado(e)) throw e;
    await db.ref('pedidos').update(so);
    return { arquivado: false };
  }
}

/* muda o status de um pedido que já está no histórico (ex.: cancelar depois de entregue) */
function marcar(db, p, key, status) { return db.ref('historico/' + mesDe(p) + '/' + key).update({ status }); }
async function apagar(db, p, key) {
  try { await db.ref().update({ ['historico/' + mesDe(p) + '/' + key]: null, ['pedidos/' + key]: null }); }
  catch (e) { if (!negado(e)) throw e; await db.ref('pedidos/' + key).remove(); }
}

/* Pedidos que a cozinha deste aparelho guardou (pb_historico_DD/MM/AAAA) antes do histórico existir.
   Só entram os que têm baixa clara: pronto (= entregue) e cancelado. */
function locais() {
  const out = [];
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (!/^pb_historico_\d{1,2}\/\d{1,2}\/\d{4}$/.test(k || '')) continue;
    try { (JSON.parse(localStorage.getItem(k)) || []).forEach(p => { if (p && typeof p._fbKey === 'string' && p._fbKey && quando(p)) out.push(p); }); } catch (e) {}
  }
  return out;
}
async function importarLocais(db) {
  const lista = locais(), meses = {};
  let semBaixa = 0, jaTinha = 0, novos = 0;
  const ativos = (await db.ref('pedidos').once('value')).val() || {};
  for (const p of lista) {
    if (ativos[p._fbKey]) continue;
    const st = p.status === 'pronto' ? 'entregue' : p.status === 'cancelado' ? 'cancelado' : '';
    if (!st) { semBaixa++; continue; }
    const m = mesDe(p);
    if (!meses[m]) meses[m] = { existe: (await db.ref('historico/' + m).once('value')).val() || {}, u: {} };
    if (meses[m].existe[p._fbKey] || meses[m].u[p._fbKey]) { jaTinha++; continue; }
    meses[m].u[p._fbKey] = Object.assign(limpo(p), { status: st, importado: true });
    novos++;
  }
  for (const m of Object.keys(meses)) if (Object.keys(meses[m].u).length) await db.ref('historico/' + m).update(meses[m].u);
  return { novos, jaTinha, semBaixa, total: lista.length };
}

window.PB_HIST = Object.freeze({ TZ, partes, quando, mesDe, diaDe, horaDe, hoje, arquivar, marcar, apagar, locais, importarLocais, negado });
})();
