"use strict";

//Logica para la pantalla Mis Horarios 

let horariosLista = [];
let ofertasCatalogo = [];
let ofertasCargando = false;
let ofertasSeleccionadasSet = new Set();
let modalHorarioObj = null;

document.addEventListener("DOMContentLoaded", () => {
  renderNavbar("horarios");
  modalHorarioObj = new bootstrap.Modal(document.getElementById("modalHorario"));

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
      const porcentajeCreditos = Math.min(100, Math.round((m.totalCreditos / m.limiteCreditos) * 100));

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
                <div class="us-kpi-number">${m.totalCreditos} <span class="fs-6 fw-normal text-secondary">/ ${m.limiteCreditos}</span></div>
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

            <div class="progress mb-3" style="height: 6px;">
              <div class="progress-bar bg-primary" style="width: ${porcentajeCreditos}%"></div>
            </div>

            <div class="row g-2 mb-3 flex-grow-1">
              ${materiasHtml || '<p class="text-secondary small">Sin materias asignadas todavía.</p>'}
            </div>

            <p class="small text-secondary mb-3">${m.resumen}</p>

            <div class="d-flex flex-wrap gap-2 pt-2 border-top">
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
