/* ==========================================================================
   CORE, VENTAS, HISTORIAL, CAJA, BANCOS Y FIADOS
   ========================================================================== */
let DATOS = {};
let carrito = [];
let productoSeleccionadoVenta = null;
let indiceSugerencia = -1;
let metodoPagoActivo = 'Efectivo';
let modoHistorial = 'dia';
let modoVistaHistDia = 'agrupado';
let paginaActual = 'p1';
let filaEditandoProd = null;
let sincronizacionEnCurso = false;

let cajaTieneCambios = false;
let timerBlurCaja = null;

let editVentaOriginal = [];
let editVentaItems = [];

/* ==================== UTILIDADES ==================== */
function normTxtLocal(t) {
  return String(t || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

function escHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function coincideBusqueda(textoBase, query) {
  const qNorm = normTxtLocal(query);
  if (!qNorm) return true;
  const baseNorm = normTxtLocal(textoBase);
  return qNorm.split(/\s+/).every(tok => baseNorm.includes(tok));
}

function fmtL(num) {
  const n = Math.round(Number(num) || 0);
  return 'L ' + n.toLocaleString('es-HN');
}

function fmtLDec(num) {
  const n = Number(num) || 0;
  return 'L ' + n.toLocaleString('es-HN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function hayEdicionActivaUsuario() {
  return filaEditandoProd !== null || cajaTieneCambios || document.querySelectorAll('.prod-card.editando').length > 0;
}

/* ==================== BADGE PROVEEDORES QUE VISITAN HOY ==================== */
function actualizarBadgeProveedoresHoy() {
  if (typeof actualizarBadgeProvHoyNav === 'function') {
    actualizarBadgeProvHoyNav();
    return;
  }
  const badge = document.getElementById('badgeProvHoyNav');
  if (!badge) return;
  badge.classList.remove('visible');
}

/* ==================== TOAST, LOGIN, TEMA, RESPALDO Y MENÚ ==================== */
function mostrarToast(msg, tipo = 'ok') {
  const cont = document.getElementById('toastContainer');
  if (!cont) return;
  const el = document.createElement('div');
  el.className = `toast-msg ${tipo}`;
  el.textContent = msg;
  cont.appendChild(el);
  setTimeout(() => el.remove(), 3200);
}

function actualizarSyncDot(estado, titulo) {
  const dot = document.getElementById('estadoSyncPill');
  if (!dot) return;
  dot.className = 'sync-dot-only' + (estado === 'syncing' ? ' syncing' : estado === 'error' ? ' error' : '');
  dot.title = titulo || '';
}

function toggleVerPassLogin() {
  const inp = document.getElementById('loginPassword');
  const ico = document.getElementById('icoOjoLogin');
  if (!inp) return;
  const esPass = inp.type === 'password';
  inp.type = esPass ? 'text' : 'password';
  if (ico) ico.textContent = esPass ? '🙈' : '👁️';
}

function alternarTema() {
  const esOsc = document.body.classList.toggle('oscuro');
  document.documentElement.classList.toggle('oscuro', esOsc);
  localStorage.setItem('pulperia_tema', esOsc ? 'oscuro' : 'claro');
  ['Menu', 'Login'].forEach(suf => {
    const ico = document.getElementById('icoTema' + suf);
    const txt = document.getElementById('txtTema' + suf);
    if (ico) ico.textContent = esOsc ? '☀️' : '🌙';
    if (txt) txt.textContent = esOsc ? 'Modo Claro' : 'Modo Oscuro';
  });
}

function crearRespaldoDrive() {
  if (!URL_RESPALDO_DRIVE || URL_RESPALDO_DRIVE.includes('PEGA_AQUI')) {
    mostrarToast('Configura primero la URL de Apps Script para Drive', 'warn');
    return;
  }
  mostrarToast('☁️ Subiendo respaldo a Drive...', 'ok');

  const payload = JSON.stringify({
    fecha: new Date().toISOString(),
    productos: DATOS.productos,
    ventas: DATOS.todasLasVentas,
    compras: DATOS.compras,
    gastos: DATOS.gastos,
    fiados: DATOS.fiados,
    bancos: DATOS.bancos,
    proveedores: DATOS.proveedores,
    buscados: DATOS.buscados
  });

  fetch(URL_RESPALDO_DRIVE, {
    method: 'POST',
    mode: 'no-cors',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: payload
  })
    .then(() => {
      mostrarToast('✅ Respaldo enviado a Drive', 'ok');
    })
    .catch(err => {
      console.error('Error Drive:', err);
      mostrarToast('Error al subir a Drive: ' + err, 'err');
    });
}

function abrirMenuLateral() {
  document.getElementById('drawerBackdrop')?.classList.add('abierto');
  document.getElementById('drawerPanel')?.classList.add('abierto');
}

function cerrarMenuLateral() {
  document.getElementById('drawerBackdrop')?.classList.remove('abierto');
  document.getElementById('drawerPanel')?.classList.remove('abierto');
}

/* ==================== ROLES Y NAVEGACIÓN ENTRE PÁGINAS ==================== */
function aplicarRolUI(rol) {
  const esAdmin = String(rol || 'usuario').toLowerCase() === 'admin';
  window.ROL_USUARIO = esAdmin ? 'admin' : 'usuario';

  document.querySelectorAll('[data-solo-admin="true"]').forEach(el => {
    el.style.display = esAdmin ? '' : 'none';
  });

  const badge = document.getElementById('badgeRolUsuario');
  if (badge) badge.style.display = 'none';

  if (!esAdmin && !['p1', 'p3'].includes(paginaActual)) {
    cambiarPagina('p1');
  }
}

function cambiarPagina(id) {
  const esAdmin = window.ROL_USUARIO === 'admin';
  if (!esAdmin && !['p1', 'p3'].includes(id)) id = 'p1';
  paginaActual = id;
  document.querySelectorAll('.pagina').forEach(p => p.classList.remove('activa'));
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('activa'));
  document.getElementById(id)?.classList.add('activa');
  document.getElementById('btn_' + id)?.classList.add('activa');
  localStorage.setItem('pulperia_pagina', id);

  const fab = document.getElementById('fabNuevoProducto');
  if (fab) {
    if (id === 'p3' && esAdmin) {
      fab.className = 'fab-nuevo-prod visible';
      fab.innerHTML = '+ Producto';
      fab.style.padding = '';
      fab.style.width = '';
      fab.style.height = '';
      fab.onclick = () => abrirModalNuevoProducto();
    } else {
      fab.className = 'fab-nuevo-prod';
      fab.innerHTML = '+ Producto';
    }
  }

  if (id === 'p2') renderCajaYBancos();
  if (id === 'p3' && typeof renderCategoriasCatalogo === 'function') renderCategoriasCatalogo();
  if (id === 'p4') renderHistorialFiltrado();
  if (id === 'p5' && typeof renderSeccionProveedores === 'function') renderSeccionProveedores();
  if (id === 'p6' && typeof renderEstadisticas === 'function') renderEstadisticas();
}

function cambiarSubVistaCajaMovil(vista) {
  const mapTabs = {
    efectivo: 'tabCajaEfectivo',
    fiadosBancos: 'tabCajaFiadosBancos',
    compras: 'tabCajaCompras'
  };
  const mapSecs = {
    efectivo: 'cajaSecEfectivo',
    fiadosBancos: 'cajaSecFiadosBancos',
    compras: 'cajaSecCompras'
  };

  Object.keys(mapTabs).forEach(k => {
    document.getElementById(mapTabs[k])?.classList.toggle('activa', k === vista);
    document.getElementById(mapSecs[k])?.classList.toggle('activa-movil', k === vista);
  });
}

/* ==================== SINCRONIZACIÓN CON SUPABASE ==================== */
function sincronizarTodo(mostrarAviso = false) {
  if (sincronizacionEnCurso) return;
  sincronizacionEnCurso = true;
  actualizarSyncDot('syncing', 'Sincronizando...');

  google.script.run
    .withSuccessHandler(data => {
      sincronizacionEnCurso = false;
      aplicarDatos(data);
      actualizarSyncDot('ok', 'Sincronizado');
      if (mostrarAviso) mostrarToast('🔄 Datos actualizados', 'ok');
    })
    .withFailureHandler(err => {
      sincronizacionEnCurso = false;
      actualizarSyncDot('error', 'Error de conexión');
      mostrarToast('Error al sincronizar: ' + (err?.message || err), 'err');
    })
    .obtenerDatosIniciales();
}

function aplicarDatos(data) {
  if (!data) return;
  DATOS = data;

  const lblHoy = document.getElementById('fechaHoyLabel');
  if (lblHoy) lblHoy.textContent = data.hoyLatam || '';

  const inpDia = document.getElementById('inputFiltroDia');
  if (inpDia && !inpDia.value) inpDia.value = data.hoyIso;
  const inpMes = document.getElementById('inputFiltroMes');
  if (inpMes && !inpMes.value && data.hoyIso) inpMes.value = data.hoyIso.slice(0, 7);
  const inpPedDia = document.getElementById('inputPedDia');
  if (inpPedDia && !inpPedDia.value) inpPedDia.value = data.hoyIso;

  document.getElementById('kpiVentasHoy').textContent = fmtL(data.ventasHoy);
  const totalBancos = (data.bancos?.bac?.saldo || 0) + (data.bancos?.atlantida?.saldo || 0);
  document.getElementById('kpiTransfPendientes').textContent = fmtL(totalBancos);
  document.getElementById('kpiFiadosPendientes').textContent = fmtL(data.saldoFiadosPendiente);

  document.getElementById('resumenEfectivoHoy').textContent = fmtL(data.ventasEfectivoHoy);
  document.getElementById('resumenBancosHoy').textContent = fmtL(data.ventasBancoHoy);
  document.getElementById('resumenFiadoHoy').textContent = fmtL(data.ventasFiadoHoy);

  actualizarBadgeProveedoresHoy();
  renderVentasHoy();
  if (!cajaTieneCambios) renderCajaYBancos();
  if (paginaActual === 'p3' && typeof renderCategoriasCatalogo === 'function') renderCategoriasCatalogo();
  if (paginaActual === 'p4') renderHistorialFiltrado();
  if (paginaActual === 'p5' && typeof renderSeccionProveedores === 'function') renderSeccionProveedores();
  if (paginaActual === 'p6' && typeof renderEstadisticas === 'function') renderEstadisticas();

  document.body.classList.remove('auth-pendiente');
  document.getElementById('skeletonOverlay')?.classList.remove('visible');
}

/* ==================== ACORDEONES Y BUSCADOR DE CLIENTES FIADOS ==================== */
function toggleAcordeonVenta(cuerpoId, iconoId) {
  const cuerpo = document.getElementById(cuerpoId);
  const ico = document.getElementById(iconoId);
  if (!cuerpo) return;
  const abierto = cuerpo.classList.toggle('abierto');
  if (ico) ico.textContent = abierto ? '▴' : '▾';
}

function alEscribirClienteFiado() {
  const inp = document.getElementById('inputClienteFiado');
  const val = inp ? inp.value : '';
  document.getElementById('clearClienteFiado')?.classList.toggle('visible', val.length > 0);
  filtrarSugerenciasClientesFiados();
}

function limpiarClienteFiado() {
  const inp = document.getElementById('inputClienteFiado');
  if (!inp) return;
  inp.value = '';
  document.getElementById('clearClienteFiado')?.classList.remove('visible');
  document.getElementById('sugerenciasClientesFiados')?.classList.remove('visible');
  inp.focus();
}

function filtrarSugerenciasClientesFiados() {
  const cont = document.getElementById('sugerenciasClientesFiados');
  const inp = document.getElementById('inputClienteFiado');
  if (!cont || !inp) return;

  const q = inp.value.trim();
  const mapa = new Map();
  (DATOS.fiados || []).forEach(f => {
    const nom = (f.cliente || '').trim();
    if (!nom) return;
    const k = normTxtLocal(nom);
    if (!mapa.has(k)) mapa.set(k, { nombre: nom, deuda: 0 });
    if (f.estado === 'Pendiente') mapa.get(k).deuda += Number(f.monto) || 0;
  });

  const clientes = Array.from(mapa.values())
    .filter(c => !q || coincideBusqueda(c.nombre, q))
    .sort((a, b) => b.deuda - a.deuda || a.nombre.localeCompare(b.nombre))
    .slice(0, 10);

  if (!clientes.length) {
    if (q) {
      cont.innerHTML = `<div class="resultado-item" onclick="seleccionarClienteFiado('${escHtml(q).replace(/'/g, "\\'")}')">
        <div><div class="resultado-nombre">➕ Nuevo cliente: "${escHtml(q)}"</div>
        <div class="resultado-meta">Se registrará como cuenta nueva</div></div>
        <div class="resultado-precio" style="color:var(--alerta);">Elegir</div>
      </div>`;
      cont.classList.add('visible');
    } else {
      cont.classList.remove('visible');
      cont.innerHTML = '';
    }
    return;
  }

  cont.innerHTML = clientes.map(c => `
    <div class="resultado-item" onclick="seleccionarClienteFiado('${escHtml(c.nombre).replace(/'/g, "\\'")}')">
      <div>
        <div class="resultado-nombre">${escHtml(c.nombre)}</div>
        <div class="resultado-meta">${c.deuda > 0 ? 'Deuda actual pendiente' : 'Sin deuda pendiente'}</div>
      </div>
      <div class="resultado-precio" style="color:${c.deuda > 0 ? 'var(--alerta)' : 'var(--exito)'};">
        ${c.deuda > 0 ? fmtL(c.deuda) : 'Al día'}
      </div>
    </div>
  `).join('');
  cont.classList.add('visible');
}

function seleccionarClienteFiado(nombre) {
  const inp = document.getElementById('inputClienteFiado');
  if (inp) inp.value = nombre;
  document.getElementById('clearClienteFiado')?.classList.add('visible');
  document.getElementById('sugerenciasClientesFiados')?.classList.remove('visible');
}

/* ==================== BÚSQUEDA Y CARRITO DE VENTAS ==================== */
function actualizarBadgeCarritoNav() {
  const badge = document.getElementById('badgeCarritoNav');
  if (!badge) return;
  const totalItems = carrito.reduce((a, it) => a + (Number(it.cantidad) || 0), 0);
  badge.textContent = totalItems > 99 ? '99+' : String(totalItems);
  badge.classList.toggle('visible', totalItems > 0);
}

function actualizarBotonPrincipalVenta() {
  const btn = document.getElementById('btnAgregarItem');
  if (!btn) return;
  const q = document.getElementById('busquedaProd')?.value.trim() || '';
  const esPedir = (productoSeleccionadoVenta && productoSeleccionadoVenta.cantidad <= 0) ||
                  (!productoSeleccionadoVenta && q.length > 0 && !(DATOS.productos || []).some(p => coincideBusqueda(`${p.nombre} ${p.categoria}`, q)));

  if (esPedir) {
    btn.className = 'btn btn-alerta';
    btn.textContent = '📌 Pedir';
  } else {
    btn.className = 'btn btn-primario';
    btn.textContent = '+ Agregar';
  }
}

function alEscribirBusquedaVenta() {
  const q = document.getElementById('busquedaProd').value;
  document.getElementById('clearBusquedaProd')?.classList.toggle('visible', q.length > 0);
  productoSeleccionadoVenta = null;
  document.getElementById('displayPrecioUnit').textContent = 'L 0';
  filtrarSugerencias();
  actualizarBotonPrincipalVenta();
}

function limpiarBusquedaVenta() {
  const inp = document.getElementById('busquedaProd');
  inp.value = '';
  document.getElementById('clearBusquedaProd')?.classList.remove('visible');
  document.getElementById('sugerencias')?.classList.remove('visible');
  document.getElementById('displayPrecioUnit').textContent = 'L 0';
  document.getElementById('cantVenta').value = 1;
  productoSeleccionadoVenta = null;
  indiceSugerencia = -1;
  actualizarBotonPrincipalVenta();
  inp.focus();
}

function filtrarSugerencias() {
  const cont = document.getElementById('sugerencias');
  const q = document.getElementById('busquedaProd').value.trim();
  if (!cont) return;
  if (!q) { cont.classList.remove('visible'); cont.innerHTML = ''; return; }

  const matches = (DATOS.productos || [])
    .filter(p => coincideBusqueda(`${p.nombre} ${p.categoria}`, q))
    .slice(0, 12);

  if (!matches.length) {
    cont.innerHTML = `<div class="resultado-item" onclick="accionBotonPrincipalVenta()">
      <div><div class="resultado-nombre">📌 Pedir "${escHtml(q)}" (no está en catálogo)</div>
      <div class="resultado-meta">Se agregará a Lo más solicitado</div></div>
      <div class="resultado-precio" style="color:var(--alerta);">Pedir</div>
    </div>`;
    cont.classList.add('visible');
    return;
  }

  cont.innerHTML = matches.map((p, idx) => `
    <div class="resultado-item ${idx === indiceSugerencia ? 'seleccionado' : ''}" onclick="seleccionarProductoVenta(${p.fila})">
      <div>
        <div class="resultado-nombre">${escHtml(p.nombre)}</div>
        <div class="resultado-meta">${escHtml(p.categoria)} · Stock: <strong style="color:${p.cantidad <= 0 ? 'var(--peligro)' : 'var(--exito)'};">${p.cantidad}</strong></div>
      </div>
      <div class="resultado-precio" style="color:${p.cantidad <= 0 ? 'var(--alerta)' : 'var(--primario)'};">${p.cantidad <= 0 ? 'Pedir' : fmtL(p.precio)}</div>
    </div>
  `).join('');
  cont.classList.add('visible');
}

function seleccionarProductoVenta(filaId) {
  const prod = (DATOS.productos || []).find(p => p.fila === filaId);
  if (!prod) return;
  productoSeleccionadoVenta = prod;
  document.getElementById('busquedaProd').value = prod.nombre;
  document.getElementById('displayPrecioUnit').textContent = fmtL(prod.precio);
  document.getElementById('sugerencias')?.classList.remove('visible');
  actualizarBotonPrincipalVenta();
  document.getElementById('cantVenta').focus();
  document.getElementById('cantVenta').select();
}

function alCambiarCantidadVenta() {
  if (productoSeleccionadoVenta) {
    document.getElementById('displayPrecioUnit').textContent = fmtL(productoSeleccionadoVenta.precio);
  }
}

function teclaEnBuscador(e) {
  const cont = document.getElementById('sugerencias');
  const items = cont ? cont.querySelectorAll('.resultado-item') : [];
  if (e.key === 'Escape') { limpiarBusquedaVenta(); return; }
  if (e.key === 'Tab' && items.length > 0) {
    e.preventDefault();
    indiceSugerencia = (indiceSugerencia + 1) % items.length;
    items.forEach((it, i) => it.classList.toggle('seleccionado', i === indiceSugerencia));
  } else if (e.key === 'Enter') {
    e.preventDefault();
    if (indiceSugerencia >= 0 && items[indiceSugerencia]) items[indiceSugerencia].click();
    else if (items.length > 0) items[0].click();
    else accionBotonPrincipalVenta();
  }
}

function teclaEnCantidad(e) {
  if (e.key === 'Enter') { e.preventDefault(); accionBotonPrincipalVenta(); }
  else if (e.key === 'Escape') { limpiarBusquedaVenta(); }
}

function accionBotonPrincipalVenta() {
  const q = document.getElementById('busquedaProd').value.trim();
  const cant = Math.max(1, Number(document.getElementById('cantVenta').value) || 1);

  if (!q) { mostrarToast('Escribe un producto primero', 'warn'); return; }

  if (!productoSeleccionadoVenta) {
    const exacto = (DATOS.productos || []).find(p => normTxtLocal(p.nombre) === normTxtLocal(q));
    if (exacto) productoSeleccionadoVenta = exacto;
  }

  if (!productoSeleccionadoVenta || productoSeleccionadoVenta.cantidad <= 0) {
    const nomPedir = productoSeleccionadoVenta ? productoSeleccionadoVenta.nombre : q;
    const enCat = Boolean(productoSeleccionadoVenta);
    google.script.run
      .withSuccessHandler(data => { aplicarDatos(data); mostrarToast(`📌 "${nomPedir}" agregado a Lo más solicitado`, 'warn'); })
      .withFailureHandler(err => mostrarToast('Error: ' + err, 'err'))
      .registrarProductoBuscado(nomPedir, enCat, cant);
    limpiarBusquedaVenta();
    return;
  }

  const existente = carrito.find(it => it.fila === productoSeleccionadoVenta.fila);
  const nuevaCant = (existente ? existente.cantidad : 0) + cant;
  const stockDisp = Number(productoSeleccionadoVenta.cantidad) || 0;

  if (existente) {
    existente.cantidad = nuevaCant;
  } else {
    carrito.push({
      fila: productoSeleccionadoVenta.fila,
      nombre: productoSeleccionadoVenta.nombre,
      categoria: productoSeleccionadoVenta.categoria,
      precio: productoSeleccionadoVenta.precio,
      cantidad: cant
    });
  }

  if (nuevaCant > stockDisp) {
    mostrarToast(`⚠️ Stock en sistema: ${stockDisp}. Se agregó ${nuevaCant} igual.`, 'warn');
  }

  renderCarrito();
  limpiarBusquedaVenta();
}

function cambiarCantidadCarrito(idx, delta) {
  const item = carrito[idx];
  if (!item) return;
  const nueva = (Number(item.cantidad) || 0) + delta;
  if (nueva <= 0) {
    carrito.splice(idx, 1);
  } else {
    item.cantidad = nueva;
    const prod = (DATOS.productos || []).find(p => p.fila === item.fila);
    const stockDisp = prod ? Number(prod.cantidad) || 0 : Infinity;
    if (delta > 0 && nueva > stockDisp) {
      mostrarToast(`⚠️ Stock en sistema: ${stockDisp}. Cantidad actual: ${nueva}.`, 'warn');
    }
  }
  renderCarrito();
}

function eliminarItemCarrito(idx) {
  carrito.splice(idx, 1);
  renderCarrito();
}

function renderCarrito() {
  const tbody = document.getElementById('tablaCarrito');
  const panel = document.getElementById('panelCobroSuperior');
  actualizarBadgeCarritoNav();
  if (!tbody || !panel) return;

  if (!carrito.length) {
    panel.classList.remove('visible');
    tbody.innerHTML = '<tr><td colspan="5" style="text-align:center; opacity:0.6;">Busca un producto y agrégalo para cobrar.</td></tr>';
    document.getElementById('totalCarrito').textContent = 'L 0';
    return;
  }

  panel.classList.add('visible');
  let total = 0;
  tbody.innerHTML = carrito.map((it, i) => {
    const sub = it.cantidad * it.precio;
    total += sub;
    return `<tr>
      <td><strong>${escHtml(it.nombre)}</strong></td>
      <td>
        <div class="qty-control-carrito">
          <button type="button" class="qty-btn-carrito" onclick="cambiarCantidadCarrito(${i}, -1)" title="Restar">−</button>
          <span class="qty-val-carrito">${it.cantidad}</span>
          <button type="button" class="qty-btn-carrito" onclick="cambiarCantidadCarrito(${i}, 1)" title="Sumar">+</button>
        </div>
      </td>
      <td>${fmtL(it.precio)}</td>
      <td><strong>${fmtL(sub)}</strong></td>
      <td><button type="button" class="btn btn-peligro btn-sm" onclick="eliminarItemCarrito(${i})">✕</button></td>
    </tr>`;
  }).join('');

  document.getElementById('totalCarrito').textContent = fmtL(total);
  recalcularVuelto();
}

function seleccionarMetodoPago(metodo) {
  metodoPagoActivo = metodo;
  document.getElementById('chipMetodoEfectivo').className = 'metodo-chip' + (metodo === 'Efectivo' ? ' activo-efectivo' : '');
  document.getElementById('chipMetodoBAC').className = 'metodo-chip' + (metodo === 'BAC' ? ' activo-bac' : '');
  document.getElementById('chipMetodoAtlantida').className = 'metodo-chip' + (metodo === 'Atlántida' ? ' activo-atl' : '');
  document.getElementById('chipMetodoFiado').className = 'metodo-chip' + (metodo === 'Fiado' ? ' activo-fiado' : '');
  const chipM = document.getElementById('chipMetodoMerma');
  if (chipM) chipM.className = 'metodo-chip' + (metodo === 'Merma' ? ' activo-merma' : '');

  document.getElementById('wrapCalculadoraVuelto').style.display = metodo === 'Efectivo' ? 'block' : 'none';
  document.getElementById('wrapClienteFiado').style.display = metodo === 'Fiado' ? 'block' : 'none';
  const wrapM = document.getElementById('wrapMotivoMermaVenta');
  if (wrapM) wrapM.style.display = metodo === 'Merma' ? 'block' : 'none';
}

function aplicarPagoRapido(val) {
  const total = carrito.reduce((a, it) => a + it.cantidad * it.precio, 0);
  const inp = document.getElementById('inputPagaCon');
  inp.value = val === 'exacto' ? total : val;
  document.getElementById('clearPagaCon')?.classList.add('visible');
  recalcularVuelto();
}

function limpiarPagaCon() {
  document.getElementById('inputPagaCon').value = '';
  document.getElementById('clearPagaCon')?.classList.remove('visible');
  recalcularVuelto();
}

function recalcularVuelto() {
  const valStr = document.getElementById('inputPagaCon').value;
  document.getElementById('clearPagaCon')?.classList.toggle('visible', valStr.length > 0);
  const box = document.getElementById('boxResultadoVuelto');
  if (!valStr || !carrito.length) { box.style.display = 'none'; return; }

  const paga = Number(valStr) || 0;
  const total = carrito.reduce((a, it) => a + it.cantidad * it.precio, 0);
  const diff = paga - total;
  box.style.display = 'flex';
  box.classList.toggle('falta', diff < 0);
  document.getElementById('etiquetaVuelto').textContent = diff >= 0 ? 'Vuelto a entregar:' : 'Falta por pagar:';
  document.getElementById('montoVuelto').textContent = fmtL(Math.abs(diff));
}

function guardarVenta() {
  if (window.ROL_USUARIO !== 'admin') {
    mostrarToast('🔒 Solo el administrador puede registrar ventas', 'warn');
    return;
  }
  if (!carrito.length) { mostrarToast('Agrega al menos un producto', 'warn'); return; }
  const cliente = document.getElementById('inputClienteFiado').value.trim();
  if (metodoPagoActivo === 'Fiado' && !cliente) {
    mostrarToast('Escribe el nombre del cliente para el Fiado', 'warn');
    document.getElementById('inputClienteFiado').focus();
    return;
  }

  const motivoMerma = document.getElementById('selectMotivoMermaVenta')?.value || 'Mal estado';
  const metodoFinal = metodoPagoActivo === 'Merma' ? `Merma (${motivoMerma})` : metodoPagoActivo;

  const fechaCustom = document.getElementById('fechaVentaCustom')?.value || null;
  const horaCustom = document.getElementById('horaVentaCustom')?.value || null;

  const btn = document.getElementById('btnRegistrarVenta');
  const textoOriginal = btn ? btn.textContent : '✅ Registrar Venta (G)';
  if (btn) {
    btn.disabled = true;
    btn.textContent = '⏳ Guardando...';
  }
  actualizarSyncDot('syncing', 'Guardando venta...');

  google.script.run
    .withSuccessHandler(data => {
      if (btn) {
        btn.disabled = false;
        btn.textContent = textoOriginal;
      }
      carrito = [];
      document.getElementById('inputClienteFiado').value = '';
      document.getElementById('clearClienteFiado')?.classList.remove('visible');
      document.getElementById('sugerenciasClientesFiados')?.classList.remove('visible');
      const fInp = document.getElementById('fechaVentaCustom');
      const hInp = document.getElementById('horaVentaCustom');
      if (fInp) fInp.value = '';
      if (hInp) hInp.value = '';
      document.getElementById('cuerpoAcordeonVuelto')?.classList.remove('abierto');
      document.getElementById('cuerpoAcordeonFechaVenta')?.classList.remove('abierto');
      const iv = document.getElementById('icoAcordeonVuelto'); if (iv) iv.textContent = '▾';
      const ife = document.getElementById('icoAcordeonFechaVenta'); if (ife) ife.textContent = '▾';
      limpiarPagaCon();
      seleccionarMetodoPago('Efectivo');
      renderCarrito();
      aplicarDatos(data);
      actualizarSyncDot('ok', 'Venta registrada');
      mostrarToast('✅ Venta registrada con éxito', 'ok');
    })
    .withFailureHandler(err => {
      if (btn) {
        btn.disabled = false;
        btn.textContent = textoOriginal;
      }
      actualizarSyncDot('error', 'Error');
      mostrarToast('Error al guardar venta: ' + err, 'err');
    })
    .registrarVenta(carrito, metodoFinal, cliente, fechaCustom, horaCustom);
}

/* ==================== MODAL EDITAR VENTA COMPLETA ==================== */
function abrirModalEditarVenta(idVenta) {
  const venta = (DATOS.todasLasVentas || []).find(v => String(v.fila) === String(idVenta));
  if (!venta) return;
  const grupo = (DATOS.todasLasVentas || []).filter(v => v.grupoId === venta.grupoId);
  editVentaOriginal = grupo.map(x => ({ ...x }));
  editVentaItems = grupo.map(x => ({
    fila: x.fila,
    producto: x.producto,
    categoria: x.categoria || 'General',
    cantidad: Number(x.cantidad) || 1,
    precio: Math.round(Number(x.precio) || 0)
  }));

  document.getElementById('evId').value = venta.fila;
  document.getElementById('evGrupoId').value = venta.grupoId;
  document.getElementById('evFecha').value = String(venta.fechaIso || '').slice(0, 10);
  document.getElementById('evHora').value = String(venta.hora || '').slice(0, 5);
  document.getElementById('evMetodo').value = venta.metodo || 'Efectivo';

  const wrapCli = document.getElementById('evWrapCliente');
  const inpCli = document.getElementById('evCliente');
  if (venta.metodo === 'Fiado') {
    wrapCli.style.display = 'flex';
    const fiadoMatch = (DATOS.fiados || []).find(f => f.grupoId === venta.grupoId);
    inpCli.value = fiadoMatch ? fiadoMatch.cliente : '';
  } else {
    wrapCli.style.display = 'none';
    inpCli.value = '';
  }

  renderItemsModalEditarVenta();
  document.getElementById('modalEditarVenta')?.classList.add('abierto');
}

function abrirModalEditarFiado(grupoId) {
  if (!grupoId) {
    mostrarToast('Este fiado no tiene una venta vinculada para editar.', 'warn');
    return;
  }
  const venta = (DATOS.todasLasVentas || []).find(v => String(v.grupoId) === String(grupoId));
  if (!venta) {
    mostrarToast('No se encontró la venta original de este fiado.', 'warn');
    return;
  }
  abrirModalEditarVenta(venta.fila);
}

function cerrarModalEditarVenta() {
  document.getElementById('modalEditarVenta')?.classList.remove('abierto');
}

function renderItemsModalEditarVenta() {
  const tbody = document.getElementById('evItemsBody');
  if (!tbody) return;
  let total = 0;
  tbody.innerHTML = editVentaItems.map((it, i) => {
    const sub = Math.round((Number(it.cantidad) || 0) * (Number(it.precio) || 0));
    total += sub;
    return `<tr>
      <td><strong>${escHtml(it.producto)}</strong></td>
      <td><input type="number" inputmode="numeric" min="1" value="${it.cantidad}" oninput="editVentaItems[${i}].cantidad=Math.max(1,Number(this.value)||1); recalcularTotalModalVenta();" style="height:36px;"></td>
      <td><input type="number" inputmode="numeric" min="0" value="${it.precio}" oninput="editVentaItems[${i}].precio=Math.max(0,Number(this.value)||0); recalcularTotalModalVenta();" style="height:36px;"></td>
      <td id="ev_sub_${i}" style="font-weight:700;">${fmtL(sub)}</td>
      <td><button type="button" class="btn btn-peligro btn-sm" onclick="editVentaItems.splice(${i},1); renderItemsModalEditarVenta();">✕</button></td>
    </tr>`;
  }).join('') || '<tr><td colspan="5" style="text-align:center; opacity:0.6;">Sin ítems (al guardar se eliminará la venta).</td></tr>';
  document.getElementById('evTotalTxt').textContent = fmtL(total);
}

function recalcularTotalModalVenta() {
  let total = 0;
  editVentaItems.forEach((it, i) => {
    const sub = Math.round((Number(it.cantidad) || 0) * (Number(it.precio) || 0));
    total += sub;
    const td = document.getElementById(`ev_sub_${i}`);
    if (td) td.textContent = fmtL(sub);
  });
  document.getElementById('evTotalTxt').textContent = fmtL(total);
}

function guardarEdicionVentaCompleta() {
  const fecha = document.getElementById('evFecha').value;
  const hora = document.getElementById('evHora').value;
  const metodo = document.getElementById('evMetodo').value;
  const cliente = document.getElementById('evCliente').value.trim();
  const grupoId = document.getElementById('evGrupoId').value;

  if (!fecha) { mostrarToast('Selecciona una fecha válida', 'warn'); return; }
  if (metodo === 'Fiado' && editVentaItems.length > 0 && !cliente) {
    mostrarToast('Escribe el nombre del cliente para el Fiado', 'warn');
    return;
  }

  actualizarSyncDot('syncing', 'Actualizando venta...');
  google.script.run
    .withSuccessHandler(data => {
      cerrarModalEditarVenta();
      aplicarDatos(data);
      actualizarSyncDot('ok');
      mostrarToast('✅ Venta actualizada', 'ok');
    })
    .withFailureHandler(err => {
      actualizarSyncDot('error');
      mostrarToast('Error: ' + err, 'err');
    })
    .actualizarVentaCompleta({
      grupoId, fecha, hora, metodo, cliente,
      itemsOriginales: editVentaOriginal,
      itemsNuevos: editVentaItems
    });
}

/* ==================== HISTORIAL DE HOY Y AGRUPACIÓN ==================== */
function badgeMetodoHtml(metodo) {
  const m = String(metodo || 'Efectivo');
  if (m.toLowerCase().includes('merma')) return `<span class="badge-metodo" style="background:rgba(239,68,68,0.18); color:#f87171;">${escHtml(m)}</span>`;
  if (m.includes('BAC')) return `<span class="badge-metodo badge-bac">${escHtml(m)}</span>`;
  if (m.includes('Atl')) return `<span class="badge-metodo badge-atl">${escHtml(m)}</span>`;
  if (m.includes('Fiado')) return `<span class="badge-metodo badge-fiado">${escHtml(m)}</span>`;
  return `<span class="badge-metodo badge-efectivo">${escHtml(m)}</span>`;
}

function agruparVentas(lista) {
  const mapa = new Map();
  (lista || []).forEach(v => {
    const k = v.grupoId || `VTA_${v.fila}`;
    if (!mapa.has(k)) {
      mapa.set(k, {
        grupoId: k, fechaIso: v.fechaIso, fechaLatam: v.fechaLatam,
        hora: v.hora, metodo: v.metodo, total: 0, items: []
      });
    }
    const g = mapa.get(k);
    g.total += v.subtotal;
    g.items.push(v);
  });
  return Array.from(mapa.values());
}

function toggleDetalleGrupo(id) {
  const el = document.getElementById(id);
  if (el) el.style.display = el.style.display === 'none' ? 'table-row' : 'none';
}

function renderVentasHoy() {
  const tbody = document.getElementById('tablaVentasHoy');
  if (!tbody) return;
  const grupos = agruparVentas(DATOS.historialHoy || []);
  if (!grupos.length) {
    tbody.innerHTML = '<tr><td colspan="6" style="text-align:center; opacity:0.6;">Sin ventas registradas hoy.</td></tr>';
    return;
  }

  tbody.innerHTML = grupos.map((g, idx) => {
    const detId = `det_hoy_${idx}`;
    const esGrupo = g.items.length > 1;
    const resumen = esGrupo ? `${g.items.length} productos` : g.items[0].producto;
    const cantTot = g.items.reduce((a, it) => a + it.cantidad, 0);
    const filasJson = JSON.stringify(g.items.map(it => it.fila));
    const primerId = g.items[0].fila;
    return `
      <tr style="cursor:pointer;" onclick="toggleDetalleGrupo('${detId}')">
        <td>${escHtml(g.hora)}</td>
        <td><strong>${escHtml(resumen)}</strong></td>
        <td>${cantTot}</td>
        <td>${badgeMetodoHtml(g.metodo)}</td>
        <td><strong>${fmtL(g.total)}</strong></td>
        <td onclick="event.stopPropagation()" style="white-space:nowrap;">
          <button type="button" class="btn-edit-prod-card" title="Editar venta" onclick="abrirModalEditarVenta(${primerId})">✏️</button>
          ${esGrupo
            ? `<button type="button" class="btn btn-sec btn-sm" onclick="toggleDetalleGrupo('${detId}')">Detalle ▾</button>`
            : `<button type="button" class="btn btn-peligro btn-sm" onclick='borrarGrupoVentas(${filasJson})' title="Eliminar">✕</button>`}
        </td>
      </tr>
      <tr id="${detId}" class="fila-detalle-hist" style="display:none;">
        <td colspan="6">
          <div class="detalle-hist-box">
            <div class="detalle-hist-titulo">
              <span>Detalle de la venta (${escHtml(g.hora)})</span>
              <span style="display:flex; gap:6px;">
                <button type="button" class="btn-edit-prod-card" onclick="abrirModalEditarVenta(${primerId})">✏️ Editar</button>
                ${esGrupo ? `<button type="button" class="btn btn-peligro btn-sm" onclick='borrarGrupoVentas(${filasJson})'>✕ Eliminar grupo</button>` : ''}
              </span>
            </div>
            ${g.items.map(it => `<div class="detalle-hist-item">
              <span>${it.cantidad}x ${escHtml(it.producto)} (${fmtL(it.precio)})</span>
              <span style="display:flex; align-items:center; gap:8px;">
                <strong>${fmtL(it.subtotal)}</strong>
                <button type="button" class="btn btn-peligro btn-sm" onclick="borrarVentaIndividual(${it.fila})" title="Eliminar ítem">✕</button>
              </span>
            </div>`).join('')}
          </div>
        </td>
      </tr>
    `;
  }).join('');
}

function borrarVentaIndividual(filaId) {
  if (!confirm('¿Eliminar este producto de la venta y devolverlo al stock?')) return;
  actualizarSyncDot('syncing', 'Eliminando...');
  google.script.run
    .withSuccessHandler(data => { aplicarDatos(data); actualizarSyncDot('ok'); mostrarToast('Ítem eliminado', 'warn'); })
    .withFailureHandler(err => { actualizarSyncDot('error'); mostrarToast('Error: ' + err, 'err'); })
    .eliminarVenta(filaId);
}

function borrarGrupoVentas(filas) {
  const msg = filas.length > 1
    ? `¿Anular todo el grupo (${filas.length} productos) y devolverlos al stock?`
    : '¿Anular esta venta y devolver el producto al stock?';
  if (!confirm(msg)) return;
  actualizarSyncDot('syncing', 'Anulando...');
  google.script.run
    .withSuccessHandler(data => { aplicarDatos(data); actualizarSyncDot('ok'); mostrarToast('Venta anulada', 'warn'); })
    .withFailureHandler(err => { actualizarSyncDot('error'); mostrarToast('Error: ' + err, 'err'); })
    .eliminarGrupoVentas(filas);
}

/* ==================== PÁGINA 2: CAJA, BANCOS Y FIADOS ==================== */
function marcarCambioCaja() {
  cajaTieneCambios = true;
  recalcularCajaEnVivo();
}

function cancelarTimerBlurCaja() {
  if (timerBlurCaja) {
    clearTimeout(timerBlurCaja);
    timerBlurCaja = null;
  }
}

function verificarBlurCaja() {
  cancelarTimerBlurCaja();
  if (!cajaTieneCambios) return;

  timerBlurCaja = setTimeout(() => {
    const activo = document.activeElement;
    const sigueEnCaja = activo && activo.closest && (
      activo.closest('#tablaBilletes') || activo.closest('#tablaBilletesIniciales')
    );
    if (!sigueEnCaja && cajaTieneCambios) {
      abrirModalConfirmarCaja();
    }
  }, 200);
}

function abrirModalConfirmarCaja() {
  const totalTxt = document.getElementById('totalCaja')?.textContent || 'L 0';
  const msg = document.getElementById('textoConfirmarCaja');
  if (msg) {
    msg.innerHTML = `Modificaste el conteo de billetes.<br>Total actual: <strong>${totalTxt}</strong>. ¿Deseas guardarlo?`;
  }
  document.getElementById('modalConfirmarCaja')?.classList.add('abierto');
}

function confirmarGuardarCajaModal() {
  document.getElementById('modalConfirmarCaja')?.classList.remove('abierto');
  cancelarTimerBlurCaja();
  cajaTieneCambios = false;
  guardarCaja();
}

function cancelarCambiosCajaModal() {
  document.getElementById('modalConfirmarCaja')?.classList.remove('abierto');
  cancelarTimerBlurCaja();
  cajaTieneCambios = false;
  renderCajaYBancos();
  mostrarToast('Cambios en caja descartados', 'warn');
}

function toggleAcordeonCajaInicial() {
  const c = document.getElementById('cuerpoAcordeonIni');
  const i = document.getElementById('iconoAcordeonIni');
  const ab = c.classList.toggle('abierto');
  i.textContent = ab ? '▴' : '▾';
}

function renderCajaYBancos() {
  const tbIni = document.getElementById('tablaBilletesIniciales');
  const tbAct = document.getElementById('tablaBilletes');
  if (!tbIni || !tbAct) return;

  const denoms = [500, 200, 100, 50, 20, 10, 5, 2, 1];
  const mapIni = new Map((DATOS.billetesIniciales || []).map(b => [b.valor, b.cantidad]));
  const mapAct = new Map((DATOS.billetes || []).map(b => [b.valor, b.cantidad]));

  tbIni.innerHTML = denoms.map(v => {
    const c = mapIni.get(v) || 0;
    return `<tr>
      <td><strong>L ${v}</strong></td>
      <td><input type="number" inputmode="numeric" class="input-billete-ini" data-valor="${v}" value="${c}" min="0" onfocus="cancelarTimerBlurCaja(); this.select();" oninput="marcarCambioCaja();" onblur="verificarBlurCaja();"></td>
      <td class="tot-ini-${v}">${fmtL(v * c)}</td>
    </tr>`;
  }).join('');

  tbAct.innerHTML = denoms.map(v => {
    const c = mapAct.get(v) || 0;
    return `<tr>
      <td><strong>L ${v}</strong></td>
      <td><input type="number" inputmode="numeric" class="input-billete" data-valor="${v}" value="${c}" min="0" onfocus="cancelarTimerBlurCaja(); this.select();" oninput="marcarCambioCaja();" onblur="verificarBlurCaja();"></td>
      <td class="tot-act-${v}">${fmtL(v * c)}</td>
    </tr>`;
  }).join('');

  recalcularCajaEnVivo();

  document.getElementById('totalFiadosCajaCard').textContent = fmtL(DATOS.saldoFiadosPendiente);
  const tbFiados = document.getElementById('tablaFiadosPendientes');
  const pendientes = (DATOS.fiados || []).filter(f => String(f.estado || '').trim().toLowerCase() === 'pendiente');
  if (!pendientes.length) {
    tbFiados.innerHTML = '<tr><td colspan="4" style="text-align:center; opacity:0.6;">Sin fiados pendientes.</td></tr>';
  } else {
    const mapaClientes = new Map();
    pendientes.forEach(f => {
      const nomCliente = String(f.cliente || 'Cliente').trim() || 'Cliente';
      const clave = normTxtLocal(nomCliente);
      if (!mapaClientes.has(clave)) {
        mapaClientes.set(clave, { cliente: nomCliente, total: 0, items: [] });
      }
      const g = mapaClientes.get(clave);
      g.total += Number(f.monto) || 0;
      g.items.push(f);
    });

    tbFiados.innerHTML = Array.from(mapaClientes.values()).map((g, idx) => {
      const detId = `det_fiado_${idx}`;
      const cliEsc = escHtml(g.cliente).replace(/'/g, "\\'");
      return `
        <tr style="cursor:pointer;" onclick="toggleDetalleGrupo('${detId}')">
          <td><strong>${escHtml(g.cliente)}</strong></td>
          <td style="font-size:0.84rem; opacity:0.85;">${g.items.length} ${g.items.length === 1 ? 'cuenta' : 'cuentas'} · <span style="color:var(--primario); font-weight:700;">Detalle ▾</span></td>
          <td><strong class="txt-fiado">${fmtL(g.total)}</strong></td>
          <td onclick="event.stopPropagation()">
            <button type="button" class="btn btn-exito btn-sm" onclick="cobrarFiadoClienteUI('${cliEsc}', ${g.total})">Cobrar</button>
          </td>
        </tr>
        <tr id="${detId}" class="fila-detalle-hist" style="display:none;">
          <td colspan="4">
            <div class="detalle-hist-box">
              <div class="detalle-hist-titulo"><span>Detalle de ${escHtml(g.cliente)}</span><span>Total: ${fmtL(g.total)}</span></div>
              ${g.items.map(it => {
                const gIdEsc = escHtml(it.grupoId || '').replace(/'/g, "\\'");
                return `<div class="detalle-hist-item">
                  <span><strong>${escHtml(it.fechaLatam)}</strong> · ${escHtml(it.detalle)}</span>
                  <span style="display:flex; align-items:center; gap:8px; flex-shrink:0;">
                    <strong>${fmtL(it.monto)}</strong>
                    ${it.grupoId ? `<button type="button" class="btn-edit-prod-card" title="Editar venta fiada" onclick="event.stopPropagation(); abrirModalEditarFiado('${gIdEsc}')">✏️</button>` : ''}
                    <button type="button" class="btn btn-exito btn-sm" onclick="cobrarFiadoUI(${it.fila}, ${it.monto})">✓</button>
                  </span>
                </div>`;
              }).join('')}
            </div>
          </td>
        </tr>
      `;
    }).join('');
  }

  document.getElementById('saldoBacTxt').textContent = fmtL(DATOS.bancos?.bac?.saldo || 0);
  document.getElementById('saldoAtlantidaTxt').textContent = fmtL(DATOS.bancos?.atlantida?.saldo || 0);
  const movs = [...(DATOS.bancos?.bac?.movimientos || []), ...(DATOS.bancos?.atlantida?.movimientos || [])]
    .sort((a, b) => b.fila - a.fila).slice(0, 10);
  const tbMov = document.getElementById('tablaMovimientosBancos');
  tbMov.innerHTML = movs.length ? movs.map(m => `<tr>
    <td>${escHtml(m.fechaLatam)}</td>
    <td>${escHtml(m.banco)}</td>
    <td style="font-size:0.8rem;">${escHtml(m.detalle)}</td>
    <td style="color:${m.tipo === 'Retiro' ? 'var(--peligro)' : 'var(--color-efectivo)'}; font-weight:700;">${m.tipo === 'Retiro' ? '-' : '+'}${fmtL(m.monto)}</td>
  </tr>`).join('') : '<tr><td colspan="4" style="text-align:center; opacity:0.6;">Sin movimientos bancarios.</td></tr>';

  // COMPRAS DEL DÍA
  const compHoy = (DATOS.compras || []).filter(c => c.fechaIso === DATOS.hoyIso);
  const gruposComp = new Map();
  compHoy.forEach(c => {
    const k = c.grupoId || `COMP_${c.fila}`;
    if (!gruposComp.has(k)) {
      gruposComp.set(k, {
        grupoId: k,
        proveedor: c.proveedor || 'General',
        hora: c.hora || '',
        origenPago: c.origenPago || 'caja',
        subtotal: 0,
        transporte: 0,
        isv: 0,
        items: []
      });
    }
    const g = gruposComp.get(k);
    g.subtotal += Number(c.costoTotal) || 0;
    g.transporte += Number(c.transporte) || 0;
    g.isv += Number(c.isv) || 0;
    g.items.push(c);
  });

  const listaGrupos = Array.from(gruposComp.values());
  const totalCompHoy = listaGrupos
    .filter(g => (g.origenPago || 'caja') === 'caja')
    .reduce((acc, g) => acc + g.subtotal + g.transporte + g.isv, 0);
  document.getElementById('totalComprasHoyLabel').textContent = 'Hoy (Caja): ' + fmtLDec(totalCompHoy);

  const tbComp = document.getElementById('tablaComprasCaja');
  tbComp.innerHTML = listaGrupos.length ? listaGrupos.map((g, idx) => {
    const detId = `det_comp_${idx}`;
    const totalGrupo = g.subtotal + g.transporte + g.isv;
    const esGrupo = g.items.length > 1;
    const filasJson = JSON.stringify(g.items.map(it => it.fila));
    const extras = [];
    const tagOrigen = g.origenPago === 'propio' ? '💳 Mío' : (g.origenPago === 'regalo' ? '🎁 Regalo' : '');
    if (tagOrigen) extras.push(tagOrigen);
    if (g.transporte !== 0) extras.push(`Flete/Ajuste: ${fmtLDec(g.transporte)}`);
    if (g.isv > 0) extras.push(`ISV 15%: ${fmtLDec(g.isv)}`);
    const extrasTxt = extras.length ? ` · ${extras.join(' · ')}` : '';

    return `
      <tr style="cursor:pointer;" onclick="toggleDetalleGrupo('${detId}')">
        <td>
          <strong>${escHtml(g.proveedor)}</strong>
          <br><small style="opacity:0.8;">${g.items.length} ${g.items.length === 1 ? 'producto' : 'productos'}${extrasTxt} · <span style="color:var(--primario); font-weight:700;">Detalle ▾</span></small>
        </td>
        <td style="color:var(--peligro); font-weight:700; white-space:nowrap;">-${fmtLDec(totalGrupo)}</td>
        <td onclick="event.stopPropagation()" style="white-space:nowrap;">
          <button type="button" class="btn-edit-prod-card" title="Editar compra" onclick="abrirModalEditarCompra('${escHtml(g.grupoId).replace(/'/g, "\\'")}')">✏️</button>
          ${esGrupo
            ? `<button type="button" class="btn btn-sec btn-sm" onclick="toggleDetalleGrupo('${detId}')">Detalle ▾</button>`
            : `<button type="button" class="btn btn-peligro btn-sm" onclick='eliminarGrupoComprasCaja(${filasJson})' title="Eliminar">✕</button>`}
        </td>
      </tr>
      <tr id="${detId}" class="fila-detalle-hist" style="display:none;">
        <td colspan="3">
          <div class="detalle-hist-box">
            <div class="detalle-hist-titulo">
              <span>${escHtml(g.proveedor)}${g.hora ? ' (' + escHtml(g.hora) + ')' : ''}</span>
              ${esGrupo ? `<button type="button" class="btn btn-peligro btn-sm" onclick='eliminarGrupoComprasCaja(${filasJson})'>✕ Eliminar todo</button>` : ''}
            </div>
            ${g.items.map(it => `<div class="detalle-hist-item">
              <span>${it.cantidad}x ${escHtml(it.producto)} (${fmtLDec(it.costoUnitario)})</span>
              <span style="display:flex; align-items:center; gap:8px; flex-shrink:0;">
                <strong>${fmtLDec(it.costoTotal)}</strong>
                <button type="button" class="btn btn-peligro btn-sm" onclick="eliminarCompraCaja(${it.fila})" title="Eliminar producto">✕</button>
              </span>
            </div>`).join('')}
            ${g.transporte !== 0 ? `<div class="detalle-hist-item" style="opacity:0.85;"><span>Transporte / Ajuste</span><strong>${fmtLDec(g.transporte)}</strong></div>` : ''}
            ${g.isv > 0 ? `<div class="detalle-hist-item" style="opacity:0.85;"><span>ISV 15%</span><strong>${fmtLDec(g.isv)}</strong></div>` : ''}
            <div class="detalle-hist-item" style="border-top:1px solid rgba(255,255,255,0.1); padding-top:6px;">
              <strong>Total compra</strong>
              <strong style="color:var(--peligro);">-${fmtLDec(totalGrupo)}</strong>
            </div>
          </div>
        </td>
      </tr>
    `;
  }).join('') : '<tr><td colspan="3" style="text-align:center; opacity:0.6;">Sin compras hoy.</td></tr>';

  // GASTOS EXTRA DEL DÍA (DEBAJO DE COMPRAS)
  const gastosHoyList = (DATOS.gastos || []).filter(g => g.fechaIso === DATOS.hoyIso);
  const totalGastosHoyVal = gastosHoyList.reduce((acc, g) => acc + (Number(g.monto) || 0), 0);
  const lblGastosCaja = document.getElementById('totalGastosHoyCajaLabel');
  if (lblGastosCaja) lblGastosCaja.textContent = 'Hoy: ' + fmtLDec(totalGastosHoyVal);

  const tbGastosCaja = document.getElementById('tablaGastosCaja');
  if (tbGastosCaja) {
    tbGastosCaja.innerHTML = gastosHoyList.length ? gastosHoyList.map(g => `
      <tr>
        <td>
          <strong>${escHtml(g.concepto)}</strong>
          <br><small style="opacity:0.75;">${escHtml(g.categoria)}${g.hora ? ' · ' + escHtml(g.hora) : ''}</small>
        </td>
        <td style="color:var(--peligro); font-weight:700; white-space:nowrap;">-${fmtLDec(g.monto)}</td>
        <td style="white-space:nowrap;">
          <button type="button" class="btn btn-peligro btn-sm" onclick="eliminarGastoUI(${g.fila})" title="Eliminar gasto">✕</button>
        </td>
      </tr>
    `).join('') : '<tr><td colspan="3" style="text-align:center; opacity:0.6;">Sin gastos extra hoy.</td></tr>';
  }
}

function recalcularCajaEnVivo() {
  let totIni = 0, totAct = 0;
  document.querySelectorAll('.input-billete-ini').forEach(inp => {
    const v = Number(inp.dataset.valor);
    const c = Math.max(0, Number(inp.value) || 0);
    totIni += v * c;
    const td = document.querySelector(`.tot-ini-${v}`);
    if (td) td.textContent = fmtL(v * c);
  });
  document.querySelectorAll('.input-billete').forEach(inp => {
    const v = Number(inp.dataset.valor);
    const c = Math.max(0, Number(inp.value) || 0);
    totAct += v * c;
    const td = document.querySelector(`.tot-act-${v}`);
    if (td) td.textContent = fmtL(v * c);
  });

  document.getElementById('resumenCajaInicialHeader').textContent = fmtL(totIni);
  document.getElementById('totalCaja').textContent = fmtL(totAct);

  const efHoy = Number(DATOS.ventasEfectivoHoy) || 0;
  const fiadosCob = Number(DATOS.fiadosCobradosHoy) || 0;
  const retBanco = Number(DATOS.retirosBancoHoy) || 0;
  const compHoy = Number(DATOS.comprasHoy) || 0;
  const gastosHoy = Number(DATOS.gastosHoy) || 0;

  const movNetos = efHoy + fiadosCob + retBanco - compHoy - gastosHoy;
  const esperado = totIni + movNetos;
  const diff = totAct - esperado;

  document.getElementById('cuadreInicial').textContent = fmtL(totIni);
  document.getElementById('cuadreVentasEf').textContent = (movNetos >= 0 ? '+' : '') + fmtLDec(movNetos);
  document.getElementById('cuadreEsperado').textContent = fmtLDec(esperado);

  const desgloseEl = document.getElementById('cuadreDesgloseTxt');
  if (desgloseEl) {
    desgloseEl.textContent = `Ef. +${fmtL(efHoy)} · Fiados +${fmtL(fiadosCob)} · Retiros +${fmtL(retBanco)} · Compras -${fmtLDec(compHoy)} · Extras -${fmtLDec(gastosHoy)}`;
  }

  const msg = document.getElementById('mensajeCuadre');
  if (Math.abs(diff) < 0.01) {
    msg.className = 'alerta-cuadre ok';
    msg.textContent = '✅ ¡Cuadre exacto! No falta ni sobra dinero.';
  } else if (diff > 0) {
    msg.className = 'alerta-cuadre ok';
    msg.textContent = `ℹ️ Sobran ${fmtLDec(diff)} respecto a lo esperado.`;
  } else {
    msg.className = 'alerta-cuadre diff';
    msg.textContent = `⚠️ Faltan ${fmtLDec(Math.abs(diff))} en caja.`;
  }
}

function leerArreglosCaja() {
  const act = Array.from(document.querySelectorAll('.input-billete')).map(i => Math.max(0, Number(i.value) || 0));
  const ini = Array.from(document.querySelectorAll('.input-billete-ini')).map(i => Math.max(0, Number(i.value) || 0));
  return { act, ini };
}

function guardarCaja() {
  cancelarTimerBlurCaja();
  const { act, ini } = leerArreglosCaja();
  actualizarSyncDot('syncing', 'Guardando caja...');
  google.script.run
    .withSuccessHandler(data => {
      cajaTieneCambios = false;
      aplicarDatos(data);
      actualizarSyncDot('ok');
      mostrarToast('💾 Conteo de caja guardado', 'ok');
    })
    .withFailureHandler(err => { actualizarSyncDot('error'); mostrarToast('Error: ' + err, 'err'); })
    .guardarArqueoCaja(act, ini);
}

function cerrarDiaCaja() {
  if (!confirm('¿Cerrar el día y dejar el efectivo actual como Caja Inicial de mañana?')) return;
  cancelarTimerBlurCaja();
  const { act } = leerArreglosCaja();
  google.script.run
    .withSuccessHandler(res => {
      cajaTieneCambios = false;
      aplicarDatos(res.datos);
      mostrarToast('🔒 ' + (res.mensaje || 'Día cerrado'), 'ok');
    })
    .withFailureHandler(err => mostrarToast('Error: ' + err, 'err'))
    .cerrarDiaYPrepararSiguiente(act);
}

function copiarInicialACajaActual() {
  document.querySelectorAll('.input-billete-ini').forEach((inp, idx) => {
    const dest = document.querySelectorAll('.input-billete')[idx];
    if (dest) dest.value = inp.value;
  });
  marcarCambioCaja();
  abrirModalConfirmarCaja();
}

function limpiarCajaActual() {
  document.querySelectorAll('.input-billete').forEach(i => i.value = 0);
  marcarCambioCaja();
  abrirModalConfirmarCaja();
}

function limpiarCajaInicial() {
  document.querySelectorAll('.input-billete-ini').forEach(i => i.value = 0);
  marcarCambioCaja();
  abrirModalConfirmarCaja();
}

function cobrarFiadoUI(id, montoTotal) {
  const val = prompt(`¿Cuánto abona a esta cuenta? (Total: L ${montoTotal})`, montoTotal);
  if (val === null) return;
  const abono = Math.round(Number(val) || 0);
  if (abono <= 0) return;
  google.script.run
    .withSuccessHandler(data => { aplicarDatos(data); mostrarToast('✅ Pago de fiado registrado', 'ok'); })
    .withFailureHandler(err => mostrarToast('Error: ' + err, 'err'))
    .cobrarFiado(id, abono);
}

function cobrarFiadoClienteUI(cliente, montoTotal) {
  const val = prompt(`¿Cuánto abona ${cliente}? (Total que debe: L ${montoTotal})`, montoTotal);
  if (val === null) return;
  const abono = Math.round(Number(val) || 0);
  if (abono <= 0) return;
  google.script.run
    .withSuccessHandler(data => { aplicarDatos(data); mostrarToast(`✅ Abono de ${cliente} registrado`, 'ok'); })
    .withFailureHandler(err => mostrarToast('Error: ' + err, 'err'))
    .cobrarFiadoClienteGeneral(cliente, abono);
}

function retirarBanco(banco) {
  if (!confirm(`¿Retirar todo el saldo de ${banco} y pasarlo a L 0?`)) return;
  google.script.run
    .withSuccessHandler(data => { aplicarDatos(data); mostrarToast(`🏦 Saldo de ${banco} retirado a L 0`, 'ok'); })
    .withFailureHandler(err => mostrarToast('Error: ' + err, 'err'))
    .retirarBancoACero(banco);
}

function eliminarCompraCaja(id) {
  if (!confirm('¿Eliminar esta compra?')) return;
  google.script.run
    .withSuccessHandler(data => { aplicarDatos(data); mostrarToast('Compra eliminada', 'warn'); })
    .withFailureHandler(err => mostrarToast('Error: ' + err, 'err'))
    .eliminarCompra(id);
}

function eliminarGrupoComprasCaja(filas) {
  const msg = filas.length > 1
    ? `¿Eliminar toda esta compra (${filas.length} productos)?`
    : '¿Eliminar esta compra?';
  if (!confirm(msg)) return;
  google.script.run
    .withSuccessHandler(data => { aplicarDatos(data); mostrarToast('Compra eliminada', 'warn'); })
    .withFailureHandler(err => mostrarToast('Error: ' + err, 'err'))
    .eliminarGrupoCompras(filas);
}

/* ==================== PÁGINA 4: HISTORIAL (AGRUPADO POR PRODUCTO / POR HORA) ==================== */
function formatearRangoFechasCorto(fechasIso) {
  const unicas = [...new Set((fechasIso || []).filter(Boolean))].sort();
  if (!unicas.length) return '';
  const meses = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
  const parse = iso => {
    const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number);
    return { y, m, d, mesTxt: meses[(m || 1) - 1] || '' };
  };
  if (unicas.length === 1) {
    const f = parse(unicas[0]);
    return `${f.d} ${f.mesTxt} ${f.y}`;
  }
  const ini = parse(unicas[0]);
  const fin = parse(unicas[unicas.length - 1]);
  if (ini.y === fin.y && ini.m === fin.m) {
    return `${ini.d} a ${fin.d} ${fin.mesTxt}`;
  }
  return `${ini.d} ${ini.mesTxt} a ${fin.d} ${fin.mesTxt}`;
}

function agruparVentasPorProducto(lista) {
  const mapa = new Map();
  (lista || []).forEach(v => {
    const clave = normTxtLocal(v.producto || 'Producto');
    if (!mapa.has(clave)) {
      mapa.set(clave, {
        producto: v.producto || 'Producto',
        total: 0,
        unidades: 0,
        fechas: [],
        metodos: new Set(),
        items: []
      });
    }
    const g = mapa.get(clave);
    g.total += v.subtotal;
    g.unidades += v.cantidad;
    g.fechas.push(v.fechaIso);
    g.metodos.add(v.metodo || 'Efectivo');
    g.items.push(v);
  });

  return Array.from(mapa.values())
    .map(g => {
      g.items.sort((a, b) => (b.fechaIso + b.hora).localeCompare(a.fechaIso + a.hora));
      g.rangoTxt = formatearRangoFechasCorto(g.fechas);
      g.metodoUnico = g.metodos.size === 1 ? Array.from(g.metodos)[0] : 'Varios';
      return g;
    })
    .sort((a, b) => b.total - a.total);
}

function badgeMetodoHistorialHtml(metodo) {
  if (metodo === 'Varios') {
    return `<span class="badge-metodo badge-varios">Varios</span>`;
  }
  return badgeMetodoHtml(metodo);
}

function cambiarVistaHistDia(vista) {
  modoVistaHistDia = vista === 'hora' ? 'hora' : 'agrupado';
  const sel = document.getElementById('selectVistaHistDia');
  if (sel && sel.value !== modoVistaHistDia) sel.value = modoVistaHistDia;
  document.getElementById('btnHistDiaAgrupado')?.classList.toggle('activa', modoVistaHistDia === 'agrupado');
  document.getElementById('btnHistDiaHora')?.classList.toggle('activa', modoVistaHistDia === 'hora');
  renderHistorialFiltrado();
}

function cambiarModoHistorial(modo) {
  modoHistorial = modo;
  document.getElementById('tabHistDia').classList.toggle('activa', modo === 'dia');
  document.getElementById('tabHistSemana').classList.toggle('activa', modo === 'semana');
  document.getElementById('tabHistMes').classList.toggle('activa', modo === 'mes');
  document.getElementById('wrapFiltroDia').style.display = modo === 'dia' ? 'flex' : 'none';
  document.getElementById('wrapFiltroMes').style.display = modo === 'mes' ? 'flex' : 'none';
  const wrapVista = document.getElementById('wrapVistaHistDia');
  if (wrapVista) wrapVista.style.display = modo === 'dia' ? 'flex' : 'none';
  const wrapBuscar = document.getElementById('wrapBuscarHistorial');
  if (wrapBuscar) wrapBuscar.style.display = modo === 'dia' ? 'none' : 'flex';
  renderHistorialFiltrado();
}

function alEscribirBusquedaHistorial() {
  const val = document.getElementById('inputBuscarHistorial')?.value || '';
  document.getElementById('clearBuscarHistorial')?.classList.toggle('visible', val.length > 0);
  renderHistorialFiltrado();
}

function limpiarBusquedaHistorial() {
  const inp = document.getElementById('inputBuscarHistorial');
  if (!inp) return;
  inp.value = '';
  document.getElementById('clearBuscarHistorial')?.classList.remove('visible');
  renderHistorialFiltrado();
  inp.focus();
}

function renderHistorialFiltrado() {
  const tbody = document.getElementById('tablaHistorialFiltrado');
  if (!tbody) return;
  const todas = DATOS.todasLasVentas || [];
  let filtradas = [];

  if (modoHistorial === 'dia') {
    const f = document.getElementById('inputFiltroDia').value || DATOS.hoyIso;
    filtradas = todas.filter(v => v.fechaIso === f);
  } else if (modoHistorial === 'mes') {
    const m = document.getElementById('inputFiltroMes').value || (DATOS.hoyIso || '').slice(0, 7);
    filtradas = todas.filter(v => String(v.fechaIso).startsWith(m));
  } else {
    const lim = new Date();
    lim.setDate(lim.getDate() - 7);
    const limIso = lim.toISOString().slice(0, 10);
    filtradas = todas.filter(v => v.fechaIso >= limIso);
  }

  if (modoHistorial !== 'dia') {
    const qHistRaw = (document.getElementById('inputBuscarHistorial')?.value || '').trim();
    const qHistNorm = normTxtLocal(qHistRaw);
    if (qHistNorm) {
      filtradas = filtradas.filter(v => {
        const mNorm = normTxtLocal(v.metodo);
        if (qHistNorm === 'banco' || qHistNorm === 'bancos') {
          return mNorm.includes('bac') || mNorm.includes('atl');
        }
        return coincideBusqueda(`${v.producto} ${v.metodo}`, qHistRaw);
      });
    }
  }

  let tot = 0, ef = 0, ban = 0, fia = 0;
  filtradas.forEach(v => {
    if (String(v.metodo || '').toLowerCase().includes('merma')) return;
    tot += v.subtotal;
    if (v.metodo.includes('Efectivo')) ef += v.subtotal;
    else if (v.metodo.includes('Fiado')) fia += v.subtotal;
    else ban += v.subtotal;
  });

  if (modoHistorial === 'dia' && modoVistaHistDia === 'hora') {
    const porHora = agruparVentas(filtradas).sort((a, b) => String(b.hora).localeCompare(String(a.hora)));
    document.getElementById('totalHistorialPeriodo').textContent = fmtL(tot);
    document.getElementById('cantidadVentasPeriodo').textContent = `${filtradas.length} registros · por hora`;
    document.getElementById('desgloseMetodosHist').innerHTML = `
      <span class="txt-efectivo" style="font-weight:700;">Efectivo: ${fmtL(ef)}</span>
      <span class="txt-bancos" style="font-weight:700;">Bancos: ${fmtL(ban)}</span>
      <span class="txt-fiado" style="font-weight:700;">Fiado: ${fmtL(fia)}</span>
    `;
    tbody.innerHTML = porHora.length ? porHora.map((g, idx) => {
      const detId = `det_hhora_${idx}`;
      const esGrupo = g.items.length > 1;
      const resumen = esGrupo ? `${g.items.length} productos` : g.items[0].producto;
      const filasJson = JSON.stringify(g.items.map(it => it.fila));
      const primerId = g.items[0].fila;
      return `
        <tr style="cursor:pointer;" onclick="toggleDetalleGrupo('${detId}')">
          <td style="white-space:nowrap;">${escHtml(g.hora)}</td>
          <td><strong>${escHtml(resumen)}</strong></td>
          <td>${badgeMetodoHtml(g.metodo)}</td>
          <td><strong>${fmtL(g.total)}</strong></td>
          <td onclick="event.stopPropagation()" style="white-space:nowrap;">
            <button type="button" class="btn-edit-prod-card" title="Editar venta" onclick="abrirModalEditarVenta(${primerId})">✏️</button>
            ${esGrupo
              ? `<button type="button" class="btn btn-sec btn-sm" onclick="toggleDetalleGrupo('${detId}')">Detalle ▾</button>`
              : `<button type="button" class="btn btn-peligro btn-sm" onclick='borrarGrupoVentas(${filasJson})' title="Eliminar">✕</button>`}
          </td>
        </tr>
        <tr id="${detId}" class="fila-detalle-hist" style="display:none;">
          <td colspan="5">
            <div class="detalle-hist-box">
              <div class="detalle-hist-titulo">
                <span>Detalle (${escHtml(g.hora)})</span>
                <span style="display:flex; gap:6px;">
                  <button type="button" class="btn-edit-prod-card" onclick="abrirModalEditarVenta(${primerId})">✏️ Editar</button>
                  ${esGrupo ? `<button type="button" class="btn btn-peligro btn-sm" onclick='borrarGrupoVentas(${filasJson})'>✕ Eliminar grupo</button>` : ''}
                </span>
              </div>
              ${g.items.map(it => `<div class="detalle-hist-item">
                <span>${it.cantidad}x ${escHtml(it.producto)} (${fmtL(it.precio)})</span>
                <span style="display:flex; align-items:center; gap:8px;">
                  <strong>${fmtL(it.subtotal)}</strong>
                  <button type="button" class="btn btn-peligro btn-sm" onclick="borrarVentaIndividual(${it.fila})" title="Eliminar ítem">✕</button>
                </span>
              </div>`).join('')}
            </div>
          </td>
        </tr>`;
    }).join('') : '<tr><td colspan="5" style="text-align:center; opacity:0.6;">Sin ventas en este día.</td></tr>';
    return;
  }

  const grupos = agruparVentasPorProducto(filtradas);
  document.getElementById('totalHistorialPeriodo').textContent = fmtL(tot);
  document.getElementById('cantidadVentasPeriodo').textContent = `${filtradas.length} ventas · ${grupos.length} prod.`;
  document.getElementById('desgloseMetodosHist').innerHTML = `
    <span class="txt-efectivo" style="font-weight:700;">Efectivo: ${fmtL(ef)}</span>
    <span class="txt-bancos" style="font-weight:700;">Bancos: ${fmtL(ban)}</span>
    <span class="txt-fiado" style="font-weight:700;">Fiado: ${fmtL(fia)}</span>
  `;

  if (!grupos.length) {
    tbody.innerHTML = '<tr><td colspan="5" style="text-align:center; opacity:0.6;">Sin ventas en este período.</td></tr>';
    return;
  }

  tbody.innerHTML = grupos.map((g, idx) => {
    const detId = `det_hist_${idx}`;
    const esGrupo = g.items.length > 1;
    const filasJson = JSON.stringify(g.items.map(it => it.fila));
    const pUnit = g.items[0] ? g.items[0].precio : 0;
    return `
      <tr style="cursor:pointer;" onclick="toggleDetalleGrupo('${detId}')">
        <td style="white-space:nowrap;">${escHtml(g.rangoTxt)}</td>
        <td><strong>${escHtml(g.producto)}</strong><br><small style="opacity:0.72;">${g.unidades} ${g.unidades === 1 ? 'ud.' : 'uds.'}</small></td>
        <td>${badgeMetodoHistorialHtml(g.metodoUnico)}</td>
        <td><strong>${fmtL(g.total)}</strong></td>
        <td onclick="event.stopPropagation()">
          ${esGrupo
            ? `<button type="button" class="btn btn-sec btn-sm" onclick="toggleDetalleGrupo('${detId}')">Detalle ▾</button>`
            : `<button type="button" class="btn btn-peligro btn-sm" onclick='borrarGrupoVentas(${filasJson})' title="Eliminar">✕</button>`}
        </td>
      </tr>
      <tr id="${detId}" class="fila-detalle-hist" style="display:none;">
        <td colspan="5">
          <div class="detalle-hist-box">
            <div class="detalle-hist-titulo">
              <span>${escHtml(g.producto)} (${g.items.length} ${g.items.length === 1 ? 'registro' : 'registros'}) - P. unit: ${fmtL(pUnit)}</span>
              ${esGrupo ? `<button type="button" class="btn btn-peligro btn-sm" onclick='borrarGrupoVentas(${filasJson})'>✕ Eliminar grupo</button>` : ''}
            </div>
            ${g.items.map(it => `<div class="detalle-hist-item">
              <span style="display:flex; flex-wrap:wrap; align-items:center; gap:10px; font-size:0.86rem;">
                <span><span style="color:#94a3b8;">Día:</span> <strong style="color:inherit;">${escHtml(it.fechaLatam)}</strong></span>
                <span><span style="color:#94a3b8;">Hora:</span> <strong style="color:inherit;">${escHtml(it.hora)}</strong></span>
                <span><span style="color:#94a3b8;">Cantidad:</span> <strong style="color:inherit;">${it.cantidad} und.</strong></span>
                ${badgeMetodoHtml(it.metodo)}
              </span>
              <span style="display:flex; align-items:center; gap:8px; flex-shrink:0;">
                <strong>${fmtL(it.subtotal)}</strong>
                <button type="button" class="btn-edit-prod-card" title="Editar venta completa"
                  onclick="event.stopPropagation(); abrirModalEditarVenta(${it.fila})">✏️</button>
                <button type="button" class="btn btn-peligro btn-sm" onclick="borrarVentaIndividual(${it.fila})" title="Eliminar ítem">✕</button>
              </span>
            </div>`).join('')}
          </div>
        </td>
      </tr>
    `;
  }).join('');
}

/* ==================== CIERRE AUTOMÁTICO DE DROPDOWNS Y ATAJOS ==================== */
document.addEventListener('click', e => {
  if (!e.target.closest('#wrapClienteFiado')) {
    document.getElementById('sugerenciasClientesFiados')?.classList.remove('visible');
  }
  if (!e.target.closest('#sugerencias') && !e.target.closest('#busquedaProd')) {
    document.getElementById('sugerencias')?.classList.remove('visible');
  }
  if (!e.target.closest('#sugerenciasCatalogo') && !e.target.closest('#busquedaCatalogo')) {
    document.getElementById('sugerenciasCatalogo')?.classList.remove('visible');
  }
  if (!e.target.closest('#sugerenciasCompra') && !e.target.closest('#busquedaProdCompra')) {
    document.getElementById('sugerenciasCompra')?.classList.remove('visible');
  }
  if (!e.target.closest('#sugerenciasMerma') && !e.target.closest('#busquedaProdMerma')) {
    document.getElementById('sugerenciasMerma')?.classList.remove('visible');
  }
});

document.addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
  if (paginaActual === 'p1' && (e.key === 'g' || e.key === 'G')) {
    e.preventDefault();
    guardarVenta();
  }
});

