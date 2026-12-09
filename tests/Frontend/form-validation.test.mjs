import {mountCheckout} from '../../public/ui/checkout.js';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {hasEmailDomainExtension, formIdentity, fieldMessage, collectIssues, fieldsForError, chooseServerForm, enhanceValidation, shouldCheckCurrentPassword} from '../../public/ui/form-validation.js';

// El adaptador DOM permite comprobar ámbito, eventos y accesibilidad sin dependencias.
// Las flags de ValidityState se suministran explícitamente: no simula un navegador.
class Element {
    constructor(tag='div') {this.tagName=tag.toUpperCase();this.attrs=new Map();this.children=[];this.hidden=false;this.value='';this.type='text';this.name='';this.dataset={};this.labels=[];this.validity={valid:true};this.required=false;this.minLength=-1;this.maxLength=-1;this.disabled=false;this.checked=false;this._text='';}
    get willValidate(){return !this.disabled && !['hidden','button','submit'].includes(this.type);}
    setAttribute(k,v){this.attrs.set(k,String(v));}
    getAttribute(k){return this.attrs.get(k)??null;}
    removeAttribute(k){this.attrs.delete(k);}
    hasAttribute(k){return this.attrs.has(k);}
    append(...nodes){for(const n of nodes){if(n.parent)n.remove();n.parent=this;this.children.push(n);if(n.tagName==='INPUT'&&this.elements&&!this.elements.includes(n))this.elements.push(n);}}
    prepend(n){n.parent=this;this.children.unshift(n);}
    before(n){const p=this.parent;if(!p)throw Error('Sin padre');n.parent=p;p.children.splice(p.children.indexOf(this),0,n);}
    after(n){const p=this.parent;if(!p)throw Error('Sin padre');n.parent=p;p.children.splice(p.children.indexOf(this)+1,0,n);}
    remove(){if(this.parent)this.parent.children=this.parent.children.filter(n=>n!==this);}
    replaceChildren(...nodes){this.children=[];this._text='';this.append(...nodes);}
    set textContent(v){this._text=String(v);this.children=[];}
    get textContent(){return this._text+this.children.map(n=>n.textContent).join('');}
    matches(selectors){return selectors.split(',').some(s=>s.startsWith('.')?String(this.className||'').split(' ').includes(s.slice(1)):s==='[hidden]'?this.hidden:s==='[role="group"]'?this.getAttribute('role')==='group':s.toUpperCase()===this.tagName);}
    closest(selector){let n=this;while(n){if(n.matches(selector))return n;n=n.parent;}return null;}
    focus(options){this.focused=true;this.focusOptions=options;}
    scrollIntoView(){this.scrolled=true;}
    dispatchEvent(event){this.lastEvent=event.type;}
}
function input(name,value='',extra={}){const x=new Element('input');Object.assign(x,{name,value},extra);return x;}
function form(fields,action='/register',extra={}){
    const f=new Element('form');f.action='https://example.test'+action;f.method='post';f.noValidate=false;f.elements=fields;
    for(const field of fields){field.form=f;f.append(field);}Object.assign(f,extra);return f;
}
function documentOf(forms,payload){
    const handlers=new Map(),fallback=new Element(),state=new Element('script');fallback.setAttribute('tabindex','-1');state.textContent=JSON.stringify(payload||{});
    const doc={forms,baseURI:'https://example.test/',documentElement:{classList:{contains:()=>false}},createElement:tag=>new Element(tag),getElementById:id=>id==='rp-validation-state'?state:null,querySelector:s=>s==='[data-validation-fallback]'?fallback:null,
        addEventListener(name,fn,capture){const list=handlers.get(name)||[];list.push({fn,capture});handlers.set(name,list);},
        emit(name,target,extra={}){const e={type:name,target,defaultPrevented:false,stopped:false,preventDefault(){this.defaultPrevented=true;},stopImmediatePropagation(){this.stopped=true;},...extra};for(const h of handlers.get(name)||[]){h.fn(e);if(e.stopped)break;}return e;}};
    for(const f of forms){f.ownerDocument=doc;for(const x of f.elements)x.ownerDocument=doc;}
    return {doc,fallback,handlers};
}
function errorMessage(field,fields=[field],extra={}){return fieldMessage(field,form(fields,'/register',extra));}

