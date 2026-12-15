"use strict";

/**
 * Utilidades puras para validar cruces de horario y calcular métricas del Comparador.
 * Se mantiene lógica simple y clara para reutilizar en el Back-end.
 */

const DIAS_SEMANA = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes"];
const LIMITE_CREDITOS = 40;

/**
 * Convierte una hora "HH:MM" (ej. "09:30") a minutos desde medianoche (570).
 */
function horaAMinutos(horaStr) {
  const partes = String(horaStr || "00:00").split(":");
  const horas = parseInt(partes[0], 10) || 0;
  const minutos = parseInt(partes[1], 10) || 0;
  return horas * 60 + minutos;
}

/**
 * Detecta:
 * 1) Asignaturas repetidas (dos ofertas distintas de la misma materia).
 * 2) Cruces de horario (mismo día con traslape: inicioA < finB && inicioB < finA).
 */
function esBloqueAsincrono(b) {
  return b && (b.modalidadSesion === "asincrona" || b.dia === "Sábado");
}

function detectarCruces(ofertas) {
  const cruces = [];
  const materiasDuplicadas = [];
  const asignaturasVistas = new Map();

  // 1. Revisar materias repetidas
  for (const oferta of ofertas) {
    const asig = oferta.idAsignatura;
    if (!asig) continue;
    const asigId = String(asig._id || asig);
    if (asignaturasVistas.has(asigId)) {
      materiasDuplicadas.push({
        clave: asig.clave || asigId,
        nombre: asig.nombre || "Asignatura",
        mensaje: `No puedes agregar dos secciones de ${asig.clave || "la misma materia"} en el mismo horario.`
      });
    } else {
      asignaturasVistas.set(asigId, asig);
    }
  }

  // 2. Comparar cada par de ofertas para detectar traslapes de día/hora
  for (let i = 0; i < ofertas.length; i++) {
    for (let j = i + 1; j < ofertas.length; j++) {
      const ofertaA = ofertas[i];
      const ofertaB = ofertas[j];
      const claveA = ofertaA.idAsignatura ? ofertaA.idAsignatura.clave : "Materia A";
      const claveB = ofertaB.idAsignatura ? ofertaB.idAsignatura.clave : "Materia B";

      const bloquesA = ofertaA.horarios || [];
      const bloquesB = ofertaB.horarios || [];

      for (const bA of bloquesA) {
        if (esBloqueAsincrono(bA)) continue;
        for (const bB of bloquesB) {
          if (esBloqueAsincrono(bB)) continue;
          if (bA.dia !== bB.dia) continue;

          const inicioA = horaAMinutos(bA.horaInicio);
          const finA = horaAMinutos(bA.horaFin);
          const inicioB = horaAMinutos(bB.horaInicio);
          const finB = horaAMinutos(bB.horaFin);

          // Hay empalme si un bloque empieza antes de que termine el otro
          if (inicioA < finB && inicioB < finA) {
            cruces.push({
              dia: bA.dia,
              horaInicio: inicioA >= inicioB ? bA.horaInicio : bB.horaInicio,
              horaFin: finA <= finB ? bA.horaFin : bB.horaFin,
              ofertaA: ofertaA._id,
              ofertaB: ofertaB._id,
              claveA,
              claveB,
              mensaje: `${bA.dia}, ${bA.horaInicio}–${bA.horaFin} · ${claveA} y ${claveB}`
            });
          }
        }
      }
    }
  }

  return {
    tieneCruces: cruces.length > 0,
    tieneDuplicadas: materiasDuplicadas.length > 0,
    totalCruces: cruces.length,
    cruces,
    materiasDuplicadas
  };
}

/**
 * Calcula las métricas usadas en las tarjetas de Mis Horarios y en la tabla del Comparador de Horarios.
 */
function calcularMetricas(ofertas) {
  let totalCreditos = 0;
  let minutosSincronos = 0;
  let minutosAsincronos = 0;

  // Agrupamos bloques síncronos por día (Lunes a Viernes)
  const bloquesPorDia = {};
  for (const dia of DIAS_SEMANA) {
    bloquesPorDia[dia] = [];
  }

  for (const oferta of ofertas) {
    if (oferta.idAsignatura && typeof oferta.idAsignatura.creditos === "number") {
      totalCreditos += oferta.idAsignatura.creditos;
    }

    const bloques = oferta.horarios || [];
    for (const b of bloques) {
      const inicio = horaAMinutos(b.horaInicio);
      const fin = horaAMinutos(b.horaFin);
      const duracion = fin > inicio ? fin - inicio : 0;

      if (esBloqueAsincrono(b)) {
        minutosAsincronos += duracion;
        continue;
      }

      minutosSincronos += duracion;
      if (bloquesPorDia[b.dia]) {
        bloquesPorDia[b.dia].push({ inicio, fin });
      }
    }
  }

  const diasMadrugada = [];
  const diasLibres = [];
  let minutosHuecos = 0;
  let horaMasTardeMin = 0;

  for (const dia of DIAS_SEMANA) {
    const lista = bloquesPorDia[dia];
    if (lista.length === 0) {
      diasLibres.push(dia);
      continue;
    }

    // Ordenamos los bloques del día cronológicamente
    lista.sort((a, b) => a.inicio - b.inicio);

    // Madrugada: tiene clase que empieza a las 07:00 o antes (420 min)
    if (lista[0].inicio <= 420) {
      diasMadrugada.push(dia);
    }

    // Seguimos la hora más tarde de salida
    const finUltimo = lista[lista.length - 1].fin;
    if (finUltimo > horaMasTardeMin) {
      horaMasTardeMin = finUltimo;
    }

    // Huecos: solo el tiempo libre entre la primera y última clase del mismo día
    for (let i = 0; i < lista.length - 1; i++) {
      const diferencia = lista[i + 1].inicio - lista[i].fin;
      if (diferencia > 0) {
        minutosHuecos += diferencia;
      }
    }
  }

  const horasSincronas = Number((minutosSincronos / 60).toFixed(1));
  const horasAsincronas = Number((minutosAsincronos / 60).toFixed(1));
  const horasSemana = Number(((minutosSincronos + minutosAsincronos) / 60).toFixed(1));
  const huecosHoras = Number((minutosHuecos / 60).toFixed(1));
  const diasConClase = DIAS_SEMANA.length - diasLibres.length;

  let resumen = `Concentras tus clases en ${diasConClase} día(s)`;
  if (huecosHoras === 0) {
    resumen += ", sin horas libres entre materias";
  } else {
    resumen += ` y tienes ${huecosHoras} h libres entre clases`;
  }
  if (horasAsincronas > 0) {
    resumen += ` (+ ${horasAsincronas} h asíncronas).`;
  } else {
    resumen += ".";
  }

  return {
    totalCreditos,
    limiteCreditos: LIMITE_CREDITOS,
    totalMaterias: ofertas.length,
    horasSemana,
    horasSincronas,
    horasAsincronas,
    madrugadas: {
      cantidad: diasMadrugada.length,
      dias: diasMadrugada
    },
    huecosHoras,
    diasLibres: {
      cantidad: diasLibres.length,
      dias: diasLibres
    },
    resumen
  };
}

module.exports = {
  DIAS_SEMANA,
  LIMITE_CREDITOS,
  horaAMinutos,
  detectarCruces,
  calcularMetricas
};
