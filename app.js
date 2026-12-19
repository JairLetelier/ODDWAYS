/* Oddways · núcleo: ayudas, datos (Google Sheets), stock, mensajes, menús y acciones.
   Las pantallas están en vistas.js. */
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const $$ = n => (n < 0 ? '-$' : '$') + Math.abs(n).toLocaleString('es-CL');
const uid = () => 'x' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const store = {
  get: () => { try { return localStorage.getItem('clave') || ''; } catch { return ''; } },
  set: v => { try { localStorage.setItem('clave', v); } catch {} }
};
const num = s => Number(String(s ?? '').replace(/\D/g, '')) || 0;
const din = n => n ? Number(n).toLocaleString('es-CL') : '';
// Escribe los puntos de miles mientras se tipea (18000 -> 18.000) y mantiene el cursor.
function formatea(i) {
  const antes = i.value.slice(0, i.selectionStart).replace(/\D/g, '').length;
  i.value = din(i.value.replace(/\D/g, '').slice(0, 9));
  let n = 0, p = 0;
  while (p < i.value.length && n < antes) { if (/\d/.test(i.value[p])) n++; p++; }
  try { i.setSelectionRange(p, p); } catch {}
}
document.addEventListener('input', e => { if (e.target.classList?.contains('dinero')) formatea(e.target); });

/* ---------- Estado ---------- */
let clave = store.get(), db, tab = 'res', filtro = 'pendiente', ocupado = false, ver = 1, yInicial = 0, q = '', mes = '', fm = 'todo', lim = 20, sub = 'tengo';
let oculto = false; try { oculto = localStorage.getItem('oculto') === '1'; } catch {}
const abiertos = new Set();
const TABS = ['res', 'ped', 'mov', 'stk', 'msj'];

// Recuerda en qué pantalla estabas para volver ahí al recargar.
function guardarVista() { if (db) try { sessionStorage.setItem('vista', JSON.stringify({ tab, sub, filtro, y: scrollY })); } catch {} }
function cargarVista() {
  try {
    const v = JSON.parse(sessionStorage.getItem('vista') || '{}');
    if (TABS.includes(v.tab)) tab = v.tab;
    if (v.tab === 'not') { tab = 'stk'; sub = 'comprar'; }
    if (['tengo', 'comprar'].includes(v.sub)) sub = v.sub;
    if (['pendiente', 'cobrar', 'entregado', 'cancelado'].includes(v.filtro)) filtro = v.filtro;
    yInicial = Number(v.y) || 0;
  } catch {}
}
cargarVista();
addEventListener('pagehide', guardarVista);
document.addEventListener('visibilitychange', () => { if (document.hidden) guardarVista(); });

/* ---------- Diálogos ---------- */
function dialogo({ titulo, texto = '', campo = '', ok = 'Aceptar', peligro = false, dinero = false, modo = 'tel', valor = '', no = 'Cancelar', un = false }) {
  return new Promise(res => {
    const m = $('#modal'), i = $('#mi'), s = $('#ms');
    $('#mt').textContent = titulo; $('#mp').textContent = texto;
    i.hidden = !campo; i.value = valor; i.placeholder = campo; i.classList.toggle('dinero', dinero); i.inputMode = dinero ? 'numeric' : modo; i.maxLength = 300;
    $('#mn').textContent = no; $('#mn').hidden = un; s.textContent = ok; s.className = 'btn ' + (peligro ? 'btn-alert' : 'btn-primary');
    m.hidden = false; if (campo) i.focus();
    const fin = v => { m.hidden = true; s.onclick = $('#mn').onclick = m.onclick = i.onkeydown = null; res(v); };
    s.onclick = () => fin(campo ? i.value : true);
    $('#mn').onclick = () => fin(null);
    m.onclick = e => { if (e.target === m) fin(null); };
    i.onkeydown = e => { if (e.key === 'Enter') s.click(); };
  });
}
function aviso(t) { const m = $('#msg'); m.textContent = t; m.hidden = false; clearTimeout(m.t); m.t = setTimeout(() => m.hidden = true, 3500); }

// Hoja inferior: menús (devuelve la opción elegida) y formularios cortos.
let resHoja = null;
function panel(html) { $('#sh').innerHTML = html; $('#sheet').hidden = false; }
function cerrarPanel(v = null) { $('#sheet').hidden = true; $('#sh').innerHTML = ''; const r = resHoja; resHoja = null; if (r) r(v); }
$('#sheet').onclick = e => {
  const o = e.target.closest('[data-k]');
  if (o) return cerrarPanel(o.dataset.k);
  const a = e.target.closest('[data-a]');
  if (a) return ejecutar(a.dataset.a, a.dataset.id, a);
  if (e.target === $('#sheet') || e.target.closest('[data-x]')) cerrarPanel();
};
// ops: [{k, t, d, i (icono), c (color), peligro}]. grid=true las muestra en 2 columnas con color.
function hoja(titulo, ops, sub = '', grid = false) {
  return new Promise(res => {
    resHoja = res;
    panel(`<div class="grip"></div><div class="row"><h3>${titulo}</h3><button class="x-btn" data-x aria-label="Cerrar">${svg(ICO.x)}</button></div>${sub ? `<p>${sub}</p>` : ''}
      <div class="${grid ? 'qa-g' : 'ops'}">${ops.map(o => `<button class="op ${o.c || ''} ${o.peligro ? 'peligro' : ''} ${o.ancho ? 'ancho' : ''}" data-k="${o.k}"><span class="ic">${svg(o.i)}</span><span><b>${o.t}</b>${o.d ? `<small>${o.d}</small>` : ''}</span></button>`).join('')}</div>
      ${grid ? '' : '<button class="btn btn-ghost btn-block" data-x>Cerrar</button>'}`);
  });
}

