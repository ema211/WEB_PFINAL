"use strict";

/** Módulo Daniel: Catálogo y Oferta Académica. */
const express = require("express");
const mongoose = require("mongoose");
const Asignatura = require("../models/Asignatura");
const Oferta = require("../models/Oferta");
const Prerrequisito = require("../models/Prerrequisito");
const Historial = require("../models/Historial");
const Horario = require("../models/Horario");
const { verifyToken, verifyAdmin } = require("../middleware/auth");
const router = express.Router();

const DIAS = new Set(["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"]);
const idValido = (id) => mongoose.isValidObjectId(id);
const limpiar = (v) => typeof v === "string" ? v.trim() : "";
const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const error = (res, status, message) => res.status(status).json({ error: message });
const paginacion = (query) => {
  const solicita = query.page !== undefined || query.limit !== undefined;
  const page = Math.max(1, Math.min(100000, parseInt(query.page, 10) || 1));
  const limit = Math.max(1, Math.min(1000, parseInt(query.limit, 10) || 8));
  return { solicita, page, limit, skip: (page - 1) * limit };
};
const enviarListado = async (res, modelo, filtro, query, opciones = {}) => {
  const p = paginacion(query);
  let consulta = modelo.find(filtro).sort(opciones.sort || { _id: -1 });
  if (opciones.populate) consulta = consulta.populate(opciones.populate);
  if (p.solicita) {
    const total = await modelo.countDocuments(filtro);
    const data = await consulta.skip(p.skip).limit(p.limit);
    return res.json({ data, total, page: p.page, limit: p.limit, totalPages: Math.max(1, Math.ceil(total / p.limit)) });
  }
  return res.json(await consulta);
};
const datosAsignatura = (body) => ({
  clave: limpiar(body.clave).toUpperCase(),
  nombre: limpiar(body.nombre),
  creditos: Number(body.creditos),
  departamento: limpiar(body.departamento),
  descripcion: limpiar(body.descripcion)
});
const validarAsignatura = (d) => {
  if (!/^[A-Z0-9-]{3,12}$/.test(d.clave)) return "La clave debe tener 3 a 12 caracteres alfanuméricos";
  if (!d.nombre || d.nombre.length > 120) return "Nombre requerido (máximo 120 caracteres)";
  if (!Number.isInteger(d.creditos) || d.creditos < 1 || d.creditos > 20) return "Los créditos deben ser enteros de 1 a 20";
  if (!d.departamento || d.departamento.length > 100) return "Departamento obligatorio (máximo 100 caracteres)";
  if (d.descripcion.length > 1500) return "Descripción demasiado larga";
  return null;
};
const datosOferta = (body) => ({
  idAsignatura: body.idAsignatura,
  profesor: limpiar(body.profesor),
  periodo: limpiar(body.periodo),
  seccion: limpiar(body.seccion) || "Sección A",
  aula: limpiar(body.aula) || "Por asignar",
  cupoDisponible: Number(body.cupoDisponible),
  horarios: Array.isArray(body.horarios) ? body.horarios.map(h => ({
    dia: limpiar(h.dia), horaInicio: limpiar(h.horaInicio), horaFin: limpiar(h.horaFin)
  })) : []
});
function validarOferta(d) {
  if (!idValido(d.idAsignatura)) return "Debes seleccionar una asignatura válida";
  if (!d.profesor || d.profesor.length > 120) return "Nombre del profesor obligatorio";
  if (!d.periodo || d.periodo.length > 80) return "Periodo obligatorio";
  if (!d.seccion || d.seccion.length > 50 || !d.aula || d.aula.length > 80) return "Sección o aula inválida";
  if (!Number.isInteger(d.cupoDisponible) || d.cupoDisponible < 0 || d.cupoDisponible > 1000) return "Cupo inválido (0 a 1000)";
  if (!d.horarios.length || d.horarios.length > 12) return "Registra entre 1 y 12 bloques de horario";
  const porDia = new Map();
  for (const h of d.horarios) {
    if (!DIAS.has(h.dia)) return "Día de la semana inválido";
    const regex = /^([01]\d|2[0-3]):[0-5]\d$/;
    if (!regex.test(h.horaInicio) || !regex.test(h.horaFin) || h.horaInicio >= h.horaFin) {
      return "Cada bloque debe tener horas HH:MM válidas, con inicio anterior al fin";
    }
    const b = porDia.get(h.dia) || [];
    if (b.some(x => h.horaInicio < x.horaFin && x.horaInicio < h.horaFin)) {
      return `Hay bloques traslapados dentro de la oferta el día ${h.dia}`;
    }
    b.push(h);
    porDia.set(h.dia, b);
  }
  return null;
}
const filtroAsignaturas = q => {
  const filtro = {};
  const search = limpiar(q.search || q.q || q.buscar);
  if (search) filtro.$or = [
    { clave: new RegExp(escapeRegex(search), "i") },
    { nombre: new RegExp(escapeRegex(search), "i") }
  ];
  if (limpiar(q.departamento)) filtro.departamento = limpiar(q.departamento);
  if (q.creditos !== undefined && String(q.creditos) !== "") {
    const n = Number(q.creditos);
    if (!Number.isInteger(n) || n < 1 || n > 20) return { error: "Créditos inválidos" };
    filtro.creditos = n;
  }
  return { filtro };
};

