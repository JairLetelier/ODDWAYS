/* Oddways · pantallas: Inicio, Pedidos, Caja, Stock / Por comprar, Mensajes WhatsApp y formularios. */

const OPC = '<small class="opc">opcional</small>';
const campo = (t, inner, ayuda = '') => `<label class="campo"><span>${t}</span>${inner}${ayuda ? `<em>${ayuda}</em>` : ''}</label>`;
const pct = (a, b) => b > 0 ? Math.min(100, Math.max(0, Math.round(a / b * 100))) : 0;
const fmtWA = t => esc(t).replace(/\*([^*\n]+)\*/g, '<strong>$1</strong>');
const colorDe = s => ['#FF453A', '#F59E0B', '#38BDF8', '#A78BFA', '#25D366', '#F472B6'][[...String(s)].reduce((a, c) => a + c.charCodeAt(0), 0) % 6];

function render() {
  marcaTab(); guardarVista();
  document.body.classList.remove('enForm'); $('#main').classList.remove('angosto');
  document.querySelectorAll('[data-t]').forEach(b => b.classList.toggle('on', b.dataset.t === tab));
  $('#nb-menu').classList.toggle('on', tab === 'mov' || tab === 'msj');
  const np = db.pedidos.filter(p => p.estado === 'pendiente').length;
  const nn = ver >= 5 ? lineasComprar().length : 0;
  [['ped', np], ['stk', nn]].forEach(([k, n]) => ['#bg-', '#nb-'].forEach(pre => { const e = $(pre + k); if (e) { e.textContent = n; e.hidden = !n; } }));
  ({ res: vResumen, ped: vPedidos, mov: vMovs, stk: vStock, msj: vMsj })[tab]();
  if (!$('#sheet').hidden && $('#spn')) stockPanel($('#spn').dataset.id);
}

/* ---------- Gráficos ---------- */
const mw = () => Math.max(300, ($('#main').clientWidth || 390) - 32);
const anchoCaja = () => Math.min(920, mw() - 32);
const anchoVentas = () => Math.min(920, (matchMedia('(min-width: 900px)').matches ? (mw() - 12) / 2 : mw()) - 32);
let pts = [], xs = [], ys = [], gW = 340;
function graficoCaja() {
  const ev = eventos();
  if (!ev.length) return '<div class="card grafico gcaja"><b>Cómo va la caja</b><p class="m">Aún no hay movimientos.</p></div>';
  let s = 0;
  pts = [{ f: ev[0].f, t: 'Inicio', d: 0, s: 0 }, ...ev.map(e => ({ f: e.f, t: e.lbl, d: e.d, s: (s += e.d) }))];
  const W = gW = Math.floor(anchoCaja()), H = W > 520 ? 240 : 180, L = 10, R = 10, T = 20, B = 30;
  const lo = Math.min(...pts.map(p => p.s)), hi = Math.max(...pts.map(p => p.s)), sp = hi - lo || 1;
  const X = i => L + i * (W - L - R) / (pts.length - 1), Y = v => T + (1 - (v - lo) / sp) * (H - T - B);
  xs = pts.map((_, i) => X(i)); ys = pts.map(p => Y(p.s));
  const l = pts.map((_, i) => (i ? 'L' : 'M') + xs[i].toFixed(1) + ' ' + ys[i].toFixed(1)).join('');
  return `<div class="card grafico gcaja"><b>Cómo va la caja</b>
   <div class="gi" id="gi"></div>
   <svg id="gc" viewBox="0 0 ${W} ${H}" role="img" aria-label="Gráfico del total en caja">
    <defs><linearGradient id="gg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FF453A" stop-opacity=".35"/><stop offset="1" stop-color="#FF453A" stop-opacity="0"/></linearGradient></defs>
    ${lo < 0 && hi > 0 ? `<line class="g0" x1="${L}" x2="${W - R}" y1="${Y(0).toFixed(1)}" y2="${Y(0).toFixed(1)}"/>` : ''}
    <path d="${l}L${xs[xs.length - 1].toFixed(1)} ${H - B}L${L} ${H - B}Z" fill="url(#gg)"/>
    <path class="gl" d="${l}"/><circle id="gm" r="5" cx="-9" cy="-9"/>
    ${oculto ? '' : `<text x="${L}" y="${T - 7}">${$$(hi)}</text><text x="${L}" y="${H - B + 12}">${$$(lo)}</text>`}
    <text x="${L}" y="${H - 4}">${esc(pts[0].f)}</text><text x="${W - R}" y="${H - 4}" text-anchor="end">${esc(pts[pts.length - 1].f)}</text>
   </svg></div>`;
}
function activarCaja() {
  const sv = $('#gc'); if (!sv) return;
  const ver = j => {
    const p = pts[j];
    $('#gm').setAttribute('cx', xs[j]); $('#gm').setAttribute('cy', ys[j]);
    $('#gi').innerHTML = `<b>${$h(p.s)}</b><small>${esc(p.f)} · ${esc(p.t)}${p.d && !oculto ? ' · ' + (p.d > 0 ? '+' : '−') + $$(Math.abs(p.d)) : ''}</small>`;
  };
  const mover = e => {
    const r = sv.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * gW;
    let j = 0; xs.forEach((v, i) => { if (Math.abs(v - x) < Math.abs(xs[j] - x)) j = i; });
    ver(j);
  };
  sv.onpointerdown = sv.onpointermove = mover;
  ver(pts.length - 1);
}
function graficoVentas() {
  const D = 864e5, lunes = f => { const t = Date.parse(f + 'T00:00:00Z'); return t - ((new Date(t).getUTCDay() + 6) % 7) * D; };
  const por = {};
  db.pagos.forEach(p => { const k = lunes(p.fecha); por[k] = (por[k] || 0) + Number(p.monto); });
  const ks = Object.keys(por).map(Number);
  if (!ks.length) return '<div class="card grafico gventas"><b>Ventas por semana</b><p class="m">Aún no hay pagos.</p></div>';
  const fin = Math.max(lunes(hoy()), ...ks), ini = Math.max(Math.min(...ks), fin - 7 * 7 * D);
  const sem = []; for (let t = ini; t <= fin; t += 7 * D) sem.push({ t, v: por[t] || 0 });
  const W = Math.floor(anchoVentas()), H = 170, T = 26, B = 26, n = sem.length, w = (W - 20) / n, bw = Math.min(w * .6, W > 520 ? 56 : 40), mx = Math.max(...sem.map(s => s.v), 1);
  const k = v => oculto ? '' : Math.abs(v) >= 1000 ? '$' + (Math.round(v / 100) / 10).toLocaleString('es-CL') + 'k' : $$(v);
  const barras = sem.map((s, i) => {
    const h = Math.max(s.v, 0) / mx * (H - T - B), x = 10 + i * w + (w - bw) / 2, y = H - B - h, d = new Date(s.t).toISOString();
    return `<rect class="gb${i === n - 1 ? ' hoy' : ''}" x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(h, 1).toFixed(1)}" rx="5"/>
      <text x="${(x + bw / 2).toFixed(1)}" y="${(y - 5).toFixed(1)}" text-anchor="middle">${k(s.v)}</text>
      <text x="${(x + bw / 2).toFixed(1)}" y="${H - 8}" text-anchor="middle">${d.slice(8, 10)}/${d.slice(5, 7)}</text>`;
  }).join('');
  return `<div class="card grafico gventas"><b>Ventas por semana</b><small class="sub">Cobrado por semana. Barra clara: esta semana.</small>
   <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Ventas por semana">${barras}</svg></div>`;
}

