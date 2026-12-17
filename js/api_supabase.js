const ZONA_HORARIA = 'America/Tegucigalpa';
let canalRealtime = null;

function fechaHoyISO() {
  const ahora = new Date();
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: ZONA_HORARIA, year: 'numeric', month: '2-digit', day: '2-digit'
  });
  return fmt.format(ahora); // YYYY-MM-DD
}

function horaAhoraLocal() {
  return new Intl.DateTimeFormat('es-HN', {
    timeZone: ZONA_HORARIA, hour: '2-digit', minute: '2-digit', hour12: false
  }).format(new Date());
}

function isoALatam(iso) {
  const s = String(iso || '').slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    const [y, m, d] = s.split('-');
    return `${d}/${m}/${y}`;
  }
  return s;
}

function normTxt(t) {
  return String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
}

function r2(n) {
  return Number((Number(n) || 0).toFixed(2));
}

/* ==================== MODAL DE REDONDEO DE COMPRA ==================== */
function preguntarRedondeoCompra(totalExacto) {
  return new Promise(resolve => {
    const arriba = Math.ceil(totalExacto);
    const abajo = Math.floor(totalExacto);
    const difArriba = (arriba - totalExacto).toFixed(2);
    const difAbajo = (totalExacto - abajo).toFixed(2);

    const prev = document.getElementById('modalRedondeoCompraOverlay');
    if (prev) prev.remove();

    const overlay = document.createElement('div');
    overlay.id = 'modalRedondeoCompraOverlay';
    overlay.style.cssText = [
      'position:fixed', 'inset:0', 'z-index:10000',
      'background:rgba(10,12,18,0.78)', 'backdrop-filter:blur(4px)',
      'display:flex', 'align-items:center', 'justify-content:center',
      'padding:16px'
    ].join(';');

    overlay.innerHTML = `
      <div style="
        width:100%; max-width:360px;
        background:#1c212b; color:#f1f5f9;
        border:1px solid #2a3140; border-radius:16px;
        padding:20px; box-shadow:0 20px 50px rgba(0,0,0,0.55);
        font-family:system-ui,-apple-system,sans-serif;
      ">
        <div style="font-size:1.08rem; font-weight:700; margin-bottom:6px; text-align:center;">
          Total con centavos
        </div>
        <div style="font-size:1.65rem; font-weight:800; color:#7c8ff5; text-align:center; margin-bottom:8px;">
          L ${totalExacto.toFixed(2)}
        </div>
        <div style="font-size:0.86rem; color:#94a3b8; text-align:center; margin-bottom:16px;">
          ¿Cómo deseas registrarlo en Caja?
        </div>

        <div style="display:flex; flex-direction:column; gap:10px;">
          <button type="button" data-op="arriba" style="
            width:100%; padding:13px 14px; border-radius:12px;
            border:1px solid #7c8ff5; background:#242c44; color:#ffffff;
            font-size:0.96rem; font-weight:700; cursor:pointer;
            display:flex; justify-content:space-between; align-items:center;
          ">
            <span>⬆️ Redondear arriba</span>
            <span>L ${arriba.toFixed(2)} <small style="color:#a5b4fc;">(+${difArriba})</small></span>
          </button>

          <button type="button" data-op="abajo" style="
            width:100%; padding:13px 14px; border-radius:12px;
            border:1px solid #2a3140; background:#12151c; color:#f1f5f9;
            font-size:0.96rem; font-weight:700; cursor:pointer;
            display:flex; justify-content:space-between; align-items:center;
          ">
            <span>⬇️ Redondear abajo</span>
            <span>L ${abajo.toFixed(2)} <small style="color:#94a3b8;">(-${difAbajo})</small></span>
          </button>

          <button type="button" data-op="exacto" style="
            width:100%; padding:12px 14px; border-radius:12px;
            border:1px solid #2a3140; background:#12151c; color:#cbd5e1;
            font-size:0.92rem; font-weight:600; cursor:pointer;
            display:flex; justify-content:space-between; align-items:center;
          ">
            <span>🎯 Dejar exacto</span>
            <span>L ${totalExacto.toFixed(2)}</span>
          </button>
        </div>

        <button type="button" data-op="cancelar" style="
          width:100%; margin-top:12px; padding:9px;
          background:transparent; border:none; color:#f87171;
          font-size:0.88rem; font-weight:600; cursor:pointer;
        ">
          Cancelar registro
        </button>
      </div>
    `;

    const cerrar = val => {
      overlay.remove();
      resolve(val);
    };

    overlay.querySelectorAll('button[data-op]').forEach(btn => {
      btn.addEventListener('click', () => cerrar(btn.dataset.op));
    });

    overlay.addEventListener('click', e => {
      if (e.target === overlay) cerrar('cancelar');
    });

    document.body.appendChild(overlay);
  });
}

