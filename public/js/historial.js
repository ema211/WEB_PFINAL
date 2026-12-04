"use strict";

const user = session("historial");

function normalizarTexto(texto) {
  return String(texto || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

if (user) {
  let subjects = [];
  let history = [];
  const endpoint = "/usuarios/" + user._id + "/historial";

  function renderSelect(approved) {
    const filtro = normalizarTexto($("subject-filter").value.trim());
    const disponibles = subjects.filter((a) => !approved.some((b) => b._id === a._id));
    const filtradas = filtro
      ? disponibles.filter((a) => normalizarTexto(label(a)).includes(filtro))
      : disponibles;

    const placeholder =
      filtradas.length === 0
        ? "Sin coincidencias"
        : filtro
        ? `Selecciona (${filtradas.length} coincidencia${filtradas.length === 1 ? "" : "s"})`
        : `Selecciona una materia (${filtradas.length} disponibles)`;

    $("subject").innerHTML =
      `<option value="">${placeholder}</option>` + options(filtradas);

    // Si el usuario está filtrando y hay resultados, preselecciona la primera coincidencia
    if (filtro && filtradas.length > 0) {
      $("subject").value = filtradas[0]._id;
    }
  }

  function render() {
    const approved = history.map((h) => h.idAsignatura).filter(Boolean);
    $("credits").textContent =
      approved.length +
      " materias · " +
      approved.reduce((n, a) => n + a.creditos, 0) +
      " créditos aprobados";

    renderSelect(approved);

    const busquedaAprobadas = normalizarTexto($("search").value.trim());
    $("rows").innerHTML =
      approved
        .filter((a) => normalizarTexto(label(a)).includes(busquedaAprobadas))
        .map(
          (a) =>
            `<div class="d-flex justify-content-between border-bottom py-2"><span>${esc(label(a))} · ${a.creditos} cr</span><button class="btn btn-outline-danger btn-sm" data-id="${esc(a._id)}" aria-label="Quitar materia"><i class="bi bi-trash"></i></button></div>`
        )
        .join("") || "<p>No hay materias para mostrar.</p>";
  }

  async function refresh() {
    history = list(await apiFetch(endpoint));
    render();
  }

  $("subject-filter").oninput = () => {
    const approved = history.map((h) => h.idAsignatura).filter(Boolean);
    renderSelect(approved);
  };

  $("search").oninput = render;

  $("form").onsubmit = safe(async (e) => {
    e.preventDefault();
    if (!$("subject").value) throw new Error("Selecciona una materia de la lista");
    await write(endpoint, "POST", { idAsignatura: $("subject").value });
    $("subject-filter").value = "";
    await refresh();
    notice("Materia registrada", true);
  });

  $("rows").onclick = safe(async (e) => {
    const b = e.target.closest("[data-id]");
    if (b && confirm("¿Quitar materia del historial?")) {
      await write(endpoint + "/" + b.dataset.id, "DELETE");
      await refresh();
    }
  });

  safe(async () => {
    subjects = list(await apiFetch("/asignaturas"));
    await refresh();
  })();
}