/* ---------- Inicio ---------- */
const stat = (ic, cls, t, v, n, a = '') => {
  const inner = `<span class="ic ${cls}">${svg(ICO[ic])}</span><div><small>${t}</small><b class="big">${v}</b><small class="dim">${n}</small></div>`;
  return a ? `<button class="stat" data-a="${a}">${inner}</button>` : `<div class="stat">${inner}</div>`;
};
function vResumen() {
  const cobrado = db.pagos.reduce((s, p) => s + Number(p.monto), 0);
  const gastos = suma('gasto'), equipos = suma('equipo');
  const porCobrar = db.pedidos.filter(p => p.estado !== 'cancelado').reduce((s, p) => s + p.precio - pagado(p.id), 0);
  const entregar = db.pedidos.filter(p => p.estado === 'pendiente').length;
  const mk = hoy().slice(0, 7), [y, mm] = mk.split('-').map(Number), pd = new Date(y, mm - 2, 1);
  const pk = pd.getFullYear() + '-' + String(pd.getMonth() + 1).padStart(2, '0'), nomPrev = MESES[pd.getMonth()];
  const cobMes = k => db.pagos.filter(p => String(p.fecha).slice(0, 7) === k).reduce((s, p) => s + Number(p.monto), 0);
  const gasMes = k => db.movs.filter(x => x.tipo === 'gasto' && String(x.fecha).slice(0, 7) === k).reduce((s, x) => s + Number(x.monto), 0);
  const c = cobMes(mk), g = gasMes(mk), cp = cobMes(pk);
  let cmp = c > 0 ? nomPrev + ': sin ventas para comparar' : 'Aún no hay ventas este mes';
  if (cp > 0) { const pc = Math.round((c - cp) / cp * 100); cmp = `<b class="${pc >= 0 ? 'mas' : 'menos'}">${pc >= 0 ? '▲' : '▼'} ${Math.abs(pc)}%</b> vs ${nomPrev}${oculto ? '' : ` (${$$(cp)} cobrado)`}`; }
  const caja = cobrado + suma('aporte') - gastos - equipos - suma('retiro');
  const qa = (a, id, ic, t, cls) => `<button class="qa-b" data-a="${a}" data-id="${id}"><span class="ic ${cls}">${ic}</span>${t}</button>`;
  $('#main').innerHTML = `<div class="pg tit"><div><h1>Inicio</h1><p>${new Date().toLocaleDateString('es-CL', { weekday: 'long', day: 'numeric', month: 'long' }).replace(',', '')}</p></div><span class="pill">${svg(ICO.cal)}${MESES[mm - 1]}</span></div>
    <div class="res"><div class="card hero"><div class="row"><small>Total en caja</small><span class="pill neto">Neto</span></div><div class="big">${mon(caja)}</div>
      <div class="hero-l"><div><small>Invertido</small><b>${mon(gastos + equipos)}</b></div><div><small>Ganancia</small><b class="${cobrado - gastos >= 0 ? 'mas' : 'menos'}">${mon(cobrado - gastos)}</b></div></div></div>
    <div class="qa">${qa('nuevo', '', svg(ICO.plus), 'Nuevo', 'c-red')}${qa('ir', 'msj', waIco(), 'Avisar', 'c-wa')}${qa('deben', '', svg(ICO.clock), 'Cobros', 'c-amber')}${qa('ir', 'stk', svg(ICO.box), 'Inventario', 'c-sky')}</div>
    <div class="g g2">${stat('clock', 'c-amber', 'Por cobrar', mon(porCobrar), 'Ver detalle', 'deben')}${stat('box', 'c-sky', 'Por entregar', entregar, 'Ver pedidos', 'irPed')}</div>
    <div class="card mes"><div class="row"><b>Mes</b><span class="pill">${MESES[mm - 1]}</span></div>
      <div class="mes-g"><div class="mini"><small>Cobrado</small><span class="mv">${mon(c)}</span></div><div class="mini"><small>Gastos</small><span class="mv">${mon(g)}</span></div><div class="mini"><small>Ganancia</small><span class="mv ${c - g >= 0 ? 'mas' : 'menos'}">${mon(c - g)}</span></div></div>
      <div class="cmp">${cmp}</div></div>
    ${graficoCaja()}${graficoVentas()}</div>
    <button id="act" class="btn btn-soft btn-block" style="margin-top:12px">Actualizar</button>`;
  $('#act').onclick = () => hacer('leer');
  activarCaja();
}

/* ---------- Pedidos ---------- */
function pillEntrega(p) {
  if (!p.entrega) return '';
  if (p.estado !== 'pendiente') return `<span class="pill">${svg(ICO.cal)}Entrega ${esc(fechaCorta(p.entrega))}</span>`;
  const d = dias(p.entrega);
  const [k, t] = d < 0 ? ['bad', `Atrasado ${-d} ${-d === 1 ? 'día' : 'días'}`] : d === 0 ? ['warn', 'Entrega hoy'] : d === 1 ? ['warn', 'Entrega mañana']
    : [d <= 3 ? 'warn' : '', 'Entrega ' + fechaCorta(p.entrega)];
  return `<span class="pill ${k}"><i class="dot"></i>${esc(t)}</span>`;
}
const avatar = n => { const c = colorDe(n); return `<span class="av" style="color:${c};background:${c}22">${esc((n || '?').trim().charAt(0).toUpperCase())}</span>`; };

