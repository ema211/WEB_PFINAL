"use strict";

let paginaUsuarios= 1;
let totalPaginasUsuarios = 1;
let limiteUsuarios = 10;

function escaparHTML(texto) {
    texto = String(texto || "");

    return texto.replace(/[&<>"']/g, function (caracter) {
        if (caracter === "&") return "&amp;";
        if (caracter === "<") return "&lt;";
        if (caracter === ">") return "&gt;";
        if (caracter === '"') return "&quot;";
        return "&#39;";
    });
}

function mostrarMensajeUsuarios(mensaje, tipo) {
    let elemento = document.getElementById("users-message");
    elemento.textContent = mensaje;
    elemento.className = "alert alert-" + tipo;
}

function ocultarMensajeUsuarios() {
    let elemento = document.getElementById("users-message");
    elemento.textContent = "";
    elemento.classList.add("d-none");
}

function formatoFecha(fecha) {
    if (!fecha) return "—";

    let valor= new Date(fecha);

    if (isNaN(valor.getTime())) return "—";

    return valor.toLocaleDateString("es-MX");
}

function mostrarUsuarios(usuarios) {
    let tabla = document.getElementById("users-table-body");
    let usuarioActual =getCurrentUser();
    let contenido = "";

    if (usuarios.length === 0) {
        tabla.innerHTML = '<tr><td colspan="5" class="text-center text-secondary py-4">No se encontraron usuarios.</td></tr>';
        return;
    }

    for (let i = 0; i < usuarios.length; i++) {
        let usuario = usuarios[i];
        let id = escaparHTML(usuario._id);
        let nombre = escaparHTML(usuario.nombre + " " + usuario.apellidos);
        let correo = escaparHTML(usuario.correo);
        let rol = usuario.tipoUsuario;
        let fecha = formatoFecha(usuario.createdAt);
        let esUsuarioActual = usuarioActual && usuarioActual._id === usuario._id;
        let deshabilitado = esUsuarioActual ? "disabled" : "";

        contenido += '<tr>';
        contenido += '<td class="fw-semibold">' + nombre;

        if (esUsuarioActual) {
            contenido += ' <span class="badge text-bg-light">Tú</span>';
        }

        contenido += '</td>';
        contenido += '<td>' + correo + '</td>';
        contenido += '<td>';
        contenido += '<select class="form-select form-select-sm role-select" data-id="' + id + '" data-current="' + rol + '" ' + deshabilitado + '>';
        contenido += '<option value="estudiante" ' + (rol === "estudiante" ? "selected" : "") + '>Estudiante</option>';
        contenido += '<option value="administrador" ' + (rol === "administrador" ? "selected" : "") + '>Administrador</option>';
        contenido += '</select>';
        contenido += '</td>';
        contenido += '<td>' + fecha + '</td>';
        contenido += '<td class="text-end">';
        contenido += '<button type="button" class="btn btn-outline-danger btn-sm delete-user" data-id="' + id + '" ' + deshabilitado + '>Eliminar</button>';
        contenido += '</td>';
        contenido += '</tr>';
    }

    tabla.innerHTML = contenido;
}

function cargarUsuarios() {
    ocultarMensajeUsuarios();

    let busqueda = document.getElementById("users-search").value.trim();
    let direccion = "/usuarios?page=" + paginaUsuarios + "&limit=" + limiteUsuarios + "&q=" + encodeURIComponent(busqueda);
    let tabla = document.getElementById("users-table-body");

    tabla.innerHTML = '<tr><td colspan="5" class="text-center text-secondary py-4">Cargando usuarios...</td></tr>';

    return apiFetch(direccion)
        .then(function (respuesta) {
            totalPaginasUsuarios = respuesta.totalPaginas || 1;

            if (paginaUsuarios > totalPaginasUsuarios) {
                paginaUsuarios = totalPaginasUsuarios;
                return cargarUsuarios();
            }

            let total = respuesta.total;
            let texto = total === 1 ? " usuario" : " usuarios";

            document.getElementById("users-total").textContent = total + texto;
            document.getElementById("users-page-label").textContent = "Página " + paginaUsuarios + " de " + totalPaginasUsuarios;
            document.getElementById("users-prev").disabled = paginaUsuarios === 1;
            document.getElementById("users-next").disabled = paginaUsuarios === totalPaginasUsuarios;

            mostrarUsuarios(respuesta.usuarios);
        });
}

