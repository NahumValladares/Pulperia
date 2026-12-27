/* ==========================================================================
   CATÁLOGO DE PRODUCTOS, PROVEEDORES, COMPRAS, GASTOS (LISTA), MERMA,
   BUSCADOS Y ESTADÍSTICAS
   ========================================================================== */
let categoriaActiva = null;
let pestanaActiva = null;
let subVistaProv = 'compra';
let modoPedidos = 'dia';
let periodoEstadisticas = 'hoy';
let carritoCompra = [];
let productoSeleccionadoCompra = null;
let costoEditadoManualCompra = false;
let proveedorDetalleActivo = null;
let productoResaltadoFila = null;
let editCompraOriginal = [];
let editCompraItems = [];

let carritoGastos = [];
let prodSeleccionadoMerma = null;

function iconoPorCategoria(cat) {
  const c = normTxtLocal(cat || '');
  if (c.includes('refresco')) return '🥤';
  if (c.includes('lacteo')) return '🥛';
  if (c.includes('refri')) return '🧊';
  if (c.includes('pan') || c.includes('galleta')) return '🍞';
  if (c.includes('churro')) return '🍟';
  if (c.includes('dulce')) return '🍬';
  if (c.includes('pasta') || c.includes('salsa')) return '🍝';
  if (c.includes('pastilla')) return '💊';
  if (c.includes('limpieza') || c.includes('higiene')) return '🧴';
  if (c.includes('material')) return '✏️';
  if (c.includes('especia')) return '🌿';
  if (c.includes('estante')) return '🗄️';
  if (c.includes('nuevo')) return '📦';
  return '📦';
}

/* ==================== ENTREGAS DEL DÍA (CHECKBOX + PUNTITO VERDE) ==================== */
function _claveEntregasHoy() {
  const hoy = (typeof DATOS !== 'undefined' && DATOS.hoyIso) ? DATOS.hoyIso : new Date().toISOString().slice(0, 10);
  return `pulperia_entregas_${hoy}`;
}

function obtenerEntregasRealizadasHoy() {
  try {
    const raw = localStorage.getItem(_claveEntregasHoy());
    const arr = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(arr) ? arr.map(normTxtLocal) : []);
  } catch (e) {
    return new Set();
  }
}

function guardarEntregasRealizadasHoy(setEntregas) {
  try {
    localStorage.setItem(_claveEntregasHoy(), JSON.stringify(Array.from(setEntregas)));
  } catch (e) {}
}

function proveedorVisitaHoy(prov) {
  if (!prov || !prov.dias) return false;
  const diasStr = normTxtLocal(prov.dias);
  const diasSemana = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];
  const hoyNom = diasSemana[new Date().getDay()];
  return diasStr.includes(hoyNom);
}

function actualizarBadgeProvHoyNav() {
  const badge = document.getElementById('badgeProvHoyNav');
  if (!badge) return;
  const provs = (typeof DATOS !== 'undefined' && DATOS.proveedores) ? DATOS.proveedores : [];
  const hechas = obtenerEntregasRealizadasHoy();
  const pendientes = provs.filter(p => proveedorVisitaHoy(p) && !hechas.has(normTxtLocal(p.nombre))).length;

  badge.textContent = pendientes > 99 ? '99+' : String(pendientes);
  badge.classList.toggle('visible', pendientes > 0);
}

function toggleEntregaRealizadaUI() {
  if (!proveedorDetalleActivo) return;
  const chk = document.getElementById('chkEntregaRealizada');
  const hechas = obtenerEntregasRealizadasHoy();
  const key = normTxtLocal(proveedorDetalleActivo);

  if (chk && chk.checked) {
    hechas.add(key);
    mostrarToast(`✅ Entrega de ${proveedorDetalleActivo} marcada como realizada`, 'ok');
  } else {
    hechas.delete(key);
  }
  guardarEntregasRealizadasHoy(hechas);
  actualizarBadgeProvHoyNav();
}

function obtenerMapaCostosUnitarios() {
  const mapa = new Map();
  (DATOS.compras || []).forEach(c => {
    const k = normTxtLocal(c.producto);
    if (!k || !c.cantidad) return;
    const cu = Number(c.costoUnitario) || (Number(c.costoTotal) / Number(c.cantidad));
    if (cu > 0) mapa.set(k, cu);
  });
  return mapa;
}

function obtenerMapaRotacion30Dias() {
  const lim = new Date();
  lim.setDate(lim.getDate() - 30);
  const limIso = lim.toISOString().slice(0, 10);
  const mapa = new Map();
  (DATOS.todasLasVentas || []).forEach(v => {
    if (v.fechaIso < limIso) return;
    if (String(v.metodo || '').toLowerCase().includes('merma')) return;
    const k = normTxtLocal(v.producto);
    mapa.set(k, (mapa.get(k) || 0) + (Number(v.cantidad) || 0));
  });
  return mapa;
}

function badgeRotacionHtml(uds) {
  if (uds >= 15) return `<span class="badge-rotacion" style="color:var(--exito);">🟢 Alta (${uds})</span>`;
  if (uds >= 5) return `<span class="badge-rotacion" style="color:var(--alerta);">🟡 Media (${uds})</span>`;
  if (uds >= 1) return `<span class="badge-rotacion" style="color:var(--texto-sec);">⚪ Baja (${uds})</span>`;
  return `<span class="badge-rotacion" style="color:var(--peligro);">🔴 0 en 30d</span>`;
}

/* ==================== PÁGINA 3: BUSCADOR Y CATÁLOGO ==================== */
function alEscribirBusquedaCatalogo() {
  const val = document.getElementById('busquedaCatalogo')?.value || '';
  document.getElementById('clearBusquedaCatalogo')?.classList.toggle('visible', val.length > 0);
  filtrarSugerenciasCatalogo();
}

function limpiarBusquedaCatalogo() {
  const inp = document.getElementById('busquedaCatalogo');
  if (!inp) return;
  inp.value = '';
  document.getElementById('clearBusquedaCatalogo')?.classList.remove('visible');
  document.getElementById('sugerenciasCatalogo')?.classList.remove('visible');
  productoResaltadoFila = null;
  document.querySelectorAll('.prod-card.resaltado-verde').forEach(el => el.classList.remove('resaltado-verde'));
  inp.focus();
}

function filtrarSugerenciasCatalogo() {
  const cont = document.getElementById('sugerenciasCatalogo');
  const inp = document.getElementById('busquedaCatalogo');
  if (!cont || !inp) return;
  const q = inp.value.trim();
  if (!q) { cont.classList.remove('visible'); cont.innerHTML = ''; return; }

  const matches = (DATOS.productos || [])
    .filter(p => coincideBusqueda(`${p.nombre} ${p.categoria} ${p.pestana} ${p.tabla}`, q))
    .slice(0, 14);

  if (!matches.length) {
    cont.innerHTML = `<div class="resultado-item"><div class="resultado-meta">Sin coincidencias para "${escHtml(q)}".</div></div>`;
    cont.classList.add('visible');
    return;
  }

  cont.innerHTML = matches.map(p => `
    <div class="resultado-item" onclick="irAProductoEnCatalogo(${p.fila})">
      <div>
        <div class="resultado-nombre">${escHtml(p.nombre)}</div>
        <div class="resultado-meta">${escHtml(p.categoria)} · ${escHtml(p.pestana || 'General')} · Stock: ${p.cantidad}</div>
      </div>
      <div class="resultado-precio">${fmtL(p.precio)}</div>
    </div>
  `).join('');
  cont.classList.add('visible');
}

function irAProductoEnCatalogo(filaId) {
  const prod = (DATOS.productos || []).find(p => p.fila === filaId);
  if (!prod) return;
  document.getElementById('sugerenciasCatalogo')?.classList.remove('visible');
  productoResaltadoFila = filaId;
  categoriaActiva = prod.categoria || 'Sin categoría';
  pestanaActiva = prod.pestana || 'General';
  renderDetalleCategoria();
  setTimeout(() => {
    const card = document.getElementById(`prod_card_${filaId}`);
    if (card) {
      card.scrollIntoView({ behavior: 'smooth', block: 'center' });
      card.classList.add('resaltado-verde');
    }
  }, 80);
}

function renderCategoriasCatalogo() {
  const grid = document.getElementById('gridCategorias');
  const vistaCarpetas = document.getElementById('vistaCarpetas');
  const vistaDetalle = document.getElementById('vistaDetalleCategoria');
  if (!grid || !vistaCarpetas || !vistaDetalle) return;

  if (categoriaActiva) {
    renderDetalleCategoria();
    return;
  }

  vistaCarpetas.style.display = 'block';
  vistaDetalle.style.display = 'none';

  const mapaCat = new Map();
  (DATOS.productos || []).forEach(p => {
    const cat = p.categoria || 'Sin categoría';
    if (!mapaCat.has(cat)) mapaCat.set(cat, { nombre: cat, total: 0, conStock: 0, valor: 0 });
    const g = mapaCat.get(cat);
    g.total++;
    if (Number(p.cantidad) > 0) g.conStock++;
    g.valor += Math.max(0, Number(p.cantidad) || 0) * (Number(p.precio) || 0);
  });

  const enStockList = (DATOS.productos || []).filter(p => Number(p.cantidad) > 0);
  const ventaPotTotal = enStockList.reduce((acc, p) => acc + (Number(p.cantidad) * (Number(p.precio) || 0)), 0);
  const htmlInventarioHoy = `
    <div class="tarjeta-lista destacada" onclick="abrirCategoriaEspecial('__INV_HOY__')">
      <div style="display:flex; align-items:center; gap:12px;">
        <span class="icono">✅</span>
        <div>
          <span class="nombre">Inventario hoy</span>
          <span class="sub">${enStockList.length} con stock · Venta pot.: ${fmtL(ventaPotTotal)}</span>
        </div>
      </div>
      <span style="font-weight:800; color:var(--exito);">Ver →</span>
    </div>`;

  const buscadosCount = (DATOS.buscados || []).length;
  const htmlBuscados = buscadosCount > 0 ? `
    <div class="tarjeta-lista destacada-buscados" onclick="abrirCategoriaEspecial('__BUSCADOS__')">
      <div style="display:flex; align-items:center; gap:12px;">
        <span class="icono">📌</span>
        <div>
          <span class="nombre">Lo más solicitado</span>
          <span class="sub">${buscadosCount} ${buscadosCount === 1 ? 'producto pedido' : 'productos pedidos'}</span>
        </div>
      </div>
      <span style="font-weight:800; color:var(--alerta);">Ver →</span>
    </div>` : '';

  const htmlCats = Array.from(mapaCat.values())
    .sort((a, b) => a.nombre.localeCompare(b.nombre))
    .map(c => `
      <div class="tarjeta-lista" onclick="abrirCategoria('${escHtml(c.nombre).replace(/'/g, "\\'")}')">
        <div style="display:flex; align-items:center; gap:12px; min-width:0;">
          <span class="icono">${iconoPorCategoria(c.nombre)}</span>
          <div style="min-width:0;">
            <span class="nombre">${escHtml(c.nombre)}</span>
            <span class="sub">${c.conStock}/${c.total} con stock · Venta pot.: ${fmtL(c.valor)}</span>
          </div>
        </div>
        <span style="opacity:0.55; font-weight:700;">→</span>
      </div>
    `).join('');

  grid.innerHTML = htmlInventarioHoy + htmlBuscados + (htmlCats || '<p style="opacity:0.7;">No hay productos registrados todavía.</p>');
}