/* ==================== AUTENTICACIÓN (LOGIN / LOGOUT) ==================== */
async function iniciarSesionApp() {
  let email = document.getElementById('loginEmail').value.trim();
  const password = document.getElementById('loginPassword').value;
  const errEl = document.getElementById('loginError');
  errEl.textContent = '';

  if (!email || !password) {
    errEl.textContent = 'Ingresa tu usuario y contraseña.';
    return;
  }

  if (!email.includes('@')) {
    email += '@gmail.com';
  }

  try {
    const { error } = await sb.auth.signInWithPassword({ email, password });
    if (error) {
      errEl.textContent = `Error: ${error.message}`;
      return;
    }
    document.getElementById('loginOverlay').classList.add('oculto');
    iniciarRealtimeSupabase();
    if (typeof sincronizarTodo === 'function') {
      sincronizarTodo(true);
    }
  } catch (e) {
    errEl.textContent = `Error de conexión: ${e.message || e}`;
  }
}

async function cerrarSesionApp() {
  if (!confirm('¿Cerrar sesión en este dispositivo?')) return;
  if (canalRealtime) { sb.removeChannel(canalRealtime); canalRealtime = null; }
  await sb.auth.signOut();
  document.getElementById('loginOverlay').classList.remove('oculto');
}

function iniciarRealtimeSupabase() {
  if (canalRealtime) return;
  canalRealtime = sb.channel('pulperia-realtime')
    .on('postgres_changes', { event: '*', schema: 'public' }, () => {
      if (typeof hayEdicionActivaUsuario === 'function' && typeof sincronizacionEnCurso !== 'undefined') {
        if (!hayEdicionActivaUsuario() && !sincronizacionEnCurso) {
          sincronizarTodo(false);
        }
      }
    })
    .subscribe();
}