test('una contraseña de acceso antigua y corta sigue pudiendo llegar al servidor',()=>{
    const field=input('password','corta');assert.equal(errorMessage(field),'');
});
test('la confirmación se compara aunque el ojo haya mostrado los campos como texto',()=>{
    const p=input('password','Correcta16!',{type:'text'}),c=input('password_confirmation','Diferente16!',{type:'text'});
    assert.match(errorMessage(c,[p,c]),/no coinciden/);c.value=p.value;assert.equal(errorMessage(c,[p,c]),'');
});
test('la longitud de una contraseña nueva se comprueba por caracteres y por bytes',()=>{
    const p=input('password','😀😀😀😀'),c=input('password_confirmation',p.value);
    assert.match(errorMessage(p,[p,c]),/al menos 8/);p.value='á'.repeat(40);assert.match(errorMessage(p,[p,c]),/demasiado larga/);
    p.value='Correcta16!';assert.equal(errorMessage(p,[p,c]),'');
});
test('nombres con espacios y datos numéricos inválidos reciben mensajes legibles',()=>{
    assert.match(errorMessage(input('name','   ',{required:true})),/Completa/);
    assert.match(errorMessage(input('price_euros','',{validity:{badInput:true}})),/número válido/);
    assert.match(errorMessage(input('price_euros','1.123',{validity:{stepMismatch:true}})),/dos decimales/);
});
test('los límites y el correo usan las flags nativas sin mensajes ingleses',()=>{
    assert.equal(errorMessage(input('email','mal',{type:'email',validity:{typeMismatch:true}})),'Introduce un correo electrónico válido.');
    assert.match(errorMessage(input('open_hour','24',{max:'23',validity:{rangeOverflow:true}})),/23/);
    assert.match(errorMessage(input('name','abcdef',{maxLength:4})),/4 caracteres/);
});
test('cierre igual o anterior a la apertura se rechaza sin enviar',()=>{
    const a=input('open_hour','20'),b=input('close_hour','19');assert.match(errorMessage(b,[a,b]),/posterior/);
    b.value='20';assert.match(errorMessage(b,[a,b]),/posterior/);b.value='24';assert.equal(errorMessage(b,[a,b]),'');
});
test('el rango de nivel solo se exige cuando el partido es abierto',()=>{
    const min=input('min_level','4'),max=input('max_level','2'),open=input('is_open','1',{type:'checkbox',checked:true});
    assert.match(errorMessage(max,[min,max,open]),/igual o superior/);open.checked=false;assert.equal(errorMessage(max,[min,max,open]),'');
});
test('solo se aceptan los dos números ficticios normalizando espacios y guiones',()=>{
    const n=input('payment[number]','4242-4242 4242 4242');const f=form([n],'/checkout/abc/pay');f.setAttribute('data-payment-form','');
    assert.equal(fieldMessage(n,f),'');n.value='4000 0000 0000 0002';assert.equal(fieldMessage(n,f),'');n.value='4111 1111 1111 1111';assert.match(fieldMessage(n,f),/ficticias/);
});
test('titular, CVC y caducidad muestran la corrección de prueba',()=>{
    const h=input('payment[holder]','Otra persona'),c=input('payment[cvc]','444'),d=input('payment[expiry]','12-30',{validity:{patternMismatch:true}});
    const f=form([h,c,d],'/checkout/abc/pay');f.setAttribute('data-payment-form','');
    assert.match(fieldMessage(h,f),/Persona Demo/);assert.match(fieldMessage(c,f),/123/);assert.match(fieldMessage(d,f),/MM\/AA/);
});
test('el grupo de horas tiene un solo error y omite controles deshabilitados u ocultos',()=>{
    const a=input('hour','10',{type:'radio',validity:{valueMissing:true}}),b=input('hour','11',{type:'radio',validity:{valueMissing:true}}),disabled=input('name','',{disabled:true,required:true}),hidden=input('other','',{required:true});
    const f=form([a,b,disabled,hidden]);hidden.hidden=true;const issues=collectIssues(f);assert.equal(issues.size,1);assert.equal(issues.get('hour'),'Elige una hora disponible.');
});
test('las claves con puntos encuentran niveles, pagos y el grupo de deportes',()=>{
    const level=input('levels[7]','3',{type:'radio'}),expiry=input('payment[expiry]','12/30'),sport=input('sports[]','tenis',{type:'checkbox'});const f=form([level,expiry,sport]);
    assert.deepEqual(fieldsForError(f,'levels.7'),[level]);assert.deepEqual(fieldsForError(f,'payment.expiry'),[expiry]);assert.deepEqual(fieldsForError(f,'sports.0'),[sport]);assert.deepEqual(fieldsForError(f,'sports'),[sport]);
});
test('dos pistas con la misma ruta reciben identidades diferentes sin datos secretos',()=>{
    const a=form([input('court_id','7',{type:'hidden'}),input('password','Secreto!')],'/bookings');
    const b=form([input('court_id','8',{type:'hidden'})],'/bookings');documentOf([a,b]);
    assert.notEqual(formIdentity(a),formIdentity(b));assert.doesNotMatch(formIdentity(a),/Secreto/);
});
test('un error de servidor pertenece a la pista enviada y nunca a las demás',()=>{
    const a=form([input('court_id','7',{type:'hidden'}),input('hour','10',{type:'radio'})],'/bookings'),b=form([input('court_id','8',{type:'hidden'}),input('hour','10',{type:'radio'})],'/bookings');documentOf([a,b]);
    assert.equal(chooseServerForm([a,b],{hour:['Ocupada']},formIdentity(b)),b);
    assert.equal(chooseServerForm([a,b],{hour:['Ocupada']},null),null);
    assert.equal(chooseServerForm([a,b],{hour:['Ocupada']},'inventada'),null);
});
test('un envío incorrecto bloquea los siguientes manejadores y enfoca el primer error',()=>{
    const n=input('name','',{required:true}),f=form([n]),{doc}=documentOf([f]);const binding=enhanceValidation(doc);let locked=false;
    doc.addEventListener('submit',()=>locked=true);const event=doc.emit('submit',f);
    assert.equal(event.defaultPrevented,true);assert.equal(locked,false);assert.equal(n.focused,true);assert.equal(n.getAttribute('aria-invalid'),'true');assert.equal(binding.states.get(f).summary.hidden,false);
    n.value='Nombre de prueba';doc.emit('input',n);assert.equal(n.getAttribute('aria-invalid'),null);
    assert.equal(doc.emit('submit',f).defaultPrevented,false);assert.equal(locked,true);
});
test('los errores de servidor se muestran como texto y conservan aria-describedby previo',()=>{
    const email=input('email','correo@example.test');email.setAttribute('aria-describedby','ayuda-correo');const f=form([email]);const {doc,fallback}=documentOf([f],{errors:{email:['<img src=x onerror=alert(1)>']}});
    const binding=enhanceValidation(doc);assert.equal(fallback.hidden,true);assert.match(email.getAttribute('aria-describedby'),/^ayuda-correo rp-error-/);
    const message=binding.states.get(f).nodes[0];assert.equal(message.textContent,'<img src=x onerror=alert(1)>');assert.equal(message.children.length,0);
    doc.emit('input',email);assert.equal(email.getAttribute('aria-describedby'),'ayuda-correo');assert.equal(email.getAttribute('aria-invalid'),null);
});
test('los errores de negocio quedan visibles en el formulario correcto aunque no tengan campo',()=>{
    const field=input('hour','10',{type:'radio'}),f=form([field],'/bookings');const {doc}=documentOf([f]);
    const identity=formIdentity(f);doc.getElementById('rp-validation-state').textContent=JSON.stringify({form:identity,errors:{checkout_key:['Recarga la ficha.']}});
    const b=enhanceValidation(doc);assert.match(b.states.get(f).summary.textContent,/Recarga la ficha/);assert.equal(b.states.get(f).summary.focused,true);
});
test('una identidad manipulada o ambigua mantiene el aviso HTML de respaldo',()=>{
    const a=form([input('role','player')],'/admin/users/1'),b=form([input('role','manager')],'/admin/users/2');const {doc,fallback}=documentOf([a,b],{errors:{role:['Rol incorrecto.']}});
    enhanceValidation(doc);assert.equal(fallback.hidden,false);assert.equal(fallback.focused,true);assert.equal(a.elements[0].getAttribute('aria-invalid'),null);
});
test('reiniciar limpia los mensajes propios y repetir la mejora no duplica controles',()=>{
    const n=input('name','',{required:true}),f=form([n]),{doc}=documentOf([f]);const b=enhanceValidation(doc);assert.equal(enhanceValidation(doc),b);
    assert.equal(f.elements.filter(x=>x.name==='_validation_form').length,1);doc.emit('submit',f);doc.emit('reset',f);assert.equal(n.getAttribute('aria-invalid'),null);assert.equal(b.states.get(f).summary.hidden,true);
});
test('los filtros GET no reciben marcadores y la foto automática queda fuera de la mejora',()=>{
    const search=form([input('q','')],'/admin/clubs',{method:'get'}),avatar=form([input('avatar','')],'/profile/avatar');avatar.setAttribute('data-avatar-autosave','');const {doc}=documentOf([search,avatar]);
    enhanceValidation(doc);assert.equal(search.elements.some(x=>x.name==='_validation_form'),false);assert.equal(avatar.noValidate,false);assert.equal(avatar.children.length,1);
});
test('formnovalidate se conserva para acciones que omiten la comprobación local',()=>{
    const f=form([input('name','',{required:true})]),{doc}=documentOf([f]);enhanceValidation(doc);assert.equal(doc.emit('submit',f,{submitter:{formNoValidate:true}}).defaultPrevented,false);
});
test('una acción sin campos editables recibe su error de negocio en su propia tarjeta',()=>{
    const f=form([], '/matches/7/join'),{doc}=documentOf([f]);doc.getElementById('rp-validation-state').textContent=JSON.stringify({form:formIdentity(f),errors:{match:['No quedan plazas.']}});
    const b=enhanceValidation(doc);assert.match(b.states.get(f).summary.textContent,/No quedan plazas/);
});
test('el formulario de salir no se modifica',()=>{
    const f=form([], '/logout'),{doc}=documentOf([f]);enhanceValidation(doc);assert.equal(f.noValidate,false);assert.equal(f.children.length,0);
});
test('el error queda fuera del contenedor del icono para no desplazar el ojo',()=>{
    const password=input('password','',{required:true}),outer=new Element(),icon=new Element(),wrapper=new Element('span');
    outer.className='field';icon.className='field-icon';wrapper.className='rp-password-wrap';
    const f=form([]);f.elements.push(password);password.form=f;f.append(outer);outer.append(icon);icon.append(wrapper);wrapper.append(password);
    const {doc}=documentOf([f]);const binding=enhanceValidation(doc);doc.emit('submit',f);
    const error=binding.states.get(f).nodes[0];assert.equal(error.parent,outer);assert.equal(icon.children.length,1);
});

