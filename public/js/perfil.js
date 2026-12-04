"use strict";

function mostrarMensajePerfil(mensaje, tipo) {
    let elemento = document.getElementById("profile-message");
    elemento.textContent = mensaje;
    elemento.className = "alert alert-" + tipo;
}

function actualizarAvatar(url) {
    let imagen = document.getElementById("profile-avatar");
    let icono = document.getElementById("avatar-icon");

    if (url) {
        imagen.src = url;
        imagen.classList.remove("d-none");
        icono.classList.add("d-none");

        imagen.onerror = function () {
            imagen.classList.add("d-none");
            icono.classList.remove("d-none");
        };
    } else {
        imagen.src = "";
        imagen.classList.add("d-none");
        icono.classList.remove("d-none");
    }
}

function cargarPerfil() {
    let usuario = getCurrentUser();

    if (!getToken() || !usuario || !usuario._id) {
        window.location.replace("/index.html#login");
        return;
    }

    apiFetch("/usuarios/" + usuario._id)
        .then(function (user) {
            document.getElementById("profile-name").textContent = user.nombre + " " + user.apellidos;
            document.getElementById("profile-role").textContent = user.tipoUsuario === "administrador" ? "Administrador" : "Estudiante";
            document.getElementById("profile-nombre").value = user.nombre;
            document.getElementById("profile-apellidos").value = user.apellidos;
            document.getElementById("profile-correo").value = user.correo;
            document.getElementById("profile-imagen").value = user.imagen || "";

            actualizarAvatar(user.imagen);
            saveSession(getToken(), user);
            renderNavbar("perfil");
        })
        .catch(function (error) {
            if (error.status === 401) {
                clearSession();
                window.location.replace("/index.html#login");
            } else {
                mostrarMensajePerfil(error.message || "No fue posible cargar el perfil", "danger");
            }
        });
}

let profileForm = document.getElementById("profile-form");

profileForm.addEventListener("submit", function (event) {
    event.preventDefault();

    let usuario = getCurrentUser();
    let password = profileForm.elements.password.value;
    let boton = document.getElementById("profile-save");

    if (!usuario || !usuario._id) {
        window.location.replace("/index.html#login");
        return;
    }

    if (password && password.length < 8) {
        mostrarMensajePerfil("La nueva contraseña debe tener al menos 8 caracteres", "danger");
        return;
    }

    let datos = {
        nombre: profileForm.elements.nombre.value.trim(),
        apellidos: profileForm.elements.apellidos.value.trim(),
        correo: profileForm.elements.correo.value.trim(),
        imagen: profileForm.elements.imagen.value.trim()
    };

    if (password) {
        datos.password = password;
    }

    boton.disabled = true;

    apiFetch("/usuarios/" + usuario._id, {
        method: "PUT",
        body: JSON.stringify(datos)
    })
        .then(function (respuesta) {
            saveSession(getToken(), respuesta.usuario);
            document.getElementById("profile-name").textContent = respuesta.usuario.nombre + " " + respuesta.usuario.apellidos;
            document.getElementById("profile-role").textContent = respuesta.usuario.tipoUsuario === "administrador" ? "Administrador" : "Estudiante";
            actualizarAvatar(respuesta.usuario.imagen);
            profileForm.elements.password.value = "";
            mostrarMensajePerfil("Tus datos se actualizaron correctamente", "success");
            renderNavbar("perfil");
        })
        .catch(function (error) {
            mostrarMensajePerfil(error.message || "No fue posible guardar los cambios", "danger");
        })
        .finally(function () {
            boton.disabled = false;
        });
});

let imageInput = document.getElementById("profile-imagen");

imageInput.addEventListener("input", function () {
    actualizarAvatar(imageInput.value.trim());
});

cargarPerfil();
