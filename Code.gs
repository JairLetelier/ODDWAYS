// Oddways: servidor. Va en Extensiones > Apps Script de tu Google Sheets.
// La clave se guarda en Configuración del proyecto > Propiedades del script: CLAVE
const HOJAS = {
  pedidos: ['id', 'fecha', 'nombre', 'items', 'precio', 'estado', 'entrega', 'telefono', 'reserva', 'salida'],
  pagos: ['id', 'fecha', 'pedidoId', 'monto'],
  movs: ['id', 'fecha', 'tipo', 'detalle', 'monto'],
  notas: ['id', 'fecha', 'texto', 'hecho', 'items'],
  stock: ['id', 'fecha', 'producto', 'color', 'tallas'],
  ajustes: ['id', 'valor']
};

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    const req = JSON.parse(e.postData.contents);
    lock.waitLock(20000);
    MEM = {};
    validarClave(req.clave);
    migrar();
    if (req.accion !== 'leer') ejecutar(req.accion, req.datos || {});
    return salida({ ok: true, v: 7, datos: leerTodo() });
  } catch (err) {
    return salida({ ok: false, error: String(err.message || err) });
  } finally {
    lock.releaseLock();
  }
}

function salida(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function validarClave(clave) {
  const real = PropertiesService.getScriptProperties().getProperty('CLAVE');
  if (!real || real.length < 8) throw new Error('Falta definir CLAVE (mínimo 8 caracteres) en Apps Script');
  const cache = CacheService.getScriptCache();
  const fallos = Number(cache.get('fallos') || 0);
  if (fallos >= 10) throw new Error('Demasiados intentos. Espera 15 minutos');
  if (clave !== real) {
    cache.put('fallos', String(fallos + 1), 900);
    throw new Error('Clave incorrecta');
  }
}

// Una sola vez: agrega las columnas nuevas a las hojas que ya existen (pedidos y notas).
function migrar() {
  const props = PropertiesService.getScriptProperties();
  if (props.getProperty('MIG') === '6') return;
  ['pedidos', 'notas'].forEach(nombre => {
    const h = hoja(nombre), n = HOJAS[nombre].length;
    if (h.getMaxColumns() < n) h.insertColumnsAfter(h.getMaxColumns(), n - h.getMaxColumns());
    h.getRange(1, 1, 1, n).setValues([HOJAS[nombre]]);
  });
  // v7: las notas se reemplazan por la lista Por comprar; se vacían una sola vez.
  const hn = hoja('notas');
  if (hn.getLastRow() > 1) hn.deleteRows(2, hn.getLastRow() - 1);
  props.setProperty('MIG', '6');
}

// Memoria por petición: cada hoja se lee una sola vez y se mantiene al día al escribir.
let MEM = {};

function hoja(n) {
  if (MEM['h_' + n]) return MEM['h_' + n];
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let h = ss.getSheetByName(n);
  if (!h) { h = ss.insertSheet(n); h.appendRow(HOJAS[n]); }
  MEM['h_' + n] = h;
  return h;
}

function valores(n) {
  return MEM[n] || (MEM[n] = hoja(n).getDataRange().getValues());
}

function leer(n) {
  const filas = valores(n).slice(1);
  return filas.filter(f => f[0]).map(f => Object.fromEntries(HOJAS[n].map((k, i) => [k, f[i]])));
}

function leerTodo() {
  return { pedidos: leer('pedidos'), pagos: leer('pagos'), movs: leer('movs'), notas: leer('notas'), stock: leer('stock'), ajustes: ajustes() };
}

// El apóstrofo obliga a Sheets a guardar texto (evita fórmulas y fechas convertidas).
function fila(n, o) {
  return HOJAS[n].map(k => typeof o[k] === 'string' && o[k] ? "'" + o[k] : o[k]);
}

function indice(n, id) {
  const v = valores(n);
  for (let i = 1; i < v.length; i++) if (v[i][0] === id) return i + 1;
  return 0;
}

function guardar(n, o) {
  const i = indice(n, o.id), plano = HOJAS[n].map(k => o[k] === undefined ? '' : o[k]);
  if (i) { hoja(n).getRange(i, 1, 1, HOJAS[n].length).setValues([fila(n, o)]); valores(n)[i - 1] = plano; }
  else { hoja(n).appendRow(fila(n, o)); valores(n).push(plano); }
}

function borrar(n, id) {
  const i = indice(n, id);
  if (i) { hoja(n).deleteRow(i); valores(n).splice(i - 1, 1); }
}

function monto(x) {
  const n = Math.round(Number(x));
  if (!(n > 0)) throw new Error('El monto debe ser mayor que 0');
  return n;
}

function telefono(x) {
  let d = String(x || '').replace(/\D/g, '');
  if (d.length > 9 && d.slice(0, 2) === '56') d = d.slice(2);
  if (d && d.length !== 9) throw new Error('El WhatsApp debe tener 9 dígitos');
  return d;
}

function texto(x, nombre) {
  const t = String(x || '').trim();
  if (!t) throw new Error('Falta: ' + nombre);
  return t;
}

function pagado(id) {
  return leer('pagos').filter(p => p.pedidoId === id).reduce((s, p) => s + Number(p.monto), 0);
}

function buscarPedido(id) {
  const p = leer('pedidos').find(x => x.id === id);
  if (!p) throw new Error('El pedido ya no existe');
  return p;
}

// Ajustes de la app (plantillas de WhatsApp, datos de cuenta, método de envío): se comparten entre PC y celular.
function ajustes() {
  const o = {};
  leer('ajustes').forEach(a => { o[a.id] = a.valor; });
  return o;
}

// ---- Stock ----
function norm(s) {
  return String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()
    .replace(/\bxxxl\b/g, '3xl').replace(/\bxxl\b/g, '2xl');
}
// Colores: negro = negra = negros = Negra. Solo cambian género y plural.
const COLOR_ALIAS = { rosa: 'rosado', rosada: 'rosado', rosas: 'rosado', rosados: 'rosado', rosadas: 'rosado', grises: 'gris', azules: 'azul', cafes: 'cafe' };
function normC(s) {
  return norm(s).split(' ').map(w => {
    if (COLOR_ALIAS[w]) return COLOR_ALIAS[w];
    if (w.length > 3 && /s$/.test(w)) w = w.slice(0, -1);
    return w.length > 3 ? w.replace(/[oa]$/, '') : w;
  }).join(' ');
}
// Nombres antiguos de producto → nuevos (Polera · Tipo), para que lo ya guardado siga coincidiendo.
function normP(s) {
  const x = norm(s);
  return x === 'polera estampada' ? 'polera · basica' : x === 'ropa de mujer' ? 'polera · mujer' : x;
}
function tallasDe(c) { try { return JSON.parse(c.tallas) || {}; } catch (e) { return {}; } }
function tarjeta(producto, color) {
  return leer('stock').find(c => normP(c.producto) === normP(producto) && normC(c.color) === normC(color));
}
function llave(t, talla) { const k = norm(talla); return Object.keys(t).find(x => norm(x) === k); }
function guardaTarjeta(c, t) { c.tallas = JSON.stringify(t); guardar('stock', c); }
function cantidad(x) { return Math.max(1, Math.round(Number(x) || 1)); }
function itemsDe(p) { try { return JSON.parse(p.items || '[]'); } catch (e) { return []; } }

// Suma prendas a una tarjeta existente. Devuelve false si no hay tarjeta.
function sumaStock(producto, color, talla, cant, crearTalla) {
  const c = tarjeta(producto, color);
  if (!c || !norm(talla)) return false;
  const t = tallasDe(c);
  let lb = llave(t, talla);
  if (!lb) { if (!crearTalla) return false; lb = String(talla).trim().slice(0, 12); }
  t[lb] = (Number(t[lb]) || 0) + cantidad(cant);
  guardaTarjeta(c, t);
  return true;
}

// Al entregar: baja el stock físico (nunca bajo 0) y anota exactamente lo que bajó.
function salidaDe(p) {
  if (Number(p.reserva) !== 1) return '';
  const out = [];
  itemsDe(p).forEach(it => {
    const c = tarjeta(it.producto, it.color);
    if (!c || !norm(it.talla)) return;
    const t = tallasDe(c), lb = llave(t, it.talla);
    if (!lb) return;
    const n = Math.min(cantidad(it.cant), Number(t[lb]) || 0);
    if (n > 0) { t[lb] = Number(t[lb]) - n; guardaTarjeta(c, t); out.push({ id: c.id, talla: lb, n: n }); }
  });
  return out.length ? JSON.stringify(out) : '';
}

function reponer(p) {
  if (!p.salida) return;
  let s = [];
  try { s = JSON.parse(p.salida); } catch (e) {}
  s.forEach(x => {
    const c = leer('stock').find(y => y.id === x.id);
    if (!c) return;
    const t = tallasDe(c);
    t[x.talla] = (Number(t[x.talla]) || 0) + x.n;
    guardaTarjeta(c, t);
  });
}

function limpiaItems(x) {
  return (Array.isArray(x) ? x : []).slice(0, 30).map(i => ({
    producto: String(i.producto || '').slice(0, 40), color: String(i.color || '').slice(0, 40), talla: String(i.talla || '').slice(0, 12),
    cant: String(cantidad(i.cant)), estampado: String(i.estampado || '').slice(0, 100)
  }));
}

function ejecutar(accion, d) {
  const hoy = Utilities.formatDate(new Date(), 'America/Santiago', 'yyyy-MM-dd');
  if (accion === 'pedido') {
    const previo = leer('pedidos').find(x => x.id === d.id);
    if (previo && previo.estado === 'cancelado') throw new Error('El pedido está cancelado');
    const entrega = String(d.entrega || '').trim();
    if (entrega && !/^\d{4}-\d{2}-\d{2}$/.test(entrega)) throw new Error('Fecha de entrega no válida');
    const p = {
      id: texto(d.id, 'id'), fecha: previo ? previo.fecha : hoy, nombre: texto(d.nombre, 'nombre'),
      items: JSON.stringify(d.items || []), precio: monto(d.precio), estado: previo ? previo.estado : 'pendiente', entrega: entrega, telefono: telefono(d.telefono),
      // Solo los pedidos nuevos reservan stock; los que ya existían antes no.
      reserva: previo ? (Number(previo.reserva) || 0) : 1, salida: previo ? (previo.salida || '') : ''
    };
    const abono = d.abono ? monto(d.abono) : 0;
    // En un pedido nuevo el abono usa un id fijo: un reintento no lo duplica.
    const ya = previo ? pagado(p.id) : 0;
    if (p.precio < Math.max(ya, abono)) throw new Error('El precio es menor que lo ya pagado');
    // Pedido ya entregado: devuelve lo descontado y descuenta con los productos nuevos.
    if (previo && previo.estado === 'entregado' && p.reserva === 1) { reponer(previo); p.salida = salidaDe(p); }
    guardar('pedidos', p);
    if (abono && !previo) guardar('pagos', { id: 'a_' + p.id, fecha: hoy, pedidoId: p.id, monto: abono });
  } else if (accion === 'pago') {
    const p = buscarPedido(d.pedidoId);
    if (p.estado === 'cancelado') throw new Error('El pedido está cancelado');
    if (indice('pagos', d.id)) return;
    const m = monto(d.monto);
    if (m > p.precio - pagado(p.id)) throw new Error('El pago supera lo que falta');
    guardar('pagos', { id: texto(d.id, 'id'), fecha: hoy, pedidoId: p.id, monto: m });
  } else if (accion === 'borrarPago') {
    const pago = leer('pagos').find(x => x.id === d.id);
    if (pago && buscarPedido(pago.pedidoId).estado === 'cancelado') throw new Error('El pedido está cancelado');
    borrar('pagos', d.id);
  } else if (accion === 'estado') {
    const p = buscarPedido(d.id);
    if (p.estado === 'cancelado') throw new Error('El pedido está cancelado');
    if (['pendiente', 'entregado'].indexOf(d.estado) < 0) throw new Error('Estado no válido');
    if (p.estado !== d.estado) {
      if (d.estado === 'entregado') p.salida = salidaDe(p);
      else { reponer(p); p.salida = ''; }
    }
    p.estado = d.estado;
    guardar('pedidos', p);
  } else if (accion === 'cancelar') {
    const p = buscarPedido(d.id);
    if (p.estado === 'cancelado') return;
    const total = pagado(p.id);
    if (total > 0) guardar('pagos', { id: 'dev_' + p.id, fecha: hoy, pedidoId: p.id, monto: -total });
    reponer(p); p.salida = '';
    p.estado = 'cancelado';
    guardar('pedidos', p);
  } else if (accion === 'borrarPedido') {
    const viejo = leer('pedidos').find(x => x.id === d.id);
    if (viejo) reponer(viejo);
    leer('pagos').filter(x => x.pedidoId === d.id).forEach(x => borrar('pagos', x.id));
    borrar('pedidos', d.id);
  } else if (accion === 'mov') {
    if (['gasto', 'equipo', 'aporte', 'retiro'].indexOf(d.tipo) < 0) throw new Error('Tipo no válido');
    const previo = leer('movs').find(x => x.id === d.id);
    guardar('movs', { id: texto(d.id, 'id'), fecha: previo ? previo.fecha : hoy, tipo: d.tipo, detalle: texto(d.detalle, 'detalle'), monto: monto(d.monto) });
  } else if (accion === 'nota') {
    const previo = leer('notas').find(x => x.id === d.id);
    const items = d.items === undefined ? (previo ? previo.items || '' : '') : JSON.stringify(limpiaItems(d.items));
    guardar('notas', { id: texto(d.id, 'id'), fecha: previo ? previo.fecha : hoy, texto: texto(d.texto, 'nota').slice(0, 300), hecho: previo ? Number(previo.hecho) : 0, items: items === '[]' ? '' : items });
  } else if (accion === 'notaHecho') {
    const n = leer('notas').find(x => x.id === d.id);
    if (!n) throw new Error('La nota ya no existe');
    // Al marcarla hecha se pueden sumar sus prendas al stock (solo las que ya tienen tarjeta).
    if (d.sumar && d.hecho && !Number(n.hecho)) {
      let it = [];
      try { it = JSON.parse(n.items || '[]'); } catch (e) {}
      it.forEach(i => sumaStock(i.producto, i.color, i.talla, i.cant, true));
    }
    n.hecho = d.hecho ? 1 : 0;
    guardar('notas', n);
  } else if (accion === 'borrarNota') {
    borrar('notas', d.id);
  } else if (accion === 'borrarHechas') {
    leer('notas').filter(x => Number(x.hecho) === 1).forEach(x => borrar('notas', x.id));
  } else if (accion === 'ajuste') {
    if (['plantillas', 'banco', 'envio'].indexOf(d.k) < 0) throw new Error('Ajuste no válido');
    const v = String(d.v == null ? '' : d.v);
    if (v.length > 30000) throw new Error('Demasiado largo');
    guardar('ajustes', { id: d.k, valor: v });
  } else if (accion === 'stock') {
    const producto = texto(d.producto, 'producto'), color = texto(d.color, 'color').slice(0, 40), id = texto(d.id, 'id');
    const otra = tarjeta(producto, color);
    if (otra && otra.id !== id) throw new Error('Ya existe ese producto con ese color');
    const t = {};
    Object.keys(d.tallas || {}).forEach(k => {
      const lb = String(k).trim().slice(0, 12);
      if (!lb) return;
      if (llave(t, lb)) throw new Error('Talla repetida: ' + lb);
      const n = Math.round(Number(d.tallas[k]));
      if (!(n >= 0)) throw new Error('Cantidad no válida en ' + lb);
      t[lb] = n;
    });
    if (!Object.keys(t).length) throw new Error('Agrega al menos una talla');
    const previo = leer('stock').find(x => x.id === id);
    guardaTarjeta({ id: id, fecha: previo ? previo.fecha : hoy, producto: producto, color: color }, t);
  } else if (accion === 'stockDelta') {
    const c = leer('stock').find(x => x.id === d.id);
    if (!c) throw new Error('Esa tarjeta ya no existe');
    const t = tallasDe(c);
    if (!(d.talla in t)) throw new Error('Esa talla ya no existe');
    t[d.talla] = Math.max(0, (Number(t[d.talla]) || 0) + Math.round(Number(d.delta) || 0));
    guardaTarjeta(c, t);
  } else if (accion === 'comprado') {
    // Si el color aún no tiene tarjeta de stock, se crea con lo comprado.
    if (!sumaStock(d.producto, d.color, d.talla, d.cant, true)) {
      if (!norm(d.talla)) throw new Error('Falta la talla');
      const t = {}; t[String(d.talla).trim().slice(0, 12)] = cantidad(d.cant);
      guardaTarjeta({ id: texto(d.id, 'id'), fecha: hoy, producto: texto(d.producto, 'producto'), color: texto(d.color, 'color').slice(0, 40) }, t);
    }
  } else if (accion === 'borrarStock') {
    borrar('stock', d.id);
  } else if (accion === 'borrarMov') {
    borrar('movs', d.id);
  } else {
    throw new Error('Acción desconocida');
  }
}
