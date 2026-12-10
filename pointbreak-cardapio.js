/* Point Break: catálogo compartilhado (cardápio do cliente, comandas, painel e promoções).
   O catálogo de verdade fica no Firebase em /cardapio e é editado no Painel Admin > Catálogo.
   O que está abaixo é só o catálogo inicial, usado enquanto o Firebase não tiver um salvo
   ou não puder ser lido. Fotos ficam em /fotos/<id> e também são trocadas pelo painel. */
(function(){
'use strict';
const FRETE_TABLE = [
  { valor:10, bairros:['Centro','Getúlio Vargas','São Jorge','São Jorge (Praça)','São Francisco','Imigrantes','Goiabeira','Goiabeira (Igreja)','Saibreira','Saibreira (Igreja)','Barragem','Laranjeiras','Jardim das Pedras','São João','SAN Diego','San Diego','Fazenda Barros'] },
  { valor:20, bairros:['São João (depois do clube 22)','Cupido','Siste Milk','Siste milk','Comunidade Cruz das Almas','Cruz das Almas','Comunidade Delfina','Delfina','São Luiz'] },
  { valor:30, bairros:['Pinhal','Comunidade Glória','Glória'] },
  { valor:40, bairros:['Faxinal Silva Jorge','Silva Jorge','Sanga Funda'] },
  { valor:50, bairros:['Faxinal João da Costa','João da Costa','Barreros','Estrela'] },
];

const MENU={
  dog:[
    {id:'dog1',nome:'Dog Simples',preco:17,
     ingr:['salsicha','tomate','milho','ervilha','batata palha'],
     adicionais:[{n:'Salsicha',p:2},{n:'Calabresa',p:3},{n:'Bife',p:5},{n:'Frango',p:3},{n:'Coração',p:4},{n:'Bacon',p:4},{n:'Ovo',p:2},{n:'Queijo Mussarela',p:1},{n:'Queijo Cheddar',p:1},{n:'Queijo Colonial',p:2}]},
    {id:'dog2',nome:'Dog Duplo',preco:19,
     ingr:['2 salsichas','tomate','milho','ervilha','batata palha'],
     adicionais:[{n:'Salsicha',p:2},{n:'Calabresa',p:3},{n:'Bife',p:5},{n:'Frango',p:3},{n:'Coração',p:4},{n:'Bacon',p:4},{n:'Ovo',p:2},{n:'Queijo Mussarela',p:1},{n:'Queijo Cheddar',p:1},{n:'Queijo Colonial',p:2}]},
    {id:'dog3',nome:'Dog Linguiça',preco:18,
     ingr:['linguiça','calabresa','tomate','milho','ervilha','batata palha'],
     adicionais:[{n:'Salsicha',p:2},{n:'Bife',p:5},{n:'Frango',p:3},{n:'Coração',p:4},{n:'Bacon',p:4},{n:'Ovo',p:2},{n:'Queijo Mussarela',p:1},{n:'Queijo Cheddar',p:1},{n:'Queijo Colonial',p:2}]},
    {id:'dog4',nome:'Dog Bife',preco:20,
     ingr:['bife bovino','tomate','milho','ervilha','batata palha'],
     adicionais:[{n:'Salsicha',p:2},{n:'Calabresa',p:3},{n:'Frango',p:3},{n:'Coração',p:4},{n:'Bacon',p:4},{n:'Ovo',p:2},{n:'Queijo Mussarela',p:1},{n:'Queijo Cheddar',p:1},{n:'Queijo Colonial',p:2}]},
    {id:'dog5',nome:'Dog Frango',preco:18,
     ingr:['frango','tomate','milho','ervilha','batata palha'],
     adicionais:[{n:'Salsicha',p:2},{n:'Calabresa',p:3},{n:'Bife',p:5},{n:'Coração',p:4},{n:'Bacon',p:4},{n:'Ovo',p:2},{n:'Queijo Mussarela',p:1},{n:'Queijo Cheddar',p:1},{n:'Queijo Colonial',p:2}]},
    {id:'dog6',nome:'Dog Bagunça',preco:23,
     ingr:['calabresa','bacon','frango','coração','ovo','presunto','queijo','tomate','milho','ervilha','batata palha'],
     adicionais:[{n:'Salsicha',p:2},{n:'Bife',p:5},{n:'Queijo Mussarela',p:1},{n:'Queijo Cheddar',p:1},{n:'Queijo Colonial',p:2}]},
  ],
  burger:[
    {id:'b1',nome:'Smash',preco:19,
     ingr:['hambúrguer bovino','queijo cheddar'],
     adicionais:[{n:'Carne',p:5},{n:'Queijo Cheddar',p:1},{n:'Queijo Mussarela',p:1},{n:'Queijo Colonial',p:2},{n:'Bacon',p:4},{n:'Cebola',p:3},{n:'Geleia de pimenta',p:4},{n:'Abacaxi',p:3},{n:'Creme Cheddar',p:3},{n:'Molho Barbecue',p:3}]},
    {id:'b2',nome:'X-Burguer',preco:24,
     ingr:['hambúrguer bovino','tomate','alface','queijo cheddar','bacon'],
     adicionais:[{n:'Carne',p:5},{n:'Queijo Cheddar',p:1},{n:'Queijo Mussarela',p:1},{n:'Queijo Colonial',p:2},{n:'Bacon',p:4},{n:'Cebola',p:3},{n:'Geleia de pimenta',p:4},{n:'Abacaxi',p:3},{n:'Creme Cheddar',p:3},{n:'Molho Barbecue',p:3}]},
    {id:'b3',nome:'Break Picante',preco:32,
     ingr:['hambúrguer bovino','geleia de pimenta','queijo coalho','bacon'],
     adicionais:[{n:'Carne',p:5},{n:'Queijo Cheddar',p:1},{n:'Queijo Mussarela',p:1},{n:'Queijo Colonial',p:2},{n:'Bacon',p:4},{n:'Cebola',p:3},{n:'Abacaxi',p:3},{n:'Creme Cheddar',p:3},{n:'Molho Barbecue',p:3}]},
    {id:'b4',nome:'Break Burguer',preco:24,
     ingr:['hambúrguer bovino','queijo cheddar','bacon','cebola roxa'],
     adicionais:[{n:'Carne',p:5},{n:'Queijo Cheddar',p:1},{n:'Queijo Mussarela',p:1},{n:'Queijo Colonial',p:2},{n:'Bacon',p:4},{n:'Geleia de pimenta',p:4},{n:'Abacaxi',p:3},{n:'Creme Cheddar',p:3},{n:'Molho Barbecue',p:3}]},
    {id:'b5',nome:'Point Burguer',preco:30,
     ingr:['hambúrguer bovino','queijo cheddar','cebola roxa','abacaxi'],
     adicionais:[{n:'Carne',p:5},{n:'Queijo Cheddar',p:1},{n:'Queijo Mussarela',p:1},{n:'Queijo Colonial',p:2},{n:'Bacon',p:4},{n:'Cebola',p:3},{n:'Geleia de pimenta',p:4},{n:'Creme Cheddar',p:3},{n:'Molho Barbecue',p:3}]},
    {id:'b6',nome:'Break Cheddar',preco:27,
     ingr:['hambúrguer bovino','creme cheddar','bacon'],
     adicionais:[{n:'Carne',p:5},{n:'Queijo Cheddar',p:1},{n:'Queijo Mussarela',p:1},{n:'Queijo Colonial',p:2},{n:'Bacon',p:4},{n:'Cebola',p:3},{n:'Geleia de pimenta',p:4},{n:'Abacaxi',p:3},{n:'Molho Barbecue',p:3}]},
    {id:'b7',nome:'Da Casa',preco:27,
     ingr:['hambúrguer bovino','queijo colonial','bacon','barbecue','alface','tomate'],
     adicionais:[{n:'Carne',p:5},{n:'Queijo Cheddar',p:1},{n:'Queijo Mussarela',p:1},{n:'Bacon',p:4},{n:'Cebola',p:3},{n:'Geleia de pimenta',p:4},{n:'Abacaxi',p:3},{n:'Creme Cheddar',p:3},{n:'Molho Barbecue',p:3}]},
  ],
  xis:[
    {id:'x1',nome:'Xis Salada',preco:23,
     ingr:['bife bovino','ovo','queijo','presunto','tomate','alface','milho','ervilha','ketchup','mostarda'],
     adicionais:[{n:'Bife',p:5},{n:'Ovo',p:2},{n:'Frango',p:3},{n:'Queijo Mussarela',p:1},{n:'Queijo Cheddar',p:1},{n:'Queijo Colonial',p:2},{n:'Calabresa',p:3},{n:'Bacon',p:4},{n:'Coração',p:4},{n:'Pimentão',p:1}]},
    {id:'x2',nome:'Xis Frango',preco:23,
     ingr:['frango','ovo','queijo','presunto','tomate','milho','ervilha','ketchup','mostarda'],
     adicionais:[{n:'Bife',p:5},{n:'Ovo',p:2},{n:'Queijo Mussarela',p:1},{n:'Queijo Cheddar',p:1},{n:'Queijo Colonial',p:2},{n:'Calabresa',p:3},{n:'Bacon',p:4},{n:'Coração',p:4},{n:'Pimentão',p:1}]},
    {id:'x3',nome:'Xis Calabresa',preco:26,
     ingr:['calabresa','ovo','queijo','presunto','tomate','milho','ervilha','ketchup','mostarda'],
     adicionais:[{n:'Bife',p:5},{n:'Ovo',p:2},{n:'Frango',p:3},{n:'Queijo Mussarela',p:1},{n:'Queijo Cheddar',p:1},{n:'Queijo Colonial',p:2},{n:'Bacon',p:4},{n:'Coração',p:4},{n:'Pimentão',p:1}]},
    {id:'x4',nome:'Xis Bacon',preco:27,
     ingr:['bacon','ovo','queijo','presunto','tomate','milho','ervilha','ketchup','mostarda'],
     adicionais:[{n:'Bife',p:5},{n:'Ovo',p:2},{n:'Frango',p:3},{n:'Queijo Mussarela',p:1},{n:'Queijo Cheddar',p:1},{n:'Queijo Colonial',p:2},{n:'Calabresa',p:3},{n:'Coração',p:4},{n:'Pimentão',p:1}]},
    {id:'x5',nome:'Xis Coração',preco:27,
     ingr:['coração','ovo','queijo','presunto','tomate','milho','ervilha','ketchup','mostarda'],
     adicionais:[{n:'Bife',p:5},{n:'Ovo',p:2},{n:'Frango',p:3},{n:'Queijo Mussarela',p:1},{n:'Queijo Cheddar',p:1},{n:'Queijo Colonial',p:2},{n:'Calabresa',p:3},{n:'Bacon',p:4},{n:'Pimentão',p:1}]},
    {id:'x6',nome:'Xis Bagunça',preco:30,
     ingr:['bacon','calabresa','frango','coração','ovo','queijo','presunto','tomate','milho','ervilha','ketchup','mostarda'],
     adicionais:[{n:'Bife',p:5},{n:'Queijo Mussarela',p:1},{n:'Queijo Cheddar',p:1},{n:'Queijo Colonial',p:2},{n:'Pimentão',p:1}]},
    {id:'x7',nome:'Xis Campeiro',preco:30,
     ingr:['bife bovino','bacon','ovo','queijo colonial','presunto','pimentão verde','tomate','milho','ervilha','ketchup','mostarda'],
     adicionais:[{n:'Bife',p:5},{n:'Ovo',p:2},{n:'Frango',p:3},{n:'Queijo Mussarela',p:1},{n:'Queijo Cheddar',p:1},{n:'Calabresa',p:3},{n:'Bacon',p:4},{n:'Coração',p:4}]},
    {id:'x8',nome:'Torradão',preco:17,
     ingr:['ovo','queijo','presunto','alface','tomate','ketchup','mostarda'],
     adicionais:[{n:'Bife',p:5},{n:'Ovo',p:2},{n:'Frango',p:3},{n:'Queijo Mussarela',p:1},{n:'Queijo Cheddar',p:1},{n:'Queijo Colonial',p:2},{n:'Calabresa',p:3},{n:'Bacon',p:4},{n:'Coração',p:4},{n:'Pimentão',p:1}]},
  ],
  pastel:[
    {id:'p1',nome:'Pastel Carne',preco:16,
     ingr:['carne moída'],
     adicionais:[{n:'Queijo Mussarela',p:1},{n:'Queijo Cheddar',p:1},{n:'Queijo Colonial',p:2},{n:'Ovo',p:1},{n:'Salsa',p:1}]},
    {id:'p2',nome:'Pastel Frango',preco:16,
     ingr:['frango desfiado'],
     adicionais:[{n:'Queijo Mussarela',p:1},{n:'Queijo Cheddar',p:1},{n:'Queijo Colonial',p:2},{n:'Ovo',p:1},{n:'Salsa',p:1}]},
    {id:'p3',nome:'Pastel Frango c/ Catupiry',preco:18,
     ingr:['frango desfiado','catupiry'],
     adicionais:[{n:'Queijo Mussarela',p:1},{n:'Queijo Cheddar',p:1},{n:'Queijo Colonial',p:2},{n:'Ovo',p:1},{n:'Salsa',p:1}]},
    {id:'p4',nome:'Pastel Chocolate',preco:18,
     ingr:['chocolate'],sabores:['Preto','Branco','Mesclado'],
     adicionais:[]},
  ],
  fritas:[
    {id:'f1',nome:'Porção de Fritas M',preco:16,
     ingr:[],
     adicionais:[{n:'Queijo Mussarela',p:1},{n:'Queijo Cheddar',p:1},{n:'Queijo Colonial',p:2},{n:'Calabresa',p:3},{n:'Frango',p:3},{n:'Bacon',p:4},{n:'Coração',p:4}]},
    {id:'f2',nome:'Porção de Fritas G',preco:22,
     ingr:[],
     adicionais:[{n:'Queijo Mussarela',p:1},{n:'Queijo Cheddar',p:1},{n:'Queijo Colonial',p:2},{n:'Calabresa',p:3},{n:'Frango',p:3},{n:'Bacon',p:4},{n:'Coração',p:4}]},
    {id:'f3',nome:'Picadão',preco:40,
     ingr:['calabresa','bacon','coração','queijo'],
     adicionais:[{n:'Queijo Mussarela',p:1},{n:'Queijo Cheddar',p:1},{n:'Queijo Colonial',p:2}]},
  ],
  acai:[
    {id:'acai1',nome:'Açaí 300ml',preco:18,isAcai:true,acompGratis:3,ingr:[],adicionais:[]},
    {id:'acai2',nome:'Açaí 500ml',preco:22,isAcai:true,acompGratis:3,ingr:[],adicionais:[]},
    {id:'acai3',nome:'Açaí 700ml',preco:28,isAcai:true,acompGratis:4,ingr:[],adicionais:[]},
  ],
  bebidas:[
    {id:'beb1',nome:'Pepsi 2L',preco:12,ingr:[],adicionais:[]},
    {id:'beb2',nome:'Fruki 2L',preco:12,ingr:[],adicionais:[]},
    {id:'beb3',nome:'Coca-Cola 2L',preco:15,ingr:[],adicionais:[]},
    {id:'beb4',nome:'Coca-Cola 600ml',preco:9,ingr:[],adicionais:[]},
    {id:'beb5',nome:'Pepsi 600ml',preco:9,ingr:[],adicionais:[]},
    {id:'beb6',nome:'Água c/ Gás',preco:3,ingr:[],adicionais:[]},
    {id:'beb7',nome:'Água s/ Gás',preco:3,ingr:[],adicionais:[]},
    {id:'beb8',nome:'Chopp Bairrista',preco:13,ingr:[],adicionais:[]},
    {id:'beb9',nome:'Amstel Lata',preco:8,ingr:[],adicionais:[]},
    {id:'beb10',nome:'Fruki Lata',preco:6,ingr:[],adicionais:[]},
    {id:'beb11',nome:'Coca-Cola Lata',preco:6,ingr:[],adicionais:[]},
    {id:'beb12',nome:'Pepsi Lata',preco:6,ingr:[],adicionais:[]},
  ],
};

const ACOMP_GRATIS=['Leite Ninho','Leite Condensado','Paçoca','Ovomaltine','M&M','Granola','Cookies Negresco','Gotas Chocolate Preto','Chocopower','Banana'];
const ACOMP_PAGOS=[{n:'Nutella',p:5},{n:'Creme Ninho',p:5},{n:'Creme Morango',p:5},{n:'Creme Ovomaltine',p:5},{n:'Creme Bombom',p:5},{n:'Bis',p:3},{n:'Stikadinho',p:3},{n:'Morango (congelado)',p:5},{n:'Kiwi',p:2}];

const DESTAQUES = [
  {id:'b3',emoji:'🔥',nome:'Break Picante',desc:'Geleia de pimenta + queijo coalho',preco:32},
  {id:'x6',emoji:'⭐',nome:'Xis Bagunça',desc:'O mais completo da casa',preco:30},
  {id:'dog6',emoji:'🌭',nome:'Dog Bagunça',desc:'Com tudo dentro!',preco:23},
  {id:'b7',emoji:'🏆',nome:'Da Casa',desc:'Hambúrguer especial',preco:27},
  {id:'acai2',emoji:'🫐',nome:'Açaí 500ml',desc:'3 acompanhamentos grátis',preco:22},
];

const CATEGORIAS=[
  {id:'dog',nome:'Cachorro-quente',curto:'Hot Dog',emoji:'🌭'},
  {id:'burger',nome:'Hambúrguer',curto:'Burger',emoji:'🍔'},
  {id:'xis',nome:'Xis',curto:'Xis',emoji:'🥪'},
  {id:'pastel',nome:'Pastel',curto:'Pastel',emoji:'🥟'},
  {id:'fritas',nome:'Porções',curto:'Porções',emoji:'🍟'},
  {id:'acai',nome:'Açaí',curto:'Açaí',emoji:'🍇'},
  {id:'bebidas',nome:'Bebidas',curto:'Bebidas',emoji:'🥤'},
];

/* Horário aceito no agendamento (horário de Brasília). */
const HORARIO={abre:'18:00',fecha:'23:30',intervaloMin:30,antecedenciaMin:30,diasAFrente:6};

const LOJA={nome:'Point Break',whatsapp:'5551998475100',whatsappTexto:'(51) 99847-5100',
  instagram:'@pointbreaklanches',pix:'40.289.508/0001-76',pixTipo:'CNPJ',
  site:'pointbbrs.github.io/poinbreak/pointbreak-cliente.html'};

/* Dados da loja: os de verdade ficam no Firebase em /cardapio/loja (Painel Admin > Início >
   Dados da loja). LOJA acima é só o valor inicial; ouvirLoja atualiza o mesmo objeto. */
const PIX_TIPOS=['CNPJ','CPF','Telefone','E-mail','Aleatória'];
const soDigitos=v=>String(v||'').replace(/\D/g,'');
function formatarFone(v){
  let d=soDigitos(v);if(d.length>11&&d.startsWith('55'))d=d.slice(2);
  if(d.length===11)return `(${d.slice(0,2)}) ${d.slice(2,7)}-${d.slice(7)}`;
  if(d.length===10)return `(${d.slice(0,2)}) ${d.slice(2,6)}-${d.slice(6)}`;
  return '';
}
/* CNPJ/CPF sempre na máscara certa (00.000.000/0000-00), mesmo se gravado com ponto no lugar da barra */
function formatarPix(v,tipo){
  const d=soDigitos(v);
  if(tipo==='CNPJ'&&d.length===14)return d.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/,'$1.$2.$3/$4-$5');
  if(tipo==='CPF'&&d.length===11)return d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/,'$1.$2.$3-$4');
  return v;
}
/* o que vai para a área de transferência: CNPJ/CPF só com números (todo banco aceita) */
function chavePix(l){
  return ['CNPJ','CPF'].includes(l.pixTipo)?soDigitos(l.pix):l.pix;
}
function normalizarLoja(raw){
  const r=raw&&typeof raw==='object'?raw:{};
  const fone=formatarFone(r.whatsappTexto||r.whatsapp);
  const insta=texto(r.instagram,40).replace(/^@*/,'').replace(/\s+/g,'');
  const tipo=PIX_TIPOS.includes(r.pixTipo)?r.pixTipo:'Aleatória';
  const pix=formatarPix(texto(r.pix,80),tipo);
  const o={};
  if(fone){o.whatsappTexto=fone;o.whatsapp='55'+soDigitos(fone);}
  if(insta)o.instagram='@'+insta;
  if(pix){o.pix=pix;o.pixTipo=tipo;}
  return o;
}
const LOJA_PADRAO={...LOJA};
function ouvirLoja(db,callback){
  if(callback)callback(LOJA,'arquivo');
  if(!db)return;
  try{
    db.ref('cardapio/loja').on('value',snap=>{
      const v=snap.val();
      Object.assign(LOJA,LOJA_PADRAO,normalizarLoja(v));
      if(callback)callback(LOJA,v?'firebase':'arquivo');
    },()=>{});
  }catch(e){}
}

