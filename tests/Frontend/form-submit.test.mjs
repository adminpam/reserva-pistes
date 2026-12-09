import test from 'node:test';
import assert from 'node:assert/strict';
import {mountFormSubmit} from '../../public/ui/form-submit.js';

const response=(status=422,payload={errors:{level:['Elige un rango que incluya tu nivel.']}},type='application/json')=>({status,ok:status>=200&&status<300,headers:{get:()=>type},json:async()=>payload});
function surface({method='post',fetcher=async()=>response(),target='',action='/bookings'}={}){
    const handlers=[],calls=[],destinations=[],issues=[],events=[],timers=new Map();let timerId=0;
    const field={tagName:'INPUT',type:'text',name:'hour',value:'21',disabled:false};
    const key={tagName:'INPUT',type:'hidden',name:'checkout_key',value:'clave-original',disabled:false};
    const button={tagName:'BUTTON',type:'submit',name:'action',value:'save',disabled:false,textContent:'Guardar',className:'btn',getAttribute:()=>null};
    const attrs=new Map(), form={elements:[field,key,button],method,target,action:'https://example.test'+action,
        data:[['hour','21'],['checkout_key','clave-original']],
        setAttribute:(k,v)=>attrs.set(k,v),removeAttribute:k=>attrs.delete(k),dispatchEvent:e=>events.push(e.type)};
    const doc={baseURI:'https://example.test/profile',addEventListener:(name,fn,capture)=>handlers.push({fn,capture})};
    const env={location:{origin:'https://example.test',assign:url=>destinations.push(url)},
        fetch:async(...args)=>{calls.push(args);return fetcher(...args);},FormData:class{constructor(f){this.values=[...f.data];}append(k,v){this.values.push([k,v]);}[Symbol.iterator](){return this.values[Symbol.iterator]();}},
        AbortController,Event:class{constructor(type){this.type=type;}},setTimeout:fn=>{timers.set(++timerId,fn);return timerId;},clearTimeout:id=>timers.delete(id)};
    const validation={states:new Map([[form,{}]]),showErrors:(f,errors)=>{assert.equal(f,form);issues.push(errors);}};
    const binding=mountFormSubmit(doc,validation,env);
    const event=()=>({target:form,submitter:button,defaultPrevented:false,stopped:false,preventDefault(){this.defaultPrevented=true;},stopImmediatePropagation(){this.stopped=true;}});
    const capture=e=>{for(const h of handlers.filter(x=>x.capture))h.fn(e);};
    const submit=async e=>{capture(e);await binding.send(e);};
    return {form,field,key,button,doc,env,validation,binding,event,capture,submit,calls,destinations,issues,events,timers,attrs};
}