/* ---------- Datos y conexión con Google ---------- */
// Copia local: la app abre al instante y se actualiza por detrás.
const copia = {
  get() { try { return JSON.parse(localStorage.getItem('copia')); } catch { return null; } },
  set(j) { try { localStorage.setItem('copia', JSON.stringify({ v: j.v, datos: j.datos })); } catch {} },
  del() { try { localStorage.removeItem('copia'); } catch {} }
};
function adopta(j) {
  db = j.datos; db.notas = db.notas || []; db.stock = db.stock || []; db.ajustes = db.ajustes || {}; ver = Number(j.v) || 1;
  db.pedidos.forEach(p => { try { p.lista = JSON.parse(p.items); } catch { p.lista = []; } p.lista.forEach(i => { i.producto = aliasP(i.producto); }); });
  db.notas.forEach(n => { try { n.lista = JSON.parse(n.items || '[]'); } catch { n.lista = []; } n.lista.forEach(i => { i.producto = aliasP(i.producto); }); });
  db.stock.forEach(c => { try { c.t = JSON.parse(c.tallas) || {}; } catch { c.t = {}; } c.producto = aliasP(c.producto); });
  leeAjustes();
}
async function pedir(accion, datos) {
  if (!API_URL) throw new Error('Falta pegar la URL en config.js');
  // text/plain evita el preflight CORS que Apps Script no admite
  const r = await fetch(API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ clave, accion, datos }) });
  const j = await r.json();
  if (!j.ok) { if (j.error === 'Clave incorrecta') salir(); throw new Error(j.error); }
  return j;
}
let leyendo = null;
async function api(accion, datos) {
  if (leyendo) { try { await leyendo; } catch {} }
  if (ocupado) return false;
  ocupado = true; document.body.style.cursor = 'wait';
  if (accion !== 'leer') aviso('Guardando…');
  try {
    const j = await pedir(accion, datos);
    adopta(j); copia.set(j);
    $('#msg').hidden = true;
    return true;
  } catch (e) {
    aviso(e instanceof TypeError ? 'Sin conexión con Google. Intenta otra vez' : e.message);
    return false;
  } finally { ocupado = false; document.body.style.cursor = ''; }
}
async function hacer(accion, datos) { if (await api(accion, datos)) { render(); return true; } return false; }

const pagosDe = id => db.pagos.filter(p => p.pedidoId === id);
const pagado = id => pagosDe(id).reduce((s, p) => s + Number(p.monto), 0);
const saldo = p => p.precio - pagado(p.id);
const suma = t => db.movs.filter(m => m.tipo === t).reduce((s, m) => s + Number(m.monto), 0);

/* ---------- Fechas, íconos y textos ---------- */
const hoy = () => new Date().toLocaleDateString('sv-SE');
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const dias = f => Math.round((Date.parse(f + 'T00:00:00Z') - Date.parse(hoy() + 'T00:00:00Z')) / 864e5);
const fechaCorta = f => new Date(f + 'T12:00:00').toLocaleDateString('es-CL', { weekday: 'short', day: 'numeric', month: 'short' }).replace(/[.,]/g, '');
const svg = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const WA = 'M17.47 14.38c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.16-.17.2-.35.22-.64.07-.3-.15-1.26-.46-2.39-1.47-.88-.79-1.48-1.76-1.65-2.06-.17-.3-.02-.46.13-.6.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.07-.15-.67-1.61-.92-2.21-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.21 3.07c.15.2 2.1 3.2 5.08 4.49.71.3 1.26.49 1.69.62.71.23 1.36.2 1.87.12.57-.08 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.41-.07-.13-.27-.2-.57-.35zM12.05 2C6.51 2 2 6.5 2 12.04c0 1.77.46 3.5 1.34 5.02L2 22l5.08-1.33a10.02 10.02 0 004.97 1.31h.01c5.54 0 10.04-4.5 10.04-10.04C22.1 6.5 17.6 2 12.05 2zm0 18.29h-.01a8.35 8.35 0 01-4.26-1.17l-.3-.18-3.02.79.81-2.94-.2-.3a8.33 8.33 0 01-1.28-4.45c0-4.6 3.74-8.35 8.35-8.35 2.23 0 4.33.87 5.9 2.45a8.3 8.3 0 012.44 5.9c0 4.6-3.74 8.25-8.43 8.25z';
const waIco = c => `<svg viewBox="0 0 24 24" class="fill ${c || ''}" aria-hidden="true"><path d="${WA}"/></svg>`;
const ICO = {
  cal: 'M7 3v3M17 3v3M4 8h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z',
  bag: 'M6 2L3 6v14a2 2 0 002 2h14a2 2 0 002-2V6l-3-4zM3 6h18',
  clock: 'M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0',
  note: 'M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 012-2h2a2 2 0 012 2M9 5h6M9 12h6M9 16h4',
  check: 'M5 12l5 5 9-10',
  box: 'M21 8l-9-5-9 5m18 0l-9 5m9-5v8l-9 5m0-8l-9-5m9 5v8',
  layers: 'M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5',
  shirt: 'M20.4 3.5L16 2a4 4 0 01-8 0L3.6 3.5a2 2 0 00-1.3 2.2l.6 3.5a1 1 0 001 .8H6v10a2 2 0 002 2h8a2 2 0 002-2V10h2.2a1 1 0 001-.8l.6-3.5a2 2 0 00-1.4-2.2z',
  search: 'M21 21l-4.3-4.3M11 18a7 7 0 1 1 0-14 7 7 0 0 1 0 14z',
  edit: 'M4 20h4L19 9l-4-4L4 16zM14 6l4 4',
  x: 'M6 6l12 12M18 6L6 18',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',
  in: 'M12 5v14M19 12l-7 7-7-7',
  out: 'M12 19V5M5 12l7-7 7 7',
  plus: 'M12 5v14M5 12h14',
  bell: 'M18 8a6 6 0 10-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 01-3.4 0'
};
const PRODUCTOS = ['Polera', 'Polerón', 'Impresión 3D', 'Otro'];
const TIPOS = ['Básica', 'Oversize', 'Husky', 'Mujer', 'Unisex'];
// El producto se guarda como "Polera · Oversize" (categoría + tipo). Nombres antiguos se convierten al cargar.
const ALIAS_P = { 'polera estampada': 'Polera · Básica', 'ropa de mujer': 'Polera · Mujer' };
const aliasP = s => ALIAS_P[String(s ?? '').trim().toLowerCase()] || s;
const splitP = s => { const [c, ...t] = String(s ?? '').split(' · '); return [c || PRODUCTOS[0], t.join(' · ')]; };
const juntaP = (c, t) => (t = String(t || '').trim()) ? c + ' · ' + t : c;
const ordP = (a, b) => PRODUCTOS.indexOf(splitP(a)[0]) - PRODUCTOS.indexOf(splitP(b)[0]) || String(a).localeCompare(b, 'es');
const tiposConocidos = () => [...new Set([...TIPOS, ...(db?.stock || []).map(c => splitP(c.producto)[1]).filter(Boolean)])];
const TIPO = { gasto: 'Gasto', equipo: 'Equipo', aporte: 'Aporte', retiro: 'Retiro' };
const TIPO_LARGO = { gasto: 'Gasto (material)', equipo: 'Equipo (máquinas)', aporte: 'Aporte (plata tuya)', retiro: 'Retiro (para ti)' };
const AYUDA = {
  gasto: 'Material o ropa para vender. Resta de la caja',
  equipo: 'Máquinas. Resta de la caja, no de la ganancia',
  aporte: 'Plata tuya al negocio. No es ganancia',
  retiro: 'Plata que sacas. No es gasto'
};
const tel = s => { let d = String(s ?? '').replace(/\D/g, ''); if (d.length > 9 && d.startsWith('56')) d = d.slice(2); return d; };
const bt = (a, id, t, k = 'btn-soft') => `<button data-a="${a}" data-id="${esc(id)}" class="btn btn-sm ${k}">${t}</button>`;
const linea = i => `${esc(i.cant)} × ${esc(i.producto || 'Polera')}${i.talla ? ' · ' + esc(i.talla) : ''}${i.color ? ' · ' + esc(i.color) : ''}`;
const lineaTxt = i => `${i.cant} × ${i.producto || 'Polera'}${i.talla ? ' · ' + i.talla : ''}${i.color ? ' · ' + i.color : ''}`;