function abrirCategoria(nombreCat) {
  categoriaActiva = nombreCat;
  pestanaActiva = null;
  productoResaltadoFila = null;
  renderDetalleCategoria();
}

function abrirCategoriaEspecial(clave) {
  categoriaActiva = clave;
  pestanaActiva = null;
  renderDetalleCategoria();
}

function volverACategorias() {
  categoriaActiva = null;
  pestanaActiva = null;
  productoResaltadoFila = null;
  filaEditandoProd = null;
  renderCategoriasCatalogo();
}

function renderDetalleCategoria() {
  const vistaCarpetas = document.getElementById('vistaCarpetas');
  const vistaDetalle = document.getElementById('vistaDetalleCategoria');
  const titulo = document.getElementById('tituloCategoriaActiva');
  const resumen = document.getElementById('resumenCategoriaActiva');
  const contPest = document.getElementById('contenedorPestanas');
  const contTab = document.getElementById('contenedorTablasCategoria');
  if (!vistaCarpetas || !vistaDetalle) return;

  vistaCarpetas.style.display = 'none';
  vistaDetalle.style.display = 'block';

  if (categoriaActiva === '__INV_HOY__') {
    titulo.textContent = '✅ Inventario hoy (Con Stock)';
    contPest.innerHTML = '';
    const conStock = (DATOS.productos || []).filter(p => Number(p.cantidad) > 0);
    const totalPot = conStock.reduce((acc, p) => acc + (Number(p.cantidad) * (Number(p.precio) || 0)), 0);
    resumen.innerHTML = `<div style="font-size:0.86rem; color:var(--texto-sec);">
      ${conStock.length} productos disponibles · Venta potencial total: <strong style="color:var(--exito);">${fmtL(totalPot)}</strong>
    </div>`;

    if (!conStock.length) {
      contTab.innerHTML = '<div class="card"><p style="opacity:0.7; margin:0;">No hay productos con stock mayor a 0.</p></div>';
      return;
    }

    const mapaPorCat = new Map();
    conStock.forEach(p => {
      const c = p.categoria || 'Sin categoría';
      if (!mapaPorCat.has(c)) mapaPorCat.set(c, []);
      mapaPorCat.get(c).push(p);
    });

    contTab.innerHTML = Array.from(mapaPorCat.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([cat, items], idx) => {
        const potCat = items.reduce((acc, p) => acc + (Number(p.cantidad) * (Number(p.precio) || 0)), 0);
        const idCuerpo = `ac_inv_hoy_${idx}`;
        const idIco = `ico_inv_hoy_${idx}`;
        return `
          <div class="acordeon-inv-cat">
            <div class="acordeon-inv-header" onclick="document.getElementById('${idCuerpo}').classList.toggle('abierto'); const ic=document.getElementById('${idIco}'); ic.textContent = ic.textContent==='▾'?'▴':'▾';">
              <span>${iconoPorCategoria(cat)} ${escHtml(cat)} (${items.length})</span>
              <span style="display:flex; align-items:center; gap:8px;">
                <span class="acordeon-inv-meta">${fmtL(potCat)}</span>
                <span id="${idIco}">▾</span>
              </span>
            </div>
            <div id="${idCuerpo}" class="acordeon-inv-body">
              <div class="table-wrap">
                <table>
                  <thead><tr><th>Producto</th><th>Stock</th><th>Precio</th><th>Venta pot.</th></tr></thead>
                  <tbody>
                    ${items.sort((a, b) => a.nombre.localeCompare(b.nombre)).map(p => `
                      <tr>
                        <td><strong>${escHtml(p.nombre)}</strong></td>
                        <td><span class="badge-stock">${p.cantidad} u</span></td>
                        <td>${fmtL(p.precio)}</td>
                        <td style="color:var(--exito); font-weight:700;">${fmtL(Number(p.cantidad) * Number(p.precio))}</td>
                      </tr>
                    `).join('')}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        `;
      }).join('');
    return;
  }

  if (categoriaActiva === '__BUSCADOS__') {
    titulo.textContent = '📌 Lo más solicitado (Sin Stock)';
    contPest.innerHTML = '';
    const lista = DATOS.buscados || [];
    resumen.innerHTML = `<span style="font-size:0.86rem; color:var(--texto-sec);">${lista.length} solicitudes registradas desde Ventas</span>`;
    if (!lista.length) {
      contTab.innerHTML = '<div class="card"><p style="opacity:0.7; margin:0;">No hay solicitudes pendientes.</p></div>';
      return;
    }
    contTab.innerHTML = `
      <div class="card">
        <div class="table-wrap">
          <table>
            <thead><tr><th>Producto</th><th>Veces pedido</th><th>Estado</th><th></th></tr></thead>
            <tbody>
              ${lista.map(b => `
                <tr>
                  <td><strong>${escHtml(b.producto || b.nombre)}</strong></td>
                  <td>${b.veces || b.cantidad || 1}</td>
                  <td>${b.enCatalogo ? '<span class="badge-metodo badge-fiado">Agotado</span>' : '<span class="badge-metodo badge-bac">Nuevo</span>'}</td>
                  <td><button type="button" class="btn btn-peligro btn-sm" onclick="eliminarBuscadoUI(${b.fila || b.id})">✕</button></td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>`;
    return;
  }

  const prodsCat = (DATOS.productos || []).filter(p => (p.categoria || 'Sin categoría') === categoriaActiva);
  titulo.textContent = `${iconoPorCategoria(categoriaActiva)} ${categoriaActiva}`;

  const ventaPotCat = prodsCat.reduce((acc, p) => acc + Math.max(0, Number(p.cantidad) || 0) * (Number(p.precio) || 0), 0);
  const conStockCat = prodsCat.filter(p => Number(p.cantidad) > 0).length;
  resumen.innerHTML = `<div style="font-size:0.86rem; color:var(--texto-sec);">
    ${conStockCat} de ${prodsCat.length} productos con stock · Venta potencial: <strong style="color:var(--exito);">${fmtL(ventaPotCat)}</strong>
  </div>`;

  const pestanas = [...new Set(prodsCat.map(p => p.pestana || 'General'))];
  if (!pestanaActiva || !pestanas.includes(pestanaActiva)) {
    pestanaActiva = pestanas[0] || 'General';
  }

  contPest.innerHTML = pestanas.length > 1
    ? pestanas.map(pes => `<button type="button" class="pestana ${pes === pestanaActiva ? 'activa' : ''}" onclick="cambiarPestanaCatalogo('${escHtml(pes).replace(/'/g, "\\'")}')">${escHtml(pes)}</button>`).join('')
    : '';

  const prodsPes = prodsCat.filter(p => (p.pestana || 'General') === pestanaActiva);
  const mapaTablas = new Map();
  prodsPes.forEach(p => {
    const t = p.tabla || 'General';
    if (!mapaTablas.has(t)) mapaTablas.set(t, []);
    mapaTablas.get(t).push(p);
  });

  const costosMap = obtenerMapaCostosUnitarios();
  const rotMap = obtenerMapaRotacion30Dias();
  const esAdmin = window.ROL_USUARIO !== 'usuario';

  contTab.innerHTML = Array.from(mapaTablas.entries()).map(([nomTabla, items]) => {
    const cardsHtml = items.sort((a, b) => a.nombre.localeCompare(b.nombre)).map(p => {
      const agotado = Number(p.cantidad) <= 0;
      const resaltado = p.fila === productoResaltadoFila;
      const k = normTxtLocal(p.nombre);
      const cu = costosMap.get(k) || 0;
      const uds30 = rotMap.get(k) || 0;
      const margen = (cu > 0 && p.precio > 0) ? Math.round(((p.precio - cu) / p.precio) * 100) : null;
      const margenHtml = margen !== null
        ? `<span class="${margen < 15 ? 'margen-bajo' : 'margen-ok'}">${margen}% mg</span>`
        : '';

      return `
        <div class="prod-card ${agotado ? 'agotado' : ''} ${resaltado ? 'resaltado-verde' : ''}" id="prod_card_${p.fila}">
          ${esAdmin ? `<div class="acciones-edit-prod-card">
            <button type="button" class="btn-guardar-prod-card" onclick="guardarEditInlineProd(${p.fila})">Guardar</button>
            <button type="button" class="btn-cancelar-prod-card" onclick="cancelarEditInlineProd(${p.fila}, ${p.precio}, ${p.cantidad})">✕</button>
          </div>` : ''}
          <div class="prod-card-top">
            <div class="prod-card-nombre">${escHtml(p.nombre)}</div>
            <div style="display:flex; align-items:center; gap:4px; flex-shrink:0;">
              <span class="badge-stock">${agotado ? 'Agotado' : `${p.cantidad} u`}</span>
              ${esAdmin ? `<button type="button" class="btn-edit-prod-card" title="Editar producto" onclick="abrirModalEditarProducto(${p.fila})">✏️</button>` : ''}
            </div>
          </div>
          ${esAdmin ? `<div class="prod-costo-tag">
            <span>${cu > 0 ? `Costo: ${fmtL(cu)}` : 'Sin costo reg.'} ${margenHtml}</span>
            ${badgeRotacionHtml(uds30)}
          </div>` : ''}
          <div class="prod-card-inputs">
            <div class="mini-campo">
              <span>Precio (L)</span>
              <input type="number" inputmode="numeric" class="input-celda precio-txt" id="inp_pre_${p.fila}" value="${p.precio}" min="0"
                     ${esAdmin ? `oninput="marcarEditInlineProd(${p.fila})"` : 'disabled'}>
            </div>
            <div class="mini-campo">
              <span>Stock</span>
              <input type="number" inputmode="numeric" class="input-celda" id="inp_stk_${p.fila}" value="${p.cantidad}" min="0"
                     ${esAdmin ? `oninput="marcarEditInlineProd(${p.fila})"` : 'disabled'}>
            </div>
          </div>
        </div>
      `;
    }).join('');

    return `
      <div class="subtitulo-tabla">${escHtml(nomTabla)}</div>
      <div class="grid-productos-cat">${cardsHtml}</div>
    `;
  }).join('');
}

function cambiarPestanaCatalogo(pes) {
  pestanaActiva = pes;
  filaEditandoProd = null;
  renderDetalleCategoria();
}

function marcarEditInlineProd(filaId) {
  filaEditandoProd = filaId;
  document.getElementById(`prod_card_${filaId}`)?.classList.add('editando');
}

function cancelarEditInlineProd(filaId, preOrig, stkOrig) {
  const inpPre = document.getElementById(`inp_pre_${filaId}`);
  const inpStk = document.getElementById(`inp_stk_${filaId}`);
  if (inpPre) inpPre.value = preOrig;
  if (inpStk) inpStk.value = stkOrig;
  document.getElementById(`prod_card_${filaId}`)?.classList.remove('editando');
  if (filaEditandoProd === filaId) filaEditandoProd = null;
}