document.addEventListener('DOMContentLoaded', () => {
  if (localStorage.getItem('pulperia_tema') === 'oscuro') {
    document.documentElement.classList.add('oscuro');
    document.body.classList.add('oscuro');
    ['Menu', 'Login'].forEach(suf => {
      const ico = document.getElementById('icoTema' + suf);
      const txt = document.getElementById('txtTema' + suf);
      if (ico) ico.textContent = '☀️';
      if (txt) txt.textContent = 'Modo Claro';
    });
  }
  const pg = localStorage.getItem('pulperia_pagina') || 'p1';
  cambiarPagina(pg);
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
  if (typeof sb !== 'undefined') {
    let cargaInicialLista = false;

    const aplicarRolDeSesion = async (session, esEventoAuth = false) => {
      if (session && session.user) {
        if (esEventoAuth && cargaInicialLista) return;

        if (!cargaInicialLista) {
          document.getElementById('skeletonOverlay')?.classList.add('visible');
        }
        document.body.classList.remove('auth-pendiente');

        const u = session.user;
        const rolReal = typeof obtenerRolUsuarioActual === 'function'
          ? await obtenerRolUsuarioActual(u.email, u)
          : String(u.app_metadata?.rol || u.user_metadata?.rol || 'usuario').toLowerCase();
        localStorage.setItem('pulperia_rol', rolReal);
        aplicarRolUI(rolReal);

        cargaInicialLista = true;
        sincronizarTodo(false);
      } else {
        cargaInicialLista = false;
        localStorage.removeItem('pulperia_rol');
        aplicarRolUI('usuario');
        document.getElementById('skeletonOverlay')?.classList.remove('visible');
        document.body.classList.add('auth-pendiente');
      }
    };

    sb.auth.getSession().then(({ data }) => {
      aplicarRolDeSesion(data?.session || null, false);
    });

    sb.auth.onAuthStateChange((event, session) => {
      if (event === 'TOKEN_REFRESHED') return;
      aplicarRolDeSesion(session || null, true);
    });
  }
});

/* ==================== BOTÓN FLOTANTE VOLVER ARRIBA ==================== */
window.addEventListener('scroll', () => {
  const btn = document.getElementById('btnVolverArriba');
  if (!btn) return;
  btn.classList.toggle('visible', window.scrollY > 300);
}, { passive: true });

/* ==================== AUTO-SYNC CADA 8 HORAS AL VOLVER A LA PESTAÑA ==================== */
let ultimaSyncTimestamp = Date.now();
const INTERVALO_AUTOSYNC_MS = 8 * 60 * 60 * 1000; // 8 horas

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  if (document.body.classList.contains('auth-pendiente')) return;
  if (hayEdicionActivaUsuario()) return;
  if (Date.now() - ultimaSyncTimestamp >= INTERVALO_AUTOSYNC_MS) {
    ultimaSyncTimestamp = Date.now();
    sincronizarTodo(false);
  }
});