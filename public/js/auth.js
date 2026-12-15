"use strict";

function mostrarMensajeAuth(elemento, mensaje, tipo) {
    if (!elemento) return;

    elemento.textContent = mensaje;
    elemento.className = "alert alert-" + tipo + " py-2";
    elemento.classList.remove("d-none");
}

function ocultarMensajeAuth(elemento) {
    if (!elemento) return;

    elemento.textContent = "";
    elemento.classList.add("d-none");
}

function abrirModalAuth(idModal) {
    let elemento = document.getElementById(idModal);

    if (elemento && window.bootstrap) {
        let modal = window.bootstrap.Modal.getOrCreateInstance(elemento);
        modal.show();
    }
}

function cerrarModalAuth(idModal) {
    let elemento = document.getElementById(idModal);

    if (elemento && window.bootstrap) {
        let modal = window.bootstrap.Modal.getOrCreateInstance(elemento);
        modal.hide();
    }
}

function iniciarSesion(event) {
    event.preventDefault();

    let formulario = document.getElementById("form-login");
    let mensaje = document.getElementById("login-message");
    let boton = formulario.querySelector('button[type="submit"]');

    ocultarMensajeAuth(mensaje);
    boton.disabled = true;

    let datos = {
        correo: formulario.elements.correo.value.trim(),
        password: formulario.elements.password.value
    };

    apiFetch("/login", {
        method: "POST",
        body: JSON.stringify(datos)
    })
        .then(function (respuesta) {
            saveSession(respuesta.token, respuesta.user);
            cerrarModalAuth("modalLogin");

            if (respuesta.user.tipoUsuario === "administrador") {
                window.location.href = "/admin_usuarios.html";
            } else {
                window.location.href = "/perfil.html";
            }
        })
        .catch(function (error) {
            mostrarMensajeAuth(mensaje, error.message || "No fue posible iniciar sesión", "danger");
        })
        .finally(function () {
            boton.disabled = false;
        });
}

function registrarUsuario(event) {
    event.preventDefault();

    let formulario = document.getElementById("form-registro");
    let mensaje = document.getElementById("registro-message");
    let boton = formulario.querySelector('button[type="submit"]');
    let password = formulario.elements.password.value;
    let confirmarPassword = formulario.elements.confirmarPassword.value;

    ocultarMensajeAuth(mensaje);

    if (password.length < 8) {
        mostrarMensajeAuth(mensaje, "La contraseña debe tener al menos 8 caracteres", "danger");
        return;
    }

    if (password !== confirmarPassword) {
        mostrarMensajeAuth(mensaje, "Las contraseñas no coinciden", "danger");
        return;
    }

    let codigoAcceso = formulario.elements.codigoAcceso ? formulario.elements.codigoAcceso.value.trim() : "";
    if (!codigoAcceso) {
        mostrarMensajeAuth(mensaje, "Ingresa el código de invitación", "danger");
        return;
    }

    let datos = {
        nombre: formulario.elements.nombre.value.trim(),
        apellidos: formulario.elements.apellidos.value.trim(),
        correo: formulario.elements.correo.value.trim(),
        password: password,
        codigoAcceso: codigoAcceso
    };

    boton.disabled = true;

    apiFetch("/usuarios", {
        method: "POST",
        body: JSON.stringify(datos)
    })
        .then(function (respuesta) {
            saveSession(respuesta.token, respuesta.user);
            cerrarModalAuth("modalRegistro");
            window.location.href = "/perfil.html";
        })
        .catch(function (error) {
            mostrarMensajeAuth(mensaje, error.message || "No fue posible crear la cuenta", "danger");
        })
        .finally(function () {
            boton.disabled = false;
        });
}

let loginForm = document.getElementById("form-login");
let registroForm = document.getElementById("form-registro");

if (loginForm) {
    loginForm.addEventListener("submit", iniciarSesion);
}

if (registroForm) {
    registroForm.addEventListener("submit", registrarUsuario);
}

document.addEventListener("click", function (event) {
    let boton = event.target.closest("[data-auth-modal]");

    if (!boton) return;

    event.preventDefault();

    let modalAnterior = boton.getAttribute("data-auth-close");
    let modalNuevo = boton.getAttribute("data-auth-modal");

    if (modalAnterior) {
        let elementoAnterior = document.getElementById(modalAnterior);

        if (elementoAnterior && elementoAnterior.classList.contains("show")) {
            elementoAnterior.addEventListener("hidden.bs.modal", function () {
                abrirModalAuth(modalNuevo);
            }, { once: true });

            cerrarModalAuth(modalAnterior);
        } else {
            abrirModalAuth(modalNuevo);
        }
    } else {
        abrirModalAuth(modalNuevo);
    }
});

function revisarHash() {
    if (window.location.hash === "#login") {
        abrirModalAuth("modalLogin");
    }

    if (window.location.hash === "#registro") {
        abrirModalAuth("modalRegistro");
    }
}

revisarHash();
window.addEventListener("hashchange", revisarHash);