function tarjetaPedido(p) {
  const pg = pagado(p.id), falta = p.precio - pg, c = p.estado === 'cancelado', ab = abiertos.has(p.id);
  const fs = (CALC.porPed[p.id] || []).reduce((s, x) => s + x.n, 0);
  const estado = c ? '<span class="pill no">Cancelado · abono devuelto</span>' : falta > 0 ? `<span class="pill debe">${$h(pg)} pagado · Falta ${$h(falta)}</span>` : '<span class="pill ok">Pagado</span>';
  const resumen = p.lista.length ? linea(p.lista[0]) + (p.lista.length > 1 ? ` +${p.lista.length - 1} más` : '') : 'Sin productos';
  const detalle = !ab ? '' : `<div class="det" data-a="x">
    ${p.lista.map(i => `<div class="lin"><b>${linea(i)}</b>${i.estampado ? `<small>${esc(i.estampado)}</small>` : ''}</div>`).join('')}
    ${(CALC.porPed[p.id] || []).map(f => `<div class="lin falta"><b>Falta ${f.n}</b><small>${esc(f.txt)}</small></div>`).join('')}
    <div class="pagos">${pagosDe(p.id).map(x => `<div class="row"><small>${esc(x.fecha)} ${x.monto < 0 ? 'Devolución' : 'Pago'} ${$h(Number(x.monto))}</small>${c ? '' : `<button class="x-pago" data-a="borrarPago" data-id="${esc(x.id)}" aria-label="Borrar pago">✕</button>`}</div>`).join('')}</div>
    ${c ? '' : `<div class="acc">${falta > 0 ? bt('abonar', p.id, 'Abono', 'btn-soft span2') : ''}
      ${bt('estado', p.id, p.estado === 'pendiente' ? 'Entregado' : 'Volver a pendiente', 'btn-soft span2')}</div>`}
    ${bt('menu', p.id, 'Más ⋯', 'btn-ghost btn-block mas-op')}</div>`;
  const barra = c || p.precio <= 0 ? '' : `<div class="pb"><div class="pb-t"><small>${falta > 0 ? 'Abonado ' + pct(pg, p.precio) + '%' : 'Pagado completo'}</small><small>${falta > 0 ? 'Falta ' + $h(falta) : ''}</small></div><div class="pbar ${falta > 0 ? '' : 'listo'}"><i style="width:${pct(pg, p.precio)}%"></i></div></div>`;
  const pie = ver >= 3 && p.estado === 'pendiente' ? `<div class="pie"><span>${svg(ICO.bell)}Notificación directa</span><button class="btn-wa btn-sm" data-a="wa" data-id="${esc(p.id)}">${waIco()}Avisar</button></div>` : '';
  return `<div class="card ped ${ab ? 'abierto' : ''}" data-a="abrir" data-id="${esc(p.id)}">
    <div class="ph">${avatar(p.nombre)}<div class="pi"><b class="pn">${esc(p.nombre)}</b><small>${resumen}</small></div>
      <div class="pr"><b class="pp">${$h(p.precio)}</b><span class="chev"></span></div></div>
    ${barra}<div class="pst">${estado}${pillEntrega(p)}${fs && p.estado === 'pendiente' ? `<span class="pill bad">Falta stock · ${fs}</span>` : ''}</div>${detalle}${pie}</div>`;
}
function grupo(p) {
  if (!p.entrega) return 'Sin fecha';
  const d = dias(p.entrega);
  return d < 0 ? 'Atrasados' : d === 0 ? 'Hoy' : d === 1 ? 'Mañana' : d <= 7 ? 'Esta semana' : 'Más adelante';
}
function tarjetaDeuda(p) {
  const pg = pagado(p.id), falta = p.precio - pg;
  return `<div class="card"><div class="ph">${avatar(p.nombre)}<div class="pi"><b class="pn">${esc(p.nombre)}</b><small>${esc(p.fecha)} · pedido de ${$h(p.precio)}</small></div><b class="pp deuda">${$h(falta)}</b></div>
    <div class="pst"><span class="pill debe">Pagado ${$h(pg)}</span>${pillEntrega(p)}${p.estado === 'entregado' ? '<span class="pill ok">Entregado</span>' : ''}</div>
    <div class="acc">${bt('abonar', p.id, 'Abono')}${ver >= 3 ? `<button class="btn-wa btn-sm span2" data-a="wa" data-id="${esc(p.id)}">${waIco()}Avisar</button>` : ''}</div></div>`;
}
function pintaLista() {
  CALC = ver >= 5 ? stockCalc() : { porPed: {} };
  const k = q.trim().toLowerCase();
  const coincide = p => !k || (p.nombre + ' ' + p.lista.map(i => (i.producto || '') + ' ' + (i.estampado || '')).join(' ')).toLowerCase().includes(k);
  let html = '', mas = 0;
  if (filtro === 'cobrar') {
    const l = db.pedidos.filter(p => p.estado !== 'cancelado' && saldo(p) > 0 && coincide(p)).sort((a, b) => (a.fecha > b.fecha) - (a.fecha < b.fecha));
    const total = l.reduce((s, p) => s + saldo(p), 0);
    html = `<div class="card hero chico"><small>Total por cobrar</small><div class="big">${mon(total)}</div></div><div class="rej">${l.map(tarjetaDeuda).join('')}</div>`;
    if (!l.length) html = `<div class="vacio">${k ? 'No encontré pedidos con ese nombre.' : 'Nadie te debe plata. 🎉'}</div>`;
  } else {
    const lista = db.pedidos.filter(p => p.estado === filtro && coincide(p)).reverse();
    if (filtro === 'pendiente') {
      const gr = {};
      lista.forEach(p => (gr[grupo(p)] ||= []).push(p));
      ['Atrasados', 'Hoy', 'Mañana', 'Esta semana', 'Más adelante', 'Sin fecha'].filter(g => gr[g]).forEach(g => {
        gr[g].sort((a, b) => { const x = a.entrega || '', y = b.entrega || ''; return x > y ? 1 : x < y ? -1 : 0; });
        html += `<div class="grp"><span>${g}</span><small>${gr[g].length}</small></div><div class="rej">` + gr[g].map(tarjetaPedido).join('') + '</div>';
      });
    } else {
      // Entregados y cancelados: solo los últimos; el resto sigue guardado en Sheets.
      html = '<div class="rej">' + lista.slice(0, lim).map(tarjetaPedido).join('') + '</div>';
      mas = lista.length - lim;
    }
    if (!lista.length) html = `<div class="vacio">${k ? 'No encontré pedidos con ese nombre.' : 'No hay pedidos aquí.'}</div>`;
    if (mas > 0) html += `<button class="btn btn-soft btn-block" data-a="mas" style="margin-top:12px">Ver más (${mas})</button>`;
  }
  $('#lista').innerHTML = html;
}
function vPedidos() {
  const n = e => e === 'cobrar' ? db.pedidos.filter(p => p.estado !== 'cancelado' && saldo(p) > 0).length : db.pedidos.filter(p => p.estado === e).length;
  $('#main').innerHTML = `<div class="pg tit"><h1>Pedidos</h1>${ver >= 3 ? `<button class="btn-wa btn-sm" data-a="ir" data-id="msj">${waIco()}Plantillas</button>` : ''}</div>
    <label class="busca">${svg(ICO.search)}<input id="q" type="search" placeholder="Buscar por nombre" value="${esc(q)}"></label>
    <div class="pills-s">${[['pendiente', 'Pendientes'], ['cobrar', 'Por cobrar'], ['entregado', 'Entregados'], ['cancelado', 'Cancelados']]
      .map(([v, t]) => `<button data-a="filtro" data-id="${v}" class="${filtro === v ? 'on' : ''}">${t}${n(v) && v !== 'cancelado' && v !== 'entregado' ? `<em>${n(v)}</em>` : ''}</button>`).join('')}</div>
    <div id="lista"></div>`;
  $('#q').oninput = e => { q = e.target.value; pintaLista(); };
  pintaLista();
}

