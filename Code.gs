// Oddways: servidor. Va en Extensiones > Apps Script de tu Google Sheets.
// La clave se guarda en Configuración del proyecto > Propiedades del script: CLAVE
const HOJAS = {
  pedidos: ['id', 'fecha', 'nombre', 'items', 'precio', 'estado', 'entrega', 'telefono'],
  pagos: ['id', 'fecha', 'pedidoId', 'monto'],
  movs: ['id', 'fecha', 'tipo', 'detalle', 'monto'],
  notas: ['id', 'fecha', 'texto', 'hecho']
};

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    const req = JSON.parse(e.postData.contents);
    lock.waitLock(20000);
    validarClave(req.clave);
    migrar();
    if (req.accion !== 'leer') ejecutar(req.accion, req.datos || {});
    return salida({ ok: true, v: 4, datos: leerTodo() });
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

// Una sola vez: agrega las columnas nuevas ('entrega', 'telefono') a la hoja de pedidos que ya existe.
function migrar() {
  const props = PropertiesService.getScriptProperties();
  if (props.getProperty('MIG') === '3') return;
  const h = hoja('pedidos'), n = HOJAS.pedidos.length;
  if (h.getMaxColumns() < n) h.insertColumnsAfter(h.getMaxColumns(), n - h.getMaxColumns());
  h.getRange(1, 1, 1, n).setValues([HOJAS.pedidos]);
  props.setProperty('MIG', '3');
}

function hoja(n) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let h = ss.getSheetByName(n);
  if (!h) { h = ss.insertSheet(n); h.appendRow(HOJAS[n]); }
  return h;
}

function leer(n) {
  const filas = hoja(n).getDataRange().getValues().slice(1);
  return filas.filter(f => f[0]).map(f => Object.fromEntries(HOJAS[n].map((k, i) => [k, f[i]])));
}

function leerTodo() {
  return { pedidos: leer('pedidos'), pagos: leer('pagos'), movs: leer('movs'), notas: leer('notas') };
}

// El apóstrofo obliga a Sheets a guardar texto (evita fórmulas y fechas convertidas).
function fila(n, o) {
  return HOJAS[n].map(k => typeof o[k] === 'string' && o[k] ? "'" + o[k] : o[k]);
}

function indice(n, id) {
  const v = hoja(n).getDataRange().getValues();
  for (let i = 1; i < v.length; i++) if (v[i][0] === id) return i + 1;
  return 0;
}

function guardar(n, o) {
  const i = indice(n, o.id);
  if (i) hoja(n).getRange(i, 1, 1, HOJAS[n].length).setValues([fila(n, o)]);
  else hoja(n).appendRow(fila(n, o));
}

function borrar(n, id) {
  const i = indice(n, id);
  if (i) hoja(n).deleteRow(i);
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

function ejecutar(accion, d) {
  const hoy = Utilities.formatDate(new Date(), 'America/Santiago', 'yyyy-MM-dd');
  if (accion === 'pedido') {
    const previo = leer('pedidos').find(x => x.id === d.id);
    if (previo && previo.estado === 'cancelado') throw new Error('El pedido está cancelado');
    const entrega = String(d.entrega || '').trim();
    if (entrega && !/^\d{4}-\d{2}-\d{2}$/.test(entrega)) throw new Error('Fecha de entrega no válida');
    const p = {
      id: texto(d.id, 'id'), fecha: previo ? previo.fecha : hoy, nombre: texto(d.nombre, 'nombre'),
      items: JSON.stringify(d.items || []), precio: monto(d.precio), estado: previo ? previo.estado : 'pendiente', entrega: entrega, telefono: telefono(d.telefono)
    };
    const abono = d.abono ? monto(d.abono) : 0;
    // En un pedido nuevo el abono usa un id fijo: un reintento no lo duplica.
    const ya = previo ? pagado(p.id) : 0;
    if (p.precio < Math.max(ya, abono)) throw new Error('El precio es menor que lo ya pagado');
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
    p.estado = d.estado;
    guardar('pedidos', p);
  } else if (accion === 'cancelar') {
    const p = buscarPedido(d.id);
    if (p.estado === 'cancelado') return;
    const total = pagado(p.id);
    if (total > 0) guardar('pagos', { id: 'dev_' + p.id, fecha: hoy, pedidoId: p.id, monto: -total });
    p.estado = 'cancelado';
    guardar('pedidos', p);
  } else if (accion === 'borrarPedido') {
    leer('pagos').filter(x => x.pedidoId === d.id).forEach(x => borrar('pagos', x.id));
    borrar('pedidos', d.id);
  } else if (accion === 'mov') {
    if (['gasto', 'equipo', 'aporte', 'retiro'].indexOf(d.tipo) < 0) throw new Error('Tipo no válido');
    const previo = leer('movs').find(x => x.id === d.id);
    guardar('movs', { id: texto(d.id, 'id'), fecha: previo ? previo.fecha : hoy, tipo: d.tipo, detalle: texto(d.detalle, 'detalle'), monto: monto(d.monto) });
  } else if (accion === 'nota') {
    const previo = leer('notas').find(x => x.id === d.id);
    guardar('notas', { id: texto(d.id, 'id'), fecha: previo ? previo.fecha : hoy, texto: texto(d.texto, 'nota').slice(0, 300), hecho: previo ? Number(previo.hecho) : 0 });
  } else if (accion === 'notaHecho') {
    const n = leer('notas').find(x => x.id === d.id);
    if (!n) throw new Error('La nota ya no existe');
    n.hecho = d.hecho ? 1 : 0;
    guardar('notas', n);
  } else if (accion === 'borrarNota') {
    borrar('notas', d.id);
  } else if (accion === 'borrarHechas') {
    leer('notas').filter(x => Number(x.hecho) === 1).forEach(x => borrar('notas', x.id));
  } else if (accion === 'borrarMov') {
    borrar('movs', d.id);
  } else {
    throw new Error('Acción desconocida');
  }
}
