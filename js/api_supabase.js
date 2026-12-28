/* ==========================================================================
   API SUPABASE (PUENTE COMPATIBLE CON google.script.run)
   ========================================================================== */

const DENOMINACIONES_CAJA = [500, 200, 100, 50, 20, 10, 5, 2, 1];
let canalRealtime = null;
window.ROL_USUARIO = localStorage.getItem('pulperia_rol') || 'usuario';

function normTxt(t) {
  return String(t || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

function obtenerFechaHoraHN() {
  const ahora = new Date();
  const fParts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Tegucigalpa',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(ahora);
  const y = fParts.find(p => p.type === 'year')?.value || '2026';
  const m = fParts.find(p => p.type === 'month')?.value || '01';
  const d = fParts.find(p => p.type === 'day')?.value || '01';
  const fechaIso = `${y}-${m}-${d}`;
  const fechaLatam = `${d}/${m}/${y}`;

  const hParts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'America/Tegucigalpa',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  }).formatToParts(ahora);
  const hh = hParts.find(p => p.type === 'hour')?.value || '00';
  const mm = hParts.find(p => p.type === 'minute')?.value || '00';
  const hora = `${hh}:${mm}`;

  return { fechaIso, fechaLatam, hora };
}

function isoALatam(iso) {
  if (!iso) return '';
  const [y, m, d] = String(iso).slice(0, 10).split('-');
  if (!y || !m || !d) return String(iso);
  return `${d}/${m}/${y}`;
}

/* ==================== AUTENTICACIÓN + ROLES ==================== */
async function obtenerRolUsuarioActual(email, userObj = null) {
  try {
    const { data, error } = await sb
      .from('usuarios_app')
      .select('rol')
      .eq('email', email)
      .maybeSingle();
    if (!error && data && data.rol) {
      return String(data.rol).toLowerCase() === 'admin' ? 'admin' : 'usuario';
    }
  } catch (e) {
    // Si la tabla usuarios_app no responde, usa metadata
  }
  const metaRol = String(
    userObj?.app_metadata?.rol || userObj?.user_metadata?.rol || 'usuario'
  ).toLowerCase();
  return metaRol === 'admin' ? 'admin' : 'usuario';
}

async function iniciarSesionApp() {
  const userInp = document.getElementById('loginEmail')?.value.trim() || '';
  const passInp = document.getElementById('loginPassword')?.value || '';
  const errEl = document.getElementById('loginError');
  if (errEl) errEl.textContent = '';

  if (!userInp || !passInp) {
    if (errEl) errEl.textContent = 'Ingresa tu usuario y contraseña.';
    return;
  }

  // Si no escribe @, agrega @gmail.com automáticamente
  const email = userInp.includes('@')
    ? userInp
    : `${userInp}@gmail.com`;

  const { data, error } = await sb.auth.signInWithPassword({ email, password: passInp });
  if (error) {
    if (errEl) errEl.textContent = 'Credenciales incorrectas.';
    return;
  }

  const rol = await obtenerRolUsuarioActual(data?.user?.email || email, data?.user || null);
  window.ROL_USUARIO = rol;
  localStorage.setItem('pulperia_rol', rol);
  if (typeof aplicarRolUI === 'function') aplicarRolUI(rol);

  document.getElementById('loginOverlay')?.classList.add('oculto');
  iniciarRealtimeSupabase();
  if (typeof sincronizarTodo === 'function') sincronizarTodo(true);
}

async function cerrarSesionApp() {
  await sb.auth.signOut();
  localStorage.removeItem('pulperia_rol');
  window.ROL_USUARIO = 'usuario';
  document.getElementById('loginOverlay')?.classList.remove('oculto');
}

function iniciarRealtimeSupabase() {
  if (canalRealtime || typeof sb === 'undefined') return;
  canalRealtime = sb
    .channel('pulperia-realtime')
    .on('postgres_changes', { event: '*', schema: 'public' }, () => {
      if (typeof hayEdicionActivaUsuario === 'function' && hayEdicionActivaUsuario()) return;
      if (typeof sincronizarTodo === 'function') sincronizarTodo(false);
    })
    .subscribe();
}

