/* ==========================================================================
   ESTADO GLOBAL, NAVEGACIÓN, VENTAS, CAJA, BANCOS Y FIADOS
   ========================================================================== */
let DATOS = {
  hoyIso: '', hoyLatam: '', productos: [], billetes: [], billetesIniciales: [], cajaInicial: 0,
  compras: [], totalCompras: 0, comprasHoy: 0,
  ventasHoy: 0, ventasEfectivoHoy: 0, ventasBancoHoy: 0, ventasFiadoHoy: 0, retirosBancoHoy: 0,
  historialHoy: [], todasLasVentas: [],
  bancos: { bac: { saldo: 0, movimientos: [] }, atlantida: { saldo: 0, movimientos: [] } },
  fiados: [], saldoFiadosPendiente: 0, fiadosCobradosHoy: 0,
  proveedores: [], buscados: []
};

let carrito = [];
let productoSeleccionadoVenta = null;
let metodoPagoActivo = 'Efectivo';
let modoHistorial = 'dia';
let indiceSugerencia = -1;
let sincronizacionEnCurso = false;
let paginaActual = 'p1';
let filaEditandoProd = null;
let timerEdicionCaja = null;

function escHtml(t) {
  return String(t || '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
}

function normTxtLocal(t) {
  return String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
}

function fmtL(n) {
  return 'L ' + Math.round(Number(n) || 0).toLocaleString('en-US');
}

function hayEdicionActivaUsuario() {
  return filaEditandoProd !== null || document.querySelectorAll('.prod-card.editando').length > 0;
}

/* ==================== TOAST, TEMA Y MENÚ LATERAL ==================== */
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

function alternarTema() {
  document.body.classList.toggle('oscuro');
  const esOsc = document.body.classList.contains('oscuro');
  localStorage.setItem('pulperia_tema', esOsc ? 'oscuro' : 'claro');
  const ico = document.getElementById('icoTemaMenu');
  const txt = document.getElementById('txtTemaMenu');
  if (ico) ico.textContent = esOsc ? '☀️' : '🌙';
  if (txt) txt.textContent = esOsc ? 'Modo Claro' : 'Modo Oscuro';
}

function abrirMenuLateral() {
  document.getElementById('drawerBackdrop')?.classList.add('abierto');
  document.getElementById('drawerPanel')?.classList.add('abierto');
}

function cerrarMenuLateral() {
  document.getElementById('drawerBackdrop')?.classList.remove('abierto');
  document.getElementById('drawerPanel')?.classList.remove('abierto');
}

/* ==================== NAVEGACIÓN ENTRE PÁGINAS ==================== */
function cambiarPagina(id) {
  paginaActual = id;
  document.querySelectorAll('.pagina').forEach(p => p.classList.remove('activa'));
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('activa'));
  document.getElementById(id)?.classList.add('activa');
  document.getElementById('btn_' + id)?.classList.add('activa');
  localStorage.setItem('pulperia_pagina', id);

  const fab = document.getElementById('fabNuevoProducto');
  if (fab) {
    if (id === 'p3') {
      fab.className = 'fab-nuevo-prod visible';
      fab.textContent = '+ Producto';
      fab.onclick = () => abrirModalNuevoProducto();
    } else {
      fab.classList.remove('visible');
    }
  }

  if (id === 'p2') renderCajaYBancos();
  if (id === 'p3' && typeof renderCategoriasCatalogo === 'function') renderCategoriasCatalogo();
  if (id === 'p4') renderHistorialFiltrado();
  if (id === 'p5' && typeof renderSeccionProveedores === 'function') renderSeccionProveedores();
  if (id === 'p6' && typeof renderEstadisticas === 'function') renderEstadisticas();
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

  // KPIs superiores de Ventas
  document.getElementById('kpiVentasHoy').textContent = fmtL(data.ventasHoy);
  const totalBancos = (data.bancos?.bac?.saldo || 0) + (data.bancos?.atlantida?.saldo || 0);
  document.getElementById('kpiTransfPendientes').textContent = fmtL(totalBancos);
  document.getElementById('kpiFiadosPendientes').textContent = fmtL(data.saldoFiadosPendiente);

  document.getElementById('resumenEfectivoHoy').textContent = fmtL(data.ventasEfectivoHoy);
  document.getElementById('resumenBancosHoy').textContent = fmtL(data.ventasBancoHoy);
  document.getElementById('resumenFiadoHoy').textContent = fmtL(data.ventasFiadoHoy);

  // Datalist de clientes fiados
  const dlCli = document.getElementById('dl-clientes-fiados');
  if (dlCli) {
    const nombres = [...new Set((data.fiados || []).map(f => f.cliente).filter(Boolean))];
    dlCli.innerHTML = nombres.map(n => `<option value="${escHtml(n)}">`).join('');
  }

  renderVentasHoy();
  renderCajaYBancos();
  if (paginaActual === 'p3' && typeof renderCategoriasCatalogo === 'function') renderCategoriasCatalogo();
  if (paginaActual === 'p4') renderHistorialFiltrado();
  if (paginaActual === 'p5' && typeof renderSeccionProveedores === 'function') renderSeccionProveedores();
  if (paginaActual === 'p6' && typeof renderEstadisticas === 'function') renderEstadisticas();
}

