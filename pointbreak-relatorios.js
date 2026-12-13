/* Point Break: aba Financeiro do Painel Admin (diário e mensal, com PDF).
   Fonte: /historico/<AAAA-MM> (pedidos que saíram da fila da cozinha) + /pedidos (ainda na fila).
   Vendas = tudo que não foi cancelado. PDF feito com jsPDF (lib/jspdf.umd.min.js, carregado só ao gerar). */
(function () {
'use strict';
const H = window.PB_HIST, C = window.PB_CARDAPIO;
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const brl = v => 'R$ ' + (Number(v) || 0).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const n2 = v => typeof v === 'number' && Number.isFinite(v) ? v : (parseFloat(v) || 0);
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const SEM = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
const PAGTO = { 'Cartão de Débito': 'Débito', 'Cartão de Crédito': 'Crédito' };
const pagtoNome = p => PAGTO[p] || p || 'Não informado';
const semanaDe = dia => SEM[new Date(dia + 'T12:00:00Z').getUTCDay()];
const dataBR = dia => dia.split('-').reverse().join('/');
const mesBR = m => { const [a, mm] = m.split('-'); return MESES[Number(mm) - 1] + ' de ' + a; };
const lista = v => v && typeof v === 'object' ? Object.values(v) : [];

function normalizar(raw, key, ativo) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const st = r.status === 'cancelado' ? 'cancelado' : ativo ? 'aberto' : 'entregue';
  const t = H.quando(r);
  const hm = t ? new Intl.DateTimeFormat('pt-BR', { timeZone: H.TZ, hour: '2-digit', minute: '2-digit' }).format(new Date(t)) : '';
  return {
    key, status: st, t, dia: H.diaDe(r), hora: H.horaDe(r), hm,
    comanda: String(r.comanda || ''), nome: String(r.nome || ''),
    total: n2(r.total), frete: n2(r.frete), pagto: pagtoNome(r.pagto),
    entrega: r.entrega === 'delivery' ? 'delivery' : 'retirada', bairro: String(r.bairro || ''),
    origem: r.origem === 'cliente' ? 'Site' : 'Balcão', agendado: n2(r.agendadoPara) > 0,
    itens: lista(r.itens).filter(i => i && typeof i === 'object').map(i => ({ nome: String(i.nome || 'Item'), qty: n2(i.qty) || 1, sub: n2(i.subtotal != null ? i.subtotal : i.sub) }))
  };
}

/* números do período: tudo que o relatório (tela e PDF) mostra sai daqui */
function resumir(peds) {
  const vend = peds.filter(p => p.status !== 'cancelado'), canc = peds.filter(p => p.status === 'cancelado');
  const soma = (l, f) => l.reduce((s, p) => s + f(p), 0);
  const fat = soma(vend, p => p.total), frete = soma(vend, p => p.frete);
  const agrupar = (l, chave, valor = p => p.total) => {
    const m = {}; l.forEach(p => { const k = chave(p); if (!m[k]) m[k] = { nome: k, n: 0, v: 0 }; m[k].n++; m[k].v += valor(p); });
    return Object.values(m).sort((a, b) => b.v - a.v || b.n - a.n);
  };
  const itens = {}; vend.forEach(p => p.itens.forEach(i => { const k = i.nome; if (!itens[k]) itens[k] = { nome: k, n: 0, v: 0 }; itens[k].n += i.qty; itens[k].v += i.sub; }));
  const porDia = agrupar(vend, p => p.dia).sort((a, b) => a.nome < b.nome ? -1 : 1);
  const porHora = agrupar(vend.filter(p => p.hora >= 0), p => p.hora).sort((a, b) => a.nome - b.nome);
  return {
    pedidos: peds.slice().sort((a, b) => a.t - b.t), vendas: vend.length, fat, frete, ticket: vend.length ? fat / vend.length : 0,
    qtdItens: soma(vend, p => p.itens.reduce((s, i) => s + i.qty, 0)),
    delivery: vend.filter(p => p.entrega === 'delivery').length, retirada: vend.filter(p => p.entrega === 'retirada').length,
    abertos: vend.filter(p => p.status === 'aberto').length,
    canc: canc.length, cancV: soma(canc, p => p.total),
    pagtos: agrupar(vend, p => p.pagto), origens: agrupar(vend, p => p.origem),
    bairros: agrupar(vend.filter(p => p.entrega === 'delivery' && p.bairro), p => p.bairro),
    itens: Object.values(itens).sort((a, b) => b.n - a.n || b.v - a.v),
    porDia, porHora, melhorDia: porDia.slice().sort((a, b) => b.v - a.v)[0] || null
  };
}

PointBreakFirebase.quandoAdmin(() => {
  const DB = PointBreakFirebase.database;
  const raiz = document.getElementById('gx-financeiro');
  if (!raiz || !H) return;
  const $r = id => raiz.querySelector('#' + id);
  const st = { modo: 'dia', dia: H.hoje(), mes: H.hoje().slice(0, 7) };
  let HIST = {}, ATIVOS = {}, erroHist = '', carregado = false, mesOuvido = '', refHist = null, rel = null;

  raiz.innerHTML = `<div class="gx-wrap">
    <div class="gx-h"><h2>Financeiro</h2><button class="gx-btn pri" id="gr-pdf">📄 Gerar PDF</button>
      <p>Vendas do dia ou do mês. Conta todo pedido que não foi cancelado, inclusive os que ainda estão na fila.</p></div>
    <div id="gr-aviso"></div>
    <div class="gr-ctl">
      <div class="gx-seg gr-modo" id="gr-modo"><button data-m="dia" aria-pressed="true">Diário</button><button data-m="mes" aria-pressed="false">Mensal</button></div>
      <div class="gr-per"><button class="gx-btn sec" id="gr-ant" aria-label="Anterior">‹</button>
        <input class="gx-inp" type="date" id="gr-dia"><input class="gx-inp" type="month" id="gr-mes" hidden>
        <button class="gx-btn sec" id="gr-prox" aria-label="Próximo">›</button></div>
    </div>
    <div id="gr-corpo"><p class="gr-vazio">Carregando…</p></div>
    <div class="gr-imp" id="gr-imp" hidden></div>
    <details class="gr-limpa" id="gr-limpa"><summary>🧪 Pedidos de teste: excluir</summary>
      <p>Apaga de vez os pedidos do período escolhido acima (histórico e fila da cozinha). Use para limpar testes. <b>Não dá para desfazer.</b> Para um pedido só, use a 🗑️ na lista de pedidos do dia.</p>
      <button class="gx-btn del" id="gr-limpa-ok"></button><div class="gx-msg" id="gr-limpa-msg" role="status"></div></details>
  </div>`;

  function ouvirMes(m) {
    if (m === mesOuvido) return;
    if (refHist) refHist.off();
    mesOuvido = m; HIST = {}; carregado = false; erroHist = '';
    refHist = DB.ref('historico/' + m);
    refHist.on('value', s => { HIST = s.val() || {}; carregado = true; erroHist = ''; desenhar(); },
      e => { erroHist = H.negado(e) ? 'regras' : 'rede'; carregado = true; desenhar(); });
  }
  DB.ref('pedidos').on('value', s => { ATIVOS = s.val() || {}; desenhar(); }, () => {});

  function periodo() {
    const m = st.modo === 'dia' ? st.dia.slice(0, 7) : st.mes;
    ouvirMes(m);
    const todos = [];
    Object.entries(HIST).forEach(([k, v]) => todos.push(normalizar(v, k, false)));
    Object.entries(ATIVOS).forEach(([k, v]) => { if (!HIST[k]) todos.push(normalizar(v, k, true)); });
    const filtro = st.modo === 'dia' ? p => p.dia === st.dia : p => p.dia.slice(0, 7) === st.mes;
    return todos.filter(filtro);
  }
  const titulo = () => st.modo === 'dia' ? semanaDe(st.dia) + ', ' + dataBR(st.dia) : mesBR(st.mes).replace(/^./, c => c.toUpperCase());

  const barra = (v, max) => `<span class="gr-bar"><i style="width:${max ? Math.max(2, Math.round(v / max * 100)) : 0}%"></i></span>`;
  function tabela(l, rotulo, comBarra = true) {
    if (!l.length) return '<p class="gr-vazio">Nada no período.</p>';
    const max = Math.max(...l.map(x => x.v));
    return `<div class="gr-tab">${l.map(x => `<div class="gr-lin"><span class="gr-nm">${esc(rotulo ? rotulo(x) : x.nome)}</span>${comBarra ? barra(x.v, max) : ''}<span class="gr-q">${x.n}</span><b>${brl(x.v)}</b></div>`).join('')}</div>`;
  }

  function desenhar() {
    $r('gr-dia').hidden = st.modo !== 'dia'; $r('gr-mes').hidden = st.modo !== 'mes';
    $r('gr-dia').value = st.dia; $r('gr-mes').value = st.mes;
    raiz.querySelectorAll('#gr-modo button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.m === st.modo)));
    const peds = periodo();
    rel = { modo: st.modo, titulo: titulo(), arquivo: st.modo === 'dia' ? st.dia : st.mes, r: resumir(peds) };
    const r = rel.r;
    $r('gr-aviso').innerHTML = erroHist === 'regras'
      ? `<div class="gx-status err"><b>O histórico ainda não está liberado no Firebase.</b> Publique as regras novas (arquivo firebase/regras-database.json) em Realtime Database → Regras. Até lá, o relatório mostra só os pedidos que ainda estão na fila.</div>`
      : erroHist === 'rede' ? '<div class="gx-status err">Não foi possível ler o histórico. Confira a internet.</div>' : '';
    if (!carregado) { $r('gr-corpo').innerHTML = '<p class="gr-vazio">Carregando…</p>'; return; }
    if (!r.pedidos.length) { $r('gr-corpo').innerHTML = `<div class="gr-card"><p class="gr-vazio">Nenhum pedido em ${esc(rel.titulo.toLowerCase())}.</p></div>`; desenharImportar(); return; }
    const kp = (rot, val, sub, cls = '') => `<div class="gr-kpi ${cls}"><small>${rot}</small><b>${val}</b>${sub ? `<span>${sub}</span>` : ''}</div>`;
    let h = `<div class="gr-kpis">
      ${kp('Faturamento', brl(r.fat), r.frete ? 'inclui ' + brl(r.frete) + ' de frete' : '', 'pri')}
      ${kp('Pedidos', r.vendas, r.abertos ? r.abertos + ' ainda na fila' : '')}
      ${kp('Ticket médio', brl(r.ticket))}
      ${kp('Itens vendidos', r.qtdItens)}
      ${kp('Delivery', r.delivery, r.vendas ? Math.round(r.delivery / r.vendas * 100) + '%' : '')}
      ${kp('Retirada', r.retirada, r.vendas ? Math.round(r.retirada / r.vendas * 100) + '%' : '')}
      ${kp('Cancelados', r.canc, r.canc ? brl(r.cancV) + ' fora das vendas' : '', r.canc ? 'alerta' : '')}
      ${st.modo === 'mes' ? kp('Melhor dia', r.melhorDia ? dataBR(r.melhorDia.nome).slice(0, 5) : '—', r.melhorDia ? brl(r.melhorDia.v) : '') : kp('Pelo site', (r.origens.find(o => o.nome === 'Site') || { n: 0 }).n, 'Balcão: ' + (r.origens.find(o => o.nome === 'Balcão') || { n: 0 }).n)}
    </div>
    <div class="gr-grid">
      <section class="gr-card"><h3>Formas de pagamento</h3><div class="gr-cab"><span></span><span>Qtd</span><span>Valor</span></div>${tabela(r.pagtos)}</section>
      <section class="gr-card"><h3>Mais vendidos</h3><div class="gr-cab"><span></span><span>Qtd</span><span>Valor</span></div>${tabela(r.itens.slice(0, 10), null, false)}</section>
      ${st.modo === 'dia'
        ? `<section class="gr-card"><h3>Pedidos por horário</h3>${tabela(r.porHora, x => String(x.nome).padStart(2, '0') + 'h')}</section>`
        : `<section class="gr-card gr-larga"><h3>Vendas por dia</h3>${tabela(r.porDia, x => dataBR(x.nome).slice(0, 5) + ' · ' + semanaDe(x.nome).slice(0, 3))}</section>`}
      <section class="gr-card"><h3>Bairros (delivery)</h3>${tabela(r.bairros.slice(0, 10))}</section>
    </div>`;
    if (st.modo === 'dia') h += `<section class="gr-card"><h3>Pedidos do dia</h3><div class="gr-peds">${r.pedidos.map(p => `
      <div class="gr-ped ${p.status}"><b>#${esc(p.comanda)}</b><span>${esc(p.hm)}</span><span class="gr-pn">${esc(p.nome)}<small>${p.entrega === 'delivery' ? 'Delivery · ' + esc(p.bairro) : 'Retirada'} · ${esc(p.pagto)} · ${p.origem}</small></span>
      <span class="gr-pst">${p.status === 'cancelado' ? 'Cancelado' : p.status === 'aberto' ? 'Na fila' : 'Entregue'}</span><b>${brl(p.total)}</b>
      <button class="gr-del" data-del="${esc(p.key)}" title="Excluir este pedido" aria-label="Excluir pedido #${esc(p.comanda)}">🗑️</button></div>`).join('')}</div></section>`;
    $r('gr-corpo').innerHTML = h;
    raiz.querySelectorAll('[data-del]').forEach(b => b.onclick = () => excluir([b.dataset.del]));
    desenharImportar();
  }

  /* exclusão de pedidos (testes): some do histórico e, se ainda estiver na fila, da cozinha */
  async function excluir(keys) {
    const brutos = keys.map(k => [k, HIST[k] || ATIVOS[k]]).filter(x => x[1]);
    if (!brutos.length) return false;
    const naFila = brutos.filter(([k]) => ATIVOS[k] && !HIST[k]).length;
    if (keys.length === 1) {
      const p = normalizar(brutos[0][1], keys[0], !!naFila);
      if (!confirm(`Excluir o pedido #${p.comanda} (${p.nome}, ${brl(p.total)})?\n` + (naFila ? 'Ele ainda está na fila e vai sumir da cozinha também.\n' : '') + 'Não dá para desfazer.')) return false;
    }
    const u = {};
    brutos.forEach(([k, raw]) => { u['pedidos/' + k] = null; if (HIST[k]) u['historico/' + H.mesDe(raw) + '/' + k] = null; });
    try { await DB.ref().update(u); avisar(keys.length === 1 ? '🗑️ Pedido excluído' : '🗑️ ' + keys.length + ' pedidos excluídos'); return true; }
    catch (e) { avisar(H.negado(e) ? 'O Firebase recusou: publique as regras novas.' : 'Não foi possível excluir. Confira a internet.'); return false; }
  }
  const avisar = t => { if (typeof showToast === 'function') showToast(t); };
  function desenharLimpa() {
    const n = rel ? rel.r.pedidos.length : 0, el = $r('gr-limpa');
    $r('gr-limpa-ok').textContent = `Excluir os ${n} pedido(s) de ${st.modo === 'dia' ? dataBR(st.dia) : mesBR(st.mes)}`;
    $r('gr-limpa-ok').disabled = !n;
  }
  $r('gr-limpa-ok').onclick = async () => {
    const keys = rel.r.pedidos.map(p => p.key), per = st.modo === 'dia' ? dataBR(st.dia) : mesBR(st.mes);
    const naFila = rel.r.pedidos.filter(p => p.status === 'aberto').length;
    const t = prompt(`Excluir de vez ${keys.length} pedido(s) de ${per}` + (naFila ? ` (${naFila} ainda na fila da cozinha)` : '') + '?\nPara confirmar, digite EXCLUIR:');
    if (t == null) return;
    if (t.trim().toUpperCase() !== 'EXCLUIR') { $r('gr-limpa-msg').textContent = 'Nada foi excluído (a palavra não confere).'; return; }
    if (await excluir(keys)) $r('gr-limpa-msg').textContent = `✓ ${keys.length} pedido(s) excluído(s).`;
  };

  function desenharImportar() {
    desenharLimpa();
    const n = H.locais().length, el = $r('gr-imp');
    el.hidden = !n || erroHist === 'regras' || localStorage.getItem('pb_hist_importado') === '1';
    if (el.hidden) return;
    el.innerHTML = `<p><b>Pedidos antigos neste aparelho.</b> A cozinha deste aparelho guardou ${n} pedido(s) de antes do relatório existir. Quer trazer para o histórico? Só entram os entregues e os cancelados; nada é apagado.</p>
      <button class="gx-btn sec" id="gr-imp-ok">Trazer pedidos antigos</button> <button class="gx-btn sec" id="gr-imp-nao">Agora não</button><div class="gx-msg" id="gr-imp-msg"></div>`;
    $r('gr-imp-nao').onclick = () => { localStorage.setItem('pb_hist_importado', '1'); el.hidden = true; };
    $r('gr-imp-ok').onclick = async () => {
      $r('gr-imp-ok').disabled = true; $r('gr-imp-msg').textContent = 'Importando…';
      try {
        const x = await H.importarLocais(DB);
        localStorage.setItem('pb_hist_importado', '1');
        $r('gr-imp-msg').textContent = `✓ ${x.novos} pedido(s) importado(s)` + (x.jaTinha ? `, ${x.jaTinha} já estavam lá` : '') + (x.semBaixa ? `, ${x.semBaixa} sem baixa ficaram de fora` : '') + '.';
        mesOuvido = ''; desenhar();
      } catch (e) { $r('gr-imp-ok').disabled = false; $r('gr-imp-msg').textContent = 'Não foi possível importar: ' + (H.negado(e) ? 'publique as regras novas do Firebase.' : 'confira a internet.'); }
    };
  }

  /* ── controles ── */
  raiz.querySelectorAll('#gr-modo button').forEach(b => b.onclick = () => { st.modo = b.dataset.m; if (st.modo === 'mes') st.mes = st.dia.slice(0, 7); desenhar(); });
  $r('gr-dia').onchange = e => { if (e.target.value) { st.dia = e.target.value; desenhar(); } };
  $r('gr-mes').onchange = e => { if (e.target.value) { st.mes = e.target.value; desenhar(); } };
  function mover(d) {
    if (st.modo === 'dia') { const x = new Date(st.dia + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + d); st.dia = x.toISOString().slice(0, 10); }
    else { const [a, m] = st.mes.split('-').map(Number); const x = new Date(Date.UTC(a, m - 1 + d, 1)); st.mes = x.toISOString().slice(0, 7); }
    desenhar();
  }
  $r('gr-ant').onclick = () => mover(-1); $r('gr-prox').onclick = () => mover(1);
  $r('gr-pdf').onclick = async () => {
    const b = $r('gr-pdf'); b.disabled = true; const t = b.textContent; b.textContent = 'Gerando…';
    try { await entregarPDF(await montarPDF(rel)); }
    catch (e) { console.error(e); if (typeof showToast === 'function') showToast('Não foi possível gerar o PDF.'); }
    b.disabled = false; b.textContent = t;
  };
  window.addEventListener('hashchange', () => { if (location.hash === '#financeiro') desenhar(); });
  desenhar();

  /* ── PDF ── */
  let libP = null;
  const carregarLib = () => libP || (libP = new Promise((ok, falha) => {
    if (window.jspdf) return ok(window.jspdf);
    const s = document.createElement('script'); s.src = './lib/jspdf.umd.min.js'; s.onload = () => ok(window.jspdf); s.onerror = () => { libP = null; falha(new Error('jsPDF')); };
    document.head.appendChild(s);
  }));
  const carregarImg = src => new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });
  /* Helvetica do PDF só tem o alfabeto latino: tira emoji e afins */
  const txt = s => String(s == null ? '' : s).normalize('NFC').replace(/[^\x20-\x7E\xA0-\xFF—–“”‘’•…]/g, '').replace(/\s+/g, ' ').trim();

  const COR = { ink: [24, 24, 27], muted: [110, 104, 96], orange: [232, 93, 22], orangeSoft: [253, 236, 224], cream: [250, 245, 238], line: [228, 219, 207], red: [180, 35, 24], teal: [14, 106, 100] };

  /* faixa do topo desenhada em canvas, com a fonte e o logo da marca */
  async function faixa(titulo, periodo, w, h) {
    if (document.fonts) await Promise.all(['italic 900 80px Archivo', '800 40px Archivo'].map(f => document.fonts.load(f).catch(() => 0)));
    const logo = await carregarImg('./pointbreak-logo.png');
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d');
    const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#141518'); gr.addColorStop(1, '#2b2117'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.save(); g.globalAlpha = .1; g.strokeStyle = '#ff8a3d'; g.lineWidth = 3;
    for (let x = -h; x < w; x += 46) { g.beginPath(); g.moveTo(x, h); g.lineTo(x + h, 0); g.stroke(); } g.restore();
    g.fillStyle = '#ff6a1f'; g.fillRect(0, h - 14, w, 14);
    const L = h * .62, lx = 56, ly = (h - 14 - L) / 2;
    if (logo) { g.save(); g.beginPath(); g.arc(lx + L / 2, ly + L / 2, L / 2, 0, Math.PI * 2); g.fillStyle = '#fff'; g.fill(); g.clip(); g.drawImage(logo, lx, ly, L, L); g.restore(); }
    const tx = lx + L + 44;
    const F = (p, px, it) => `${it ? 'italic ' : ''}${p} ${px}px Archivo, "Arial Black", Arial, sans-serif`;
    g.fillStyle = '#fff'; g.font = F(900, 92, true); g.textBaseline = 'alphabetic'; g.fillText(titulo, tx, h * .47);
    g.font = F(800, 44); const pw = g.measureText(periodo).width + 48, py = h * .58, ph = 70;
    g.fillStyle = '#ff6a1f'; g.beginPath(); g.roundRect ? g.roundRect(tx, py, pw, ph, 35) : g.rect(tx, py, pw, ph); g.fill();
    g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.fillText(periodo, tx + 24, py + ph / 2 + 2);
    g.textAlign = 'right'; g.fillStyle = '#ffb48a'; g.font = F(800, 34); g.fillText('POINT BREAK', w - 56, h * .36);
    g.fillStyle = '#d9cfc4'; g.font = F(600, 30); g.fillText((C && C.LOJA && C.LOJA.instagram) || '', w - 56, h * .36 + 46);
    return cv.toDataURL('image/jpeg', .92);
  }

  async function montarPDF(R) {
    const { jsPDF } = await carregarLib();
    const doc = new jsPDF({ unit: 'mm', format: 'a4' });
    const W = 210, M = 14, CW = W - 2 * M, BOT = 282;
    const r = R.r, dia = R.modo === 'dia';
    const fill = c => doc.setFillColor(...c), color = c => doc.setTextColor(...c), draw = c => doc.setDrawColor(...c);
    const font = (st2, pt) => { doc.setFont('helvetica', st2); doc.setFontSize(pt); };
    doc.addImage(await faixa(dia ? 'RELATÓRIO DIÁRIO' : 'RELATÓRIO MENSAL', R.titulo, 2480, 470), 'JPEG', 0, 0, W, 470 * W / 2480);
    let y = 470 * W / 2480 + 8;
    const novaPagina = () => { doc.addPage(); y = 16; };
    const precisa = h => { if (y + h > BOT) novaPagina(); };
    /* corta pela largura real (mm), não por número de letras */
    const caber = (t, w) => { t = txt(t); if (doc.getTextWidth(t) <= w) return t; while (t && doc.getTextWidth(t + '…') > w) t = t.slice(0, -1); return t.trim() + '…'; };
    const secao = t => { precisa(16); fill(COR.orange); doc.rect(M, y, 1.6, 6, 'F'); color(COR.ink); font('bold', 12.5); doc.text(txt(t), M + 4, y + 4.8); y += 10; };

    /* cartões de números */
    const kpis = [
      ['FATURAMENTO', brl(r.fat), r.frete ? 'inclui ' + brl(r.frete) + ' de frete' : 'sem frete', true],
      ['PEDIDOS', String(r.vendas), r.abertos ? r.abertos + ' ainda na fila' : 'concluídos'],
      ['TICKET MÉDIO', brl(r.ticket), 'por pedido'],
      ['ITENS VENDIDOS', String(r.qtdItens), 'unidades'],
      ['DELIVERY', String(r.delivery), r.vendas ? Math.round(r.delivery / r.vendas * 100) + '% dos pedidos' : ''],
      ['RETIRADA', String(r.retirada), r.vendas ? Math.round(r.retirada / r.vendas * 100) + '% dos pedidos' : ''],
      ['PELO SITE', String((r.origens.find(o => o.nome === 'Site') || { n: 0 }).n), 'balcão: ' + (r.origens.find(o => o.nome === 'Balcão') || { n: 0 }).n],
      ['CANCELADOS', String(r.canc), r.canc ? brl(r.cancV) + ' fora das vendas' : 'nenhum']
    ];
    const kw = (CW - 3 * 4) / 4, kh = 21;
    kpis.forEach((k, i) => {
      const x = M + (i % 4) * (kw + 4), yy = y + Math.floor(i / 4) * (kh + 4);
      fill(k[3] ? COR.orange : COR.cream); draw(k[3] ? COR.orange : COR.line); doc.setLineWidth(.25); doc.roundedRect(x, yy, kw, kh, 2.5, 2.5, 'FD');
      color(k[3] ? [255, 236, 224] : COR.muted); font('bold', 7); doc.text(k[0], x + 4, yy + 6);
      color(k[3] ? [255, 255, 255] : (k[0] === 'CANCELADOS' && r.canc ? COR.red : COR.ink)); font('bold', 15); doc.text(txt(k[1]), x + 4, yy + 13.5);
      color(k[3] ? [255, 236, 224] : COR.muted); font('normal', 7); doc.text(txt(k[2]), x + 4, yy + 18);
    });
    y += 2 * kh + 4 + 9;

    /* tabela com barra: cols = [rótulo, qtd, valor] */
    function tab(l, opts = {}) {
      const { rot = x => x.nome, cabQ = 'Qtd', barra = true, pct = false } = opts;
      if (!l.length) { color(COR.muted); font('italic', 9); doc.text('Nada no período.', M, y + 3); y += 8; return; }
      const tot = l.reduce((s, x) => s + x.v, 0), max = Math.max(...l.map(x => x.v)) || 1;
      precisa(14); color(COR.muted); font('bold', 7.5);
      doc.text(cabQ.toUpperCase(), M + CW - 42, y, { align: 'right' }); doc.text('VALOR', M + CW, y, { align: 'right' });
      if (pct) doc.text('%', M + CW - 30, y, { align: 'right' });
      y += 2.5; draw(COR.line); doc.setLineWidth(.3); doc.line(M, y, M + CW, y); y += 1;
      l.forEach((x, i) => {
        precisa(7.5);
        if (i % 2 === 0) { fill(COR.cream); doc.rect(M, y, CW, 7, 'F'); }
        color(COR.ink); font('normal', 9.5); doc.text(caber(rot(x), barra ? 72 : 120), M + 2, y + 4.8);
        if (barra) { fill(COR.orangeSoft); doc.roundedRect(M + 78, y + 2.2, 50, 2.6, 1.3, 1.3, 'F'); fill(COR.orange); doc.roundedRect(M + 78, y + 2.2, Math.max(1.5, 50 * x.v / max), 2.6, 1.3, 1.3, 'F'); }
        color(COR.muted); font('normal', 9); doc.text(String(x.n), M + CW - 42, y + 4.8, { align: 'right' });
        if (pct) doc.text(tot ? Math.round(x.v / tot * 100) + '%' : '', M + CW - 30, y + 4.8, { align: 'right' });
        color(COR.ink); font('bold', 9.5); doc.text(brl(x.v), M + CW - 2, y + 4.8, { align: 'right' });
        y += 7;
      });
      y += 6;
    }

    secao('Formas de pagamento'); tab(r.pagtos, { pct: true });
    secao('Mais vendidos'); tab(r.itens.slice(0, dia ? 12 : 20), { barra: false, cabQ: 'Unid.' });
    if (dia) { secao('Pedidos por horário'); tab(r.porHora, { rot: x => String(x.nome).padStart(2, '0') + 'h às ' + String((x.nome + 1) % 24).padStart(2, '0') + 'h', cabQ: 'Pedidos' }); }
    else { secao('Vendas por dia'); tab(r.porDia, { rot: x => dataBR(x.nome) + ' · ' + semanaDe(x.nome), cabQ: 'Pedidos' }); }
    if (r.bairros.length) { secao('Bairros (delivery)'); tab(r.bairros.slice(0, 12), { cabQ: 'Pedidos' }); }

    if (dia && r.pedidos.length) {
      secao('Pedidos do dia');
      const cols = [['#', M + 2, 'left'], ['HORA', M + 16, 'left'], ['CLIENTE', M + 31, 'left'], ['ENTREGA', M + 86, 'left'], ['PAGAMENTO', M + 125, 'left'], ['TOTAL', M + CW - 2, 'right']];
      const cab = () => { color(COR.muted); font('bold', 7.5); cols.forEach(c => doc.text(c[0], c[1], y, { align: c[2] })); y += 2.5; draw(COR.line); doc.line(M, y, M + CW, y); y += 1; };
      cab();
      r.pedidos.forEach((p, i) => {
        if (y + 7.5 > BOT) { novaPagina(); cab(); }
        const cx = p.status === 'cancelado';
        if (i % 2 === 0) { fill(COR.cream); doc.rect(M, y, CW, 7, 'F'); }
        color(cx ? COR.muted : COR.ink); font('bold', 9); doc.text(txt(p.comanda), M + 2, y + 4.8);
        font('normal', 9); doc.text(txt(p.hm), M + 16, y + 4.8); doc.text(caber(p.nome, 53), M + 31, y + 4.8);
        doc.text(caber(p.entrega === 'delivery' ? 'Delivery · ' + p.bairro : 'Retirada', 37), M + 86, y + 4.8);
        doc.text(caber(p.pagto + (p.origem === 'Site' ? ' · site' : ''), cx ? 26 : 34), M + 125, y + 4.8);
        if (cx) { color(COR.red); font('bold', 7); doc.text('CANCELADO', M + CW - 24, y + 4.6, { align: 'right' }); color(COR.muted); }
        font('bold', 9); doc.text(brl(p.total), M + CW - 2, y + 4.8, { align: 'right' });
        if (cx) { draw(COR.muted); doc.setLineWidth(.2); const tw = doc.getTextWidth(brl(p.total)); doc.line(M + CW - 2 - tw, y + 3.6, M + CW - 2, y + 3.6); }
        y += 7;
      });
      y += 4;
    }

    precisa(12); color(COR.muted); font('italic', 8);
    doc.text(txt('Vendas = pedidos não cancelados, inclusive os que ainda estavam na fila na hora do relatório. Agendados contam no dia da entrega.'), M, y + 2, { maxWidth: CW });

    const pags = doc.getNumberOfPages(), agora = new Intl.DateTimeFormat('pt-BR', { timeZone: H.TZ, dateStyle: 'short', timeStyle: 'short' }).format(new Date());
    for (let i = 1; i <= pags; i++) {
      doc.setPage(i); fill(COR.orange); doc.rect(0, 291, W, 6, 'F');
      draw(COR.line); doc.setLineWidth(.3); doc.line(M, 285, W - M, 285);
      color(COR.muted); font('normal', 7.5);
      doc.text(txt('Point Break · ' + ((C && C.LOJA && C.LOJA.whatsappTexto) || '') + ' · ' + ((C && C.LOJA && C.LOJA.instagram) || '')), M, 289);
      doc.text(txt('Gerado em ' + agora + ' · página ' + i + ' de ' + pags), W - M, 289, { align: 'right' });
    }
    doc.setProperties({ title: 'Point Break · Relatório ' + (dia ? 'diário ' : 'mensal ') + R.titulo, author: 'Point Break' });
    return { blob: doc.output('blob'), nome: 'pointbreak-relatorio-' + (dia ? 'diario-' : 'mensal-') + R.arquivo + '.pdf' };
  }

  async function entregarPDF({ blob, nome }) {
    const file = new File([blob], nome, { type: 'application/pdf' });
    const toque = matchMedia('(pointer:coarse)').matches;
    if (toque && navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: nome }); return; } catch (e) { if (e && e.name === 'AbortError') return; }
    }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nome;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  }

  window.__PB_REL = { resumir, normalizar, montarPDF: () => montarPDF(rel), estado: st };
});
})();