test('el registro exige dominio con extensión usando la misma tabla que el servidor',()=>{
    const examples=JSON.parse(readFileSync(new URL('../Fixtures/registration-email-domains.json',import.meta.url),'utf8'));
    for(const email of examples.valid) assert.equal(hasEmailDomainExtension(email),true,email);
    for(const email of examples.invalid) assert.equal(hasEmailDomainExtension(email),false,email);
    assert.equal(hasEmailDomainExtension('cuenta@example.test\n'),false);
});
test('el dominio sin extensión produce una corrección clara solo al registrar una cuenta',()=>{
    const email=input('email','david@reservapistes',{type:'email'}),confirmation=input('password_confirmation','');
    assert.match(errorMessage(email,[email,confirmation]),/dominio y extensión/);
    email.value='david@reservapistes.test';assert.equal(errorMessage(email,[email,confirmation]),'');
    email.value='david@reservapistes';assert.equal(errorMessage(email,[email]),'');
});
test('al pulsar enviar no aparece un error de blur que desplace el botón antes del clic',()=>{
    const n=input('name','',{required:true}),f=form([n]),{doc}=documentOf([f]);const b=enhanceValidation(doc);
    doc.emit('focusout',n,{relatedTarget:{form:f,type:'submit'}});assert.equal(b.states.get(f).summary.hidden,true);
    const event=doc.emit('submit',f);assert.equal(event.defaultPrevented,true);assert.equal(n.focused,true);
});