function guardarEditInlineProd(filaId) {
  const pre = Math.max(0, Number(document.getElementById(`inp_pre_${filaId}`)?.value) || 0);
  const stk = Math.max(0, Number(document.getElementById(`inp_stk_${filaId}`)?.value) || 0);
  actualizarSyncDot('syncing', 'Guardando producto...');
  google.script.run
    .withSuccessHandler(data => {
      filaEditandoProd = null;
      aplicarDatos(data);
      actualizarSyncDot('ok');
      mostrarToast('✅ Producto actualizado', 'ok');
    })
    .withFailureHandler(err => {
      actualizarSyncDot('error');
      mostrarToast('Error: ' + err, 'err');
    })
    .actualizarProductoRapido(filaId, pre, stk);
}

function eliminarBuscadoUI(id) {
  if (!confirm('¿Quitar este producto de Lo más solicitado?')) return;
  google.script.run
    .withSuccessHandler(data => { aplicarDatos(data); mostrarToast('Eliminado de solicitados', 'warn'); })
    .withFailureHandler(err => mostrarToast('Error: ' + err, 'err'))
    .eliminarProductoBuscado(id);
}

/* ==================== MODALES: NUEVO / EDITAR PRODUCTO ==================== */
function actualizarDatalistsModal() {
  const prods = DATOS.productos || [];
  const cats = [...new Set(prods.map(p => p.categoria).filter(Boolean))].sort();
  const catSel = document.getElementById('npCat')?.value.trim() || '';
  const prodsCat = catSel ? prods.filter(p => p.categoria === catSel) : prods;
  const pess = [...new Set(prodsCat.map(p => p.pestana).filter(Boolean))].sort();
  const pesSel = document.getElementById('npPes')?.value.trim() || '';
  const prodsPes = pesSel ? prodsCat.filter(p => p.pestana === pesSel) : prodsCat;
  const tabs = [...new Set(prodsPes.map(p => p.tabla).filter(Boolean))].sort();

  const fill = (id, arr) => {
    const dl = document.getElementById(id);
    if (dl) dl.innerHTML = arr.map(v => `<option value="${escHtml(v)}">`).join('');
  };
  fill('dl-categorias', cats);
  fill('dl-pestanas', pess);
  fill('dl-tablas', tabs);
}

function abrirModalNuevoProducto() {
  document.getElementById('npCat').value = (categoriaActiva && categoriaActiva !== '__BUSCADOS__' && categoriaActiva !== '__INV_HOY__') ? categoriaActiva : '';
  document.getElementById('npPes').value = pestanaActiva || '';
  document.getElementById('npTab').value = '';
  document.getElementById('npNom').value = '';
  document.getElementById('npPre').value = '';
  document.getElementById('npCant').value = 1;
  actualizarDatalistsModal();
  document.getElementById('modalNuevoProducto')?.classList.add('abierto');
}

function cerrarModalNuevoProducto() {
  document.getElementById('modalNuevoProducto')?.classList.remove('abierto');
}

function crearProducto() {
  const cat = document.getElementById('npCat').value.trim() || 'General';
  const pes = document.getElementById('npPes').value.trim() || 'General';
  const tab = document.getElementById('npTab').value.trim() || 'General';
  const nom = document.getElementById('npNom').value.trim();
  const pre = Math.max(0, Number(document.getElementById('npPre').value) || 0);
  const cant = Math.max(0, Number(document.getElementById('npCant').value) || 0);

  if (!nom) { mostrarToast('Escribe el nombre del producto', 'warn'); return; }
  actualizarSyncDot('syncing', 'Creando producto...');
  google.script.run
    .withSuccessHandler(data => {
      cerrarModalNuevoProducto();
      aplicarDatos(data);
      actualizarSyncDot('ok');
      mostrarToast(`✅ "${nom}" agregado al catálogo`, 'ok');
    })
    .withFailureHandler(err => { actualizarSyncDot('error'); mostrarToast('Error: ' + err, 'err'); })
    .agregarProductoNuevo(cat, pes, tab, nom, pre, cant);
}

function abrirModalEditarProducto(filaId) {
  const p = (DATOS.productos || []).find(it => it.fila === filaId);
  if (!p) return;
  document.getElementById('epFila').value = p.fila;
  document.getElementById('epCat').value = p.categoria || '';
  document.getElementById('epPes').value = p.pestana || '';
  document.getElementById('epTab').value = p.tabla || '';
  document.getElementById('epNom').value = p.nombre || '';
  document.getElementById('epPre').value = p.precio || 0;
  document.getElementById('epCant').value = p.cantidad || 0;
  actualizarDatalistsModal();
  document.getElementById('modalEditarProducto')?.classList.add('abierto');
}

function cerrarModalEditarProducto() {
  document.getElementById('modalEditarProducto')?.classList.remove('abierto');
}

function guardarEdicionProductoModal() {
  const fila = Number(document.getElementById('epFila').value);
  const cat = document.getElementById('epCat').value.trim() || 'General';
  const pes = document.getElementById('epPes').value.trim() || 'General';
  const tab = document.getElementById('epTab').value.trim() || 'General';
  const nom = document.getElementById('epNom').value.trim();
  const pre = Math.max(0, Number(document.getElementById('epPre').value) || 0);
  const cant = Math.max(0, Number(document.getElementById('epCant').value) || 0);

  if (!nom) { mostrarToast('El nombre no puede estar vacío', 'warn'); return; }
  actualizarSyncDot('syncing', 'Actualizando...');
  google.script.run
    .withSuccessHandler(data => {
      cerrarModalEditarProducto();
      aplicarDatos(data);
      actualizarSyncDot('ok');
      mostrarToast('✅ Cambios guardados', 'ok');
    })
    .withFailureHandler(err => { actualizarSyncDot('error'); mostrarToast('Error: ' + err, 'err'); })
    .editarProductoCompleto(fila, cat, pes, tab, nom, pre, cant);
}

function eliminarProductoDesdeModal() {
  const fila = Number(document.getElementById('epFila').value);
  const nom = document.getElementById('epNom').value.trim();
  if (!confirm(`¿Eliminar "${nom}" del catálogo?`)) return;
  google.script.run
    .withSuccessHandler(data => {
      cerrarModalEditarProducto();
      aplicarDatos(data);
      mostrarToast(`🗑️ "${nom}" eliminado`, 'warn');
    })
    .withFailureHandler(err => mostrarToast('Error: ' + err, 'err'))
    .eliminarProductoCatalogo(fila);
}

/* ==================== MODAL EDITAR COMPRA COMPLETA ==================== */
function abrirModalEditarCompra(grupoId) {
  const grupo = (DATOS.compras || []).filter(c => c.grupoId === grupoId);
  if (!grupo.length) return;
  editCompraOriginal = grupo.map(x => ({ ...x }));
  editCompraItems = grupo.map(x => {
    const esRegalo = String(x.producto || '').toLowerCase().includes('(regalo)') || Number(x.costoTotal) === 0;
    return {
      fila: x.fila,
      producto: x.producto,
      cantidad: Math.max(1, Number(x.cantidad) || 1),
      costoTotal: Number(x.costoTotal) || 0,
      precioVenta: Number(x.precioVenta) || 0,
      sumoStock: Boolean(x.sumoStock),
      esRegalo
    };
  });

  const base = grupo[0];
  const sumaTransp = grupo.reduce((a, c) => a + (Number(c.transporte) || 0), 0);
  const sumaIsv = grupo.reduce((a, c) => a + (Number(c.isv) || 0), 0);

  document.getElementById('ecGrupoId').value = grupoId;
  document.getElementById('ecFecha').value = String(base.fechaIso || '').slice(0, 10);
  document.getElementById('ecHora').value = String(base.hora || '').slice(0, 5);
  document.getElementById('ecProveedor').value = base.proveedor || 'General';
  const selOrigen = document.getElementById('ecOrigenPago');
  if (selOrigen) selOrigen.value = base.origenPago || 'caja';
  document.getElementById('ecTransporte').value = sumaTransp.toFixed(2);
  document.getElementById('ecIsv').value = sumaIsv.toFixed(2);

  renderItemsModalEditarCompra();
  document.getElementById('modalEditarCompra')?.classList.add('abierto');
}

function cerrarModalEditarCompra() {
  document.getElementById('modalEditarCompra')?.classList.remove('abierto');
}

function renderItemsModalEditarCompra() {
  const tbody = document.getElementById('ecItemsBody');
  if (!tbody) return;
  tbody.innerHTML = editCompraItems.map((it, i) => `
    <tr>
      <td><strong>${escHtml(it.producto)}</strong></td>
      <td><input type="number" inputmode="numeric" min="1" value="${it.cantidad}" oninput="editCompraItems[${i}].cantidad=Math.max(1,Number(this.value)||1); recalcularTotalModalCompra();" style="height:36px;"></td>
      <td><input type="number" inputmode="decimal" step="any" min="0" value="${it.esRegalo ? 0 : it.costoTotal}" ${it.esRegalo ? 'disabled' : ''} oninput="editCompraItems[${i}].costoTotal=Math.max(0,Number(this.value)||0); recalcularTotalModalCompra();" style="height:36px;"></td>
      <td style="text-align:center;"><input type="checkbox" ${it.esRegalo ? 'checked' : ''} onchange="editCompraItems[${i}].esRegalo=this.checked; if(this.checked) editCompraItems[${i}].costoTotal=0; renderItemsModalEditarCompra();" style="width:18px; height:18px;"></td>
      <td><button type="button" class="btn btn-peligro btn-sm" onclick="editCompraItems.splice(${i},1); renderItemsModalEditarCompra();">✕</button></td>
    </tr>
  `).join('') || '<tr><td colspan="5" style="text-align:center; opacity:0.6;">Sin ítems (al guardar se eliminará la compra).</td></tr>';
  recalcularTotalModalCompra();
}

function recalcularTotalModalCompra() {
  const sub = editCompraItems.reduce((a, it) => a + (it.esRegalo ? 0 : (Number(it.costoTotal) || 0)), 0);
  const transp = Number(document.getElementById('ecTransporte')?.value) || 0;
  const isv = Math.max(0, Number(document.getElementById('ecIsv')?.value) || 0);
  document.getElementById('ecTotalTxt').textContent = 'L ' + (sub + transp + isv).toFixed(2);
}

function guardarEdicionCompraCompleta() {
  const grupoId = document.getElementById('ecGrupoId').value;
  const fecha = document.getElementById('ecFecha').value;
  const hora = document.getElementById('ecHora').value;
  const proveedor = document.getElementById('ecProveedor').value.trim() || 'General';
  const origenPago = document.getElementById('ecOrigenPago')?.value || 'caja';
  const transporte = Number(document.getElementById('ecTransporte').value) || 0;
  const isv = Math.max(0, Number(document.getElementById('ecIsv').value) || 0);
  if (!fecha) { mostrarToast('Selecciona una fecha válida', 'warn'); return; }

  actualizarSyncDot('syncing', 'Actualizando compra...');
  google.script.run
    .withSuccessHandler(data => {
      cerrarModalEditarCompra();
      aplicarDatos(data);
      actualizarSyncDot('ok');
      mostrarToast('✅ Compra actualizada', 'ok');
    })
    .withFailureHandler(err => {
      actualizarSyncDot('error');
      mostrarToast('Error: ' + err, 'err');
    })
    .actualizarCompraCompleta({
      grupoId, fecha, hora, proveedor, transporte, isv, origenPago,
      itemsOriginales: editCompraOriginal,
      itemsNuevos: editCompraItems
    });
}