/* ==================== BÚSQUEDA Y CARRITO DE VENTAS ==================== */
function alEscribirBusquedaVenta() {
  const q = document.getElementById('busquedaProd').value;
  document.getElementById('clearBusquedaProd')?.classList.toggle('visible', q.length > 0);
  productoSeleccionadoVenta = null;
  document.getElementById('displayPrecioUnit').textContent = 'L 0';
  filtrarSugerencias();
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
  inp.focus();
}

function filtrarSugerencias() {
  const cont = document.getElementById('sugerencias');
  const q = normTxtLocal(document.getElementById('busquedaProd').value);
  if (!cont) return;
  if (!q) { cont.classList.remove('visible'); cont.innerHTML = ''; return; }

  const matches = (DATOS.productos || [])
    .filter(p => normTxtLocal(p.nombre).includes(q) || normTxtLocal(p.categoria).includes(q))
    .slice(0, 12);

  if (!matches.length) {
    cont.innerHTML = `<div class="resultado-item" onclick="accionBotonPrincipalVenta()">
      <div><div class="resultado-nombre">➕ Registrar "${escHtml(document.getElementById('busquedaProd').value)}" como solicitado</div>
      <div class="resultado-meta">No existe en el catálogo</div></div>
      <div class="resultado-precio" style="color:var(--alerta);">Pedir</div>
    </div>`;
    cont.classList.add('visible');
    return;
  }

  cont.innerHTML = matches.map((p, idx) => `
    <div class="resultado-item ${idx === indiceSugerencia ? 'seleccionado' : ''}" onclick="seleccionarProductoVenta(${p.fila})">
      <div>
        <div class="resultado-nombre">${escHtml(p.nombre)}</div>
        <div class="resultado-meta">${escHtml(p.categoria)} · Stock: ${p.cantidad}</div>
      </div>
      <div class="resultado-precio">${fmtL(p.precio)}</div>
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

  if (!productoSeleccionadoVenta) {
    // Registrar como producto solicitado
    google.script.run
      .withSuccessHandler(data => { aplicarDatos(data); mostrarToast(`📌 "${q}" guardado en Lo más buscado`, 'warn'); })
      .withFailureHandler(err => mostrarToast('Error: ' + err, 'err'))
      .registrarProductoBuscado(q, false, cant);
    limpiarBusquedaVenta();
    return;
  }

  const existente = carrito.find(it => it.fila === productoSeleccionadoVenta.fila);
  if (existente) {
    existente.cantidad += cant;
  } else {
    carrito.push({
      fila: productoSeleccionadoVenta.fila,
      nombre: productoSeleccionadoVenta.nombre,
      categoria: productoSeleccionadoVenta.categoria,
      precio: productoSeleccionadoVenta.precio,
      cantidad: cant
    });
  }
  renderCarrito();
  limpiarBusquedaVenta();
}

function eliminarItemCarrito(idx) {
  carrito.splice(idx, 1);
  renderCarrito();
}

function renderCarrito() {
  const tbody = document.getElementById('tablaCarrito');
  const panel = document.getElementById('panelCobroSuperior');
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
      <td>${it.cantidad}</td>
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

  document.getElementById('wrapCalculadoraVuelto').style.display = metodo === 'Efectivo' ? 'block' : 'none';
  document.getElementById('wrapClienteFiado').style.display = metodo === 'Fiado' ? 'block' : 'none';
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
  if (!carrito.length) { mostrarToast('Agrega al menos un producto', 'warn'); return; }
  const cliente = document.getElementById('inputClienteFiado').value.trim();
  if (metodoPagoActivo === 'Fiado' && !cliente) {
    mostrarToast('Escribe el nombre del cliente para el Fiado', 'warn');
    document.getElementById('inputClienteFiado').focus();
    return;
  }

  const btn = document.getElementById('btnRegistrarVenta');
  btn.disabled = true;
  actualizarSyncDot('syncing', 'Guardando venta...');

  google.script.run
    .withSuccessHandler(data => {
      btn.disabled = false;
      carrito = [];
      document.getElementById('inputClienteFiado').value = '';
      limpiarPagaCon();
      seleccionarMetodoPago('Efectivo');
      renderCarrito();
      aplicarDatos(data);
      actualizarSyncDot('ok', 'Venta registrada');
      mostrarToast('✅ Venta registrada con éxito', 'ok');
    })
    .withFailureHandler(err => {
      btn.disabled = false;
      actualizarSyncDot('error', 'Error');
      mostrarToast('Error al guardar venta: ' + err, 'err');
    })
    .registrarVenta(carrito, metodoPagoActivo, cliente);
}

/* ==================== HISTORIAL DE HOY Y AGRUPACIÓN ==================== */
function badgeMetodoHtml(metodo) {
  const m = String(metodo || 'Efectivo');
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
    const resumen = g.items.length === 1 ? g.items[0].producto : `${g.items.length} productos`;
    const cantTot = g.items.reduce((a, it) => a + it.cantidad, 0);
    const filasJson = JSON.stringify(g.items.map(it => it.fila));
    return `
      <tr style="cursor:pointer;" onclick="toggleDetalleGrupo('${detId}')">
        <td>${escHtml(g.hora)}</td>
        <td><strong>${escHtml(resumen)}</strong></td>
        <td>${cantTot}</td>
        <td>${badgeMetodoHtml(g.metodo)}</td>
        <td><strong>${fmtL(g.total)}</strong></td>
        <td onclick="event.stopPropagation()">
          <button type="button" class="btn btn-peligro btn-sm" onclick='borrarGrupoVentas(${filasJson})'>🗑️</button>
        </td>
      </tr>
      <tr id="${detId}" class="fila-detalle-hist" style="display:none;">
        <td colspan="6">
          <div class="detalle-hist-box">
            <div class="detalle-hist-titulo"><span>Detalle de la venta</span><span>${escHtml(g.hora)}</span></div>
            ${g.items.map(it => `<div class="detalle-hist-item">
              <span>${it.cantidad}x ${escHtml(it.producto)} (${fmtL(it.precio)})</span>
              <strong>${fmtL(it.subtotal)}</strong>
            </div>`).join('')}
          </div>
        </td>
      </tr>
    `;
  }).join('');
}

function borrarGrupoVentas(filas) {
  if (!confirm('¿Anular esta venta y devolver los productos al stock?')) return;
  actualizarSyncDot('syncing', 'Anulando...');
  google.script.run
    .withSuccessHandler(data => { aplicarDatos(data); actualizarSyncDot('ok'); mostrarToast('Venta anulada', 'warn'); })
    .withFailureHandler(err => { actualizarSyncDot('error'); mostrarToast('Error: ' + err, 'err'); })
    .eliminarGrupoVentas(filas);
}

/* ==================== PÁGINA 2: CAJA, BANCOS Y FIADOS ==================== */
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
      <td><input type="number" inputmode="numeric" class="input-billete-ini" data-valor="${v}" value="${c}" min="0" oninput="recalcularCajaEnVivo()"></td>
      <td class="tot-ini-${v}">${fmtL(v * c)}</td>
    </tr>`;
  }).join('');

  tbAct.innerHTML = denoms.map(v => {
    const c = mapAct.get(v) || 0;
    return `<tr>
      <td><strong>L ${v}</strong></td>
      <td><input type="number" inputmode="numeric" class="input-billete" data-valor="${v}" value="${c}" min="0" oninput="recalcularCajaEnVivo()"></td>
      <td class="tot-act-${v}">${fmtL(v * c)}</td>
    </tr>`;
  }).join('');

  recalcularCajaEnVivo();

  // Fiados pendientes
  document.getElementById('totalFiadosCajaCard').textContent = fmtL(DATOS.saldoFiadosPendiente);
  const tbFiados = document.getElementById('tablaFiadosPendientes');
  const pendientes = (DATOS.fiados || []).filter(f => f.estado === 'Pendiente');
  if (!pendientes.length) {
    tbFiados.innerHTML = '<tr><td colspan="4" style="text-align:center; opacity:0.6;">Sin fiados pendientes.</td></tr>';
  } else {
    tbFiados.innerHTML = pendientes.map(f => `<tr>
      <td><strong>${escHtml(f.cliente)}</strong><br><small style="opacity:0.7;">${escHtml(f.fechaLatam)}</small></td>
      <td style="font-size:0.84rem;">${escHtml(f.detalle)}</td>
      <td><strong>${fmtL(f.monto)}</strong></td>
      <td><button type="button" class="btn btn-exito btn-sm" onclick="cobrarFiadoUI(${f.fila}, ${f.monto})">Cobrar</button></td>
    </tr>`).join('');
  }

  // Bancos
  document.getElementById('saldoBacTxt').textContent = fmtL(DATOS.bancos?.bac?.saldo || 0);
  document.getElementById('saldoAtlantidaTxt').textContent = fmtL(DATOS.bancos?.atlantida?.saldo || 0);
  const movs = [...(DATOS.bancos?.bac?.movimientos || []), ...(DATOS.bancos?.atlantida?.movimientos || [])]
    .sort((a, b) => b.fila - a.fila).slice(0, 10);
  const tbMov = document.getElementById('tablaMovimientosBancos');
  tbMov.innerHTML = movs.length ? movs.map(m => `<tr>
    <td>${escHtml(m.fechaLatam)}</td>
    <td>${escHtml(m.banco)}</td>
    <td style="font-size:0.8rem;">${escHtml(m.detalle)}</td>
    <td style="color:${m.tipo === 'Retiro' ? 'var(--peligro)' : 'var(--exito)'}; font-weight:700;">${m.tipo === 'Retiro' ? '-' : '+'}${fmtL(m.monto)}</td>
  </tr>`).join('') : '<tr><td colspan="4" style="text-align:center; opacity:0.6;">Sin movimientos bancarios.</td></tr>';

  // Compras del día (descontadas en el cuadre)
  document.getElementById('totalComprasHoyLabel').textContent = 'Hoy: ' + fmtL(DATOS.comprasHoy);
  const compHoy = (DATOS.compras || []).filter(c => c.fechaIso === DATOS.hoyIso);
  const tbComp = document.getElementById('tablaComprasCaja');
  tbComp.innerHTML = compHoy.length ? compHoy.map(c => `<tr>
    <td><strong>${escHtml(c.producto)}</strong><br><small style="opacity:0.7;">${escHtml(c.proveedor)}</small></td>
    <td style="color:var(--peligro); font-weight:700;">-${fmtL(c.costoTotal + (c.transporte || 0))}</td>
    <td><button type="button" class="btn btn-peligro btn-sm" onclick="eliminarCompraCaja(${c.fila})">✕</button></td>
  </tr>`).join('') : '<tr><td colspan="3" style="text-align:center; opacity:0.6;">Sin compras hoy.</td></tr>';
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

  // Cuadre exacto: Caja Inicial + Ventas Efectivo + Fiados Cobrados Hoy + Retiros Banco - Compras Hoy
  const movNetos = (DATOS.ventasEfectivoHoy || 0) + (DATOS.fiadosCobradosHoy || 0) + (DATOS.retirosBancoHoy || 0) - (DATOS.comprasHoy || 0);
  const esperado = totIni + movNetos;
  const diff = totAct - esperado;

  document.getElementById('cuadreInicial').textContent = fmtL(totIni);
  document.getElementById('cuadreVentasEf').textContent = (movNetos >= 0 ? '+' : '') + fmtL(movNetos);
  document.getElementById('cuadreEsperado').textContent = fmtL(esperado);

  const msg = document.getElementById('mensajeCuadre');
  if (diff === 0) {
    msg.className = 'alerta-cuadre ok';
    msg.textContent = '✅ ¡Cuadre exacto! No falta ni sobra dinero.';
  } else if (diff > 0) {
    msg.className = 'alerta-cuadre ok';
    msg.textContent = `ℹ️ Sobran ${fmtL(diff)} respecto a lo esperado.`;
  } else {
    msg.className = 'alerta-cuadre diff';
    msg.textContent = `⚠️ Faltan ${fmtL(Math.abs(diff))} en caja.`;
  }
}

