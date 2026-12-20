/* ==========================================================
   GRAN COOKIES - FUNCIONAMENTO DO SITE
   O conteúdo editável (produtos, preços, WhatsApp, promoção, música)
   fica em cardapio.js. Em geral, este arquivo não precisa de edição.
   ========================================================== */
(function () {
"use strict";

/* ---------- Utilidades ---------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const num = v => Number(v || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const money = v => Number(v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const moneyHTML = v => `<span class="cur">R$</span>${num(v)}`;
const esc = s => String(s ?? "").replace(/[&<>"']/g, m => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
const reduceMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const cssId = s => (window.CSS && CSS.escape) ? CSS.escape(s) : String(s).replace(/"/g, '\\"');
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
  del(k) { try { localStorage.removeItem(k); } catch (e) {} }
};

/* ---------- Configuração (vem do cardapio.js) ---------- */
const CFG_PEDIDO = (typeof CONFIGURACAO_PEDIDO !== "undefined" && CONFIGURACAO_PEDIDO) || {};
const PROMO = (typeof PROMOCAO_ENTREGA !== "undefined" && PROMOCAO_ENTREGA) || { ativa: false };
const MUSICA = typeof CONFIGURACAO_MUSICA !== "undefined" ? CONFIGURACAO_MUSICA : null;
const WHATS = typeof WHATSAPP_GRAN_COOKIES !== "undefined" ? String(WHATSAPP_GRAN_COOKIES).replace(/\D/g, "") : "";
const MENU = typeof CARDAPIO !== "undefined" && Array.isArray(CARDAPIO) ? CARDAPIO : [];
const CATS = typeof CATEGORIAS !== "undefined" && Array.isArray(CATEGORIAS) && CATEGORIAS.length
  ? CATEGORIAS : [{ id: "cookies", nome: "Cookies", icone: "🍪", mostrarVazia: false }];
const taxaCfg = CFG_PEDIDO.taxaEntrega;
const TAXA = (taxaCfg !== undefined && taxaCfg !== null && taxaCfg !== "" && Number.isFinite(Number(taxaCfg))) ? Math.max(0, Number(taxaCfg)) : 4;
const MIN_COOKIES = Math.max(1, Number(PROMO.minimoCookies) || 3);
const RAIO = String(PROMO.raioKm == null ? 1.5 : PROMO.raioKm).replace(".", ",");
const promoAtiva = () => !!PROMO.ativa;
const PAGAMENTOS = ["Pix", "Cartão de crédito", "Cartão de débito", "Dinheiro"];

/* ---------- Estado ---------- */
const state = {
  cart: [],          // { key, productId, quantity, selecoes:[{grupoId,grupoNome,opcaoId,nome,preco}] }
  mode: "Entrega",
  payment: "Pix",
  school: false,
  step: 1,           // 1 = itens, 2 = entrega e pagamento
  open: null,        // "product" | "cart"
  sheet: null,       // { id, qty, picks:{ [indiceDoGrupo]: [indiceDaOpcao] } }
  pushed: false, ignorePop: 0, lastFocus: null
};

/* ---------- Produtos ---------- */
const catId = p => { const id = p.categoria || CATS[0].id; return CATS.some(c => c.id === id) ? id : CATS[0].id; };
const getProduct = id => MENU.find(p => p && p.id === id);
const disponiveis = () => MENU.filter(p => p && p.disponivel);
const gruposDe = p => Array.isArray(p.gruposAdicionais) ? p.gruposAdicionais : [];
const gruposAtivos = p => gruposDe(p).map((grupo, index) => ({ grupo, index })).filter(i => i.grupo && i.grupo.disponivel !== false);
const opcoesAtivas = g => ((g && g.opcoes) || []).map((opcao, index) => ({ opcao, index })).filter(i => i.opcao && i.opcao.disponivel !== false);
const minimoDe = g => { const pad = g.obrigatorio === false ? 0 : 1; const v = g.minimo == null ? pad : Number(g.minimo); return Number.isFinite(v) ? Math.max(0, v) : pad; };
const maximoDe = (g, n) => {
  if (g.tipo !== "multipla") return Math.min(1, n);              // "unica" = uma opção
  const v = g.maximo == null ? n : Number(g.maximo);
  return Math.min(Number.isFinite(v) ? Math.max(0, v) : n, n);
};
const configuradoOk = p => gruposAtivos(p).every(({ grupo }) => minimoDe(grupo) <= maximoDe(grupo, opcoesAtivas(grupo).length));
const temPersonalizacao = p => gruposAtivos(p).some(({ grupo }) => opcoesAtivas(grupo).length > 0);
const limiteEstoque = p => { const n = Number(p.estoque); return Number.isFinite(n) ? Math.max(0, n) : Infinity; };
const emojiDe = p => { const c = CATS.find(c => c.id === catId(p)); return (c && c.icone) || "🍪"; };

// "(Novo) Nome" ou "Nome (Promoção)" viram selo no card, e o campo tag também funciona.
const TAG_PRE = /^\s*\(\s*(novo|nova|promo[cç][aã]o|oferta|destaque)\s*\)\s*/i;
const TAG_POS = /\s*\(\s*(novo|nova|promo[cç][aã]o|oferta|destaque)\s*\)\s*$/i;
const cap = s => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
function info(p) {
  let nome = String(p.nome || ""), tag = p.tag ? String(p.tag).trim() : "", m;
  if ((m = nome.match(TAG_PRE))) { nome = nome.replace(TAG_PRE, ""); tag = tag || cap(m[1]); }
  else if ((m = nome.match(TAG_POS))) { nome = nome.replace(TAG_POS, ""); tag = tag || cap(m[1]); }
  return { nome: nome.trim() || String(p.nome || ""), tag };
}
const nomeNoPedido = p => { const i = info(p); return i.tag ? `${i.nome} (${i.tag})` : i.nome; };

/* ---------- Carrinho ---------- */
const adicionaisPreco = sel => (sel || []).reduce((n, s) => n + Number(s.preco || 0), 0);
const linhaKey = (productId, selecoes) => `${productId}::${selecoes.map(s => `${s.grupoId}:${s.opcaoId}`).sort().join("|")}`;
const qtdDoProduto = id => state.cart.reduce((n, l) => n + (l.productId === id ? l.quantity : 0), 0);

function cartItems() {
  return state.cart.map(line => {
    const p = getProduct(line.productId);
    if (!p) return null;
    return { ...line, p, q: line.quantity, unitPrice: Number(p.preco) + adicionaisPreco(line.selecoes) };
  }).filter(Boolean);
}
const total = () => cartItems().reduce((n, i) => n + i.unitPrice * i.q, 0);
const itemCount = () => cartItems().reduce((n, i) => n + i.q, 0);
// A promoção conta somente produtos da categoria "cookies".
const cookieCount = () => cartItems().reduce((n, i) => n + ((i.p.categoria || "cookies") === "cookies" ? i.q : 0), 0);
function deliveryFee() {
  if (state.mode !== "Entrega" || state.school) return 0;
  if (promoAtiva() && cookieCount() >= MIN_COOKIES) return 0;
  return TAXA;
}
const grandTotal = () => total() + deliveryFee();

function addToCart(p, selecoes, qty = 1) {
  const resta = limiteEstoque(p) - qtdDoProduto(p.id);
  if (resta < qty) {
    toast(resta > 0 ? `Só restam ${resta} ${resta === 1 ? "unidade" : "unidades"} deste item.` : "Você atingiu o limite de estoque deste item.", { kind: "warn" });
    return false;
  }
  const key = linhaKey(p.id, selecoes);
  const ex = state.cart.find(l => l.key === key);
  if (ex) ex.quantity += qty;
  else state.cart.push({ key, productId: p.id, quantity: qty, selecoes: selecoes.map(s => ({ ...s })) });
  cartChanged();
  return true;
}
function changeLine(key, delta) {
  const line = state.cart.find(l => l.key === key);
  const p = line && getProduct(line.productId);
  if (!p) return;
  if (delta > 0 && qtdDoProduto(p.id) >= limiteEstoque(p)) { toast("Você atingiu o limite de estoque deste item.", { kind: "warn" }); return; }
  line.quantity = Math.max(0, line.quantity + delta);
  if (line.quantity === 0) state.cart = state.cart.filter(l => l.key !== key);
  cartChanged();
}

/* ---------- Memória do aparelho (pedido em andamento e dados do cliente) ---------- */
const CART_KEY = "gc-cart-v1", CLIENT_KEY = "gc-cliente-v1", CART_TTL = 6 * 3600 * 1000;
const saveCart = () => store.set(CART_KEY, { t: Date.now(), cart: state.cart });

// Reconstrói o pedido guardado conferindo o cardápio de hoje (itens/opções/estoque podem ter mudado).
function restoreCart() {
  const saved = store.get(CART_KEY);
  if (!saved || !Array.isArray(saved.cart) || Date.now() - (saved.t || 0) > CART_TTL) { store.del(CART_KEY); return; }
  const rebuilt = [];
  for (const line of saved.cart) {
    const p = getProduct(line && line.productId);
    if (!p || !p.disponivel || !configuradoOk(p)) continue;
    const sel = [];
    let ok = true;
    for (const s of (line.selecoes || [])) {
      const g = gruposAtivos(p).map(i => i.grupo).find(g => g.id === s.grupoId);
      const o = g && opcoesAtivas(g).map(i => i.opcao).find(o => o.id === s.opcaoId);
      if (!g || !o) { ok = false; break; }
      sel.push({ grupoId: g.id, grupoNome: g.titulo, opcaoId: o.id, nome: o.nome, preco: Number(o.preco || 0) });
    }
    if (!ok) continue;
    for (const { grupo } of gruposAtivos(p)) {
      const n = sel.filter(s => s.grupoId === grupo.id).length;
      if (n < minimoDe(grupo) || n > maximoDe(grupo, opcoesAtivas(grupo).length)) ok = false;
    }
    if (!ok) continue;
    const quantity = Math.max(1, Math.floor(Number(line.quantity) || 1));
    const key = linhaKey(p.id, sel);
    const ex = rebuilt.find(l => l.key === key);
    if (ex) ex.quantity += quantity; else rebuilt.push({ key, productId: p.id, quantity, selecoes: sel });
  }
  const usado = {};
  state.cart = [];
  for (const l of rebuilt) {
    const lim = limiteEstoque(getProduct(l.productId)), u = usado[l.productId] || 0;
    if (lim - u <= 0) continue;
    l.quantity = Math.min(l.quantity, lim - u);
    usado[l.productId] = u + l.quantity;
    state.cart.push(l);
  }
}
function saveCliente() {
  store.set(CLIENT_KEY, {
    name: $("#customerName").value, phone: $("#customerPhone").value,
    address: $("#address").value, complement: $("#complement").value,
    mode: state.mode, payment: state.payment
  });
}
function restoreCliente() {
  const c = store.get(CLIENT_KEY);
  if (!c) return;
  if (c.name) $("#customerName").value = String(c.name);
  if (c.phone) $("#customerPhone").value = String(c.phone);
  if (c.address) $("#address").value = String(c.address);
  if (c.complement) $("#complement").value = String(c.complement);
  if (c.mode === "Entrega" || c.mode === "Retirada") state.mode = c.mode;
  if (PAGAMENTOS.includes(c.payment)) state.payment = c.payment;
}

/* ---------- Cardápio na tela ---------- */
function stockHTML(p) {
  const lim = limiteEstoque(p);
  if (lim <= 0) return `<span class="stock stock-sold">Esgotado</span>`;
  if (catId(p) !== "cookies") return "";
  const resta = Math.max(0, lim - qtdDoProduto(p.id));
  if (resta <= 3) {
    const txt = resta === 0 ? "Todo o estoque no pedido" : resta === 1 ? "Última unidade" : `Últimas ${resta} unidades`;
    return `<span class="stock stock-low"><svg class="ic" aria-hidden="true"><use href="#i-flame"/></svg>${txt}</span>`;
  }
  return `<span class="stock">${resta} disponíveis</span>`;
}

function mediaHTML(p, nome, eager) {
  const ph = `<div class="ph" aria-hidden="true">${esc(emojiDe(p))}</div>`;
  if (!p.imagem) return ph;
  return `${ph}<img src="${esc(p.imagem)}" alt="Foto de ${esc(nome)}" width="960" height="960" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async">`;
}

// Botão "+" (ou contador) que fica sobre a foto do card.
function addHTML(p) {
  const nome = esc(info(p).nome), lim = limiteEstoque(p);
  if (lim <= 0 || !configuradoOk(p)) return "";
  if (temPersonalizacao(p)) {
    const q = qtdDoProduto(p.id);
    return `<button class="add-btn" type="button" data-action="open-product" data-id="${esc(p.id)}" aria-label="Personalizar ${nome}"><svg class="ic" aria-hidden="true"><use href="#i-plus"/></svg>${q ? `<span class="add-count">${q}</span>` : ""}</button>`;
  }
  const key = linhaKey(p.id, []);
  const line = state.cart.find(l => l.key === key);
  const q = line ? line.quantity : 0;
  if (!q) return `<button class="add-btn" type="button" data-action="quick-add" data-id="${esc(p.id)}" aria-label="Adicionar ${nome} ao pedido"><svg class="ic" aria-hidden="true"><use href="#i-plus"/></svg></button>`;
  const noLimite = qtdDoProduto(p.id) >= lim;
  return `<div class="stepper" role="group" aria-label="Quantidade de ${nome}">
    <button type="button" data-action="line-dec" data-key="${esc(key)}" aria-label="Remover uma unidade de ${nome}"><svg class="ic" aria-hidden="true"><use href="#i-minus"/></svg></button>
    <output>${q}</output>
    <button type="button" data-action="line-inc" data-key="${esc(key)}" aria-label="Adicionar mais uma unidade de ${nome}"${noLimite ? " disabled" : ""}><svg class="ic" aria-hidden="true"><use href="#i-plus"/></svg></button>
  </div>`;
}

function cardHTML(p, i) {
  const { nome, tag } = info(p);
  const sold = limiteEstoque(p) <= 0, invalid = !sold && !configuradoOk(p);
  const preco = temPersonalizacao(p) ? `<span class="from">A partir de</span>${moneyHTML(p.preco)}` : moneyHTML(p.preco);
  const flag = sold ? `<span class="tag tag-sold">Esgotado</span>` : invalid ? `<span class="tag tag-sold">Indisponível</span>` : tag ? `<span class="tag">${esc(tag)}</span>` : "";
  return `<article class="card${sold || invalid ? " is-sold" : ""}" data-id="${esc(p.id)}" data-action="open-product">
    <div class="card-media">${mediaHTML(p, nome, i < 4)}${flag}<div class="add">${addHTML(p)}</div></div>
    <div class="card-body">
      <h4 class="card-title"><button type="button" data-action="open-product" data-id="${esc(p.id)}">${esc(nome)}</button></h4>
      <p class="card-desc">${esc(p.descricao)}</p>
      <div class="card-foot"><span class="price">${preco}</span><span class="stock-slot">${stockHTML(p)}</span></div>
    </div>
  </article>`;
}

function watchImages(root) {
  $$("img", root).forEach(img => {
    if (img.dataset.watched) return;
    img.dataset.watched = "1";
    const ok = () => img.classList.add("is-loaded");
    const bad = () => { img.style.display = "none"; };
    if (img.complete) { img.naturalWidth ? ok() : bad(); }
    else { img.addEventListener("load", ok, { once: true }); img.addEventListener("error", bad, { once: true }); }
  });
}

function renderMenu() {
  const prods = disponiveis();
  const cats = CATS.filter(c => prods.some(p => catId(p) === c.id) || c.mostrarVazia === true);
  $("#countLabel").textContent = prods.length + (prods.length === 1 ? " item disponível" : " itens disponíveis");
  let idx = 0;
  $("#products").innerHTML = cats.map(c => {
    const list = prods.filter(p => catId(p) === c.id);
    const body = list.length
      ? `<div class="grid">${list.map(p => cardHTML(p, idx++)).join("")}</div>`
      : `<div class="empty-cat">Em breve, novidades por aqui. ☕</div>`;
    return `<section class="cat" id="categoria-${esc(c.id)}" data-cat="${esc(c.id)}">
      <div class="cat-head"><h3>${esc(c.icone || "")} ${esc(c.nome)}</h3>${list.length ? `<small>${list.length} ${list.length === 1 ? "item" : "itens"}</small>` : ""}</div>${body}</section>`;
  }).join("");
  if (!cats.length) $("#products").innerHTML = `<div class="empty-all">Hoje estamos sem produtos disponíveis.</div>`;
  $("#tabsTrack").innerHTML = cats.map((c, i) =>
    `<button class="tab" type="button" data-action="go-cat" data-cat="${esc(c.id)}" aria-current="${i === 0}">${c.icone ? `<span aria-hidden="true">${esc(c.icone)}</span>` : ""}${esc(c.nome)}</button>`).join("");
  $("#categoryNav").hidden = cats.length < 2;
  watchImages($("#products"));
  setupSpy();
}

// Atualiza só o que mudou (botões e estoque), sem redesenhar a lista toda.
function refreshCards() {
  const fa = document.activeElement;
  let keep = null;
  if (fa && fa.closest && fa.closest(".add")) keep = { id: fa.closest(".card").dataset.id, act: fa.dataset.action };
  $$(".card").forEach(el => {
    const p = getProduct(el.dataset.id);
    if (!p) return;
    const add = $(".add", el), slot = $(".stock-slot", el);
    if (add) add.innerHTML = addHTML(p);
    if (slot) slot.innerHTML = stockHTML(p);
  });
  if (keep) {
    const c = $(`.card[data-id="${cssId(keep.id)}"]`);
    const act = keep.act === "quick-add" ? "line-inc" : keep.act;
    const t = c && ($(`.add [data-action="${act}"]:not([disabled])`, c) || $(".add button:not([disabled])", c));
    if (t) t.focus({ preventScroll: true });
  }
}

/* ---------- Contadores do pedido ---------- */
let lastCount = 0;
function bump(el) {
  if (!el || reduceMotion()) return;
  el.classList.remove("bump"); void el.offsetWidth; el.classList.add("bump");
}
function updateCartUI() {
  const n = itemCount();
  const top = $("#cartCountTop"), bar = $("#cartCount");
  top.textContent = n; top.classList.toggle("is-zero", n === 0);
  bar.textContent = n; $("#cartTotal").textContent = money(total());
  $("#cartBar").hidden = n === 0;
  if (n > 0 && n !== lastCount) { bump(top); bump(bar); }
  lastCount = n;
}
function cartChanged() {
  saveCart(); updateCartUI(); refreshCards();
  if (state.open === "cart") renderCart();
  if (state.open === "product") renderSheetMeta();
}

/* ---------- Categorias fixas: acompanha a rolagem ---------- */
let spyBound = false;
function setActiveTab(id) {
  const track = $("#tabsTrack");
  $$(".tab").forEach(t => {
    const on = t.dataset.cat === id;
    if (t.getAttribute("aria-current") === String(on)) return;
    t.setAttribute("aria-current", String(on));
    if (on && track.scrollWidth > track.clientWidth)
      track.scrollTo({ left: t.offsetLeft - (track.clientWidth - t.offsetWidth) / 2, behavior: reduceMotion() ? "auto" : "smooth" });
  });
}
function setupSpy() {
  if (spyBound) return;
  spyBound = true;
  let ticking = false;
  const run = () => {
    ticking = false;
    const secs = $$(".cat");
    if (!secs.length) return;
    const nav = $("#categoryNav");
    const offset = (nav.hidden ? 70 : nav.getBoundingClientRect().bottom) + 24;
    let active = secs[0];
    secs.forEach(s => { if (s.getBoundingClientRect().top <= offset) active = s; });
    if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) active = secs[secs.length - 1];
    setActiveTab(active.dataset.cat);
  };
  window.addEventListener("scroll", () => { if (!ticking) { ticking = true; requestAnimationFrame(run); } }, { passive: true });
  window.addEventListener("resize", run);
  run();
}

/* ---------- Capa e rodapé ---------- */
function renderHeroFacts() {
  const min = Math.max(1, Number(CFG_PEDIDO.tempoPreparoMinutos) || 40);
  $("#prepTimeNotice").innerHTML = `<svg class="ic" aria-hidden="true"><use href="#i-clock"/></svg><span>Preparo em cerca de ${min} minutos</span>`;
  const box = $("#homePromo");
  if (promoAtiva()) {
    box.innerHTML = `<svg class="ic" aria-hidden="true"><use href="#i-truck"/></svg><span>Entrega grátis a partir de ${MIN_COOKIES} cookies, num raio de ${RAIO} km</span>`;
    box.hidden = false;
  } else box.hidden = true;
}
function renderFooter() {
  const a = $("#footWhats");
  if (!WHATS) { a.parentElement.hidden = true; return; }
  let txt = "+" + WHATS;
  if (WHATS.startsWith("55") && WHATS.length === 13) txt = `(${WHATS.slice(2, 4)}) ${WHATS.slice(4, 9)}-${WHATS.slice(9)}`;
  else if (WHATS.startsWith("55") && WHATS.length === 12) txt = `(${WHATS.slice(2, 4)}) ${WHATS.slice(4, 8)}-${WHATS.slice(8)}`;
  a.textContent = txt;
  a.href = "https://wa.me/" + WHATS;
}

/* ---------- Janelas (produto e pedido) ---------- */
function dialogEls(which) { return { ov: $("#" + which + "Overlay"), dlg: $("#" + which + "Overlay .dialog") }; }

function openDialog(which) {
  if (state.open) return;
  const { ov, dlg } = dialogEls(which);
  state.lastFocus = document.activeElement;
  $$(".toast").forEach(t => t.remove());
  ov.hidden = false; void ov.offsetWidth; ov.classList.add("is-open");
  document.documentElement.classList.add("is-locked");
  $("#app").inert = true; $("#cartBar").inert = true;
  state.open = which;
  // O botão "voltar" do celular fecha a janela em vez de sair do site.
  try { history.pushState({ gcSheet: which }, ""); state.pushed = true; } catch (e) { state.pushed = false; }
  setTimeout(() => dlg.focus({ preventScroll: true }), 60);
}

function closeDialog(fromPop) {
  if (!state.open) return;
  const { ov } = dialogEls(state.open);
  state.open = null;
  ov.classList.remove("is-open");
  document.documentElement.classList.remove("is-locked");
  $("#app").inert = false; $("#cartBar").inert = false;
  setTimeout(() => { if (!ov.classList.contains("is-open")) ov.hidden = true; }, reduceMotion() ? 0 : 480);
  if (state.pushed) {
    state.pushed = false;
    if (!fromPop) { state.ignorePop++; try { history.back(); } catch (e) { state.ignorePop--; } }
  }
  const f = state.lastFocus; state.lastFocus = null;
  if (f && f.focus && document.contains(f)) f.focus({ preventScroll: true });
}

window.addEventListener("popstate", () => {
  if (state.ignorePop > 0) { state.ignorePop--; return; }
  if (state.open) { state.pushed = false; closeDialog(true); }
});
document.addEventListener("keydown", e => { if (e.key === "Escape" && state.open) closeDialog(); });

/* ---------- Produto: detalhes, quantidade e personalização ---------- */
function openProduct(id) {
  const p = getProduct(id);
  if (!p || state.open) return;
  const { nome, tag } = info(p);
  state.sheet = { id, qty: 1, picks: {} };
  $("#productMedia").innerHTML = mediaHTML(p, nome, true) + (tag ? `<span class="tag">${esc(tag)}</span>` : "");
  watchImages($("#productMedia"));
  $("#productTitle").textContent = nome;
  $("#productDesc").textContent = p.descricao || "";
  $("#productDesc").hidden = !p.descricao;
  renderGroups(p);
  syncGroups(p);
  renderSheetMeta();
  openDialog("product");
  $$(".dialog-product .dialog-scroll, .dialog-product .product-body").forEach(el => { el.scrollTop = 0; });
}

function renderGroups(p) {
  $("#productGroups").innerHTML = gruposAtivos(p).map(({ grupo, index }) => {
    const ops = opcoesAtivas(grupo), min = minimoDe(grupo), max = maximoDe(grupo, ops.length);
    if (!ops.length && min === 0) return "";
    const multi = grupo.tipo === "multipla" && max > 1;
    const regra = grupo.tipo === "multipla"
      ? (min === max ? `Escolha exatamente ${min}.` : min === 0 ? `Escolha até ${max}, se desejar.` : `Escolha de ${min} até ${max}.`)
      : (min === 0 ? "Escolha uma opção, se desejar." : "Escolha uma opção.");
    const lista = ops.map(({ opcao, index: oi }) => {
      const pr = Number(opcao.preco || 0);
      const preco = pr > 0 ? `+ ${money(pr)}` : pr < 0 ? `− ${money(Math.abs(pr))}` : "Incluído";
      return `<button type="button" class="opt${multi ? " opt-multi" : ""}" role="${multi ? "checkbox" : "radio"}" aria-checked="false" data-action="pick" data-g="${index}" data-o="${oi}">
        <span class="opt-mark"><svg class="ic" aria-hidden="true"><use href="#i-check"/></svg></span>
        <span class="opt-name">${esc(opcao.nome)}</span>
        <span class="opt-price${pr > 0 ? " is-extra" : ""}">${preco}</span></button>`;
    }).join("");
    return `<section class="opt-group" data-g="${index}">
      <div class="opt-head"><h3>${esc(grupo.titulo)}</h3><span class="opt-state"></span></div>
      <p class="opt-rule">${regra}</p>
      <div class="opt-list" role="${multi ? "group" : "radiogroup"}" aria-label="${esc(grupo.titulo)}">${lista}</div>
      <p class="opt-error" role="alert"></p></section>`;
  }).join("");
}

function syncGroups(p) {
  gruposAtivos(p).forEach(({ grupo, index }) => {
    const sec = $(`.opt-group[data-g="${index}"]`);
    if (!sec) return;
    const picked = new Set(state.sheet.picks[index] || []);
    const n = opcoesAtivas(grupo).length, min = minimoDe(grupo), max = maximoDe(grupo, n);
    const cheio = max > 1 && picked.size >= max;
    $$(".opt", sec).forEach(b => {
      const on = picked.has(Number(b.dataset.o));
      b.classList.toggle("is-on", on);
      b.setAttribute("aria-checked", String(on));
      b.classList.toggle("is-locked", cheio && !on);
    });
    const ok = picked.size >= min, st = $(".opt-state", sec);
    st.textContent = min === 0 ? "Opcional" : ok ? "Escolhido" : "Obrigatório";
    st.classList.toggle("is-ok", min > 0 && ok);
    sec.classList.remove("has-error");
  });
}

function pick(gi, oi) {
  const s = state.sheet, p = s && getProduct(s.id), g = p && gruposDe(p)[gi];
  if (!g) return;
  const n = opcoesAtivas(g).length, min = minimoDe(g), max = maximoDe(g, n);
  let cur = (s.picks[gi] || []).slice();
  const has = cur.includes(oi);
  if (max <= 1) { if (has) { if (min === 0) cur = []; } else cur = [oi]; }      // escolha única
  else if (has) cur = cur.filter(x => x !== oi);
  else if (cur.length < max) cur.push(oi);
  else { toast(`Você pode escolher até ${max} em "${g.titulo}".`, { kind: "warn" }); return; }
  s.picks[gi] = cur;
  syncGroups(p);
  renderSheetMeta();
}

function sheetSelecoes(p) {
  const out = [];
  gruposAtivos(p).forEach(({ grupo, index }) => {
    (state.sheet.picks[index] || []).slice().sort((a, b) => a - b).forEach(oi => {
      const o = grupo.opcoes[oi];
      if (!o || o.disponivel === false) return;
      out.push({ grupoId: grupo.id, grupoNome: grupo.titulo, opcaoId: o.id, nome: o.nome, preco: Number(o.preco || 0) });
    });
  });
  return out;
}

function renderSheetMeta() {
  const s = state.sheet, p = s && getProduct(s.id);
  if (!p) return;
  const unit = Number(p.preco) + adicionaisPreco(sheetSelecoes(p));
  const sold = limiteEstoque(p) <= 0, invalid = !configuradoOk(p);
  const resta = limiteEstoque(p) - qtdDoProduto(p.id);
  s.qty = Math.max(1, Math.min(s.qty, Math.max(1, resta), 99));
  const bloqueado = sold || invalid || resta <= 0;
  $("#productQty").textContent = s.qty;
  $("#productPrice").innerHTML = temPersonalizacao(p) ? `<span class="from">A partir de</span>${moneyHTML(p.preco)}` : moneyHTML(p.preco);
  $("#productStock").innerHTML = stockHTML(p);
  $("#productTotal").textContent = money(unit * s.qty);
  $("#productTotal").hidden = bloqueado;
  $("#productAdd").setAttribute("aria-disabled", String(bloqueado));
  $("#productAddLabel").textContent = sold ? "Esgotado" : invalid ? "Indisponível" : resta <= 0 ? "Limite no pedido" : "Adicionar";
  $('[data-action="product-dec"]').disabled = s.qty <= 1 || bloqueado;
  $('[data-action="product-inc"]').disabled = s.qty >= Math.min(resta, 99) || bloqueado;
}

function productQty(delta) {
  if (!state.sheet) return;
  state.sheet.qty += delta;
  renderSheetMeta();
}

function productAdd() {
  const s = state.sheet, p = s && getProduct(s.id);
  if (!p || $("#productAdd").getAttribute("aria-disabled") === "true") return;
  let primeiro = null;
  gruposAtivos(p).forEach(({ grupo, index }) => {
    const n = opcoesAtivas(grupo).length, min = minimoDe(grupo), max = maximoDe(grupo, n), q = (s.picks[index] || []).length;
    const msg = q < min ? (min === 1 ? `Escolha uma opção em "${grupo.titulo}".` : `Escolha pelo menos ${min} opções em "${grupo.titulo}".`)
      : q > max ? `Escolha no máximo ${max} em "${grupo.titulo}".` : "";
    if (!msg) return;
    const sec = $(`.opt-group[data-g="${index}"]`);
    sec.classList.add("has-error");
    $(".opt-error", sec).textContent = msg;
    if (!primeiro) primeiro = sec;
  });
  if (primeiro) {
    primeiro.scrollIntoView({ block: "center", behavior: reduceMotion() ? "auto" : "smooth" });
    primeiro.classList.remove("is-shake"); void primeiro.offsetWidth; primeiro.classList.add("is-shake");
    return;
  }
  const qty = s.qty, nome = info(p).nome;
  if (addToCart(p, sheetSelecoes(p), qty)) {
    closeDialog();
    toast(`Adicionado ao pedido: ${qty > 1 ? qty + "× " : ""}${nome}`, { action: "Ver pedido", onAction: openCart });
  }
}

/* ---------- Pedido (carrinho) ---------- */
const rotulo = n => { const t = String(n || "").replace(/^\s*escolha\s+(?:a|o|as|os|um|uma)\s+/i, ""); return t.charAt(0).toUpperCase() + t.slice(1); };
function lineHTML(it) {
  const { nome } = info(it.p);
  const opts = it.selecoes.length
    ? `<div class="line-opts">${it.selecoes.map(op => `<div>${esc(rotulo(op.grupoNome))}: ${esc(op.nome)}${Number(op.preco) !== 0 ? ` (${Number(op.preco) > 0 ? "+ " : "− "}${money(Math.abs(Number(op.preco)))})` : ""}</div>`).join("")}</div>` : "";
  const noLimite = qtdDoProduto(it.p.id) >= limiteEstoque(it.p);
  const thumb = `<div class="ph" aria-hidden="true">${esc(emojiDe(it.p))}</div>` +
    (it.p.imagem ? `<img src="${esc(it.p.imagem)}" alt="" width="128" height="128" loading="lazy" decoding="async">` : "");
  return `<div class="line">
    <div class="line-thumb">${thumb}</div>
    <div><div class="line-name">${esc(nome)}</div>${opts}<div class="line-unit">${money(it.unitPrice)} cada</div></div>
    <div class="line-side">
      <div class="stepper stepper-sm" role="group" aria-label="Quantidade de ${esc(nome)}">
        <button type="button" data-action="line-dec" data-key="${esc(it.key)}" aria-label="Remover uma unidade"><svg class="ic" aria-hidden="true"><use href="#${it.q === 1 ? "i-trash" : "i-minus"}"/></svg></button>
        <output>${it.q}</output>
        <button type="button" data-action="line-inc" data-key="${esc(it.key)}" aria-label="Adicionar uma unidade"${noLimite ? " disabled" : ""}><svg class="ic" aria-hidden="true"><use href="#i-plus"/></svg></button>
      </div>
      <div class="line-total">${money(it.unitPrice * it.q)}</div>
    </div></div>`;
}

function emptyCartHTML() {
  return `<div class="empty-cart"><div class="ic-wrap"><svg class="ic" aria-hidden="true"><use href="#i-bag"/></svg></div>
    <strong>Seu pedido está vazio</strong><p>Escolha seus favoritos no cardápio para começar.</p>
    <button class="btn btn-primary" type="button" data-action="close">Ver cardápio</button></div>`;
}

// Aviso de entrega grátis: mostra quanto falta ou confirma que o pedido já ganhou.
function freebieData() {
  if (!promoAtiva() || state.mode !== "Entrega" || state.school || !itemCount()) return null;
  const n = cookieCount();
  if (n >= MIN_COOKIES) return { done: true, title: "Entrega grátis garantida", sub: `Pedidos com ${MIN_COOKIES} ou mais cookies em um raio de ${RAIO} km.`, pct: 100 };
  const falta = MIN_COOKIES - n;
  return {
    done: false,
    title: n === 0 ? `Entrega grátis a partir de ${MIN_COOKIES} cookies` : `${falta === 1 ? "Falta 1 cookie" : `Faltam ${falta} cookies`} para a entrega grátis`,
    sub: `Vale para pedidos em um raio de ${RAIO} km.`, pct: Math.round(n / MIN_COOKIES * 100)
  };
}
function paintFreebie(box, d) {
  if (!d) { box.innerHTML = ""; return; }
  let el = box.firstElementChild;
  if (!el) {
    box.innerHTML = `<div class="freebie"><p></p><small></small><div class="freebie-bar"><i></i></div></div>`;
    el = box.firstElementChild; void el.offsetWidth;
  }
  el.classList.toggle("is-done", d.done);
  $("p", el).innerHTML = (d.done ? `<svg class="ic" aria-hidden="true"><use href="#i-check"/></svg>` : "") + esc(d.title);
  $("small", el).textContent = d.sub;
  requestAnimationFrame(() => $("i", el).style.setProperty("--p", d.pct + "%"));
}
function renderFreebie() {
  const d = freebieData();
  paintFreebie($("#freebie"), state.step === 1 ? d : null);
  paintFreebie($("#freeNotice"), state.step === 2 ? d : null);
}

function renderBreakdown() {
  const sub = total(), fee = deliveryFee(), free = fee === 0;
  $("#breakdown1").innerHTML = itemCount() ? `<dl><div><dt>Subtotal</dt><dd>${money(sub)}</dd></div></dl>` : "";
  const entrega = state.mode !== "Entrega" ? ""
    : `<div class="${free ? "is-free" : ""}"><dt>Entrega</dt><dd>${state.school ? "Grátis (escola)" : free ? "Grátis" : money(fee)}</dd></div>`;
  $("#breakdown2").innerHTML = `<dl><div><dt>Produtos</dt><dd>${money(sub)}</dd></div>${entrega}<div class="is-total"><dt>Total</dt><dd>${money(grandTotal())}</dd></div></dl>`;
}

function applyStep() {
  const empty = itemCount() === 0, two = state.step === 2 && !empty;
  $("#cartStep1").hidden = two; $("#cartStep2").hidden = !two; $("#cartBack").hidden = !two;
  $("#cartTitle").textContent = two ? "Entrega e pagamento" : "Seu pedido";
  const foot = $(".dialog-foot-cart");
  foot.hidden = empty; foot.classList.toggle("is-send", two);
  $("#cartNext").setAttribute("aria-disabled", String(empty));
  $("#cartNextLabel").innerHTML = two ? `<svg class="ic" aria-hidden="true"><use href="#i-wa"/></svg>Enviar pelo WhatsApp` : "Continuar";
  $(".foot-total span").textContent = two ? "Total" : "Subtotal";
  $("#sheetTotal").textContent = money(empty ? 0 : two ? grandTotal() : total());
}
function renderCartParts() { renderFreebie(); renderBreakdown(); applyStep(); }

function renderCart() {
  const items = cartItems();
  if (!items.length) state.step = 1;
  $("#cartLines").innerHTML = items.length ? items.map(lineHTML).join("") : emptyCartHTML();
  watchImages($("#cartLines"));
  renderCartParts();
}
function openCart() {
  if (state.open) return;
  state.step = 1;
  renderCart();
  openDialog("cart");
  $("#cartScroll").scrollTop = 0;
}
function goStep(n) {
  state.step = n;
  renderCart();
  $("#cartScroll").scrollTop = 0;
  $(".dialog-cart").focus({ preventScroll: true });
}

/* ---------- Entrega, pagamento e dados do cliente ---------- */
function setMode(m) {
  state.mode = m;
  $$("#deliveryBtn,#pickupBtn").forEach(b => b.setAttribute("aria-checked", String(b.dataset.mode === m)));
  $("#deliveryFields").hidden = m !== "Entrega";
  if (m !== "Entrega") setSchool(false, true);
  renderCartParts(); saveCliente();
}
function setSchool(v, silent) {
  state.school = !!v;
  $("#schoolSwitch").setAttribute("aria-checked", String(state.school));
  if (!silent) renderCartParts();
}
function setPayment(pay) {
  state.payment = pay;
  $$(".pay-grid button").forEach(b => b.setAttribute("aria-checked", String(b.dataset.pay === pay)));
  $("#changeField").hidden = pay !== "Dinheiro";
  if (pay !== "Dinheiro") { $("#changeFor").value = ""; clearError("changeFor"); }
  renderBreakdown(); saveCliente();
}
function maskPhone(v) {
  const d = v.replace(/\D/g, "").slice(0, 11);
  if (!d) return "";
  if (d.length <= 2) return `(${d}`;
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

const FIELDS = { address: ["address", "addressError"], changeFor: ["changeFor", "changeForError"], name: ["customerName", "customerNameError"] };
function setError(k, msg) {
  const [i, e] = FIELDS[k], inp = $("#" + i);
  inp.closest(".field").classList.add("has-error");
  $("#" + e).textContent = msg;
  inp.setAttribute("aria-invalid", "true"); inp.setAttribute("aria-describedby", e);
}
function clearError(k) {
  const [i, e] = FIELDS[k], inp = $("#" + i);
  inp.closest(".field").classList.remove("has-error");
  $("#" + e).textContent = "";
  inp.removeAttribute("aria-invalid");
}
function parseMoney(s) {
  const m = String(s).match(/\d[\d.,]*/);
  if (!m) return NaN;
  let t = m[0];
  if (t.includes(",")) t = t.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, "");
  return parseFloat(t);
}
function validate() {
  Object.keys(FIELDS).forEach(clearError);
  const bad = [];
  if (state.mode === "Entrega" && !$("#address").value.trim()) bad.push(["address", "Digite o endereço de entrega."]);
  if (state.payment === "Dinheiro") {
    const v = $("#changeFor").value.trim();
    if (!v) bad.push(["changeFor", "Informe para quanto você precisa de troco."]);
    else { const n = parseMoney(v); if (Number.isFinite(n) && n > 0 && n < grandTotal() - 0.001) bad.push(["changeFor", `O valor precisa ser maior que o total (${money(grandTotal())}).`]); }
  }
  if (!$("#customerName").value.trim()) bad.push(["name", "Digite seu nome."]);
  bad.forEach(([k, m]) => setError(k, m));
  return bad.length ? bad[0][0] : null;
}

/* ---------- Envio do pedido pelo WhatsApp (mesma mensagem de antes) ---------- */
function buildMessage() {
  const name = $("#customerName").value.trim(), phone = $("#customerPhone").value.trim();
  const address = $("#address").value.trim(), complement = $("#complement").value.trim();
  const notes = $("#notes").value.trim(), changeFor = $("#changeFor").value.trim();
  const fee = deliveryFee(), items = cartItems();
  let msg = `*GRAN COOKIES | NOVO PEDIDO*\n\n*ITENS*\n`;
  items.forEach(it => {
    msg += `${it.q}x ${nomeNoPedido(it.p)} - ${money(it.unitPrice * it.q)}\n`;
    it.selecoes.forEach(op => {
      const valor = Number(op.preco) !== 0 ? ` (${Number(op.preco) > 0 ? "+ " : "− "}${money(Math.abs(Number(op.preco)))})` : "";
      msg += `   • ${op.grupoNome}: ${op.nome}${valor}\n`;
    });
  });
  msg += `\n*SUBTOTAL: ${money(total())}*\n`;
  if (state.mode === "Entrega") msg += `*ENTREGA: ${fee === 0 ? "GRÁTIS" : money(fee)}*\n`;
  msg += `*TOTAL: ${money(grandTotal())}*\n\n*RECEBIMENTO*\n${state.mode}\n\n*PAGAMENTO*\n${state.payment}\n`;
  if (state.payment === "Dinheiro") msg += `Troco para: ${changeFor}\n`;
  if (state.mode === "Entrega") {
    msg += `\n*ENDEREÇO*\n${address}\n`;
    if (complement) msg += `Complemento: ${complement}\n`;
    msg += `Entrega em escola: ${state.school ? "Sim" : "Não"}\n`;
  }
  msg += `\n*CLIENTE*\nNome: ${name}\n`;
  if (phone) msg += `WhatsApp: ${phone}\n`;
  if (notes) msg += `Observações: ${notes}\n`;
  if (state.mode === "Entrega" && fee === 0 && promoAtiva() && cookieCount() >= MIN_COOKIES)
    msg += `\n*Entrega gratuita: ${MIN_COOKIES} ou mais cookies, dentro de ${RAIO} km.*\n`;
  msg += `\n------------------------------\nAguardo a confirmação do pedido.\n`;
  return msg;
}
function sendWhatsApp() {
  if (!itemCount()) { toast("Adicione pelo menos um produto ao pedido.", { kind: "warn" }); return; }
  if (!WHATS) { toast("O número de WhatsApp da loja ainda não foi configurado.", { kind: "warn" }); return; }
  const bad = validate();
  if (bad) {
    const inp = $("#" + FIELDS[bad][0]);
    inp.scrollIntoView({ block: "center", behavior: reduceMotion() ? "auto" : "smooth" });
    inp.focus({ preventScroll: true });
    return;
  }
  saveCliente(); saveCart();
  toast("Abrindo o WhatsApp com o seu pedido...");
  window.location.href = "https://wa.me/" + WHATS + "?text=" + encodeURIComponent(buildMessage());
}

/* ---------- Avisos ---------- */
function toast(msg, opt = {}) {
  const box = $("#toasts"), el = document.createElement("div");
  el.className = "toast" + (opt.kind === "warn" ? " toast-warn" : "");
  el.innerHTML = `<span>${esc(msg)}</span>` + (opt.action ? `<button type="button">${esc(opt.action)}</button>` : "");
  let timer;
  const dismiss = () => { clearTimeout(timer); el.classList.add("is-leaving"); setTimeout(() => el.remove(), 260); };
  if (opt.action) $("button", el).addEventListener("click", () => { dismiss(); if (opt.onAction) opt.onAction(); });
  box.appendChild(el);
  while (box.children.length > 3) box.firstElementChild.remove();
  timer = setTimeout(dismiss, opt.ms || (opt.action ? 4500 : 2800));
}

/* ---------- Abertura da marca e música ---------- */
function iniciarAbertura() {
  const splash = $("#splash");
  if (!splash) return;
  try { sessionStorage.setItem("gc-splash", "1"); } catch (e) {}
  setTimeout(() => splash.remove(), 2500);
}
// Música sem botão: tenta tocar sozinha e, se o navegador bloquear, no primeiro toque.
function iniciarMusica() {
  const audio = $("#backgroundMusic");
  if (!audio || !MUSICA || !MUSICA.arquivo) return;
  audio.src = MUSICA.arquivo;
  audio.volume = Math.min(1, Math.max(0, Number(MUSICA.volumeInicial) || 0));
  audio.loop = MUSICA.repetir !== false;
  const tentar = () => { if (!audio.paused) return; const r = audio.play(); if (r && r.catch) r.catch(() => {}); };
  if (MUSICA.tentarAutoplay !== false) tentar();
  if (MUSICA.iniciarAposInteracao !== false) {
    const go = () => { tentar(); document.removeEventListener("pointerdown", go); document.removeEventListener("keydown", go); };
    document.addEventListener("pointerdown", go, { once: true });
    document.addEventListener("keydown", go, { once: true });
  }
}

/* ---------- Cliques e digitação ---------- */
document.addEventListener("click", e => {
  const t = e.target;
  if (t.classList && t.classList.contains("overlay")) { closeDialog(); return; }
  const el = t.closest && t.closest("[data-action]");
  if (!el) return;
  const a = el.dataset.action;
  const idDoCard = () => el.dataset.id || ((el.closest("[data-id]") || {}).dataset || {}).id;
  switch (a) {
    case "open-product": { const id = idDoCard(); if (id) openProduct(id); break; }
    case "quick-add": { const p = getProduct(el.dataset.id); if (p && configuradoOk(p)) addToCart(p, [], 1); break; }
    case "line-inc": changeLine(el.dataset.key, 1); break;
    case "line-dec": changeLine(el.dataset.key, -1); break;
    case "go-cat": { const s = document.getElementById("categoria-" + el.dataset.cat); if (s) s.scrollIntoView({ behavior: reduceMotion() ? "auto" : "smooth", block: "start" }); break; }
    case "open-cart": openCart(); break;
    case "close": closeDialog(); break;
    case "pick": pick(Number(el.dataset.g), Number(el.dataset.o)); break;
    case "product-inc": productQty(1); break;
    case "product-dec": productQty(-1); break;
    case "product-add": productAdd(); break;
    case "cart-next": if (itemCount()) { state.step === 1 ? goStep(2) : sendWhatsApp(); } break;
    case "cart-back": goStep(1); break;
    case "set-mode": setMode(el.dataset.mode); break;
    case "set-pay": setPayment(el.dataset.pay); break;
    case "toggle-school": setSchool(!state.school); break;
    case "no-change": $("#changeFor").value = "Não preciso de troco"; clearError("changeFor"); break;
  }
});

const form = $("#cartStep2");
form.addEventListener("submit", e => e.preventDefault());
form.addEventListener("input", e => {
  if (e.target.id === "customerPhone") e.target.value = maskPhone(e.target.value);
  const k = Object.keys(FIELDS).find(k => FIELDS[k][0] === e.target.id);
  if (k) clearError(k);
  saveCliente();
});

/* ---------- Início ---------- */
restoreCart();
restoreCliente();
renderHeroFacts();
renderFooter();
renderMenu();
setMode(state.mode);
setPayment(state.payment);
setSchool(false, true);
updateCartUI();
iniciarAbertura();
iniciarMusica();

})();
