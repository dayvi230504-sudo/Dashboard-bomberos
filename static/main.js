/* Script principal del dashboard Leaflet para monitorear el botón de pánico. */
/* global Swal */

// Referencias a elementos del DOM.
const mapElement = document.getElementById('mapa');
const tableBodyTodos = document.querySelector('#tabla-reportes-todos tbody');
const tableBodyBoton = document.querySelector('#tabla-reportes-boton tbody');
const tableBodyApp = document.querySelector('#tabla-reportes-app tbody');
const ultimaFechaLabel = document.getElementById('ultima-fecha');
const btnActualizar = document.getElementById('btn-actualizar');
const spinner = document.getElementById('spinner');
const mapEmpty = document.getElementById('map-empty');
const statTotal = document.getElementById('stat-total');
const statAlarmas = document.getElementById('stat-alarmas');
const statEstado = document.getElementById('stat-estado');
const statPosicion = document.getElementById('stat-posicion');

// Estado inicial con los reportes enviados por el backend.
const initialReportes = window.__REPORTES__ || [];
const markers = new Map();
let polylineLayer = null;
let userHasInteracted = false;
let interactionTimeoutId = null;
const INTERACTION_TIMEOUT = 15000;
let lastLatestId = initialReportes.length ? initialReportes[0].id : null;
const DEFAULT_CENTER = [10.4715, -73.2701];

// Configuración básica del mapa.
const map = L.map(mapElement, { zoomControl: true }).setView(DEFAULT_CENTER, 14);
const tiles = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
  maxZoom: 19,
  attribution: '&copy; OpenStreetMap contributors',
});
tiles.addTo(map);
setTimeout(() => map.invalidateSize(), 200);

function markInteraction() {
  userHasInteracted = true;
  if (interactionTimeoutId) {
    clearTimeout(interactionTimeoutId);
  }
  interactionTimeoutId = setTimeout(() => {
    userHasInteracted = false;
  }, INTERACTION_TIMEOUT);
}

map.on('movestart', markInteraction);
map.on('zoomstart', markInteraction);

/**
 * Crear un ícono de marcador basado en el estado de alarma.
 */
function buildIcon(alarma) {
  const iconUrl = alarma === 1
    ? 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-red.png'
    : 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-green.png';

  return L.icon({
    iconUrl,
    shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
    iconSize: [25, 41],
    iconAnchor: [12, 41],
    popupAnchor: [1, -34],
    shadowSize: [41, 41],
  });
}

/**
 * Construir el HTML del popup para cada marcador.
 */
function buildPopup(reporte) {
  const estado = reporte.alarma === 1 ? '🔴 Alarma' : '🟢 Normal';
  const origen = reporte.origen === 'app_movil' 
    ? '<span class="badge bg-primary"><i class="bi bi-phone-fill"></i> App Móvil</span>' 
    : '<span class="badge bg-danger"><i class="bi bi-exclamation-triangle-fill"></i> Botón Pánico</span>';
  const usuario = reporte.usuario_nombre ? `<div><strong>Usuario:</strong> ${reporte.usuario_nombre}</div>` : '';
  const tipoEmergencia = reporte.tipo_emergencia ? `<div><strong>Tipo:</strong> ${reporte.tipo_emergencia}</div>` : '';
  return `
    <div class="small">
      <div class="fw-semibold mb-1">${estado}</div>
      <div class="mb-1">${origen}</div>
      <div><strong>Fecha:</strong> ${reporte.fecha}</div>
      ${usuario}
      ${tipoEmergencia}
      <div><strong>Lat:</strong> ${Number(reporte.latitud).toFixed(6)}</div>
      <div><strong>Lon:</strong> ${Number(reporte.longitud).toFixed(6)}</div>
      <div><strong>Alt:</strong> ${Number(reporte.altitud).toFixed(1)} m</div>
      <div><strong>Nota:</strong> ${reporte.nota || '—'}</div>
    </div>
  `;
}

/**
 * Limpiar y volver a dibujar los marcadores en el mapa.
 */