const itemHTML = (i = {}) => `<div class="item">
  <div class="item-h"><b class="item-t"></b><button type="button" class="btn btn-ghost btn-sm" data-a="quitar">Quitar</button></div>
  <div class="item-p">${campo('Producto', `<select name="producto">${PRODUCTOS.map(x => `<option${splitP(i.producto)[0] === x ? ' selected' : ''}>${x}</option>`).join('')}</select>`)}
  ${campo('Tipo' + OPC, `<input name="tipo" placeholder="Ej: Oversize" list="dl-tp" autocomplete="off" maxlength="20" value="${esc(i.tipo ?? splitP(i.producto)[1])}">`)}</div>
  <div class="item-g">
    ${campo('Talla', `<input name="talla" placeholder="Ej: M" list="dl-t" autocomplete="off" value="${esc(i.talla)}">`)}
    ${campo('Color', `<input name="color" placeholder="Ej: Negro" list="dl-c" autocomplete="off" value="${esc(i.color)}">`)}
    ${campo('Cant.', `<input name="cant" type="number" min="1" inputmode="numeric" required value="${esc(i.cant || 1)}">`)}
  </div>
  ${campo('Detalle' + OPC, `<input name="estampado" placeholder="Ej: Polera de Sonic" value="${esc(i.estampado)}">`)}
  <small class="pista"></small>
</div>`;

// Sugerencias de color/talla desde el Stock y aviso de cuánto queda mientras se llena el pedido.
// Lee un producto del formulario: "producto" queda como "Polera · Tipo".
const datoItem = d => { const o = Object.fromEntries([...d.querySelectorAll('input,select')].map(i => [i.name, i.value.trim()])); o.producto = juntaP(o.producto, o.tipo); delete o.tipo; return o; };
function pistasStock(f, excluir) {
  if (ver < 5) return;
  const dato = datoItem;
  const pinta = () => {
    const calc = stockCalc(excluir);
    f.querySelectorAll('.item').forEach(d => {
      const it = dato(d), c = tarjetaDe(it.producto, it.color), el = d.querySelector('.pista');
      if (!norm(it.talla) || !norm(it.color) || (!c && !COMPRABLES.includes(splitP(it.producto)[0]))) { el.textContent = ''; el.className = 'pista'; return; }
      const e = c ? calc.mapa[c.id + '|' + norm(it.talla)] : null, quedan = e ? e.rest : 0, q = cantItem(it);
      el.textContent = quedan >= q ? `Quedan ${quedan}` : `Quedan ${quedan} · faltarán ${q - quedan} (irán a Por comprar)`;
      el.className = 'pista ' + (quedan >= q ? 'ok' : 'bad');
    });
  };
  const listas = d => {
    const it = dato(d);
    $('#dl-tp').innerHTML = tiposConocidos().map(t => `<option value="${esc(t)}">`).join('');
    $('#dl-c').innerHTML = db.stock.filter(c => norm(c.producto) === norm(it.producto)).map(c => `<option value="${esc(c.color)}">`).join('');
    const c = tarjetaDe(it.producto, it.color);
    $('#dl-t').innerHTML = c ? Object.keys(c.t).sort(ordT).map(t => `<option value="${esc(t)}">`).join('') : '';
  };
  f.addEventListener('input', pinta); f.addEventListener('change', pinta);
  f.addEventListener('focusin', e => { const d = e.target.closest('.item'); if (d) listas(d); });
  pinta();
}
function formPedido(p, b) {
  const id = b ? b.id : p ? p.id : uid();
  document.body.classList.add('enForm'); $('#main').classList.add('angosto'); scrollTo(0, 0);
  $('#main').innerHTML = `<div class="pg"><button class="btn btn-ghost btn-sm" data-a="volver">‹ Volver</button><h1>${p ? 'Editar pedido' : 'Nuevo pedido'}</h1></div>
    <form id="f" class="form">
    <h3 class="sec" style="border:0;padding:0;margin:0">Cliente</h3>
    ${campo('Nombre', `<input name="nombre" placeholder="Ej: Gabriela" required value="${esc(p?.nombre)}">`)}
    ${ver >= 3 ? campo('WhatsApp' + OPC, `<input name="telefono" type="tel" inputmode="tel" placeholder="9 1234 5678" value="${esc(p?.telefono)}">`, 'Para avisarle') : ''}
    <h3 class="sec">Productos</h3>
    <div id="items" class="items">${(p?.lista.length ? p.lista : [{}]).map(itemHTML).join('')}</div><datalist id="dl-c"></datalist><datalist id="dl-t"></datalist><datalist id="dl-tp"></datalist>
    <button type="button" class="btn btn-soft btn-block" data-a="otra">+ Producto</button>
    <h3 class="sec">Entrega y pago</h3>
    ${ver >= 2 ? campo('Entrega' + OPC, `<input name="entrega" type="date" value="${esc(p?.entrega)}">`) : ''}
    ${campo('Total ($)', `<input name="precio" class="dinero" inputmode="numeric" placeholder="Ej: 18.000" required value="${din(p?.precio)}">`, 'Todo el pedido')}
    ${campo('Abono ($)' + OPC, '<input name="abono" class="dinero" inputmode="numeric" placeholder="Ej: 5.000">', p ? `Pagado ${$$(pagado(p.id))} · Falta ${$$(p.precio - pagado(p.id))}` : 'Si ya pagó algo')}
    </form>
    <div class="barra-form"><button form="f" class="btn btn-primary btn-block">Guardar</button></div>`;
  const fb = $('#f');
  if (b) {
    for (const k of ['nombre', 'telefono', 'entrega', 'precio', 'abono']) if (fb.elements[k]) fb.elements[k].value = b[k] || '';
    if (b.items?.length) $('#items').innerHTML = b.items.map(itemHTML).join('');
  }
  const guarda = () => guardaBorrador(fb, p ? p.id : '', id);
  fb.addEventListener('input', guarda); fb.addEventListener('change', guarda);
  pistasStock(fb, id);
  fb.onsubmit = async e => {
    e.preventDefault();
    const f = e.target;
    const items = [...f.querySelectorAll('.item')].map(datoItem);
    const t = f.elements.telefono ? tel(f.elements.telefono.value) : '';
    if (f.elements.telefono && f.elements.telefono.value.trim() && t.length !== 9) return aviso('El WhatsApp debe tener 9 dígitos');
    const abono = num(f.elements.abono?.value);
    filtro = p ? p.estado : 'pendiente'; tab = 'ped'; q = '';
    const ok = await hacer('pedido', { id, nombre: f.elements.nombre.value, items, precio: num(f.elements.precio.value), abono: p ? 0 : abono, entrega: f.elements.entrega?.value || '', telefono: t });
    if (ok && p && abono > 0) await hacer('pago', { id: uid(), pedidoId: id, monto: abono });
    if (ok) { borr.del(); abiertos.add(id); render(); }
  };
}

