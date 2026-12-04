"use strict";

document.addEventListener("DOMContentLoaded", () => {
  document.body.dataset.adminPage="admin_ofertas";
  renderNavbar("admin_ofertas");
  const C=Catalogo,$=C.$;
  const modal=bootstrap.Modal.getOrCreateInstance($("oferta-modal"));
  const dias=["Lunes","Martes","Miércoles","Jueves","Viernes","Sábado"];
  let page=1,records=[],asignaturas=[];
  async function cargarAsignaturas(){
    const r=await apiFetch("/asignaturas");
    asignaturas=C.lista(r);
    $("oferta-asignatura").innerHTML='<option value="">Selecciona una asignatura</option>'+asignaturas.map(a=>`<option value="${C.esc(a._id)}">${C.esc(a.clave)} · ${C.esc(a.nombre)}</option>`).join("");
  }
  function bloque(h={dia:"Lunes",horaInicio:"09:00",horaFin:"11:00"}){
    const div=document.createElement("div");div.className="row g-2 align-items-end border rounded p-2 oferta-bloque";
    div.innerHTML=`<div class="col-md-4"><label class="small">Día</label><select class="form-select form-select-sm ob-dia">${dias.map(d=>`<option ${d===h.dia?'selected':''}>${d}</option>`).join("")}</select></div><div class="col-md-3"><label class="small">Inicio</label><input type="time" class="form-control form-control-sm ob-inicio" value="${C.esc(h.horaInicio)}" required></div><div class="col-md-3"><label class="small">Fin</label><input type="time" class="form-control form-control-sm ob-fin" value="${C.esc(h.horaFin)}" required></div><div class="col-md-2"><button type="button" class="btn btn-outline-danger btn-sm w-100 ob-quitar"><i class="bi bi-trash"></i></button></div>`;
    $("oferta-bloques").append(div);
  }
  function horarioString(lista){return (lista||[]).map(h=>`<span class="catalogo-horario">${C.esc(h.dia)} ${C.esc(h.horaInicio)}–${C.esc(h.horaFin)}</span>`).join("");}
  async function cargar(){
    C.avisar("oferta-feedback","");$("oferta-body").innerHTML='<tr><td colspan="6">Cargando...</td></tr>';
    try{
      const r=await apiFetch("/ofertas?"+C.qs({page,limit:8,profesor:$("oferta-profesor-filter").value.trim(),periodo:$("oferta-periodo-filter").value,departamento:$("oferta-depto-filter").value}));
      records=C.lista(r);
      $("oferta-body").innerHTML=records.length?records.map(o=>`<tr><td><strong>${C.esc(o.idAsignatura?.clave||"—")}</strong><div class="small text-secondary">${C.esc(o.idAsignatura?.nombre||"Asignatura eliminada")}</div></td><td>${C.esc(o.profesor)}</td><td>${C.esc(o.seccion)}<div class="small text-secondary">${C.esc(o.periodo)} · ${C.esc(o.aula)}</div></td><td>${horarioString(o.horarios)}</td><td><span class="catalogo-badge">${C.esc(o.cupoDisponible)}</span></td><td><div class="catalogo-actions"><button class="btn btn-outline-primary btn-sm" title="Editar oferta" data-edit="${C.esc(o._id)}"><i class="bi bi-pencil"></i></button><button class="btn btn-outline-danger btn-sm" title="Eliminar oferta" data-del="${C.esc(o._id)}"><i class="bi bi-trash"></i></button></div></td></tr>`).join(""):'<tr><td colspan="6" class="text-center text-secondary p-4">No hay ofertas para estos filtros</td></tr>';
      C.paginas("oferta-pages",r.page||1,r.totalPages||1,n=>{page=n;cargar();});
    }catch(e){$("oferta-body").innerHTML="";C.avisar("oferta-feedback",C.htmlError(e));}
  }
  function limpiar(){
    $("oferta-form").reset();$("oferta-id").value="";$("oferta-form-error").textContent="";$("oferta-bloques").innerHTML="";
    $("oferta-modal-title").textContent="Registrar nueva oferta";bloque();
  }
  $("oferta-nueva").addEventListener("click",()=>{limpiar();modal.show();});
  $("oferta-add-horario").addEventListener("click",()=>{if($("oferta-bloques").children.length<12)bloque();});
  $("oferta-bloques").addEventListener("click",e=>{
    const b=e.target.closest(".ob-quitar");if(b&&$("oferta-bloques").children.length>1)b.closest(".oferta-bloque").remove();
  });
  $("oferta-body").addEventListener("click",async e=>{
    const edit=e.target.closest("[data-edit]"),del=e.target.closest("[data-del]");
    if(edit){const o=records.find(r=>r._id===edit.dataset.edit);if(!o)return;
      limpiar();$("oferta-id").value=o._id;$("oferta-asignatura").value=o.idAsignatura?._id||o.idAsignatura;$("oferta-profesor").value=o.profesor;
      $("oferta-periodo").value=o.periodo;$("oferta-seccion").value=o.seccion;$("oferta-aula").value=o.aula;$("oferta-cupo").value=o.cupoDisponible;
      $("oferta-bloques").innerHTML="";(o.horarios||[]).forEach(bloque);$("oferta-modal-title").textContent="Editar oferta";modal.show();}
    if(del){const o=records.find(r=>r._id===del.dataset.del);if(!o||!confirm(`¿Eliminar oferta ${o.idAsignatura?.clave||""} · ${o.seccion}?`))return;
      try{await apiFetch("/ofertas/"+encodeURIComponent(o._id),{method:"DELETE"});await cargar();C.avisar("oferta-feedback","Oferta eliminada correctamente","success");}catch(err){C.avisar("oferta-feedback",C.htmlError(err));}}
  });
  $("oferta-form").addEventListener("submit",async e=>{
    e.preventDefault();const id=$("oferta-id").value,btn=$("oferta-guardar");
    const data={idAsignatura:$("oferta-asignatura").value,profesor:$("oferta-profesor").value.trim(),periodo:$("oferta-periodo").value.trim(),seccion:$("oferta-seccion").value.trim(),aula:$("oferta-aula").value.trim(),cupoDisponible:Number($("oferta-cupo").value),horarios:Array.from($("oferta-bloques").querySelectorAll(".oferta-bloque")).map(b=>({dia:b.querySelector(".ob-dia").value,horaInicio:b.querySelector(".ob-inicio").value,horaFin:b.querySelector(".ob-fin").value}))};
    let error="";
    if(!data.idAsignatura||!data.profesor||!data.periodo)error="Faltan datos obligatorios";
    else if(!Number.isInteger(data.cupoDisponible)||data.cupoDisponible<0)error="Cupo inválido";
    else if(!data.horarios.length||data.horarios.some(h=>!h.horaInicio||!h.horaFin||h.horaInicio>=h.horaFin))error="Revisa el horario de inicio y fin";
    else if(data.horarios.some((h,i)=>data.horarios.some((b,j)=>i!==j&&h.dia===b.dia&&h.horaInicio<b.horaFin&&b.horaInicio<h.horaFin)))error="Los horarios se traslapan entre sí";
    if(error){$("oferta-form-error").textContent=error;return;}
    btn.disabled=true;$("oferta-form-error").textContent="";
    try{await apiFetch(id?"/ofertas/"+encodeURIComponent(id):"/ofertas",{method:id?"PUT":"POST",body:JSON.stringify(data)});modal.hide();page=1;await cargar();C.avisar("oferta-feedback",id?"Oferta actualizada":"Oferta creada","success");}
    catch(err){$("oferta-form-error").textContent=C.htmlError(err);}finally{btn.disabled=false;}
  });
  $("oferta-filtros").addEventListener("submit",e=>{e.preventDefault();page=1;cargar();});
  $("oferta-clear").addEventListener("click",()=>{$("oferta-filtros").reset();page=1;cargar();});
  C.accesoAdmin(async()=>{try{await cargarAsignaturas();await cargar();}catch(err){C.avisar("oferta-feedback",C.htmlError(err));}});
});