test('enfocar y salir de un campo vacío sin editar no muestra errores',()=>{
    const p=input('current_password','',{type:'password',required:true}),f=form([p],'/profile/password'),{doc}=documentOf([f]);
    const b=enhanceValidation(doc);
    doc.emit('focusin',p);doc.emit('focusout',p);
    assert.equal(p.getAttribute('aria-invalid'),null);
    assert.equal(b.states.get(f).summary.hidden,true);
    assert.equal(b.states.get(f).touched.size,0);
});
test('el ojo no valida la contraseña ni los otros campos sin editar',()=>{
    const p=input('password','corta',{type:'password',required:true}),c=input('password_confirmation','',{type:'password',required:true});
    const f=form([p,c],'/profile/password'),{doc}=documentOf([f]),b=enhanceValidation(doc);
    doc.emit('input',p);
    doc.emit('focusout',p,{relatedTarget:{form:f,type:'button'}});
    assert.equal(p.getAttribute('aria-invalid'),null);assert.equal(c.getAttribute('aria-invalid'),null);
    assert.equal(b.states.get(f).summary.hidden,true);
});
test('un valor editado e incorrecto se marca al salir y se limpia al corregirlo',()=>{
    const p=input('password','',{type:'password',required:true,minLength:8}),c=input('password_confirmation','',{type:'password',required:true});
    const f=form([p,c],'/profile/password'),{doc}=documentOf([f]),b=enhanceValidation(doc);
    p.value='corta';doc.emit('input',p);assert.equal(b.states.get(f).summary.hidden,true);
    doc.emit('focusout',p);assert.equal(p.getAttribute('aria-invalid'),'true');assert.equal(c.getAttribute('aria-invalid'),null);
    assert.match(b.states.get(f).summary.textContent,/un dato/);
    p.value='Correcta16!';doc.emit('input',p);
    assert.equal(p.getAttribute('aria-invalid'),null);assert.equal(b.states.get(f).summary.hidden,true);
});
test('una contraseña editada que cumple los requisitos no se pinta en rojo',()=>{
    const p=input('password','Correcta16!',{type:'password',required:true,minLength:8}),c=input('password_confirmation',p.value,{type:'password',required:true});
    const f=form([p,c],'/profile/password'),{doc}=documentOf([f]),b=enhanceValidation(doc);
    for(const field of [p,c]){doc.emit('input',field);doc.emit('focusout',field);assert.equal(field.getAttribute('aria-invalid'),null);}
    assert.equal(b.states.get(f).summary.hidden,true);assert.equal(doc.emit('submit',f).defaultPrevented,false);
});
test('guardar sigue exigiendo los tres campos aunque no se hayan tocado',()=>{
    const fields=['current_password','password','password_confirmation'].map(name=>input(name,'',{type:'password',required:true}));
    const f=form([...fields],'/profile/password'),{doc}=documentOf([f]),b=enhanceValidation(doc);
    assert.equal(doc.emit('submit',f).defaultPrevented,true);
    assert.equal(b.states.get(f).client.size,3);
    for(const field of fields)assert.equal(field.getAttribute('aria-invalid'),'true');
});
test('volver a un error del servidor sin editar conserva la explicación',()=>{
    const p=input('current_password','',{type:'password',required:true}),f=form([p],'/profile/password');
    const {doc}=documentOf([f],{errors:{current_password:['La contraseña actual no es correcta.']}}),b=enhanceValidation(doc);
    doc.emit('focusout',p);
    assert.equal(p.getAttribute('aria-invalid'),'true');assert.match(b.states.get(f).summary.textContent,/un dato/);
    assert.equal(b.states.get(f).server.get('current_password'),'La contraseña actual no es correcta.');
});
test('borrar un valor editado y salir mantiene la comprobación de campo obligatorio',()=>{
    const p=input('name','Nombre',{required:true}),f=form([p]),{doc}=documentOf([f]);enhanceValidation(doc);
    p.value='';doc.emit('input',p);doc.emit('focusout',p);assert.equal(p.getAttribute('aria-invalid'),'true');
});
test('un reset elimina el historial de edición y no deja errores al salir de un campo',()=>{
    const p=input('name','',{required:true}),f=form([p]),{doc}=documentOf([f]),b=enhanceValidation(doc);
    doc.emit('input',p);doc.emit('focusout',p);assert.equal(p.getAttribute('aria-invalid'),'true');
    doc.emit('reset',f);doc.emit('focusout',p);
    assert.equal(b.states.get(f).edited.size,0);assert.equal(p.getAttribute('aria-invalid'),null);assert.equal(b.states.get(f).summary.hidden,true);
});