function leerArreglosCaja() {
  const act = Array.from(document.querySelectorAll('.input-billete')).map(i => Math.max(0, Number(i.value) || 0));
  const ini = Array.from(document.querySelectorAll('.input-billete-ini')).map(i => Math.max(0, Number(i.value) || 0));
  return { act, ini };
}

function guardarCaja() {
  const { act, ini } = leerArreglosCaja();
  actualizarSyncDot('syncing', 'Guardando caja...');
  google.script.run
    .withSuccessHandler(data => { aplicarDatos(data); actualizarSyncDot('ok'); mostrarToast('💾 Conteo de caja guardado', 'ok'); })
    .withFailureHandler(err => { actualizarSyncDot('error'); mostrarToast('Error: ' + err, 'err'); })
    .guardarArqueoCaja(act, ini);
}

function cerrarDiaCaja() {
  if (!confirm('¿Cerrar el día y dejar el efectivo actual como Caja Inicial de mañana?')) return;
  const { act } = leerArreglosCaja();
  google.script.run
    .withSuccessHandler(res => { aplicarDatos(res.datos); mostrarToast('🔒 ' + (res.mensaje || 'Día cerrado'), 'ok'); })
    .withFailureHandler(err => mostrarToast('Error: ' + err, 'err'))
    .cerrarDiaYPrepararSiguiente(act);
}

