"use strict";

/**
 * Módulo para crear y administrar los horarios de los estudiantes.
 */

const express = require("express");
const router = express.Router();
const Horario = require("../models/Horario");
const Oferta = require("../models/Oferta");
const Prerrequisito = require("../models/Prerrequisito");
const Historial = require("../models/Historial");
const { verifyToken } = require("../middleware/auth");
const {
  LIMITE_CREDITOS,
  detectarCruces,
  calcularMetricas
} = require("../utils/horarios_utils");

/**
 * Agrega cruces y métricas calculadas al documento de Horario antes de enviarlo al cliente.
 */
function enriquecerHorario(horarioDoc) {
  const obj = horarioDoc.toObject();
  const ofertas = obj.ofertas || [];
  const validacionCruces = detectarCruces(ofertas);
  const metricas = calcularMetricas(ofertas);

  return {
    ...obj,
    cruces: validacionCruces,
    metricas
  };
}

/**
 * Valida las ofertas seleccionadas antes de guardar en MongoDB:
 * 1. Que existan en BD.
 * 2. Que no se repita la misma asignatura.
 * 3. Que no exceda el límite de 40 créditos.
 * 4. Que el estudiante cumpla los prerrequisitos según su Historial Académico.
 * 5. Detección de cruces de horario (bloquea si estado === "guardado").
 */
async function validarOfertasParaHorario(idUsuario, ofertaIds, estado) {
  const idsUnicos = [...new Set((ofertaIds || []).map((id) => String(id)))];

  if (idsUnicos.length === 0) {
    return { ok: true, ofertas: [], cruces: detectarCruces([]) };
  }

  const ofertas = await Oferta.find({ _id: { $in: idsUnicos } }).populate("idAsignatura");
  if (ofertas.length !== idsUnicos.length) {
    return {
      ok: false,
      status: 400,
      error: "Una o más ofertas seleccionadas no existen en la base de datos."
    };
  }

  // Validar duplicados y cruces
  const resultadoCruces = detectarCruces(ofertas);
  if (resultadoCruces.tieneDuplicadas) {
    return {
      ok: false,
      status: 400,
      error: resultadoCruces.materiasDuplicadas[0].mensaje,
      detalle: resultadoCruces.materiasDuplicadas
    };
  }

  // Validar tope de créditos (40)
  const metricas = calcularMetricas(ofertas);
  if (metricas.totalCreditos > LIMITE_CREDITOS) {
    return {
      ok: false,
      status: 400,
      error: `El horario excede el límite de ${LIMITE_CREDITOS} créditos (actual: ${metricas.totalCreditos}).`
    };
  }

  // Validar prerrequisitos contra el historial académico del estudiante
  const asignaturaIds = ofertas
    .filter((o) => o.idAsignatura)
    .map((o) => o.idAsignatura._id);

  const [prerrequisitos, historial] = await Promise.all([
    Prerrequisito.find({ idAsignatura: { $in: asignaturaIds } })
      .populate("idAsignatura")
      .populate("idPrerrequisito"),
    Historial.find({ idUsuario })
  ]);

  const aprobadasSet = new Set(historial.map((h) => String(h.idAsignatura)));
  const faltantes = [];

  for (const regla of prerrequisitos) {
    const reqId = String(regla.idPrerrequisito._id);
    if (!aprobadasSet.has(reqId)) {
      faltantes.push({
        asignatura: regla.idAsignatura.clave,
        requiere: regla.idPrerrequisito.clave,
        nombreRequerido: regla.idPrerrequisito.nombre
      });
    }
  }

  if (faltantes.length > 0) {
    const texto = faltantes.map((f) => `${f.asignatura} requiere ${f.requiere}`).join(", ");
    return {
      ok: false,
      status: 400,
      error: `No cumples con los prerrequisitos requeridos: ${texto}.`,
      faltantes
    };
  }

  // Si intenta guardar versión definitiva ("guardado"), no debe tener cruces
  if (estado === "guardado" && resultadoCruces.tieneCruces) {
    return {
      ok: false,
      status: 409,
      error: "Cruce de horario detectado. Resuelve los empalmes antes de guardar la versión final.",
      cruces: resultadoCruces.cruces
    };
  }

  return { ok: true, ofertas, cruces: resultadoCruces };
}

// GET /api/horarios — Lista todos los horarios del estudiante autenticado
router.get("/horarios", verifyToken, async (req, res, next) => {
  try {
    const horarios = await Horario.find({ idUsuario: req.userInfo._id })
      .populate({
        path: "ofertas",
        populate: { path: "idAsignatura" }
      })
      .sort({ updatedAt: -1 });

    res.json(horarios.map(enriquecerHorario));
  } catch (err) {
    next(err);
  }
});

