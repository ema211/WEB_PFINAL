"use strict";

//Logica para la pantalla Mis Horarios 

let horariosLista = [];
let ofertasCatalogo = [];
let ofertasCargando = false;
let ofertasSeleccionadasSet = new Set();
let modalHorarioObj = null;
let modalPreviewObj = null;
let horarioEnPreview = null;

document.addEventListener("DOMContentLoaded", () => {
  renderNavbar("horarios");
  modalHorarioObj = new bootstrap.Modal(document.getElementById("modalHorario"));
  modalPreviewObj = new bootstrap.Modal(document.getElementById("modalPreviewHorario"));

  configurarEventos();
  verificarSesionYCargar();
});

function mostrarAlerta(mensaje, tipo = "success") {
  const box = document.getElementById("alert-box");
  box.className = `alert alert-${tipo} alert-dismissible fade show`;
  box.innerHTML = `${mensaje}<button type="button" class="btn-close" data-bs-dismiss="alert"></button>`;
}

function configurarEventos() {
  // Login rápido cuando el usuario aún no inicia sesión
  const quickForm = document.getElementById("quick-login-form");
  quickForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      const correo = document.getElementById("quick-correo").value.trim();
      const password = document.getElementById("quick-password").value;
      const data = await apiFetch("/login", {
        method: "POST",
        body: JSON.stringify({ correo, password })
      });
      saveSession(data.token, data.user);
      renderNavbar("horarios");
      verificarSesionYCargar();
    } catch (err) {
      mostrarAlerta(err.message, "danger");
    }
  });

  document.getElementById("btn-abrir-nuevo").addEventListener("click", () => abrirModalNuevo());
  document.getElementById("btn-empty-nuevo").addEventListener("click", () => abrirModalNuevo());
  document.getElementById("input-buscar").addEventListener("input", renderizarHorarios);
  document.getElementById("select-estado").addEventListener("change", renderizarHorarios);
  document.getElementById("modal-buscar-oferta").addEventListener("input", () => pintarCheckboxesOfertas());
  document.getElementById("form-horario").addEventListener("submit", guardarHorarioForm);
  document.getElementById("btn-exportar-pdf").addEventListener("click", imprimirPreviewHorario);
  document.getElementById("btn-exportar-ics").addEventListener("click", exportarPreviewICS);
}

async function verificarSesionYCargar() {
  const loginSection = document.getElementById("login-required-section");
  const contentSection = document.getElementById("horarios-content");

  if (!getToken()) {
    loginSection.classList.remove("d-none");
    contentSection.classList.add("d-none");
    return;
  }

  loginSection.classList.add("d-none");
  contentSection.classList.remove("d-none");

  await Promise.all([cargarHorarios(), cargarOfertas()]);

  // Si llega con ?nuevo=1 desde el Comparador, abrir modal directo
  const params = new URLSearchParams(window.location.search);
  if (params.get("nuevo") === "1") {
    abrirModalNuevo();
  }
}

async function cargarHorarios() {
  try {
    horariosLista = await apiFetch("/horarios");
    renderizarHorarios();
  } catch (err) {
    if (err.status === 401) {
      clearSession();
      verificarSesionYCargar();
      return;
    }
    mostrarAlerta(`Error al cargar horarios: ${err.message}`, "danger");
  }
}

async function cargarOfertas() {
  ofertasCargando = true;
  try {
    const res = await apiFetch("/ofertas");
    ofertasCatalogo = Array.isArray(res) ? res : (res.data || []);
  } catch (err) {
    console.error("No se pudieron cargar ofertas:", err);
  } finally {
    ofertasCargando = false;
    // Si el modal ya estaba abierto mientras cargaban, lo actualizamos al instante
    const modalEl = document.getElementById("modalHorario");
    if (modalEl && modalEl.classList.contains("show")) {
      pintarCheckboxesOfertas();
    }
  }
}

