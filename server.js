"use strict";

require("dotenv").config();

const express = require("express");
const cors = require("cors");
const path = require("path");
const connectDB = require("./config/db");

// Rutas separadas por módulo (cada integrante trabaja en su propio archivo)
const authUsersRoutes = require("./routes/auth_users");   // Nathalie
const catalogoRoutes = require("./routes/catalogo");      // Daniel
const seriacionRoutes = require("./routes/seriacion");    // Josué
const horariosRoutes = require("./routes/horarios");      // Jesús

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors({
  origin: "*",
  methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "x-auth", "Authorization"]
}));

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Archivos estáticos del Front-end
app.use(express.static(path.join(__dirname, "public")));

// Healthcheck útil para Render
app.get("/api/health", (req, res) => {
  res.json({ ok: true, app: "UniSchedule", periodo: "Verano 2027" });
});

// Montaje de rutas de la REST API
app.use("/api", authUsersRoutes);
app.use("/api", catalogoRoutes);
app.use("/api", seriacionRoutes);
app.use("/api", horariosRoutes);

// 404 para rutas de API inexistentes
app.use("/api", (req, res) => {
  res.status(404).json({ error: `Ruta API no encontrada: ${req.method} ${req.originalUrl}` });
});

// 404 para páginas web inexistentes
app.use((req, res) => {
  res.status(404).sendFile(path.join(__dirname, "public", "404.html"));
});

// Manejador global de errores
app.use((err, req, res, next) => {
  console.error("Error no controlado:", err);
  if (err.name === "ValidationError") {
    return res.status(400).json({ error: "Error de validación", detalle: err.message });
  }
  if (err.name === "CastError") {
    return res.status(400).json({ error: "ID con formato inválido" });
  }
  if (err.code === 11000) {
    return res.status(409).json({ error: "Registro duplicado en la base de datos" });
  }
  res.status(err.status || 500).json({
    error: err.message || "Error interno del servidor"
  });
});

// Iniciar servidor
connectDB().then(() => {
  app.listen(PORT, () => {
    console.log(`UniSchedule escuchando en http://localhost:${PORT}`);
  });
});