// GET /api/horarios/:idHorario — Detalle de un horario con cruces y métricas
router.get("/horarios/:idHorario", verifyToken, async (req, res, next) => {
  try {
    const horario = await Horario.findOne({
      _id: req.params.idHorario,
      idUsuario: req.userInfo._id
    }).populate({
      path: "ofertas",
      populate: { path: "idAsignatura" }
    });

    if (!horario) {
      return res.status(404).json({ error: "Horario no encontrado" });
    }

    res.json(enriquecerHorario(horario));
  } catch (err) {
    next(err);
  }
});

// POST /api/horarios — Crea un nuevo horario para el estudiante
router.post("/horarios", verifyToken, async (req, res, next) => {
  try {
    const { nombre, etiqueta, periodo, estado, ofertas } = req.body;

    if (!nombre || !nombre.trim()) {
      return res.status(400).json({ error: "El nombre del horario es obligatorio" });
    }

    const estadoFinal = estado === "guardado" ? "guardado" : "borrador";
    const validacion = await validarOfertasParaHorario(req.userInfo._id, ofertas, estadoFinal);
    if (!validacion.ok) {
      return res.status(validacion.status).json(validacion);
    }

    const nuevo = await Horario.create({
      idUsuario: req.userInfo._id,
      nombre: nombre.trim(),
      etiqueta: (etiqueta || "Personalizado").trim(),
      periodo: (periodo || "Otoño 2026").trim(),
      estado: estadoFinal,
      ofertas: ofertas || []
    });

    const poblado = await Horario.findById(nuevo._id).populate({
      path: "ofertas",
      populate: { path: "idAsignatura" }
    });

    res.status(201).json(enriquecerHorario(poblado));
  } catch (err) {
    next(err);
  }
});

// POST /api/horarios/:idHorario/clonar — Duplica un horario existente del estudiante
router.post("/horarios/:idHorario/clonar", verifyToken, async (req, res, next) => {
  try {
    const original = await Horario.findOne({
      _id: req.params.idHorario,
      idUsuario: req.userInfo._id
    });

    if (!original) {
      return res.status(404).json({ error: "Horario original no encontrado" });
    }

    const copia = await Horario.create({
      idUsuario: req.userInfo._id,
      nombre: req.body.nombre ? req.body.nombre.trim() : `${original.nombre} (Copia)`,
      etiqueta: original.etiqueta,
      periodo: original.periodo,
      estado: original.estado,
      ofertas: original.ofertas
    });

    const poblado = await Horario.findById(copia._id).populate({
      path: "ofertas",
      populate: { path: "idAsignatura" }
    });

    res.status(201).json(enriquecerHorario(poblado));
  } catch (err) {
    next(err);
  }
});

// PUT /api/horarios/:idHorario — Modifica nombre, etiqueta, estado o materias del horario
router.put("/horarios/:idHorario", verifyToken, async (req, res, next) => {
  try {
    const horario = await Horario.findOne({
      _id: req.params.idHorario,
      idUsuario: req.userInfo._id
    });

    if (!horario) {
      return res.status(404).json({ error: "Horario no encontrado" });
    }

    const { nombre, etiqueta, periodo, estado, ofertas } = req.body;
    const estadoFinal = estado || horario.estado;
    const ofertasFinal = Array.isArray(ofertas) ? ofertas : horario.ofertas;

    const validacion = await validarOfertasParaHorario(req.userInfo._id, ofertasFinal, estadoFinal);
    if (!validacion.ok) {
      return res.status(validacion.status).json(validacion);
    }

    if (nombre !== undefined) horario.nombre = nombre.trim();
    if (etiqueta !== undefined) horario.etiqueta = etiqueta.trim();
    if (periodo !== undefined) horario.periodo = periodo.trim();
    horario.estado = estadoFinal;
    horario.ofertas = ofertasFinal;

    await horario.save();

    const poblado = await Horario.findById(horario._id).populate({
      path: "ofertas",
      populate: { path: "idAsignatura" }
    });

    res.json(enriquecerHorario(poblado));
  } catch (err) {
    next(err);
  }
});

// DELETE /api/horarios/:idHorario — Elimina un horario del estudiante
router.delete("/horarios/:idHorario", verifyToken, async (req, res, next) => {
  try {
    const eliminado = await Horario.findOneAndDelete({
      _id: req.params.idHorario,
      idUsuario: req.userInfo._id
    });

    if (!eliminado) {
      return res.status(404).json({ error: "Horario no encontrado" });
    }

    res.json({ ok: true, message: "Horario eliminado correctamente", _id: eliminado._id });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