/* ==================== LECTURA PRINCIPAL ==================== */
async function obtenerDatosInicialesSupabase() {
  const hoyIso = fechaHoyISO();
  const hoyLatam = isoALatam(hoyIso);

  const [resProd, resVentas, resCaja, resComp, resBanc, resFia, resProv, resBusc] = await Promise.all([
    sb.from('productos').select('*').order('id', { ascending: true }),
    sb.from('ventas').select('*').order('id', { ascending: false }),
    sb.from('caja').select('*').order('denominacion', { ascending: false }),
    sb.from('compras').select('*').order('id', { ascending: false }),
    sb.from('bancos').select('*').order('id', { ascending: false }),
    sb.from('fiados').select('*').order('id', { ascending: false }),
    sb.from('proveedores').select('*').order('nombre', { ascending: true }),
    sb.from('buscados').select('*').order('veces', { ascending: false })
  ]);

  const productos = (resProd.data || []).map(p => ({
    fila: p.id,
    categoria: p.categoria || 'General',
    pestana: p.pestana || 'General',
    tabla: p.tabla || 'General',
    nombre: p.nombre,
    precio: Math.round(Number(p.precio) || 0),
    cantidad: Number(p.stock) || 0,
    ultimoCosto: Number(p.ultimo_costo) > 0 ? Number(p.ultimo_costo) : null,
    ultimoProveedor: p.ultimo_proveedor || 'General',
    margenPct: null
  }));

  // Caja
  const denoms = [500, 200, 100, 50, 20, 10, 5, 2, 1];
  const mapaCaja = new Map((resCaja.data || []).map(r => [Number(r.denominacion), r]));
  const billetes = denoms.map(v => ({ valor: v, cantidad: Number(mapaCaja.get(v)?.cantidad_actual || 0) }));
  const billetesIniciales = denoms.map(v => ({ valor: v, cantidad: Number(mapaCaja.get(v)?.cantidad_inicial || 0) }));
  const cajaInicial = billetesIniciales.reduce((acc, b) => acc + (b.valor * b.cantidad), 0);

  // Compras (conservando 2 decimales y separando ISV si existe columna)
  let totalCompras = 0;
  let comprasHoy = 0;
  const ultimosCostos = {};
  const compras = (resComp.data || []).map(c => {
    const fIso = String(c.fecha || '').slice(0, 10);
    const costoTot = r2(c.costo_total);
    const transp = r2(c.transporte);
    const isv = r2(c.isv);
    const desembolso = r2(costoTot + transp + isv);
    totalCompras = r2(totalCompras + desembolso);
    if (fIso === hoyIso) comprasHoy = r2(comprasHoy + desembolso);
    if (c.producto && Number(c.costo_unitario) > 0 && !ultimosCostos[c.producto.toLowerCase()]) {
      ultimosCostos[c.producto.toLowerCase()] = { costoUnitario: Number(c.costo_unitario), proveedor: c.proveedor || 'General' };
    }
    return {
      fila: c.id,
      fechaIso: fIso,
      fechaLatam: isoALatam(fIso),
      hora: c.hora || '',
      proveedor: c.proveedor || 'General',
      producto: c.producto || '',
      cantidad: Math.max(1, Number(c.cantidad) || 1),
      costoUnitario: r2(c.costo_unitario),
      costoTotal: costoTot,
      precioVenta: Math.round(Number(c.precio_venta) || 0),
      margen: c.margen,
      sumoStock: Boolean(c.sumo_stock),
      transporte: transp,
      isv: isv,
      grupoId: c.grupo_id || `COMP_${c.id}`
    };
  });

  productos.forEach(p => {
    const info = ultimosCostos[p.nombre.toLowerCase()];
    if (info && info.costoUnitario > 0) {
      p.ultimoCosto = info.costoUnitario;
      p.ultimoProveedor = info.proveedor;
    }
    if (p.ultimoCosto && p.precio > 0) {
      p.margenPct = Math.round(((p.precio - p.ultimoCosto) / p.precio) * 100);
    }
  });

  // Ventas
  let ventasHoy = 0, ventasEfectivoHoy = 0, ventasBancoHoy = 0, ventasFiadoHoy = 0;
  const historialHoy = [];
  const todasLasVentas = (resVentas.data || []).map(v => {
    const fIso = String(v.fecha || '').slice(0, 10);
    const obj = {
      fila: v.id,
      fechaIso: fIso,
      fechaLatam: isoALatam(fIso),
      hora: v.hora || '',
      categoria: v.categoria || 'General',
      producto: v.producto || '',
      cantidad: Number(v.cantidad) || 0,
      precio: Math.round(Number(v.precio) || 0),
      subtotal: Math.round(Number(v.subtotal) || 0),
      metodo: v.metodo || 'Efectivo',
      grupoId: v.grupo_id || `VTA_${fIso}_${v.hora}_${v.metodo}`
    };
    if (fIso === hoyIso) {
      ventasHoy += obj.subtotal;
      if (obj.metodo === 'Efectivo' || obj.metodo === 'Efectivo (Fiado)') ventasEfectivoHoy += obj.subtotal;
      else if (obj.metodo === 'Fiado') ventasFiadoHoy += obj.subtotal;
      else ventasBancoHoy += obj.subtotal;
      historialHoy.push(obj);
    }
    return obj;
  });

  // Bancos
  const movimientosBac = [], movimientosAtlantida = [];
  let saldoBac = 0, saldoAtlantida = 0, retirosBancoHoy = 0;
  (resBanc.data || []).forEach(m => {
    const fIso = String(m.fecha || '').slice(0, 10);
    const mov = {
      fila: m.id, fechaIso: fIso, fechaLatam: isoALatam(fIso), hora: m.hora || '',
      banco: m.banco || '', tipo: m.tipo || 'Ingreso', detalle: m.detalle || '',
      monto: Math.round(Number(m.monto) || 0), estado: m.estado || 'Activo'
    };
    if (mov.tipo === 'Retiro' && fIso === hoyIso && String(mov.detalle).includes('Retiro de efectivo')) {
      retirosBancoHoy += mov.monto;
    }
    if (mov.banco.toUpperCase() === 'BAC') {
      movimientosBac.push(mov);
      if (mov.estado === 'Activo') saldoBac += (mov.tipo === 'Retiro' ? -mov.monto : mov.monto);
    } else if (mov.banco.toUpperCase().includes('ATL')) {
      movimientosAtlantida.push(mov);
      if (mov.estado === 'Activo') saldoAtlantida += (mov.tipo === 'Retiro' ? -mov.monto : mov.monto);
    }
  });

  // Fiados
  let saldoFiadosPendiente = 0, fiadosCobradosHoy = 0;
  const fiados = (resFia.data || []).map(f => {
    const fIso = String(f.fecha || '').slice(0, 10);
    const fPagoIso = f.fecha_pago ? String(f.fecha_pago).slice(0, 10) : '';
    const monto = Math.round(Number(f.monto) || 0);
    if (f.estado === 'Pendiente') saldoFiadosPendiente += monto;
    else if (f.estado === 'Pagado' && fPagoIso === hoyIso) fiadosCobradosHoy += monto;
    return {
      fila: f.id, fechaIso: fIso, fechaLatam: isoALatam(fIso), hora: f.hora || '',
      cliente: f.cliente || 'Cliente', detalle: f.detalle || '', monto,
      estado: f.estado || 'Pendiente', grupoId: f.grupo_id || '', fechaPagoIso: fPagoIso
    };
  });

  const proveedores = (resProv.data || []).map(p => ({
    fila: p.id, nombre: p.nombre, telefono: p.telefono || '', dias: p.dias || '', notas: p.notas || ''
  }));

  const buscados = (resBusc.data || []).map(b => {
    const prodMatch = productos.find(p => normTxt(p.nombre) === normTxt(b.producto));
    return {
      fila: b.id, producto: b.producto, veces: Math.max(1, Number(b.veces) || 1),
      ultimaFecha: isoALatam(b.ultima_fecha), enCatalogo: Boolean(prodMatch) || Boolean(b.en_catalogo),
      stockActual: prodMatch ? prodMatch.cantidad : 0, filaProducto: prodMatch ? prodMatch.fila : null,
      estado: b.estado || 'Pendiente'
    };
  });

  return {
    hoyIso, hoyLatam, productos, billetes, billetesIniciales, cajaInicial,
    compras, totalCompras, comprasHoy,
    ventasHoy, ventasEfectivoHoy, ventasBancoHoy, ventasFiadoHoy, retirosBancoHoy,
    historialHoy, todasLasVentas,
    bancos: {
      bac: { saldo: Math.max(0, saldoBac), movimientos: movimientosBac },
      atlantida: { saldo: Math.max(0, saldoAtlantida), movimientos: movimientosAtlantida }
    },
    fiados, saldoFiadosPendiente, fiadosCobradosHoy, proveedores, buscados
  };
}