function renderMarkers(reportes, { forceFit = false } = {}) {
  markers.forEach((marker) => map.removeLayer(marker));
  markers.clear();
  if (polylineLayer) {
    map.removeLayer(polylineLayer);
    polylineLayer = null;
  }

  const shouldAutoFitBase = forceFit || !userHasInteracted;

  if (!reportes.length) {
    if (shouldAutoFitBase) {
    map.setView([0, 0], 2);
    }
    map.invalidateSize();
    if (mapEmpty) mapEmpty.classList.remove('d-none');
    return;
  }

  const markerList = [];
  reportes.forEach((reporte) => {
    if (Number(reporte.latitud) === 0 && Number(reporte.longitud) === 0) {
      return;
    }
    const marker = L.marker([reporte.latitud, reporte.longitud], {
      icon: buildIcon(reporte.alarma),
    });
    marker.bindPopup(buildPopup(reporte));
    marker.addTo(map);
    markers.set(String(reporte.id), marker);
    markerList.push(marker);
  });

  if (!markerList.length) {
    if (shouldAutoFitBase) {
      map.setView(DEFAULT_CENTER, 14);
    }
    requestAnimationFrame(() => map.invalidateSize());
    if (mapEmpty) mapEmpty.classList.remove('d-none');
    return;
  }

  const shouldAutoFit = shouldAutoFitBase;

  if (markerList.length > 1) {
    const routeCoords = markerList.map((marker) => [marker.getLatLng().lat, marker.getLatLng().lng]);
    if (routeCoords.length > 1) {
      polylineLayer = L.polyline(routeCoords, { color: '#0d6efd', weight: 3, opacity: 0.7 });
      polylineLayer.addTo(map);
    }
    if (shouldAutoFit) {
      const group = L.featureGroup(markerList);
      map.fitBounds(group.getBounds().pad(0.2));
    }
  } else if (markerList.length === 1 && shouldAutoFit) {
    const { lat, lng } = markerList[0].getLatLng();
    map.setView([lat || 0, lng || 0], lat === 0 && lng === 0 ? 3 : 16);
  }

  requestAnimationFrame(() => map.invalidateSize());
  if (mapEmpty) mapEmpty.classList.toggle('d-none', markerList.length > 0);
}

/**
 * Renderizar el contenido de las tablas laterales.
 */
