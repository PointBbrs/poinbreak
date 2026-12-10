(function () {
  'use strict';

  const tags = new Set(['DIV','SPAN','TABLE','TBODY','TR','TH','TD','B','STRONG','I','EM','BR','P']);
  const styles = ['display','justifyContent','fontFamily','fontSize','fontWeight','fontStyle',
    'color','backgroundColor','textAlign','whiteSpace','letterSpacing','margin','marginTop',
    'marginBottom','padding','paddingLeft','borderTop','borderBottom'];

  function receiptNode(node) {
    if (node.nodeType === 3) return document.createTextNode(node.textContent);
    if (node.nodeType !== 1 || !tags.has(node.tagName)) return null;
    const copy = document.createElement(node.tagName);
    for (const name of styles) if (node.style[name]) copy.style[name] = node.style[name];
    for (const child of node.childNodes) {
      const clean = receiptNode(child);
      if (clean) copy.appendChild(clean);
    }
    return copy;
  }

  function pdfComanda(texto, largura) {
    const width = largura * 72 / 25.4;
    const font = 9, spacing = 12, margin = 9;
    const lineLimit = Math.floor((width - margin * 2) / (font * .6));
    const lines = texto.normalize('NFC').replace(/\r/g, '').split('\n').flatMap(line => {
      const words = line.trim().replace(/[–—]/g, '-').replace(/[\u0100-\uFFFF]|\p{Extended_Pictographic}/gu, '').split(/\s+/);
      if (words.length === 1 && !words[0]) return [''];
      const rows = [];
      let current = '';
      for (let word of words) {
        if (current && current.length + word.length + 1 > lineLimit) {
          rows.push(current);
          current = '';
        }
        while (word.length > lineLimit) {
          rows.push(word.slice(0, lineLimit));
          word = word.slice(lineLimit);
        }
        current = current ? current + ' ' + word : word;
      }
      if (current) rows.push(current);
      return rows;
    });
    const items = lines.filter((line, index) => line || (index > 0 && lines[index - 1]));
    const objects = ['', '', '<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>'];
    const pages = [];
    for (let start = 0; start < Math.max(1,items.length); start += 62) {
      const page = items.slice(start,start + 62);
      const height = Math.max(95, page.length * spacing + margin * 2);
      const commands = ['BT', '/F1 '+font+' Tf', margin+' '+(height-margin-font)+' Td', spacing+' TL'];
      for (const line of page) {
        const hex = Array.from(line, c => (c.codePointAt(0) <= 255 ? c.codePointAt(0) : 63).toString(16).padStart(2,'0')).join('');
        commands.push('<'+hex+'> Tj', 'T*');
      }
      commands.push('ET');
      const stream = commands.join('\n') + '\n';
      const pageId = objects.length + 1, contentId = pageId + 1;
      pages.push(pageId+' 0 R');
      objects.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+width.toFixed(2)+' '+height+'] /Resources << /Font << /F1 3 0 R >> >> /Contents '+contentId+' 0 R >>');
      objects.push('<< /Length '+stream.length+' >>\nstream\n'+stream+'endstream');
    }
    objects[0] = '<< /Type /Catalog /Pages 2 0 R >>';
    objects[1] = '<< /Type /Pages /Count '+pages.length+' /Kids ['+pages.join(' ')+'] >>';
    let data = '%PDF-1.4\n';
    const offsets = ['0000000000 65535 f \n'];
    objects.forEach((obj,i) => {
      offsets.push(String(data.length).padStart(10,'0')+' 00000 n \n');
      data += (i+1)+' 0 obj\n'+obj+'\nendobj\n';
    });
    const xref = data.length;
    data += 'xref\n0 '+offsets.length+'\n'+offsets.join('')+'trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF';
    return new File([data],'Comanda_Point_Break.pdf',{type:'application/pdf'});
  }


  /* ── Térmica: cupom em texto ESC/POS (58 mm = 32 colunas, 80 mm = 48) ── */
  const semAcento = t => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[–—]/g, '-').replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/·/g, '-')
    .replace(/\p{Extended_Pictographic}|[‍️]/gu, '').replace(/[^\x20-\x7e]/g, '').replace(/\s+/g, ' ').trim();

  function quebrar(txt, cols) {
    const out = []; let lin = '';
    txt.split(' ').forEach(p => {
      while (p.length > cols) { if (lin) { out.push(lin); lin = ''; } out.push(p.slice(0, cols)); p = p.slice(cols); }
      const t = lin ? lin + ' ' + p : p;
      if (t.length > cols) { out.push(lin); lin = p; } else lin = t;
    });
    if (lin) out.push(lin);
    return out;
  }

  /* Lê o cupom já montado (HTML) e transforma em linhas de impressora. */
  function linhasCupom(root, cols) {
    const L = [];
    const sep = c => L.push({ t: c.repeat(cols) });
    function visitar(el, herdado) {
      if (el.nodeType === 3) { const t = semAcento(el.textContent); if (t) herdado.buf.push(t); return; }
      if (el.nodeType !== 1) return;
      const st = el.style, tag = el.tagName;
      const fmt = {
        center: herdado.center || st.textAlign === 'center',
        bold: herdado.bold || tag === 'B' || tag === 'STRONG' || /^(700|800|900|bold)$/.test(st.fontWeight),
        big: herdado.big || parseFloat(st.fontSize) >= 17,
      };
      if (tag === 'BR') { fechar(herdado); return; }
      const bloco = !/^(SPAN|B|STRONG|I|EM)$/.test(tag);
      if (/solid|dashed/.test(st.borderTop || '')) { fechar(herdado); sep(/dashed/.test(st.borderTop) ? '-' : '='); }
      if (tag === 'TR' || (st.display === 'flex' && el.children.length === 2)) {
        fechar(herdado);
        const [a, b] = Array.from(el.children).map(c => semAcento(c.textContent));
        const bold = fmt.bold || /^(700|800|900)$/.test(el.children[1].style.fontWeight) || !!el.children[1].querySelector('b');
        const big = parseFloat(el.children[1].style.fontSize) >= 17;
        const w = big ? Math.floor(cols / 2) : cols;
        if (a.length + b.length + 1 <= w) L.push({ t: a + ' '.repeat(w - a.length - b.length) + b, bold, big });
        else { quebrar(a, w).forEach(t => L.push({ t, bold })); quebrar(b, w).forEach(t => L.push({ t: t.padStart(w), bold, big })); }
        return;
      }
      const meu = bloco ? { ...fmt, buf: [] } : herdado;
      if (bloco) fechar(herdado);
      Array.from(el.childNodes).forEach(c => visitar(c, meu));
      if (bloco) fechar(meu);
    }
    function fechar(h) {
      if (!h.buf || !h.buf.length) return;
      const w = h.big ? Math.floor(cols / 2) : cols;
      quebrar(h.buf.join(' ').replace(/\s+/g, ' ').trim(), w).forEach(t => L.push({ t, center: h.center, bold: h.bold, big: h.big }));
      h.buf = [];
    }
    const raiz = { buf: [] };
    Array.from(root.childNodes).forEach(c => visitar(c, raiz));
    fechar(raiz);
    return L.filter((l, i) => l.t || (i && L[i - 1].t));
  }

  function escpos(linhas) {
    const b = [0x1b, 0x40, 0x1b, 0x74, 0x00];          // inicia; tabela de caracteres padrão
    linhas.forEach(l => {
      b.push(0x1b, 0x61, l.center ? 1 : 0, 0x1b, 0x45, l.bold ? 1 : 0, 0x1d, 0x21, l.big ? 0x11 : 0x00);
      for (const ch of l.t) b.push(ch.charCodeAt(0) & 0x7f);
      b.push(0x0a);
    });
    b.push(0x1b, 0x61, 0, 0x1b, 0x45, 0, 0x1d, 0x21, 0, 0x0a, 0x0a, 0x0a, 0x0a, 0x1d, 0x56, 0x42, 0x00); // avança e corta (se tiver guilhotina)
    return new Uint8Array(b);
  }

  /* Bluetooth direto (Chrome no Android, impressoras BLE). */
  const SERVICOS = ['000018f0-0000-1000-8000-00805f9b34fb', 'e7810a71-73ae-499d-8c15-faa9aef0c3f2',
    '49535343-fe7d-4ae5-8fa9-9fafd205e455', '0000ff00-0000-1000-8000-00805f9b34fb', '0000fee7-0000-1000-8000-00805f9b34fb',
    '0000ffe0-0000-1000-8000-00805f9b34fb', '0000ae30-0000-1000-8000-00805f9b34fb', '0000ff12-0000-1000-8000-00805f9b34fb'];
  const bt = { device: null, chr: null };
  const temBluetooth = () => !!(navigator.bluetooth && navigator.bluetooth.requestDevice);

  async function acharCanal(device) {
    const gatt = device.gatt.connected ? device.gatt : await device.gatt.connect();
    const servicos = await gatt.getPrimaryServices();
    for (const s of servicos) {
      for (const c of await s.getCharacteristics()) {
        if (c.properties.writeWithoutResponse || c.properties.write) return c;
      }
    }
    throw Object.assign(new Error('A impressora não aceitou dados por Bluetooth.'), { code: 'sem-canal' });
  }
  async function conectar(pedirNova) {
    if (bt.chr && bt.device && bt.device.gatt.connected && !pedirNova) return bt.chr;
    let device = !pedirNova && bt.device;
    if (!device && !pedirNova && navigator.bluetooth.getDevices) {
      const conhecidos = await navigator.bluetooth.getDevices().catch(() => []);
      const nome = localStorage.getItem('pb_impressora_bt');
      device = conhecidos.find(d => d.name === nome) || conhecidos[0] || null;
    }
    if (!device) device = await navigator.bluetooth.requestDevice({ acceptAllDevices: true, optionalServices: SERVICOS });
    bt.device = device;
    bt.chr = await acharCanal(device);
    localStorage.setItem('pb_impressora_bt', device.name || '');
    device.addEventListener('gattserverdisconnected', () => { bt.chr = null; }, { once: true });
    return bt.chr;
  }
  async function enviarBT(bytes, pedirNova) {
    const chr = await conectar(pedirNova);
    const sem = chr.properties.writeWithoutResponse && chr.writeValueWithoutResponse;
    for (let i = 0; i < bytes.length; i += 100) {
      const parte = bytes.slice(i, i + 100);
      if (sem) await chr.writeValueWithoutResponse(parte); else await chr.writeValue(parte);
      await new Promise(r => setTimeout(r, sem ? 25 : 5));
    }
  }
  const btConectado = () => !!(bt.chr && bt.device && bt.device.gatt.connected);

  /* App RawBT (Android): imprime em térmicas Bluetooth comuns, USB ou Wi-Fi. */
  function enviarRawBT(bytes) {
    let bin = ''; bytes.forEach(x => { bin += String.fromCharCode(x); });
    window.location.href = 'intent:base64,' + btoa(bin) + '#Intent;scheme=rawbt;package=ru.a402d.rawbtprinter;end;';
  }
  const android = /Android/i.test(navigator.userAgent);
  const instalado = () => window.matchMedia && window.matchMedia('(display-mode: standalone)').matches;

  /* Impressão automática da cozinha: térmica conectada nesta sessão; senão, o diálogo do sistema. */
  function automatico(area, largura) {
    if (!area || !area.textContent.trim()) return false;
    if (btConectado()) {
      const box = document.createElement('div'); box.innerHTML = area.innerHTML;
      enviarBT(escpos(linhasCupom(box, largura >= 80 ? 48 : 32))).catch(() => {});
      return true;
    }
    return false;
  }


  /* ── Modelo único de comanda (cozinha, impressão automática e balcão) ──
     Feito para a cozinha ler rápido: número e tipo grandes, itens em destaque,
     o que tirar em MAIÚSCULAS, observação do pedido separada. */
  const h = t => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const reais = v => (Number(v) || 0).toFixed(2).replace('.', ',');
  const lista = v => Array.isArray(v) ? v : (v && typeof v === 'object' ? Object.values(v) : []);
  const LINHA = '<div style="border-top:1px dashed #000;margin:6px 0"></div>';
  const LINHA2 = '<div style="border-top:2px solid #000;margin:6px 0"></div>';
  const par = (a, b, forte, grande) => '<div style="display:flex;justify-content:space-between;margin:2px 0"><span' + (forte ? ' style="font-weight:900"' : '') + '>' + h(a) + '</span><span style="font-weight:' + (forte ? 900 : 700) + (grande ? ';font-size:18px' : '') + '">' + h(b) + '</span></div>';
  const sub = (t, forte) => '<div style="padding-left:10px;margin:1px 0' + (forte ? ';font-weight:900' : '') + '">' + h(t) + '</div>';

  function cupom(p) {
    let obsPedido = String(p.obs || '').trim();
    const itens = lista(p.itens).map(it => {
      let o = String(it.obs || '');
      const m = o.match(/^PEDIDO:\s*(.*?)(?:\s\|\s(.*))?$/);
      if (m) { obsPedido = [obsPedido, m[1]].filter(Boolean).join(' · '); o = m[2] || ''; }
      const qty = Number(it.qty || it.qtd) || 1;
      const st = it.subtotal != null ? Number(it.subtotal) : (Number(it.preco) || 0) * qty;
      return { ...it, qty, subtotal: st, obs: o };
    });
    const agendado = Number(p.agendadoPara) > 0 ? new Intl.DateTimeFormat('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' }).format(Number(p.agendadoPara)).replace(',', '').replace('.', '') : '';
    const tipo = (p.origem === 'cliente' ? 'ONLINE' : 'BALCÃO') + ' · ' + (p.entrega === 'delivery' ? 'DELIVERY' : 'RETIRADA');
    const subtotal = itens.reduce((s, it) => s + (Number(it.subtotal) || 0), 0);
    const quando = p.data || new Date().toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
    let x = '<div style="font-family:Courier New,monospace;font-size:12px;color:#000;background:#fff;padding:4px">';
    x += '<div style="text-align:center"><div style="font-size:14px;font-weight:900">POINT BREAK</div><div style="font-size:10px">Lanches · Burger · Açaí</div></div>' + LINHA2;
    x += '<div style="text-align:center"><div style="font-size:20px;font-weight:900">PEDIDO #' + h(p.comanda || '---') + '</div>';
    x += '<div style="font-size:13px;font-weight:900">' + h(tipo) + '</div>';
    if (agendado) x += LINHA2 + '<div style="font-weight:900">AGENDADO PARA</div><div style="font-size:18px;font-weight:900">' + h(agendado) + '</div>' + LINHA2;
    x += '<div style="font-size:10px">Feito em ' + h(quando) + ' às ' + h(p.hora || '') + '</div></div>' + LINHA;
    x += '<div><b>' + h(p.nome || 'Cliente') + '</b></div>';
    if (p.tel) x += '<div>Tel: ' + h(p.tel) + '</div>';
    if (p.entrega === 'delivery') x += '<div style="font-weight:900;margin-top:4px">ENTREGAR EM:</div><div>' + h(p.end || '') + '</div>' + (p.bairro ? '<div><b>' + h(p.bairro) + '</b></div>' : '');
    x += LINHA2 + '<div style="font-weight:900">ITENS</div>';
    itens.forEach(it => {
      x += '<div style="display:flex;justify-content:space-between;margin:6px 0 1px;font-weight:900;font-size:13px"><span>' + h((it.qty || 1) + 'x ' + String(it.nome || '').toUpperCase()) + '</span><span>' + reais(it.subtotal) + '</span></div>';
      if (it.sabor) x += sub('Sabor: ' + it.sabor);
      const rem = lista(it.removed).filter(Boolean), ext = lista(it.extras).map(e => e && (e.nome || e.n || (typeof e === 'string' ? e : ''))).filter(Boolean), ac = lista(it.acaiAcomp).filter(Boolean);
      if (rem.length) x += sub('SEM: ' + rem.join(', ').toUpperCase(), true);
      if (ext.length) x += sub('+ ' + ext.join(', '), true);
      if (ac.length) x += sub('Acomp: ' + ac.join(', '));
      if (it.obs) x += sub('Obs: ' + it.obs);
    });
    if (obsPedido) x += LINHA + '<div style="font-weight:900">OBS DO PEDIDO:</div><div>' + h(obsPedido) + '</div>';
    x += LINHA2;
    if (Number(p.frete) > 0) x += par('Subtotal', 'R$ ' + reais(subtotal)) + par('Frete', 'R$ ' + reais(p.frete));
    x += par('TOTAL', 'R$ ' + reais(p.total != null ? p.total : subtotal + (Number(p.frete) || 0)), true, true);
    x += par('Pagamento', p.pagto || '-');
    const loja = (window.PB_CARDAPIO && window.PB_CARDAPIO.LOJA) || { whatsappTexto: '(51) 99847-5100', instagram: '@pointbreaklanches' };
    x += LINHA + '<div style="text-align:center;font-size:10px"><div>WhatsApp ' + h(loja.whatsappTexto) + '</div><div>' + h(loja.instagram) + '</div></div></div>';
    return x;
  }

  function abrir(area, largura) {
    if (document.documentElement.dataset.pbGate === 'locked') return;
    if (!area || !area.textContent.trim()) {
      window.alert('Nenhuma comanda pronta para imprimir.');
      return;
    }
    document.getElementById('pb-print-dialog')?.remove();
    const dialog = document.createElement('dialog');
    dialog.id = 'pb-print-dialog';
    dialog.setAttribute('aria-labelledby','pb-print-title');
    dialog.style.setProperty('--pb-paper-width', largura+'mm');
    dialog.innerHTML = '<header class="pb-print-head"><h2 id="pb-print-title">Imprimir comanda</h2><button type="button" data-close aria-label="Fechar">✕</button></header>'
      + '<div class="pb-print-paper"><div class="pb-print-receipt"></div></div>'
      + '<footer class="pb-print-controls"><div class="pb-print-actions">'
      + '<button type="button" data-bt class="pb-main">🖨️ Imprimir na térmica (Bluetooth)</button>'
      + '<button type="button" data-rawbt>📲 Imprimir pelo app RawBT</button>'
      + '<button type="button" data-sys>Outra impressora (Wi-Fi / AirPrint)</button>'
      + '<button type="button" data-pdf>Compartilhar PDF</button>'
      + '<button type="button" data-btnova class="pb-link">Trocar impressora Bluetooth</button>'
      + '</div><p role="status" data-print-status></p><p data-dica></p></footer>';
    const receipt = dialog.querySelector('.pb-print-receipt');
    for (const child of area.childNodes) {
      const clean = receiptNode(child);
      if (clean) receipt.appendChild(clean);
    }
    dialog.addEventListener('close',() => {
      document.documentElement.classList.remove('pb-ticket-open');
      dialog.remove();
    });
    dialog.querySelector('[data-close]').onclick = () => dialog.close();
    const status = dialog.querySelector('[data-print-status]');
    const dica = dialog.querySelector('[data-dica]');
    const q = sel => dialog.querySelector(sel);
    const appleMobile = /iPhone|iPad|iPod/i.test(navigator.userAgent)
      || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const cols = largura >= 80 ? 48 : 32;
    const bytes = () => escpos(linhasCupom(receipt, cols));

    async function compartilharPDF() {
      try {
        const file = pdfComanda(receipt.innerText, largura);
        if (navigator.canShare && navigator.canShare({files:[file]})) {
          await navigator.share({ files:[file], title:'Comanda Point Break' });
          return;
        }
        const url = URL.createObjectURL(file);
        const link = document.createElement('a');
        link.href = url;
        link.download = file.name;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url),60000);
        status.textContent = 'Abra o PDF baixado para imprimir.';
      } catch(error) {
        if (error.name !== 'AbortError') status.textContent = 'Não foi possível compartilhar. Tente pelo Safari.';
      }
    }
    async function viaBT(nova) {
      status.textContent = btConectado() && !nova ? 'Imprimindo…' : 'Escolha a impressora na lista do Bluetooth…';
      try {
        await enviarBT(bytes(), nova);
        status.textContent = '✓ Enviado para ' + (bt.device && bt.device.name || 'a impressora') + '. Ela fica conectada para os próximos pedidos.';
      } catch (e) {
        const msg = String(e && e.message || '');
        if (e && e.name === 'NotFoundError') status.textContent = 'A impressora não apareceu na lista? Ela é do tipo Bluetooth comum (como a MobilePrinter/MTP-II): use "Imprimir pelo app RawBT".';
        else if (e && e.code === 'sem-canal' || /GATT|Unsupported|not supported/i.test(msg)) status.textContent = 'Esta impressora não aceita Bluetooth direto do navegador. Use "Imprimir pelo app RawBT".';
        else status.textContent = 'Não conectou à impressora (' + (e && e.name || 'erro') + '). Confira se está ligada e perto, e tente de novo.';
      }
    }

    q('[data-bt]').onclick = () => viaBT(false);
    q('[data-btnova]').onclick = () => viaBT(true);
    q('[data-rawbt]').onclick = () => {
      status.textContent = 'Abrindo o RawBT… Se nada abrir, instale "RawBT" na Play Store e pareie a impressora nele.';
      enviarRawBT(bytes());
    };
    q('[data-pdf]').onclick = compartilharPDF;
    q('[data-sys]').onclick = () => {
      if (instalado() && android) { status.textContent = 'No app instalado o Android não abre a impressão do sistema. Use a térmica Bluetooth, o RawBT, ou abra esta página no Chrome.'; return; }
      try {
        if (typeof window.print !== 'function') throw new Error('Impressão indisponível');
        window.print();
      } catch (error) {
        status.textContent = 'Use Compartilhar PDF para imprimir neste navegador.';
      }
    };
    if (!temBluetooth()) { q('[data-bt]').hidden = true; q('[data-btnova]').hidden = true; }
    if (!android) q('[data-rawbt]').hidden = true;
    if (appleMobile) {
      q('[data-sys]').hidden = true;
      q('[data-pdf]').classList.add('pb-main');
      q('[data-pdf]').textContent = '🖨️ Imprimir ou compartilhar';
      dica.textContent = 'No iPhone o navegador não fala com impressora Bluetooth: toque no botão e escolha o app da sua impressora ou Imprimir.';
    } else if (temBluetooth()) {
      dica.textContent = btConectado()
        ? 'Impressora conectada: ' + (bt.device.name || '') + '.'
        : 'Primeira vez: ligue a impressora e toque em "Imprimir na térmica". Se ela não aparecer na lista, use o RawBT (é o caminho certo para a MobilePrinter).';
    } else if (android) {
      dica.textContent = 'Use o Chrome para imprimir direto pelo Bluetooth, ou o app RawBT.';
    }
    document.body.appendChild(dialog);
    dialog.showModal();
    document.documentElement.classList.add('pb-ticket-open');
  }

  function mostrar(area, largura) {
    if (window !== window.top) {
      try {
        if (window.top.PointBreakPrint) {
          window.top.PointBreakPrint.abrir(area, largura);
          return;
        }
      } catch(error) {} // O mesmo botão também funciona na página aberta separadamente.
    }
    abrir(area, largura);
  }

  window.PointBreakPrint = Object.freeze({ abrir, mostrar, automatico, linhasCupom, escpos, btConectado, cupom });
})();


