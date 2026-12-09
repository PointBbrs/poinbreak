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
    dialog.innerHTML = '<header class="pb-print-controls"><h2 id="pb-print-title">Prévia da comanda</h2><button type="button" data-close aria-label="Fechar">✕</button><div class="pb-print-actions"><button type="button" data-print>Imprimir</button><button type="button" data-pdf>Compartilhar PDF</button></div><p>No iPhone, se a impressão não abrir, use Compartilhar PDF e escolha Imprimir.</p><p role="status" data-print-status></p></header><div class="pb-print-receipt"></div>';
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
    const printButton = dialog.querySelector('[data-print]');
    const pdfButton = dialog.querySelector('[data-pdf]');
    const appleMobile = /iPhone|iPad|iPod/i.test(navigator.userAgent)
      || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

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

    pdfButton.onclick = compartilharPDF;
    if (appleMobile) {
      pdfButton.hidden = true;
      printButton.onclick = compartilharPDF;
      dialog.querySelector('.pb-print-controls p').textContent =
        'Toque em Imprimir e escolha a opção de impressão ou o app da térmica no menu do iPhone.';
    } else {
      printButton.onclick = () => {
        try {
          if (typeof window.print !== 'function') throw new Error('Impressão indisponível');
          window.print();
        } catch (error) {
          status.textContent = 'Use Compartilhar PDF para imprimir neste navegador.';
        }
      };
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

  window.PointBreakPrint = Object.freeze({ abrir, mostrar });
})();


