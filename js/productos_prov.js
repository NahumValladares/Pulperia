/* ==========================================================================
   CATÁLOGO DE PRODUCTOS, PROVEEDORES, COMPRAS Y ESTADÍSTICAS
   ========================================================================== */
let categoriaActiva = null;
let pestanaActivaCat = null;
let carritoCompra = [];
let prodCompraSel = null;
let modoPedidos = 'dia';
let periodoStats = 'hoy';
let productoResaltadoId = null;

/* ==================== PÁGINA 3: CATÁLOGO DE PRODUCTOS ==================== */
function alEscribirBusquedaCatalogo() {
  const q = document.getElementById('busquedaCatalogo').value;
  document.getElementById('clearBusquedaCatalogo')?.classList.toggle('visible', q.length > 0);
  filtrarSugerenciasCatalogo();
}

function limpiarBusquedaCatalogo() {
  document.getElementById('busquedaCatalogo').value = '';
  document.getElementById('clearBusquedaCatalogo')?.classList.remove('visible');
  document.getElementById('sugerenciasCatalogo')?.classList.remove('visible');
  productoResaltadoId = null;
}

function filtrarSugerenciasCatalogo() {
  const cont = document.getElementById('sugerenciasCatalogo');
  const q = normTxtLocal(document.getElementById('busquedaCatalogo').value);
  if (!cont) return;
  if (!q) { cont.classList.remove('visible'); return; }

  const matches = (DATOS.productos || [])
    .filter(p => normTxtLocal(p.nombre).includes(q) || normTxtLocal(p.categoria).includes(q))
    .slice(0, 12);

  if (!matches.length) {
    cont.innerHTML = '<div class="resultado-item"><span class="resultado-meta">Sin coincidencias</span></div>';
  } else {
    cont.innerHTML = matches.map(p => `
      <div class="resultado-item" onclick="irAProductoEnCatalogo(${p.fila})">
        <div><div class="resultado-nombre">${escHtml(p.nombre)}</div><div class="resultado-meta">${escHtml(p.categoria)} · Stock: ${p.cantidad}</div></div>
        <div class="resultado-precio">${fmtL(p.precio)}</div>
      </div>
    `).join('');
  }
  cont.classList.add('visible');
}