/* ==================== OPERACIONES EN SUPABASE ==================== */
async function sbRegistrarVenta(items, metodo, clienteFiado, fechaCustom = null, horaCustom = null) {
  const fecha = fechaCustom || fechaHoyISO();
  const hora = horaCustom || horaAhoraLocal();
  const grupoId = `VTA_${Date.now()}`;
  let total = 0; const resumen = [];
  const filas = items.map(it => {
    const cant = Number(it.cantidad) || 1, precio = Math.round(Number(it.precio) || 0);
    const subtotal = Math.round(cant * precio);
    total += subtotal; resumen.push(`${cant}x ${it.nombre}`);
    return { fecha, hora, categoria: it.categoria || 'General', producto: it.nombre, cantidad: cant, precio, subtotal, metodo, grupo_id: grupoId };
  });
  const { error: errVta } = await sb.from('ventas').insert(filas);
  if (errVta) throw new Error(errVta.message);

  for (const it of items) {
    const { data: prod } = await sb.from('productos').select('stock').eq('id', it.fila).single();
    if (prod) await sb.from('productos').update({ stock: Math.max(0, (Number(prod.stock) || 0) - Number(it.cantidad)) }).eq('id', it.fila);
  }
  if (metodo === 'Fiado' && total > 0) {
    await sb.from('fiados').insert([{ fecha, hora, cliente: clienteFiado || 'Cliente', detalle: resumen.join(', '), monto: total, estado: 'Pendiente', grupo_id: grupoId }]);
  } else if (metodo !== 'Efectivo' && total > 0) {
    await sb.from('bancos').insert([{ fecha, hora, banco: metodo, tipo: 'Ingreso', detalle: `Venta: ${resumen.join(', ')}`, monto: total, estado: 'Activo' }]);
  }
  return obtenerDatosInicialesSupabase();
}

