"use strict";

const mongoose = require("mongoose");

const horarioBloqueSchema = new mongoose.Schema(
  {
    dia: {
      type: String,
      enum: ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"],
      required: [true, "El día es obligatorio"]
    },
    horaInicio: {
      type: String,
      required: [true, "La hora de inicio es obligatoria"],
      match: [/^\d{2}:\d{2}$/, "Formato de hora inválido (usar HH:MM)"]
    },
    horaFin: {
      type: String,
      required: [true, "La hora de fin es obligatoria"],
      match: [/^\d{2}:\d{2}$/, "Formato de hora inválido (usar HH:MM)"]
    },
    salon: {
      type: String,
      trim: true,
      default: ""
    },
    modalidadSesion: {
      type: String,
      enum: ["presencial", "en_linea", "asincrona"],
      default: "presencial"
    }
  },
  { _id: false }
);

const ofertaSchema = new mongoose.Schema(
  {
    idAsignatura: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Asignatura",
      required: [true, "La asignatura es obligatoria"]
    },
    profesor: {
      type: String,
      required: [true, "El profesor es obligatorio"],
      trim: true
    },
    periodo: {
      type: String,
      required: [true, "El periodo es obligatorio"],
      trim: true,
      default: "Verano 2027"
    },
    seccion: {
      type: String,
      trim: true,
      default: "Sección A"
    },
    aula: {
      type: String,
      trim: true,
      default: "Aula B-204"
    },
    modalidad: {
      type: String,
      enum: [
        "Presencial",
        "En línea",
        "Asíncrona",
        "Mixta (Presencial + En línea)",
        "Mixta (Presencial + Asíncrona)",
        "Mixta (En línea + Asíncrona)"
      ],
      default: "Presencial"
    },
    cupoDisponible: {
      type: Number,
      default: 20,
      min: 0
    },
    horarios: {
      type: [horarioBloqueSchema],
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.length > 0,
        message: "Debe registrar al menos un bloque de día y horario"
      }
    }
  },
  { timestamps: true }
);

module.exports = mongoose.model("Oferta", ofertaSchema);