/* ==================== PÁGINA 5: PROVEEDORES, COMPRAS Y GASTOS ==================== */
function actualizarBadgeCompraNav() {
  const badge = document.getElementById('badgeCompraNav');
  if (!badge) return;
  const totalItems = carritoCompra.reduce((a, it) => a + (Number(it.cantidad) || 0), 0);
  badge.textContent = totalItems > 99 ? '99+' : String(totalItems);
  badge.classList.toggle('visible', totalItems > 0);
}

function cambiarSubVistaProv(vista) {
  subVistaProv = vista;
  document.getElementById('tabProvCompra')?.classList.toggle('activa', vista === 'compra');
  document.getElementById('tabProvPedidos')?.classList.toggle('activa', vista === 'pedidos');
  document.getElementById('tabProvLista')?.classList.toggle('activa', vista === 'lista');
  document.getElementById('tabProvExtra')?.classList.toggle('activa', vista === 'extra');
  document.getElementById('subProvCompra').style.display = vista === 'compra' ? 'block' : 'none';
  document.getElementById('subProvPedidos').style.display = vista === 'pedidos' ? 'block' : 'none';
  document.getElementById('subProvLista').style.display = vista === 'lista' ? 'block' : 'none';
  document.getElementById('subProvExtra').style.display = vista === 'extra' ? 'block' : 'none';
  renderSeccionProveedores();
}

function renderSeccionProveedores() {
  renderChipsProveedoresCompra();
  renderAlertasStock();
  renderPedidosGenerales();
  renderGridProveedores();
  renderGastosExtras();
  renderCarritoGastos();
  actualizarBadgeCompraNav();
  actualizarBadgeProvHoyNav();
}

function renderChipsProveedoresCompra() {
  const cont = document.getElementById('chipsProveedoresCompra');
  if (!cont) return;
  const provs = DATOS.proveedores || [];
  cont.innerHTML = provs.map(p => `<button type="button" class="chip-prov" onclick="elegirChipProvCompra('${escHtml(p.nombre).replace(/'/g, "\\'")}', this)">${escHtml(p.nombre)}</button>`).join('');

  const sel = document.getElementById('filtroProvPedidos');
  if (sel) {
    const valAct = sel.value;
    sel.innerHTML = '<option value="">Todos (Compras + Extras)</option>' +
      '<option value="__EXTRA__">💸 Extra / Gastos</option>' +
      provs.map(p => `<option value="${escHtml(p.nombre)}">${escHtml(p.nombre)}</option>`).join('');
    sel.value = valAct;
  }
}

function elegirChipProvCompra(nombre, btn) {
  document.getElementById('inputProvCompra').value = nombre;
  document.querySelectorAll('#chipsProveedoresCompra .chip-prov').forEach(c => c.classList.remove('activo'));
  btn?.classList.add('activo');
}

function alEscribirProdCompra() {
  const val = document.getElementById('busquedaProdCompra')?.value || '';
  document.getElementById('clearProdCompra')?.classList.toggle('visible', val.length > 0);
  productoSeleccionadoCompra = null;
  costoEditadoManualCompra = false;
  const info = document.getElementById('infoUltimoCostoCompra');
  if (info) info.textContent = '';
  filtrarSugerenciasCompra();
}

function limpiarProdCompra() {
  const inp = document.getElementById('busquedaProdCompra');
  if (!inp) return;
  inp.value = '';
  document.getElementById('clearProdCompra')?.classList.remove('visible');
  document.getElementById('sugerenciasCompra')?.classList.remove('visible');
  const info = document.getElementById('infoUltimoCostoCompra');
  if (info) info.textContent = '';
  productoSeleccionadoCompra = null;
  costoEditadoManualCompra = false;
  inp.focus();
}

function filtrarSugerenciasCompra() {
  const cont = document.getElementById('sugerenciasCompra');
  const q = document.getElementById('busquedaProdCompra')?.value.trim() || '';
  if (!cont) return;
  if (!q) { cont.classList.remove('visible'); cont.innerHTML = ''; return; }

  const matches = (DATOS.productos || [])
    .filter(p => coincideBusqueda(`${p.nombre} ${p.categoria}`, q))
    .slice(0, 10);

  if (!matches.length) {
    cont.classList.remove('visible');
    cont.innerHTML = '';
    return;
  }

  cont.innerHTML = matches.map(p => `
    <div class="resultado-item" onclick="seleccionarProdCompra(${p.fila})">
      <div>
        <div class="resultado-nombre">${escHtml(p.nombre)}</div>
        <div class="resultado-meta">${escHtml(p.categoria)} · Stock actual: ${p.cantidad}${p.ultimoCosto ? ` · Últ. costo: L ${Number(p.ultimoCosto).toFixed(2)}` : ''}</div>
      </div>
      <div class="resultado-precio">Venta: ${fmtL(p.precio)}</div>
    </div>
  `).join('');
  cont.classList.add('visible');
}

function seleccionarProdCompra(filaId) {
  const p = (DATOS.productos || []).find(it => it.fila === filaId);
  if (!p) return;
  productoSeleccionadoCompra = p;
  costoEditadoManualCompra = false;
  document.getElementById('busquedaProdCompra').value = p.nombre;
  document.getElementById('sugerenciasCompra')?.classList.remove('visible');

  const cant = Math.max(1, Number(document.getElementById('cantCompra')?.value) || 1);
  const esRegalo = Boolean(document.getElementById('esRegaloCompra')?.checked);
  const inpCosto = document.getElementById('costoTotalCompra');
  const info = document.getElementById('infoUltimoCostoCompra');

  if (p.ultimoCosto && Number(p.ultimoCosto) > 0) {
    if (!esRegalo && inpCosto) {
      inpCosto.value = (Number(p.ultimoCosto) * cant).toFixed(2);
    }
    if (info) {
      info.innerHTML = `💡 Último: <strong>L ${Number(p.ultimoCosto).toFixed(2)} c/u</strong> · ${escHtml(p.ultimoProveedor || 'General')}`;
    }
  } else if (info) {
    info.textContent = 'Sin costo previo registrado.';
  }

  const cantInp = document.getElementById('cantCompra');
  if (cantInp) {
    cantInp.focus();
    cantInp.select();
  }
}

function alCambiarCantidadCompra() {
  if (!productoSeleccionadoCompra || costoEditadoManualCompra) return;
  const esRegalo = Boolean(document.getElementById('esRegaloCompra')?.checked);
  if (esRegalo) return;
  const uCosto = Number(productoSeleccionadoCompra.ultimoCosto) || 0;
  if (uCosto > 0) {
    const cant = Math.max(1, Number(document.getElementById('cantCompra')?.value) || 1);
    const inpCosto = document.getElementById('costoTotalCompra');
    if (inpCosto) inpCosto.value = (uCosto * cant).toFixed(2);
  }
}

function alEditarCostoManualCompra() {
  costoEditadoManualCompra = true;
}

function teclaEnBuscadorCompra(e) {
  const cont = document.getElementById('sugerenciasCompra');
  const items = cont ? cont.querySelectorAll('.resultado-item') : [];
  if (e.key === 'Escape') { limpiarProdCompra(); return; }
  if (e.key === 'Enter') {
    e.preventDefault();
    if (items.length > 0 && cont.classList.contains('visible')) {
      items[0].click();
    } else {
      const cantInp = document.getElementById('cantCompra');
      if (cantInp) {
        cantInp.focus();
        cantInp.select();
      }
    }
  }
}

function teclaEnCantidadCompra(e) {
  if (e.key === 'Enter') {
    e.preventDefault();
    const costoInp = document.getElementById('costoTotalCompra');
    if (costoInp && !costoInp.disabled) {
      costoInp.focus();
      costoInp.select();
    } else {
      agregarItemCompra();
    }
  }
}

function teclaEnCostoCompra(e) {
  if (e.key === 'Enter') {
    e.preventDefault();
    agregarItemCompra();
  }
}

function alToggleRegaloCompra() {
  const esRegalo = Boolean(document.getElementById('esRegaloCompra')?.checked);
  const inpCosto = document.getElementById('costoTotalCompra');
  if (!inpCosto) return;
  if (esRegalo) {
    inpCosto.value = '0';
    inpCosto.disabled = true;
  } else {
    inpCosto.disabled = false;
    costoEditadoManualCompra = false;
    if (productoSeleccionadoCompra && productoSeleccionadoCompra.ultimoCosto) {
      const cant = Math.max(1, Number(document.getElementById('cantCompra')?.value) || 1);
      inpCosto.value = (Number(productoSeleccionadoCompra.ultimoCosto) * cant).toFixed(2);
    } else {
      inpCosto.value = '';
    }
    inpCosto.focus();
  }
}

function agregarItemCompra() {
  const nom = document.getElementById('busquedaProdCompra').value.trim();
  const cant = Math.max(1, Number(document.getElementById('cantCompra').value) || 1);
  const esRegalo = Boolean(document.getElementById('esRegaloCompra')?.checked);
  const costoTot = esRegalo ? 0 : (Number(document.getElementById('costoTotalCompra').value) || 0);

  if (!nom) {
    mostrarToast('Escribe o elige un producto', 'warn');
    return;
  }
  if (!esRegalo && costoTot <= 0) {
    mostrarToast('Ingresa el costo total o marca "🎁 Regalo"', 'warn');
    return;
  }

  const cu = esRegalo ? 0 : (costoTot / cant);
  const pVenta = productoSeleccionadoCompra ? (Number(productoSeleccionadoCompra.precio) || 0) : 0;
  carritoCompra.push({
    fila: productoSeleccionadoCompra ? productoSeleccionadoCompra.fila : null,
    producto: nom,
    cantidad: cant,
    costoUnitario: cu,
    costoTotal: costoTot,
    precioVenta: pVenta,
    esRegalo: esRegalo
  });

  document.getElementById('cantCompra').value = 1;
  const chkRegalo = document.getElementById('esRegaloCompra');
  if (chkRegalo) chkRegalo.checked = false;
  const inpCosto = document.getElementById('costoTotalCompra');
  if (inpCosto) {
    inpCosto.disabled = false;
    inpCosto.value = '';
  }
  limpiarProdCompra();
  renderCarritoCompra();
}

function eliminarItemCompra(idx) {
  carritoCompra.splice(idx, 1);
  renderCarritoCompra();
}