/* ==================== EXPORTAR RESPALDO JSON ==================== */
async function exportarRespaldoJSON() {
  try {
    const datos = await sbObtenerDatosIniciales();
    const blob = new Blob([JSON.stringify(datos, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `respaldo_pulperia_${datos.hoyIso}.json`;
    a.click();
    URL.revokeObjectURL(url);
    if (typeof mostrarToast === 'function') mostrarToast('💾 Respaldo JSON descargado', 'ok');
  } catch (err) {
    if (typeof mostrarToast === 'function') mostrarToast('Error al exportar: ' + err.message, 'err');
  }
}

/* ==================== CARGA INICIAL DE DATOS ==================== */
async function sbObtenerDatosIniciales() {
  const { fechaIso: hoyIso, fechaLatam: hoyLatam } = obtenerFechaHoraHN();

  const [
    resProd,
    resVentas,
    resCompras,
    resGastos,
    resFiados,
    resBancos,
    resCaja,
    resProv,
    resBuscados
  ] = await Promise.all([
    sb.from('productos').select('*').order('nombre', { ascending: true }),
    sb.from('ventas').select('*').order('fecha', { ascending: false }).order('hora', { ascending: false }).order('id', { ascending: false }),
    sb.from('compras').select('*').order('fecha', { ascending: false }).order('hora', { ascending: false }).order('id', { ascending: false }),
    sb.from('gastos').select('*').order('fecha', { ascending: false }).order('hora', { ascending: false }).order('id', { ascending: false }),
    sb.from('fiados').select('*').order('id', { ascending: false }),
    sb.from('bancos').select('*').order('id', { ascending: true }),
    sb.from('caja').select('*').order('denominacion', { ascending: false }),
    sb.from('proveedores').select('*').order('nombre', { ascending: true }),
    sb.from('buscados').select('*').order('id', { ascending: false })
  ]);

  const rawCompras = resCompras.data || [];
  const compras = rawCompras.map(c => {
    const cant = Number(c.cantidad) || 0;
    const costoTotal = Number(c.costo_total) || 0;
    const cu = c.costo_unitario != null ? Number(c.costo_unitario) : (cant > 0 ? costoTotal / cant : 0);
    return {
      fila: c.id,
      grupoId: c.grupo_id || `COMP_${c.id}`,
      fechaIso: String(c.fecha || '').slice(0, 10),
      fechaLatam: isoALatam(c.fecha),
      hora: c.hora || '',
      proveedor: c.proveedor || 'General',
      producto: c.producto || '',
      cantidad: cant,
      costoUnitario: cu,
      costoTotal: costoTotal,
      precioVenta: Number(c.precio_venta) || 0,
      transporte: Number(c.transporte) || 0,
      isv: Number(c.isv) || 0,
      sumoStock: c.sumo_stock !== false,
      origenPago: c.origen_pago || 'caja'
    };
  });

  // Mapa de último costo y último proveedor por producto
  const mapUltimoCosto = new Map();
  compras.forEach(c => {
    const k = normTxt(c.producto);
    if (!k || mapUltimoCosto.has(k)) return;
    if (c.costoTotal > 0 && c.costoUnitario > 0) {
      mapUltimoCosto.set(k, {
        costo: c.costoUnitario,
        proveedor: c.proveedor || 'General'
      });
    }
  });

  const productos = (resProd.data || []).map(p => {
    const ult = mapUltimoCosto.get(normTxt(p.nombre));
    return {
      fila: p.id,
      categoria: p.categoria || 'General',
      pestana: p.pestana || 'General',
      tabla: p.tabla || 'General',
      nombre: p.nombre || '',
      precio: Number(p.precio) || 0,
      cantidad: Number(p.stock) || 0,
      ultimoCosto: ult ? ult.costo : 0,
      ultimoProveedor: ult ? ult.proveedor : ''
    };
  });

  const todasLasVentas = (resVentas.data || []).map(v => {
    const cant = Number(v.cantidad) || 0;
    const pre = Number(v.precio) || 0;
    const sub = v.subtotal != null ? Number(v.subtotal) : (cant * pre);
    return {
      fila: v.id,
      grupoId: v.grupo_id || `VTA_${v.id}`,
      fechaIso: String(v.fecha || '').slice(0, 10),
      fechaLatam: isoALatam(v.fecha),
      hora: v.hora || '',
      producto: v.producto || '',
      categoria: v.categoria || 'General',
      cantidad: cant,
      precio: pre,
      subtotal: sub,
      metodo: v.metodo || 'Efectivo'
    };
  });

  const historialHoy = todasLasVentas.filter(v => v.fechaIso === hoyIso);
  let ventasHoy = 0, ventasEfectivoHoy = 0, ventasBancoHoy = 0, ventasFiadoHoy = 0;
  historialHoy.forEach(v => {
    const m = String(v.metodo || '');
    if (m.toLowerCase().includes('merma')) return; // No afecta dinero
    ventasHoy += v.subtotal;
    if (m.includes('Efectivo')) ventasEfectivoHoy += v.subtotal;
    else if (m.includes('Fiado')) ventasFiadoHoy += v.subtotal;
    else ventasBancoHoy += v.subtotal;
  });

  const gastos = (resGastos.data || []).map(g => ({
    fila: g.id,
    fechaIso: String(g.fecha || '').slice(0, 10),
    fechaLatam: isoALatam(g.fecha),
    hora: g.hora || '',
    concepto: g.concepto || '',
    categoria: g.categoria || 'Operativo',
    monto: Number(g.monto) || 0
  }));

  const gastosHoy = gastos
    .filter(g => g.fechaIso === hoyIso)
    .reduce((acc, g) => acc + g.monto, 0);

  // Solo las compras pagadas con dinero de la caja descuentan el efectivo de hoy
  const comprasHoy = compras
    .filter(c => c.fechaIso === hoyIso && (c.origenPago || 'caja') === 'caja')
    .reduce((acc, c) => acc + c.costoTotal + c.transporte + c.isv, 0);

  // Total acumulado que la pulpería te debe (dinero propio)
  const totalMeDebo = compras
    .filter(c => c.origenPago === 'propio')
    .reduce((acc, c) => acc + c.costoTotal + c.transporte + c.isv, 0);

  const fiados = (resFiados.data || []).map(f => ({
    fila: f.id,
    grupoId: f.grupo_id || '',
    fechaIso: String(f.fecha || '').slice(0, 10),
    fechaLatam: isoALatam(f.fecha),
    hora: f.hora || '',
    cliente: f.cliente || '',
    detalle: f.detalle || '',
    monto: Number(f.monto) || 0,
    estado: f.estado || 'Pendiente',
    fechaPago: f.fecha_pago ? String(f.fecha_pago).slice(0, 10) : ''
  }));

  const saldoFiadosPendiente = fiados
    .filter(f => f.estado === 'Pendiente')
    .reduce((acc, f) => acc + f.monto, 0);

  const fiadosCobradosHoy = fiados
    .filter(f => f.estado === 'Pagado' && f.fechaPago === hoyIso)
    .reduce((acc, f) => acc + f.monto, 0);

  const bancosRaw = (resBancos.data || []).map(b => ({
    fila: b.id,
    grupoId: b.grupo_id || '',
    fechaIso: String(b.fecha || '').slice(0, 10),
    fechaLatam: isoALatam(b.fecha),
    banco: b.banco || '',
    tipo: b.tipo || 'Ingreso',
    detalle: b.detalle || '',
    monto: Number(b.monto) || 0
  }));

  const bacRetirosRaw = bancosRaw.filter(b => normTxt(b.banco).includes('bac') && normTxt(b.tipo).includes('retiro'));
  const atlRetirosRaw = bancosRaw.filter(b => normTxt(b.banco).includes('atl') && normTxt(b.tipo).includes('retiro'));

  // Agrupar ventas por grupoId para generar movimientos con detalle real
  const construirMovimientosDesdeVentas = (filtroBanco, nombreBanco) => {
    const mapa = new Map();
    todasLasVentas
      .filter(v => normTxt(v.metodo).includes(filtroBanco))
      .forEach(v => {
        const k = v.grupoId || `VTA_${v.fila}`;
        if (!mapa.has(k)) {
          mapa.set(k, {
            fila: `v_${k}`,
            grupoId: k,
            fechaIso: v.fechaIso,
            fechaLatam: v.fechaLatam,
            banco: nombreBanco,
            tipo: 'Ingreso',
            items: [],
            monto: 0
          });
        }
        const m = mapa.get(k);
        m.items.push(`${v.cantidad}x ${v.producto}`);
        m.monto += v.subtotal;
      });
    return Array.from(mapa.values()).map(m => ({
      fila: m.fila,
      grupoId: m.grupoId,
      fechaIso: m.fechaIso,
      fechaLatam: m.fechaLatam,
      banco: m.banco,
      tipo: m.tipo,
      detalle: `Venta: ${m.items.join(', ')}`,
      monto: m.monto
    }));
  };

  const bacIngresosMovs = construirMovimientosDesdeVentas('bac', 'BAC');
  const atlIngresosMovs = construirMovimientosDesdeVentas('atl', 'Atlántida');

  const ordenarDesc = (a, b) => String(b.fechaIso || '').localeCompare(String(a.fechaIso || ''));
  const bacMovs = [...bacIngresosMovs, ...bacRetirosRaw].sort(ordenarDesc);
  const atlMovs = [...atlIngresosMovs, ...atlRetirosRaw].sort(ordenarDesc);

  // Ingresos reales desde ventas por método
  const ventasBacTotal = bacIngresosMovs.reduce((a, m) => a + m.monto, 0);
  const ventasAtlTotal = atlIngresosMovs.reduce((a, m) => a + m.monto, 0);

  // Retiros registrados en tabla `bancos`
  const retirosBac = bacRetirosRaw.reduce((a, m) => a + m.monto, 0);
  const retirosAtl = atlRetirosRaw.reduce((a, m) => a + m.monto, 0);

  const bacSaldo = Math.max(0, ventasBacTotal - retirosBac);
  const atlSaldo = Math.max(0, ventasAtlTotal - retirosAtl);

  const retirosBancoHoy = bancosRaw
    .filter(b => b.tipo === 'Retiro' && b.fechaIso === hoyIso)
    .reduce((a, b) => a + b.monto, 0);

  const cajaRows = resCaja.data || [];
  const billetes = DENOMINACIONES_CAJA.map(val => {
    const row = cajaRows.find(r => Number(r.denominacion) === val);
    return { valor: val, cantidad: row ? Number(row.cantidad_actual) || 0 : 0 };
  });
  const billetesIniciales = DENOMINACIONES_CAJA.map(val => {
    const row = cajaRows.find(r => Number(r.denominacion) === val);
    return { valor: val, cantidad: row ? Number(row.cantidad_inicial) || 0 : 0 };
  });

  const proveedores = (resProv.data || []).map(p => ({
    fila: p.id,
    nombre: p.nombre || '',
    telefono: p.telefono || '',
    dias: p.dias || ''
  }));

  const buscados = (resBuscados.data || []).map(b => ({
    fila: b.id,
    producto: b.producto || '',
    enCatalogo: Boolean(b.en_catalogo),
    veces: Number(b.veces) || 1
  }));

  return {
    hoyIso,
    hoyLatam,
    productos,
    todasLasVentas,
    historialHoy,
    ventasHoy,
    ventasEfectivoHoy,
    ventasBancoHoy,
    ventasFiadoHoy,
    compras,
    comprasHoy,
    totalMeDebo,
    gastos,
    gastosHoy,
    fiados,
    saldoFiadosPendiente,
    fiadosCobradosHoy,
    retirosBancoHoy,
    bancos: {
      bac: { saldo: bacSaldo, movimientos: bacMovs },
      atlantida: { saldo: atlSaldo, movimientos: atlMovs }
    },
    billetes,
    billetesIniciales,
    proveedores,
    buscados
  };
}

/* ==================== VENTAS ==================== */
async function sbRegistrarVenta(carrito, metodoPago, clienteFiado, fechaCustom, horaCustom) {
  if (window.ROL_USUARIO !== 'admin') {
    throw new Error('Solo el administrador puede registrar ventas.');
  }
  const { fechaIso: hoyIso, hora: horaActual } = obtenerFechaHoraHN();
  const fecha = fechaCustom || hoyIso;
  const hora = horaCustom || horaActual;
  const grupoId = `VTA_${Date.now()}`;

  const esMerma = String(metodoPago || '').toLowerCase().includes('merma');
  const filasVenta = carrito.map(it => ({
    grupo_id: grupoId,
    fecha,
    hora,
    producto: it.nombre,
    categoria: it.categoria || 'General',
    cantidad: Number(it.cantidad) || 1,
    precio: Math.round(Number(it.precio) || 0),
    subtotal: esMerma ? 0 : Math.round((Number(it.cantidad) || 1) * (Number(it.precio) || 0)),
    metodo: metodoPago
  }));

  const { error: errV } = await sb.from('ventas').insert(filasVenta);
  if (errV) throw errV;

  for (const it of carrito) {
    if (!it.fila) continue;
    const { data: p } = await sb.from('productos').select('stock').eq('id', it.fila).single();
    if (p) {
      const nuevoStk = Math.max(0, (Number(p.stock) || 0) - (Number(it.cantidad) || 1));
      await sb.from('productos').update({ stock: nuevoStk }).eq('id', it.fila);
    }
  }

  const total = filasVenta.reduce((a, r) => a + r.subtotal, 0);
  const detalle = carrito.map(it => `${it.cantidad}x ${it.nombre}`).join(', ');

  if (metodoPago === 'BAC' || metodoPago === 'Atlántida') {
    const { error: errB } = await sb.from('bancos').insert({
      grupo_id: grupoId,
      fecha,
      banco: metodoPago,
      tipo: 'Ingreso',
      detalle: `Venta: ${detalle}`,
      monto: total
    });
    if (errB) console.error('Error guardando en bancos:', errB);
  } else if (metodoPago === 'Fiado') {
    const { error: errF } = await sb.from('fiados').insert({
      grupo_id: grupoId,
      fecha,
      hora,
      cliente: String(clienteFiado || '').trim() || 'Cliente',
      detalle,
      monto: total,
      estado: 'Pendiente'
    });
    if (errF) throw new Error('No se pudo guardar en fiados: ' + errF.message);
  }

  return await sbObtenerDatosIniciales();
}

async function sbEliminarVenta(id) {
  const { data: v } = await sb.from('ventas').select('*').eq('id', id).single();
  if (v) {
    const { data: prods } = await sb.from('productos').select('id, stock, nombre');
    const match = (prods || []).find(p => normTxt(p.nombre) === normTxt(v.producto));
    if (match) {
      await sb.from('productos').update({ stock: (Number(match.stock) || 0) + (Number(v.cantidad) || 0) }).eq('id', match.id);
    }
    await sb.from('ventas').delete().eq('id', id);
  }
  return await sbObtenerDatosIniciales();
}

async function sbEliminarGrupoVentas(ids) {
  if (!ids || !ids.length) return await sbObtenerDatosIniciales();
  const { data: filas } = await sb.from('ventas').select('*').in('id', ids);
  const { data: prods } = await sb.from('productos').select('id, stock, nombre');

  const grupoIds = new Set();
  for (const v of (filas || [])) {
    if (v.grupo_id) grupoIds.add(v.grupo_id);
    const match = (prods || []).find(p => normTxt(p.nombre) === normTxt(v.producto));
    if (match) {
      match.stock = (Number(match.stock) || 0) + (Number(v.cantidad) || 0);
      await sb.from('productos').update({ stock: match.stock }).eq('id', match.id);
    }
  }

  await sb.from('ventas').delete().in('id', ids);
  for (const gId of grupoIds) {
    await sb.from('bancos').delete().eq('grupo_id', gId);
    await sb.from('fiados').delete().eq('grupo_id', gId);
  }
  return await sbObtenerDatosIniciales();
}

async function sbActualizarVentaCompleta({ grupoId, fecha, hora, metodo, cliente, itemsOriginales, itemsNuevos }) {
  const { data: prods } = await sb.from('productos').select('id, stock, nombre');
  const mapProd = new Map((prods || []).map(p => [normTxt(p.nombre), p]));

  for (const orig of (itemsOriginales || [])) {
    const p = mapProd.get(normTxt(orig.producto));
    if (p) p.stock = (Number(p.stock) || 0) + (Number(orig.cantidad) || 0);
  }
  for (const n of (itemsNuevos || [])) {
    const p = mapProd.get(normTxt(n.producto));
    if (p) p.stock = Math.max(0, (Number(p.stock) || 0) - (Number(n.cantidad) || 0));
  }

  const tocados = new Set([
    ...(itemsOriginales || []).map(x => normTxt(x.producto)),
    ...(itemsNuevos || []).map(x => normTxt(x.producto))
  ]);
  for (const k of tocados) {
    const p = mapProd.get(k);
    if (p) await sb.from('productos').update({ stock: p.stock }).eq('id', p.id);
  }

  await sb.from('ventas').delete().eq('grupo_id', grupoId);
  await sb.from('bancos').delete().eq('grupo_id', grupoId);
  await sb.from('fiados').delete().eq('grupo_id', grupoId);

  if (itemsNuevos && itemsNuevos.length > 0) {
    const esMerma = String(metodo || '').toLowerCase().includes('merma');
    const filas = itemsNuevos.map(it => ({
      grupo_id: grupoId,
      fecha,
      hora,
      producto: it.producto,
      categoria: it.categoria || 'General',
      cantidad: Number(it.cantidad) || 1,
      precio: Math.round(Number(it.precio) || 0),
      subtotal: esMerma ? 0 : Math.round((Number(it.cantidad) || 1) * (Number(it.precio) || 0)),
      metodo
    }));
    const { error } = await sb.from('ventas').insert(filas);
    if (error) throw error;

    const total = filas.reduce((a, r) => a + r.subtotal, 0);
    const detalle = filas.map(it => `${it.cantidad}x ${it.producto}`).join(', ');

    if (metodo === 'BAC' || metodo === 'Atlántida') {
      await sb.from('bancos').insert({
        grupo_id: grupoId,
        fecha,
        banco: metodo,
        tipo: 'Ingreso',
        detalle: `Venta: ${detalle}`,
        monto: total
      });
    } else if (metodo === 'Fiado') {
      const { hora: horaActual } = obtenerFechaHoraHN();
      const { error: errF } = await sb.from('fiados').insert({
        grupo_id: grupoId,
        fecha,
        hora: hora || horaActual,
        cliente: String(cliente || '').trim() || 'Cliente',
        detalle,
        monto: total,
        estado: 'Pendiente'
      });
      if (errF) throw new Error('No se pudo actualizar en fiados: ' + errF.message);
    }
  }

  return await sbObtenerDatosIniciales();
}

/* ==================== BUSCADOS (SOLICITADOS) ==================== */
async function sbRegistrarProductoBuscado(nombre, enCatalogo, cantidad) {
  const { data: existentes } = await sb.from('buscados').select('*');
  const match = (existentes || []).find(b => normTxt(b.producto) === normTxt(nombre));
  if (match) {
    await sb.from('buscados')
      .update({ veces: (Number(match.veces) || 1) + (Number(cantidad) || 1) })
      .eq('id', match.id);
  } else {
    await sb.from('buscados').insert({
      producto: nombre,
      en_catalogo: Boolean(enCatalogo),
      veces: Number(cantidad) || 1
    });
  }
  return await sbObtenerDatosIniciales();
}

async function sbEliminarProductoBuscado(id) {
  await sb.from('buscados').delete().eq('id', id);
  return await sbObtenerDatosIniciales();
}

/* ==================== PRODUCTOS ==================== */
async function sbActualizarProductoRapido(id, precio, cantidad) {
  const { error } = await sb.from('productos').update({ precio, stock: cantidad }).eq('id', id);
  if (error) throw error;
  return await sbObtenerDatosIniciales();
}

async function sbAgregarProductoNuevo(categoria, pestana, tabla, nombre, precio, cantidad) {
  const { error } = await sb.from('productos').insert({
    categoria, pestana, tabla, nombre, precio, stock: cantidad
  });
  if (error) throw error;
  return await sbObtenerDatosIniciales();
}

async function sbEditarProductoCompleto(id, categoria, pestana, tabla, nombre, precio, cantidad) {
  const { error } = await sb.from('productos')
    .update({ categoria, pestana, tabla, nombre, precio, stock: cantidad })
    .eq('id', id);
  if (error) throw error;
  return await sbObtenerDatosIniciales();
}

async function sbEliminarProductoCatalogo(id) {
  const { error } = await sb.from('productos').delete().eq('id', id);
  if (error) throw error;
  return await sbObtenerDatosIniciales();
}

/* ==================== AJUSTE DE MERMA (SOLO DESCUENTA STOCK) ==================== */
async function sbRegistrarMerma(filaId, nombreProducto, cantidad, motivo) {
  const cant = Math.max(1, Number(cantidad) || 1);
  if (filaId) {
    const { data: p, error: errP } = await sb.from('productos').select('stock').eq('id', filaId).single();
    if (errP) throw errP;
    const nuevoStk = Math.max(0, (Number(p?.stock) || 0) - cant);
    const { error: errU } = await sb.from('productos').update({ stock: nuevoStk }).eq('id', filaId);
    if (errU) throw errU;
  } else {
    const { data: prods } = await sb.from('productos').select('id, stock, nombre');
    const match = (prods || []).find(p => normTxt(p.nombre) === normTxt(nombreProducto));
    if (!match) throw new Error('Producto no encontrado en el catálogo.');
    const nuevoStk = Math.max(0, (Number(match.stock) || 0) - cant);
    const { error: errU } = await sb.from('productos').update({ stock: nuevoStk }).eq('id', match.id);
    if (errU) throw errU;
  }
  return await sbObtenerDatosIniciales();
}

/* ==================== COMPRAS ==================== */
async function sbRegistrarCompraDetallada(proveedor, items, sumarStock, transporte, fechaCustom, horaCustom, isvTotal, origenPago = 'caja') {
  const { fechaIso: hoyIso, hora: horaActual } = obtenerFechaHoraHN();
  const fecha = fechaCustom || hoyIso;
  const hora = horaCustom || horaActual;
  const grupoId = `COMP_${Date.now()}`;

  const filas = items.map((it, idx) => ({
    grupo_id: grupoId,
    fecha,
    hora,
    proveedor: proveedor || 'General',
    producto: it.esRegalo ? `${it.producto} (Regalo)` : it.producto,
    cantidad: Number(it.cantidad) || 1,
    costo_unitario: Number(it.costoUnitario) || 0,
    costo_total: Number(it.costoTotal) || 0,
    precio_venta: Number(it.precioVenta) || 0,
    transporte: idx === 0 ? (Number(transporte) || 0) : 0,
    isv: idx === 0 ? (Number(isvTotal) || 0) : 0,
    sumo_stock: Boolean(sumarStock),
    origen_pago: origenPago || 'caja'
  }));

  const { error } = await sb.from('compras').insert(filas);
  if (error) throw error;

  if (sumarStock) {
    for (const it of items) {
      if (!it.fila) continue;
      const { data: p } = await sb.from('productos').select('stock').eq('id', it.fila).single();
      if (p) {
        const nuevo = (Number(p.stock) || 0) + (Number(it.cantidad) || 1);
        await sb.from('productos').update({ stock: nuevo }).eq('id', it.fila);
      }
    }
  }

  return await sbObtenerDatosIniciales();
}

async function sbEliminarCompra(id) {
  await sb.from('compras').delete().eq('id', id);
  return await sbObtenerDatosIniciales();
}

async function sbEliminarGrupoCompras(ids) {
  if (ids && ids.length) await sb.from('compras').delete().in('id', ids);
  return await sbObtenerDatosIniciales();
}

async function sbActualizarCompraCompleta({ grupoId, fecha, hora, proveedor, transporte, isv, origenPago, itemsOriginales, itemsNuevos }) {
  const { data: prods } = await sb.from('productos').select('id, stock, nombre');
  const mapProd = new Map((prods || []).map(p => [normTxt(p.nombre), p]));
  const limpiarReg = s => normTxt(String(s || '').replace(/\(regalo\)/gi, ''));

  for (const orig of (itemsOriginales || [])) {
    if (!orig.sumoStock) continue;
    const p = mapProd.get(limpiarReg(orig.producto));
    if (p) p.stock = Math.max(0, (Number(p.stock) || 0) - (Number(orig.cantidad) || 0));
  }
  for (const n of (itemsNuevos || [])) {
    if (!n.sumoStock) continue;
    const p = mapProd.get(limpiarReg(n.producto));
    if (p) p.stock = (Number(p.stock) || 0) + (Number(n.cantidad) || 0);
  }
  const tocados = new Set([
    ...(itemsOriginales || []).map(x => limpiarReg(x.producto)),
    ...(itemsNuevos || []).map(x => limpiarReg(x.producto))
  ]);
  for (const k of tocados) {
    const p = mapProd.get(k);
    if (p) await sb.from('productos').update({ stock: p.stock }).eq('id', p.id);
  }

  await sb.from('compras').delete().eq('grupo_id', grupoId);

  if (itemsNuevos && itemsNuevos.length > 0) {
    const filas = itemsNuevos.map((it, idx) => {
      const cant = Math.max(1, Number(it.cantidad) || 1);
      const tot = it.esRegalo ? 0 : (Number(it.costoTotal) || 0);
      return {
        grupo_id: grupoId,
        fecha,
        hora,
        proveedor: proveedor || 'General',
        producto: it.producto,
        cantidad: cant,
        costo_unitario: cant > 0 ? tot / cant : 0,
        costo_total: tot,
        precio_venta: Number(it.precioVenta) || 0,
        transporte: idx === 0 ? (Number(transporte) || 0) : 0,
        isv: idx === 0 ? (Number(isv) || 0) : 0,
        sumo_stock: Boolean(it.sumoStock),
        origen_pago: origenPago || 'caja'
      };
    });
    const { error } = await sb.from('compras').insert(filas);
    if (error) throw error;
  }

  return await sbObtenerDatosIniciales();
}

/* ==================== GASTOS / EXTRAS (INDIVIDUAL Y EN LOTE) ==================== */
async function sbRegistrarGasto(concepto, categoria, monto, fechaCustom, horaCustom) {
  const { fechaIso: hoyIso, hora: horaActual } = obtenerFechaHoraHN();
  const { error } = await sb.from('gastos').insert({
    fecha: fechaCustom || hoyIso,
    hora: horaCustom || horaActual,
    concepto,
    categoria: categoria || 'Operativo',
    monto: Number(monto) || 0
  });
  if (error) throw error;
  return await sbObtenerDatosIniciales();
}

async function sbRegistrarGastosLote(lista) {
  if (!lista || !lista.length) return await sbObtenerDatosIniciales();
  const { fechaIso: hoyIso, hora: horaActual } = obtenerFechaHoraHN();
  const filas = lista.map(g => ({
    fecha: g.fecha || hoyIso,
    hora: g.hora || horaActual,
    concepto: g.concepto,
    categoria: g.categoria || 'Operativo',
    monto: Number(g.monto) || 0
  }));
  const { error } = await sb.from('gastos').insert(filas);
  if (error) throw error;
  return await sbObtenerDatosIniciales();
}

async function sbEliminarGasto(id) {
  const { error } = await sb.from('gastos').delete().eq('id', id);
  if (error) throw error;
  return await sbObtenerDatosIniciales();
}

/* ==================== CAJA, BANCOS, FIADOS Y PROVEEDORES ==================== */
async function sbGuardarArqueoCaja(act, ini) {
  const rows = DENOMINACIONES_CAJA.map((val, i) => ({
    denominacion: val,
    cantidad_actual: Math.max(0, Number(act[i]) || 0),
    cantidad_inicial: Math.max(0, Number(ini[i]) || 0)
  }));
  const { error } = await sb.from('caja').upsert(rows, { onConflict: 'denominacion' });
  if (error) throw error;
  return await sbObtenerDatosIniciales();
}

async function sbCerrarDiaYPrepararSiguiente(act) {
  const rows = DENOMINACIONES_CAJA.map((val, i) => ({
    denominacion: val,
    cantidad_actual: Math.max(0, Number(act[i]) || 0),
    cantidad_inicial: Math.max(0, Number(act[i]) || 0)
  }));
  const { error } = await sb.from('caja').upsert(rows, { onConflict: 'denominacion' });
  if (error) throw error;
  const datos = await sbObtenerDatosIniciales();
  return { mensaje: 'Día cerrado. Caja inicial actualizada.', datos };
}

async function sbCobrarFiado(id, abono) {
  const { fechaIso: hoyIso, hora: horaActual } = obtenerFechaHoraHN();
  const { data: f } = await sb.from('fiados').select('*').eq('id', id).single();
  if (f) {
    const rest = (Number(f.monto) || 0) - abono;
    if (rest <= 0) {
      await sb.from('fiados').update({ estado: 'Pagado', fecha_pago: hoyIso }).eq('id', id);
    } else {
      await sb.from('fiados').update({ monto: rest }).eq('id', id);
      await sb.from('fiados').insert({
        fecha: hoyIso,
        hora: horaActual,
        cliente: f.cliente,
        detalle: `Abono a: ${f.detalle}`,
        monto: abono,
        estado: 'Pagado',
        fecha_pago: hoyIso
      });
    }
  }
  return await sbObtenerDatosIniciales();
}

async function sbCobrarFiadoClienteGeneral(cliente, abono) {
  const { fechaIso: hoyIso, hora: horaActual } = obtenerFechaHoraHN();
  const { data: todos } = await sb.from('fiados').select('*').eq('estado', 'Pendiente').order('id', { ascending: true });
  const cuentas = (todos || []).filter(f => normTxt(f.cliente) === normTxt(cliente));
  let restante = abono;

  for (const c of cuentas) {
    if (restante <= 0) break;
    const m = Number(c.monto) || 0;
    if (restante >= m) {
      await sb.from('fiados').update({ estado: 'Pagado', fecha_pago: hoyIso }).eq('id', c.id);
      restante -= m;
    } else {
      await sb.from('fiados').update({ monto: m - restante }).eq('id', c.id);
      await sb.from('fiados').insert({
        fecha: hoyIso,
        hora: horaActual,
        cliente: c.cliente,
        detalle: `Abono parcial a: ${c.detalle}`,
        monto: restante,
        estado: 'Pagado',
        fecha_pago: hoyIso
      });
      restante = 0;
    }
  }
  return await sbObtenerDatosIniciales();
}

async function sbRetirarBancoACero(banco) {
  const { fechaIso: hoyIso, hora: horaActual } = obtenerFechaHoraHN();
  const pref = normTxt(banco).slice(0, 3); // 'bac' o 'atl'

  const [resVentas, resBancos] = await Promise.all([
    sb.from('ventas').select('metodo, subtotal'),
    sb.from('bancos').select('banco, tipo, monto')
  ]);

  const ingresosVentas = (resVentas.data || [])
    .filter(v => normTxt(v.metodo).includes(pref))
    .reduce((a, v) => a + (Number(v.subtotal) || 0), 0);

  const retirosPrevios = (resBancos.data || [])
    .filter(m => normTxt(m.banco).includes(pref) && normTxt(m.tipo).includes('retiro'))
    .reduce((a, m) => a + (Number(m.monto) || 0), 0);

  const saldo = Math.round(ingresosVentas - retirosPrevios);

  if (saldo > 0) {
    const { error } = await sb.from('bancos').insert({
      fecha: hoyIso,
      hora: horaActual, // <-- ESTA LÍNEA FALTABA
      banco,
      tipo: 'Retiro',
      detalle: 'Retiro total a caja',
      monto: saldo
    });
    if (error) throw error;
  }
  return await sbObtenerDatosIniciales();
}

async function sbGuardarProveedor(nombre, telefono, dias) {
  const { data: todos } = await sb.from('proveedores').select('*');
  const match = (todos || []).find(p => normTxt(p.nombre) === normTxt(nombre));
  if (match) {
    await sb.from('proveedores').update({ telefono, dias }).eq('id', match.id);
  } else {
    await sb.from('proveedores').insert({ nombre, telefono, dias });
  }
  return await sbObtenerDatosIniciales();
}

/* ==================== ADAPTADOR google.script.run ==================== */
function crearRunner(okCb = null, errCb = null) {
  const ejecutar = (fn, ...args) => {
    fn(...args)
      .then(res => { if (okCb) okCb(res); })
      .catch(err => {
        console.error('Supabase error:', err);
        if (errCb) errCb(err?.message || String(err));
      });
  };
  return {
    withSuccessHandler(cb) { return crearRunner(cb, errCb); },
    withFailureHandler(cb) { return crearRunner(okCb, cb); },
    obtenerDatosIniciales: () => ejecutar(sbObtenerDatosIniciales),
    registrarVenta: (...a) => ejecutar(sbRegistrarVenta, ...a),
    eliminarVenta: (...a) => ejecutar(sbEliminarVenta, ...a),
    eliminarGrupoVentas: (...a) => ejecutar(sbEliminarGrupoVentas, ...a),
    actualizarVentaCompleta: (...a) => ejecutar(sbActualizarVentaCompleta, ...a),
    registrarProductoBuscado: (...a) => ejecutar(sbRegistrarProductoBuscado, ...a),
    eliminarProductoBuscado: (...a) => ejecutar(sbEliminarProductoBuscado, ...a),
    actualizarProductoRapido: (...a) => ejecutar(sbActualizarProductoRapido, ...a),
    agregarProductoNuevo: (...a) => ejecutar(sbAgregarProductoNuevo, ...a),
    editarProductoCompleto: (...a) => ejecutar(sbEditarProductoCompleto, ...a),
    eliminarProductoCatalogo: (...a) => ejecutar(sbEliminarProductoCatalogo, ...a),
    registrarMerma: (...a) => ejecutar(sbRegistrarMerma, ...a),
    registrarCompraDetallada: (...a) => ejecutar(sbRegistrarCompraDetallada, ...a),
    eliminarCompra: (...a) => ejecutar(sbEliminarCompra, ...a),
    eliminarGrupoCompras: (...a) => ejecutar(sbEliminarGrupoCompras, ...a),
    actualizarCompraCompleta: (...a) => ejecutar(sbActualizarCompraCompleta, ...a),
    registrarGasto: (...a) => ejecutar(sbRegistrarGasto, ...a),
    registrarGastosLote: (...a) => ejecutar(sbRegistrarGastosLote, ...a),
    eliminarGasto: (...a) => ejecutar(sbEliminarGasto, ...a),
    guardarArqueoCaja: (...a) => ejecutar(sbGuardarArqueoCaja, ...a),
    cerrarDiaYPrepararSiguiente: (...a) => ejecutar(sbCerrarDiaYPrepararSiguiente, ...a),
    cobrarFiado: (...a) => ejecutar(sbCobrarFiado, ...a),
    cobrarFiadoClienteGeneral: (...a) => ejecutar(sbCobrarFiadoClienteGeneral, ...a),
    retirarBancoACero: (...a) => ejecutar(sbRetirarBancoACero, ...a),
    guardarProveedor: (...a) => ejecutar(sbGuardarProveedor, ...a)
  };
}

window.google = window.google || {};
window.google.script = { run: crearRunner() };