function manejarErrorUsuarios(error) {
    let tabla = document.getElementById("users-table-body");
    tabla.innerHTML= '<tr><td colspan="5" class="text-center text-secondary py-4">No fue posible cargar los usuarios.</td></tr>';
    mostrarMensajeUsuarios(error.message || "Error al consultar usuarios", "danger");

    if (error.status === 401 || error.status === 403) {
        clearSession();
        window.location.replace("/index.html#login");
    }
}

function verificarAdministrador() {
    let usuario = getCurrentUser();

    if (!getToken() || !usuario || !usuario._id) {
        window.location.replace("/index.html#login");
        return;
    }

    apiFetch("/usuarios/" + usuario._id)
        .then(function (user) {
            if (user.tipoUsuario !== "administrador") {
                window.location.replace("/index.html");
                return;
            }

            saveSession(getToken(), user);
            renderNavbar("admin_usuarios");
            configurarEventosUsuarios();
            cargarUsuarios().catch(manejarErrorUsuarios);
        })
        .catch(function () {
            clearSession();
            window.location.replace("/index.html#login");
        });
}

function configurarEventosUsuarios() {
    let formulario = document.getElementById("users-search-form");
    let botonLimpiar = document.getElementById("users-clear");
    let botonAnterior = document.getElementById("users-prev");
    let botonSiguiente = document.getElementById("users-next");
    let tabla = document.getElementById("users-table-body");

    formulario.addEventListener("submit", function (event) {
        event.preventDefault();
        paginaUsuarios = 1;
        cargarUsuarios().catch(manejarErrorUsuarios);
    });

    botonLimpiar.addEventListener("click", function () {
        document.getElementById("users-search").value = "";
        paginaUsuarios = 1;
        cargarUsuarios().catch(manejarErrorUsuarios);
    });

    botonAnterior.addEventListener("click", function () {
        if (paginaUsuarios > 1) {
            paginaUsuarios--;
            cargarUsuarios().catch(manejarErrorUsuarios);
        }
    });

    botonSiguiente.addEventListener("click", function () {
        if (paginaUsuarios < totalPaginasUsuarios) {
            paginaUsuarios++;
            cargarUsuarios().catch(manejarErrorUsuarios);
        }
    });

    tabla.addEventListener("change", function (event) {
        let seleccion= event.target;

        if (!seleccion.classList.contains("role-select")) return;

        let nuevoRol = seleccion.value;
        let rolAnterior = seleccion.getAttribute("data-current");

        if (nuevoRol === rolAnterior) return;

        seleccion.disabled = true;

        apiFetch("/usuarios/" + seleccion.getAttribute("data-id"), {
            method: "PUT",
            body: JSON.stringify({ tipoUsuario: nuevoRol })
        })
            .then(function () {
                seleccion.setAttribute("data-current", nuevoRol);
                seleccion.disabled = false;
                mostrarMensajeUsuarios("El rol se actualizó correctamente", "success");
            })
            .catch(function (error) {
                seleccion.value = rolAnterior;
                seleccion.disabled = false;
                mostrarMensajeUsuarios(error.message || "No fue posible cambiar el rol", "danger");
            });
    });

    tabla.addEventListener("click", function (event) {
        let boton = event.target.closest(".delete-user");

        if (!boton) return;

        let confirmar = window.confirm("¿Seguro que deseas eliminar este usuario?");

        if (!confirmar) return;

        boton.disabled = true;

        apiFetch("/usuarios/" + boton.getAttribute("data-id"), {
            method: "DELETE"
        })
            .then(function () {
                return cargarUsuarios();
            })
            .then(function () {
                mostrarMensajeUsuarios("El usuario se eliminó correctamente", "success");
            })
            .catch(function (error) {
                boton.disabled = false;
                mostrarMensajeUsuarios(error.message || "No fue posible eliminar el usuario", "danger");
            });
    });
}

verificarAdministrador();