/* ---------- Stock ---------- */
function vStock() {
  const nn = ver >= 5 ? lineasComprar().length : 0;
  $('#main').innerHTML = `<div class="pg tit"><h1>Inventario</h1>${ver >= 5 ? `<button class="btn btn-primary btn-sm" data-a="${sub === 'tengo' ? 'stockNuevo' : 'compraNueva'}">${sub === 'tengo' ? '+ Nuevo' : '+ Agregar'}</button>` : ''}</div>` + (ver < 5 ? '<div class="vacio">Para usar el stock hay que actualizar Code.gs (pasos en LEEME).</div>' : `
    <div class="seg">${[['tengo', 'Inventario'], ['comprar', 'Por comprar']].map(([v, t]) => `<button data-a="sub" data-id="${v}" class="${sub === v ? 'on' : ''}">${t}${v === 'comprar' && nn ? `<em>${nn}</em>` : ''}</button>`).join('')}</div>
    <div id="sb"></div>`);
  if (ver >= 5) (sub === 'comprar' ? vComprar : vTengo)();
}
const COLORES = { negro: '#111418', negra: '#111418', blanco: '#F4F5F7', blanca: '#F4F5F7', gris: '#8C93A1', rojo: '#EF4444', roja: '#EF4444', azul: '#3B82F6', celeste: '#7DD3FC', verde: '#22C55E', rosado: '#F9A8D4', rosa: '#F9A8D4', amarillo: '#FACC15', morado: '#A78BFA', naranja: '#FB923C', cafe: '#92643C', beige: '#E7D8B8', burdeos: '#7F1D1D', lila: '#C4B5FD', turquesa: '#2DD4BF' };
const swatch = c => COLORES[norm(c)] || colorDe(c);
function vTengo() {
  const calc = stockCalc(), cs = [...db.stock].sort((a, b) => ordP(a.producto, b.producto) || a.color.localeCompare(b.color, 'es'));
  let html = '', prod = '';
  cs.forEach(c => {
    if (c.producto !== prod) { prod = c.producto; html += `<div class="grp"><span>${esc(prod)}</span></div>`; }
    const es = Object.keys(c.t).sort(ordT).map(lb => calc.mapa[c.id + '|' + norm(lb)]);
    const tot = es.reduce((s, e) => s + e.rest, 0), hay = es.some(e => e.falta);
    const tiles = es.filter(e => e.rest > 0 || e.res || e.falta).map(e => `<span class="tl-c ${e.rest < 2 ? 'low' : ''} ${e.rest < 1 ? 'cero' : ''}"><small>${esc(e.lb)}</small><b>${e.rest}</b>${e.res ? `<em>${e.res} reserv.</em>` : ''}${e.falta ? `<em class="fl">faltan ${e.falta}</em>` : ''}</span>`).join('');
    const rs = es.filter(e => e.dem.length);
    const resv = rs.length ? `<div class="sk-rv"><b>Reservadas</b>${rs.map(e => `<div><span>${esc(e.lb)}</span>${e.dem.map(d => `${esc(d.nombre)} ${d.q}`).join(' · ')}</div>`).join('')}</div>` : '';
    const nRes = es.reduce((s, e) => s + e.res, 0);
    html += `<button class="sk" data-a="stockEd" data-id="${esc(c.id)}"><div class="sk-h"><i class="sw" style="background:${swatch(c.color)}"></i><div class="pi"><b>${esc(c.color)}</b><small>${esc(c.producto)}</small></div>
      <div class="sk-t ${tot < 3 || hay ? 'low' : ''}"><b>${tot}</b><small>${tot === 1 ? 'queda' : 'quedan'}</small>${nRes ? `<small class="rv">${nRes} ${nRes === 1 ? 'reservada' : 'reservadas'}</small>` : ''}</div></div>
      <div class="sk-g">${tiles || '<small>Sin stock · toca para agregar</small>'}</div>${resv}</button>`;
  });
  if (!cs.length) html += '<div class="vacio">Aún no hay inventario.<br>Toca + Nuevo para crear el primero.</div>';
  $('#sb').innerHTML = html;
}
// Editor de un color: cantidades de todas sus tallas, agregar o quitar tallas.
function stockPanel(id) {
  const c = db.stock.find(x => x.id === id); if (!c) return cerrarPanel();
  const calc = stockCalc();
  const filas = Object.keys(c.t).sort(ordT).map(lb => {
    const e = calc.mapa[c.id + '|' + norm(lb)], dt = `data-id="${esc(c.id)}" data-t="${esc(lb)}"`;
    const info = e.res || e.falta ? `<small class="${e.falta ? 'rb' : 'rs'}">${e.res ? e.res + (e.res > 1 ? ' reservadas' : ' reservada') : ''}${e.res && e.falta ? ' · ' : ''}${e.falta ? 'faltan ' + e.falta : ''}</small>` : '<span></span>';
    return `<div class="ed-r"><b class="tl">${esc(lb)}</b><div class="qt"><button data-a="stDec" ${dt} ${e.rest < 1 ? 'disabled' : ''} aria-label="Restar">−</button><button class="qn" data-a="stSet" ${dt} aria-label="Cambiar cantidad">${e.rest}</button><button data-a="stInc" ${dt} aria-label="Sumar">+</button></div>${info}<button class="x-pago" data-a="stQuitar" ${dt} aria-label="Quitar talla">✕</button></div>`;
  }).join('');
  const faltan = ['S', 'M', 'L', 'XL', 'XXL'].filter(t => !Object.keys(c.t).some(x => norm(x) === norm(t)));
  panel(`<div class="grip"></div><div class="row" id="spn" data-id="${esc(c.id)}"><div class="ph"><i class="sw" style="background:${swatch(c.color)}"></i><div><h3>${esc(c.color)}</h3><small>${esc(c.producto)}</small></div></div><button class="x-btn" data-x aria-label="Cerrar">${svg(ICO.x)}</button></div>
    <div class="ed">${filas || '<small>Sin tallas. Agrega una abajo.</small>'}</div>
    <div class="chips">${faltan.map(t => `<button class="btn btn-soft btn-sm" data-a="stAddT" data-id="${esc(c.id)}" data-t="${t}">+ ${t}</button>`).join('')}<button class="btn btn-soft btn-sm" data-a="stAddT" data-id="${esc(c.id)}" data-t="">+ Otra</button></div>
    <div class="dlg-b"><button class="btn btn-ghost" data-a="stockMenu" data-id="${esc(c.id)}">Más ⋯</button><button class="btn btn-primary" data-x>Listo</button></div>`);
}
function vComprar() {
  const ls = lineasComprar();
  $('#sb').innerHTML = ls.map(l => {
    const tot = l.auto + l.manual;
    return `<div class="card cp"><div class="row"><i class="sw" style="background:${swatch(l.color)}"></i><div class="pi"><b>${esc(l.color)} · ${esc(l.talla)}</b><small>${esc(l.producto)}</small></div><div class="sk-t low"><b>${tot}</b><small>a comprar</small></div></div>
      <div class="cp-d">${l.auto ? `<span class="ch-p">Pedidos <b>${l.auto}</b> · ${l.dem.map(d => esc(d.nombre) + ' ' + d.falta).join(', ')}</span>` : ''}${l.manual ? `<span class="ch-m">Manual <b>${l.manual}</b></span>` : ''}</div>
      <div class="acc"><button class="btn btn-primary btn-sm" data-a="comprado" data-id="${esc(l.key)}">Comprado</button>${l.manual ? `<button class="btn btn-ghost btn-sm" data-a="compraMenu" data-id="${esc(l.key)}">Editar manual</button>` : '<span></span>'}</div></div>`;
  }).join('') || '<div class="vacio">Nada por comprar.<br>Lo que falte por los pedidos aparece aquí solo.<br>También puedes agregar con + Agregar.</div>';
}
// Agregar a mano: producto, color y cantidad por talla. Si la prenda ya está en la lista, se suma ahí.
function compraForm() {
  const fila = (lb = '', q = '') => `<div class="tr"><input name="tl" placeholder="Talla" maxlength="12" value="${esc(lb)}"><input name="tq" type="number" min="0" inputmode="numeric" placeholder="0" value="${q}"><button type="button" class="x-pago" data-del aria-label="Quitar talla">✕</button></div>`;
  panel(`<div class="grip"></div><h3>Agregar a Por comprar</h3><form id="fc" class="form">
    ${campo('Producto', `<select name="producto">${PRODUCTOS.map(x => `<option>${x}</option>`).join('')}</select>`)}
    ${campo('Tipo' + OPC, `<input name="tipo" placeholder="Ej: Oversize" list="dl-tp" autocomplete="off" maxlength="20"><datalist id="dl-tp">${tiposConocidos().map(t => `<option value="${esc(t)}">`).join('')}</datalist>`)}
    ${campo('Color', `<input name="color" maxlength="40" placeholder="Ej: Negro" list="dl-cc" autocomplete="off" required><datalist id="dl-cc"></datalist>`, 'Negro y negra cuentan como el mismo color')}
    <div class="campo"><span>Tallas · cuántas comprar</span><div id="tl">${['S', 'M', 'L', 'XL'].map(t => fila(t)).join('')}</div>
      <div class="chips">${['S', 'M', 'L', 'XL', 'XXL'].map(t => `<button type="button" class="btn btn-soft btn-sm" data-add="${t}">+ ${t}</button>`).join('')}<button type="button" class="btn btn-soft btn-sm" data-add="">+ Otra</button></div></div>
    <div class="dlg-b"><button type="button" class="btn btn-ghost" data-x>Cancelar</button><button class="btn btn-primary">Agregar</button></div></form>`);
  const f = $('#fc');
  const sug = () => { $('#dl-cc').innerHTML = [...new Set(db.stock.filter(c => norm(c.producto) === norm(juntaP(f.elements.producto.value, f.elements.tipo.value))).map(c => c.color))].map(c => `<option value="${esc(c)}">`).join(''); };
  sug(); f.elements.producto.onchange = sug; f.elements.tipo.oninput = sug;
  f.onclick = e => {
    const a = e.target.closest('[data-add]'), d = e.target.closest('[data-del]');
    if (a) { $('#tl').insertAdjacentHTML('beforeend', fila(a.dataset.add)); if (!a.dataset.add) $('#tl').lastElementChild.querySelector('input').focus(); }
    if (d) d.closest('.tr').remove();
  };
  f.onsubmit = async e => {
    e.preventDefault();
    const producto = juntaP(f.elements.producto.value, f.elements.tipo.value), color = f.elements.color.value.trim(), card = tarjetaDe(producto, color);
    const nuevos = {};
    f.querySelectorAll('.tr').forEach(r => {
      const lb = r.querySelector('[name=tl]').value.trim(), q = Math.round(Number(r.querySelector('[name=tq]').value) || 0);
      if (lb && q > 0) { const k = norm(lb); nuevos[k] = { lb: nuevos[k]?.lb || lb, q: (nuevos[k]?.q || 0) + q }; }
    });
    if (!Object.keys(nuevos).length) return aviso('Pon la cantidad de alguna talla');
    const act = lineasComprar();
    sub = 'comprar'; tab = 'stk';
    for (const { lb, q } of Object.values(nuevos)) {
      const l = act.find(x => llaveP(x.producto, x.color, x.talla) === llaveP(producto, color, lb));
      const nt = l?.notas[0], base = nt ? cantItem(nt.lista[0]) : 0;
      if (!await api('nota', { id: nt ? nt.id : uid(), texto: 'Manual', items: [{ producto, color: card ? card.color : (l ? l.color : color), talla: l ? l.talla : lb, cant: String(base + q) }] })) return render();
    }
    cerrarPanel(); render();
  };
  f.elements.color.focus();
}
// Tarjeta de stock: producto + color con sus tallas (cantidad = lo que QUEDA libre).
function stockForm(c) {
  const calc = stockCalc(), id = c ? c.id : uid();
  const fila = (lb = '', q = '', o = '') => `<div class="tr"><input name="tl" placeholder="Talla" maxlength="12" value="${esc(lb)}" data-o="${esc(o)}"><input name="tq" type="number" min="0" inputmode="numeric" placeholder="0" value="${q}"><button type="button" class="x-pago" data-del aria-label="Quitar talla">✕</button></div>`;
  const filas = c ? Object.keys(c.t).sort(ordT).map(lb => fila(lb, calc.mapa[c.id + '|' + norm(lb)].rest, lb)).join('') : ['S', 'M', 'L', 'XL'].map(t => fila(t, 0)).join('');
  panel(`<div class="grip"></div><h3>${c ? 'Editar' : 'Nuevo'} stock</h3><form id="fs" class="form">
    ${campo('Producto', `<select name="producto">${PRODUCTOS.map(x => `<option${splitP(c?.producto)[0] === x ? ' selected' : ''}>${x}</option>`).join('')}</select>`)}
    ${campo('Tipo' + OPC, `<input name="tipo" placeholder="Ej: Oversize" list="dl-tp" autocomplete="off" maxlength="20" value="${esc(splitP(c?.producto)[1])}"><datalist id="dl-tp">${tiposConocidos().map(t => `<option value="${esc(t)}">`).join('')}</datalist>`)}
    ${campo('Color', `<input name="color" maxlength="40" placeholder="Ej: Negro" required value="${esc(c?.color)}">`)}
    <div class="campo"><span>Tallas · cuántas quedan</span><div id="tl">${filas}</div>
      <div class="chips">${['S', 'M', 'L', 'XL'].map(t => `<button type="button" class="btn btn-soft btn-sm" data-add="${t}">+ ${t}</button>`).join('')}<button type="button" class="btn btn-soft btn-sm" data-add="">+ Otra</button></div></div>
    <div class="dlg-b"><button type="button" class="btn btn-ghost" data-x>Cancelar</button><button class="btn btn-primary">Guardar</button></div></form>`);
  const f = $('#fs');
  f.onclick = e => {
    const a = e.target.closest('[data-add]'), d = e.target.closest('[data-del]');
    if (a) { $('#tl').insertAdjacentHTML('beforeend', fila(a.dataset.add, 0)); if (!a.dataset.add) $('#tl').lastElementChild.querySelector('input').focus(); }
    if (d) d.closest('.tr').remove();
  };
  f.onsubmit = async e => {
    e.preventDefault();
    const producto = juntaP(f.elements.producto.value, f.elements.tipo.value), color = f.elements.color.value.trim(), tallas = {}, vistos = new Set();
    for (const r of f.querySelectorAll('.tr')) {
      const lb = r.querySelector('[name=tl]').value.trim(); if (!lb) continue;
      if (vistos.has(norm(lb))) return aviso('Talla repetida: ' + lb);
      vistos.add(norm(lb));
      const qn = Math.max(0, Math.round(Number(r.querySelector('[name=tq]').value) || 0)), o = r.querySelector('[name=tl]').dataset.o;
      const ant = c && o && calc.mapa[c.id + '|' + norm(o)];
      // Sin cambios: se respeta lo guardado. Con cambios: físico = lo que queda + lo ya reservado por pedidos.
      if (ant && norm(o) === norm(lb) && ant.rest === qn) tallas[lb] = ant.F;
      else tallas[lb] = qn + demandaDe(producto, color, lb);
    }
    if (!Object.keys(tallas).length) return aviso('Agrega al menos una talla');
    if (await hacer('stock', { id, producto, color, tallas })) cerrarPanel();
  };
  if (!c) f.elements.color.focus();
}