test('un error de nivel 422 se muestra sin navegar y conserva hora y clave de reserva',async()=>{
    const s=surface(),e=s.event();await s.submit(e);
    assert.equal(e.defaultPrevented,true);assert.equal(s.calls.length,1);assert.equal(s.destinations.length,0);
    assert.deepEqual(s.issues,[{level:['Elige un rango que incluya tu nivel.']}]);
    assert.equal(s.field.value,'21');assert.equal(s.key.value,'clave-original');assert.equal(s.field.disabled,false);
    assert.equal(s.attrs.has('aria-busy'),false);assert.equal(s.binding.pending.size,0);
});
test('el envío conserva FormData, CSRF, método simulado y submitter',async()=>{
    const s=surface();s.form.data.push(['_token','token-ficticio'],['_method','PATCH']);await s.submit(s.event());
    const [url,options]=s.calls[0];assert.equal(url,'https://example.test/bookings');assert.equal(options.method,'POST');
    assert.equal(options.credentials,'same-origin');assert.equal(options.headers['X-Reserva-Pistes-Form'],'1');
    assert.equal(options.headers.Accept,'application/json');assert.equal(options.headers['Content-Type'],undefined);
    assert.deepEqual([...options.body].slice(-3),[['_token','token-ficticio'],['_method','PATCH'],['action','save']]);
});
test('tras error se restaura el botón alterado por el manejador anterior y se avisa al pago',async()=>{
    const s=surface(),e=s.event();s.capture(e);
    s.button.disabled=true;s.button.textContent='Comprobando…';s.button.className='btn is-disabled';
    await s.binding.send(e);
    assert.equal(s.button.disabled,false);assert.equal(s.button.textContent,'Guardar');assert.equal(s.button.className,'btn');
    assert.deepEqual(s.events,['rp:submission-failed']);
});
test('una confirmación cancelada o formulario local que previene el envío no hace fetch',async()=>{
    const s=surface(),e=s.event();e.preventDefault();await s.submit(e);assert.equal(s.calls.length,0);
});
test('una respuesta de éxito navega una vez y deja el GET final para el navegador',async()=>{
    const s=surface({fetcher:async()=>response(200,{redirect:'/checkout/abc'})});await s.submit(s.event());
    assert.deepEqual(s.destinations,['https://example.test/checkout/abc']);assert.equal(s.issues.length,0);assert.equal(s.calls.length,1);
});
test('una redirección externa no se ejecuta',async()=>{
    const s=surface({fetcher:async()=>response(200,{redirect:'https://otro.example/'})});await s.submit(s.event());
    assert.equal(s.destinations.length,0);assert.match(s.issues[0]._form[0],/no pertenece/);
});
test('los filtros GET conservan deportes repetidos y muestran sus errores sin navegar',async()=>{
    const s=surface({method:'get',action:'/encuentra-partido'});s.form.data=[['sports[]','tenis'],['sports[]','padel'],['from_hour','22'],['to_hour','10']];
    await s.submit(s.event());const [url,options]=s.calls[0];const parsed=new URL(url);
    assert.deepEqual(parsed.searchParams.getAll('sports[]'),['tenis','padel']);assert.equal(options.body,undefined);assert.equal(s.destinations.length,0);
});
test('una consulta GET válida puede abrir los resultados HTML',async()=>{
    const s=surface({method:'get',fetcher:async()=>response(200,null,'text/html')});await s.submit(s.event());
    assert.equal(s.destinations.length,1);assert.equal(new URL(s.destinations[0]).searchParams.get('hour'),'21');
});
test('un error de red no reenvía el POST ni borra lo escrito',async()=>{
    const s=surface({fetcher:async()=>{throw Error('Sin conexión');}});await s.submit(s.event());
    assert.equal(s.calls.length,1);assert.equal(s.destinations.length,0);assert.equal(s.field.value,'21');assert.match(s.issues[0]._form[0],/comprobar|comprueba/);
});
for(const status of [401,403,419,429,500])test(`HTTP ${status} deja un aviso local y libera controles`,async()=>{
    const s=surface({fetcher:async()=>response(status,{})});await s.submit(s.event());
    assert.equal(s.issues.length,1);assert.equal(s.destinations.length,0);assert.equal(s.button.disabled,false);
});
test('un error 422 sin mapa de campos mantiene un aviso de respaldo',async()=>{
    const s=surface({fetcher:async()=>response(422,{})});await s.submit(s.event());assert.match(s.issues[0]._form[0],/Revisa/);
});
test('dos envíos simultáneos hacen una sola petición',async()=>{
    let resolve;const waiting=new Promise(r=>resolve=r);const s=surface({fetcher:()=>waiting});
    const first=s.event(),job=s.submit(first);const second=s.event();s.capture(second);
    assert.equal(second.defaultPrevented,true);assert.equal(second.stopped,true);await s.binding.send(second);
    assert.equal(s.calls.length,1);resolve(response());await job;assert.equal(s.binding.pending.size,0);
});
test('sin fetch no se modifica el transporte nativo',()=>{
    const s=surface();assert.equal(mountFormSubmit({},s.validation,{}),null);
});
test('las acciones externas y nuevas pestañas conservan su comportamiento nativo',async()=>{
    for(const configuration of [{target:'_blank'},{}]){
        const s=surface(configuration);if(!configuration.target)s.form.action='https://otro.example/';
        const e=s.event();await s.submit(e);assert.equal(e.defaultPrevented,false);assert.equal(s.calls.length,0);
    }
});
test('el vencimiento de la petición aborta y no dispara una segunda escritura',async()=>{
    const s=surface({fetcher:(_url,{signal})=>new Promise((_resolve,reject)=>signal.addEventListener('abort',()=>reject(Error('Timeout'))))});
    const job=s.submit(s.event());[...s.timers.values()][0]();await job;
    assert.equal(s.calls.length,1);assert.equal(s.destinations.length,0);assert.equal(s.timers.size,0);assert.equal(s.issues.length,1);
});

test('la vinculación repetida no instala dos transportes',()=>{
    const s=surface();assert.equal(mountFormSubmit(s.doc,s.validation,s.env),s.binding);
});

test('el éxito no deja botones ni transporte bloqueados al volver desde el historial',async()=>{
    const s=surface({fetcher:async()=>response(200,{redirect:'/profile'})});await s.submit(s.event());
    assert.equal(s.binding.pending.size,0);assert.equal(s.attrs.has('aria-busy'),false);assert.equal(s.button.disabled,false);
    await s.submit(s.event());assert.equal(s.calls.length,2);
});