function renderCarritoCompra() {
  const tbody = document.getElementById('tablaCarritoCompra');
  actualizarBadgeCompraNav();
  if (!tbody) return;
  if (!carritoCompra.length) {
    tbody.innerHTML = '<tr><td colspan="6" style="text-align:center; opacity:0.6;">Agrega productos para armar la compra.</td></tr>';
    recalcularTotalCompraUI();
    return;
  }

  tbody.innerHTML = carritoCompra.map((it, i) => {
    const margen = (!it.esRegalo && it.precioVenta > 0) ? Math.round(((it.precioVenta - it.costoUnitario) / it.precioVenta) * 100) : null;
    const mgHtml = it.esRegalo
      ? '<span class="badge-metodo badge-efectivo">🎁 Regalo</span>'
      : (margen !== null ? `<span class="${margen < 15 ? 'margen-bajo' : 'margen-ok'}">${margen}%</span>` : '-');
    return `<tr>
      <td><strong>${escHtml(it.producto)}</strong></td>
      <td>${it.cantidad}</td>
      <td>L ${Number(it.costoUnitario).toFixed(2)}</td>
      <td><strong>L ${Number(it.costoTotal).toFixed(2)}</strong></td>
      <td>${mgHtml}</td>
      <td><button type="button" class="btn btn-peligro btn-sm" onclick="eliminarItemCompra(${i})">✕</button></td>
    </tr>`;
  }).join('');
  recalcularTotalCompraUI();
}

function recalcularTotalCompraUI() {
  const sub = carritoCompra.reduce((a, it) => a + (Number(it.costoTotal) || 0), 0);
  const trans = Math.max(0, Number(document.getElementById('transporteCompra')?.value) || 0);
  const sumarIsv = Boolean(document.getElementById('chkIsvCompra')?.checked);
  const isvMonto = sumarIsv ? (sub * 0.15) : 0;

  const isvTxt = document.getElementById('isvMontoCompraTxt');
  if (isvTxt) {
    isvTxt.textContent = `L ${isvMonto.toFixed(2)}`;
  }

  const el = document.getElementById('totalCarritoCompra');
  if (el) el.textContent = 'L ' + (sub + trans + isvMonto).toFixed(2);
}

function pedirRedondeoCompraModal(totalCalc) {
  return new Promise(resolve => {
    const modal = document.getElementById('modalRedondeoCompra');
    const txt = document.getElementById('textoRedondeoCompra');
    const btnExacto = document.getElementById('btnRedondeoExacto');
    const btnArriba = document.getElementById('btnRedondeoArriba');
    const btnAbajo = document.getElementById('btnRedondeoAbajo');
    const btnCancelar = document.getElementById('btnRedondeoCancelar');

    if (!modal || !btnExacto || !btnArriba || !btnAbajo || !btnCancelar) {
      resolve('exacto');
      return;
    }

    const arriba = Math.ceil(totalCalc);
    const abajo = Math.floor(totalCalc);

    if (txt) {
      txt.innerHTML = `El total calculado es <strong>L ${totalCalc.toFixed(2)}</strong>.<br>¿Cómo deseas guardarlo?`;
    }
    btnExacto.textContent = `Exacto (L ${totalCalc.toFixed(2)})`;
    btnArriba.textContent = `Redondear arriba (L ${arriba}.00)`;
    btnAbajo.textContent = `Redondear abajo (L ${abajo}.00)`;

    const cerrar = (valor) => {
      modal.classList.remove('abierto');
      btnExacto.onclick = null;
      btnArriba.onclick = null;
      btnAbajo.onclick = null;
      btnCancelar.onclick = null;
      resolve(valor);
    };

    btnExacto.onclick = () => cerrar('exacto');
    btnArriba.onclick = () => cerrar('arriba');
    btnAbajo.onclick = () => cerrar('abajo');
    btnCancelar.onclick = () => cerrar('cancelar');

    modal.classList.add('abierto');
  });
}

async function guardarCompraDetallada() {
  if (!carritoCompra.length) { mostrarToast('Agrega al menos un producto', 'warn'); return; }
  const btn = document.getElementById('btnGuardarCompra') || document.querySelector('button[onclick*="guardarCompraDetallada"]');
  if (btn && btn.disabled) return;

  const prov = document.getElementById('inputProvCompra').value.trim() || 'General';
  const chkStock = document.getElementById('checkSumarInventario');
  const sumar = chkStock ? chkStock.checked : true;
  let trans = Math.max(0, Number(document.getElementById('transporteCompra')?.value) || 0);
  const sumarIsv = Boolean(document.getElementById('chkIsvCompra')?.checked);
  const sub = carritoCompra.reduce((a, it) => a + (Number(it.costoTotal) || 0), 0);
  const isvMonto = sumarIsv ? Number((sub * 0.15).toFixed(2)) : 0;
  const totalCalc = Number((sub + trans + isvMonto).toFixed(2));
  const fechaCustom = document.getElementById('fechaCompraCustom')?.value || null;
  const horaCustom = document.getElementById('horaCompraCustom')?.value || null;
  const origenPago = document.getElementById('origenPagoCompra')?.value || 'caja';

  // Abrir modal de redondeo si el total tiene decimales
  if (!Number.isInteger(totalCalc)) {
    const arriba = Math.ceil(totalCalc);
    const abajo = Math.floor(totalCalc);
    const opcion = await pedirRedondeoCompraModal(totalCalc);
    if (opcion === 'cancelar') return;
    if (opcion === 'arriba') {
      trans = Number((trans + (arriba - totalCalc)).toFixed(2));
    } else if (opcion === 'abajo') {
      trans = Number((trans + (abajo - totalCalc)).toFixed(2));
    }
  }

  const textoOrig = btn ? btn.textContent : '💾 Guardar Compra';
  if (btn) {
    btn.disabled = true;
    btn.textContent = '⏳ Guardando...';
  }
  actualizarSyncDot('syncing', 'Guardando compra...');
  google.script.run
    .withSuccessHandler(data => {
      if (btn) {
        btn.disabled = false;
        btn.textContent = textoOrig;
      }
      carritoCompra = [];
      document.getElementById('transporteCompra').value = 0;
      const chkIsv = document.getElementById('chkIsvCompra');
      if (chkIsv) chkIsv.checked = false;
      if (document.getElementById('fechaCompraCustom')) document.getElementById('fechaCompraCustom').value = '';
      if (document.getElementById('horaCompraCustom')) document.getElementById('horaCompraCustom').value = '';
      renderCarritoCompra();
      aplicarDatos(data);
      actualizarSyncDot('ok');
      mostrarToast('✅ Compra registrada', 'ok');
    })
    .withFailureHandler(err => {
      if (btn) {
        btn.disabled = false;
        btn.textContent = textoOrig;
      }
      actualizarSyncDot('error');
      mostrarToast('Error: ' + err, 'err');
    })
    .registrarCompraDetallada(prov, carritoCompra, sumar, trans, fechaCustom, horaCustom, isvMonto, origenPago);
}

/* ==================== GASTOS / EXTRAS EN LISTA (SUB-PESTAÑA 4) ==================== */
function agregarGastoALista() {
  const concepto = document.getElementById('gastoConcepto')?.value.trim() || '';
  const categoria = document.getElementById('gastoCategoria')?.value || 'Operativo';
  const monto = Number(document.getElementById('gastoMonto')?.value) || 0;
  const fecha = document.getElementById('gastoFechaCustom')?.value || null;
  const hora = document.getElementById('gastoHoraCustom')?.value || null;

  if (!concepto) {
    mostrarToast('Escribe el concepto del gasto', 'warn');
    document.getElementById('gastoConcepto')?.focus();
    return;
  }
  if (monto <= 0) {
    mostrarToast('Ingresa un monto mayor a 0', 'warn');
    document.getElementById('gastoMonto')?.focus();
    return;
  }

  carritoGastos.push({ concepto, categoria, monto, fecha, hora });
  document.getElementById('gastoConcepto').value = '';
  document.getElementById('gastoMonto').value = '';
  document.getElementById('gastoConcepto')?.focus();
  renderCarritoGastos();
}

function eliminarItemCarritoGastos(idx) {
  carritoGastos.splice(idx, 1);
  renderCarritoGastos();
}

function renderCarritoGastos() {
  const tbody = document.getElementById('tablaCarritoGastos');
  const totEl = document.getElementById('totalCarritoGastos');
  if (!tbody) return;

  if (!carritoGastos.length) {
    tbody.innerHTML = '<tr><td colspan="4" style="text-align:center; opacity:0.6;">Agrega uno o varios gastos para guardarlos juntos.</td></tr>';
    if (totEl) totEl.textContent = 'L 0.00';
    return;
  }

  const total = carritoGastos.reduce((a, g) => a + (Number(g.monto) || 0), 0);
  tbody.innerHTML = carritoGastos.map((g, i) => `
    <tr>
      <td><strong>${escHtml(g.concepto)}</strong>${(g.fecha || g.hora) ? `<br><small style="opacity:0.7;">${g.fecha ? isoALatam(g.fecha) : 'Hoy'}${g.hora ? ' · ' + escHtml(g.hora) : ''}</small>` : ''}</td>
      <td>${escHtml(g.categoria)}</td>
      <td style="color:var(--peligro); font-weight:700;">${fmtLDec(g.monto)}</td>
      <td><button type="button" class="btn btn-peligro btn-sm" onclick="eliminarItemCarritoGastos(${i})">✕</button></td>
    </tr>
  `).join('');

  if (totEl) totEl.textContent = fmtLDec(total);
}

function guardarListaGastosUI() {
  const btn = document.getElementById('btnGuardarGastos') ||
              document.querySelector('button[onclick*="guardarListaGastosUI"]') ||
              document.querySelector('button[onclick*="guardarGastoUI"]');
  if (btn && btn.disabled) return;

  if (!carritoGastos.length) {
    const concepto = document.getElementById('gastoConcepto')?.value.trim() || '';
    const monto = Number(document.getElementById('gastoMonto')?.value) || 0;
    if (concepto && monto > 0) {
      agregarGastoALista();
    } else {
      mostrarToast('Agrega al menos un gasto a la lista', 'warn');
      return;
    }
  }

  const textoOrig = btn ? btn.textContent : '💾 Guardar Gastos';
  if (btn) {
    btn.disabled = true;
    btn.textContent = '⏳ Guardando...';
  }
  actualizarSyncDot('syncing', 'Guardando gastos...');
  google.script.run
    .withSuccessHandler(data => {
      if (btn) {
        btn.disabled = false;
        btn.textContent = textoOrig;
      }
      carritoGastos = [];
      if (document.getElementById('gastoFechaCustom')) document.getElementById('gastoFechaCustom').value = '';
      if (document.getElementById('gastoHoraCustom')) document.getElementById('gastoHoraCustom').value = '';
      renderCarritoGastos();
      aplicarDatos(data);
      actualizarSyncDot('ok');
      mostrarToast('💸 Gastos guardados y descontados de Caja', 'ok');
    })
    .withFailureHandler(err => {
      if (btn) {
        btn.disabled = false;
        btn.textContent = textoOrig;
      }
      actualizarSyncDot('error');
      mostrarToast('Error: ' + err, 'err');
    })
    .registrarGastosLote(carritoGastos);
}

function guardarGastoUI() {
  guardarListaGastosUI();
}

function eliminarGastoUI(id) {
  if (!confirm('¿Eliminar este gasto? Se volverá a sumar en tu cuadre de Caja.')) return;
  actualizarSyncDot('syncing', 'Eliminando gasto...');
  google.script.run
    .withSuccessHandler(data => {
      aplicarDatos(data);
      actualizarSyncDot('ok');
      mostrarToast('Gasto eliminado', 'warn');
    })
    .withFailureHandler(err => { actualizarSyncDot('error'); mostrarToast('Error: ' + err, 'err'); })
    .eliminarGasto(id);
}

