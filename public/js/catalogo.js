"use strict";

/** Utilidades del módulo Daniel: usa el apiFetch compartido del equipo. */
const Catalogo = (() => {
  const $ = id => document.getElementById(id);
  const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"})[c]);
  const lista = body => Array.isArray(body) ? body : (body && Array.isArray(body.data) ? body.data : []);
  const qs = o => new URLSearchParams(Object.entries(o).filter(([,v]) => v !== "" && v !== null && v !== undefined)).toString();
  const htmlError = e => e && e.message ? e.message : "No se pudo completar la operación";
  function avisar(id, mensaje, tipo = "danger") {
    const target = $(id);
    if (target) target.innerHTML = mensaje ? `<div class="alert alert-${tipo} py-2" role="alert">${esc(mensaje)}</div>` : "";
  }
  function paginas(target, pagina, total, cambiar) {
    const el = $(target);
    if (!el) return;
    el.innerHTML = "";
    if (total <= 1) return;
    const create = (txt, val, disabled, active) => {
      const btn = document.createElement("button");
      btn.type = "button"; btn.className = `btn btn-sm ${active ? "btn-primary" : "btn-outline-secondary"}`;
      btn.disabled = disabled; btn.textContent = txt; btn.addEventListener("click", () => cambiar(val)); el.append(btn);
    };
    create("Anterior", pagina - 1, pagina === 1, false);
    const inicio = Math.max(1, pagina - 2), fin = Math.min(total, pagina + 2);
    for (let p = inicio; p <= fin; p++) create(String(p), p, false, p === pagina);
    create("Siguiente", pagina + 1, pagina >= total, false);
  }
  async function accesoAdmin(onReady) {
    const panel = $("catalogo-panel"), login = $("catalogo-login-panel"), form = $("catalogo-login-form");
    const permitido = () => { const u = getCurrentUser(); return u && u.tipoUsuario === "administrador" && getToken(); };
    const actualizar = async () => {
      const ok = permitido();
      panel.hidden = !ok; login.hidden = !!ok;
      if (ok) await onReady();
    };
    form.addEventListener("submit", async e => {
      e.preventDefault();
      const btn = form.querySelector('button[type="submit"],button:not([type])');
      btn.disabled = true; $("catalogo-login-error").textContent = "";
      try {
        const result = await apiFetch("/login", { method:"POST", body:JSON.stringify({ correo:$("catalogo-email").value.trim(), password:$("catalogo-password").value }) });
        if (result.user?.tipoUsuario !== "administrador") throw new Error("Esta cuenta no es administradora");
        saveSession(result.token, result.user);
        $("catalogo-password").value = "";
        renderNavbar(document.body.dataset.adminPage || "admin_asignaturas");
        await actualizar();
      } catch(err) { $("catalogo-login-error").textContent = htmlError(err); }
      finally { btn.disabled = false; }
    });
    await actualizar();
  }
  return { $,esc,lista,qs,htmlError,avisar,paginas,accesoAdmin };
})();