// GET compatibles: sin page/limit devuelven ARREGLO para no romper al resto del equipo.
// Con ?page=1&limit=8 devuelven { data, total, page, limit, totalPages }.
router.get("/asignaturas", async (req, res, next) => {
  try {
    const r = filtroAsignaturas(req.query);
    if (r.error) return error(res, 400, r.error);
    // Filtro opcional por día y/u hora: sólo materias con oferta en ese bloque.
    // Sin estos parámetros se mantiene la respuesta original para el Constructor.
    const dia = limpiar(req.query.dia), hora = limpiar(req.query.hora);
    if (dia || hora) {
      if (dia && !DIAS.has(dia)) return error(res, 400, "Día inválido");
      if (hora && !/^([01]\d|2[0-3]):[0-5]\d$/.test(hora)) return error(res, 400, "Hora inválida");
      const bloque = {};
      if (dia) bloque.dia = dia;
      if (hora) { bloque.horaInicio = { $lte: hora }; bloque.horaFin = { $gt: hora }; }
      const ids = await Oferta.distinct("idAsignatura", { horarios: { $elemMatch: bloque } });
      r.filtro._id = { $in: ids };
    }
    return await enviarListado(res, Asignatura, r.filtro, req.query, { sort: { clave: 1 } });
  } catch (e) { next(e); }
});
router.get("/asignaturas/:idAsignatura", async (req, res, next) => {
  try {
    if (!idValido(req.params.idAsignatura)) return error(res, 400, "ID inválido");
    const a = await Asignatura.findById(req.params.idAsignatura);
    return a ? res.json(a) : error(res, 404, "Asignatura no encontrada");
  } catch (e) { next(e); }
});
router.post("/asignaturas", verifyToken, verifyAdmin, async (req, res, next) => {
  try {
    const d = datosAsignatura(req.body || {});
    const problema = validarAsignatura(d);
    if (problema) return error(res, 400, problema);
    const a = await Asignatura.create(d);
    return res.status(201).json(a);
  } catch (e) { next(e); }
});
router.put("/asignaturas/:idAsignatura", verifyToken, verifyAdmin, async (req, res, next) => {
  try {
    if (!idValido(req.params.idAsignatura)) return error(res, 400, "ID inválido");
    const d = datosAsignatura(req.body || {});
    const problema = validarAsignatura(d);
    if (problema) return error(res, 400, problema);
    const a = await Asignatura.findByIdAndUpdate(req.params.idAsignatura, d, { new: true, runValidators: true });
    return a ? res.json(a) : error(res, 404, "Asignatura no encontrada");
  } catch (e) { next(e); }
});
router.delete("/asignaturas/:idAsignatura", verifyToken, verifyAdmin, async (req, res, next) => {
  try {
    const id = req.params.idAsignatura;
    if (!idValido(id)) return error(res, 400, "ID inválido");
    if (!await Asignatura.exists({ _id: id })) return error(res, 404, "Asignatura no encontrada");
    // Evitar romper horarios, ofertas, historial académico y cadenas de seriación.
    if (await Oferta.exists({ idAsignatura: id }) ||
        await Prerrequisito.exists({ $or: [{ idAsignatura: id }, { idPrerrequisito: id }] }) ||
        await Historial.exists({ idAsignatura: id })) {
      return error(res, 409, "No se puede eliminar: esta asignatura se utiliza en ofertas, prerrequisitos o historial");
    }
    await Asignatura.deleteOne({ _id: id });
    return res.json({ ok: true, message: "Asignatura eliminada" });
  } catch (e) { next(e); }
});