function renderTable(reportes) {
  // Tabla: Todos
  if (tableBodyTodos) {
    tableBodyTodos.innerHTML = '';
    if (!reportes.length) {
      tableBodyTodos.innerHTML = `
        <tr>
          <td colspan="4" class="text-center text-muted py-4">Sin registros</td>
        </tr>
      `;
    } else {
      const fragment = document.createDocumentFragment();
      reportes.forEach((reporte) => {
        const row = document.createElement('tr');
        row.dataset.id = reporte.id;
        row.dataset.lat = reporte.latitud;
        row.dataset.lon = reporte.longitud;
        row.classList.add(reporte.alarma === 1 ? 'table-danger' : 'table-success');
        const origen = reporte.origen === 'app_movil' 
          ? '<span class="badge bg-primary"><i class="bi bi-phone-fill"></i> App</span>' 
          : '<span class="badge bg-danger"><i class="bi bi-exclamation-triangle-fill"></i> Botón</span>';
        const estado = reporte.alarma === 1 
          ? '<span class="status-pill bg-danger-subtle text-danger-emphasis"><span class="dot alarm"></span> Alarma</span>'
          : '<span class="status-pill bg-success-subtle text-success-emphasis"><span class="dot normal"></span> Normal</span>';
        row.innerHTML = `
          <td class="small">${reporte.fecha}</td>
          <td class="small">${origen}</td>
          <td class="fw-semibold">${estado}</td>
          <td class="small text-muted">${reporte.nota || '—'}</td>
        `;
        row.addEventListener('click', () => focusMarker(reporte.id));
        fragment.appendChild(row);
      });
      tableBodyTodos.appendChild(fragment);
    }
  }

  // Tabla: Botón Pánico
  if (tableBodyBoton) {
    tableBodyBoton.innerHTML = '';
    const reportesBoton = reportes.filter(r => (r.origen || 'boton_panico') === 'boton_panico');
    if (!reportesBoton.length) {
      tableBodyBoton.innerHTML = `
        <tr>
          <td colspan="3" class="text-center text-muted py-4">No hay reportes de botón de pánico</td>
        </tr>
      `;
    } else {
      const fragment = document.createDocumentFragment();
      reportesBoton.forEach((reporte) => {
        const row = document.createElement('tr');
        row.dataset.id = reporte.id;
        row.dataset.lat = reporte.latitud;
        row.dataset.lon = reporte.longitud;
        row.classList.add(reporte.alarma === 1 ? 'table-danger' : 'table-success');
        const estado = reporte.alarma === 1 
          ? '<span class="status-pill bg-danger-subtle text-danger-emphasis"><span class="dot alarm"></span> Alarma</span>'
          : '<span class="status-pill bg-success-subtle text-success-emphasis"><span class="dot normal"></span> Normal</span>';
        row.innerHTML = `
          <td class="small">${reporte.fecha}</td>
          <td class="fw-semibold">${estado}</td>
          <td class="small text-muted">${reporte.nota || '—'}</td>
        `;
        row.addEventListener('click', () => focusMarker(reporte.id));
        fragment.appendChild(row);
      });
      tableBodyBoton.appendChild(fragment);
    }
  }

  // Tabla: App Móvil
  if (tableBodyApp) {
    tableBodyApp.innerHTML = '';
    const reportesApp = reportes.filter(r => r.origen === 'app_movil');
    if (!reportesApp.length) {
      tableBodyApp.innerHTML = `
        <tr>
          <td colspan="5" class="text-center text-muted py-4">No hay reportes de app móvil</td>
        </tr>
      `;
    } else {
      const fragment = document.createDocumentFragment();
      reportesApp.forEach((reporte) => {
        const row = document.createElement('tr');
        row.dataset.id = reporte.id;
        row.dataset.lat = reporte.latitud;
        row.dataset.lon = reporte.longitud;
        row.classList.add(reporte.alarma === 1 ? 'table-danger' : 'table-success');
        const estado = reporte.alarma === 1 
          ? '<span class="status-pill bg-danger-subtle text-danger-emphasis"><span class="dot alarm"></span> Alarma</span>'
          : '<span class="status-pill bg-success-subtle text-success-emphasis"><span class="dot normal"></span> Normal</span>';
        const usuario = reporte.usuario_nombre 
          ? `<span class="badge bg-info">${reporte.usuario_nombre}</span>` 
          : '<span class="text-muted">—</span>';
        const tipo = reporte.tipo_emergencia 
          ? `<span class="badge bg-secondary">${reporte.tipo_emergencia}</span>` 
          : '<span class="text-muted">—</span>';
        row.innerHTML = `
          <td class="small">${reporte.fecha}</td>
          <td class="small">${usuario}</td>
          <td class="small">${tipo}</td>
          <td class="fw-semibold">${estado}</td>
          <td class="small text-muted">${reporte.nota || '—'}</td>
        `;
        row.addEventListener('click', () => focusMarker(reporte.id));
        fragment.appendChild(row);
      });
      tableBodyApp.appendChild(fragment);
    }
  }
}

/**
 * Actualizar métricas de tarjetas superiores.
 */
function updateStats(reportes) {
  const total = reportes.length;
  const alarmas = reportes.filter((r) => r.alarma === 1).length;
  const ultimo = reportes[0] || null;

  if (statTotal) {
    statTotal.textContent = total;
  }

  if (statAlarmas) {
    statAlarmas.textContent = alarmas;
  }

  if (statEstado) {
    if (!ultimo) {
      statEstado.textContent = 'Sin datos';
      statEstado.classList.remove('text-danger', 'text-success');
    } else if (ultimo.alarma === 1) {
      statEstado.textContent = 'Alarma';
      statEstado.classList.add('text-danger');
      statEstado.classList.remove('text-success');
    } else {
      statEstado.textContent = 'Normal';
      statEstado.classList.add('text-success');
      statEstado.classList.remove('text-danger');
    }
  }

  if (statPosicion) {
    if (!ultimo || (Number(ultimo.latitud) === 0 && Number(ultimo.longitud) === 0)) {
      statPosicion.textContent = '—';
    } else {
      statPosicion.textContent = `${Number(ultimo.latitud).toFixed(5)}, ${Number(ultimo.longitud).toFixed(5)}`;
    }
  }
}