function renderGastosExtras() {
  const tbody = document.getElementById('tablaGastosExtras');
  const lbl = document.getElementById('totalGastosHoyLabel');
  if (lbl) lbl.textContent = 'Hoy: ' + fmtLDec(DATOS.gastosHoy || 0);
  if (!tbody) return;

  const lista = DATOS.gastos || [];
  if (!lista.length) {
    tbody.innerHTML = '<tr><td colspan="5" style="text-align:center; opacity:0.6;">No hay gastos registrados.</td></tr>';
    return;
  }

  tbody.innerHTML = lista.slice(0, 60).map(g => `
    <tr>
      <td style="white-space:nowrap;">${escHtml(g.fechaLatam)}<br><small style="opacity:0.7;">${escHtml(g.hora || '')}</small></td>
      <td><strong>${escHtml(g.concepto)}</strong></td>
      <td>${escHtml(g.categoria)}</td>
      <td style="color:var(--peligro); font-weight:700; white-space:nowrap;">-${fmtLDec(g.monto)}</td>
      <td><button type="button" class="btn btn-peligro btn-sm" onclick="eliminarGastoUI(${g.fila})" title="Eliminar">✕</button></td>
    </tr>
  `).join('');
}

/* ==================== AJUSTE DE MERMA (DESCUENTA STOCK SIN AFECTAR CAJA) ==================== */
function alEscribirProdMerma() {
  const q = document.getElementById('busquedaProdMerma')?.value || '';
  document.getElementById('clearProdMerma')?.classList.toggle('visible', q.length > 0);
  prodSeleccionadoMerma = null;
  filtrarSugerenciasMerma();
}

function limpiarProdMerma() {
  const inp = document.getElementById('busquedaProdMerma');
  if (!inp) return;
  inp.value = '';
  document.getElementById('clearProdMerma')?.classList.remove('visible');
  document.getElementById('sugerenciasMerma')?.classList.remove('visible');
  if (document.getElementById('cantMerma')) document.getElementById('cantMerma').value = 1;
  prodSeleccionadoMerma = null;
}

function filtrarSugerenciasMerma() {
  const cont = document.getElementById('sugerenciasMerma');
  const q = document.getElementById('busquedaProdMerma')?.value.trim() || '';
  if (!cont) return;
  if (!q) { cont.classList.remove('visible'); cont.innerHTML = ''; return; }

  const matches = (DATOS.productos || [])
    .filter(p => coincideBusqueda(`${p.nombre} ${p.categoria}`, q))
    .slice(0, 10);

  if (!matches.length) {
    cont.classList.remove('visible');
    cont.innerHTML = '';
    return;
  }

  cont.innerHTML = matches.map(p => `
    <div class="resultado-item" onclick="seleccionarProdMerma(${p.fila})">
      <div>
        <div class="resultado-nombre">${escHtml(p.nombre)}</div>
        <div class="resultado-meta">${escHtml(p.categoria)} · Stock actual: <strong>${p.cantidad}</strong></div>
      </div>
      <div class="resultado-precio">${fmtL(p.precio)}</div>
    </div>
  `).join('');
  cont.classList.add('visible');
}

function seleccionarProdMerma(filaId) {
  const p = (DATOS.productos || []).find(x => x.fila === filaId);
  if (!p) return;
  prodSeleccionadoMerma = p;
  document.getElementById('busquedaProdMerma').value = p.nombre;
  document.getElementById('clearProdMerma')?.classList.add('visible');
  document.getElementById('sugerenciasMerma')?.classList.remove('visible');
}

function guardarMermaUI() {
  const nom = document.getElementById('busquedaProdMerma')?.value.trim() || '';
  const cant = Math.max(1, Number(document.getElementById('cantMerma')?.value) || 1);
  const motivo = document.getElementById('motivoMerma')?.value || 'Vencido';
  if (!nom) { mostrarToast('Selecciona un producto primero', 'warn'); return; }

  const id = prodSeleccionadoMerma ? prodSeleccionadoMerma.fila : null;
  if (!confirm(`¿Descontar ${cant} ud(s). de "${nom}" por motivo "${motivo}"? (No afecta caja ni ventas)`)) return;

  actualizarSyncDot('syncing', 'Aplicando merma...');
  google.script.run
    .withSuccessHandler(data => {
      limpiarProdMerma();
      aplicarDatos(data);
      actualizarSyncDot('ok');
      mostrarToast(`🥀 Merma aplicada (${cant}x ${nom})`, 'warn');
    })
    .withFailureHandler(err => { actualizarSyncDot('error'); mostrarToast('Error: ' + err, 'err'); })
    .registrarMerma(id, nom, cant, motivo);
}

function toggleAcordeonAlertasStock() {
  const c = document.getElementById('cuerpoAcordeonAlertas');
  const i = document.getElementById('iconoAcordeonAlertas');
  if (!c) return;
  const ab = c.classList.toggle('abierto');
  if (i) i.textContent = ab ? '▴' : '▾';
}

function renderAlertasStock() {
  const tbody = document.getElementById('tablaAlertasStock');
  const badge = document.getElementById('badgeContadorAlertas');
  const acAlertas = document.getElementById('acordeonAlertasStock');
  if (!tbody) return;

  const alertas = (DATOS.productos || [])
    .filter(p => Number(p.cantidad) <= 2)
    .sort((a, b) => Number(a.cantidad) - Number(b.cantidad));

  if (badge) badge.textContent = `(${alertas.length})`;
  if (acAlertas) acAlertas.classList.toggle('tiene-alertas', alertas.length > 0);

  if (!alertas.length) {
    tbody.innerHTML = '<tr><td colspan="4" style="text-align:center; opacity:0.6;">Todo tu inventario tiene stock suficiente.</td></tr>';
    return;
  }

  tbody.innerHTML = alertas.slice(0, 40).map(p => `
    <tr>
      <td><strong>${escHtml(p.nombre)}</strong></td>
      <td>${escHtml(p.categoria)}</td>
      <td style="color:${Number(p.cantidad) <= 0 ? 'var(--peligro)' : 'var(--alerta)'}; font-weight:700;">${p.cantidad}</td>
      <td><button type="button" class="btn btn-sec btn-sm" onclick="seleccionarProdCompra(${p.fila}); cambiarSubVistaProv('compra');">+ Pedir</button></td>
    </tr>
  `).join('');
}

function cambiarModoPedidos(modo) {
  modoPedidos = modo;
  ['Dia', 'Semana', 'Mes', 'Todos'].forEach(m => {
    document.getElementById('tabPed' + m)?.classList.toggle('activa', modo === m.toLowerCase());
  });
  document.getElementById('wrapPedDia').style.display = modo === 'dia' ? 'flex' : 'none';
  renderPedidosGenerales();
}

function renderPedidosGenerales() {
  const tbody = document.getElementById('tablaPedidosGenerales');
  if (!tbody) return;
  let listaComp = DATOS.compras || [];
  let listaGast = DATOS.gastos || [];

  if (modoPedidos === 'dia') {
    const f = document.getElementById('inputPedDia')?.value || DATOS.hoyIso;
    listaComp = listaComp.filter(c => c.fechaIso === f);
    listaGast = listaGast.filter(g => g.fechaIso === f);
  } else if (modoPedidos === 'semana') {
    const lim = new Date();
    lim.setDate(lim.getDate() - 7);
    const limIso = lim.toISOString().slice(0, 10);
    listaComp = listaComp.filter(c => c.fechaIso >= limIso);
    listaGast = listaGast.filter(g => g.fechaIso >= limIso);
  } else if (modoPedidos === 'mes') {
    const mes = (DATOS.hoyIso || '').slice(0, 7);
    listaComp = listaComp.filter(c => String(c.fechaIso).startsWith(mes));
    listaGast = listaGast.filter(g => String(g.fechaIso).startsWith(mes));
  }

  const provF = document.getElementById('filtroProvPedidos')?.value || '';
  if (provF === '__EXTRA__') {
    listaComp = [];
  } else if (provF) {
    listaComp = listaComp.filter(c => normTxtLocal(c.proveedor) === normTxtLocal(provF));
    listaGast = [];
  }

  // Agrupar compras por grupoId
  const mapaGrupos = new Map();
  listaComp.forEach(c => {
    const k = c.grupoId || `COMP_${c.fila}`;
    if (!mapaGrupos.has(k)) {
      mapaGrupos.set(k, {
        tipo: 'compra',
        grupoId: k,
        fechaIso: c.fechaIso || '',
        fechaLatam: c.fechaLatam || '',
        hora: c.hora || '',
        proveedor: c.proveedor || 'General',
        origenPago: c.origenPago || 'caja',
        subtotal: 0,
        transporte: 0,
        isv: 0,
        items: []
      });
    }
    const g = mapaGrupos.get(k);
    g.subtotal += Number(c.costoTotal) || 0;
    g.transporte += Number(c.transporte) || 0;
    g.isv += Number(c.isv) || 0;
    g.items.push(c);
  });

  const gruposCompras = Array.from(mapaGrupos.values()).map(g => ({
    ...g,
    total: g.subtotal + g.transporte + g.isv,
    sortKey: `${g.fechaIso} ${g.hora}`
  }));

  const gastosItems = listaGast.map(g => ({
    tipo: 'extra',
    fila: g.fila,
    fechaIso: g.fechaIso || '',
    fechaLatam: g.fechaLatam || '',
    hora: g.hora || '',
    concepto: g.concepto || '',
    categoria: g.categoria || 'Operativo',
    total: Number(g.monto) || 0,
    sortKey: `${g.fechaIso || ''} ${g.hora || ''}`
  }));

  const combinados = [...gruposCompras, ...gastosItems]
    .sort((a, b) => b.sortKey.localeCompare(a.sortKey));

  const tot = combinados.reduce((a, it) => a + it.total, 0);
  document.getElementById('totalPedidosFiltrados').textContent = 'L ' + tot.toFixed(2);
  document.getElementById('cantPedidosFiltrados').textContent =
    `${gruposCompras.length} ${gruposCompras.length === 1 ? 'compra' : 'compras'}` +
    (gastosItems.length ? ` · ${gastosItems.length} extra` : '');

  if (!combinados.length) {
    tbody.innerHTML = '<tr><td colspan="5" style="text-align:center; opacity:0.6;">Sin compras ni gastos extra en este período.</td></tr>';
    return;
  }

  tbody.innerHTML = combinados.map((it, idx) => {
    if (it.tipo === 'extra') {
      return `
        <tr>
          <td style="white-space:nowrap;">${escHtml(it.fechaLatam)}<br><small style="opacity:0.7;">${escHtml(it.hora || '')}</small></td>
          <td><span class="badge-metodo badge-fiado">💸 Extra</span><br><small style="opacity:0.75;">${escHtml(it.categoria)}</small></td>
          <td><strong>${escHtml(it.concepto)}</strong></td>
          <td style="color:var(--peligro); font-weight:700; white-space:nowrap;">-L ${it.total.toFixed(2)}</td>
          <td style="white-space:nowrap;">
            <button type="button" class="btn btn-peligro btn-sm" onclick="eliminarGastoUI(${it.fila})" title="Eliminar gasto">✕</button>
          </td>
        </tr>
      `;
    }

    const detId = `det_ped_${idx}`;
    const esGrupo = it.items.length > 1;
    const filasJson = JSON.stringify(it.items.map(x => x.fila));
    const extras = [];
    const tagOrigen = it.origenPago === 'propio' ? '💳 Mío' : (it.origenPago === 'regalo' ? '🎁 Regalo' : '');
    if (tagOrigen) extras.push(tagOrigen);
    if (it.transporte !== 0) extras.push(`Flete/Ajuste: ${fmtLDec(it.transporte)}`);
    if (it.isv > 0) extras.push(`ISV 15%: ${fmtLDec(it.isv)}`);
    const extrasTxt = extras.length ? `<br><small style="opacity:0.75;">${extras.join(' · ')}</small>` : '';
    const resumen = esGrupo
      ? `${it.items.length} productos`
      : `${it.items[0].cantidad}x ${it.items[0].producto}`;

    return `
      <tr style="cursor:pointer;" onclick="toggleDetalleGrupo('${detId}')">
        <td style="white-space:nowrap;">${escHtml(it.fechaLatam)}<br><small style="opacity:0.7;">${escHtml(it.hora || '')}</small></td>
        <td><strong>${escHtml(it.proveedor)}</strong></td>
        <td><strong>${escHtml(resumen)}</strong>${extrasTxt}</td>
        <td style="color:var(--peligro); font-weight:700; white-space:nowrap;">L ${it.total.toFixed(2)}</td>
        <td onclick="event.stopPropagation()" style="white-space:nowrap;">
          <button type="button" class="btn-edit-prod-card" title="Editar compra completa" onclick="abrirModalEditarCompra('${escHtml(it.grupoId).replace(/'/g, "\\'")}')">✏️</button>
          ${esGrupo
            ? `<button type="button" class="btn btn-sec btn-sm" onclick="toggleDetalleGrupo('${detId}')">Detalle ▾</button>`
            : `<button type="button" class="btn btn-peligro btn-sm" onclick='eliminarGrupoComprasCaja(${filasJson})' title="Eliminar">✕</button>`}
        </td>
      </tr>
      <tr id="${detId}" class="fila-detalle-hist" style="display:none;">
        <td colspan="5">
          <div class="detalle-hist-box">
            <div class="detalle-hist-titulo">
              <span>${escHtml(it.proveedor)} (${escHtml(it.fechaLatam)}${it.hora ? ' · ' + escHtml(it.hora) : ''})</span>
              ${esGrupo ? `<button type="button" class="btn btn-peligro btn-sm" onclick='eliminarGrupoComprasCaja(${filasJson})'>✕ Eliminar grupo</button>` : ''}
            </div>
            ${it.items.map(c => `<div class="detalle-hist-item">
              <span>${c.cantidad}x ${escHtml(c.producto)} (${fmtLDec(c.costoUnitario)})</span>
              <span style="display:flex; align-items:center; gap:8px; flex-shrink:0;">
                <strong>${fmtLDec(c.costoTotal)}</strong>
                <button type="button" class="btn btn-peligro btn-sm" onclick="eliminarCompraCaja(${c.fila})" title="Eliminar producto">✕</button>
              </span>
            </div>`).join('')}
            ${it.transporte !== 0 ? `<div class="detalle-hist-item" style="opacity:0.85;"><span>Transporte / Ajuste</span><strong>${fmtLDec(it.transporte)}</strong></div>` : ''}
            ${it.isv > 0 ? `<div class="detalle-hist-item" style="opacity:0.85;"><span>ISV 15%</span><strong>${fmtLDec(it.isv)}</strong></div>` : ''}
            <div class="detalle-hist-item" style="border-top:1px solid rgba(255,255,255,0.1); padding-top:6px;">
              <strong>Total compra</strong>
              <strong style="color:var(--peligro);">L ${it.total.toFixed(2)}</strong>
            </div>
          </div>
        </td>
      </tr>
    `;
  }).join('');
}

