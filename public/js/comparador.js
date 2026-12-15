"use strict";

//Logica para el comparador de horarios

const DIAS = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes"];
const HORA_INICIO_GRID = 7;  // 07:00
const HORA_FIN_GRID = 17;    // 17:00 (10 horas visibles)
const PX_POR_HORA = 36;

let horarios = [];
let idSeleccionado1 = "";
let idSeleccionado2 = "";

document.addEventListener("DOMContentLoaded", () => {
  renderNavbar("horarios");
  configurarEventos();
  verificarSesionYCargar();
});

function mostrarAlerta(mensaje, tipo = "success") {
  const box = document.getElementById("alert-box");
  box.className = `alert alert-${tipo} alert-dismissible fade show us-no-print`;
  box.innerHTML = `${mensaje}<button type="button" class="btn-close" data-bs-dismiss="alert"></button>`;
}

function configurarEventos() {
  document.getElementById("quick-login-form").addEventListener("submit", async (e) => {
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

  document.getElementById("select-horario-1").addEventListener("change", (e) => {
    idSeleccionado1 = e.target.value;
    renderizarComparacion();
  });

  document.getElementById("select-horario-2").addEventListener("change", (e) => {
    idSeleccionado2 = e.target.value;
    renderizarComparacion();
  });

  document.getElementById("btn-compartir").addEventListener("click", compartirResumen);
}

async function verificarSesionYCargar() {
  const loginSection = document.getElementById("login-required-section");
  const content = document.getElementById("comparador-content");

  if (!getToken()) {
    loginSection.classList.remove("d-none");
    content.classList.add("d-none");
    return;
  }

  loginSection.classList.add("d-none");
  content.classList.remove("d-none");
  await cargarHorarios();
}

async function cargarHorarios() {
  try {
    horarios = await apiFetch("/horarios");

    if (horarios.length === 0) {
      document.getElementById("empty-compare").classList.remove("d-none");
      document.getElementById("compare-cards").classList.add("d-none");
      document.getElementById("compare-table-section").classList.add("d-none");
      return;
    }

    document.getElementById("empty-compare").classList.add("d-none");
    document.getElementById("compare-cards").classList.remove("d-none");
    document.getElementById("compare-table-section").classList.remove("d-none");

    const params = new URLSearchParams(window.location.search);
    const paramH1 = params.get("h1");

    // Ordenamos para que Opción 1 quede primero si existe
    if (!idSeleccionado1 || !horarios.some((h) => h._id === idSeleccionado1)) {
      idSeleccionado1 =
        paramH1 && horarios.some((h) => h._id === paramH1)
          ? paramH1
          : horarios[0]._id;
    }

    if (!idSeleccionado2 || !horarios.some((h) => h._id === idSeleccionado2)) {
      const otro = horarios.find((h) => h._id !== idSeleccionado1);
      idSeleccionado2 = otro ? otro._id : horarios[0]._id;
    }

    poblarSelects();
    renderizarComparacion();
  } catch (err) {
    if (err.status === 401) {
      clearSession();
      verificarSesionYCargar();
      return;
    }
    mostrarAlerta(`Error al cargar horarios: ${err.message}`, "danger");
  }
}

function poblarSelects() {
  const s1 = document.getElementById("select-horario-1");
  const s2 = document.getElementById("select-horario-2");

  const opcionesHtml = horarios
    .map((h) => `<option value="${h._id}">${h.nombre} (${h.etiqueta || "Personalizado"})</option>`)
    .join("");

  s1.innerHTML = opcionesHtml;
  s2.innerHTML = opcionesHtml;
  s1.value = idSeleccionado1;
  s2.value = idSeleccionado2;
}

function horaAMinutos(horaStr) {
  const [hh, mm] = String(horaStr || "07:00").split(":").map(Number);
  return (hh || 0) * 60 + (mm || 0);
}

function construirGridSemanal(horario) {
  const ofertas = horario.ofertas || [];
  const bloquesPorDia = { Lunes: [], Martes: [], Miércoles: [], Jueves: [], Viernes: [] };
  const asincronas = [];

  ofertas.forEach((oferta, idx) => {
    const asig = oferta.idAsignatura || {};
    (oferta.horarios || []).forEach((b) => {
      if (b.modalidadSesion === "asincrona" || b.dia === "Sábado") {
        asincronas.push({
          clave: asig.clave || "",
          nombre: asig.nombre || "Materia",
          hrs: Number(((horaAMinutos(b.horaFin) - horaAMinutos(b.horaInicio)) / 60).toFixed(1))
        });
        return;
      }
      if (bloquesPorDia[b.dia]) {
        bloquesPorDia[b.dia].push({
          clave: asig.clave || "",
          nombre: asig.nombre || "Materia",
          horaInicio: b.horaInicio,
          horaFin: b.horaFin,
          modalidadSesion: b.modalidadSesion || "presencial",
          salon: b.salon || oferta.aula || "",
          colorIdx: idx % 5
        });
      }
    });
  });

  // Columna de horas 07:00 - 16:00
  let horasHtml = "";
  for (let h = HORA_INICIO_GRID; h < HORA_FIN_GRID; h++) {
    const label = `${String(h).padStart(2, "0")}:00`;
    horasHtml += `<div class="us-hour-label">${label}</div>`;
  }

  // Columnas de Lunes a Viernes
  const diasHtml = DIAS.map((dia) => {
    const lista = bloquesPorDia[dia];
    if (lista.length === 0) {
      return `
        <div class="us-day-col">
          <div class="us-day-free">
            <i class="bi bi-cup-hot fs-6"></i>
            <span>Día libre</span>
          </div>
        </div>
      `;
    }

    const bloquesHtml = lista
      .map((b) => {
        const inicioMin = horaAMinutos(b.horaInicio);
        const finMin = horaAMinutos(b.horaFin);
        const topPx = Math.max(0, ((inicioMin - HORA_INICIO_GRID * 60) / 60) * PX_POR_HORA);
        const heightPx = Math.max(26, ((finMin - inicioMin) / 60) * PX_POR_HORA - 4);

        const isOnline = b.modalidadSesion === "en_linea";
        const extraClass = isOnline ? "mod-en_linea" : `color-${b.colorIdx}`;
        const iconHtml = isOnline ? '<i class="bi bi-camera-video me-1"></i>' : "";

        return `
          <div class="us-class-block ${extraClass}" style="top: ${topPx}px; height: ${heightPx}px;" title="${b.clave} ${b.nombre} (${b.horaInicio}-${b.horaFin})">
            <div class="fw-bold">${iconHtml}${b.clave}</div>
            <div class="text-truncate">${b.nombre}</div>
            <div style="font-size: 0.64rem; opacity: 0.85;">${b.horaInicio}–${b.horaFin}</div>
          </div>
        `;
      })
      .join("");

    return `<div class="us-day-col">${bloquesHtml}</div>`;
  }).join("");

  const asyncHtml =
    asincronas.length > 0
      ? `<div class="us-async-tray py-2 px-3 mb-3 small">
          <div class="fw-semibold mb-1" style="color:#5b21b6;"><i class="bi bi-clock-history me-1"></i>Trabajo asíncrono (sin horario fijo)</div>
          <div class="d-flex flex-wrap gap-2">${asincronas
            .map((a) => `<span class="us-mod-badge us-mod-asincrona">${a.clave} · ${a.hrs}h</span>`)
            .join("")}</div>
        </div>`
      : "";

  return `
    <div class="us-week-grid mb-2">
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
    ${asyncHtml}
  `;
}

function construirTarjetaHorario(h) {
  const m = h.metricas;
  const sinCruces = !h.cruces.tieneCruces;
  const diasLibresTxt =
    m.diasLibres.cantidad > 0 ? m.diasLibres.dias.join(" y ") : "Clases de lunes a viernes";

  const listaMaterias = (h.ofertas || [])
    .map((o, idx) => {
      const asig = o.idAsignatura || {};
      return `
        <div class="col-6">
          <div class="us-materia-chip color-${idx % 5}">
            <div class="fw-semibold small text-truncate">${asig.nombre || "Asignatura"}</div>
            <div class="text-secondary" style="font-size: 0.74rem;">${asig.clave || ""} · ${asig.creditos || 0} créditos</div>
          </div>
        </div>
      `;
    })
    .join("");

  return `
    <div class="us-card p-4 h-100 d-flex flex-column">
      <div class="d-flex justify-content-between align-items-start gap-2 mb-3">
        <div>
          <h2 class="h5 fw-bold mb-1">${h.nombre}</h2>
          <button type="button" class="btn btn-link p-0 text-decoration-none us-no-print" onclick="editarEtiqueta('${h._id}', '${(h.etiqueta || "Personalizado").replace(/'/g, "")}')" title="Cambiar etiqueta">
            <span class="us-tag-pill">${h.etiqueta || "Personalizado"} <i class="bi bi-pencil-fill" style="font-size: 0.65rem;"></i></span>
          </button>
        </div>
        <span class="${sinCruces ? "us-badge-ok" : "us-badge-error"}">
          <i class="bi ${sinCruces ? "bi-check-circle" : "bi-exclamation-triangle"} me-1"></i>
          ${sinCruces ? "Sin cruces" : `${h.cruces.totalCruces} cruce(s)`}
        </span>
      </div>

      <div class="row g-2 mb-3">
        <div class="col-6">
          <div class="us-kpi-number">${m.totalCreditos} <span class="fs-6 fw-normal text-secondary">/ ${m.limiteCreditos} créditos</span></div>
          <div class="small text-secondary">Total inscrito · ${m.totalMaterias} materias</div>
        </div>
        <div class="col-6">
          <div class="us-kpi-number">${m.diasLibres.cantidad} <span class="fs-6 fw-normal text-secondary">días libres</span></div>
          <div class="small text-secondary">${diasLibresTxt}</div>
        </div>
      </div>

      <div class="d-flex justify-content-between small text-secondary mb-2">
        <span>Semana tipo · 07:00–17:00</span>
        <span>${m.horasSemana} h de clase / semana</span>
      </div>

      ${construirGridSemanal(h)}

      <div class="row g-1 mb-3 flex-grow-1">${listaMaterias}</div>

      <div class="d-flex flex-wrap gap-2 pt-2 border-top us-no-print">
        <a href="/constructor.html?id=${h._id}" class="btn btn-us-indigo btn-sm">
          <i class="bi bi-pencil me-1"></i> Editar en constructor
        </a>
        <button class="btn btn-outline-secondary btn-sm" onclick="duplicarHorario('${h._id}')">
          <i class="bi bi-files me-1"></i> Duplicar / Clonar
        </button>
        <button class="btn btn-outline-secondary btn-sm" onclick="window.print()">
          <i class="bi bi-download me-1"></i> Exportar PDF
        </button>
        <button class="btn btn-outline-danger btn-sm ms-auto" onclick="borrarHorario('${h._id}', '${h.nombre.replace(/'/g, "")}')">
          <i class="bi bi-trash me-1"></i> Eliminar
        </button>
      </div>

      <p class="small text-secondary mb-0 mt-2">${m.resumen}</p>
    </div>
  `;
}

function abreviarDias(listaDias) {
  if (!listaDias || listaDias.length === 0) return "";
  return " · " + listaDias.map((d) => d.slice(0, 3).toLowerCase() + ".").join(" y ");
}

function renderizarTablaComparativa(h1, h2) {
  const m1 = h1.metricas;
  const m2 = h2.metricas;

  document.getElementById("th-opcion-1").textContent = `${h1.nombre} · ${h1.etiqueta || ""}`;
  document.getElementById("th-opcion-2").textContent = `${h2.nombre} · ${h2.etiqueta || ""}`;
  document.getElementById("th-comparativa").textContent = `${(h2.etiqueta || "Opción 2").toUpperCase()} VS. ${(h1.etiqueta || "Opción 1").toUpperCase()}`;

  const sub =
    m1.totalCreditos === m2.totalCreditos && m1.totalMaterias === m2.totalMaterias
      ? `Las mismas ${m1.totalMaterias} materias y ${m1.totalCreditos} créditos. Dos formas distintas de organizar tu semana.`
      : `Comparando ${h1.nombre} (${m1.totalCreditos} cr) contra ${h2.nombre} (${m2.totalCreditos} cr).`;
  document.getElementById("tabla-subtitulo").textContent = sub;

  // Diferenciales (Opción 2 vs Opción 1)
  const diffCred = m2.totalCreditos - m1.totalCreditos;
  const txtCred =
    diffCred === 0
      ? '<span class="us-diff-neutral">Misma carga académica</span>'
      : `<span class="us-diff-neutral">${diffCred > 0 ? "+" : ""}${diffCred} créditos</span>`;

  const diffMadr = m1.madrugadas.cantidad - m2.madrugadas.cantidad;
  const txtMadr =
    diffMadr > 0
      ? `<span class="us-diff-good"><i class="bi bi-check2 me-1"></i>${diffMadr} madrugada(s) menos</span>`
      : diffMadr < 0
      ? `<span class="text-danger">${Math.abs(diffMadr)} madrugada(s) más</span>`
      : '<span class="us-diff-neutral">Igual número de madrugadas</span>';

  const diffHuecos = Number((m1.huecosHoras - m2.huecosHoras).toFixed(1));
  const txtHuecos =
    diffHuecos > 0
      ? `<span class="us-diff-good"><i class="bi bi-check2 me-1"></i>${diffHuecos} h de espera menos</span>`
      : diffHuecos < 0
      ? `<span class="text-danger">${Math.abs(diffHuecos)} h de espera más</span>`
      : '<span class="us-diff-neutral">Mismos huecos</span>';

  const diffLibres = m2.diasLibres.cantidad - m1.diasLibres.cantidad;
  const txtLibres =
    diffLibres > 0
      ? `<span class="us-diff-good"><i class="bi bi-check2 me-1"></i>${diffLibres} día(s) libre(s) más</span>`
      : diffLibres < 0
      ? `<span class="text-danger">${Math.abs(diffLibres)} día(s) libre(s) menos</span>`
      : '<span class="us-diff-neutral">Mismos días libres</span>';

  document.getElementById("tabla-comparativa-body").innerHTML = `
    <tr>
      <td><div class="fw-semibold">Total de créditos</div><div class="small text-secondary">Carga académica inscrita</div></td>
      <td>${m1.totalCreditos} créditos</td>
      <td class="fw-semibold">${m2.totalCreditos} créditos</td>
      <td>${txtCred}</td>
    </tr>
    <tr>
      <td><div class="fw-semibold">Madrugadas</div><div class="small text-secondary">Días con clases a las 07:00</div></td>
      <td>${m1.madrugadas.cantidad} días${abreviarDias(m1.madrugadas.dias)}</td>
      <td class="fw-semibold text-primary">${m2.madrugadas.cantidad} días${abreviarDias(m2.madrugadas.dias)}</td>
      <td>${txtMadr}</td>
    </tr>
    <tr>
      <td><div class="fw-semibold">Huecos en el horario</div><div class="small text-secondary">Horas libres entre clases por semana</div></td>
      <td>${m1.huecosHoras} h</td>
      <td class="fw-semibold text-primary">${m2.huecosHoras} h</td>
      <td>${txtHuecos}</td>
    </tr>
    <tr>
      <td><div class="fw-semibold">Días libres</div><div class="small text-secondary">De lunes a viernes</div></td>
      <td>${m1.diasLibres.cantidad} días${abreviarDias(m1.diasLibres.dias)}</td>
      <td class="fw-semibold text-primary">${m2.diasLibres.cantidad} días${abreviarDias(m2.diasLibres.dias)}</td>
      <td>${txtLibres}</td>
    </tr>
  `;
}

function renderizarComparacion() {
  const h1 = horarios.find((h) => h._id === idSeleccionado1) || horarios[0];
  const h2 = horarios.find((h) => h._id === idSeleccionado2) || horarios[0];

  document.getElementById("col-horario-1").innerHTML = construirTarjetaHorario(h1);
  document.getElementById("col-horario-2").innerHTML = construirTarjetaHorario(h2);
  renderizarTablaComparativa(h1, h2);
}

async function editarEtiqueta(id, etiquetaActual) {
  const nueva = prompt("Nueva etiqueta para este horario (ej. Matutino, Compacto):", etiquetaActual);
  if (nueva === null || !nueva.trim() || nueva.trim() === etiquetaActual) return;
  try {
    await apiFetch(`/horarios/${id}`, {
      method: "PUT",
      body: JSON.stringify({ etiqueta: nueva.trim() })
    });
    mostrarAlerta("Etiqueta actualizada correctamente.", "success");
    await cargarHorarios();
  } catch (err) {
    mostrarAlerta(`No se pudo actualizar la etiqueta: ${err.message}`, "danger");
  }
}

async function duplicarHorario(id) {
  try {
    await apiFetch(`/horarios/${id}/clonar`, { method: "POST", body: JSON.stringify({}) });
    mostrarAlerta("Horario duplicado correctamente. Ya aparece en los selectores.", "success");
    await cargarHorarios();
  } catch (err) {
    mostrarAlerta(`Error al duplicar: ${err.message}`, "danger");
  }
}

async function borrarHorario(id, nombre) {
  if (!confirm(`¿Seguro que deseas eliminar "${nombre}"?`)) return;
  try {
    await apiFetch(`/horarios/${id}`, { method: "DELETE" });
    mostrarAlerta("Horario eliminado.", "info");
    await cargarHorarios();
  } catch (err) {
    mostrarAlerta(`Error al eliminar: ${err.message}`, "danger");
  }
}

async function compartirResumen() {
  const h1 = horarios.find((h) => h._id === idSeleccionado1);
  const h2 = horarios.find((h) => h._id === idSeleccionado2);
  if (!h1 || !h2) return;

  const texto =
    `UniSchedule · Comparativa Otoño 2026\n` +
    `1) ${h1.nombre} (${h1.etiqueta}): ${h1.metricas.totalCreditos} cr | ${h1.metricas.diasLibres.cantidad} días libres | ${h1.metricas.huecosHoras}h huecos\n` +
    `2) ${h2.nombre} (${h2.etiqueta}): ${h2.metricas.totalCreditos} cr | ${h2.metricas.diasLibres.cantidad} días libres | ${h2.metricas.huecosHoras}h huecos`;

  try {
    await navigator.clipboard.writeText(texto);
    mostrarAlerta("Resumen copiado al portapapeles para compartir con tus compañeros.", "success");
  } catch (_) {
    mostrarAlerta(texto.replace(/\n/g, "<br>"), "info");
  }
}
