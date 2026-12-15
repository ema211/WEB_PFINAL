"use strict";

const mongoose = require("mongoose");

const horarioSchema = new mongoose.Schema(
  {
    idUsuario: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },
    nombre: {
      type: String,
      required: [true, "El nombre del horario es obligatorio"],
      trim: true
    },
    etiqueta: {
      type: String,
      trim: true,
      default: "Personalizado"
    },
    periodo: {
      type: String,
      trim: true,
      default: "Verano 2027"
    },
    estado: {
      type: String,
      enum: ["borrador", "guardado"],
      default: "borrador"
    },
    ofertas: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Oferta"
      }
    ],
    fechaCreacion: {
      type: Date,
      default: Date.now
    }
  },
  { timestamps: true }
);

module.exports = mongoose.model("Horario", horarioSchema);