/* ---------- Caja ---------- */
function movHTML(e) {
  const entra = e.d > 0;
  const cuerpo = `<span class="mic ${entra ? 'in' : 'out'}">${svg(entra ? ICO.in : ICO.out)}</span>
    <div class="pi"><b>${esc(e.t)}</b><small>${esc(e.sub)}</small></div><b class="mm ${entra ? 'mas' : 'menos'}">${oculto ? '••••••' : (entra ? '+' : '−') + $$(Math.abs(e.d))}</b>`;
  return e.src === 'mov' ? `<button class="mov" data-a="movMenu" data-id="${esc(e.id)}">${cuerpo}</button>` : `<div class="mov">${cuerpo}</div>`;
}
function vMovs() {
  const rec = !mes, [y, m] = (mes || hoy().slice(0, 7)).split('-').map(Number);
  const desde = new Date(Date.now() - 30 * 864e5).toLocaleDateString('sv-SE');
  const ev = eventos().filter(e => rec ? e.f >= desde : String(e.f).slice(0, 7) === mes);
  const ent = ev.filter(e => e.d > 0).reduce((s, e) => s + e.d, 0), sal = -ev.filter(e => e.d < 0).reduce((s, e) => s + e.d, 0);
  const lista = ev.filter(e => fm === 'todo' || (fm === 'entra' ? e.d > 0 : e.d < 0)).reverse();
  let dia = '', html = '';
  lista.forEach(e => { if (e.f !== dia) { dia = e.f; html += `<div class="dia">${esc(fechaCorta(e.f))}</div>`; } html += movHTML(e); });
  $('#main').innerHTML = `<div class="pg"><h1>Caja</h1>${rec ? '<p>Últimos 30 días</p>' : ''}</div>
    ${rec ? '' : `<div class="mesnav"><button data-a="mesPrev" aria-label="Mes anterior">‹</button><b>${MESES[m - 1]} ${y}</b><button data-a="mesNext" aria-label="Mes siguiente">›</button></div>`}
    <div class="g g3"><div class="card mini"><small>Entradas</small><span class="mv mas">${mon(ent)}</span></div><div class="card mini"><small>Salidas</small><span class="mv menos">${mon(sal)}</span></div><div class="card mini"><small>Neto</small><span class="mv ${ent - sal >= 0 ? 'mas' : 'menos'}">${mon(ent - sal)}</span></div></div>
    <div class="seg s3">${[['todo', 'Todo'], ['entra', 'Entradas'], ['sale', 'Salidas']].map(([v, t]) => `<button data-a="filtroMov" data-id="${v}" class="${fm === v ? 'on' : ''}">${t}</button>`).join('')}</div>
    <div class="hist">${html || '<div class="vacio">Sin movimientos.<br>Toca + para agregar.</div>'}</div>
    ${rec ? '<button class="btn btn-soft btn-block" data-a="meses" style="margin-top:12px">Ver meses anteriores</button>' : '<button class="btn btn-ghost btn-block" data-a="recientes" style="margin-top:12px">Últimos 30 días</button>'}`;
}
function movForm(m, tipo = 'gasto') {
  const id = m ? m.id : uid(), t0 = m ? m.tipo : tipo;
  panel(`<div class="grip"></div><h3>${m ? 'Editar' : 'Nuevo'} ${TIPO[t0].toLowerCase()}</h3><form id="fm" class="form">
    ${campo('Tipo', `<select name="tipo">${Object.keys(TIPO).filter(t => t !== 'equipo' || ver >= 3).map(t => `<option value="${t}">${TIPO_LARGO[t]}</option>`).join('')}</select>`, AYUDA[t0])}
    ${campo('Detalle', `<input name="detalle" placeholder="Ej: DTF, poleras, saldo inicial" required value="${esc(m?.detalle)}">`)}
    ${campo('Monto ($)', `<input name="monto" class="dinero" inputmode="numeric" placeholder="Ej: 20.000" required value="${din(m?.monto)}">`)}
    <div class="dlg-b"><button type="button" class="btn btn-ghost" data-x>Cancelar</button><button class="btn btn-primary">Guardar</button></div></form>`);
  const f = $('#fm');
  f.elements.tipo.value = t0;
  f.elements.tipo.onchange = () => f.querySelector('.campo em').textContent = AYUDA[f.elements.tipo.value];
  f.onsubmit = async e => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(f));
    if (await hacer('mov', { id, tipo: d.tipo, detalle: d.detalle, monto: num(d.monto) })) cerrarPanel();
  };
  f.elements.detalle.focus();
}