/* Frete por bairro: a tabela de verdade fica no Firebase em /cardapio/frete/faixas
   (editada no Painel Admin > Catálogo > Frete). FRETE_TABLE acima é só a tabela inicial. */
function bairrosDe(faixas){
  const vistos=new Set();
  return faixas.flatMap(f=>f.bairros.map(b=>({nome:b,valor:f.valor})))
    .filter(b=>{const k=b.nome.toLowerCase().trim();if(vistos.has(k))return false;vistos.add(k);return true;});
}
const BAIRROS=bairrosDe(FRETE_TABLE);

const CAT_IDS=CATEGORIAS.map(c=>c.id);
const lista=v=>Array.isArray(v)?v:(v&&typeof v==='object'?Object.values(v):[]);
const texto=(v,max=200)=>typeof v==='string'?v.trim().slice(0,max):'';
const numero=v=>{const n=typeof v==='number'?v:parseFloat(String(v).replace(',','.'));return Number.isFinite(n)&&n>=0?Math.round(n*100)/100:0;};

/* Deixa qualquer item (do arquivo ou do Firebase) no mesmo formato. */
/* Fotos ilustrativas que vêm com o site (img/produtos). A foto real colocada no
   painel (Firebase /fotos) sempre tem prioridade sobre elas. */