async function sbEliminarVenta(idVenta) {
  const { data: v } = await sb.from('ventas').select('*').eq('id', idVenta).single();
  if (!v) return obtenerDatosInicialesSupabase();
  const { data: prod } = await sb.from('productos').select('id, stock').eq('nombre', v.producto).maybeSingle();
  if (prod) await sb.from('productos').update({ stock: (Number(prod.stock) || 0) + Number(v.cantidad) }).eq('id', prod.id);
  if (v.metodo !== 'Efectivo' && v.metodo !== 'Fiado' && v.subtotal > 0) {
    await sb.from('bancos').insert([{ fecha: fechaHoyISO(), hora: horaAhoraLocal(), banco: v.metodo, tipo: 'Retiro', detalle: `Anulación venta: ${v.producto}`, monto: v.subtotal, estado: 'Activo' }]);
  }
  await sb.from('ventas').delete().eq('id', idVenta);
  return obtenerDatosInicialesSupabase();
}

async function sbGuardarCaja(cantsDia, cantsIni) {
  const denoms = [500, 200, 100, 50, 20, 10, 5, 2, 1];
  const rows = denoms.map((d, i) => ({ denominacion: d, cantidad_actual: Number(cantsDia[i]) || 0, cantidad_inicial: Number(cantsIni[i]) || 0 }));
  await sb.from('caja').upsert(rows);
  return obtenerDatosInicialesSupabase();
}

async function sbCerrarDia(cantsCierre) {
  const denoms = [500, 200, 100, 50, 20, 10, 5, 2, 1];
  const rows = denoms.map((d, i) => ({ denominacion: d, cantidad_actual: Number(cantsCierre[i]) || 0, cantidad_inicial: Number(cantsCierre[i]) || 0 }));
  await sb.from('caja').upsert(rows);
  return { datos: await obtenerDatosInicialesSupabase(), mensaje: 'Día cerrado y caja inicial actualizada para mañana.' };
}

async function sbRetirarBancoACero(nombreBanco) {
  const { data: movs } = await sb.from('bancos').select('*').eq('estado', 'Activo');
  const target = String(nombreBanco).toUpperCase();
  let saldo = 0; const ids = [];
  (movs || []).forEach(m => {
    const match = target === 'BAC' ? m.banco.toUpperCase() === 'BAC' : m.banco.toUpperCase().includes('ATL');
    if (match) { saldo += m.tipo === 'Retiro' ? -Number(m.monto) : Number(m.monto); ids.push(m.id); }
  });
  if (ids.length) await sb.from('bancos').update({ estado: 'Retirado' }).in('id', ids);
  if (saldo > 0) {
    await sb.from('bancos').insert([{ fecha: fechaHoyISO(), hora: horaAhoraLocal(), banco: nombreBanco, tipo: 'Retiro', detalle: 'Retiro de efectivo (Banco a L 0)', monto: saldo, estado: 'Retirado' }]);
  }
  return obtenerDatosInicialesSupabase();
}