// Montos: con el ojo de la cabecera se ocultan. mon() = cifra con $ pequeño; $h() = texto.
const $h = n => oculto ? '••••••' : $$(n);
function mon(n, signo = false) {
  if (oculto) return '<span class="num">••••••</span>';
  return `<span class="num">${n < 0 ? '−' : signo && n > 0 ? '+' : ''}<i class="cur">$</i>${Math.abs(Math.round(n)).toLocaleString('es-CL')}</span>`;
}

const idTs = id => { const m = /^(?:a_)?x([0-9a-z]{8})/.exec(String(id)); return m ? parseInt(m[1], 36) : 0; };

// Todos los movimientos de plata en orden: pagos (+), aportes (+), gastos, equipos y retiros (−).
function eventos() {
  const nom = id => db.pedidos.find(p => p.id === id)?.nombre || 'Pedido';
  return [
    ...db.pagos.map(p => { const t = (p.monto < 0 ? 'Devolución a ' : 'Pago de ') + nom(p.pedidoId); return { src: 'pago', f: p.fecha, id: p.id, d: Number(p.monto), t, sub: 'Pedido', lbl: t }; }),
    ...db.movs.map(m => ({ src: 'mov', f: m.fecha, id: m.id, d: (m.tipo === 'aporte' ? 1 : -1) * Number(m.monto), t: m.detalle, sub: TIPO[m.tipo] || m.tipo, lbl: (TIPO[m.tipo] || m.tipo) + ' ' + m.detalle }))
  ].map((e, i) => ({ ...e, i, k: /^dev_/.test(e.id) ? Infinity : idTs(e.id) }))
   .sort((a, b) => (a.f > b.f) - (a.f < b.f) || (a.k > b.k) - (a.k < b.k) || a.i - b.i);
}

/* ---------- Stock: lo reservado y lo que falta se calcula siempre desde los pedidos ---------- */
const norm = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim().replace(/\bxxxl\b/g, '3xl').replace(/\bxxl\b/g, '2xl');
// Colores: negro = negra = negros. Solo cambian género y plural (igual que en Code.gs).
const COLOR_ALIAS = { rosa: 'rosado', rosada: 'rosado', rosas: 'rosado', rosados: 'rosado', rosadas: 'rosado', grises: 'gris', azules: 'azul', cafes: 'cafe' };
const normC = s => norm(s).split(' ').map(w => {
  if (COLOR_ALIAS[w]) return COLOR_ALIAS[w];
  if (w.length > 3 && /s$/.test(w)) w = w.slice(0, -1);
  return w.length > 3 ? w.replace(/[oa]$/, '') : w;
}).join(' ');
const COMPRABLES = ['Polera', 'Polerón'];
const ORD_T = ['xxs', 'xs', 's', 'm', 'l', 'xl', '2xl', '3xl'];
const ordT = (a, b) => {
  const x = ORD_T.indexOf(norm(a)), y = ORD_T.indexOf(norm(b));
  if (x >= 0 && y >= 0) return x - y; if (x >= 0) return -1; if (y >= 0) return 1;
  const m = parseFloat(a), n = parseFloat(b); if (!isNaN(m) && !isNaN(n) && m !== n) return m - n;
  return String(a).localeCompare(b, 'es');
};
const cantItem = i => Math.max(1, Math.round(Number(i.cant) || 1));
// Lo que piden los pedidos pendientes (nuevos) de un producto, color y talla.
const demandaDe = (pr, co, ta) => db.pedidos.filter(p => p.estado === 'pendiente' && Number(p.reserva) === 1)
  .reduce((s, p) => s + p.lista.filter(i => norm(i.producto) === norm(pr) && normC(i.color) === normC(co) && norm(i.talla) === norm(ta)).reduce((t, i) => t + cantItem(i), 0), 0);