if (document.body.dataset.catalogoPage === "explorar") {
  document.addEventListener("DOMContentLoaded", () => {
    renderNavbar("explorar");
    const C = Catalogo;
    const $ = C.$;
    let pagina = 1;
    let items = [];
    const modal = bootstrap.Modal.getOrCreateInstance($("catalogo-detalle-modal"));
    async function cargar() {
      C.avisar("catalogo-feedback", "");
      $("catalogo-lista").innerHTML = '<p class="text-secondary">Cargando asignaturas...</p>';
      try {
        const params = C.qs({ page:pagina, limit:8, search:$("catalogo-search").value.trim(), departamento:$("catalogo-depto").value, creditos:$("catalogo-creditos").value, dia:$("catalogo-dia").value, hora:$("catalogo-hora").value });
        const response = await apiFetch("/asignaturas?" + params);
        items = C.lista(response);
        const total = response.total ?? items.length;
        $("catalogo-total").textContent = `${total} asignatura(s)`;
        $("catalogo-lista").innerHTML = items.length ? items.map(a => `<div class="col-sm-6 col-lg-4 col-xl-3"><article class="catalogo-card d-flex flex-column gap-2"><span class="catalogo-icon"><i class="bi bi-journal-bookmark"></i></span><span class="catalogo-badge align-self-start">${C.esc(a.clave)}</span><h3 class="h5 mb-0">${C.esc(a.nombre)}</h3><p class="catalogo-muted mb-1 flex-grow-1">${C.esc(a.departamento)}</p><div class="d-flex justify-content-between align-items-center"><span class="small fw-semibold">${C.esc(a.creditos)} créditos</span><button class="btn btn-us-primary btn-sm" data-detalle="${C.esc(a._id)}">Ver detalle</button></div></article></div>`).join("") : '<div class="col-12"><div class="catalogo-empty">No hay asignaturas con esos filtros.</div></div>';
        C.paginas("catalogo-paginacion", response.page || 1, response.totalPages || 1, n => { pagina = n; cargar(); });
      } catch(e) {
        $("catalogo-lista").innerHTML = "";
        C.avisar("catalogo-feedback", C.htmlError(e));
      }
    }
    async function detalle(id) {
      $("catalogo-detalle-titulo").textContent = "Detalle de asignatura";
      $("catalogo-detalle-body").innerHTML = '<p class="text-secondary">Cargando detalles...</p>';
      modal.show();
      try {
        const [a, ofertas, prerrequisitos] = await Promise.all([
          apiFetch("/asignaturas/" + encodeURIComponent(id)),
          apiFetch("/ofertas?" + C.qs({idAsignatura:id,page:1,limit:50})),
          apiFetch("/asignaturas/" + encodeURIComponent(id) + "/prerrequisitos")
        ]);
        $("catalogo-detalle-titulo").textContent = `${a.clave} · ${a.nombre}`;
        const o = C.lista(ofertas);
        const grupos = o.length ? o.map(z => `<div class="border rounded-3 p-3 mb-2"><div class="d-flex flex-wrap justify-content-between gap-2"><strong>${C.esc(z.seccion)}</strong><span class="catalogo-badge">${C.esc(z.cupoDisponible)} lugares</span></div><div class="catalogo-muted mt-1">${C.esc(z.profesor)} · ${C.esc(z.periodo)} · ${C.esc(z.aula)}</div><div class="mt-2">${(z.horarios||[]).map(h=>`<span class="catalogo-horario">${C.esc(h.dia)} ${C.esc(h.horaInicio)}–${C.esc(h.horaFin)}</span>`).join("")}</div></div>`).join("") : '<p class="text-secondary">Esta asignatura no tiene ofertas registradas.</p>';
        const requisitos = C.lista(prerrequisitos);
        const requisitosHtml = requisitos.length
          ? `<div class="d-flex flex-wrap gap-2">${requisitos.map(r => {
              const materia = r.idPrerrequisito;
              return `<span class="catalogo-badge">${C.esc(materia?.clave || "Clave desconocida")} · ${C.esc(materia?.nombre || "Asignatura")}</span>`;
            }).join("")}</div>`
          : '<p class="text-secondary mb-0">Esta asignatura no tiene prerrequisitos registrados.</p>';
        $("catalogo-detalle-body").innerHTML = `<div class="row g-3 mb-3"><div class="col-sm-6"><strong>Departamento</strong><div>${C.esc(a.departamento)}</div></div><div class="col-sm-6"><strong>Créditos</strong><div>${C.esc(a.creditos)}</div></div><div class="col-12"><strong>Descripción</strong><p class="text-secondary mb-0">${C.esc(a.descripcion || "Sin descripción")}</p></div></div><hr><h3 class="h6 fw-bold mb-3">Prerrequisitos / Seriación (${requisitos.length})</h3>${requisitosHtml}<hr><h3 class="h6 fw-bold mb-3">Secciones disponibles (${o.length})</h3>${grupos}<p class="small text-secondary mt-3 mb-0">El Constructor valida si cumples los prerrequisitos antes de agregar una oferta.</p>`;
      } catch(e){$("catalogo-detalle-body").innerHTML = `<div class="alert alert-danger">${C.esc(C.htmlError(e))}</div>`;}
    }
    $("catalogo-filtros").addEventListener("submit", e => {e.preventDefault();pagina=1;cargar();});
    $("catalogo-clear").addEventListener("click", () => {$("catalogo-filtros").reset();pagina=1;cargar();});
    $("catalogo-lista").addEventListener("click", e => {const b=e.target.closest("[data-detalle]");if(b)detalle(b.dataset.detalle);});
    cargar();
  });
}