async function sbRegistrarCompra(proveedor, items, sumar, transporte, fechaCustom = null, horaCustom = null, isvMonto = 0) {
  const fecha = fechaCustom || fechaHoyISO();
  const hora = horaCustom || horaAhoraLocal();
  const grupoId = `COMP_${Date.now()}`;
  let extraTransporte = r2(transporte);
  const extraIsv = r2(isvMonto);

  // Calcular total exacto de la compra (productos + transporte + ISV)
  const subtotalItems = items.reduce((acc, it) => acc + (it.esRegalo ? 0 : r2(it.costoTotal)), 0);
  const totalExacto = r2(subtotalItems + extraTransporte + extraIsv);
  const tieneCentavos = Math.abs(totalExacto - Math.round(totalExacto)) >= 0.005;

  if (tieneCentavos) {
    const arriba = Math.ceil(totalExacto);
    const abajo = Math.floor(totalExacto);
    const op = await preguntarRedondeoCompra(totalExacto);

    if (op === 'cancelar') {
      throw new Error('Registro de compra cancelado.');
    } else if (op === 'arriba') {
      const ajuste = r2(arriba - totalExacto); // ej: +0.14
      extraTransporte = r2(extraTransporte + ajuste);
    } else if (op === 'abajo') {
      const ajuste = r2(abajo - totalExacto); // ej: -0.86
      extraTransporte = r2(extraTransporte + ajuste);
    }
    // Si elige 'exacto', se guarda tal cual (ej: L 271.86)
  }

  const filas = items.map((it, idx) => {
    const nomProd = it.producto || it.nombre || '';
    const cant = Math.max(1, Number(it.cantidad) || 1);
    const esRegalo = Boolean(it.esRegalo);
    const costoTot = esRegalo ? 0 : r2(it.costoTotal);
    const cu = esRegalo ? 0 : r2(costoTot / cant);
    const pVenta = Math.round(Number(it.precioVenta) || 0);
    const margen = (!esRegalo && pVenta > 0) ? Math.round(((pVenta - cu) / pVenta) * 100) : null;

    return {
      fecha,
      hora,
      proveedor: proveedor || 'General',
      producto: esRegalo ? `${nomProd} (Regalo)` : nomProd,
      cantidad: cant,
      costo_unitario: cu,
      costo_total: costoTot,
      precio_venta: pVenta,
      margen,
      sumo_stock: Boolean(sumar && it.fila),
      transporte: idx === 0 ? extraTransporte : 0,
      isv: idx === 0 ? extraIsv : 0,
      grupo_id: grupoId
    };
  });

  // Insertar con columna `isv`; fallback si no existiera
  let { error: errInsert } = await sb.from('compras').insert(filas);
  if (errInsert && String(errInsert.message).toLowerCase().includes('isv')) {
    const filasFallback = filas.map((f, idx) => {
      const copy = { ...f };
      delete copy.isv;
      if (idx === 0) copy.transporte = r2(extraTransporte + extraIsv);
      return copy;
    });
    const resFallback = await sb.from('compras').insert(filasFallback);
    errInsert = resFallback.error;
  }
  if (errInsert) throw new Error('No se pudo guardar en historial de compras: ' + errInsert.message);

  if (sumar) {
    for (const it of items) {
      if (it.fila) {
        const { data: prod } = await sb.from('productos').select('stock').eq('id', it.fila).single();
        if (prod) {
          await sb.from('productos').update({ stock: (Number(prod.stock) || 0) + Number(it.cantidad) }).eq('id', it.fila);
        }
      }
    }
  }
  return obtenerDatosInicialesSupabase();
}

