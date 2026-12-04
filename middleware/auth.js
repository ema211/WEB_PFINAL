"use strict";

const jwt = require("jsonwebtoken");
const User = require("../models/User");

function getTokenFromRequest(req) {
  const xAuth = req.get("x-auth");
  if (xAuth) return xAuth;

  const authHeader = req.get("Authorization");
  if (authHeader && authHeader.startsWith("Bearer ")) {
    return authHeader.slice(7).trim();
  }

  return null;
}

async function verifyToken(req, res, next) {
  const token = getTokenFromRequest(req);

  if (!token) {
    return res.status(401).json({ error: "Token de autenticación requerido" });
  }

  const privateKey = process.env.TOKEN_KEY;
  if (!privateKey) {
    return res.status(500).json({ error: "El servidor no tiene configurada la clave JWT" });
  }

  let decoded;
  try {
    decoded = jwt.verify(token, privateKey);
  } catch (err) {
    return res.status(401).json({ error: "Token inválido o expirado" });
  }

  try {
    
    // Consultar el usuario actual también permite reconocer cambios de rol.
    const user = await User.findById(decoded._id).select("-password");

    if (!user) {
      return res.status(401).json({ error: "La cuenta asociada al token ya no existe" });
    }

    req.userInfo = Object.assign({}, decoded, {
      correo: user.correo,
      nombre: user.nombre,
      apellidos: user.apellidos,
      tipoUsuario: user.tipoUsuario
    });
    req.user = user;
    return next();
  } catch (err) {
    return next(err);
  }
}

function verifyAdmin(req, res, next) {
  if (!req.user || req.user.tipoUsuario !== "administrador") {
    return res.status(403).json({
      error: "Acceso denegado: se requieren privilegios de administrador"
    });
  }

  return next();
}

module.exports = { verifyToken, verifyAdmin };