const tarjetaDe = (pr, co) => (db.stock || []).find(c => norm(c.producto) === norm(pr) && normC(c.color) === normC(co));
function stockCalc(excluir = '') {
  const mapa = {}, porPed = {}, faltas = [], virt = {};
  (db.stock || []).forEach(c => Object.keys(c.t).forEach(lb => { const f = Number(c.t[lb]) || 0; mapa[c.id + '|' + norm(lb)] = { c, lb, F: f, rest: f, res: 0, falta: 0, dem: [] }; }));
  db.pedidos.filter(p => p.estado === 'pendiente' && Number(p.reserva) === 1 && p.id !== excluir)
    .sort((a, b) => idTs(a.id) - idTs(b.id) || (a.id > b.id ? 1 : -1)).forEach(p => p.lista.forEach(it => {
      if (!norm(it.talla)) return;
      let c = tarjetaDe(it.producto, it.color);
      // Prenda sin tarjeta de stock: cuenta como stock 0 y va a Por comprar.
      if (!c) { if (!COMPRABLES.includes(splitP(it.producto)[0]) || !norm(it.color)) return; const vk = norm(it.producto) + '|' + normC(it.color); c = virt[vk] ||= { id: 'v:' + vk, producto: it.producto, color: String(it.color).trim().replace(/^./, m => m.toUpperCase()), t: {}, virtual: true }; }
      const e = mapa[c.id + '|' + norm(it.talla)] ||= { c, lb: c.virtual ? String(it.talla).trim().toUpperCase() : String(it.talla).trim(), F: 0, rest: 0, res: 0, falta: 0, dem: [] };
      const q = cantItem(it), r = Math.min(q, e.rest);
      e.rest -= r; e.res += r; e.falta += q - r;
      e.dem.push({ pid: p.id, nombre: p.nombre, q, res: r, falta: q - r });
      if (q - r) (porPed[p.id] ||= []).push({ n: q - r, txt: `${c.producto} · ${c.color} · ${e.lb}` });
    }));
  Object.values(mapa).forEach(e => { e.quedan = e.rest; if (e.falta) faltas.push(e); });
  faltas.sort((a, b) => ordP(a.c.producto, b.c.producto) || a.c.color.localeCompare(b.c.color, 'es') || ordT(a.lb, b.lb));
  return { mapa, porPed, faltas };
}
let CALC = { porPed: {} };
// Lista Por comprar: una línea por prenda (producto + color + talla) con lo que piden los pedidos y lo que anotas tú.
const llaveP = (p, c, t) => norm(p) + '|' + normC(c) + '|' + norm(t);
function lineasComprar() {
  const L = {};
  stockCalc().faltas.forEach(e => { L[llaveP(e.c.producto, e.c.color, e.lb)] = { key: e.c.id + '|' + norm(e.lb), producto: e.c.producto, color: e.c.color, talla: e.lb, auto: e.falta, dem: e.dem.filter(d => d.falta), manual: 0, notas: [] }; });
  db.notas.forEach(n => n.lista.forEach(i => {
    const k = llaveP(i.producto, i.color, i.talla), c = tarjetaDe(i.producto, i.color);
    const l = L[k] ||= { key: 'm:' + k, producto: i.producto, color: c ? c.color : i.color, talla: i.talla, auto: 0, dem: [], manual: 0, notas: [] };
    l.manual += cantItem(i); l.notas.push(n);
  }));
  return Object.values(L).sort((a, b) => ordP(a.producto, b.producto) || a.color.localeCompare(b.color, 'es') || ordT(a.talla, b.talla));
}
// Baja n de la parte manual de una línea (borra las notas que queden en 0).
async function bajaManual(l, n) {
  for (const nt of l.notas) {
    if (n <= 0) break;
    const q = cantItem(nt.lista[0]), r = Math.min(q, n); n -= r;
    if (q - r <= 0) await api('borrarNota', { id: nt.id });
    else await api('nota', { id: nt.id, texto: 'Manual', items: [{ ...nt.lista[0], cant: String(q - r) }] });
  }
}