/**
 * Centrar el mapa en el marcador seleccionado desde la tabla.
 */
function focusMarker(id) {
  const marker = markers.get(String(id));
  if (marker) {
    const { lat, lng } = marker.getLatLng();
    map.setView([lat, lng], 17);
    marker.openPopup();
    return;
  }

  // Buscar en todas las tablas
  const allTables = [tableBodyTodos, tableBodyBoton, tableBodyApp].filter(Boolean);
  for (const tableBody of allTables) {
    const row = tableBody.querySelector(`tr[data-id="${id}"]`);
    if (row) {
      const lat = Number(row.dataset.lat || 0);
      const lon = Number(row.dataset.lon || 0);
      if (lat !== 0 || lon !== 0) {
        map.setView([lat, lon], 16);
      } else {
        console.warn('Este reporte no contiene coordenadas válidas.');
      }
      return;
    }
  }
}

/**
 * Mostrar u ocultar el indicador de carga del botón.
 */
function setLoading(isLoading) {
  if (!spinner) return;
  spinner.classList.toggle('d-none', !isLoading);
  btnActualizar.disabled = isLoading;
}

/**
 * Obtener los reportes desde el backend y refrescar la interfaz.
 */
async function loadReportes(forceFit = false) {
  setLoading(true);
  try {
    const response = await fetch('/api/reportes');
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const data = await response.json();
    const reportes = data.reportes || [];
    const latestId = reportes.length ? reportes[0].id : null;
    const hasNewerData = latestId !== lastLatestId;
    const shouldForce = forceFit || (hasNewerData && !userHasInteracted);
    renderMarkers(reportes, { forceFit: shouldForce });
    if (hasNewerData && reportes.length) {
      mostrarAlertaNuevoReporte(reportes[0]);
    }
    lastLatestId = latestId;
    renderTable(reportes);
    updateStats(reportes);
    if (reportes[0] && ultimaFechaLabel) {
      ultimaFechaLabel.textContent = reportes[0].fecha;
    }
  } catch (error) {
    console.error('Fallo al actualizar los reportes', error);
  } finally {
    setLoading(false);
  }
}

// Inicializar interfaz con los datos precargados.
renderMarkers(initialReportes, { forceFit: true });
renderTable(initialReportes);
updateStats(initialReportes);

// Configurar eventos y temporizador.
if (btnActualizar) {
  btnActualizar.addEventListener('click', () => {
    if (interactionTimeoutId) {
      clearTimeout(interactionTimeoutId);
      interactionTimeoutId = null;
    }
    userHasInteracted = false;
    loadReportes(true);
  });
}

setInterval(() => loadReportes(false), 5000);

function mostrarAlertaNuevoReporte(reporte) {
  if (typeof Swal === 'undefined') return;
  const esAlarma = reporte.alarma === 1;
  const titulo = esAlarma ? 'Alarma recibida' : 'Reporte registrado';
  const icono = esAlarma ? 'error' : 'info';
  const fecha = new Date(reporte.fecha).toLocaleString();
  const lat = Number(reporte.latitud);
  const lon = Number(reporte.longitud);

  Swal.fire({
    title: titulo,
    html: `
      <div class="text-start">
        <p class="mb-1"><strong>Fecha:</strong> ${fecha}</p>
        <p class="mb-1"><strong>Lat:</strong> ${lat ? lat.toFixed(5) : 'No disponible'}</p>
        <p class="mb-1"><strong>Lon:</strong> ${lon ? lon.toFixed(5) : 'No disponible'}</p>
        <p class="mb-0"><strong>Nota:</strong> ${reporte.nota || '—'}</p>
      </div>
    `,
    icon: icono,
    confirmButtonText: 'Entendido',
    confirmButtonColor: esAlarma ? '#dc3545' : '#0d6efd',
    backdrop: true,
  });
}
