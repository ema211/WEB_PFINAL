"use strict";

document.addEventListener("DOMContentLoaded", () => {
  document.body.dataset.adminPage = "admin_asignaturas";
  renderNavbar("admin_asignaturas");
  const C = Catalogo, $ = C.$;
  const modal = bootstrap.Modal.getOrCreateInstance($("asig-modal"));
  let page = 1, records = [];
  
  async function cargar() {
    C.avisar("asig-feedback", "");
    $("asig-body").innerHTML = '<tr><td colspan="5">Cargando...</td></tr>';
    try {
      const r = await apiFetch("/asignaturas?" + C.qs({page,limit:8,search:$("asig-search").value.trim(),departamento:$("asig-depto").value}));
      records = C.lista(r);
      $("asig-body").innerHTML = records.length ? records.map(a => `<tr><td><span class="catalogo-badge">${C.esc(a.clave)}</span></td><td><strong>${C.esc(a.nombre)}</strong><div class="small text-secondary text-truncate" style="max-width:260px">${C.esc(a.descripcion)}</div></td><td>${C.esc(a.departamento)}</td><td>${C.esc(a.creditos)}</td><td><div class="catalogo-actions"><button class="btn btn-outline-primary btn-sm" data-edit="${C.esc(a._id)}" title="Editar"><i class="bi bi-pencil"></i></button><button class="btn btn-outline-danger btn-sm" data-del="${C.esc(a._id)}" title="Eliminar"><i class="bi bi-trash"></i></button></div></td></tr>`).join("") : '<tr><td colspan="5" class="text-center text-secondary p-4">Sin resultados</td></tr>';
      C.paginas("asig-pages",r.page||1,r.totalPages||1,n=>{page=n;cargar();});
    } catch(e) {$("asig-body").innerHTML="";C.avisar("asig-feedback",C.htmlError(e));}
  }
  const limpiar = () => {$("asig-form").reset();$("asig-id").value="";$("asig-form-error").textContent="";$("asig-modal-title").textContent="Nueva asignatura";};
  $("asig-nueva").addEventListener("click",()=>{limpiar();modal.show();});
  $("asig-body").addEventListener("click",async e=>{
    const edit=e.target.closest("[data-edit]"), del=e.target.closest("[data-del]");
    if(edit){
      const a=records.find(x=>x._id===edit.dataset.edit);if(!a)return;
      limpiar();$("asig-id").value=a._id;$("asig-clave").value=a.clave;$("asig-nombre").value=a.nombre;$("asig-creditos").value=a.creditos;$("asig-departamento").value=a.departamento;$("asig-descripcion").value=a.descripcion||"";$("asig-modal-title").textContent="Editar asignatura";modal.show();
    }
    if(del){
      const a=records.find(x=>x._id===del.dataset.del);if(!a||!confirm(`¿Eliminar ${a.clave} · ${a.nombre}?`))return;
      try{await apiFetch("/asignaturas/"+encodeURIComponent(a._id),{method:"DELETE"});await cargar();C.avisar("asig-feedback","Asignatura eliminada correctamente","success");}catch(err){C.avisar("asig-feedback",C.htmlError(err));}
    }
  });
  $("asig-form").addEventListener("submit",async e=>{
    e.preventDefault();const id=$("asig-id").value,btn=$("asig-guardar");
    const data={clave:$("asig-clave").value.trim().toUpperCase(),nombre:$("asig-nombre").value.trim(),creditos:Number($("asig-creditos").value),departamento:$("asig-departamento").value.trim(),descripcion:$("asig-descripcion").value.trim()};
    if(!data.clave||!data.nombre||!data.departamento||!Number.isInteger(data.creditos)||data.creditos<1||data.creditos>20){$("asig-form-error").textContent="Revisa los campos obligatorios y el rango de créditos";return;}
    btn.disabled=true;$("asig-form-error").textContent="";
    try{await apiFetch(id?"/asignaturas/"+encodeURIComponent(id):"/asignaturas",{method:id?"PUT":"POST",body:JSON.stringify(data)});modal.hide();page=1;await cargar();C.avisar("asig-feedback",id?"Asignatura actualizada":"Asignatura registrada","success");}
    catch(err){$("asig-form-error").textContent=C.htmlError(err);}finally{btn.disabled=false;}
  });
  $("asig-filtros").addEventListener("submit",e=>{e.preventDefault();page=1;cargar();});
  $("asig-clear").addEventListener("click",()=>{$("asig-filtros").reset();page=1;cargar();});
  C.accesoAdmin(cargar);
});