const ILUSTRATIVAS=new Set(['b1','b2','b3','b4','b5','b6','b7','p1','p2','p3','p4','acai1','acai2','acai3',
  'beb1','beb3','beb4','beb5','beb6','beb7','beb8','beb9','beb11','beb12',
  'dog1','dog2','dog3','dog4','dog5','dog6','x1','x2','x3','x4','x5','x6','x7','x8',
  'f1','f2','f3','beb2','beb10']);
function imgIlustrativa(id){return ILUSTRATIVAS.has(id)?'img/produtos/'+id+'.jpg?v=2':'';}

function normalizarItem(raw,ordemPadrao){
  const r=raw&&typeof raw==='object'?raw:{};
  const id=texto(r.id,40).replace(/[^A-Za-z0-9_-]/g,'');
  if(!id)return null;
  const cat=CAT_IDS.includes(r.cat)?r.cat:'burger';
  const it={
    id,cat,nome:texto(r.nome,60)||'Sem nome',preco:numero(r.preco),
    desc:texto(r.desc,140),
    ingr:lista(r.ingr).map(x=>texto(x,40)).filter(Boolean),
    adicionais:lista(r.adicionais).map(a=>({n:texto(a&&a.n,40),p:numero(a&&a.p)})).filter(a=>a.n),
    ativo:r.ativo!==false,
    destaque:!!r.destaque,
    ordem:Number.isFinite(r.ordem)?r.ordem:ordemPadrao,
    foto:Number.isFinite(r.foto)?r.foto:0,
    img:imgIlustrativa(id),
  };
  const sabores=lista(r.sabores).map(x=>texto(x,30)).filter(Boolean);
  if(sabores.length)it.sabores=sabores;
  if(r.isAcai||cat==='acai'){it.isAcai=true;it.acompGratis=Math.max(0,Math.round(numero(r.acompGratis)))||3;}
  return it;
}