/* ---------- Mensajes de WhatsApp: plantillas, datos de cuenta y envío (se guardan en Sheets) ---------- */
const PLANTILLAS = [
  { id: 'listo_saldo', label: 'Listo / Retiro', category: 'Retiro y cobro', body: '¡Hola {nombre}! 🎉 Tu pedido *{producto}* ya está *LISTO* en *ODDWAYS*.\n\nTotal: {total} · Abonado: {pagado}\n*Saldo pendiente a pagar al retirar/enviar: {saldo}*\n\nEntrega: {envio}\nAvísame para coordinar 🙌' },
  { id: 'cuenta', label: 'Datos de cuenta', category: 'Transferencia', body: '¡Hola {nombre}! 👋\nTe comparto los datos para transferir el saldo/abono de tu pedido en *ODDWAYS*:\n\n{datos_cuenta}\n\nSaldo pendiente: *{saldo}*\nCuando transfieras, envíame el comprobante por aquí 🙌' },
  { id: 'envio', label: 'Método de envío', category: 'Despacho', body: '¡Hola {nombre}! 📦\nTu pedido *{producto}* ya está casi listo en *ODDWAYS*.\n\nMétodo de entrega seleccionado:\n*{envio}*\n\n¿Me confirmas si te acomoda o prefieres cambiarlo?' },
  { id: 'confirmacion', label: 'Confirmación', category: 'Pedido', body: '¡Hola {nombre}! ✅\nConfirmamos tu pedido en *ODDWAYS*:\n\n• {producto}\n• Total: {total}\n• Abono recibido: {pagado}\n• Saldo pendiente: *{saldo}*\n\n¡Gracias por confiar en nosotros!' },
  { id: 'recordatorio', label: 'Saldo pendiente', category: 'Cobro', body: '¡Hola {nombre}! Te escribo de *ODDWAYS* para recordarte el saldo pendiente de tu pedido ({producto}):\n\nSaldo por pagar: *{saldo}*\n\nSi necesitas los datos de transferencia o coordinar el envío, avísame 😊' }
];
const ENVIOS = ['Retiro en taller / Metro Maipú', 'Starken (por pagar)', 'Bluexpress (domicilio)', 'Chilexpress (sucursal)'];
const BANCO = { banco: '', tipo: '', numero: '', rut: '', nombre: '', correo: '' };
let AJ = { plantillas: [], banco: { ...BANCO }, envio: ENVIOS[0] };
function leeAjustes() {
  const j = (k, d) => { try { const v = JSON.parse(db.ajustes?.[k]); return v ?? d; } catch { return d; } };
  // Si ya guardaste tus plantillas, se respetan tal cual (también las que borraste).
  const g = j('plantillas', null);
  AJ.plantillas = Array.isArray(g) ? g : PLANTILLAS.map(t => ({ ...t }));
  AJ.banco = { ...BANCO, ...j('banco', {}) };
  AJ.envio = db.ajustes?.envio || ENVIOS[0];
}
async function guardaAjuste(k) {
  if (ver < 6) return aviso('Falta actualizar Code.gs para guardar mensajes');
  const v = k === 'plantillas' ? JSON.stringify(AJ.plantillas) : k === 'banco' ? JSON.stringify(AJ.banco) : AJ.envio;
  return hacer('ajuste', { k, v });
}
function mensaje(tplId, p) {
  const t = AJ.plantillas.find(x => x.id === tplId) || AJ.plantillas[0];
  if (!t) return '';
  const b = AJ.banco, filas = [['Banco', b.banco], ['Tipo', b.tipo], ['N°', b.numero], ['RUT', b.rut], ['Nombre', b.nombre], ['Correo', b.correo]].filter(x => x[1]);
  const cuenta = filas.length ? filas.map(x => x.join(': ')).join('\n') : '(completa tus datos de cuenta en Mensajes WhatsApp)';
  return t.body
    .replace(/\{nombre\}/g, p.nombre).replace(/\{producto\}/g, p.lista.map(lineaTxt).join(' + ') || 'tu pedido')
    .replace(/\{total\}/g, $$(p.precio)).replace(/\{pagado\}/g, $$(pagado(p.id))).replace(/\{saldo\}/g, $$(saldo(p)))
    .replace(/\{envio\}/g, AJ.envio).replace(/\{datos_cuenta\}/g, cuenta);
}
// Devuelve los 9 dígitos del WhatsApp del cliente; si no hay, lo pide y lo guarda en el pedido.
async function telefonoDe(p) {
  let t = tel(p.telefono);
  if (t.length === 9) return t;
  const x = await dialogo({ titulo: 'WhatsApp del cliente', texto: 'Escribe el número de ' + p.nombre + ' (9 dígitos).', campo: '9 1234 5678', ok: 'Guardar' });
  if (!x) return '';
  t = tel(x);
  if (t.length !== 9) { aviso('El número debe tener 9 dígitos'); return ''; }
  if (!await hacer('pedido', { id: p.id, nombre: p.nombre, items: p.lista, precio: p.precio, abono: 0, entrega: p.entrega || '', telefono: t })) return '';
  return t;
}
function copiar(txt) {
  const fin = ok => aviso(ok ? 'Mensaje copiado' : 'No se pudo copiar');
  if (navigator.clipboard?.writeText) return navigator.clipboard.writeText(txt).then(() => fin(true), () => fin(false));
  const a = document.createElement('textarea'); a.value = txt; document.body.appendChild(a); a.select();
  let ok = false; try { ok = document.execCommand('copy'); } catch {}
  a.remove(); fin(ok);
}
async function abrirWA(p, tpl) {
  const t = await telefonoDe(p); if (!t) return;
  window.open('https://wa.me/56' + t + '?text=' + encodeURIComponent(mensaje(tpl, p)), '_blank', 'noopener');
}

/* ---------- Borrador del pedido: no se pierde si el teléfono se bloquea ---------- */
// Vista y borrador viven en la sesión: al bloquear el teléfono siguen ahí; al cerrar la app por completo se empieza en Inicio.
const borr = { get() { try { return JSON.parse(sessionStorage.getItem('borrador')); } catch { return null; } }, set(v) { try { sessionStorage.setItem('borrador', JSON.stringify(v)); } catch {} }, del() { try { sessionStorage.removeItem('borrador'); localStorage.removeItem('borrador'); } catch {} } };
function guardaBorrador(f, pid, id) {
  borr.set({ pid, id, nombre: f.elements.nombre.value, telefono: f.elements.telefono?.value || '', entrega: f.elements.entrega?.value || '', precio: f.elements.precio.value, abono: f.elements.abono?.value || '',
    items: [...f.querySelectorAll('.item')].map(d => Object.fromEntries([...d.querySelectorAll('input,select')].map(i => [i.name, i.value]))) });
}

