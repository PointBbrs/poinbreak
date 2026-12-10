/* Point Break: abas Catálogo (itens, preços, fotos) e Promoções (arte do dia) do Painel Admin.
   Catálogo em /cardapio/itens/<id>; fotos em /fotos/<id> = {d: data URL JPEG, t: quando}. */
(function () {
'use strict';
const C = window.PB_CARDAPIO;
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const brl = v => 'R$ ' + (Number(v) || 0).toFixed(2).replace('.', ',');
const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const num = v => { const n = parseFloat(String(v).replace(/[^\d,.-]/g, '').replace(',', '.')); return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : NaN; };
const emoji = cat => (C.categoria(cat) || {}).emoji || '🍔';
const erroTexto = e => {
  const c = String((e && (e.code || e.message)) || '');
  if (/permission/i.test(c)) return 'O Firebase recusou a gravação (permissão). As regras do banco precisam liberar /cardapio e /fotos para o administrador. Veja o LEIA-ME-CATALOGO.txt.';
  return 'Não foi possível salvar. Confira a internet e tente de novo.' + (c ? ' (' + c.split(':')[0] + ')' : '');
};

/* Foto: recorta no centro, quadrada, 640 px, JPEG. Mesmo enquadramento para todos os itens. */
function prepararFoto(file, lado = 640, q = 0.8) {
  return new Promise((ok, falha) => {
    if (!file || !/^image\//.test(file.type || 'image/')) { falha(new Error('Arquivo não é imagem')); return; }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const s = Math.min(img.naturalWidth, img.naturalHeight);
      const cv = document.createElement('canvas'); cv.width = cv.height = lado;
      const g = cv.getContext('2d');
      g.imageSmoothingQuality = 'high';
      g.drawImage(img, (img.naturalWidth - s) / 2, (img.naturalHeight - s) / 2, s, s, 0, 0, lado, lado);
      URL.revokeObjectURL(url);
      ok(cv.toDataURL('image/jpeg', q));
    };
    img.onerror = () => { URL.revokeObjectURL(url); falha(new Error('Não foi possível abrir a imagem')); };
    img.src = url;
  });
}

PointBreakFirebase.quandoAdmin(() => {
  const DB = PointBreakFirebase.database;
  let CAT = null, origem = 'arquivo';
  const ouvintes = [];
  C.ouvir(DB, (cat, o) => { CAT = cat; origem = o; ouvintes.forEach(f => f()); });
  let FAIXAS = [], freteOrigem = 'arquivo';
  C.ouvirFrete(DB, (f, b, o) => { FAIXAS = f; freteOrigem = o; ouvintes.forEach(fn => fn()); });

  /* Grava o catálogo inteiro na primeira vez, para o banco nunca ficar com só uma parte. */
  async function garantirCatalogo() {
    if (origem === 'firebase') return;
    const todos = {};
    CAT.itens.forEach(i => { todos[i.id] = limpar(i); });
    await DB.ref('cardapio/itens').set(todos);
    await DB.ref('cardapio/atualizadoEm').set(firebase.database.ServerValue.TIMESTAMP);
  }
  function limpar(i) {
    const o = { id: i.id, cat: i.cat, nome: i.nome, preco: i.preco, desc: i.desc || '', ingr: i.ingr || [], adicionais: i.adicionais || [],
      ativo: i.ativo !== false, destaque: !!i.destaque, ordem: i.ordem || 0, foto: i.foto || 0 };
    if (i.sabores && i.sabores.length) o.sabores = i.sabores;
    if (i.isAcai) { o.isAcai = true; o.acompGratis = i.acompGratis || 3; }
    return JSON.parse(JSON.stringify(o));
  }
  async function salvarItem(item) {
    await garantirCatalogo();
    await DB.ref('cardapio/itens/' + item.id).set(limpar(item));
    await DB.ref('cardapio/atualizadoEm').set(firebase.database.ServerValue.TIMESTAMP);
  }

  /* ───────────────────── CATÁLOGO ───────────────────── */
  const raiz = document.getElementById('gx-catalogo');
  let filtroCat = '', busca = '';
  raiz.innerHTML = `<div class="gx-wrap">
    <div class="gx-h"><h2>Catálogo e preços</h2><button class="gx-btn sec" id="gc-frete">🛵 Frete</button><button class="gx-btn pri" id="gc-novo">＋ Novo item</button>
      <p>Toque num item para mudar nome, preço, ingredientes ou foto. A chave verde liga e desliga o item no cardápio (por exemplo, quando acabar).</p></div>
    <div id="gc-status" class="gx-status"></div>
    <button class="gx-frete" id="gc-frete-res" type="button"></button>
    <div class="gx-tools"><input class="gx-inp" id="gc-busca" type="search" placeholder="Buscar item"></div>
    <div class="gx-chips" id="gc-cats"></div>
    <div id="gc-lista"></div></div>`;
  const $c = id => raiz.querySelector('#' + id);

  function desenharCatalogo() {
    if (!CAT) return;
    const st = $c('gc-status');
    st.className = 'gx-status' + (origem === 'firebase' ? '' : ' warn');
    st.textContent = origem === 'firebase'
      ? '✓ Catálogo salvo no Firebase. O que você muda aqui aparece no cardápio e nas comandas em segundos.'
      : 'Este é o catálogo inicial. Ele vai para o Firebase na primeira alteração que você salvar.';
    const nb = FAIXAS.reduce((n, f) => n + f.bairros.length, 0);
    $c('gc-frete-res').innerHTML = `<b>🛵 Frete por bairro</b><span>${FAIXAS.map(f => brl(f.valor) + ' (' + f.bairros.length + ')').join(' · ')}</span>` +
      `<small>${nb} bairros${freteOrigem === 'firebase' ? '' : ' · tabela inicial'} · toque para alterar</small>`;
    $c('gc-cats').innerHTML = `<button class="gx-chip" data-c="" aria-pressed="${!filtroCat}">Todos (${CAT.itens.length})</button>` +
      C.CATEGORIAS.map(c => `<button class="gx-chip" data-c="${c.id}" aria-pressed="${filtroCat === c.id}">${c.emoji} ${esc(c.curto)}</button>`).join('');
    const q = norm(busca);
    let h = '';
    C.CATEGORIAS.forEach(c => {
      if (filtroCat && filtroCat !== c.id) return;
      const itens = CAT.itens.filter(i => i.cat === c.id && (!q || norm(i.nome).includes(q)));
      if (!itens.length) return;
      h += `<div class="gx-cat">${c.emoji} ${esc(c.nome)}</div><div class="gx-list">` + itens.map(i => `
        <div class="gx-row${i.ativo ? '' : ' off'}">
          <button class="gx-thumb" data-ed="${esc(i.id)}" data-foto="${i.foto || i.img ? esc(i.id) : ''}" aria-label="Editar ${esc(i.nome)}">${emoji(i.cat)}</button>
          <button class="gx-row-b" data-ed="${esc(i.id)}" style="border:0;background:none;text-align:left;padding:0">
            <span class="gx-row-n">${esc(i.nome)}</span>
            <span class="gx-row-p">${brl(i.preco)}</span>${i.ativo ? '' : '<span class="gx-tag off">Fora do cardápio</span>'}${i.destaque ? '<span class="gx-tag star">★ Destaque</span>' : ''}
          </button>
          <button class="gx-sw" role="switch" data-sw="${esc(i.id)}" aria-checked="${i.ativo}" aria-label="${esc(i.nome)} no cardápio"><i></i>${i.ativo ? 'No ar' : 'Fora'}</button>
        </div>`).join('') + '</div>';
    });
    $c('gc-lista').innerHTML = h || '<p style="color:var(--gx-muted);padding:20px 0">Nenhum item encontrado.</p>';
    $c('gc-lista').querySelectorAll('[data-foto]:not([data-foto=""])').forEach(el =>
      C.fotoItem(DB, CAT.item(el.dataset.foto)).then(u => { if (u) { const im = new Image(); im.src = u; im.alt = ''; el.appendChild(im); } }));
  }
  ouvintes.push(desenharCatalogo);
  desenharCatalogo();
  $c('gc-busca').addEventListener('input', e => { busca = e.target.value; desenharCatalogo(); });
  raiz.addEventListener('click', async e => {
    const ch = e.target.closest('[data-c]'); if (ch) { filtroCat = ch.dataset.c; desenharCatalogo(); return; }
    const ed = e.target.closest('[data-ed]'); if (ed) { editar(CAT.item(ed.dataset.ed)); return; }
    const sw = e.target.closest('[data-sw]');
    if (sw) {
      const it = CAT.item(sw.dataset.sw); if (!it) return;
      sw.disabled = true;
      try { await salvarItem({ ...it, ativo: !it.ativo }); avisar(it.ativo ? it.nome + ' saiu do cardápio' : it.nome + ' voltou ao cardápio'); }
      catch (err) { $c('gc-status').className = 'gx-status err'; $c('gc-status').textContent = erroTexto(err); }
      finally { sw.disabled = false; }
    }
  });
  $c('gc-novo').onclick = () => editar(null);
  $c('gc-frete').onclick = $c('gc-frete-res').onclick = () => editarFrete();

  /* Tabela de frete: faixas de valor, cada uma com seus bairros. Fica em /cardapio/frete. */
  function editarFrete() {
    let faixas = FAIXAS.map(f => ({ valor: f.valor, bairros: f.bairros.filter((b, i, l) => l.findIndex(x => norm(x) === norm(b)) === i).join('\n') }));
    const ov = document.createElement('div');
    ov.className = 'gx gx-ov'; ov.style.padding = '0';
    ov.innerHTML = `<div class="gx-sheet" role="dialog" aria-modal="true" aria-labelledby="gf-t">
      <div class="gx-sheet-h"><h3 id="gf-t">Frete por bairro</h3><button class="gx-x" data-x aria-label="Fechar">✕</button></div>
      <div class="gx-sheet-b">
        <p style="margin:0 0 12px;color:var(--gx-muted);font-size:14px">Cada faixa tem um valor e os bairros que pagam esse valor (um bairro por linha). O cardápio do cliente e as comandas usam esta tabela.</p>
        <div id="gf-lista"></div>
        <button class="gx-btn sec wide" id="gf-mais" style="margin-top:10px">＋ Nova faixa de valor</button>
        <div class="gx-msg" id="gf-msg" role="status"></div>
      </div>
      <div class="gx-sheet-f"><button class="gx-btn sec" data-x>Cancelar</button><button class="gx-btn pri" id="gf-ok">Salvar</button></div></div>`;
    document.body.appendChild(ov);
    const $f = id => ov.querySelector('#' + id);
    const fechar = () => { ov.remove(); document.removeEventListener('keydown', esc_); };
    const esc_ = e => { if (e.key === 'Escape') fechar(); };
    document.addEventListener('keydown', esc_);
    ov.addEventListener('click', e => { if (e.target === ov || e.target.closest('[data-x]')) fechar(); });
    const desenhar = () => {
      $f('gf-lista').innerHTML = faixas.map((f, i) => `<div class="gx-faixa">
        <div class="gx-faixa-h"><label class="gx-f"><span>Valor do frete (R$)</span><input class="gx-inp" data-i="${i}" data-campo="valor" inputmode="decimal" value="${f.valor === '' ? '' : String(f.valor).replace('.', ',')}" placeholder="0,00"></label>
          <button class="gx-btn del" data-rm="${i}" aria-label="Remover faixa">Remover</button></div>
        <label class="gx-f"><span>Bairros</span><textarea class="gx-inp" data-i="${i}" data-campo="bairros" rows="4" placeholder="Um bairro por linha">${esc(f.bairros)}</textarea></label></div>`).join('')
        || '<p style="color:var(--gx-muted)">Nenhuma faixa. Sem faixas, o cliente não consegue pedir delivery.</p>';
    };
    desenhar();
    $f('gf-lista').addEventListener('input', e => { const el = e.target.closest('[data-campo]'); if (el) faixas[+el.dataset.i][el.dataset.campo] = el.value; });
    $f('gf-lista').addEventListener('click', e => { const b = e.target.closest('[data-rm]'); if (b) { faixas.splice(+b.dataset.rm, 1); desenhar(); } });
    $f('gf-mais').onclick = () => { faixas.push({ valor: '', bairros: '' }); desenhar(); const t = $f('gf-lista').querySelectorAll('[data-campo="valor"]'); t[t.length - 1].focus(); };
    $f('gf-ok').onclick = async () => {
      const msg = $f('gf-msg'); msg.className = 'gx-msg err';
      const final = [], vistos = {};
      for (const f of faixas) {
        const nomes = String(f.bairros).split(/\n|;/).map(b => b.trim()).filter(Boolean);
        if (!nomes.length && String(f.valor).trim() === '') continue;
        const v = num(f.valor);
        if (!Number.isFinite(v)) { msg.textContent = 'Informe o valor de cada faixa, por exemplo 10 ou 12,50.'; return; }
        if (!nomes.length) { msg.textContent = 'A faixa de ' + brl(v) + ' está sem bairros.'; return; }
        const unicos = [];
        for (const n of nomes) {
          const k = norm(n);
          if (vistos[k] === v) continue;
          if (vistos[k] != null) { msg.textContent = '"' + n + '" aparece duas vezes (' + brl(vistos[k]) + ' e ' + brl(v) + '). Deixe em uma faixa só.'; return; }
          vistos[k] = v; unicos.push(n);
        }
        const igual = final.find(x => x.valor === v);
        if (igual) igual.bairros.push(...unicos); else final.push({ valor: v, bairros: unicos });
      }
      if (!final.length) { msg.textContent = 'Cadastre pelo menos uma faixa com bairros.'; return; }
      final.sort((a, b) => a.valor - b.valor);
      const ok = $f('gf-ok'); ok.disabled = true; ok.textContent = 'Salvando…'; msg.className = 'gx-msg'; msg.textContent = '';
      try {
        await DB.ref('cardapio/frete').set({ faixas: final, atualizadoEm: firebase.database.ServerValue.TIMESTAMP });
        avisar('✓ Tabela de frete salva'); fechar();
      } catch (err) { msg.className = 'gx-msg err'; msg.textContent = erroTexto(err); ok.disabled = false; ok.textContent = 'Salvar'; }
    };
  }

  function novoId(cat) {
    const base = { dog: 'dog', burger: 'b', xis: 'x', pastel: 'p', fritas: 'f', acai: 'acai', bebidas: 'beb' }[cat] || 'item';
    let n = 1; while (CAT.item(base + n) || CAT.item(base + n + 'n')) n++;
    return base + n + '-' + Date.now().toString(36).slice(-4);
  }

  function editar(item) {
    const novo = !item;
    const it = item ? { ...item } : { id: '', cat: filtroCat || 'burger', nome: '', preco: 0, desc: '', ingr: [], adicionais: [], ativo: true, destaque: false, foto: 0 };
    let fotoNova = null, removerFoto = false;
    const ov = document.createElement('div');
    ov.className = 'gx gx-ov'; ov.style.padding = '0';
    ov.innerHTML = `<div class="gx-sheet" role="dialog" aria-modal="true" aria-labelledby="ge-t">
      <div class="gx-sheet-h"><h3 id="ge-t">${novo ? 'Novo item' : 'Editar item'}</h3><button class="gx-x" data-x aria-label="Fechar">✕</button></div>
      <div class="gx-sheet-b">
        <div class="gx-photo"><div class="gx-thumb" id="ge-ft">${emoji(it.cat)}</div>
          <div class="gx-photo-a">
            <label class="gx-btn sec gx-file">📷 ${it.foto ? 'Trocar foto' : it.img ? 'Colocar foto real' : 'Colocar foto'}<input type="file" accept="image/*" id="ge-file"></label>
            <button class="gx-btn sec" id="ge-rmf" ${it.foto ? '' : 'hidden'}>Remover foto</button>
            ${!it.foto && it.img ? '<small style="color:#b4530c;font-size:12.5px;font-weight:700">Foto ilustrativa (da internet). Troque pela foto real do seu lanche.</small>' : ''}
            <small style="color:var(--gx-muted);font-size:12.5px">Tire a foto de cima ou de frente, com o lanche no centro. O sistema recorta quadrado para ficar igual aos outros.</small>
          </div></div>
        <label class="gx-f"><span>Nome</span><input class="gx-inp" id="ge-nome" maxlength="60" value="${esc(it.nome)}" placeholder="Ex.: Xis Bacon"></label>
        <div class="gx-2">
          <label class="gx-f"><span>Preço (R$)</span><input class="gx-inp" id="ge-preco" inputmode="decimal" value="${it.preco ? String(it.preco).replace('.', ',') : ''}" placeholder="0,00"></label>
          <label class="gx-f"><span>Categoria</span><select class="gx-inp" id="ge-cat">${C.CATEGORIAS.map(c => `<option value="${c.id}"${c.id === it.cat ? ' selected' : ''}>${c.emoji} ${esc(c.nome)}</option>`).join('')}</select></label>
        </div>
        <label class="gx-f"><span>Frase curta (opcional)</span><input class="gx-inp" id="ge-desc" maxlength="140" value="${esc(it.desc)}" placeholder="Ex.: O mais completo da casa"></label>
        <label class="gx-f"><span>Ingredientes</span><textarea class="gx-inp" id="ge-ingr" rows="2" placeholder="Separe por vírgula: pão, carne, queijo">${esc(it.ingr.join(', '))}</textarea><small>O cliente pode pedir para tirar qualquer um deles.</small></label>
        <label class="gx-f"><span>Adicionais</span><textarea class="gx-inp" id="ge-adic" rows="4" placeholder="Um por linha: Bacon = 4">${esc(it.adicionais.map(a => a.n + ' = ' + String(a.p).replace('.', ',')).join('\n'))}</textarea><small>Um por linha, no formato <b>Nome = preço</b>.</small></label>
        <label class="gx-f" id="ge-sab-f"><span>Sabores (opcional)</span><input class="gx-inp" id="ge-sab" value="${esc((it.sabores || []).join(', '))}" placeholder="Separe por vírgula: Preto, Branco"></label>
        <label class="gx-f" id="ge-acai-f"><span>Acompanhamentos grátis</span><input class="gx-inp" id="ge-acai" inputmode="numeric" value="${it.acompGratis || 3}"></label>
        <div class="gx-checks">
          <label><input type="checkbox" id="ge-ativo" ${it.ativo ? 'checked' : ''}> No cardápio</label>
          <label><input type="checkbox" id="ge-dest" ${it.destaque ? 'checked' : ''}> Destaque (Mais pedidos)</label>
        </div>
        <div class="gx-msg" id="ge-msg" role="status"></div>
        ${novo ? '' : '<button class="gx-btn del wide" id="ge-del" style="margin-top:18px">Excluir item</button>'}
      </div>
      <div class="gx-sheet-f"><button class="gx-btn sec" data-x>Cancelar</button><button class="gx-btn pri" id="ge-ok">Salvar</button></div></div>`;
    document.body.appendChild(ov);
    const $e = id => ov.querySelector('#' + id);
    const fechar = () => { ov.remove(); document.removeEventListener('keydown', esc_); };
    const esc_ = e => { if (e.key === 'Escape') fechar(); };
    document.addEventListener('keydown', esc_);
    ov.addEventListener('click', e => { if (e.target === ov || e.target.closest('[data-x]')) fechar(); });
    const mostrarFoto = url => { const t = $e('ge-ft'); t.textContent = url ? '' : emoji($e('ge-cat').value); if (url) { const im = new Image(); im.src = url; im.alt = ''; t.appendChild(im); } };
    if (it.foto || it.img) C.fotoItem(DB, it).then(u => { if (u && !fotoNova && !removerFoto) mostrarFoto(u); });
    const acaiVis = () => { const c = $e('ge-cat').value; $e('ge-acai-f').hidden = c !== 'acai'; };
    acaiVis();
    $e('ge-cat').addEventListener('change', () => { acaiVis(); if (!fotoNova && !it.foto && !it.img) mostrarFoto(''); });
    $e('ge-file').addEventListener('change', async e => {
      const f = e.target.files[0]; if (!f) return;
      $e('ge-msg').className = 'gx-msg'; $e('ge-msg').textContent = 'Preparando a foto…';
      try { fotoNova = await prepararFoto(f); removerFoto = false; mostrarFoto(fotoNova); $e('ge-rmf').hidden = false; $e('ge-msg').textContent = 'Foto pronta. Toque em Salvar.'; }
      catch (err) { $e('ge-msg').className = 'gx-msg err'; $e('ge-msg').textContent = 'Não foi possível usar essa imagem. Tente outra foto.'; }
      e.target.value = '';
    });
    $e('ge-rmf').onclick = () => { fotoNova = null; removerFoto = true; mostrarFoto(it.img || ''); $e('ge-rmf').hidden = true; };
    if ($e('ge-del')) $e('ge-del').onclick = async () => {
      if (!confirm('Excluir "' + it.nome + '" do catálogo? Isso não tem volta.')) return;
      try {
        await garantirCatalogo();
        await DB.ref('cardapio/itens/' + it.id).remove();
        await DB.ref('fotos/' + it.id).remove();
        C.esquecerFoto(it.id); avisar(it.nome + ' excluído'); fechar();
      } catch (err) { $e('ge-msg').className = 'gx-msg err'; $e('ge-msg').textContent = erroTexto(err); }
    };
    $e('ge-ok').onclick = async () => {
      const msg = $e('ge-msg'); msg.className = 'gx-msg err';
      const nome = $e('ge-nome').value.trim(), preco = num($e('ge-preco').value);
      if (!nome) { msg.textContent = 'Informe o nome.'; $e('ge-nome').focus(); return; }
      if (!Number.isFinite(preco) || preco <= 0) { msg.textContent = 'Informe um preço válido, por exemplo 24,90.'; $e('ge-preco').focus(); return; }
      const adic = [], ruins = [];
      $e('ge-adic').value.split('\n').map(l => l.trim()).filter(Boolean).forEach(l => {
        const m = l.match(/^(.+?)\s*[=:\-]\s*(?:R\$\s*)?([\d.,]+)\s*$/);
        const p = m ? num(m[2]) : NaN;
        if (m && Number.isFinite(p)) adic.push({ n: m[1].trim().slice(0, 40), p }); else ruins.push(l);
      });
      if (ruins.length) { msg.textContent = 'Adicional sem preço: "' + ruins[0] + '". Use o formato Nome = preço.'; $e('ge-adic').focus(); return; }
      const cat = $e('ge-cat').value;
      const final = {
        ...it, id: it.id || novoId(cat), cat, nome, preco,
        desc: $e('ge-desc').value.trim(),
        ingr: $e('ge-ingr').value.split(',').map(s => s.trim()).filter(Boolean),
        adicionais: adic,
        ativo: $e('ge-ativo').checked, destaque: $e('ge-dest').checked,
        ordem: it.ordem != null && it.cat === cat ? it.ordem : (Math.max(0, ...CAT.itens.map(i => i.ordem || 0)) + 1),
      };
      const sab = $e('ge-sab').value.split(',').map(s => s.trim()).filter(Boolean);
      if (sab.length) final.sabores = sab; else delete final.sabores;
      if (cat === 'acai') { final.isAcai = true; final.acompGratis = Math.max(0, parseInt($e('ge-acai').value, 10) || 0); } else { delete final.isAcai; delete final.acompGratis; }
      const ok = $e('ge-ok'); ok.disabled = true; ok.textContent = 'Salvando…';
      msg.className = 'gx-msg'; msg.textContent = '';
      try {
        if (fotoNova) { const t = Date.now(); await DB.ref('fotos/' + final.id).set({ d: fotoNova, t }); final.foto = t; C.esquecerFoto(final.id); }
        else if (removerFoto) { await DB.ref('fotos/' + final.id).remove(); final.foto = 0; C.esquecerFoto(final.id); }
        await salvarItem(final);
        avisar('✓ ' + final.nome + ' salvo'); fechar();
      } catch (err) { msg.className = 'gx-msg err'; msg.textContent = erroTexto(err); ok.disabled = false; ok.textContent = 'Salvar'; }
    };
    setTimeout(() => $e(novo ? 'ge-nome' : 'ge-preco').focus(), 60);
  }

  function avisar(t) { if (typeof showToast === 'function') showToast(t); }

  /* ───────────────────── DADOS DA LOJA ───────────────────── */
  /* WhatsApp, PIX e Instagram em /cardapio/loja: usados no cardápio do cliente, na mensagem
     do WhatsApp, no cupom impresso e nas artes de promoção. */
  const elId = id => document.getElementById(id);
  C.ouvirLoja(DB, l => {
    if (elId('loja-wpp')) elId('loja-wpp').textContent = l.whatsappTexto;
    if (elId('loja-pix')) elId('loja-pix').textContent = l.pix;
    if (elId('loja-pix-l')) elId('loja-pix-l').textContent = 'PIX (' + l.pixTipo + ')';
    if (elId('loja-insta')) elId('loja-insta').textContent = l.instagram;
    setTimeout(() => { try { gerar(); } catch (e) { /* promoções ainda carregando */ } }, 0);
  });
  if (elId('loja-editar')) elId('loja-editar').onclick = () => editarLoja();
  function editarLoja() {
    const L = C.LOJA;
    const ov = document.createElement('div');
    ov.className = 'gx gx-ov'; ov.style.padding = '0';
    ov.innerHTML = `<div class="gx-sheet" role="dialog" aria-modal="true" aria-labelledby="gl-t">
      <div class="gx-sheet-h"><h3 id="gl-t">Dados da loja</h3><button class="gx-x" data-x aria-label="Fechar">✕</button></div>
      <div class="gx-sheet-b">
        <p style="margin:0 0 12px;color:var(--gx-muted);font-size:14px">Aparecem no cardápio do cliente, na mensagem do WhatsApp, no cupom impresso e nas artes de promoção.</p>
        <label class="gx-f"><span>WhatsApp da loja</span><input class="gx-inp" id="gl-wpp" inputmode="tel" value="${esc(L.whatsappTexto)}" placeholder="(51) 99999-9999"><small>Com DDD. É para esse número que o cliente manda o pedido.</small></label>
        <div class="gx-2">
          <label class="gx-f"><span>Tipo da chave PIX</span><select class="gx-inp" id="gl-pixt">${C.PIX_TIPOS.map(t => `<option${t === L.pixTipo ? ' selected' : ''}>${t}</option>`).join('')}</select></label>
          <label class="gx-f"><span>Chave PIX</span><input class="gx-inp" id="gl-pix" value="${esc(L.pix)}" autocapitalize="off" spellcheck="false"></label>
        </div>
        <small style="display:block;color:var(--gx-muted);font-size:12.5px;margin-top:6px">Confira com cuidado: o cliente copia esta chave para pagar.</small>
        <label class="gx-f" style="margin-top:12px"><span>Instagram</span><input class="gx-inp" id="gl-insta" value="${esc(L.instagram)}" autocapitalize="off" spellcheck="false" placeholder="@seuperfil"></label>
        <div class="gx-msg" id="gl-msg" role="status"></div>
      </div>
      <div class="gx-sheet-f"><button class="gx-btn sec" data-x>Cancelar</button><button class="gx-btn pri" id="gl-ok">Salvar</button></div></div>`;
    document.body.appendChild(ov);
    const $l = id => ov.querySelector('#' + id);
    const fechar = () => { ov.remove(); document.removeEventListener('keydown', esc_); };
    const esc_ = e => { if (e.key === 'Escape') fechar(); };
    document.addEventListener('keydown', esc_);
    ov.addEventListener('click', e => { if (e.target === ov || e.target.closest('[data-x]')) fechar(); });
    $l('gl-ok').onclick = async () => {
      const msg = $l('gl-msg'); msg.className = 'gx-msg err';
      const fone = C.formatarFone($l('gl-wpp').value), pix = $l('gl-pix').value.trim(), tipo = $l('gl-pixt').value;
      const insta = $l('gl-insta').value.trim().replace(/^@*/, '').replace(/\s+/g, '');
      if (!fone) { msg.textContent = 'WhatsApp inválido. Use DDD + número, por exemplo (51) 99999-9999.'; $l('gl-wpp').focus(); return; }
      if (!pix) { msg.textContent = 'Informe a chave PIX.'; $l('gl-pix').focus(); return; }
      const dig = pix.replace(/\D/g, '');
      if (tipo === 'CNPJ' && dig.length !== 14) { msg.textContent = 'CNPJ precisa ter 14 números.'; $l('gl-pix').focus(); return; }
      if (tipo === 'CPF' && dig.length !== 11) { msg.textContent = 'CPF precisa ter 11 números.'; $l('gl-pix').focus(); return; }
      if (tipo === 'Telefone' && dig.length < 10) { msg.textContent = 'Telefone da chave PIX precisa ter DDD + número.'; $l('gl-pix').focus(); return; }
      if (tipo === 'E-mail' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(pix)) { msg.textContent = 'E-mail da chave PIX inválido.'; $l('gl-pix').focus(); return; }
      if (!insta) { msg.textContent = 'Informe o Instagram.'; $l('gl-insta').focus(); return; }
      const ok = $l('gl-ok'); ok.disabled = true; ok.textContent = 'Salvando…'; msg.className = 'gx-msg'; msg.textContent = '';
      try {
        await DB.ref('cardapio/loja').set({ whatsappTexto: fone, pix, pixTipo: tipo, instagram: '@' + insta, atualizadoEm: firebase.database.ServerValue.TIMESTAMP });
        avisar('✓ Dados da loja salvos'); fechar();
      } catch (err) { msg.className = 'gx-msg err'; msg.textContent = erroTexto(err); ok.disabled = false; ok.textContent = 'Salvar'; }
    };
    setTimeout(() => $l('gl-wpp').focus(), 60);
  }

  /* ───────────────────── PROMOÇÕES ───────────────────── */
  const pr = document.getElementById('gx-promocoes');
  const FORMATOS = { story: { w: 1080, h: 1920, nome: 'Status / Story', sub: '9:16' }, feed: { w: 1080, h: 1350, nome: 'Feed', sub: '4:5' }, quad: { w: 1080, h: 1080, nome: 'Quadrado', sub: '1:1' } };
  const st = { formato: 'story', titulo: 'PROMOÇÃO DO DIA', chamada: 'Só hoje!', tamFoto: 'grande', mostrarDesc: true, linhas: [{ id: '', preco: '', foto: null, desc: '' }],
    tipo: 'item', combo: { ids: ['', ''], preco: '', desc: '' } };
  const TIT_PADRAO = { item: 'PROMOÇÃO DO DIA', combo: 'COMBO DO DIA' };
  /* Fundos da arte. Cada um traz as cores de texto, preço e destaques que combinam com ele. */
  const TEMAS = {
    noite:  { nome: 'Noite', base: '#111316', g1: '#e5561a66', g2: '#23a99f55', risca: '#ffffff', txt: '#ffffff', sub: '#c9c3ba', risc: '#a59e93', preco: '#ffbe1a', dest: '#e5561a', destTxt: '#ffffff', data: '#5fd0c6', cham: '#23a99f', chamTxt: '#ffffff', linha: '#ffffff10', selo: '#ffbe1a', seloTxt: '#111316' },
    fogo:   { nome: 'Fogo', base: '#d9480f', g1: '#ffbe1a99', g2: '#7a1a0699', risca: '#ffffff', txt: '#ffffff', sub: '#ffe6d6', risc: '#ffd0b8', preco: '#ffe14d', dest: '#1a1310', destTxt: '#ffffff', data: '#fff3c4', cham: '#ffffff', chamTxt: '#c2410c', linha: '#00000020', selo: '#ffe14d', seloTxt: '#1a1310' },
    mar:    { nome: 'Verde-água', base: '#0d3634', g1: '#23a99f99', g2: '#e5561a44', risca: '#ffffff', txt: '#ffffff', sub: '#cfe6e2', risc: '#9cc5bf', preco: '#ffbe1a', dest: '#e5561a', destTxt: '#ffffff', data: '#8ee3da', cham: '#ffbe1a', chamTxt: '#111316', linha: '#ffffff12', selo: '#ffbe1a', seloTxt: '#111316' },
    creme:  { nome: 'Claro', base: '#f6efe4', g1: '#e5561a40', g2: '#23a99f40', risca: '#000000', txt: '#1d1b18', sub: '#5d554b', risc: '#8d8478', preco: '#d9480f', dest: '#e5561a', destTxt: '#ffffff', data: '#1f7a73', cham: '#205653', chamTxt: '#ffffff', linha: '#0000000c', selo: '#ffbe1a', seloTxt: '#111316' },
    brasa:  { nome: 'Brasa', base: '#5c0d0d', g1: '#e5561a99', g2: '#000000aa', risca: '#ffffff', txt: '#ffffff', sub: '#f3d3cf', risc: '#e0a9a3', preco: '#ffd23f', dest: '#ffd23f', destTxt: '#3a0808', data: '#ffd9a8', cham: '#ffffff', chamTxt: '#7a1111', linha: '#ffffff12', selo: '#ffd23f', seloTxt: '#3a0808' },
    acai:   { nome: 'Açaí', base: '#24103a', g1: '#9b5de5aa', g2: '#e5561a44', risca: '#ffffff', txt: '#ffffff', sub: '#e2d4f3', risc: '#b9a6d1', preco: '#ffbe1a', dest: '#e5561a', destTxt: '#ffffff', data: '#d3b6ff', cham: '#9b5de5', chamTxt: '#ffffff', linha: '#ffffff10', selo: '#ffbe1a', seloTxt: '#111316' },
  };
  const ORDEM_TEMAS = ['noite', 'fogo', 'mar', 'creme', 'brasa', 'acai'];
  st.fundo = localStorage.getItem('pb_promo_fundo') || 'auto';
  if (st.fundo !== 'auto' && !TEMAS[st.fundo]) st.fundo = 'auto';
  /* Automático: um fundo para cada dia da semana, no horário de Brasília. */
  const SEMANA = ['noite', 'fogo', 'mar', 'creme', 'acai', 'brasa', 'fogo']; // domingo a sábado
  const temaDoDia = () => SEMANA[['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: 'America/Sao_Paulo' }).format(new Date()))] || 'noite';
  const temaAtual = () => TEMAS[st.fundo === 'auto' ? temaDoDia() : st.fundo];
  let T = temaAtual();
  const TAM_FOTO = { normal: 'Normal', grande: 'Grande', max: 'Máxima' };
  const descAuto = it => { if (!it) return ''; const t = it.ingr.length ? it.ingr.join(', ') : (it.desc || ''); return t ? t.charAt(0).toUpperCase() + t.slice(1) : ''; };
  pr.innerHTML = `<div class="gx-wrap">
    <div class="gx-h"><h2>Promoções do dia</h2><p>Escolha o item, digite o preço da promoção e baixe a imagem pronta para o WhatsApp ou o Instagram.</p></div>
    <div class="gx-promo">
      <div class="gx-panel">
        <div class="gx-seg" id="gp-tipo" style="margin-bottom:14px"><button data-tipo="item" aria-pressed="true">Item com preço<small>1 a 4 itens</small></button><button data-tipo="combo" aria-pressed="false">Combo<small>lanche + bebida = 1 preço</small></button></div>
        <h4 id="gp-h1">1. Item e preço</h4><div id="gp-linhas"></div>
        <button class="gx-btn sec wide" id="gp-mais" style="margin-top:10px">＋ Outro item na mesma imagem</button>
        <div id="gp-combo" hidden></div>
        <h4 style="margin-top:18px">2. Textos</h4>
        <label class="gx-f"><span>Título</span><input class="gx-inp" id="gp-tit" maxlength="28" value="${esc(st.titulo)}"></label>
        <label class="gx-f"><span>Chamada (opcional)</span><input class="gx-inp" id="gp-cham" maxlength="40" value="${esc(st.chamada)}" placeholder="Ex.: Só hoje! · Até as 22h"></label>
        <h4 style="margin-top:18px">3. Foto e descrição</h4>
        <div class="gx-f"><span>Tamanho da foto</span><div class="gx-seg" id="gp-tam">${Object.entries(TAM_FOTO).map(([k, n]) => `<button data-t="${k}" aria-pressed="${k === st.tamFoto}">${n}</button>`).join('')}</div></div>
        <label class="gx-chk"><input type="checkbox" id="gp-desc" ${st.mostrarDesc ? 'checked' : ''}> Mostrar o que vai no lanche (letra pequena)</label>
        <h4 style="margin-top:18px">4. Fundo</h4>
        <div class="gx-fundos" id="gp-fundo">
          <button data-fundo="auto" aria-pressed="${st.fundo === 'auto'}"><i style="background:conic-gradient(${ORDEM_TEMAS.map(k => TEMAS[k].base).join(',')})"></i>Automático<small>hoje: ${TEMAS[temaDoDia()].nome}</small></button>
          ${ORDEM_TEMAS.map(k => `<button data-fundo="${k}" aria-pressed="${st.fundo === k}"><i style="background:radial-gradient(circle at 80% 20%,${TEMAS[k].g1},transparent 70%),${TEMAS[k].base}"><b style="background:${TEMAS[k].dest}"></b><b style="background:${TEMAS[k].preco}"></b></i>${TEMAS[k].nome}</button>`).join('')}
        </div>
        <h4 style="margin-top:18px">5. Formato</h4>
        <div class="gx-seg" id="gp-fmt">${Object.entries(FORMATOS).map(([k, f]) => `<button data-f="${k}" aria-pressed="${k === st.formato}">${f.nome}<small>${f.sub}</small></button>`).join('')}</div>
      </div>
      <div class="gx-preview"><canvas id="gp-cv" width="1080" height="1920" aria-label="Prévia da imagem da promoção"></canvas>
        <div class="gx-acts"><button class="gx-btn pri" id="gp-share">Compartilhar</button><button class="gx-btn sec" id="gp-baixar">⬇️ Baixar imagem</button></div>
        <div class="gx-msg" id="gp-msg" role="status"></div></div>
    </div></div>`;
  const $p = id => pr.querySelector('#' + id);

  function opcoesItens(sel) {
    return '<option value="">Escolha um item…</option>' + C.CATEGORIAS.map(c => {
      const its = CAT.itens.filter(i => i.cat === c.id);
      return its.length ? `<optgroup label="${c.emoji} ${esc(c.nome)}">${its.map(i => `<option value="${esc(i.id)}"${i.id === sel ? ' selected' : ''}>${esc(i.nome)} · ${brl(i.preco)}</option>`).join('')}</optgroup>` : '';
    }).join('');
  }
  const comboItens = () => st.combo.ids.map(id => CAT.item(id)).filter(Boolean);
  const comboSoma = () => Math.round(comboItens().reduce((s, i) => s + i.preco, 0) * 100) / 100;
  function desenharCombo() {
    const cb = st.combo, soma = comboSoma(), pp = num(cb.preco);
    const rot = ['Lanche', 'Bebida', 'Mais um (opcional)'];
    $p('gp-combo').innerHTML = cb.ids.map((id, k) => `<div class="gx-pitem" data-ck="${k}">
        <div class="gx-pitem-h"><span>${rot[k] || 'Item ' + (k + 1)}</span>${k >= 2 ? `<button data-crm="${k}">Remover</button>` : ''}</div>
        <label class="gx-f" style="margin-top:6px"><select class="gx-inp" data-cid="${k}">${opcoesItens(id)}</select></label></div>`).join('') +
      (cb.ids.length < 3 ? '<button class="gx-btn sec wide" id="gp-cmais" style="margin:0 0 12px">＋ Mais um item no combo (ex.: fritas)</button>' : '') +
      `<label class="gx-f"><span>Preço do combo</span><input class="gx-inp" id="gp-cpreco" inputmode="decimal" value="${esc(cb.preco)}" placeholder="${soma ? String(soma).replace('.', ',') : '0,00'}"></label>
      <small style="display:block;color:var(--gx-muted);font-size:12.5px;margin-top:6px">${soma ? 'Separados custam ' + brl(soma) + '. ' + (Number.isFinite(pp) && pp > 0 && pp < soma ? 'Aparece “de ' + brl(soma) + ' por ' + brl(pp) + '” (economia de ' + brl(soma - pp) + ').' : 'Digite um preço menor que a soma para aparecer a economia.') : 'Escolha o lanche e a bebida.'}</small>
      <label class="gx-f" style="margin-top:8px"${st.mostrarDesc ? '' : ' hidden'}><span>O que vai no lanche</span><textarea class="gx-inp" id="gp-cdesc" rows="2" maxlength="120" placeholder="${esc(descAuto(comboItens()[0]) || 'Ex.: pão, hambúrguer, cheddar')}">${esc(cb.desc)}</textarea></label>`;
  }
  function desenharLinhas() {
    if (!CAT) return;
    const combo = st.tipo === 'combo';
    $p('gp-linhas').hidden = combo; $p('gp-combo').hidden = !combo;
    $p('gp-h1').textContent = combo ? '1. Itens do combo e preço' : '1. Item e preço';
    if (combo) { $p('gp-mais').hidden = true; desenharCombo(); return; }
    if (!st.iniciado && CAT.destaques.length) { st.iniciado = true; if (!st.linhas[0].id) st.linhas[0].id = CAT.destaques[0].id; }
    $p('gp-linhas').innerHTML = st.linhas.map((l, k) => {
      const it = CAT.item(l.id);
      return `<div class="gx-pitem" data-k="${k}">
        <div class="gx-pitem-h"><span>Item ${k + 1}</span>${st.linhas.length > 1 ? `<button data-rm="${k}">Remover</button>` : ''}</div>
        <label class="gx-f" style="margin-top:6px"><span class="sr-only" hidden>Item</span><select class="gx-inp" data-campo="id">${opcoesItens(l.id)}</select></label>
        <div class="gx-2">
          <label class="gx-f"><span>Preço da promoção</span><input class="gx-inp" data-campo="preco" inputmode="decimal" value="${esc(l.preco)}" placeholder="${it ? String(it.preco).replace('.', ',') : '0,00'}"></label>
          <label class="gx-f"><span>Foto (opcional)</span><span class="gx-btn sec gx-file" style="width:100%;font-size:14px">${l.foto ? '✓ Foto do dia' : '📷 Usar outra'}<input type="file" accept="image/*" data-campo="foto"></span></label>
        </div>
        <label class="gx-f" style="margin-top:8px"${st.mostrarDesc ? '' : ' hidden'}><span>O que vai no lanche</span><textarea class="gx-inp" data-campo="desc" rows="2" maxlength="120" placeholder="${esc(descAuto(it) || 'Ex.: pão brioche, hambúrguer 150 g, cheddar')}">${esc(l.desc || '')}</textarea></label>
        <small style="display:block;color:var(--gx-muted);font-size:12.5px;margin-top:6px">${it ? (Number.isFinite(num(l.preco)) && num(l.preco) < it.preco ? 'Aparece “de ' + brl(it.preco) + ' por ' + brl(num(l.preco)) + '”.' : 'Sem preço menor, aparece só o preço normal.') : ''} ${l.foto ? '<a href="#" data-limpafoto="' + k + '">Voltar à foto do catálogo</a>' : ''}</small>
      </div>`;
    }).join('');
    $p('gp-mais').hidden = st.linhas.length >= 4;
  }
  ouvintes.push(() => { desenharLinhas(); gerar(); });
  $p('gp-linhas').addEventListener('change', async e => {
    const box = e.target.closest('[data-k]'); if (!box) return;
    const l = st.linhas[+box.dataset.k], campo = e.target.dataset.campo;
    if (campo === 'id') { l.id = e.target.value; l.preco = ''; l.desc = ''; }
    if (campo === 'desc') return;
    if (campo === 'foto' && e.target.files[0]) { try { l.foto = await prepararFoto(e.target.files[0], 900, 0.9); } catch (err) { $p('gp-msg').textContent = 'Não foi possível usar essa imagem.'; } }
    desenharLinhas(); gerar();
  });
  $p('gp-linhas').addEventListener('input', e => {
    const campo = e.target.dataset.campo; if (campo !== 'preco' && campo !== 'desc') return;
    st.linhas[+e.target.closest('[data-k]').dataset.k][campo] = e.target.value; gerarDepois();
  });
  $p('gp-linhas').addEventListener('focusout', e => { if (e.target.dataset.campo === 'preco') desenharLinhas(); });
  $p('gp-linhas').addEventListener('click', e => {
    const rm = e.target.closest('[data-rm]'); if (rm) { st.linhas.splice(+rm.dataset.rm, 1); desenharLinhas(); gerar(); }
    const lf = e.target.closest('[data-limpafoto]'); if (lf) { e.preventDefault(); st.linhas[+lf.dataset.limpafoto].foto = null; desenharLinhas(); gerar(); }
  });
  $p('gp-mais').onclick = () => { st.linhas.push({ id: '', preco: '', foto: null, desc: '' }); desenharLinhas(); };
  $p('gp-tipo').addEventListener('click', e => {
    const b = e.target.closest('[data-tipo]'); if (!b || b.dataset.tipo === st.tipo) return;
    if (st.titulo.trim().toUpperCase() === TIT_PADRAO[st.tipo]) { st.titulo = TIT_PADRAO[b.dataset.tipo]; $p('gp-tit').value = st.titulo; }
    st.tipo = b.dataset.tipo;
    if (st.tipo === 'combo' && !st.combo.ids[0]) {
      const lanche = CAT.ativos.find(i => i.destaque && i.cat !== 'bebidas') || CAT.ativos.find(i => i.cat !== 'bebidas');
      const bebs = CAT.ativos.filter(i => i.cat === 'bebidas'), refri = /coca|pepsi|guaran|fruki|refri|soda|fanta|sprite/i;
      const beb = bebs.find(i => refri.test(i.nome) && /lata/i.test(i.nome)) || bebs.find(i => refri.test(i.nome)) || bebs[0];
      st.combo.ids = [lanche ? lanche.id : '', beb ? beb.id : ''];
    }
    $p('gp-tipo').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b));
    desenharLinhas(); gerar();
  });
  $p('gp-combo').addEventListener('change', e => {
    const k = e.target.dataset.cid; if (k == null) return;
    st.combo.ids[+k] = e.target.value; st.combo.desc = ''; desenharLinhas(); gerar();
  });
  $p('gp-combo').addEventListener('input', e => {
    if (e.target.id === 'gp-cpreco') { st.combo.preco = e.target.value; gerarDepois(); }
    if (e.target.id === 'gp-cdesc') { st.combo.desc = e.target.value; gerarDepois(); }
  });
  $p('gp-combo').addEventListener('focusout', e => { if (e.target.id === 'gp-cpreco') desenharLinhas(); });
  $p('gp-combo').addEventListener('click', e => {
    if (e.target.closest('#gp-cmais')) { st.combo.ids.push(''); desenharLinhas(); return; }
    const rm = e.target.closest('[data-crm]'); if (rm) { st.combo.ids.splice(+rm.dataset.crm, 1); desenharLinhas(); gerar(); }
  });
  $p('gp-tit').addEventListener('input', e => { st.titulo = e.target.value; gerarDepois(); });
  $p('gp-cham').addEventListener('input', e => { st.chamada = e.target.value; gerarDepois(); });
  $p('gp-tam').addEventListener('click', e => { const b = e.target.closest('[data-t]'); if (!b) return; st.tamFoto = b.dataset.t; $p('gp-tam').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); gerar(); });
  $p('gp-desc').addEventListener('change', e => { st.mostrarDesc = e.target.checked; desenharLinhas(); gerar(); });
  $p('gp-fundo').addEventListener('click', e => {
    const b = e.target.closest('[data-fundo]'); if (!b) return;
    st.fundo = b.dataset.fundo; try { localStorage.setItem('pb_promo_fundo', st.fundo); } catch (err) { /* sem espaço */ }
    $p('gp-fundo').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); gerar();
  });
  $p('gp-fmt').addEventListener('click', e => { const b = e.target.closest('[data-f]'); if (!b) return; st.formato = b.dataset.f; $p('gp-fmt').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); gerar(); });

  /* ── desenho da arte ── */
  const carregar = src => new Promise(ok => { if (!src) return ok(null); const im = new Image(); im.onload = () => ok(im); im.onerror = () => ok(null); im.src = src; });
  const logoP = carregar('./pointbreak-logo.png');
  const fontesP = document.fonts ? Promise.all(['italic 900 100px Archivo', '800 60px Archivo', '600 40px Archivo'].map(f => document.fonts.load(f).catch(() => 0))) : Promise.resolve();
  const F = (peso, px, it = false) => `${it ? 'italic ' : ''}${peso} ${px}px Archivo, "Arial Black", system-ui, sans-serif`;
  function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  function caber(g, txt, peso, max, larg, it) { let px = max; do { g.font = F(peso, px, it); if (g.measureText(txt).width <= larg) break; px -= 4; } while (px > 24); return px; }
  function quebrar(g, txt, larg, maxL) {
    const pal = String(txt).split(/\s+/).filter(Boolean), out = []; let lin = '';
    pal.forEach(p => { const t = lin ? lin + ' ' + p : p; if (g.measureText(t).width > larg && lin) { out.push(lin); lin = p; } else lin = t; });
    if (lin) out.push(lin);
    if (out.length > maxL) { out.length = maxL; out[maxL - 1] = out[maxL - 1].replace(/\s*\S*$/, '') + '…'; }
    return out;
  }
  function fundo(g, W, H) {
    g.fillStyle = T.base; g.fillRect(0, 0, W, H);
    let r = g.createRadialGradient(W * 0.85, H * 0.18, 0, W * 0.85, H * 0.18, W * 0.9);
    r.addColorStop(0, T.g1); r.addColorStop(1, T.g1.slice(0, 7) + '00'); g.fillStyle = r; g.fillRect(0, 0, W, H);
    r = g.createRadialGradient(W * 0.05, H * 0.95, 0, W * 0.05, H * 0.95, W * 0.8);
    r.addColorStop(0, T.g2); r.addColorStop(1, T.g2.slice(0, 7) + '00'); g.fillStyle = r; g.fillRect(0, 0, W, H);
    g.save(); g.globalAlpha = 0.05; g.strokeStyle = T.risca; g.lineWidth = 2;
    for (let x = -H; x < W; x += 46) { g.beginPath(); g.moveTo(x, H); g.lineTo(x + H, 0); g.stroke(); }
    g.restore();
  }
  function quadroFoto(g, img, cat, x, y, w, h, raio) {
    g.save(); rr(g, x, y, w, h, raio); g.clip();
    if (img) { const s = Math.max(w / img.width, h / img.height); g.drawImage(img, x + (w - img.width * s) / 2, y + (h - img.height * s) / 2, img.width * s, img.height * s); }
    else {
      const gr = g.createLinearGradient(x, y, x + w, y + h); gr.addColorStop(0, '#2a2d32'); gr.addColorStop(1, '#0b0c0e'); g.fillStyle = gr; g.fillRect(x, y, w, h);
      const r = g.createRadialGradient(x + w * 0.7, y + h * 0.3, 0, x + w * 0.7, y + h * 0.3, w * 0.7); r.addColorStop(0, '#e5561a77'); r.addColorStop(1, '#e5561a00'); g.fillStyle = r; g.fillRect(x, y, w, h);
      g.font = `${Math.round(Math.min(w, h) * 0.5)}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(emoji(cat), x + w / 2, y + h / 2 + h * 0.03);
    }
    g.restore();
    g.save(); rr(g, x, y, w, h, raio); g.lineWidth = Math.max(6, w * 0.012); g.strokeStyle = T.dest; g.stroke(); g.restore();
  }
  function preco(g, v, x, y, px, cor, alinhar = 'left') {
    const [i, c] = (Number(v) || 0).toFixed(2).split('.');
    g.textBaseline = 'alphabetic';
    const fR = F(900, px * 0.36, true), fI = F(900, px, true), fC = F(900, px * 0.42, true);
    g.font = fR; const wR = g.measureText('R$ ').width; g.font = fI; const wI = g.measureText(i).width; g.font = fC; const wC = g.measureText(',' + c).width;
    let x0 = alinhar === 'center' ? x - (wR + wI + wC) / 2 : alinhar === 'right' ? x - (wR + wI + wC) : x;
    g.fillStyle = cor; g.textAlign = 'left';
    g.font = fR; g.fillText('R$ ', x0, y - px * 0.5); g.font = fI; g.fillText(i, x0 + wR, y); g.font = fC; g.fillText(',' + c, x0 + wR + wI, y - px * 0.5);
    return wR + wI + wC;
  }
  function riscado(g, txt, x, y, px, alinhar) {
    g.font = F(700, px); g.fillStyle = T.risc; g.textAlign = alinhar; g.textBaseline = 'alphabetic'; g.fillText(txt, x, y);
    const w = g.measureText(txt).width, x0 = alinhar === 'center' ? x - w / 2 : alinhar === 'right' ? x - w : x;
    g.strokeStyle = T.dest; g.lineWidth = px * 0.1; g.beginPath(); g.moveTo(x0 - 4, y - px * 0.32); g.lineTo(x0 + w + 4, y - px * 0.32); g.stroke();
  }
  function dataHoje() {
    const d = new Date();
    const s = d.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit', timeZone: 'America/Sao_Paulo' });
    return s.toUpperCase();
  }

  let gerando = 0, tm;
  function gerarDepois() { clearTimeout(tm); tm = setTimeout(gerar, 180); }
  async function gerar() {
    if (!CAT) return;
    const vez = ++gerando;
    const fm = FORMATOS[st.formato], W = fm.w, H = fm.h, M = 64;
    T = temaAtual();
    const combo = st.tipo === 'combo';
    const linhas = combo ? comboItens().map(item => ({ item, foto: null })) : st.linhas.map(l => ({ ...l, item: CAT.item(l.id) })).filter(l => l.item);
    const fotos = await Promise.all(linhas.map(l => l.foto ? carregar(l.foto) : C.fotoItem(DB, l.item).then(carregar)));
    const [logo] = await Promise.all([logoP, fontesP]);
    if (vez !== gerando) return;
    const cv = $p('gp-cv'); cv.width = W; cv.height = H;
    const g = cv.getContext('2d');
    fundo(g, W, H);

    // topo: logo + título + data
    const L = st.formato === 'quad' ? 150 : 190;
    if (logo) { g.save(); g.beginPath(); g.arc(M + L / 2, M + L / 2, L / 2, 0, Math.PI * 2); g.clip(); g.drawImage(logo, M, M, L, L); g.restore(); }
    const tx = M + L + 34, tw = W - tx - M;
    const titulo = (st.titulo || 'PROMOÇÃO').toUpperCase();
    const tpx = caber(g, titulo, 900, st.formato === 'quad' ? 66 : 78, tw - 44, true);
    g.font = F(900, tpx, true); const tW = Math.min(tw, g.measureText(titulo).width + 44);
    const ty = M + L / 2 - tpx * 0.55;
    g.fillStyle = T.dest; rr(g, tx, ty - tpx * 0.62, tW, tpx * 1.3, 16); g.fill();
    g.fillStyle = T.destTxt; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(titulo, tx + 22, ty + 2);
    g.font = F(800, 34); g.fillStyle = T.data; g.textBaseline = 'alphabetic'; g.fillText(dataHoje(), tx + 4, ty + tpx * 0.68 + 44);

    const rodH = 132, topo = M + L + 44, base = H - rodH - 36;
    if (!linhas.length) {
      g.font = F(800, 44); g.fillStyle = T.risc; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('Escolha um item ao lado', W / 2, (topo + base) / 2);
    } else if (combo) {
      desenharCombo_(g, linhas, fotos, W, H, M, topo, base);
    } else if (linhas.length === 1) {
      const l = linhas[0], it = l.item, pp = num(l.preco), promo = Number.isFinite(pp) && pp > 0 ? pp : it.preco, temDe = promo < it.preco;
      const quad = st.formato === 'quad', tam = st.tamFoto;
      const escala = tam === 'max' ? 0.72 : tam === 'grande' ? 0.85 : 1;
      const nome = it.nome.toUpperCase();
      const npx = caber(g, nome, 900, Math.round((quad ? 92 : 112) * escala), W - M * 2, true);
      const dpx = quad ? 26 : 30;
      const descTxt = st.mostrarDesc ? (String(l.desc || '').trim() || descAuto(it)) : '';
      g.font = F(600, dpx); const dLin = descTxt ? quebrar(g, descTxt, W - M * 2 - 40, quad ? 1 : st.formato === 'feed' ? 2 : 3) : [];
      const ppx = Math.round((quad ? 150 : 190) * escala);
      const txtH = (st.chamada ? 64 : 0) + npx * 0.95 + dLin.length * (dpx + 10) + (temDe ? 70 : 20) + ppx * 0.95 + 24;
      const fTopo = tam === 'max' ? topo - 16 : topo, fh = Math.max(200, base - fTopo - 28 - txtH);
      let fw, fx, raio = 44;
      if (tam === 'max') { fw = W; fx = 0; raio = 0; }
      else if (tam === 'grande') { fw = W - M * 2; fx = M; }
      else { fw = Math.min(W - M * 2 - 140, fh * (st.formato === 'story' ? 0.95 : 1.15)); fx = (W - fw) / 2; }
      if (raio) quadroFoto(g, fotos[0], it.cat, fx, fTopo, fw, fh, raio);
      else {
        quadroFoto(g, fotos[0], it.cat, fx - 20, fTopo, fw + 40, fh, 1);
        const sombra = g.createLinearGradient(0, fTopo + fh - 120, 0, fTopo + fh); sombra.addColorStop(0, T.base + '00'); sombra.addColorStop(1, T.base + 'cc');
        g.fillStyle = sombra; g.fillRect(0, fTopo + fh - 120, W, 120);
        g.fillStyle = T.dest; g.fillRect(0, fTopo + fh - 8, W, 8);
      }
      let y = fTopo + fh + 28;
      if (st.chamada) {
        g.font = F(900, 36, true); const cw = g.measureText(st.chamada.toUpperCase()).width + 48;
        g.fillStyle = T.cham; rr(g, (W - cw) / 2, y - 26, cw, 62, 31); g.fill();
        g.fillStyle = T.chamTxt; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(st.chamada.toUpperCase(), W / 2, y + 6);
        y += 64;
      }
      g.font = F(900, npx, true); g.fillStyle = T.txt; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
      y += npx * 0.95; g.fillText(nome, W / 2, y);
      if (dLin.length) { g.font = F(600, dpx); g.fillStyle = T.sub; dLin.forEach(t => { y += dpx + 10; g.fillText(t, W / 2, y); }); }
      if (temDe) { y += 60; riscado(g, 'DE ' + brl(it.preco), W / 2, y, 40, 'center'); }
      const yPreco = Math.min(base, y + (temDe ? 10 : 20) + ppx * 0.95);
      preco(g, promo, W / 2, yPreco,  ppx, T.preco, 'center');
    } else {
      // vários itens: uma faixa por item
      if (st.chamada) {
        g.font = F(900, 34, true); const cw = g.measureText(st.chamada.toUpperCase()).width + 44;
        g.fillStyle = T.cham; rr(g, M, topo - 8, cw, 58, 29); g.fill();
        g.fillStyle = T.chamTxt; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(st.chamada.toUpperCase(), M + 22, topo + 22);
      }
      const y0 = topo + (st.chamada ? 74 : 0), gap = 22, n = linhas.length;
      const rmax = (st.formato === 'story' ? 330 : 260) * (st.tamFoto === 'max' ? 1.6 : st.tamFoto === 'grande' ? 1.3 : 1);
      const rh = Math.min(rmax, (base - y0 - gap * (n - 1)) / n);
      linhas.forEach((l, k) => {
        const it = l.item, y = y0 + k * (rh + gap), pp = num(l.preco), promo = Number.isFinite(pp) && pp > 0 ? pp : it.preco, temDe = promo < it.preco;
        g.fillStyle = T.linha; rr(g, M, y, W - M * 2, rh, 28); g.fill();
        const fs = rh - 28, fwl = st.tamFoto === 'max' ? (W - M * 2) * 0.52 : st.tamFoto === 'grande' ? Math.max(fs, (W - M * 2) * 0.42) : fs;
        quadroFoto(g, fotos[k], it.cat, M + 14, y + 14, fwl, fs, 22);
        const x = M + 14 + fwl + 30, larg = W - M - 30 - x;
        const npx = caber(g, it.nome.toUpperCase(), 900, Math.min(64, rh * 0.24), larg, true);
        g.font = F(900, npx, true); g.fillStyle = T.txt; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
        g.fillText(it.nome.toUpperCase(), x, y + 24 + npx);
        const ppx = Math.min(110, rh * 0.38);
        let yt = y + 24 + npx;
        const dTxt = st.mostrarDesc ? (String(l.desc || '').trim() || descAuto(it)) : '';
        const espaco = rh - 24 - npx - Math.min(110, rh * 0.38) - 26 - (temDe ? Math.min(34, rh * 0.12) + 14 : 0);
        if (dTxt && espaco >= 34) {
          const dpx = Math.round(Math.min(28, rh * 0.09)); g.font = F(600, dpx); g.fillStyle = T.sub;
          quebrar(g, dTxt, larg, Math.max(1, Math.min(3, Math.floor(espaco / (dpx + 8))))).forEach(t => { yt += dpx + 8; g.fillText(t, x, yt); });
        }
        if (temDe) riscado(g, 'DE ' + brl(it.preco), x, yt + Math.min(34, rh * 0.12) + 10, Math.min(34, rh * 0.12), 'left');
        preco(g, promo, x, y + rh - 26,  ppx, T.preco, 'left');
      });
    }

    // rodapé
    g.fillStyle = T.dest; g.fillRect(0, H - rodH, W, rodH);
    g.fillStyle = T.destTxt; g.textAlign = 'center'; g.textBaseline = 'middle';
    const r1 = 'PEÇA PELO WHATSAPP ' + C.LOJA.whatsappTexto;
    g.font = F(900, caber(g, r1, 900, 44, W - M * 2, true), true); g.fillText(r1, W / 2, H - rodH + 50);
    g.font = F(700, 30); g.fillText(C.LOJA.instagram + '  ·  Retirada ou delivery', W / 2, H - rodH + 98);
  }

  /* Combo: fotos lado a lado com "+" entre elas, nomes, "de soma" riscado e o preço do combo. */
  function desenharCombo_(g, linhas, fotos, W, H, M, topo, base) {
    const quad = st.formato === 'quad', n = linhas.length, tam = st.tamFoto;
    const soma = comboSoma(), pp = num(st.combo.preco), promo = Number.isFinite(pp) && pp > 0 ? pp : soma, temDe = promo < soma;
    const nomes = linhas.map(l => l.item.nome.toUpperCase());
    const npx0 = quad ? 60 : 74;
    let npx = npx0, nLin;
    do { g.font = F(900, npx, true); nLin = quebrar(g, nomes.join(' + '), W - M * 2, 9); if (nLin.length <= 2) break; npx -= 6; } while (npx > 40);
    if (nLin.length > 3) { g.font = F(900, npx, true); nLin = quebrar(g, nomes.join(' + '), W - M * 2, 3); }
    const dpx = quad ? 26 : 30, lanche = linhas.find(l => l.item.cat !== 'bebidas') || linhas[0];
    const descTxt = st.mostrarDesc ? (String(st.combo.desc || '').trim() || descAuto(lanche.item)) : '';
    g.font = F(600, dpx); const dLin = descTxt ? quebrar(g, descTxt, W - M * 2 - 40, quad ? 1 : 2) : [];
    const ppx = quad ? 150 : 190;
    const txtH = 36 + (st.chamada ? 64 : 0) + nLin.length * npx * 1.02 + (dLin.length ? 8 : 0) + dLin.length * (dpx + 10) + (temDe ? 70 : 20) + ppx * 0.95;
    const area = Math.max(220, base - topo - 28 - txtH);
    // fotos: a primeira (lanche) maior; "+" laranja entre elas
    const gap = 70, larg = (tam === 'normal' ? W - M * 2 - 120 : W - M * 2);
    const pesos = linhas.map((l, k) => k === 0 ? 1.35 : 1), tot = pesos.reduce((a, b) => a + b, 0);
    const unid = (larg - gap * (n - 1)) / tot;
    // quadros quadrados, como as fotos: a foto aparece inteira, sem cortar as laterais
    const enc = Math.min(1, area / (pesos[0] * unid));
    const ws = pesos.map(p => p * unid * enc), hs = ws.slice();
    let fx = (W - (ws.reduce((a, b) => a + b, 0) + gap * (n - 1))) / 2;
    const fx0 = fx;
    const hMax = Math.max(...hs), fy0 = topo + Math.max(0, (base - topo - hMax - txtH) / 2);
    linhas.forEach((l, k) => {
      const fy = fy0 + (hMax - hs[k]) / 2;
      quadroFoto(g, fotos[k], l.item.cat, fx, fy, ws[k], hs[k], 36);
      if (k < n - 1) {
        const cx = fx + ws[k] + gap / 2, cy = fy0 + hMax / 2, r = 46;
        g.fillStyle = T.dest; g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill();
        g.lineWidth = 8; g.strokeStyle = T.base; g.stroke();
        g.fillStyle = T.destTxt; g.font = F(900, 70); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('+', cx, cy + 4);
      }
      fx += ws[k] + gap;
    });
    // selo "COMBO"
    g.font = F(900, 40, true); const sw = g.measureText('COMBO').width + 48;
    g.fillStyle = T.selo; rr(g, fx0 + 18, fy0 + 18, sw, 66, 18); g.fill();
    g.fillStyle = T.seloTxt; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('COMBO', fx0 + 18 + sw / 2, fy0 + 53);
    let y = fy0 + hMax + 36;
    if (st.chamada) {
      g.font = F(900, 36, true); const cw = g.measureText(st.chamada.toUpperCase()).width + 48;
      g.fillStyle = T.cham; rr(g, (W - cw) / 2, y - 26, cw, 62, 31); g.fill();
      g.fillStyle = T.chamTxt; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(st.chamada.toUpperCase(), W / 2, y + 6);
      y += 64;
    }
    g.font = F(900, npx, true); g.fillStyle = T.txt; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    nLin.forEach(t => { y += npx * 1.02; g.fillText(t, W / 2, y); });
    if (dLin.length) { y += 8; g.font = F(600, dpx); g.fillStyle = T.sub; dLin.forEach(t => { y += dpx + 10; g.fillText(t, W / 2, y); }); }
    if (temDe) { y += 60; riscado(g, 'DE ' + brl(soma), W / 2, y, 40, 'center'); }
    preco(g, promo, W / 2, Math.min(base, y + (temDe ? 10 : 20) + ppx * 0.95),  ppx, T.preco, 'center');
  }

  const nomeArquivo = () => (st.tipo === 'combo' ? 'combo' : 'promocao') + '-pointbreak-' + new Date().toISOString().slice(0, 10) + '.png';
  const blob = () => new Promise(ok => $p('gp-cv').toBlob(ok, 'image/png'));
  $p('gp-baixar').onclick = async () => {
    const b = await blob(); const a = document.createElement('a');
    a.href = URL.createObjectURL(b); a.download = nomeArquivo(); document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    $p('gp-msg').className = 'gx-msg ok'; $p('gp-msg').textContent = 'Imagem baixada. Ela fica na pasta de downloads ou na galeria.';
  };
  $p('gp-share').onclick = async () => {
    const f = new File([await blob()], nomeArquivo(), { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [f] })) {
      try { await navigator.share({ files: [f], title: 'Promoção Point Break' }); } catch (e) { /* cancelado */ }
    } else { $p('gp-baixar').click(); $p('gp-msg').textContent = 'Este aparelho não compartilha direto: a imagem foi baixada.'; }
  };
  desenharLinhas(); gerar();
  window.PB_GESTAO_PRONTO = true;
});
})();