/* Catálogo inicial, a partir do arquivo. */
const destaqueDesc=Object.fromEntries(DESTAQUES.map(d=>[d.id,d.desc]));
let n=0;
const PADRAO=[];
CATEGORIAS.forEach(c=>(MENU[c.id]||[]).forEach(it=>{
  const x=normalizarItem({...it,cat:c.id,destaque:it.id in destaqueDesc,desc:destaqueDesc[it.id]||''},n++);
  if(x)PADRAO.push(x);
}));

function montar(itens){
  const ordenados=itens.slice().sort((a,b)=>CAT_IDS.indexOf(a.cat)-CAT_IDS.indexOf(b.cat)||a.ordem-b.ordem);
  const ativos=ordenados.filter(i=>i.ativo);
  const menu={};CAT_IDS.forEach(c=>menu[c]=ativos.filter(i=>i.cat===c));
  return {itens:ordenados,ativos,menu,destaques:ativos.filter(i=>i.destaque),
    item:id=>ordenados.find(i=>i.id===id)||null};
}

/* Lê /cardapio do Firebase e avisa a cada mudança. Sem catálogo salvo ou sem acesso,
   continua com o catálogo do arquivo. */
function ouvir(db,callback){
  callback(montar(PADRAO),'arquivo');
  if(!db)return;
  try{
    db.ref('cardapio/itens').on('value',snap=>{
      const raw=snap.val();
      if(!raw||typeof raw!=='object'){callback(montar(PADRAO),'arquivo');return;}
      const itens=Object.entries(raw).map(([k,v],i)=>normalizarItem({...v,id:(v&&v.id)||k},i)).filter(Boolean);
      callback(montar(itens.length?itens:PADRAO),itens.length?'firebase':'arquivo');
    },()=>{});
  }catch(e){}
}