/* ---------- Acciones de los botones (data-a) ---------- */
async function ejecutar(a, id, el) {
  const p = db.pedidos.find(x => x.id === id);
  if (a === 'abrir') { abiertos.has(id) ? abiertos.delete(id) : abiertos.add(id); pintaLista(); }
  else if (a === 'volver') { borr.del(); render(); }
  else if (a === 'ir') { ir(id); }
  else if (a === 'deben') { tab = 'ped'; filtro = 'cobrar'; lim = 20; render(); scrollTo(0, 0); }
  else if (a === 'irPed') { tab = 'ped'; filtro = 'pendiente'; lim = 20; render(); scrollTo(0, 0); }
  else if (a === 'otra') { $('#items').insertAdjacentHTML('beforeend', itemHTML()); $('#f').dispatchEvent(new Event('input')); }
  else if (a === 'quitar') { const it = document.querySelectorAll('.item'); if (it.length > 1 || $('#f')?.dataset.min === '0') { el.closest('.item').remove(); $('#f').dispatchEvent(new Event('input')); } }
  else if (a === 'sub') { sub = id; render(); }
  else if (a === 'stockNuevo') stockForm();
  else if (a === 'stockEd') stockPanel(id);
  else if (a === 'stQuitar') {
    const c = db.stock.find(x => x.id === id), lb = el.dataset.t; if (!c) return;
    const e = stockCalc().mapa[id + '|' + norm(lb)];
    if (!await dialogo({ titulo: '¿Quitar la talla ' + lb + '?', texto: e && e.rest > 0 ? `Tiene ${e.rest} sin vender: se pierden del stock.` : 'Se quita de este color.', ok: 'Sí, quitar', peligro: true })) return;
    const t = { ...c.t }; delete t[Object.keys(t).find(k => norm(k) === norm(lb))];
    hacer('stock', { id, producto: c.producto, color: c.color, tallas: t });
  }
  else if (a === 'stAddT') {
    const c = db.stock.find(x => x.id === id); if (!c) return;
    let lb = el.dataset.t;
    if (!lb) { lb = ((await dialogo({ titulo: 'Nueva talla', texto: 'Ej: 3XL, 7/8, 12', campo: 'Talla', modo: 'text', ok: 'Agregar' })) || '').trim().slice(0, 12); if (!lb) return; }
    if (Object.keys(c.t).some(x => norm(x) === norm(lb))) return aviso('Esa talla ya existe');
    hacer('stock', { id, producto: c.producto, color: c.color, tallas: { ...c.t, [lb]: demandaDe(c.producto, c.color, lb) } });
  }
  else if (a === 'filtro') { filtro = id; lim = 20; render(); }
  else if (a === 'mas') { lim += 20; pintaLista(); }
  else if (a === 'meses') { mes = hoy().slice(0, 7); render(); scrollTo(0, 0); }
  else if (a === 'recientes') { mes = ''; render(); scrollTo(0, 0); }
  else if (a === 'filtroMov') { fm = id; render(); }
  else if (a === 'mesPrev' || a === 'mesNext') { const [y, m] = mes.split('-').map(Number), d = new Date(y, m - 1 + (a === 'mesNext' ? 1 : -1), 1); mes = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); render(); }
  else if (a === 'abonar') {
    const m = await dialogo({ titulo: 'Abono', texto: '¿Cuánto abonó el cliente?', campo: 'Monto en $', ok: 'Registrar', dinero: true });
    if (m) hacer('pago', { id: uid(), pedidoId: id, monto: num(m) });
  }
  else if (a === 'completo') {
    const f = p.precio - pagado(id);
    if (await dialogo({ titulo: 'Pagó todo', texto: 'Se registrará un pago de ' + $$(f) + '.', ok: 'Registrar' })) hacer('pago', { id: uid(), pedidoId: id, monto: f });
  }
  else if (a === 'estado') {
    const falta = p.estado === 'pendiente' && ver >= 5 ? (stockCalc().porPed[id] || []).reduce((s, x) => s + x.n, 0) : 0;
    if (falta && !await dialogo({ titulo: 'Falta stock', texto: `Te faltan ${falta} ${falta === 1 ? 'prenda' : 'prendas'} para este pedido. ¿Entregar igual?`, ok: 'Sí, entregar' })) return;
    if (p.estado !== 'pendiente') return hacer('estado', { id, estado: 'pendiente' });
    // Al entregar se cobra lo que falta: queda pagado.
    const resta = saldo(p);
    if (resta > 0) {
      if (!await dialogo({ titulo: 'Entregado', texto: 'Se registra el pago de ' + $$(resta) + ' y queda pagado.', ok: 'Entregar' })) return;
      if (!await api('pago', { id: uid(), pedidoId: id, monto: resta })) return;
    }
    hacer('estado', { id, estado: 'entregado' });
  }
  else if (a === 'wa') avisar(p);
  else if (a === 'waTpl') { WAS.tpl = id; pintaWa(); }
  else if (a === 'waCopiar') copiar(mensaje(WAS.tpl, db.pedidos.find(x => x.id === WAS.pid)));
  else if (a === 'waEnviar') { const pp = db.pedidos.find(x => x.id === WAS.pid); if (pp) abrirWA(pp, WAS.tpl); }
  else if (a === 'menu') {
    const k = await hoja(esc(p.nombre), [
      ...(p.estado !== 'cancelado' ? [{ k: 'editar', t: 'Editar pedido', i: ICO.edit }, { k: 'cancelar', t: 'Cancelar pedido', d: 'Devuelve el abono y lo resta de la caja', i: ICO.x }] : []),
      { k: 'borrarPedido', t: 'Eliminar pedido', d: 'Borra el pedido y sus pagos', i: ICO.trash, peligro: true }
    ]);
    if (k) ejecutar(k, id);
  }
  else if (a === 'editar') formPedido(p);
  else if (a === 'cancelar') {
    if (await dialogo({ titulo: '¿Cancelar el pedido?', texto: 'Se devolverá ' + $$(pagado(id)) + ' y se restará de la caja. No se puede deshacer.', ok: 'Sí, cancelar', peligro: true })) hacer('cancelar', { id });
  }
  else if (a === 'borrarPedido') {
    if (await dialogo({ titulo: '¿Eliminar el pedido?', texto: 'Se borran el pedido y sus pagos. La caja cambiará. No se puede deshacer.', ok: 'Sí, eliminar', peligro: true })) { abiertos.delete(id); hacer('borrarPedido', { id }); }
  }
  else if (a === 'borrarPago') {
    if (await dialogo({ titulo: '¿Borrar este pago?', texto: 'La caja cambiará.', ok: 'Sí, borrar', peligro: true })) hacer('borrarPago', { id });
  }
  else if (a === 'movMenu') {
    const m = db.movs.find(x => x.id === id);
    const k = await hoja(esc(m.detalle), [{ k: 'editarMov', t: 'Editar', i: ICO.edit }, { k: 'borrarMov', t: 'Eliminar', i: ICO.trash, peligro: true }]);
    if (k === 'editarMov') movForm(m); else if (k === 'borrarMov') ejecutar('borrarMov', id);
  }
  else if (a === 'comprado') {
    const l = lineasComprar().find(x => x.key === id); if (!l) return;
    const t = await dialogo({ titulo: 'Comprado', texto: `${l.producto} · ${l.color} · ${l.talla}: ¿cuántas compraste?`, campo: 'Cantidad', valor: String(l.auto + l.manual), modo: 'numeric', ok: 'Sumar al stock' });
    const n = Math.round(Number(t)); if (!(n > 0)) return;
    if (!await api('comprado', { id: uid(), producto: l.producto, color: l.color, talla: l.talla, cant: n })) return;
    // Lo comprado cubre primero los pedidos (solo, por la reserva) y lo que sobra descuenta de lo manual.
    await bajaManual(l, Math.max(0, n - l.auto));
    render();
  }
  else if (a === 'compraNueva') compraForm();
  else if (a === 'compraMenu') {
    const l = lineasComprar().find(x => x.key === id); if (!l) return;
    const k = await hoja(esc(l.color + ' · ' + l.talla), [{ k: 'ed', t: 'Cambiar cantidad manual', d: 'Ahora: ' + l.manual, i: ICO.edit }, { k: 'del', t: 'Quitar lo agregado a mano', i: ICO.trash, peligro: true }]);
    if (k === 'del') { await bajaManual(l, l.manual); render(); }
    else if (k === 'ed') {
      const t = await dialogo({ titulo: 'Cantidad manual', texto: `${l.producto} · ${l.color} · ${l.talla}`, campo: 'Cantidad', valor: String(l.manual), modo: 'numeric', ok: 'Guardar' });
      const n = Math.round(Number(t)); if (t !== null && n >= 0) { await bajaManual(l, l.manual - n); render(); }
    }
  }
  else if (a === 'stInc' || a === 'stDec') hacer('stockDelta', { id, talla: el.dataset.t, delta: a === 'stInc' ? 1 : -1 });
  else if (a === 'stSet') {
    const e = stockCalc().mapa[id + '|' + norm(el.dataset.t)]; if (!e) return;
    const t = await dialogo({ titulo: `${e.c.color} · ${e.lb}`, texto: '¿Cuántas quedan libres?', campo: 'Cantidad', valor: String(e.rest), modo: 'numeric', ok: 'Guardar' });
    const n = Math.round(Number(t));
    if (t !== null && n >= 0 && n !== e.rest) hacer('stockDelta', { id, talla: e.lb, delta: n + e.dem.reduce((s, d) => s + d.q, 0) - e.F });
  }
  else if (a === 'stRes') {
    const e = stockCalc().mapa[id + '|' + norm(el.dataset.t)]; if (!e) return;
    dialogo({ titulo: `Reservadas · ${e.c.color} ${e.lb}`, texto: e.dem.map(d => `${d.nombre} ${d.q}${d.falta ? ` (faltan ${d.falta})` : ''}`).join(' · '), ok: 'Cerrar', un: true });
  }
  else if (a === 'stockMenu') {
    const c = db.stock.find(x => x.id === id); if (!c) return;
    const k = await hoja(esc(c.producto + ' · ' + c.color), [{ k: 'stockEditar', t: 'Editar', i: ICO.edit }, { k: 'stockBorrar', t: 'Eliminar', i: ICO.trash, peligro: true }]);
    if (k === 'stockEditar') stockForm(c);
    else if (k === 'stockBorrar' && await dialogo({ titulo: '¿Eliminar esta tarjeta?', texto: 'Los pedidos dejarán de descontar de ella.', ok: 'Sí, eliminar', peligro: true })) hacer('borrarStock', { id });
  }
  else if (a === 'borrarMov') {
    if (await dialogo({ titulo: '¿Eliminar este movimiento?', texto: 'La caja cambiará.', ok: 'Sí, eliminar', peligro: true })) hacer('borrarMov', { id });
  }
  else msjAccion(a, id, el);
}
$('#main').onclick = e => { const b = e.target.closest('[data-a]'); if (b) ejecutar(b.dataset.a, b.dataset.id, b); };