/* ---------- Mensajes de WhatsApp ---------- */
let WAS = { pid: '', tpl: 'listo_saldo' };            // ventana "Avisar" de un pedido
const MS = { tpl: 'listo_saldo', pid: '' };            // pantalla Mensajes
const tplDe = id => AJ.plantillas.find(t => t.id === id) || AJ.plantillas[0];
const pillsTpl = (sel, a) => AJ.plantillas.map(t => `<button class="tp ${t.id === sel ? 'on' : ''}" data-a="${a}" data-id="${esc(t.id)}">${esc(t.label)}</button>`).join('');
const burbuja = txt => `<div class="wa-bg"><div class="wa-bub">${fmtWA(txt).replace(/\n/g, '<br>')}<small>Vista previa</small></div></div>`;

function avisar(p) {
  if (!AJ.plantillas.length) return aviso('No tienes plantillas. Créalas en Mensajes');
  const f = saldo(p);
  WAS = { pid: p.id, tpl: p.estado !== 'pendiente' ? 'recordatorio' : 'listo_saldo' };
  if (f <= 0 && WAS.tpl === 'recordatorio') WAS.tpl = 'confirmacion';
  pintaWa();
}
function pintaWa() {
  const p = db.pedidos.find(x => x.id === WAS.pid); if (!p) return cerrarPanel();
  const t = tplDe(WAS.tpl); if (!t) return cerrarPanel(); WAS.tpl = t.id;
  panel(`<div class="grip"></div><div class="row"><h3>Avisar a ${esc(p.nombre)}</h3><button class="x-btn" data-x aria-label="Cerrar">${svg(ICO.x)}</button></div>
    <div class="tps">${pillsTpl(WAS.tpl, 'waTpl')}</div>
    ${burbuja(mensaje(WAS.tpl, p))}
    <div class="dlg-b"><button class="btn btn-soft" data-a="waCopiar">Copiar</button><button class="btn btn-wa" data-a="waEnviar">${waIco()}Enviar ahora</button></div>`);
}