function toggleAcordeonNuevoProv() {
  const c = document.getElementById('cuerpoAcordeonNuevoProv');
  const i = document.getElementById('iconoAcordeonNuevoProv');
  if (!c) return;
  const ab = c.classList.toggle('abierto');
  if (i) i.textContent = ab ? '▴' : '▾';
}

function crearProveedor() {
  const nom = document.getElementById('provNombre').value.trim();
  const tel = document.getElementById('provTel').value.trim();
  const dias = document.getElementById('provDias').value.trim();
  if (!nom) { mostrarToast('Escribe el nombre del proveedor', 'warn'); return; }
  google.script.run
    .withSuccessHandler(data => {
      document.getElementById('provNombre').value = '';
      document.getElementById('provTel').value = '';
      document.getElementById('provDias').value = '';
      aplicarDatos(data);
      mostrarToast('✅ Proveedor guardado', 'ok');
    })
    .withFailureHandler(err => mostrarToast('Error: ' + err, 'err'))
    .guardarProveedor(nom, tel, dias);
}

function renderGridProveedores() {
  const grid = document.getElementById('gridProveedores');
  const lbl = document.getElementById('contadorProveedoresLabel');
  if (!grid) return;
  const provs = DATOS.proveedores || [];
  if (lbl) lbl.textContent = `${provs.length} registrados`;

  if (!provs.length) {
    grid.innerHTML = '<p style="opacity:0.7;">Aún no tienes proveedores registrados.</p>';
    return;
  }

  grid.innerHTML = provs.map(p => {
    const nomEsc = escHtml(p.nombre).replace(/'/g, "\\'");
    return `
      <div class="tarjeta-lista ${proveedorDetalleActivo === p.nombre ? 'seleccionada' : ''}" onclick="abrirDetalleProveedor('${nomEsc}')">
        <div style="display:flex; align-items:center; gap:12px; min-width:0;">
          <span class="icono">🚚</span>
          <div style="min-width:0;">
            <span class="nombre">${escHtml(p.nombre)}</span>
            <span class="sub">${escHtml(p.dias || 'Sin días')} · ${escHtml(p.telefono || 'Sin tel.')}</span>
          </div>
        </div>
        <div style="display:flex; align-items:center; gap:8px; flex-shrink:0;">
          <button type="button" class="btn-edit-prod-card" title="Editar proveedor" onclick="editarProveedorEnFormulario('${nomEsc}', event)">✏️</button>
          <span style="opacity:0.55;">→</span>
        </div>
      </div>
    `;
  }).join('');
}

function editarProveedorEnFormulario(nombre, event) {
  if (event) event.stopPropagation();
  const prov = (DATOS.proveedores || []).find(p => p.nombre === nombre);
  if (!prov) return;

  const cuerpo = document.getElementById('cuerpoAcordeonNuevoProv');
  const icono = document.getElementById('iconoAcordeonNuevoProv');
  if (cuerpo && !cuerpo.classList.contains('abierto')) {
    cuerpo.classList.add('abierto');
    if (icono) icono.textContent = '▴';
  }

  document.getElementById('provNombre').value = prov.nombre || '';
  document.getElementById('provTel').value = prov.telefono || '';
  document.getElementById('provDias').value = prov.dias || '';

  cuerpo?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  setTimeout(() => document.getElementById('provNombre')?.focus(), 250);
  mostrarToast(`✏️ Editando "${prov.nombre}"`, 'ok');
}

function abrirDetalleProveedor(nombre) {
  proveedorDetalleActivo = nombre;
  const prov = (DATOS.proveedores || []).find(p => p.nombre === nombre);
  if (!prov) return;

  document.getElementById('detalleProveedorCard').style.display = 'block';
  document.getElementById('tituloProveedorDetalle').textContent = prov.nombre;
  document.getElementById('metaProveedorDetalle').textContent = `Tel: ${prov.telefono || 'No registrado'} · Días: ${prov.dias || 'No definidos'}`;

  const chkEntrega = document.getElementById('chkEntregaRealizada');
  if (chkEntrega) {
    const hechas = obtenerEntregasRealizadasHoy();
    chkEntrega.checked = hechas.has(normTxtLocal(nombre));
  }

  const compras = (DATOS.compras || []).filter(c => normTxtLocal(c.proveedor) === normTxtLocal(nombre));
  const tbody = document.getElementById('tablaComprasProveedor');
  tbody.innerHTML = compras.length ? compras.map(c => `
    <tr>
      <td>${escHtml(c.fechaLatam)} ${escHtml(c.hora || '')}</td>
      <td>${c.cantidad}x ${escHtml(c.producto)}</td>
      <td style="font-weight:700; color:var(--peligro);">L ${((Number(c.costoTotal) || 0) + (Number(c.transporte) || 0) + (Number(c.isv) || 0)).toFixed(2)}</td>
      <td style="white-space:nowrap;">
        <button type="button" class="btn-edit-prod-card" onclick="abrirModalEditarCompra('${escHtml(c.grupoId).replace(/'/g, "\\'")}')">✏️</button>
        <button type="button" class="btn btn-peligro btn-sm" onclick="eliminarCompraCaja(${c.fila})">✕</button>
      </td>
    </tr>
  `).join('') : '<tr><td colspan="4" style="text-align:center; opacity:0.6;">Sin compras registradas con este proveedor.</td></tr>';

  const fab = document.getElementById('fabNuevoProducto');
  if (fab && paginaActual === 'p5') {
    const telLimpio = String(prov.telefono || '').replace(/\D/g, '');
    if (telLimpio) {
      fab.className = 'fab-nuevo-prod visible fab-whatsapp';
      fab.innerHTML = '💬 WhatsApp';
      fab.onclick = () => window.open(`https://wa.me/504${telLimpio}`, '_blank');
    } else {
      fab.className = 'fab-nuevo-prod visible fab-whatsapp-sin-tel';
      fab.innerHTML = '⚠️ Sin WhatsApp';
      fab.onclick = () => mostrarToast('Agrega el teléfono del proveedor para abrir WhatsApp', 'warn');
    }
  }
  renderGridProveedores();
}

function cerrarDetalleProveedor() {
  proveedorDetalleActivo = null;
  document.getElementById('detalleProveedorCard').style.display = 'none';
  const fab = document.getElementById('fabNuevoProducto');
  if (fab) fab.className = 'fab-nuevo-prod';
  renderGridProveedores();
}

/* ==================== PÁGINA 6: GANANCIA NETA REAL, MES Y MERMAS ==================== */
function cambiarPeriodoEstadisticas(periodo) {
  periodoEstadisticas = periodo;
  document.getElementById('tabStatHoy')?.classList.toggle('activa', periodo === 'hoy');
  document.getElementById('tabStatSemana')?.classList.toggle('activa', periodo === 'semana');
  document.getElementById('tabStatMes')?.classList.toggle('activa', periodo === 'mes');
  document.getElementById('tabStatTodo')?.classList.toggle('activa', periodo === 'todo');

  const wrapMes = document.getElementById('wrapStatMes');
  if (wrapMes) wrapMes.style.display = periodo === 'mes' ? 'flex' : 'none';
  const inpMes = document.getElementById('inputStatMes');
  if (periodo === 'mes' && inpMes && !inpMes.value && DATOS.hoyIso) {
    inpMes.value = DATOS.hoyIso.slice(0, 7);
  }
  renderEstadisticas();
}

function exportarResumenCSV() {
  const todasVentas = DATOS.todasLasVentas || [];
  const todasCompras = DATOS.compras || [];
  const todosGastos = DATOS.gastos || [];
  let vFilt = todasVentas;
  let cFilt = todasCompras;
  let gFilt = todosGastos;
  let etiqueta = 'todo';

  if (periodoEstadisticas === 'hoy') {
    etiqueta = DATOS.hoyIso || 'hoy';
    vFilt = todasVentas.filter(v => v.fechaIso === DATOS.hoyIso);
    cFilt = todasCompras.filter(c => c.fechaIso === DATOS.hoyIso);
    gFilt = todosGastos.filter(g => g.fechaIso === DATOS.hoyIso);
  } else if (periodoEstadisticas === 'semana') {
    etiqueta = 'ultima_semana';
    const lim = new Date();
    lim.setDate(lim.getDate() - 7);
    const limIso = lim.toISOString().slice(0, 10);
    vFilt = todasVentas.filter(v => v.fechaIso >= limIso);
    cFilt = todasCompras.filter(c => c.fechaIso >= limIso);
    gFilt = todosGastos.filter(g => g.fechaIso >= limIso);
  } else if (periodoEstadisticas === 'mes') {
    const mesSel = document.getElementById('inputStatMes')?.value || (DATOS.hoyIso || '').slice(0, 7);
    etiqueta = mesSel;
    vFilt = todasVentas.filter(v => String(v.fechaIso).startsWith(mesSel));
    cFilt = todasCompras.filter(c => String(c.fechaIso).startsWith(mesSel));
    gFilt = todosGastos.filter(g => String(g.fechaIso).startsWith(mesSel));
  }

  const csvEsc = val => {
    const s = String(val ?? '');
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };

  const filas = [['Tipo', 'Fecha', 'Hora', 'Detalle', 'Cantidad', 'Metodo / Proveedor', 'Monto (L)']];
  vFilt.forEach(v => {
    filas.push(['Venta', v.fechaLatam || v.fechaIso, v.hora || '', v.producto, v.cantidad, v.metodo || '', Number(v.subtotal || 0).toFixed(2)]);
  });
  cFilt.forEach(c => {
    const tot = (Number(c.costoTotal) || 0) + (Number(c.transporte) || 0) + (Number(c.isv) || 0);
    filas.push(['Compra', c.fechaLatam || c.fechaIso, c.hora || '', c.producto, c.cantidad, c.proveedor || 'General', (-tot).toFixed(2)]);
  });
  gFilt.forEach(g => {
    filas.push(['Gasto Extra', g.fechaLatam || g.fechaIso, g.hora || '', g.concepto, 1, g.categoria || 'Operativo', (-Number(g.monto || 0)).toFixed(2)]);
  });

  const csvContenido = '\uFEFF' + filas.map(r => r.map(csvEsc).join(',')).join('\r\n');
  const blob = new Blob([csvContenido], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `InversionesCaceres_Resumen_${etiqueta}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  mostrarToast(`📥 CSV descargado (${etiqueta})`, 'ok');
}

function renderEstadisticas() {
  const todasVentas = DATOS.todasLasVentas || [];
  const todasCompras = DATOS.compras || [];
  const todosGastos = DATOS.gastos || [];
  let vFilt = todasVentas;
  let cFilt = todasCompras;
  let gFilt = todosGastos;

  if (periodoEstadisticas === 'hoy') {
    vFilt = todasVentas.filter(v => v.fechaIso === DATOS.hoyIso);
    cFilt = todasCompras.filter(c => c.fechaIso === DATOS.hoyIso);
    gFilt = todosGastos.filter(g => g.fechaIso === DATOS.hoyIso);
  } else if (periodoEstadisticas === 'semana') {
    const lim = new Date();
    lim.setDate(lim.getDate() - 7);
    const limIso = lim.toISOString().slice(0, 10);
    vFilt = todasVentas.filter(v => v.fechaIso >= limIso);
    cFilt = todasCompras.filter(c => c.fechaIso >= limIso);
    gFilt = todosGastos.filter(g => g.fechaIso >= limIso);
  } else if (periodoEstadisticas === 'mes') {
    const mesSel = document.getElementById('inputStatMes')?.value || (DATOS.hoyIso || '').slice(0, 7);
    vFilt = todasVentas.filter(v => String(v.fechaIso).startsWith(mesSel));
    cFilt = todasCompras.filter(c => String(c.fechaIso).startsWith(mesSel));
    gFilt = todosGastos.filter(g => String(g.fechaIso).startsWith(mesSel));
  }

  // Separar mermas de las ventas reales
  const vReales = vFilt.filter(v => !String(v.metodo || '').toLowerCase().includes('merma'));
  const mermasFilt = vFilt.filter(v => String(v.metodo || '').toLowerCase().includes('merma'));

  const costosMap = obtenerMapaCostosUnitarios();
  let ventasTot = 0, costoMerc = 0;
  const mapaProd = new Map();
  const mapaCat = new Map();

  vReales.forEach(v => {
    const sub = Number(v.subtotal) || 0;
    const cant = Number(v.cantidad) || 0;
    const k = normTxtLocal(v.producto);
    const cu = costosMap.get(k) || 0;
    const costo = cu * cant;
    ventasTot += sub;
    costoMerc += costo;

    if (!mapaProd.has(k)) mapaProd.set(k, { nombre: v.producto, uds: 0, venta: 0, gan: 0 });
    const mp = mapaProd.get(k);
    mp.uds += cant; mp.venta += sub; mp.gan += (sub - costo);

    const cat = v.categoria || 'General';
    if (!mapaCat.has(cat)) mapaCat.set(cat, { cat, uds: 0, venta: 0 });
    const mc = mapaCat.get(cat);
    mc.uds += cant; mc.venta += sub;
  });

  const gastosTot = gFilt.reduce((a, g) => a + (Number(g.monto) || 0), 0);
  const comprasTot = cFilt.reduce((a, c) => a + (Number(c.costoTotal) || 0) + (Number(c.transporte) || 0) + (Number(c.isv) || 0), 0);
  const ganancia = ventasTot - costoMerc - gastosTot;
  const margen = ventasTot > 0 ? Math.round((ganancia / ventasTot) * 100) : 0;

  document.getElementById('statVentasTot').textContent = fmtL(ventasTot);
  document.getElementById('statCantVentas').textContent = `${vReales.length} transacciones`;
  document.getElementById('statCostoMerc').textContent = fmtL(costoMerc);
  const elGastos = document.getElementById('statGastosTxt');
  if (elGastos) elGastos.textContent = `Gastos extra: -${fmtLDec(gastosTot)}`;
  document.getElementById('statGananciaNeta').textContent = fmtLDec(ganancia);
  document.getElementById('statMargenProm').textContent = `Margen: ${margen}%`;
  document.getElementById('statComprasTot').textContent = fmtL(comprasTot);
  document.getElementById('statFlujoNeto').textContent = `Flujo: ${fmtL(ventasTot - comprasTot - gastosTot)}`;

  const elMeDebo = document.getElementById('statMeDeboTot');
  if (elMeDebo) elMeDebo.textContent = fmtLDec(DATOS.totalMeDebo || 0);

  // Resumen de mermas en el período
  const elMermaTot = document.getElementById('statMermaTot');
  const elMermaUds = document.getElementById('statMermaUds');
  const mermaUds = mermasFilt.reduce((a, m) => a + (Number(m.cantidad) || 0), 0);
  const mermaValor = mermasFilt.reduce((a, m) => {
    const cu = costosMap.get(normTxtLocal(m.producto)) || 0;
    const base = cu > 0 ? cu : (Number(m.precio) || 0);
    return a + (base * (Number(m.cantidad) || 0));
  }, 0);
  if (elMermaTot) elMermaTot.textContent = fmtLDec(mermaValor);
  if (elMermaUds) elMermaUds.textContent = `${mermaUds} uds. en merma`;

  const topProd = Array.from(mapaProd.values()).sort((a, b) => b.venta - a.venta).slice(0, 8);
  document.getElementById('tablaTopProductos').innerHTML = topProd.length
    ? topProd.map(p => `<tr><td><strong>${escHtml(p.nombre)}</strong></td><td>${p.uds}</td><td>${fmtL(p.venta)}</td><td style="color:var(--exito); font-weight:700;">${fmtL(p.gan)}</td></tr>`).join('')
    : '<tr><td colspan="4" style="text-align:center; opacity:0.6;">Sin datos en este período.</td></tr>';

  const topCat = Array.from(mapaCat.values()).sort((a, b) => b.venta - a.venta);
  document.getElementById('tablaVentasCategoria').innerHTML = topCat.length
    ? topCat.map(c => `<tr><td><strong>${escHtml(c.cat)}</strong></td><td>${c.uds}</td><td>${fmtL(c.venta)}</td></tr>`).join('')
    : '<tr><td colspan="3" style="text-align:center; opacity:0.6;">Sin datos en este período.</td></tr>';

  // DESGLOSE DE MERMAS (si existe el tbody en HTML)
  const tbMermas = document.getElementById('tablaMermasEstadisticas');
  if (tbMermas) {
    tbMermas.innerHTML = mermasFilt.length
      ? mermasFilt.map(m => `<tr>
          <td style="white-space:nowrap;">${escHtml(m.fechaLatam)} ${escHtml(m.hora || '')}</td>
          <td><strong>${escHtml(m.producto)}</strong></td>
          <td>${m.cantidad}</td>
          <td>${escHtml(m.metodo)}</td>
        </tr>`).join('')
      : '<tr><td colspan="4" style="text-align:center; opacity:0.6;">Sin mermas en este período.</td></tr>';
  }

  // PRODUCTOS SIN MOVIMIENTO (STOCK > 0 Y 0 VENTAS EN 30 DÍAS)
  const tbSinMov = document.getElementById('tablaSinMovimiento');
  if (tbSinMov) {
    const rotMap = obtenerMapaRotacion30Dias();
    const estancados = (DATOS.productos || [])
      .filter(p => Number(p.cantidad) > 0 && (rotMap.get(normTxtLocal(p.nombre)) || 0) === 0)
      .map(p => {
        const cu = costosMap.get(normTxtLocal(p.nombre)) || 0;
        return {
          ...p,
          capital: (cu > 0 ? cu : Number(p.precio) || 0) * Number(p.cantidad)
        };
      })
      .sort((a, b) => b.capital - a.capital)
      .slice(0, 20);

    tbSinMov.innerHTML = estancados.length
      ? estancados.map(p => `<tr>
          <td><strong>${escHtml(p.nombre)}</strong></td>
          <td>${escHtml(p.categoria)}</td>
          <td>${p.cantidad}</td>
          <td style="color:var(--alerta); font-weight:700;">${fmtLDec(p.capital)}</td>
        </tr>`).join('')
      : '<tr><td colspan="4" style="text-align:center; opacity:0.6;">¡Excelente! Todo tu stock tuvo movimiento en los últimos 30 días.</td></tr>';
  }
}