function copiarInicialACajaActual() {
  document.querySelectorAll('.input-billete-ini').forEach((inp, idx) => {
    const dest = document.querySelectorAll('.input-billete')[idx];
    if (dest) dest.value = inp.value;
  });
  recalcularCajaEnVivo();
}

function limpiarCajaActual() {
  document.querySelectorAll('.input-billete').forEach(i => i.value = 0);
  recalcularCajaEnVivo();
}

function limpiarCajaInicial() {
  document.querySelectorAll('.input-billete-ini').forEach(i => i.value = 0);
  recalcularCajaEnVivo();
}

function cobrarFiadoUI(id, montoTotal) {
  const val = prompt(`¿Cuánto abona el cliente? (Total: L ${montoTotal})`, montoTotal);
  if (val === null) return;
  const abono = Math.round(Number(val) || 0);
  if (abono <= 0) return;
  google.script.run
    .withSuccessHandler(data => { aplicarDatos(data); mostrarToast('✅ Pago de fiado registrado', 'ok'); })
    .withFailureHandler(err => mostrarToast('Error: ' + err, 'err'))
    .cobrarFiado(id, abono);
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

/* ==================== PÁGINA 4: HISTORIAL ==================== */
function cambiarModoHistorial(modo) {
  modoHistorial = modo;
  document.getElementById('tabHistDia').classList.toggle('activa', modo === 'dia');
  document.getElementById('tabHistSemana').classList.toggle('activa', modo === 'semana');
  document.getElementById('tabHistMes').classList.toggle('activa', modo === 'mes');
  document.getElementById('wrapFiltroDia').style.display = modo === 'dia' ? 'flex' : 'none';
  document.getElementById('wrapFiltroMes').style.display = modo === 'mes' ? 'flex' : 'none';
  renderHistorialFiltrado();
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

  let tot = 0, ef = 0, ban = 0, fia = 0;
  filtradas.forEach(v => {
    tot += v.subtotal;
    if (v.metodo.includes('Efectivo')) ef += v.subtotal;
    else if (v.metodo.includes('Fiado')) fia += v.subtotal;
    else ban += v.subtotal;
  });

  const grupos = agruparVentas(filtradas);
  document.getElementById('totalHistorialPeriodo').textContent = fmtL(tot);
  document.getElementById('cantidadVentasPeriodo').textContent = `${grupos.length} ventas`;
  document.getElementById('desgloseMetodosHist').innerHTML = `<span>Ef: ${fmtL(ef)}</span><span>Ban: ${fmtL(ban)}</span><span>Fiado: ${fmtL(fia)}</span>`;

  if (!grupos.length) {
    tbody.innerHTML = '<tr><td colspan="5" style="text-align:center; opacity:0.6;">Sin ventas en este período.</td></tr>';
    return;
  }

  tbody.innerHTML = grupos.map((g, idx) => {
    const detId = `det_hist_${idx}`;
    const resumen = g.items.length === 1 ? g.items[0].producto : `${g.items.length} productos`;
    const filasJson = JSON.stringify(g.items.map(it => it.fila));
    return `
      <tr style="cursor:pointer;" onclick="toggleDetalleGrupo('${detId}')">
        <td>${escHtml(g.fechaLatam)}<br><small style="opacity:0.7;">${escHtml(g.hora)}</small></td>
        <td><strong>${escHtml(resumen)}</strong></td>
        <td>${badgeMetodoHtml(g.metodo)}</td>
        <td><strong>${fmtL(g.total)}</strong></td>
        <td onclick="event.stopPropagation()">
          <button type="button" class="btn btn-peligro btn-sm" onclick='borrarGrupoVentas(${filasJson})'>🗑️</button>
        </td>
      </tr>
      <tr id="${detId}" class="fila-detalle-hist" style="display:none;">
        <td colspan="5">
          <div class="detalle-hist-box">
            ${g.items.map(it => `<div class="detalle-hist-item">
              <span>${it.cantidad}x ${escHtml(it.producto)} (${fmtL(it.precio)})</span>
              <strong>${fmtL(it.subtotal)}</strong>
            </div>`).join('')}
          </div>
        </td>
      </tr>
    `;
  }).join('');
}

/* ==================== ATAJOS GLOBALES Y ARRANQUE ==================== */
document.addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
  if (paginaActual === 'p1' && (e.key === 'g' || e.key === 'G')) {
    e.preventDefault();
    guardarVenta();
  }
});

document.addEventListener('DOMContentLoaded', () => {
  if (localStorage.getItem('pulperia_tema') === 'oscuro') {
    document.body.classList.add('oscuro');
    const ico = document.getElementById('icoTemaMenu');
    const txt = document.getElementById('txtTemaMenu');
    if (ico) ico.textContent = '☀️';
    if (txt) txt.textContent = 'Modo Claro';
  }
  const pg = localStorage.getItem('pulperia_pagina') || 'p1';
  cambiarPagina(pg);
  if (typeof sb !== 'undefined') {
    sb.auth.getSession().then(({ data }) => {
      if (data && data.session) sincronizarTodo(false);
    });
  }
});