/* ---------- Navegación: barra inferior, menú lateral, botón + ---------- */
const ancho = () => matchMedia('(min-width: 1024px)').matches;
function menu(abrir) {
  $('#drawer').classList.toggle('abierto', abrir); $('#scrim').classList.toggle('on', abrir);
  $('#drawer').setAttribute('aria-hidden', !abrir);
  document.body.style.overflow = abrir ? 'hidden' : '';
}
function ir(t) { if (!db) return; tab = t; menu(false); render(); scrollTo(0, 0); }
$('#nav').onclick = e => {
  const b = e.target.closest('.nb'); if (!b || b.id === 'fab') return;
  if (b.dataset.t === 'menu') menu(true); else ir(b.dataset.t);
};
$('#drawer').onclick = e => { const t = e.target.closest('[data-t]'); if (t) ir(t.dataset.t); };
$('#scrim').onclick = () => menu(false);
document.addEventListener('keydown', e => { if (e.key === 'Escape') menu(false); });
$('#ojo').onclick = () => { oculto = !oculto; try { localStorage.setItem('oculto', oculto ? '1' : '0'); } catch {} aviso(oculto ? 'Montos ocultos' : 'Montos visibles'); if (db) render(); };
addEventListener('resize', (() => { let t; return () => { clearTimeout(t); t = setTimeout(() => { if (ancho()) menu(false); redibuja(); }, 200); }; })());
function redibuja() { if (db && (tab === 'res' || tab === 'mov') && !document.body.classList.contains('enForm')) render(); }

