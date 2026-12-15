"use strict";

const express = require("express");
const router = express.Router();
const User = require("../models/User");
const { verifyToken, verifyAdmin } = require("../middleware/auth");

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ROLES = ["estudiante", "administrador"];

function esUrlDeImagenValida(valor) {
  if (valor === "") return true;

  try {
    const url = new URL(valor);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch (err) {
    return false;
  }
}

// POST /api/usuarios - Registrar estudiante
// El rol siempre se asigna como "estudiante"
router.post("/usuarios", async (req, res, next) => {
  try {
    const codigoServidor = process.env.INVITE_CODE;
    if (!codigoServidor) {
      return res.status(500).json({ error: "El registro no está habilitado (falta configurar INVITE_CODE)" });
    }

    const codigoAcceso = typeof req.body.codigoAcceso === "string" ? req.body.codigoAcceso.trim() : "";
    if (!codigoAcceso || codigoAcceso !== codigoServidor) {
      return res.status(403).json({ error: "Código de invitación inválido" });
    }

    const nombre = typeof req.body.nombre === "string" ? req.body.nombre.trim() : "";
    const apellidos = typeof req.body.apellidos === "string" ? req.body.apellidos.trim() : "";
    const correo = typeof req.body.correo === "string" ? req.body.correo.trim().toLowerCase() : "";
    const password = typeof req.body.password === "string" ? req.body.password : "";
    const imagen = typeof req.body.imagen === "string" ? req.body.imagen.trim() : "";

    if (!nombre || !apellidos || !correo || !password) {
      return res.status(400).json({ error: "Nombre, apellidos, correo y contraseña son obligatorios" });
    }

    if (!EMAIL_REGEX.test(correo)) {
      return res.status(400).json({ error: "Ingresa un correo electrónico válido" });
    }

    if (password.length < 8) {
      return res.status(400).json({ error: "La contraseña debe tener al menos 8 caracteres" });
    }

    if (imagen.length > 500 || !esUrlDeImagenValida(imagen)) {
      return res.status(400).json({ error: "La imagen debe ser una URL válida (http o https)" });
    }

    const usuarioExistente = await User.findOne({ correo });
    if (usuarioExistente) {
      return res.status(409).json({ error: "Ya existe una cuenta con ese correo" });
    }

    const user = new User({
      nombre,
      apellidos,
      correo,
      password,
      imagen,
      tipoUsuario: "estudiante"
    });

    await user.save();
    const token = user.generateToken(password);

    return res.status(201).json({
      message: "Cuenta creada correctamente",
      token,
      user
    });
  } catch (err) {
    return next(err);
  }
});

// POST /api/login-Iniciar sesion
router.post("/login", async (req, res, next) => {
  try {
    const correo = typeof req.body.correo === "string" ? req.body.correo.trim().toLowerCase() : "";
    const password = typeof req.body.password === "string" ? req.body.password : "";

    if (!correo || !password) {
      return res.status(400).json({ error: "Correo y contraseña requeridos" });
    }

    const user = await User.findOne({ correo });
    if (!user) {
      return res.status(401).json({ error: "Credenciales inválidas" });
    }

    const token = user.generateToken(password);
    if (!token) {
      return res.status(401).json({ error: "Credenciales inválidas" });
    }

    return res.json({ token, user });
  } catch (err) {
    return next(err);
  }
});

// POST /api/logout - El frontend elimina el token guardado.
router.post("/logout", verifyToken, (req, res) => {
  return res.json({ ok: true, message: "Sesión cerrada correctamente" });
});

// GET /api/usuarios - Listar usuarios (solo administrador), con búsqueda y paginación.
router.get("/usuarios", verifyToken, verifyAdmin, async (req, res, next) => {
  try {
    const paginaSolicitada = Number.parseInt(req.query.page, 10);
    const limiteSolicitado = Number.parseInt(req.query.limit, 10);
    const pagina = Number.isInteger(paginaSolicitada) && paginaSolicitada > 0 ? paginaSolicitada : 1;
    const limite = Number.isInteger(limiteSolicitado) && limiteSolicitado > 0
      ? Math.min(limiteSolicitado, 50)
      : 10;
    const busqueda = typeof req.query.q === "string" ? req.query.q.trim() : "";

    const filtro = {};
    if (busqueda) {
      const textoSeguro = busqueda.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const expresion = new RegExp(textoSeguro, "i");
      filtro.$or = [
        { nombre: expresion },
        { apellidos: expresion },
        { correo: expresion }
      ];
    }

    const [usuarios, total] = await Promise.all([
      User.find(filtro)
        .select("-password")
        .sort({ createdAt: -1 })
        .skip((pagina - 1) * limite)
        .limit(limite),
      User.countDocuments(filtro)
    ]);

    return res.json({
      usuarios,
      total,
      pagina,
      limite,
      totalPaginas: Math.max(1, Math.ceil(total / limite))
    });
  } catch (err) {
    return next(err);
  }
});

// GET /api/usuarios/:idUsuario -Consultar el propio perfil o cualquier usuario si es Admin.
router.get("/usuarios/:idUsuario", verifyToken, async (req, res, next) => {
  try {
    const esAdmin = req.user.tipoUsuario === "administrador";
    const esPropio = req.user._id.toString() === req.params.idUsuario;

    if (!esAdmin && !esPropio) {
      return res.status(403).json({ error: "No tienes permiso para consultar este usuario" });
    }

    const user = await User.findById(req.params.idUsuario).select("-password");
    if (!user) {
      return res.status(404).json({ error: "Usuario no encontrado" });
    }

    return res.json(user);
  } catch (err) {
    return next(err);
  }
});

// PUT /api/usuarios/:idUsuario -Actualizar perfil propio o datos/rol como Admin
router.put("/usuarios/:idUsuario", verifyToken, async (req, res, next) => {
  try {
    const esAdmin = req.user.tipoUsuario === "administrador";
    const esPropio = req.user._id.toString() === req.params.idUsuario;

    if (!esAdmin && !esPropio) {
      return res.status(403).json({ error: "No tienes permiso para modificar este usuario" });
    }

    const user = await User.findById(req.params.idUsuario);
    if (!user) {
      return res.status(404).json({ error: "Usuario no encontrado" });
    }

    const { nombre, apellidos, correo, imagen, password, tipoUsuario } = req.body;

    if (nombre !== undefined) {
      if (typeof nombre !== "string" || !nombre.trim()) {
        return res.status(400).json({ error: "El nombre no puede estar vacío" });
      }
      user.nombre = nombre.trim();
    }

    if (apellidos !== undefined) {
      if (typeof apellidos !== "string" || !apellidos.trim()) {
        return res.status(400).json({ error: "Los apellidos no pueden estar vacíos" });
      }
      user.apellidos = apellidos.trim();
    }

    if (correo !== undefined) {
      if (typeof correo !== "string" || !EMAIL_REGEX.test(correo.trim())) {
        return res.status(400).json({ error: "Ingresa un correo electrónico válido" });
      }
      user.correo = correo.trim().toLowerCase();
    }

    if (imagen !== undefined) {
      if (typeof imagen !== "string" || imagen.trim().length > 500 || !esUrlDeImagenValida(imagen.trim())) {
        return res.status(400).json({ error: "La imagen debe ser una URL válida (http o https)" });
      }
      user.imagen = imagen.trim();
    }

    if (password !== undefined && password !== "") {
      if (typeof password !== "string" || password.length < 8) {
        return res.status(400).json({ error: "La nueva contraseña debe tener al menos 8 caracteres" });
      }
      user.password = password;
    }

    if (Object.prototype.hasOwnProperty.call(req.body, "tipoUsuario")) {
      if (!esAdmin) {
        return res.status(403).json({ error: "Solo un administrador puede cambiar roles" });
      }
      if (esPropio) {
        return res.status(400).json({ error: "No puedes cambiar tu propio rol" });
      }
      if (!ROLES.includes(tipoUsuario)) {
        return res.status(400).json({ error: "El tipo de usuario no es válido" });
      }
      user.tipoUsuario = tipoUsuario;
    }

    await user.save();

    return res.json({
      message: "Usuario actualizado correctamente",
      usuario: user
    });
  } catch (err) {
    return next(err);
  }
});

// DELETE /api/usuarios/:idUsuario - Eliminar usuario (solo administrador)
router.delete("/usuarios/:idUsuario", verifyToken, verifyAdmin, async (req, res, next) => {
  try {
    if (req.user._id.toString() === req.params.idUsuario) {
      return res.status(400).json({ error: "No puedes eliminar tu propia cuenta de administrador" });
    }

    const user = await User.findById(req.params.idUsuario);
    if (!user) {
      return res.status(404).json({ error: "Usuario no encontrado" });
    }

    await user.deleteOne();
    return res.json({ message: "Usuario eliminado correctamente" });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