test('la comparación de clubes no valida un desplegable abierto sin cambiarlo',()=>{
    const first=new Element('select');Object.assign(first,{name:'first',required:true,validity:{valueMissing:true}});
    const f=form([first],'/comparar-clubes'),{doc}=documentOf([f]),b=enhanceValidation(doc);
    doc.emit('focusin',first);doc.emit('focusout',first);
    assert.equal(first.getAttribute('aria-invalid'),null);assert.equal(b.states.get(f).summary.hidden,true);
    doc.emit('submit',f);assert.equal(b.states.get(f).client.get('first'),'Selecciona el primer club.');
});
test('los selectores reciben etiquetas breves aunque el label contenga todas las opciones',()=>{
    for(const [name,title] of [['first','primer club'],['second','segundo club']]){
        const select=new Element('select');Object.assign(select,{name,required:true,validity:{valueMissing:true},labels:[{textContent:'Primer club Selecciona un club Artes marciales Club Demo Todos los clubes'}]});
        assert.equal(errorMessage(select),`Selecciona el ${title}.`);
    }
});
test('un label envolvente genérico excluye controles e iconos del mensaje',()=>{
    const select=new Element('select');Object.assign(select,{name:'otro_selector',required:true,validity:{valueMissing:true}});
    let removed=false;
    select.labels=[{cloneNode(){return {
        querySelectorAll(selector){assert.match(selector,/select/);assert.match(selector,/svg/);return [{remove(){removed=true;}}];},
        get textContent(){return removed?'  Tipo de\n pista  ':'Tipo de pista Todas las opciones';}
    };}}];
    assert.equal(errorMessage(select),'Selecciona tipo de pista.');
});
test('nombre de filtro y textarea siguen neutros al pulsar y validan al guardar',()=>{
    for(const field of [input('label','',{required:true}),Object.assign(new Element('textarea'),{name:'description',required:true})]){
        const f=form([field]),{doc}=documentOf([f]),b=enhanceValidation(doc);
        doc.emit('focusout',field);assert.equal(field.getAttribute('aria-invalid'),null);
        doc.emit('submit',f);assert.equal(field.getAttribute('aria-invalid'),'true');
        if(field.name==='label')assert.equal(b.states.get(f).client.get('label'),'Completa el campo nombre del filtro.');
    }
});
test('un change de texto antes del focusout hacia el ojo tampoco dispara el error',()=>{
    const p=input('password','corta',{type:'password',required:true,minLength:8}),f=form([p]),{doc}=documentOf([f]),b=enhanceValidation(doc);
    doc.emit('input',p);doc.emit('change',p);doc.emit('focusout',p,{relatedTarget:{form:f,type:'button'}});
    assert.equal(b.states.get(f).summary.hidden,true);assert.equal(p.getAttribute('aria-invalid'),null);
});