function renderizarHorarios() {
  const grid = document.getElementById("horarios-grid");
  const empty = document.getElementById("empty-state");
  const contador = document.getElementById("contador-horarios");

  const query = document.getElementById("input-buscar").value.trim().toLowerCase();
  const estadoFiltro = document.getElementById("select-estado").value;

  const filtrados = horariosLista.filter((h) => {
    const coincideTexto =
      !query ||
      h.nombre.toLowerCase().includes(query) ||
      (h.etiqueta || "").toLowerCase().includes(query);
    const coincideEstado = estadoFiltro === "todos" || h.estado === estadoFiltro;
    return coincideTexto && coincideEstado;
  });

  contador.textContent = `${filtrados.length} horario(s)`;

  if (filtrados.length === 0) {
    grid.innerHTML = "";
    empty.classList.remove("d-none");
    return;
  }

  empty.classList.add("d-none");

  grid.innerHTML = filtrados
    .map((h) => {
      const m = h.metricas;
      const sinCruces = !h.cruces.tieneCruces;

      const materiasHtml = (h.ofertas || [])
        .map((o, idx) => {
          const asig = o.idAsignatura || {};
          return `
            <div class="col-6">
              <div class="us-materia-chip color-${idx % 5}">
                <div class="fw-semibold small text-truncate">${asig.nombre || "Asignatura"}</div>
                <div class="text-secondary" style="font-size: 0.75rem;">${asig.clave || ""} · ${asig.creditos || 0} cr</div>
              </div>
            </div>
          `;
        })
        .join("");

      return `
        <div class="col-lg-6">
          <div class="us-card p-4 h-100 d-flex flex-column">
            <div class="d-flex justify-content-between align-items-start gap-2 mb-3">
              <div>
                <h2 class="h5 fw-bold mb-1">${h.nombre}</h2>
                <div class="d-flex align-items-center gap-2">
                  <span class="us-tag-pill">${h.etiqueta || "Personalizado"}</span>
                  <span class="badge bg-light text-secondary border">${h.estado === "guardado" ? "Guardado" : "Borrador"}</span>
                </div>
              </div>
              <span class="${sinCruces ? "us-badge-ok" : "us-badge-error"}">
                <i class="bi ${sinCruces ? "bi-check-circle" : "bi-exclamation-triangle"} me-1"></i>
                ${sinCruces ? "Sin cruces" : `${h.cruces.totalCruces} cruce(s)`}
              </span>
            </div>

            <div class="row g-3 mb-3">
              <div class="col-4">
                <div class="us-kpi-number">${m.totalCreditos}</div>
                <div class="small text-secondary">Créditos (${m.totalMaterias} mat.)</div>
              </div>
              <div class="col-4">
                <div class="us-kpi-number">${m.diasLibres.cantidad}</div>
                <div class="small text-secondary">Días libres</div>
              </div>
              <div class="col-4">
                <div class="us-kpi-number">${m.horasSemana}h</div>
                <div class="small text-secondary">Clase / semana</div>
              </div>
            </div>

            <div class="row g-2 mb-3 flex-grow-1">
              ${materiasHtml || '<p class="text-secondary small">Sin materias asignadas todavía.</p>'}
            </div>

            <p class="small text-secondary mb-3">${m.resumen}</p>

            <div class="d-flex flex-wrap gap-2 pt-2 border-top">
              <button class="btn btn-us-primary btn-sm" onclick="abrirPreviewHorario('${h._id}')">
                <i class="bi bi-eye me-1"></i> Ver horario
              </button>
              <a href="/constructor.html?id=${h._id}" class="btn btn-us-indigo btn-sm">
                <i class="bi bi-calendar2-week me-1"></i> Constructor
              </a>
              <button class="btn btn-outline-secondary btn-sm" onclick="abrirModalEditar('${h._id}')">
                <i class="bi bi-pencil me-1"></i> Editar
              </button>
              <a href="/comparador.html?h1=${h._id}" class="btn btn-outline-primary btn-sm">
                <i class="bi bi-columns-gap me-1"></i> Comparar
              </a>
              <button class="btn btn-outline-secondary btn-sm" onclick="clonarHorario('${h._id}')">
                <i class="bi bi-files me-1"></i> Duplicar
              </button>
              <button class="btn btn-outline-danger btn-sm ms-auto" onclick="eliminarHorario('${h._id}', '${h.nombre.replace(/'/g, "")}')">
                <i class="bi bi-trash me-1"></i> Eliminar
              </button>
            </div>
          </div>
        </div>
      `;
    })
    .join("");
}