function vMsj() {
  if (!MS.pid || !db.pedidos.some(p => p.id === MS.pid)) MS.pid = '';
  const cand = db.pedidos.filter(p => p.estado !== 'cancelado' && (p.estado === 'pendiente' || saldo(p) > 0)).reverse();
  if (!MS.pid && cand[0]) MS.pid = cand[0].id;
  const t = tplDe(MS.tpl);
  if (!t) {
    $('#main').innerHTML = `<div class="pg tit"><div class="wa-h"><span class="ic c-wa">${waIco()}</span><div><h1>Mensajes</h1><p>Plantillas de WhatsApp</p></div></div><button class="btn-wa btn-sm" data-a="msNueva">+ Nueva</button></div>
      <div class="vacio">No tienes plantillas.<br>Crea una o recupera las originales.</div><button class="btn btn-soft btn-block" data-a="msReset">Recuperar originales</button>`;
    return;
  }
  MS.tpl = t.id;
  const p = db.pedidos.find(x => x.id === MS.pid), esBase = PLANTILLAS.some(x => x.id === t.id);
  const usaCuenta = t.body.includes('{datos_cuenta}'), usaEnvio = t.body.includes('{envio}');
  const bk = [['banco', 'Banco'], ['tipo', 'Tipo de cuenta'], ['numero', 'N° de cuenta'], ['rut', 'RUT'], ['nombre', 'Nombre'], ['correo', 'Correo']];
  $('#main').innerHTML = `<div class="pg tit"><div class="wa-h"><span class="ic c-wa">${waIco()}</span><div><h1>Mensajes</h1><p>Plantillas de WhatsApp</p></div></div><button class="btn-wa btn-sm" data-a="msNueva">+ Nueva</button></div>
    <div class="msj"><div class="col">
    <h3 class="sec">1. Elige una plantilla</h3>
    <div class="tps">${pillsTpl(MS.tpl, 'msTpl')}</div>
    <div class="card">
      <textarea id="ms-body" rows="9" maxlength="1500" aria-label="Texto del mensaje">${esc(t.body)}</textarea>
      <small class="dim">Variables: {nombre} {producto} {total} {pagado} {saldo} {envio} {datos_cuenta}. Usa *negrita*.</small>
      <div class="dlg-b"><button class="btn btn-primary btn-sm" data-a="msGuardar">Guardar</button>${esBase ? '<button class="btn btn-ghost btn-sm" data-a="msRestaurar">Restaurar</button>' : ''}<button class="btn btn-ghost btn-sm" data-a="msEliminar">Eliminar</button></div>
    </div>
    ${usaCuenta ? `<div class="card"><b>Datos de cuenta</b><small class="dim">Se guardan en tu Sheet y se pegan en el mensaje.</small><div class="bk">${bk.map(([k, l]) => `<label class="campo"><span>${l}</span><input id="bk-${k}" maxlength="60" value="${esc(AJ.banco[k])}"></label>`).join('')}</div><button class="btn btn-soft btn-sm" data-a="msBanco">Guardar datos</button></div>` : ''}
    ${usaEnvio ? `<div class="card"><b>Método de envío</b><div class="tps">${ENVIOS.map((e, i) => `<button class="tp ${AJ.envio === e ? 'on' : ''}" data-a="msEnvio" data-id="${i}">${esc(e)}</button>`).join('')}</div></div>` : ''}
    </div><div class="col">
    <h3 class="sec">2. ¿A quién enviar?</h3>
    <div class="rej">${cand.map(c => `<button class="dest ${c.id === MS.pid ? 'on' : ''}" data-a="msPed" data-id="${esc(c.id)}">${avatar(c.nombre)}<div class="pi"><b>${esc(c.nombre)}</b><small>${c.lista.length ? linea(c.lista[0]) : ''}${saldo(c) > 0 ? ' · Falta ' + $h(saldo(c)) : ''}</small></div><i class="radio"></i></button>`).join('') || '<div class="vacio">No hay pedidos pendientes ni con saldo.</div>'}</div>
    ${p ? `<h3 class="sec">3. Vista previa</h3><div id="prev">${burbuja(mensaje(MS.tpl, p))}</div>
    <div class="dlg-b"><button class="btn btn-soft" data-a="msCopiar">Copiar</button><button class="btn btn-wa" data-a="msEnviar">${waIco()}Enviar</button></div>` : ''}
    </div></div>`;
  const ta = $('#ms-body');
  ta.oninput = () => { t.body = ta.value; if (p) $('#prev').innerHTML = burbuja(mensaje(MS.tpl, p)); };
}
function msjAccion(a, id, el) {
  if (a === 'nuevo') return formPedido();
  const t = tplDe(MS.tpl) || {}, p = db.pedidos.find(x => x.id === MS.pid);
  if (a === 'msReset') { AJ.plantillas = PLANTILLAS.map(x => ({ ...x })); MS.tpl = AJ.plantillas[0].id; guardaAjuste('plantillas'); }
  else if (a === 'msTpl') { MS.tpl = id; vMsj(); }
  else if (a === 'msPed') { MS.pid = id; vMsj(); }
  else if (a === 'msNueva') {
    dialogo({ titulo: 'Nueva plantilla', texto: 'Ponle un nombre corto.', campo: 'Ej: Gracias por tu compra', modo: 'text', ok: 'Crear' }).then(n => {
      n = (n || '').trim().slice(0, 30); if (!n) return;
      const nt = { id: uid(), label: n, category: 'Mía', body: 'Hola {nombre}! ' };
      AJ.plantillas.push(nt); MS.tpl = nt.id; vMsj(); guardaAjuste('plantillas');
    });
  }
  else if (!t.id && a.startsWith('ms') && a !== 'msNueva') return;
  else if (a === 'msGuardar') { t.body = $('#ms-body').value.trim() || t.body; guardaAjuste('plantillas'); }
  else if (a === 'msRestaurar') { const d = PLANTILLAS.find(x => x.id === t.id); if (d) { t.body = d.body; guardaAjuste('plantillas'); } }
  else if (a === 'msEliminar') {
    dialogo({ titulo: '¿Eliminar plantilla?', texto: t.label + '. Podrás recuperar las originales después.', ok: 'Sí, eliminar', peligro: true }).then(ok => {
      if (!ok) return; AJ.plantillas = AJ.plantillas.filter(x => x.id !== t.id); MS.tpl = AJ.plantillas[0]?.id || ''; guardaAjuste('plantillas');
    });
  }
  else if (a === 'msBanco') { Object.keys(BANCO).forEach(k => AJ.banco[k] = ($('#bk-' + k)?.value || '').trim()); guardaAjuste('banco'); }
  else if (a === 'msEnvio') { AJ.envio = ENVIOS[Number(id)] || ENVIOS[0]; guardaAjuste('envio'); }
  else if (a === 'msCopiar') { if (p) copiar(mensaje(MS.tpl, p)); }
  else if (a === 'msEnviar') { if (p) abrirWA(p, MS.tpl); }
}

/* ---------- Arranque ---------- */
(async () => {
  const t0 = Date.now();
  try { if (clave) await entrar(); else mostrar(false); } catch { mostrar(false); }
  setTimeout(() => $('#splash').hidden = true, Math.max(0, 500 - (Date.now() - t0)));
})();