router.get("/ofertas", async (req, res, next) => {
  try {
    const q = req.query;
    const f = {};
    const field = limpiar(q.idAsignatura);
    if (field) {
      if (!idValido(field)) return error(res, 400, "ID de asignatura inválido");
      f.idAsignatura = field;
    }
    if (limpiar(q.periodo)) f.periodo = limpiar(q.periodo);
    if (limpiar(q.profesor)) f.profesor = new RegExp(escapeRegex(limpiar(q.profesor)), "i");
    const depto = limpiar(q.departamento);
    if (depto) {
      const materias = await Asignatura.find({ departamento: depto }).select("_id");
      f.idAsignatura = { $in: materias.map(x => x._id) };
      if (field) f.idAsignatura = { $in: materias.map(x => String(x._id)).filter(id => id === field) };
    }
    const dia = limpiar(q.dia);
    const hora = limpiar(q.hora);
    if (dia && !DIAS.has(dia)) return error(res, 400, "Día inválido");
    if (hora && !/^([01]\d|2[0-3]):[0-5]\d$/.test(hora)) return error(res, 400, "Hora inválida");
    if (dia || hora) {
      const bloque = {};
      if (dia) bloque.dia = dia;
      if (hora) { bloque.horaInicio = { $lte: hora }; bloque.horaFin = { $gt: hora }; }
      f.horarios = { $elemMatch: bloque };
    }
    return await enviarListado(res, Oferta, f, q, { sort: { periodo: -1, profesor: 1 }, populate: "idAsignatura" });
  } catch (e) { next(e); }
});
router.get("/ofertas/:idOferta", async (req, res, next) => {
  try {
    if (!idValido(req.params.idOferta)) return error(res, 400, "ID inválido");
    const o = await Oferta.findById(req.params.idOferta).populate("idAsignatura");
    return o ? res.json(o) : error(res, 404, "Oferta no encontrada");
  } catch (e) { next(e); }
});
router.post("/ofertas", verifyToken, verifyAdmin, async (req, res, next) => {
  try {
    const d = datosOferta(req.body || {});
    const problema = validarOferta(d);
    if (problema) return error(res, 400, problema);
    if (!await Asignatura.exists({ _id: d.idAsignatura })) return error(res, 404, "Asignatura no encontrada");
    const o = await Oferta.create(d);
    return res.status(201).json(await Oferta.findById(o._id).populate("idAsignatura"));
  } catch (e) { next(e); }
});
router.put("/ofertas/:idOferta", verifyToken, verifyAdmin, async (req, res, next) => {
  try {
    if (!idValido(req.params.idOferta)) return error(res, 400, "ID inválido");
    const d = datosOferta(req.body || {});
    const problema = validarOferta(d);
    if (problema) return error(res, 400, problema);
    if (!await Asignatura.exists({ _id: d.idAsignatura })) return error(res, 404, "Asignatura no encontrada");
    const o = await Oferta.findByIdAndUpdate(req.params.idOferta, d, { new: true, runValidators: true });
    if (!o) return error(res, 404, "Oferta no encontrada");
    return res.json(await o.populate("idAsignatura"));
  } catch (e) { next(e); }
});
router.delete("/ofertas/:idOferta", verifyToken, verifyAdmin, async (req, res, next) => {
  try {
    const id = req.params.idOferta;
    if (!idValido(id)) return error(res, 400, "ID inválido");
    if (!await Oferta.exists({ _id: id })) return error(res, 404, "Oferta no encontrada");
    if (await Horario.exists({ ofertas: id })) return error(res, 409, "No se puede eliminar: la oferta está en un horario guardado");
    await Oferta.deleteOne({ _id: id });
    return res.json({ ok: true, message: "Oferta eliminada" });
  } catch (e) { next(e); }
});

module.exports = router;
