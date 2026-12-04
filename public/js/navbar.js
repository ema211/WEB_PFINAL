"use strict";

// Renderiza el navbar según el usuario y su rol.
function renderNavbar(activePage) {
  const container = document.getElementById("navbar-container");
  if (!container) return;

  const user = typeof getCurrentUser === "function" ? getCurrentUser() : null;
  const isAdmin = user && user.tipoUsuario === "administrador";
  const isStudent = user && user.tipoUsuario === "estudiante";

  let navLinks = "";

  if (isAdmin) {
    navLinks = `
      <li class="nav-item"><a class="nav-link ${activePage === "inicio" ? "active fw-semibold text-primary" : ""}" href="/index.html">Inicio</a></li>
      <li class="nav-item"><a class="nav-link ${activePage === "admin_usuarios" ? "active fw-semibold text-primary" : ""}" href="/admin_usuarios.html">Usuarios</a></li>
      <li class="nav-item"><a class="nav-link ${activePage === "admin_asignaturas" ? "active fw-semibold text-primary" : ""}" href="/admin_asignaturas.html">Asignaturas</a></li>
      <li class="nav-item"><a class="nav-link ${activePage === "admin_ofertas" ? "active fw-semibold text-primary" : ""}" href="/admin_ofertas.html">Oferta Académica</a></li>
      <li class="nav-item"><a class="nav-link ${activePage === "admin_prerrequisitos" ? "active fw-semibold text-primary" : ""}" href="/admin_prerrequisitos.html">Prerrequisitos / Seriación</a></li>
    `;
  } else if (isStudent) {
    navLinks = `
      <li class="nav-item"><a class="nav-link ${activePage === "inicio" ? "active fw-semibold text-primary" : ""}" href="/index.html">Inicio</a></li>
      <li class="nav-item"><a class="nav-link ${activePage === "explorar" ? "active fw-semibold text-primary" : ""}" href="/explorar.html">Explorar materias</a></li>
      <li class="nav-item"><a class="nav-link ${activePage === "constructor" ? "active fw-semibold text-primary" : ""}" href="/constructor.html">Constructor</a></li>
      <li class="nav-item"><a class="nav-link ${activePage === "horarios" ? "active fw-semibold text-primary" : ""}" href="/mis_horarios.html">Mis Horarios</a></li>
      <li class="nav-item"><a class="nav-link ${activePage === "historial" ? "active fw-semibold text-primary" : ""}" href="/historial.html">Historial Académico</a></li>
    `;
  } else {
    navLinks = `
      <li class="nav-item"><a class="nav-link ${activePage === "inicio" ? "active fw-semibold text-primary" : ""}" href="/index.html">Inicio</a></li>
      <li class="nav-item"><a class="nav-link ${activePage === "explorar" ? "active fw-semibold text-primary" : ""}" href="/explorar.html">Explorar materias</a></li>
    `;
  }

  let rightSide = "";

  if (user) {
    const iniciales = `${(user.nombre || "U")[0]}${(user.apellidos || "")[0] || ""}`.toUpperCase();
    const rolLabel = isAdmin ? "Administrador" : "Estudiante";
    const nombreSeguro = escaparTextoNavbar(`${user.nombre || ""} ${user.apellidos || ""}`);

    rightSide = `
      <div class="d-flex align-items-center gap-2">
        <a href="/perfil.html" class="text-decoration-none d-flex align-items-center gap-2 text-dark">
          <span class="badge rounded-circle bg-primary bg-opacity-10 text-primary p-2 fw-bold">${escaparTextoNavbar(iniciales)}</span>
          <span class="small fw-medium d-none d-md-inline">${nombreSeguro} - ${rolLabel}</span>
        </a>
        <button class="btn btn-outline-secondary btn-sm" id="btn-logout" type="button">Cerrar Sesión</button>
      </div>
    `;
  } else {
    // En la página principal los modales están disponibles y se abren directamente.
    // En las demás páginas, los enlaces regresan al inicio y abren el modal solicitado.
    const hayModalesAuth = document.getElementById("modalLogin") && document.getElementById("modalRegistro");

    if (hayModalesAuth) {
      rightSide = `
        <div class="d-flex align-items-center gap-2">
          <button class="btn btn-outline-secondary btn-sm px-3" type="button" data-auth-modal="modalLogin">
            Iniciar Sesión
          </button>
          <button class="btn btn-us-primary btn-sm px-3" type="button" data-auth-modal="modalRegistro">
            Crear Cuenta
          </button>
        </div>
      `;
    } else {
      rightSide = `
        <div class="d-flex align-items-center gap-2">
          <a class="btn btn-outline-secondary btn-sm px-3" href="/index.html#login">Iniciar Sesión</a>
          <a class="btn btn-us-primary btn-sm px-3" href="/index.html#registro">Crear Cuenta</a>
        </div>
      `;
    }
  }

  container.innerHTML = `
    <nav class="navbar navbar-expand-lg us-navbar">
      <div class="container">
        <a class="navbar-brand d-flex align-items-center gap-2 fw-bold" href="/index.html">
          <span class="us-brand-icon"><i class="bi bi-calendar3"></i></span>
          <span>UniSchedule</span>
          <span class="us-badge-periodo ms-1">${isAdmin ? "Rol: Administrador" : "Periodo: Otoño 2026"}</span>
        </a>
        <button class="navbar-toggler" type="button" data-bs-toggle="collapse" data-bs-target="#usNavbarNav" aria-controls="usNavbarNav" aria-expanded="false" aria-label="Abrir menú">
          <span class="navbar-toggler-icon"></span>
        </button>
        <div class="collapse navbar-collapse" id="usNavbarNav">
          <ul class="navbar-nav mx-auto gap-lg-3">${navLinks}</ul>
          ${rightSide}
        </div>
      </div>
    </nav>
  `;

  const logoutBtn = document.getElementById("btn-logout");
  if (logoutBtn) {
    logoutBtn.addEventListener("click", async () => {
      try {
        if (typeof apiFetch === "function" && typeof getToken === "function" && getToken()) {
          await apiFetch("/logout", { method: "POST" });
        }
      } catch (err) {
        // Aunque el token haya expirado, la sesión local debe poder cerrarse.
      }

      if (typeof clearSession === "function") clearSession();
      window.location.href = "/index.html";
    });
  }
}

function escaparTextoNavbar(valor) {
  return String(valor).replace(/[&<>"']/g, (caracter) => {
    const reemplazos = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    };
    return reemplazos[caracter];
  });
}