test('los errores JSON del servidor se pintan en el formulario enviado sin recrear sus campos',()=>{
    const field=input('password','Correcta16!',{required:true}),first=form([field],'/profile/password');
    const other=input('password','Otra16!',{required:true}),second=form([other],'/otro'),{doc}=documentOf([first,second]);
    const b=enhanceValidation(doc);b.showErrors(first,{password:['El servidor rechaza este dato.']});
    assert.equal(field.value,'Correcta16!');assert.equal(field.getAttribute('aria-invalid'),'true');assert.equal(other.getAttribute('aria-invalid'),null);
    assert.equal(field.focused,true);
});
test('una regla de nivel del servidor sin control visible queda en el resumen de su pista',()=>{
    const f=form([input('hour','21',{type:'radio'})],'/bookings'),{doc}=documentOf([f]),b=enhanceValidation(doc);
    b.showErrors(f,{level:['Elige un rango que incluya tu nivel.']});
    assert.match(b.states.get(f).summary.textContent,/incluya tu nivel/);assert.equal(b.states.get(f).summary.focused,true);
});

test('la validación local y los errores JSON enfocan sin recentrar la página',()=>{
    const field=input('budget','',{required:true}),f=form([field]),{doc}=documentOf([f]);const b=enhanceValidation(doc);
    doc.emit('submit',f);assert.deepEqual(field.focusOptions,{preventScroll:true});assert.equal(field.scrolled,undefined);
    b.showErrors(f,{budget:['Introduce un presupuesto válido.']});
    assert.deepEqual(field.focusOptions,{preventScroll:true});assert.equal(field.scrolled,undefined);
});
test('un campo suelto conserva su valor y recibe el error dentro de su propia celda',()=>{
    const field=input('q','',{required:true}),button=new Element('button');button.type='submit';
    const f=form([field,button]),{doc}=documentOf([f]),b=enhanceValidation(doc);
    const wrapper=field.parent;assert.equal(wrapper.className,'rp-field rp-validation-field');
    assert.equal(wrapper.parent,f);assert.equal(button.parent,f);
    doc.emit('submit',f);assert.equal(b.states.get(f).nodes[0].parent,wrapper);
    field.value='Club';doc.emit('input',field);assert.equal(field.getAttribute('aria-invalid'),null);assert.equal(field.value,'Club');
});

test('en una tarjeta de gestión el resumen no se intercala entre el selector y sus botones',()=>{
    const field=input('players_per_match','',{required:true}),first=form([field],'/admin/sports/1'),second=form([], '/admin/sports/1/delete');
    const card=new Element('article');card.className='rp-admin-row';card.append(first,second);
    const {doc}=documentOf([first,second]),b=enhanceValidation(doc);doc.emit('submit',first);
    assert.equal(b.states.get(first).summary.parent,card);assert.equal(b.states.get(second).summary.parent,card);
    assert.equal(b.states.get(first).nodes[0].parent,field.parent);
});