function irAProductoEnCatalogo(filaId) {
  const p = (DATOS.productos || []).find(x => x.fila === filaId);
  if (!p) return;
  document.getElementById('sugerenciasCatalogo')?.classList.remove('visible');
  productoResaltadoId = p.fila;
  abrirCategoria(p.categoria, p.pestana);
  setTimeout(() => {
    const el = document.getElementById(`prod_card_${p.fila}`);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, 120);
}

function renderCategoriasCatalogo() {
  const grid = document.getElementById('gridCategorias');
  if (!grid) return;

  if (categoriaActiva) {
    renderDetalleCategoria();
    return;
  }

  document.getElementById('vistaCarpetas').style.display = 'block';
  document.getElementById('vistaDetalleCategoria').style.display = 'none';

  const mapa = new Map();
  (DATOS.productos || []).forEach(p => {
    const cat = p.categoria || 'General';
    if (!mapa.has(cat)) mapa.set(cat, { total: 0, conStock: 0, valor: 0 });
    const g = mapa.get(cat);
    g.total++;
    if (p.cantidad > 0) {
      g.conStock++;
      g.valor += p.cantidad * p.precio;
    }
  });

  const buscadosPend = (DATOS.buscados || []).filter(b => b.estado !== 'Surtido').length;
  let html = '';
  if (buscadosPend > 0) {
    html += `<div class="tarjeta-lista destacada-buscados" onclick="abrirVistaBuscados()">
      <div><span class="nombre">🔥 Lo más solicitado</span><span class="sub">${buscadosPend} pendientes por surtir</span></div>
      <span class="icono">📌</span>
    </div>`;
  }

  const cats = Array.from(mapa.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  html += cats.map(([cat, info]) => `
    <div class="tarjeta-lista" onclick="abrirCategoria('${escHtml(cat).replace(/'/g, "\\'")}')">
      <div><span class="nombre">${escHtml(cat)}</span><span class="sub">${info.conStock}/${info.total} en stock · ${fmtL(info.valor)}</span></div>
      <span class="icono">📁</span>
    </div>
  `).join('');

  grid.innerHTML = html || '<p style="opacity:0.6;">No hay productos registrados todavía. Usa el botón "+ Producto".</p>';
}

function abrirCategoria(cat, pestana) {
  categoriaActiva = cat;
  pestanaActivaCat = pestana || null;
  document.getElementById('vistaCarpetas').style.display = 'none';
  document.getElementById('vistaDetalleCategoria').style.display = 'block';
  renderDetalleCategoria();
}

function volverACategorias() {
  categoriaActiva = null;
  pestanaActivaCat = null;
  productoResaltadoId = null;
  renderCategoriasCatalogo();
}

function renderDetalleCategoria() {
  document.getElementById('tituloCategoriaActiva').textContent = categoriaActiva;
  const lista = (DATOS.productos || []).filter(p => (p.categoria || 'General') === categoriaActiva);
  const ventaPot = lista.reduce((a, p) => a + (p.cantidad > 0 ? p.cantidad * p.precio : 0), 0);
  document.getElementById('resumenCategoriaActiva').innerHTML = `<span class="badge-metodo badge-efectivo">Venta potencial: ${fmtL(ventaPot)}</span>`;

  const pestanas = [...new Set(lista.map(p => p.pestana || 'General'))];
  if (!pestanaActivaCat || !pestanas.includes(pestanaActivaCat)) pestanaActivaCat = pestanas[0] || 'General';

  document.getElementById('contenedorPestanas').innerHTML = pestanas.map(pe => `
    <button type="button" class="pestana ${pe === pestanaActivaCat ? 'activa' : ''}" onclick="pestanaActivaCat='${escHtml(pe).replace(/'/g, "\\'")}'; renderDetalleCategoria();">${escHtml(pe)}</button>
  `).join('');

  const visibles = lista.filter(p => (p.pestana || 'General') === pestanaActivaCat);
  const cont = document.getElementById('contenedorTablasCategoria');
  cont.innerHTML = `<div class="grid-productos-cat">${visibles.map(p => `
    <div id="prod_card_${p.fila}" class="prod-card ${p.cantidad <= 0 ? 'agotado' : ''} ${productoResaltadoId === p.fila ? 'resaltado-verde' : ''}">
      <div class="acciones-edit-prod-card">
        <button type="button" class="btn-guardar-prod-card" onclick="guardarCardProd(${p.fila})">Guardar</button>
        <button type="button" class="btn-cancelar-prod-card" onclick="cancelarCardProd(${p.fila})">✕</button>
      </div>
      <div class="prod-card-top">
        <div class="prod-card-nombre">${escHtml(p.nombre)}</div>
        <button type="button" class="btn-edit-prod-card" onclick="abrirModalEditarProducto(${p.fila})">✏️</button>
      </div>
      <div class="prod-costo-tag">
        <span class="badge-stock">Stock: ${p.cantidad}</span>
        ${p.margenPct !== null ? `<span class="${p.margenPct < 15 ? 'margen-bajo' : 'margen-ok'}">Margen: ${p.margenPct}%</span>` : ''}
      </div>
      <div class="prod-card-inputs">
        <div class="mini-campo"><span>Precio (L)</span><input type="number" class="input-celda precio-txt" id="pc_pre_${p.fila}" value="${p.precio}" onfocus="marcarEditandoProd(${p.fila})"></div>
        <div class="mini-campo"><span>Stock</span><input type="number" class="input-celda" id="pc_stk_${p.fila}" value="${p.cantidad}" onfocus="marcarEditandoProd(${p.fila})"></div>
      </div>
    </div>
  `).join('')}</div>`;
}

function marcarEditandoProd(filaId) {
  filaEditandoProd = filaId;
  document.getElementById(`prod_card_${filaId}`)?.classList.add('editando');
}

function cancelarCardProd(filaId) {
  filaEditandoProd = null;
  renderDetalleCategoria();
}

function guardarCardProd(filaId) {
  const pre = Math.round(Number(document.getElementById(`pc_pre_${filaId}`).value) || 0);
  const stk = Math.max(0, Number(document.getElementById(`pc_stk_${filaId}`).value) || 0);
  filaEditandoProd = null;
  google.script.run
    .withSuccessHandler(data => { aplicarDatos(data); mostrarToast('✅ Producto actualizado', 'ok'); })
    .withFailureHandler(err => mostrarToast('Error: ' + err, 'err'))
    .actualizarProducto(filaId, pre, stk);
}

function abrirVistaBuscados() {
  document.getElementById('vistaCarpetas').style.display = 'none';
  document.getElementById('vistaDetalleCategoria').style.display = 'block';
  document.getElementById('tituloCategoriaActiva').textContent = '🔥 Lo más solicitado';
  document.getElementById('resumenCategoriaActiva').innerHTML = '';
  document.getElementById('contenedorPestanas').innerHTML = '';
  const items = DATOS.buscados || [];
  document.getElementById('contenedorTablasCategoria').innerHTML = `<div class="card"><div class="table-wrap"><table>
    <thead><tr><th>Producto</th><th>Veces</th><th>Última vez</th><th>Estado</th><th></th></tr></thead>
    <tbody>${items.map(b => `<tr>
      <td><strong>${escHtml(b.producto)}</strong></td><td>${b.veces}</td><td>${escHtml(b.ultimaFecha)}</td>
      <td>${escHtml(b.estado)}</td>
      <td><button type="button" class="btn btn-exito btn-sm" onclick="marcarSurtidoUI(${b.fila})">✓</button>
          <button type="button" class="btn btn-peligro btn-sm" onclick="eliminarBuscadoUI(${b.fila})">✕</button></td>
    </tr>`).join('') || '<tr><td colspan="5" style="text-align:center;">Sin registros.</td></tr>'}</tbody>
  </table></div></div>`;
}

function marcarSurtidoUI(id) {
  google.script.run.withSuccessHandler(data => { aplicarDatos(data); abrirVistaBuscados(); }).marcarBuscadoSurtido(id);
}
function eliminarBuscadoUI(id) {
  google.script.run.withSuccessHandler(data => { aplicarDatos(data); abrirVistaBuscados(); }).eliminarBuscado(id);
}

/* ==================== MODALES PRODUCTO ==================== */
function actualizarDatalistsModal() {
  const cats = [...new Set((DATOS.productos || []).map(p => p.categoria))];
  const pes = [...new Set((DATOS.productos || []).map(p => p.pestana))];
  const tabs = [...new Set((DATOS.productos || []).map(p => p.tabla))];
  document.getElementById('dl-categorias').innerHTML = cats.map(c => `<option value="${escHtml(c)}">`).join('');
  document.getElementById('dl-pestanas').innerHTML = pes.map(c => `<option value="${escHtml(c)}">`).join('');
  document.getElementById('dl-tablas').innerHTML = tabs.map(c => `<option value="${escHtml(c)}">`).join('');
}

function abrirModalNuevoProducto() {
  actualizarDatalistsModal();
  document.getElementById('npCat').value = categoriaActiva || '';
  document.getElementById('npPes').value = pestanaActivaCat || 'General';
  document.getElementById('npTab').value = 'General';
  document.getElementById('npNom').value = '';
  document.getElementById('npPre').value = '';
  document.getElementById('npCant').value = 1;
  document.getElementById('modalNuevoProducto').classList.add('abierto');
}
function cerrarModalNuevoProducto() { document.getElementById('modalNuevoProducto').classList.remove('abierto'); }

function crearProducto() {
  const cat = document.getElementById('npCat').value.trim() || 'General';
  const pes = document.getElementById('npPes').value.trim() || 'General';
  const tab = document.getElementById('npTab').value.trim() || 'General';
  const nom = document.getElementById('npNom').value.trim();
  const pre = Math.round(Number(document.getElementById('npPre').value) || 0);
  const cant = Math.max(0, Number(document.getElementById('npCant').value) || 0);
  if (!nom) { mostrarToast('Escribe el nombre del producto', 'warn'); return; }

  google.script.run
    .withSuccessHandler(data => { cerrarModalNuevoProducto(); aplicarDatos(data); mostrarToast('✅ Producto creado', 'ok'); })
    .withFailureHandler(err => mostrarToast('Error: ' + err, 'err'))
    .agregarProducto(cat, pes, tab, nom, pre, cant);
}

function abrirModalEditarProducto(filaId) {
  const p = (DATOS.productos || []).find(x => x.fila === filaId);
  if (!p) return;
  actualizarDatalistsModal();
  document.getElementById('epFila').value = p.fila;
  document.getElementById('epCat').value = p.categoria;
  document.getElementById('epPes').value = p.pestana;
  document.getElementById('epTab').value = p.tabla;
  document.getElementById('epNom').value = p.nombre;
  document.getElementById('epPre').value = p.precio;
  document.getElementById('epCant').value = p.cantidad;
  document.getElementById('modalEditarProducto').classList.add('abierto');
}
function cerrarModalEditarProducto() { document.getElementById('modalEditarProducto').classList.remove('abierto'); }

function guardarEdicionProductoModal() {
  const id = Number(document.getElementById('epFila').value);
  const cat = document.getElementById('epCat').value.trim() || 'General';
  const pes = document.getElementById('epPes').value.trim() || 'General';
  const tab = document.getElementById('epTab').value.trim() || 'General';
  const nom = document.getElementById('epNom').value.trim();
  const pre = Math.round(Number(document.getElementById('epPre').value) || 0);
  const cant = Math.max(0, Number(document.getElementById('epCant').value) || 0);
  google.script.run
    .withSuccessHandler(data => { cerrarModalEditarProducto(); aplicarDatos(data); mostrarToast('✅ Cambios guardados', 'ok'); })
    .withFailureHandler(err => mostrarToast('Error: ' + err, 'err'))
    .editarDetallesProducto(id, cat, pes, tab, nom, pre, cant);
}

function eliminarProductoDesdeModal() {
  const id = Number(document.getElementById('epFila').value);
  if (!confirm('¿Eliminar este producto del catálogo?')) return;
  google.script.run
    .withSuccessHandler(data => { cerrarModalEditarProducto(); aplicarDatos(data); mostrarToast('Producto eliminado', 'warn'); })
    .withFailureHandler(err => mostrarToast('Error: ' + err, 'err'))
    .eliminarProductoCatalogo(id);
}

/* ==================== PÁGINA 5: PROVEEDORES Y COMPRAS ==================== */
function cambiarSubVistaProv(vista) {
  document.getElementById('subProvCompra').style.display = vista === 'compra' ? 'block' : 'none';
  document.getElementById('subProvPedidos').style.display = vista === 'pedidos' ? 'block' : 'none';
  document.getElementById('subProvLista').style.display = vista === 'lista' ? 'block' : 'none';
  document.getElementById('tabProvCompra').classList.toggle('activa', vista === 'compra');
  document.getElementById('tabProvPedidos').classList.toggle('activa', vista === 'pedidos');
  document.getElementById('tabProvLista').classList.toggle('activa', vista === 'lista');
  if (vista === 'pedidos') renderPedidosGenerales();
  if (vista === 'lista') renderListaProveedores();
}

function renderSeccionProveedores() {
  const bar = document.getElementById('chipsProveedoresCompra');
  if (bar) {
    bar.innerHTML = (DATOS.proveedores || []).map(p =>
      `<button type="button" class="chip-prov" onclick="document.getElementById('inputProvCompra').value='${escHtml(p.nombre).replace(/'/g, "\\'")}'">${escHtml(p.nombre)}</button>`
    ).join('');
  }
  const sel = document.getElementById('filtroProvPedidos');
  if (sel) {
    const val = sel.value;
    sel.innerHTML = '<option value="">Todos los proveedores</option>' +
      (DATOS.proveedores || []).map(p => `<option value="${escHtml(p.nombre)}">${escHtml(p.nombre)}</option>`).join('');
    sel.value = val;
  }
  renderAlertasStock();
  renderPedidosGenerales();
  renderListaProveedores();
}

function alEscribirProdCompra() {
  const q = document.getElementById('busquedaProdCompra').value;
  document.getElementById('clearProdCompra')?.classList.toggle('visible', q.length > 0);
  prodCompraSel = null;
  filtrarSugerenciasCompra();
}
function limpiarProdCompra() {
  document.getElementById('busquedaProdCompra').value = '';
  document.getElementById('clearProdCompra')?.classList.remove('visible');
  document.getElementById('sugerenciasCompra')?.classList.remove('visible');
  prodCompraSel = null;
}
function filtrarSugerenciasCompra() {
  const cont = document.getElementById('sugerenciasCompra');
  const q = normTxtLocal(document.getElementById('busquedaProdCompra').value);
  if (!cont) return;
  if (!q) { cont.classList.remove('visible'); return; }
  const matches = (DATOS.productos || []).filter(p => normTxtLocal(p.nombre).includes(q)).slice(0, 10);
  cont.innerHTML = matches.map(p => `<div class="resultado-item" onclick="selProdCompra(${p.fila})">
    <div><div class="resultado-nombre">${escHtml(p.nombre)}</div><div class="resultado-meta">Stock: ${p.cantidad} · Venta: ${fmtL(p.precio)}</div></div>
  </div>`).join('');
  cont.classList.toggle('visible', matches.length > 0);
}
function selProdCompra(filaId) {
  const p = (DATOS.productos || []).find(x => x.fila === filaId);
  if (!p) return;
  prodCompraSel = p;
  document.getElementById('busquedaProdCompra').value = p.nombre;
  document.getElementById('sugerenciasCompra')?.classList.remove('visible');
}

function agregarItemCompra() {
  const nom = document.getElementById('busquedaProdCompra').value.trim();
  const cant = Math.max(1, Number(document.getElementById('cantCompra').value) || 1);
  const costo = Number(document.getElementById('costoTotalCompra').value) || 0;
  if (!nom || costo <= 0) { mostrarToast('Ingresa producto y costo total', 'warn'); return; }
  const pv = prodCompraSel ? prodCompraSel.precio : 0;
  const cu = costo / cant;
  const margen = pv > 0 ? Math.round(((pv - cu) / pv) * 100) : null;
  carritoCompra.push({ fila: prodCompraSel ? prodCompraSel.fila : null, nombre: nom, cantidad: cant, costoTotal: costo, precioVenta: pv, margen });
  limpiarProdCompra();
  document.getElementById('costoTotalCompra').value = '';
  renderCarritoCompra();
}

function renderCarritoCompra() {
  const tb = document.getElementById('tablaCarritoCompra');
  if (!carritoCompra.length) {
    tb.innerHTML = '<tr><td colspan="6" style="text-align:center; opacity:0.6;">Agrega productos para armar la compra.</td></tr>';
  } else {
    tb.innerHTML = carritoCompra.map((it, i) => `<tr>
      <td><strong>${escHtml(it.nombre)}</strong></td><td>${it.cantidad}</td>
      <td>${fmtL(it.costoTotal / it.cantidad)}</td><td><strong>${fmtL(it.costoTotal)}</strong></td>
      <td>${it.margen !== null ? it.margen + '%' : '-'}</td>
      <td><button type="button" class="btn btn-peligro btn-sm" onclick="carritoCompra.splice(${i},1); renderCarritoCompra();">✕</button></td>
    </tr>`).join('');
  }
  recalcularTotalCompraUI();
}

function recalcularTotalCompraUI() {
  const sub = carritoCompra.reduce((a, it) => a + it.costoTotal, 0);
  const trans = Math.max(0, Number(document.getElementById('transporteCompra').value) || 0);
  document.getElementById('totalCarritoCompra').textContent = fmtL(sub + trans);
}

function guardarCompraDetallada() {
  if (!carritoCompra.length) { mostrarToast('Agrega al menos un producto', 'warn'); return; }
  const prov = document.getElementById('inputProvCompra').value.trim() || 'General';
  const sumar = document.getElementById('checkSumarInventario').value === 'SI';
  const trans = Math.max(0, Number(document.getElementById('transporteCompra').value) || 0);
  google.script.run
    .withSuccessHandler(data => {
      carritoCompra = [];
      document.getElementById('transporteCompra').value = 0;
      renderCarritoCompra();
      aplicarDatos(data);
      mostrarToast('✅ Compra guardada', 'ok');
    })
    .withFailureHandler(err => mostrarToast('Error: ' + err, 'err'))
    .registrarCompraDetallada(prov, carritoCompra, sumar, trans);
}

function toggleAcordeonAlertasStock() {
  document.getElementById('cuerpoAcordeonAlertas').classList.toggle('abierto');
}
function renderAlertasStock() {
  const bajos = (DATOS.productos || []).filter(p => p.cantidad <= 2);
  document.getElementById('badgeContadorAlertas').textContent = `(${bajos.length})`;
  document.getElementById('tablaAlertasStock').innerHTML = bajos.map(p => `<tr>
    <td><strong>${escHtml(p.nombre)}</strong></td><td>${escHtml(p.categoria)}</td>
    <td style="color:var(--peligro); font-weight:700;">${p.cantidad}</td><td></td>
  </tr>`).join('') || '<tr><td colspan="4" style="text-align:center;">Todo con buen stock.</td></tr>';
}

function cambiarModoPedidos(m) {
  modoPedidos = m;
  ['dia', 'semana', 'mes', 'todos'].forEach(k => {
    document.getElementById('tabPed' + k.charAt(0).toUpperCase() + k.slice(1)).classList.toggle('activa', k === m);
  });
  document.getElementById('wrapPedDia').style.display = m === 'dia' ? 'flex' : 'none';
  renderPedidosGenerales();
}

function renderPedidosGenerales() {
  const tb = document.getElementById('tablaPedidosGenerales');
  if (!tb) return;
  const provF = document.getElementById('filtroProvPedidos').value;
  let lista = DATOS.compras || [];
  if (provF) lista = lista.filter(c => c.proveedor === provF);
  if (modoPedidos === 'dia') {
    const f = document.getElementById('inputPedDia').value || DATOS.hoyIso;
    lista = lista.filter(c => c.fechaIso === f);
  }
  const tot = lista.reduce((a, c) => a + c.costoTotal + (c.transporte || 0), 0);
  document.getElementById('totalPedidosFiltrados').textContent = fmtL(tot);
  document.getElementById('cantPedidosFiltrados').textContent = `${lista.length} compras`;
  tb.innerHTML = lista.map(c => `<tr>
    <td>${escHtml(c.fechaLatam)}<br><small>${escHtml(c.hora)}</small></td>
    <td>${escHtml(c.proveedor)}</td>
    <td>${c.cantidad}x ${escHtml(c.producto)}</td>
    <td><strong>${fmtL(c.costoTotal + (c.transporte || 0))}</strong></td>
    <td><button type="button" class="btn btn-peligro btn-sm" onclick="eliminarCompraCaja(${c.fila})">🗑️</button></td>
  </tr>`).join('') || '<tr><td colspan="5" style="text-align:center;">Sin compras.</td></tr>';
}

function toggleAcordeonNuevoProv() { document.getElementById('cuerpoAcordeonNuevoProv').classList.toggle('abierto'); }
function crearProveedor() {
  const nom = document.getElementById('provNombre').value.trim();
  const tel = document.getElementById('provTel').value.trim();
  const dias = document.getElementById('provDias').value.trim();
  if (!nom) return;
  google.script.run
    .withSuccessHandler(data => { aplicarDatos(data); mostrarToast('✅ Proveedor guardado', 'ok'); })
    .guardarProveedor(nom, tel, dias, '');
}
function renderListaProveedores() {
  const grid = document.getElementById('gridProveedores');
  if (!grid) return;
  const provs = DATOS.proveedores || [];
  document.getElementById('contadorProveedoresLabel').textContent = `${provs.length} registrados`;
  grid.innerHTML = provs.map(p => `<div class="tarjeta-lista">
    <div><span class="nombre">${escHtml(p.nombre)}</span><span class="sub">${escHtml(p.telefono || 'Sin tel')} · ${escHtml(p.dias || 'Sin días')}</span></div>
    <span class="icono">🚚</span>
  </div>`).join('') || '<p style="opacity:0.6;">Sin proveedores registrados.</p>';
}
function cerrarDetalleProveedor() { document.getElementById('detalleProveedorCard').style.display = 'none'; }

/* ==================== PÁGINA 6: GANANCIA Y MÉTRICAS ==================== */
function cambiarPeriodoEstadisticas(p) {
  periodoStats = p;
  ['hoy', 'semana', 'mes', 'todo'].forEach(k => {
    document.getElementById('tabStat' + k.charAt(0).toUpperCase() + k.slice(1)).classList.toggle('activa', k === p);
  });
  renderEstadisticas();
}

function renderEstadisticas() {
  let ventas = DATOS.todasLasVentas || [];
  let compras = DATOS.compras || [];
  if (periodoStats === 'hoy') {
    ventas = ventas.filter(v => v.fechaIso === DATOS.hoyIso);
    compras = compras.filter(c => c.fechaIso === DATOS.hoyIso);
  } else if (periodoStats === 'mes') {
    const mes = (DATOS.hoyIso || '').slice(0, 7);
    ventas = ventas.filter(v => String(v.fechaIso).startsWith(mes));
    compras = compras.filter(c => String(c.fechaIso).startsWith(mes));
  } else if (periodoStats === 'semana') {
    const lim = new Date(); lim.setDate(lim.getDate() - 7);
    const limIso = lim.toISOString().slice(0, 10);
    ventas = ventas.filter(v => v.fechaIso >= limIso);
    compras = compras.filter(c => c.fechaIso >= limIso);
  }

  const mapaProd = new Map((DATOS.productos || []).map(p => [normTxtLocal(p.nombre), p]));
  let totVentas = 0, totCosto = 0;
  const topMap = new Map(), catMap = new Map();

  ventas.forEach(v => {
    totVentas += v.subtotal;
    const pInfo = mapaProd.get(normTxtLocal(v.producto));
    const costo = (pInfo && pInfo.ultimoCosto ? pInfo.ultimoCosto : v.precio * 0.75) * v.cantidad;
    totCosto += costo;
    const gan = v.subtotal - costo;
    const tm = topMap.get(v.producto) || { uds: 0, venta: 0, gan: 0 };
    tm.uds += v.cantidad; tm.venta += v.subtotal; tm.gan += gan;
    topMap.set(v.producto, tm);

    const cm = catMap.get(v.categoria) || { uds: 0, total: 0 };
    cm.uds += v.cantidad; cm.total += v.subtotal;
    catMap.set(v.categoria, cm);
  });

  const totCompras = compras.reduce((a, c) => a + c.costoTotal + (c.transporte || 0), 0);
  const ganNeta = totVentas - totCosto;
  const margen = totVentas > 0 ? Math.round((ganNeta / totVentas) * 100) : 0;

  document.getElementById('statVentasTot').textContent = fmtL(totVentas);
  document.getElementById('statCantVentas').textContent = `${ventas.length} ítems`;
  document.getElementById('statCostoMerc').textContent = fmtL(totCosto);
  document.getElementById('statGananciaNeta').textContent = fmtL(ganNeta);
  document.getElementById('statMargenProm').textContent = `Margen: ${margen}%`;
  document.getElementById('statComprasTot').textContent = fmtL(totCompras);
  document.getElementById('statFlujoNeto').textContent = `Flujo: ${fmtL(totVentas - totCompras)}`;

  const topArr = Array.from(topMap.entries()).sort((a, b) => b[1].venta - a[1].venta).slice(0, 8);
  document.getElementById('tablaTopProductos').innerHTML = topArr.map(([n, d]) => `<tr>
    <td><strong>${escHtml(n)}</strong></td><td>${d.uds}</td><td>${fmtL(d.venta)}</td><td style="color:var(--exito);">${fmtL(d.gan)}</td>
  </tr>`).join('') || '<tr><td colspan="4" style="text-align:center;">Sin datos.</td></tr>';

  const catArr = Array.from(catMap.entries()).sort((a, b) => b[1].total - a[1].total);
  document.getElementById('tablaVentasCategoria').innerHTML = catArr.map(([n, d]) => `<tr>
    <td><strong>${escHtml(n)}</strong></td><td>${d.uds}</td><td>${fmtL(d.total)}</td>
  </tr>`).join('') || '<tr><td colspan="3" style="text-align:center;">Sin datos.</td></tr>';
}