async function fabMenu() {
  const k = await hoja('¿Qué quieres agregar?', [
    { k: 'pedido', t: 'Pedido', d: 'Cliente, productos, abono', i: ICO.shirt, c: 'c-red' },
    { k: 'gasto', t: 'Gasto', d: 'Material, DTF, ropa', i: ICO.bag, c: 'c-amber' },
    ...(ver >= 3 ? [{ k: 'equipo', t: 'Equipo', d: 'Máquinas (no baja ganancia)', i: ICO.layers, c: 'c-purple' }] : []),
    { k: 'aporte', t: 'Aporte', d: 'Plata tuya al negocio', i: ICO.in, c: 'c-wa' },
    { k: 'retiro', t: 'Retiro', d: 'Plata que sacas', i: ICO.out, c: 'c-rose' },
    ...(ver >= 5 ? [{ k: 'stock', t: 'Inventario', d: 'Prendas que tienes', i: ICO.box, c: 'c-sky' }, { k: 'nota', t: 'Por comprar', d: 'Prendas a comprar', i: ICO.note, c: 'c-cyan', ancho: true }] : [])
  ], '', true);
  if (k === 'pedido') formPedido();
  else if (k === 'stock') { tab = 'stk'; sub = 'tengo'; render(); scrollTo(0, 0); stockForm(); }
  else if (k === 'nota') { tab = 'stk'; sub = 'comprar'; render(); scrollTo(0, 0); compraForm(); }
  else if (k) { mes = ''; movForm(null, k); }
}
$('#fab').onclick = $('#fabd').onclick = fabMenu;

/* ---------- Entrar, salir y arrancar ---------- */
function mostrar(dentro) { $('#login').hidden = dentro; $('#app').hidden = !dentro; }
function salir() { borr.del(); copia.del(); menu(false); clave = ''; store.set(''); db = null; yInicial = 0; $('#clave').value = ''; mostrar(false); }
function libre() { return !document.body.classList.contains('enForm') && $('#sheet').hidden && $('#modal').hidden && !document.activeElement?.closest?.('#main input, #main select, #main textarea'); }
async function entrar() {
  const c = copia.get();
  if (c && c.datos && c.datos.pedidos) {
    // Abre al instante con la copia local y actualiza por detrás.
    adopta(c); mostrar(true); render(); restaura();
    leyendo = pedir('leer').then(j => { adopta(j); copia.set(j); if (libre()) { const y = scrollY; render(); scrollTo(0, y); } $('#msg').hidden = true; })
      .catch(e => { if (e.message !== 'Clave incorrecta') aviso(e instanceof TypeError ? 'Sin conexión: mostrando lo último guardado' : e.message); })
      .finally(() => { leyendo = null; });
    aviso('Actualizando…');
    store.set(clave);
    return true;
  }
  if (await api('leer')) { store.set(clave); mostrar(true); render(); restaura(); return true; }
  mostrar(false); return false;
}
function restaura() {
  const bd = borr.get();
  if (bd) { const pe = bd.pid ? db.pedidos.find(x => x.id === bd.pid) : null; if (!bd.pid || pe) formPedido(pe, bd); else borr.del(); }
  else if (yInicial) { scrollTo(0, yInicial); yInicial = 0; }
}
$('#salir').onclick = salir;
$('#fl').onsubmit = e => { e.preventDefault(); clave = $('#clave').value; entrar(); };
$('#wa-p').setAttribute('d', WA);
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

/* ---------- Botón atrás del teléfono: cierra lo abierto o vuelve a la pantalla anterior, sin salir de la app ---------- */
const pilaNav = []; let ultTab = tab, atrasFlag = false, ultSalir = 0;
function marcaTab() {
  if (tab !== ultTab) { if (!atrasFlag) { pilaNav.push(ultTab); if (pilaNav.length > 20) pilaNav.shift(); } ultTab = tab; }
  atrasFlag = false;
}
function cierraAlgo() {
  if (!$('#modal').hidden) { ($('#mn').hidden ? $('#ms') : $('#mn')).click(); return true; }
  if (!$('#sheet').hidden) { cerrarPanel(); return true; }
  if ($('#drawer').classList.contains('abierto') && !ancho()) { menu(false); return true; }
  if (db && document.body.classList.contains('enForm')) { borr.del(); render(); return true; }
  if (db && pilaNav.length) { tab = pilaNav.pop(); atrasFlag = true; render(); scrollTo(0, 0); return true; }
  if (db && tab !== 'res') { tab = 'res'; atrasFlag = true; render(); scrollTo(0, 0); return true; }
  return false;
}
try { history.replaceState({ raiz: 1 }, ''); history.pushState({ app: 1 }, ''); } catch {}
addEventListener('popstate', () => {
  if (!db) return;
  if (cierraAlgo()) { try { history.pushState({ app: 1 }, ''); } catch {} return; }
  // En Inicio sin nada abierto: la primera vez avisa, la segunda sale.
  if (Date.now() - ultSalir < 2500) { history.back(); return; }
  ultSalir = Date.now(); aviso('Desliza otra vez para salir');
  try { history.pushState({ app: 1 }, ''); } catch {}
});