test('la contraseña actual se consulta al guardar aunque la confirmación no coincida',()=>{
    const fields=[input('current_password','ActualIncorrecta16'),input('password','NuevaCorrecta16'),input('password_confirmation','RepetidaDistinta16')];
    const f=form(fields,'/profile/password');assert.equal(collectIssues(f).size,1);
    assert.equal(shouldCheckCurrentPassword(f,null,{canHandle:()=>true}),true);
    assert.equal(shouldCheckCurrentPassword(f,null,null),false);
    assert.equal(shouldCheckCurrentPassword(f,null,{}),false);
    assert.equal(shouldCheckCurrentPassword(f,null,{canHandle:()=>false}),false);
    f.method='get';assert.equal(shouldCheckCurrentPassword(f,null,{canHandle:()=>true}),false);
    f.method='post';fields[0].value='';assert.equal(shouldCheckCurrentPassword(f,null,{canHandle:()=>true}),false);
});
test('los dos fallos señalan actual y confirmación, sin acusar a una nueva contraseña válida',()=>{
    const current=input('current_password','ActualIncorrecta16'),p=input('password','NuevaCorrecta16'),c=input('password_confirmation','RepetidaDistinta16');
    const f=form([current,p,c],'/profile/password'),{doc}=documentOf([f]),b=enhanceValidation(doc);
    b.showErrors(f,{current_password:['La contraseña actual no es correcta.'],password:['La confirmación de contraseña no coincide.']});
    assert.equal(current.getAttribute('aria-invalid'),'true');assert.equal(c.getAttribute('aria-invalid'),'true');assert.equal(p.getAttribute('aria-invalid'),null);
    assert.match(b.states.get(f).summary.textContent,/2 datos/);
    c.value=p.value;doc.emit('input',c);assert.equal(c.getAttribute('aria-invalid'),null);assert.equal(current.getAttribute('aria-invalid'),'true');
});
test('una contraseña actual válida no se marca por un desacuerdo de confirmación',()=>{
    const current=input('current_password','ActualCorrecta16'),p=input('password','NuevaCorrecta16'),c=input('password_confirmation','RepetidaDistinta16');
    const f=form([current,p,c],'/profile/password'),{doc}=documentOf([f]),b=enhanceValidation(doc);
    b.showErrors(f,{password:['La confirmación de contraseña no coincide.']});
    assert.equal(current.getAttribute('aria-invalid'),null);assert.equal(p.getAttribute('aria-invalid'),null);assert.equal(c.getAttribute('aria-invalid'),'true');
    assert.match(b.states.get(f).summary.textContent,/un dato/);
});
test('se muestran los tres campos si la actual es incorrecta y las dos nuevas son demasiado cortas',()=>{
    const fields=[input('current_password','ActualIncorrecta16'),input('password','corta'),input('password_confirmation','corta')];
    const f=form([...fields],'/profile/password'),{doc}=documentOf([f]),b=enhanceValidation(doc);
    b.showErrors(f,{current_password:['La contraseña actual no es correcta.'],password:['La contraseña debe tener al menos 8 caracteres.']});
    for(const field of fields)assert.equal(field.getAttribute('aria-invalid'),'true');
    assert.match(b.states.get(f).summary.textContent,/3 datos/);
});
test('el envío completo obtiene ambos errores en una petición y no recarga ni borra los valores',async()=>{
    const current=input('current_password','ActualIncorrecta16',{required:true}),p=input('password','NuevaCorrecta16',{required:true}),c=input('password_confirmation','RepetidaDistinta16',{required:true});
    const f=form([current,p,c],'/profile/password'),{doc}=documentOf([f]);let requests=0,navigations=0;
    doc.defaultView={
        location:{origin:'https://example.test',assign:()=>navigations++},AbortController,Event:class{constructor(type){this.type=type;}},setTimeout,clearTimeout,
        FormData:class{constructor(form){this.values=form.elements.map(field=>[field.name,field.value]);}append(key,value){this.values.push([key,value]);}[Symbol.iterator](){return this.values[Symbol.iterator]();}},
        fetch:async()=>{requests++;return {status:422,ok:false,headers:{get:()=> 'application/json'},json:async()=>({errors:{current_password:['La contraseña actual no es correcta.'],password:['La confirmación de contraseña no coincide.']}})};}
    };
    const b=enhanceValidation(doc),event=doc.emit('submit',f);
    await new Promise(setImmediate);
    assert.equal(event.defaultPrevented,true);assert.equal(requests,1);assert.equal(navigations,0);
    assert.equal(current.getAttribute('aria-invalid'),'true');assert.equal(c.getAttribute('aria-invalid'),'true');assert.equal(p.getAttribute('aria-invalid'),null);
    assert.equal(current.value,'ActualIncorrecta16');assert.equal(p.value,'NuevaCorrecta16');assert.match(b.states.get(f).summary.textContent,/2 datos/);
});