function normalizarFrete(raw){
  return lista(raw).map(f=>({valor:numero(f&&f.valor),
      bairros:lista(f&&f.bairros).map(b=>texto(b,60)).filter(Boolean)}))
    .filter(f=>f.bairros.length).sort((a,b)=>a.valor-b.valor);
}
/* Avisa a tabela de frete atual: callback(faixas, bairros, origem). */
function ouvirFrete(db,callback){
  const padrao=normalizarFrete(FRETE_TABLE);
  callback(padrao,bairrosDe(padrao),'arquivo');
  if(!db)return;
  try{
    db.ref('cardapio/frete/faixas').on('value',snap=>{
      const f=normalizarFrete(snap.val());
      if(f.length)callback(f,bairrosDe(f),'firebase');else callback(padrao,bairrosDe(padrao),'arquivo');
    },()=>{});
  }catch(e){}
}

/* Foto de um item: guardada em /fotos/<id> como imagem JPEG em texto (data URL). */
const cacheFotos=new Map();
function foto(db,id){
  if(!db||!id)return Promise.resolve('');
  if(!cacheFotos.has(id)){
    cacheFotos.set(id,db.ref('fotos/'+id+'/d').once('value')
      .then(s=>{const v=s.val();return typeof v==='string'&&v.startsWith('data:image/')?v:'';})
      .catch(()=>''));
  }
  return cacheFotos.get(id);
}
function esquecerFoto(id){cacheFotos.delete(id);}
/* Foto para mostrar: a real (painel) ou, sem ela, a ilustrativa. */
function fotoItem(db,item){
  if(!item)return Promise.resolve('');
  return (item.foto?foto(db,item.id):Promise.resolve('')).then(u=>u||item.img||'');
}

window.PB_CARDAPIO=Object.freeze({CATEGORIAS,ACOMP_GRATIS,ACOMP_PAGOS,FRETE_TABLE,BAIRROS,HORARIO,LOJA,
  PADRAO,normalizarItem,montar,ouvir,normalizarLoja,ouvirLoja,formatarFone,formatarPix,chavePix,PIX_TIPOS,normalizarFrete,ouvirFrete,bairrosDe,foto,fotoItem,esquecerFoto,
  categoria:id=>CATEGORIAS.find(c=>c.id===id)||null});
})();