async function sbEliminarCompra(idComp) {
  const { data: c } = await sb.from('compras').select('*').eq('id', idComp).single();
  if (c && c.sumo_stock && c.producto) {
    const nomLimpio = String(c.producto).replace(/\s*\(Regalo\)\s*$/i, '').trim();
    const { data: prod } = await sb.from('productos').select('id, stock').eq('nombre', nomLimpio).maybeSingle();
    if (prod) await sb.from('productos').update({ stock: Math.max(0, (Number(prod.stock) || 0) - Number(c.cantidad)) }).eq('id', prod.id);
  }
  await sb.from('compras').delete().eq('id', idComp);
  return obtenerDatosInicialesSupabase();
}

async function exportarRespaldoJSON() {
  const data = await obtenerDatosInicialesSupabase();
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `Respaldo_Pulperia_${fechaHoyISO()}.json`;
  a.click();
  if (typeof mostrarToast === 'function') mostrarToast('💾 Respaldo JSON descargado', 'ok');
}

/* ==================== ADAPTADOR AUTOMÁTICO PARA google.script.run ==================== */
window.google = {
  script: {
    run: (function crearProxy(onOk, onErr) {
      const api = {
        withSuccessHandler: fn => crearProxy(fn, onErr),
        withFailureHandler: fn => crearProxy(onOk, fn)
      };
      const wrap = fn => (...args) => fn(...args).then(r => onOk && onOk(r)).catch(e => onErr && onErr(e));
      api.obtenerDatosIniciales = wrap(obtenerDatosInicialesSupabase);
      api.registrarVenta = wrap(sbRegistrarVenta);
      api.eliminarVenta = wrap(sbEliminarVenta);
      api.eliminarGrupoVentas = wrap(async filas => { for (const f of filas) await sbEliminarVenta(f); return obtenerDatosInicialesSupabase(); });
      api.guardarArqueoCaja = wrap(sbGuardarCaja);
      api.cerrarDiaYPrepararSiguiente = wrap(sbCerrarDia);
      api.retirarBancoACero = wrap(sbRetirarBancoACero);
      api.registrarCompraDetallada = wrap(sbRegistrarCompra);
      api.eliminarCompra = wrap(sbEliminarCompra);
      api.eliminarGrupoCompras = wrap(async filas => { for (const f of filas) await sbEliminarCompra(f); return obtenerDatosInicialesSupabase(); });

      // Productos (aliases para ambos nombres de función)
      const fnAgregarProd = async (cat, pes, tab, nom, pre, cant) => {
        const { error } = await sb.from('productos').insert([{ categoria: cat, pestana: pes, tabla: tab, nombre: nom, precio: pre, stock: cant }]);
        if (error) throw new Error(error.message);
        return obtenerDatosInicialesSupabase();
      };
      const fnActualizarProd = async (id, pre, cant) => {
        const { error } = await sb.from('productos').update({ precio: pre, stock: cant }).eq('id', id);
        if (error) throw new Error(error.message);
        return obtenerDatosInicialesSupabase();
      };
      const fnEditarProd = async (id, cat, pes, tab, nom, pre, cant) => {
        const { error } = await sb.from('productos').update({ categoria: cat, pestana: pes, tabla: tab, nombre: nom, precio: pre, stock: cant }).eq('id', id);
        if (error) throw new Error(error.message);
        return obtenerDatosInicialesSupabase();
      };

      api.agregarProducto = wrap(fnAgregarProd);
      api.agregarProductoNuevo = wrap(fnAgregarProd);
      api.actualizarProducto = wrap(fnActualizarProd);
      api.actualizarProductoRapido = wrap(fnActualizarProd);
      api.editarDetallesProducto = wrap(fnEditarProd);
      api.editarProductoCompleto = wrap(fnEditarProd);

      api.eliminarProductoCatalogo = wrap(async id => {
        const { error } = await sb.from('productos').delete().eq('id', id);
        if (error) throw new Error(error.message);
        return obtenerDatosInicialesSupabase();
      });

      api.guardarProveedor = wrap(async (nombre, telefono, dias, notas) => {
        await sb.from('proveedores').upsert([{ nombre, telefono, dias, notas }], { onConflict: 'nombre' });
        return obtenerDatosInicialesSupabase();
      });
      api.registrarProductoBuscado = wrap(async (nombre, enCat, cant) => {
        const { data: ex } = await sb.from('buscados').select('*').eq('producto', nombre).maybeSingle();
        if (ex) await sb.from('buscados').update({ veces: ex.estado === 'Surtido' ? cant : ex.veces + cant, ultima_fecha: fechaHoyISO(), estado: 'Pendiente' }).eq('id', ex.id);
        else await sb.from('buscados').insert([{ producto: nombre, veces: cant, ultima_fecha: fechaHoyISO(), en_catalogo: Boolean(enCat), estado: 'Pendiente' }]);
        return obtenerDatosInicialesSupabase();
      });
      api.marcarBuscadoSurtido = wrap(async id => { await sb.from('buscados').update({ estado: 'Surtido' }).eq('id', id); return obtenerDatosInicialesSupabase(); });
      api.eliminarBuscado = wrap(async id => { await sb.from('buscados').delete().eq('id', id); return obtenerDatosInicialesSupabase(); });
      api.eliminarProductoBuscado = wrap(async id => { await sb.from('buscados').delete().eq('id', id); return obtenerDatosInicialesSupabase(); });
      api.cobrarFiado = wrap(async (id, abono) => {
        const { data: f } = await sb.from('fiados').select('*').eq('id', id).single();
        if (f) {
          const hoy = fechaHoyISO();
          if (abono >= f.monto) await sb.from('fiados').update({ estado: 'Pagado', fecha_pago: hoy }).eq('id', id);
          else {
            await sb.from('fiados').update({ monto: f.monto - abono }).eq('id', id);
            await sb.from('fiados').insert([{ fecha: hoy, hora: horaAhoraLocal(), cliente: f.cliente, detalle: `Abono: ${f.detalle}`, monto: abono, estado: 'Pagado', grupo_id: f.grupo_id, fecha_pago: hoy }]);
          }
        }
        return obtenerDatosInicialesSupabase();
      });
      api.cobrarFiadoClienteGeneral = wrap(async (cliente, monto) => {
        const { data: lista } = await sb.from('fiados').select('*').eq('estado', 'Pendiente').ilike('cliente', cliente).order('id', { ascending: true });
        let rest = Number(monto) || 0; const hoy = fechaHoyISO();
        for (const f of (lista || [])) {
          if (rest <= 0) break;
          if (rest >= f.monto) { await sb.from('fiados').update({ estado: 'Pagado', fecha_pago: hoy }).eq('id', f.id); rest -= f.monto; }
          else {
            await sb.from('fiados').update({ monto: f.monto - rest }).eq('id', f.id);
            await sb.from('fiados').insert([{ fecha: hoy, hora: horaAhoraLocal(), cliente: f.cliente, detalle: `Abono cuenta: ${f.detalle}`, monto: rest, estado: 'Pagado', grupo_id: f.grupo_id, fecha_pago: hoy }]);
            rest = 0;
          }
        }
        return obtenerDatosInicialesSupabase();
      });
      api.cobrarItemIndividualFiado = wrap(async (idFiado, idVenta) => {
        await sb.from('ventas').update({ metodo: 'Efectivo (Fiado)', grupo_id: '' }).eq('id', idVenta);
        const { data: v } = await sb.from('ventas').select('*').eq('id', idVenta).single();
        const { data: f } = await sb.from('fiados').select('*').eq('id', idFiado).single();
        if (v && f) {
          const hoy = fechaHoyISO();
          const pagado = Math.min(f.monto, v.subtotal);
          await sb.from('fiados').insert([{ fecha: hoy, hora: horaAhoraLocal(), cliente: f.cliente, detalle: `Pago ítem: ${v.cantidad}x ${v.producto}`, monto: pagado, estado: 'Pagado', grupo_id: f.grupo_id, fecha_pago: hoy }]);
          const nuevo = f.monto - pagado;
          if (nuevo <= 0) await sb.from('fiados').delete().eq('id', idFiado);
          else await sb.from('fiados').update({ monto: nuevo }).eq('id', idFiado);
        }
        return obtenerDatosInicialesSupabase();
      });
      return api;
    })(null, null)
  }
};