function normalizarTexto(txt) {
  return String(txt || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function pintarCheckboxesOfertas(seleccionadasIds = null) {
  const cont = document.getElementById("lista-ofertas-check");
  if (Array.isArray(seleccionadasIds)) {
    ofertasSeleccionadasSet = new Set(seleccionadasIds.map(String));
  }

  if (ofertasCargando && ofertasCatalogo.length === 0) {
    cont.innerHTML = '<p class="text-secondary small m-2">Cargando ofertas disponibles...</p>';
    return;
  }

  if (ofertasCatalogo.length === 0) {
    cont.innerHTML = '<p class="text-secondary small m-2">No hay ofertas disponibles.</p>';
    return;
  }

  const inputFiltro = document.getElementById("modal-buscar-oferta");
  const filtro = normalizarTexto(inputFiltro ? inputFiltro.value.trim() : "");

  // Mostrar primero las seleccionadas y luego hasta 80 coincidencias para mantener el modal ágil
  const coincidencias = ofertasCatalogo.filter((o) => {
    if (!filtro) return true;
    const asig = o.idAsignatura || {};
    const texto = normalizarTexto(`${asig.clave || ""} ${asig.nombre || ""} ${o.profesor || ""} ${o.seccion || ""}`);
    return texto.includes(filtro);
  });

  const ordenadas = [
    ...coincidencias.filter((o) => ofertasSeleccionadasSet.has(String(o._id))),
    ...coincidencias.filter((o) => !ofertasSeleccionadasSet.has(String(o._id)))
  ];

  const visibles = ordenadas.slice(0, 80);

  if (visibles.length === 0) {
    cont.innerHTML = '<p class="text-secondary small m-2">Sin coincidencias para esa búsqueda.</p>';
    return;
  }

  const avisoExtra =
    ordenadas.length > visibles.length
      ? `<p class="text-secondary small m-2">Mostrando ${visibles.length} de ${ordenadas.length} ofertas. Escribe en el buscador para filtrar.</p>`
      : "";

  cont.innerHTML =
    avisoExtra +
    visibles
      .map((o) => {
        const asig = o.idAsignatura || {};
        const horarioTxt = (o.horarios || [])
          .map((b) => {
            if (b.modalidadSesion === "asincrona" || b.dia === "Sábado") return "Asíncrono";
            const tag = b.modalidadSesion === "en_linea" ? "En línea" : (b.salon || "");
            return `${b.dia.slice(0, 3)} ${b.horaInicio}-${b.horaFin}${tag ? " (" + tag + ")" : ""}`;
          })
          .join(" / ");
        const modLabel = o.modalidad || "Presencial";
        const modCls =
          modLabel === "En línea"
            ? "us-mod-en-linea"
            : modLabel === "Asíncrona"
            ? "us-mod-asincrona"
            : modLabel.startsWith("Mixta")
            ? "us-mod-mixta"
            : "us-mod-presencial";
        const checked = ofertasSeleccionadasSet.has(String(o._id)) ? "checked" : "";

        return `
          <label class="d-flex align-items-start gap-2 p-2 border-bottom mb-0" style="cursor: pointer;">
            <input type="checkbox" class="form-check-input mt-1 oferta-check" value="${o._id}" ${checked} />
            <div class="flex-grow-1 small">
              <div class="d-flex flex-wrap justify-content-between align-items-center gap-1">
                <span class="fw-semibold">${asig.clave || ""} - ${asig.nombre || ""} <span class="text-secondary fw-normal">(${asig.creditos || 0} cr · ${o.seccion || ""})</span></span>
                <span class="us-mod-badge ${modCls}">${modLabel}</span>
              </div>
              <div class="text-secondary">${o.profesor} · ${horarioTxt}</div>
            </div>
          </label>
        `;
      })
      .join("");

  cont.querySelectorAll(".oferta-check").forEach((chk) => {
    chk.addEventListener("change", () => {
      if (chk.checked) {
        ofertasSeleccionadasSet.add(chk.value);
      } else {
        ofertasSeleccionadasSet.delete(chk.value);
      }
    });
  });
}

function abrirModalNuevo() {
  document.getElementById("modalHorarioTitle").textContent = "Crear Nuevo Horario";
  document.getElementById("horario-id").value = "";
  document.getElementById("horario-nombre").value = "";
  document.getElementById("horario-etiqueta").value = "Personalizado";
  document.getElementById("horario-estado").value = "guardado";
  document.getElementById("modal-buscar-oferta").value = "";
  document.getElementById("modal-error").classList.add("d-none");
  pintarCheckboxesOfertas([]);
  modalHorarioObj.show();
}

function abrirModalEditar(id) {
  const h = horariosLista.find((item) => item._id === id);
  if (!h) return;

  document.getElementById("modalHorarioTitle").textContent = "Editar Horario";
  document.getElementById("horario-id").value = h._id;
  document.getElementById("horario-nombre").value = h.nombre;
  document.getElementById("horario-etiqueta").value = h.etiqueta || "";
  document.getElementById("horario-estado").value = h.estado || "guardado";
  document.getElementById("modal-buscar-oferta").value = "";
  document.getElementById("modal-error").classList.add("d-none");

  const idsActuales = (h.ofertas || []).map((o) => o._id || o);
  pintarCheckboxesOfertas(idsActuales);
  modalHorarioObj.show();
}

async function guardarHorarioForm(e) {
  e.preventDefault();
  const errorBox = document.getElementById("modal-error");
  errorBox.classList.add("d-none");

  const id = document.getElementById("horario-id").value;
  const ofertas = Array.from(ofertasSeleccionadasSet);

  const payload = {
    nombre: document.getElementById("horario-nombre").value.trim(),
    etiqueta: document.getElementById("horario-etiqueta").value.trim() || "Personalizado",
    estado: document.getElementById("horario-estado").value,
    ofertas
  };

  try {
    if (id) {
      await apiFetch(`/horarios/${id}`, { method: "PUT", body: JSON.stringify(payload) });
      mostrarAlerta("Horario actualizado correctamente.", "success");
    } else {
      await apiFetch("/horarios", { method: "POST", body: JSON.stringify(payload) });
      mostrarAlerta("Horario creado correctamente.", "success");
    }
    modalHorarioObj.hide();
    await cargarHorarios();
  } catch (err) {
    let detalle = err.message;
    if (err.data && Array.isArray(err.data.cruces) && err.data.cruces.length > 0) {
      detalle += " (" + err.data.cruces.map((c) => c.mensaje).join("; ") + ")";
    }
    errorBox.textContent = detalle;
    errorBox.classList.remove("d-none");
  }
}

async function clonarHorario(id) {
  try {
    await apiFetch(`/horarios/${id}/clonar`, { method: "POST", body: JSON.stringify({}) });
    mostrarAlerta("Horario duplicado correctamente.", "success");
    await cargarHorarios();
  } catch (err) {
    mostrarAlerta(`No se pudo duplicar: ${err.message}`, "danger");
  }
}

async function eliminarHorario(id, nombre) {
  if (!confirm(`¿Seguro que deseas eliminar "${nombre}"?`)) return;
  try {
    await apiFetch(`/horarios/${id}`, { method: "DELETE" });
    mostrarAlerta("Horario eliminado.", "info");
    await cargarHorarios();
  } catch (err) {
    mostrarAlerta(`No se pudo eliminar: ${err.message}`, "danger");
  }
}

function horaAMinutosPreview(horaStr) {
  const [hh, mm] = String(horaStr || "07:00").split(":").map(Number);
  return (hh || 0) * 60 + (mm || 0);
}

function abrirPreviewHorario(id) {
  const h = horariosLista.find((item) => item._id === id);
  if (!h) return;

  horarioEnPreview = h;
  const m = h.metricas;
  const sinCruces = !h.cruces.tieneCruces;
  const diasSemana = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes"];
  const bloquesPorDia = { Lunes: [], Martes: [], Miércoles: [], Jueves: [], Viernes: [] };
  const asincronas = [];

  (h.ofertas || []).forEach((oferta, idx) => {
    const asig = oferta.idAsignatura || {};
    (oferta.horarios || []).forEach((b) => {
      const durH = Number(((horaAMinutosPreview(b.horaFin) - horaAMinutosPreview(b.horaInicio)) / 60).toFixed(1));
      if (b.modalidadSesion === "asincrona" || b.dia === "Sábado") {
        asincronas.push({
          clave: asig.clave || "",
          nombre: asig.nombre || "Materia",
          profesor: oferta.profesor || "",
          hrs: durH
        });
        return;
      }
      if (bloquesPorDia[b.dia]) {
        bloquesPorDia[b.dia].push({
          clave: asig.clave || "",
          nombre: asig.nombre || "Materia",
          profesor: oferta.profesor || "",
          seccion: oferta.seccion || "",
          horaInicio: b.horaInicio,
          horaFin: b.horaFin,
          salon: b.salon || oferta.aula || "",
          modalidadSesion: b.modalidadSesion || "presencial",
          colorIdx: idx % 5
        });
      }
    });
  });

  // Columna de horas 07:00 a 20:00 (14 bloques * 44px = 616px)
  let horasHtml = "";
  for (let hr = 7; hr < 21; hr++) {
    horasHtml += `<div class="us-preview-hour">${String(hr).padStart(2, "0")}:00</div>`;
  }

  const diasHtml = diasSemana
    .map((dia) => {
      const lista = bloquesPorDia[dia];
      if (lista.length === 0) {
        return `
          <div class="us-preview-day-col">
            <div class="us-day-free">
              <i class="bi bi-cup-hot fs-5"></i>
              <span>Día libre</span>
            </div>
          </div>
        `;
      }

      const bloquesHtml = lista
        .map((b) => {
          const topPx = Math.max(0, ((horaAMinutosPreview(b.horaInicio) - 420) / 60) * 44);
          const heightPx = Math.max(32, ((horaAMinutosPreview(b.horaFin) - horaAMinutosPreview(b.horaInicio)) / 60) * 44 - 4);
          const isOnline = b.modalidadSesion === "en_linea";
          const cls = isOnline ? "mod-en_linea" : `color-${b.colorIdx}`;
          const loc = isOnline
            ? '<i class="bi bi-camera-video me-1"></i>En línea'
            : `<i class="bi bi-building me-1"></i>${b.salon || "Presencial"}`;

          return `
            <div class="us-class-block ${cls}" style="top:${topPx}px;height:${heightPx}px;font-size:0.76rem;">
              <div class="fw-bold text-truncate">${b.clave} · ${b.nombre}</div>
              <div>${b.horaInicio}–${b.horaFin} · ${loc}</div>
              <div class="text-truncate" style="opacity:0.85;">${b.profesor}</div>
            </div>
          `;
        })
        .join("");

      return `<div class="us-preview-day-col">${bloquesHtml}</div>`;
    })
    .join("");

  const asyncHtml =
    asincronas.length > 0
      ? `<div class="us-async-tray mb-4">
          <div class="fw-semibold small mb-2" style="color:#5b21b6;">
            <i class="bi bi-clock-history me-1"></i> Trabajo Asíncrono (sin horario fijo)
          </div>
          <div class="row g-2">
            ${asincronas
              .map(
                (a) => `<div class="col-md-6"><div class="us-async-card small"><strong>${a.clave} · ${a.nombre}</strong><div class="text-secondary">${a.profesor} · ${a.hrs} h/sem</div></div></div>`
              )
              .join("")}
          </div>
        </div>`
      : "";

  const filasTabla = (h.ofertas || [])
    .map((o) => {
      const asig = o.idAsignatura || {};
      const horarioStr = (o.horarios || [])
        .map((b) => {
          if (b.modalidadSesion === "asincrona" || b.dia === "Sábado") return "Asíncrono";
          const loc = b.modalidadSesion === "en_linea" ? "En línea" : (b.salon || o.aula || "");
          return `${b.dia.slice(0, 3)} ${b.horaInicio}–${b.horaFin}${loc ? ` (${loc})` : ""}`;
        })
        .join("<br>");

      return `
        <tr>
          <td class="fw-semibold">${asig.clave || ""}</td>
          <td>${asig.nombre || ""}</td>
          <td>${o.seccion || ""}</td>
          <td>${o.profesor || ""}</td>
          <td><span class="badge bg-light text-dark border">${o.modalidad || "Presencial"}</span></td>
          <td class="small">${horarioStr}</td>
          <td class="text-center fw-semibold">${asig.creditos || 0}</td>
        </tr>
      `;
    })
    .join("");

  document.getElementById("preview-titulo").textContent = `${h.nombre} (${h.etiqueta || "Personalizado"})`;
  document.getElementById("preview-subtitulo").textContent = `${h.periodo || "Verano 2027"} · ${m.totalMaterias} materias · ${m.totalCreditos} créditos · ${m.diasLibres.cantidad} día(s) libre(s)`;
  document.getElementById("preview-link-constructor").href = `/constructor.html?id=${h._id}`;

  document.getElementById("preview-horario-body").innerHTML = `
    <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
      <div class="d-flex flex-wrap gap-3 small">
        <span><strong>${m.totalCreditos}</strong> créditos</span>
        <span><strong>${m.totalMaterias}</strong> materias</span>
        <span><strong>${m.horasSemana} h</strong> / semana</span>
        <span><strong>${m.diasLibres.cantidad}</strong> día(s) libre(s)</span>
      </div>
      <span class="${sinCruces ? "us-badge-ok" : "us-badge-error"}">
        <i class="bi ${sinCruces ? "bi-check-circle" : "bi-exclamation-triangle"} me-1"></i>
        ${sinCruces ? "Sin cruces" : `${h.cruces.totalCruces} cruce(s)`}
      </span>
    </div>

    <div class="us-week-grid mb-3" style="overflow-x:auto;">
      <div style="min-width:680px;">
        <div class="us-week-header">
          <div>HORA</div>
          <div>Lunes</div>
          <div>Martes</div>
          <div>Miércoles</div>
          <div>Jueves</div>
          <div>Viernes</div>
        </div>
        <div class="us-week-body">
          <div class="us-hours-col">${horasHtml}</div>
          ${diasHtml}
        </div>
      </div>
    </div>

    ${asyncHtml}

    <h6 class="fw-bold mb-2">Detalle de materias y grupos</h6>
    <div class="table-responsive">
      <table class="table table-sm table-bordered align-middle small mb-0">
        <thead class="table-light">
          <tr>
            <th>Clave</th>
            <th>Asignatura</th>
            <th>Grupo</th>
            <th>Profesor</th>
            <th>Modalidad</th>
            <th>Horario y salón</th>
            <th class="text-center">Créditos</th>
          </tr>
        </thead>
        <tbody>${filasTabla || '<tr><td colspan="7" class="text-center text-secondary">Sin materias</td></tr>'}</tbody>
      </table>
    </div>
  `;

  modalPreviewObj.show();
}

function imprimirPreviewHorario() {
  document.body.classList.add("us-printing-preview");
  const limpiar = () => {
    document.body.classList.remove("us-printing-preview");
    window.removeEventListener("afterprint", limpiar);
  };
  window.addEventListener("afterprint", limpiar);
  window.print();
  // Fallback por si el navegador no dispara afterprint al cancelar
  setTimeout(limpiar, 1500);
}

function exportarPreviewICS() {
  if (!horarioEnPreview) return;

  const mapaDiaICS = {
    Lunes: { byday: "MO", offset: 0 },
    Martes: { byday: "TU", offset: 1 },
    Miércoles: { byday: "WE", offset: 2 },
    Jueves: { byday: "TH", offset: 3 },
    Viernes: { byday: "FR", offset: 4 }
  };

  // Lunes base de ejemplo (11 de enero 2027) para generar eventos semanales recurrentes
  const baseDate = new Date(2027, 0, 11);
  const pad = (n) => String(n).padStart(2, "0");
  const fmtDate = (d, hhmm) => {
    const [h, m] = hhmm.split(":");
    return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(h)}${pad(m)}00`;
  };

  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//UniSchedule//ITESO//ES",
    "CALSCALE:GREGORIAN"
  ];

  (horarioEnPreview.ofertas || []).forEach((o, idx) => {
    const asig = o.idAsignatura || {};
    (o.horarios || []).forEach((b, bIdx) => {
      if (b.modalidadSesion === "asincrona" || !mapaDiaICS[b.dia]) return;
      const info = mapaDiaICS[b.dia];
      const fecha = new Date(baseDate);
      fecha.setDate(baseDate.getDate() + info.offset);
      const loc = b.modalidadSesion === "en_linea" ? "En línea (Videoconferencia)" : (b.salon || o.aula || "ITESO");

      lines.push("BEGIN:VEVENT");
      lines.push(`UID:unischedule-${horarioEnPreview._id}-${idx}-${bIdx}@iteso.mx`);
      lines.push(`SUMMARY:${asig.clave || ""} - ${asig.nombre || "Clase"}`);
      lines.push(`LOCATION:${loc}`);
      lines.push(`DESCRIPTION:Profesor: ${o.profesor || ""} | Grupo: ${o.seccion || ""} | Modalidad: ${o.modalidad || "Presencial"}`);
      lines.push(`DTSTART:${fmtDate(fecha, b.horaInicio)}`);
      lines.push(`DTEND:${fmtDate(fecha, b.horaFin)}`);
      lines.push(`RRULE:FREQ=WEEKLY;BYDAY=${info.byday};COUNT=16`);
      lines.push("END:VEVENT");
    });
  });

  lines.push("END:VCALENDAR");

  const blob = new Blob([lines.join("\r\n")], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  const slug = (horarioEnPreview.nombre || "horario").toLowerCase().replace(/[^a-z0-9]+/g, "_");
  a.href = url;
  a.download = `${slug}_unischedule.ics`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