test('un dato válido editado se pone verde aunque no haya cambiado la lista de errores',()=>{
    const n=input('name','',{required:true}),f=form([n]),{doc}=documentOf([f]);enhanceValidation(doc);
    doc.emit('focusout',n);assert.equal(n.getAttribute('data-rp-valid'),null);
    n.value='Nombre válido';doc.emit('input',n);assert.equal(n.getAttribute('data-rp-valid'),'true');
    n.value='';doc.emit('input',n);assert.equal(n.getAttribute('data-rp-valid'),null);
});
test('corregir un campo rojo quita el aviso y deja un único estado verde',()=>{
    const n=input('name','',{required:true}),f=form([n]),{doc}=documentOf([f]),b=enhanceValidation(doc);
    doc.emit('submit',f);assert.equal(n.getAttribute('aria-invalid'),'true');assert.equal(n.getAttribute('data-rp-valid'),null);
    n.value='Nombre válido';doc.emit('input',n);
    assert.equal(n.getAttribute('aria-invalid'),null);assert.equal(n.getAttribute('data-rp-valid'),'true');assert.equal(b.states.get(f).summary.hidden,true);
});
test('un rechazo del servidor elimina el verde aunque el formato local sea válido',()=>{
    const email=input('email','prueba@example.test',{required:true,type:'email'}),f=form([email]),{doc}=documentOf([f]),b=enhanceValidation(doc);
    doc.emit('input',email);assert.equal(email.getAttribute('data-rp-valid'),'true');
    b.showErrors(f,{email:['Este correo ya está registrado.']});
    assert.equal(email.getAttribute('data-rp-valid'),null);assert.equal(email.getAttribute('aria-invalid'),'true');
});
test('la contraseña actual no se anuncia como comprobada por estar rellenada',()=>{
    const p=input('current_password','IncorrectaActual16',{required:true,type:'password'}),f=form([p]),{doc}=documentOf([f]);enhanceValidation(doc);
    doc.emit('input',p);doc.emit('focusout',p);assert.equal(p.getAttribute('data-rp-valid'),null);
});
test('restablecer el formulario elimina el estado verde sin pintar errores',()=>{
    const n=input('name','Nombre válido',{required:true}),f=form([n]),{doc}=documentOf([f]);enhanceValidation(doc);
    doc.emit('input',n);assert.equal(n.getAttribute('data-rp-valid'),'true');doc.emit('reset',f);
    assert.equal(n.getAttribute('data-rp-valid'),null);assert.equal(n.getAttribute('aria-invalid'),null);
});
test('una clave anidada del servidor y su error local no duplican el aviso',()=>{
    const field=input('payment[expiry]','',{required:true}),f=form([field]),{doc}=documentOf([f]),b=enhanceValidation(doc);
    b.showErrors(f,{'payment.expiry':['Completa la caducidad.']});assert.equal(b.states.get(f).nodes.length,1);
    assert.match(b.states.get(f).summary.textContent,/un dato/);
});
test('el autocompletado de prueba limpia los errores de caducidad y CVC y pinta los cuatro campos verdes',()=>{
    const fields=['holder','number','expiry','cvc'].map(key=>input(`payment[${key}]`,'',{required:true}));
    const f=form([...fields],'/checkout/demo/pay');f.setAttribute('data-payment-form','');f.addEventListener=()=>{};
    f.elements.namedItem=name=>f.elements.find(field=>field.name===name)||null;
    const {doc}=documentOf([f]),b=enhanceValidation(doc);
    b.showErrors(f,{'payment.expiry':['Completa la caducidad.'],'payment.cvc':['Completa el código.']});
    for(const field of fields)field.dispatchEvent=event=>doc.emit(event.type,field);
    const button=new Element('button'),tool=new Element();let fillClick;
    const fill={dataset:{demoCard:'4242424242424242'},addEventListener:(_name,fn)=>fillClick=fn};
    const timer={dataset:{serverNow:'2026-12-09T12:00:00Z',expires:'2026-12-09T12:05:00Z'}};
    const root={querySelector:s=>({'[data-payment-form]':f,'[data-checkout-clock]':timer,'[data-pay-button]':button,'[data-countdown]':{},'[data-expiry-message]':{}})[s],querySelectorAll:s=>s==='[data-demo-tools]'?[tool]:[fill]};
    mountCheckout(root,{now:()=>0},()=>1);fillClick();
    for(const field of fields){assert.equal(field.getAttribute('aria-invalid'),null);assert.equal(field.getAttribute('data-rp-valid'),'true',field.name);}
    assert.equal(b.states.get(f).summary.hidden,true);assert.equal(b.states.get(f).server.size,0);
    assert.equal(fields[2].value,'12/28');assert.equal(fields[3].value,'123');assert.deepEqual(button.focusOptions,{preventScroll:true});
});
