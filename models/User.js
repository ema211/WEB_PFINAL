"use strict";

const mongoose = require("mongoose");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");

const userSchema = new mongoose.Schema(
  {
    nombre: {
      type: String,
      required: [true, "El nombre es obligatorio"],
      trim: true,
      maxlength: [50, "El nombre no puede superar 50 caracteres"]
    },
    apellidos: {
      type: String,
      required: [true, "Los apellidos son obligatorios"],
      trim: true,
      maxlength: [70, "Los apellidos no pueden superar 70 caracteres"]
    },
    correo: {
      type: String,
      required: [true, "El correo es obligatorio"],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, "El correo no es válido"]
    },
    password: {
      type: String,
      required: [true, "La contraseña es obligatoria"],
      minlength: [8, "La contraseña debe tener al menos 8 caracteres"]
    },
    tipoUsuario: {
      type: String,
      enum: ["estudiante", "administrador"],
      default: "estudiante"
    },
    imagen: {
      type: String,
      default: "",
      trim: true
    }
  },
  { timestamps: true }
);

// Encripta la contraseña antes de guardar si fue creada o modificada.
userSchema.pre("save", function (next) {
  if (!this.isModified("password")) return next();

  this.password = bcrypt.hashSync(this.password, 10);
  next();
});

// Genera un JWT despues de comprobar la contraseña.
userSchema.methods.generateToken = function (passwordPlano) {
  const privateKey = process.env.TOKEN_KEY;

  if (!privateKey) {
    throw new Error("Falta configurar TOKEN_KEY en las variables de entorno");
  }

  if (!bcrypt.compareSync(passwordPlano, this.password)) {
    return null;
  }

  const payload = {
    _id: this._id,
    correo: this.correo,
    nombre: this.nombre,
    apellidos: this.apellidos,
    tipoUsuario: this.tipoUsuario
  };

  return jwt.sign(payload, privateKey, { expiresIn: "4h" });
};

// Nunca enviar la contraseña al frontend.
userSchema.methods.toJSON = function () {
  const obj = this.toObject();
  delete obj.password;
  return obj;
};

module.exports = mongoose.model("User", userSchema);
