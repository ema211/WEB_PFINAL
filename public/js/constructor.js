"use strict";

const user = session("constructor");

function normalizarTxt(v) {
  return String(v || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function esAsincrono(h) {
  return h && (h.modalidadSesion === "asincrona" || h.dia === "Sábado");
}

function obtenerModalidadBadge(modalidad) {
  const m = modalidad || "Presencial";
  if (m === "En línea") {
    return '<span class="us-mod-badge us-mod-en-linea"><i class="bi bi-camera-video"></i> En línea</span>';
  }
  if (m === "Asíncrona") {
    return '<span class="us-mod-badge us-mod-asincrona"><i class="bi bi-clock-history"></i> Asíncrona</span>';
  }
  if (m.startsWith("Mixta")) {
    return `<span class="us-mod-badge us-mod-mixta"><i class="bi bi-layers"></i> ${esc(m)}</span>`;
  }
  return '<span class="us-mod-badge us-mod-presencial"><i class="bi bi-building"></i> Presencial</span>';
}

function formatearSesionHtml(h) {
  if (esAsincrono(h)) {
    const durH = ((minuteOf(h.horaFin) - minuteOf(h.horaInicio)) / 60).toFixed(0);
    return `<span class="text-purple" style="color:#6d28d9;"><i class="bi bi-clock-history me-1"></i>Asíncrono (${durH} h/sem)</span>`;
  }
  if (h.modalidadSesion === "en_linea") {
    return `<span style="color:#0e7490;"><i class="bi bi-camera-video me-1"></i>${esc(h.dia)} ${esc(h.horaInicio)}–${esc(h.horaFin)} · En línea</span>`;
  }
  const salonTxt = h.salon ? ` · ${esc(h.salon)}` : "";
  return `<span><i class="bi bi-building me-1 text-primary"></i>${esc(h.dia)} ${esc(h.horaInicio)}–${esc(h.horaFin)}${salonTxt}</span>`;
}

function minuteOf(t) {
  return Number(String(t || "00:00").slice(0, 2)) * 60 + Number(String(t || "00:00").slice(3));
}

if (user) {
  const days = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes"];
  let offers = [];
  let rules = [];
  let approved = new Set();
  let selected = [];
  let id = new URLSearchParams(location.search).get("id");

  const missing = (o) =>
    rules.filter(
      (r) => uid(r.idAsignatura) === uid(o.idAsignatura) && !approved.has(uid(r.idPrerrequisito))
    );
  const credits = () => selected.reduce((n, o) => n + Number(o.idAsignatura.creditos), 0);
  const overlap = (a, b) =>
    !esAsincrono(a) &&
    !esAsincrono(b) &&
    a.dia === b.dia &&
    a.horaInicio < b.horaFin &&
    b.horaInicio < a.horaFin;

  function render() {
    const q = normalizarTxt($("search").value.trim());
    const modFilter = $("modality").value;
    const dayFilter = $("day").value;
    const creditsFilter = $("credits").value;
    const timeFilter = $("time").value;
    const hideApproved = $("hide-approved").checked;

    const filtradas = offers.filter((o) => {
      if (!o.idAsignatura || o.periodo !== "Otoño 2026") return false;
      if (hideApproved && approved.has(uid(o.idAsignatura))) return false;
      if (q && !normalizarTxt(`${label(o.idAsignatura)} ${o.profesor} ${o.seccion || ""}`).includes(q)) return false;

      const mod = o.modalidad || "Presencial";
      if (modFilter === "Mixta" && !mod.startsWith("Mixta")) return false;
      if (modFilter && modFilter !== "Mixta" && mod !== modFilter) return false;

      if (dayFilter && !o.horarios.some((h) => !esAsincrono(h) && h.dia === dayFilter)) return false;
      if (creditsFilter && o.idAsignatura.creditos !== Number(creditsFilter)) return false;
      if (
        timeFilter &&
        !o.horarios.some((h) => !esAsincrono(h) && (timeFilter === "am" ? h.horaInicio < "12:00" : h.horaInicio >= "12:00"))
      ) {
        return false;
      }
      return true;
    });

    $("catalog-count").textContent = `${filtradas.length} ofertas`;
    const visibles = filtradas.slice(0, 60);

    const avisoLimite =
      filtradas.length > visibles.length
        ? `<div class="small text-secondary mb-2">Mostrando ${visibles.length} de ${filtradas.length}. Escribe en el buscador para filtrar más rápido.</div>`
        : "";

    $("catalog").innerHTML =
      avisoLimite +
      (visibles
        .map((o) => {
          const m = missing(o);
          const yaAprobada = approved.has(uid(o.idAsignatura));
          const yaAgregada = selected.some((s) => uid(s.idAsignatura) === uid(o.idAsignatura));
          const blocked = m.length > 0 || yaAgregada || credits() + o.idAsignatura.creditos > 40;

          let estadoHtml = '<span class="text-success"><i class="bi bi-check-circle me-1"></i>Prerrequisitos cumplidos</span>';
          if (m.length) {
            estadoHtml = `<span class="text-danger"><i class="bi bi-lock-fill me-1"></i>Bloqueado: requiere ${m
              .map((r) => esc(label(r.idPrerrequisito)))
              .join(", ")}</span>`;
          } else if (yaAprobada) {
            estadoHtml = '<span class="text-secondary"><i class="bi bi-patch-check me-1"></i>Ya aprobada en tu historial</span>';
          }

          return `
            <article class="border rounded-3 p-2 mb-2 bg-white">
              <div class="d-flex justify-content-between align-items-start gap-1 mb-1">
                <strong class="small">${esc(label(o.idAsignatura))}</strong>
                <span class="badge bg-light text-dark border">${o.idAsignatura.creditos} cr</span>
              </div>
              <div class="mb-1">${obtenerModalidadBadge(o.modalidad)}</div>
              <div class="small text-secondary mb-1">${esc(o.profesor)} · ${esc(o.seccion)}</div>
              <div class="small mb-1">${o.horarios.map(formatearSesionHtml).join("<br>")}</div>
              <div class="small mb-1">${estadoHtml}</div>
              <button class="btn btn-sm ${blocked ? "btn-outline-secondary" : "btn-outline-primary"} mt-1 w-100" data-add="${esc(o._id)}" ${blocked ? "disabled" : ""}>
                ${yaAgregada ? "Ya en tu horario" : "+ Agregar"}
              </button>
            </article>
          `;
        })
        .join("") || '<p class="text-secondary small">Sin resultados con esos filtros.</p>');

    // Lista "En tu horario"
    $("selected").innerHTML =
      selected
        .map(
          (o) => `
          <div class="d-flex justify-content-between align-items-center border-bottom py-2 gap-2">
            <div class="small">
              <div class="fw-semibold">${esc(label(o.idAsignatura))}</div>
              <div class="mt-1">${obtenerModalidadBadge(o.modalidad)}</div>
            </div>
            <button class="btn btn-sm btn-outline-danger" data-remove="${esc(o._id)}">&times;</button>
          </div>`
        )
        .join("") || '<p class="text-secondary small mb-0">Agrega materias del catálogo.</p>';

    // Separar bloques síncronos (Lun-Vie) y asíncronos (Sábado)
    const allBlocks = selected.flatMap((o, i) => o.horarios.map((h) => ({ ...h, o, i })));
    const syncBlocks = allBlocks.filter((b) => !esAsincrono(b));
    const asyncBlocks = allBlocks.filter((b) => esAsincrono(b));

    let pairs = 0;
    const clashes = new Set();
    for (let i = 0; i < syncBlocks.length; i++) {
      for (let j = i + 1; j < syncBlocks.length; j++) {
        if (overlap(syncBlocks[i], syncBlocks[j])) {
          pairs++;
          clashes.add(syncBlocks[i]);
          clashes.add(syncBlocks[j]);
        }
      }
    }

    $("conflicts").innerHTML = `<div class="alert ${pairs ? "alert-danger" : "alert-success"} py-2 small mb-2">
      <i class="bi ${pairs ? "bi-exclamation-triangle-fill" : "bi-check-circle-fill"} me-1"></i>
      ${pairs ? `${pairs} cruce(s) de horario detectado(s) en sesiones síncronas` : "Sin cruces de horario"}
    </div>`;

    // Calendario Lunes a Viernes (07:00 - 21:00)
    const height = 700; // 14 horas * 50px
    $("calendar").innerHTML =
      '<div style="display:grid;grid-template-columns:52px repeat(5,1fr)">' +
      "<div></div>" +
      days.map((d) => `<div class="text-center small fw-bold py-1 bg-light border-bottom">${d}</div>`).join("") +
      `<div style="position:relative;height:${height}px">` +
      Array.from(
        { length: 15 },
        (_, i) =>
          `<span class="small text-secondary" style="position:absolute;top:${i * 50}px">${String(i + 7).padStart(2, "0")}:00</span>`
      ).join("") +
      "</div>" +
      days
        .map(
          (d) =>
            `<div style="height:${height}px;position:relative;border:1px solid #e2e8f0;background:repeating-linear-gradient(to bottom,transparent 0,transparent 49px,#f1f5f9 49px,#f1f5f9 50px)">` +
            syncBlocks
              .filter((b) => b.dia === d)
              .map((b) => {
                const top = Math.max(0, ((minuteOf(b.horaInicio) - 420) / 60) * 50);
                const end = Math.min(height, ((minuteOf(b.horaFin) - 420) / 60) * 50);
                const isConflict = clashes.has(b);
                const modClass = b.modalidadSesion === "en_linea" ? "mod-en_linea" : "mod-presencial";
                const locHtml =
                  b.modalidadSesion === "en_linea"
                    ? '<i class="bi bi-camera-video me-1"></i>En línea'
                    : `<i class="bi bi-building me-1"></i>${esc(b.salon || b.o.aula || "Presencial")}`;

                return `<div class="us-cal-block ${modClass} ${isConflict ? "is-conflict" : ""}"
                  title="${esc(label(b.o.idAsignatura) + " · " + b.o.profesor)}"
                  style="top:${top}px;height:${Math.max(24, end - top - 3)}px;left:${isConflict ? (b.i % 3) * 10 : 3}%;right:3px;">
                  <div class="fw-bold text-truncate">${esc(b.o.idAsignatura.clave)} · ${esc(b.o.idAsignatura.nombre)}</div>
                  <div>${esc(b.horaInicio)}–${esc(b.horaFin)} · ${locHtml}</div>
                  <div class="text-truncate" style="opacity:0.85;">${esc(b.o.profesor)}</div>
                </div>`;
              })
              .join("") +
            "</div>"
        )
        .join("") +
      "</div>";

    // Bandeja visual de Trabajo Asíncrono
    const asyncSection = $("async-section");
    if (asyncBlocks.length > 0) {
      const totalAsyncMin = asyncBlocks.reduce(
        (acc, b) => acc + Math.max(0, minuteOf(b.horaFin) - minuteOf(b.horaInicio)),
        0
      );
      const totalAsyncHrs = Number((totalAsyncMin / 60).toFixed(1));
      $("async-hours").textContent = `${totalAsyncHrs} h/sem asíncronas`;
      $("async-list").innerHTML = asyncBlocks
        .map((b) => {
          const hrs = Number(((minuteOf(b.horaFin) - minuteOf(b.horaInicio)) / 60).toFixed(1));
          return `
            <div class="col-md-6">
              <div class="us-async-card small">
                <div class="fw-bold">${esc(b.o.idAsignatura.clave)} · ${esc(b.o.idAsignatura.nombre)}</div>
                <div class="text-secondary">${esc(b.o.profesor)} · ${hrs} h/sem asíncronas (${esc(b.o.modalidad || "Asíncrona")})</div>
              </div>
            </div>
          `;
        })
        .join("");
      asyncSection.classList.remove("d-none");
    } else {
      asyncSection.classList.add("d-none");
    }

    $("total").textContent = `Total créditos: ${credits()} / 40 · ${selected.length} materias · ${pairs} cruce(s)`;
    $("progress").style.width = Math.min(100, (credits() / 40) * 100) + "%";
    $("save").disabled = !!pairs;
    $("clone").disabled = !id;
  }

  for (const k of ["search", "modality", "day", "credits", "time"]) {
    $(k).oninput = render;
  }
  $("hide-approved").onchange = render;

  $("catalog").onclick = (e) => {
    const b = e.target.closest("[data-add]");
    if (b) {
      const o = offers.find((x) => x._id === b.dataset.add);
      if (
        o &&
        !missing(o).length &&
        !selected.some((s) => uid(s.idAsignatura) === uid(o.idAsignatura)) &&
        credits() + o.idAsignatura.creditos <= 40
      ) {
        selected.push(o);
        render();
      }
    }
  };

  $("selected").onclick = (e) => {
    const b = e.target.closest("[data-remove]");
    if (b) {
      selected = selected.filter((o) => o._id !== b.dataset.remove);
      render();
    }
  };

  async function save(estado) {
    if (!$("name").value.trim()) throw Error("Escribe un nombre");
    const result = await write("/horarios" + (id ? "/" + id : ""), id ? "PUT" : "POST", {
      nombre: $("name").value.trim(),
      etiqueta: $("tag").value,
      periodo: "Otoño 2026",
      estado,
      ofertas: selected.map((o) => o._id)
    });
    id = result._id || result.horario?._id || id;
    if (id) history.replaceState(null, "", "?id=" + encodeURIComponent(id));
    render();
    notice("Horario guardado", true);
  }

  $("draft").onclick = safe(() => save("borrador"));
  $("save").onclick = safe(() => save("guardado"));
  $("clone").onclick = safe(async () => {
    if (!id) return;
    const r = await write("/horarios/" + id + "/clonar", "POST");
    const newId = r._id || r.horario?._id;
    if (newId) location.href = "/constructor.html?id=" + encodeURIComponent(newId);
    else notice("Horario clonado", true);
  });

  $("draft").disabled = $("save").disabled = $("clone").disabled = true;
  safe(async () => {
    const [o, r, h] = await Promise.all([
      apiFetch("/ofertas"),
      apiFetch("/prerrequisitos"),
      apiFetch("/usuarios/" + user._id + "/historial")
    ]);
    offers = list(o);
    rules = list(r);
    approved = new Set(list(h).map((x) => uid(x.idAsignatura)));

    $("day").innerHTML += days.map((d) => `<option>${d}</option>`).join("");
    $("credits").innerHTML += [...new Set(offers.filter((x) => x.idAsignatura).map((x) => x.idAsignatura.creditos))]
      .sort((a, b) => a - b)
      .map((c) => `<option>${c}</option>`)
      .join("");

    if (id) {
      const response = await apiFetch("/horarios/" + id);
      const hor = response.horario || response;
      $("name").value = hor.nombre;
      $("tag").value = hor.etiqueta || "";
      selected = hor.ofertas
        .map((x) => offers.find((of) => of._id === uid(x)) || x)
        .filter((of) => of.idAsignatura && of.horarios);
    }

    $("draft").disabled = false;
    render();
  })();
}
