import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
import {mountCinematic} from '../../public/brand/cinematic.js';
const gate=(await readFile(new URL('../../resources/views/partials/cinematic-head.blade.php',import.meta.url),'utf8')).match(/<script data-cinematic-gate>([\s\S]*?)<\/script>/)[1];
class Node {
    constructor(){this.events=new Map();this.attrs=new Map();this.hidden=false;this.inert=false;this.isConnected=true;this.dataset={};const set=new Set();this.classList={add:(...values)=>values.forEach(v=>set.add(v)),remove:(...values)=>values.forEach(v=>set.delete(v)),contains:value=>set.has(value)};}
    addEventListener(name,fn){const set=this.events.get(name)||new Set();set.add(fn);this.events.set(name,set);}
    removeEventListener(name,fn){this.events.get(name)?.delete(fn);}
    emit(name,data={}){const event={key:'',preventDefault(){this.prevented=true;},...data};for(const fn of this.events.get(name)||[])fn(event);return event;}
    setAttribute(name,value){this.attrs.set(name,value);}
    removeAttribute(name){this.attrs.delete(name);}
    replaceChildren(){this.cleared=true;}
}
const flush=async()=>{for(let i=0;i<8;i++)await Promise.resolve();};
function fixture(options={}) {
    const doc=new Node(),root=new Node(),scene=new Node(),host=new Node(),skip=new Node(),status=new Node(),header=new Node(),main=new Node(),previous=new Node(),media=new Node();let next=0;const timers=new Map(),stored=new Map(options.seen?[['rp-cinematic-3d-v1','1']]:[]),observers=[];
    media.matches=!!options.reduced;scene.hidden=true;scene.dataset={sceneSrc:'/brand/serve3d/scene.js?v=source',engineSrc:'/brand/serve3d/three.js?v=engine'};
    const calls=[],core={playCalls:0,cancels:0,playServe(actual,done,settings){this.playCalls++;assert.equal(actual,host);this.done=done;this.settings=settings;if(options.playThrows)throw Error('GPU');if(options.syncError)settings.onError(Error('WebGL'));return()=>{this.cancels++;};}};
    const loadScene=async(...args)=>{calls.push(args);if(options.importError)throw Error('404');if(options.importPending)return new Promise(()=>{});return core;};
    doc.documentElement=root;doc.hidden=false;doc.activeElement=previous;doc.body=new Node();skip.focus=()=>{doc.activeElement=skip;};previous.focus=()=>{doc.activeElement=previous;};scene.contains=element=>element===skip;
    scene.querySelector=selector=>({'[data-cinematic-host]':options.noHost?null:host,'[data-cinematic-skip]':skip,'[data-cinematic-status]':status})[selector];
    doc.querySelector=selector=>selector==='[data-rp-cinematic]'?scene:null;
    doc.querySelectorAll=selector=>selector==='[data-rp-cinematic-inert]'?[header,main].filter(el=>el.attrs.has('data-rp-cinematic-inert')):[header,main];
    const env=Object.assign(new Node(),{navigator:{connection:{saveData:!!options.saveData}},matchMedia:()=>media,MutationObserver:class{constructor(fn){this.fn=fn;observers.push(this);}observe(){this.active=true;}disconnect(){this.active=false;}}});
    let now=0;env.setTimeout=function(fn,delay){assert.equal(this,env);const id=++next;timers.set(id,{fn,at:now+delay});return id;};env.clearTimeout=function(id){assert.equal(this,env);timers.delete(id);};
    const advance=async ms=>{const limit=now+ms;for(let j=0;j<30;j++){await flush();const found=[...timers].filter(([,v])=>v.at<=limit).sort((a,b)=>a[1].at-b[1].at)[0];if(!found)break;const[id,job]=found;timers.delete(id);now=job.at;job.fn();}now=limit;await flush();};
    const sessionStorage={getItem:key=>{if(options.denied)throw Error('denied');return stored.get(key)||null;},setItem:(key,value)=>{if(options.denied)throw Error('denied');stored.set(key,value);}};
    const runGate=()=>vm.runInNewContext(gate,{document:doc,window:env,navigator:env.navigator,sessionStorage});
    const notify=()=>observers.filter(o=>o.active).forEach(o=>o.fn());
    const start=(custom=loadScene)=>{root.classList.add('rp-cinematic-pending');return mountCinematic(doc,env,{loadScene:custom});};
    return {doc,env,root,scene,host,core,calls,skip,status,header,main,media,previous,stored,timers,observers,advance,runGate,start,notify};
}
test('la marca de pestaña permite una presentación 3D sin confundirla con la carga anterior',()=>{
    const s=fixture();s.stored.set('rp-loader-seen','1');s.runGate();assert.equal(s.root.classList.contains('rp-cinematic-pending'),true);assert.equal(s.stored.get('rp-cinematic-3d-v1'),'1');s.root.classList.remove('rp-cinematic-pending');s.runGate();assert.equal(s.root.classList.contains('rp-cinematic-pending'),false);
});
test('movimiento reducido, ahorro de datos o almacenamiento bloqueado omiten la escena',()=>{
    for(const options of [{reduced:true},{saveData:true},{denied:true},{seen:true}]){const s=fixture(options);s.runGate();assert.equal(s.root.classList.contains('rp-cinematic-pending'),false);assert.equal(s.timers.size,0);assert.equal(s.calls.length,0);}
});
test('el respaldo del head libera la página aunque no llegue el módulo',async()=>{
    const s=fixture();s.runGate();s.main.inert=true;s.main.setAttribute('data-rp-cinematic-inert','');await s.advance(24000);assert.equal(s.root.classList.contains('rp-cinematic-pending'),false);assert.equal(s.scene.hidden,true);assert.equal(s.main.inert,false);
});
test('sin marca pendiente no importa el motor ni modifica la página',()=>{
    const s=fixture();assert.equal(mountCinematic(s.doc,s.env,{loadScene:()=>{throw Error('No importar');}}),null);assert.equal(s.main.inert,false);
});
test('espera al cargador y luego importa escena y motor versionados una sola vez',async()=>{
    const s=fixture();s.root.classList.add('rp-loading');const binding=s.start();await flush();assert.equal(s.calls.length,0);s.root.classList.remove('rp-loading');s.notify();await flush();
    assert.deepEqual(s.calls,[['/brand/serve3d/scene.js?v=source','/brand/serve3d/three.js?v=engine']]);assert.equal(s.core.playCalls,1);assert.equal(s.doc.activeElement,s.skip);assert.equal(s.main.inert,true);assert.equal(mountCinematic(s.doc,s.env),binding);s.notify();assert.equal(s.core.playCalls,1);binding.destroy();
});
test('el primer fotograma confirma la reproducción y terminar restaura foco y recursos',async()=>{
    const s=fixture();s.start();await flush();assert.equal(s.root.classList.contains('rp-cinematic-playing'),false);s.core.settings.onFrame(0);assert.equal(s.root.classList.contains('rp-cinematic-playing'),true);s.core.done();await s.advance(160);
    assert.equal(s.scene.hidden,true);assert.equal(s.main.inert,false);assert.equal(s.doc.activeElement,s.previous);assert.equal(s.core.cancels,1);assert.equal(s.host.cleared,true);assert.equal(s.timers.size,0);assert.equal(s.doc.events.get('keydown').size,0);assert.equal(s.observers[0].active,false);
});
test('Saltar y Escape cancelan inmediatamente la escena',async()=>{
    for(const action of ['click','Escape']){const s=fixture();s.start();await flush();if(action==='click')s.skip.emit('click');else assert.equal(s.doc.emit('keydown',{key:'Escape'}).prevented,true);assert.equal(s.scene.hidden,true);assert.equal(s.main.inert,false);assert.equal(s.core.cancels,1);assert.equal(s.timers.size,0);}
});
test('Tab mantiene el foco en el salto mientras el fondo está inerte',async()=>{
    const s=fixture();s.start();await flush();s.doc.activeElement=s.previous;assert.equal(s.doc.emit('keydown',{key:'Tab'}).prevented,true);assert.equal(s.doc.activeElement,s.skip);
});
test('un módulo ausente o un fallo de WebGL libera la portada',async()=>{
    for(const options of [{importError:true},{playThrows:true},{syncError:true}]){const s=fixture(options);s.start();await flush();assert.equal(s.scene.hidden,true);assert.equal(s.main.inert,false);assert.equal(s.timers.size,0);}
});
test('una importación que no termina se omite a los 2500 ms',async()=>{
    const s=fixture({importPending:true});s.start();await s.advance(2499);assert.equal(s.scene.hidden,false);await s.advance(1);assert.equal(s.scene.hidden,true);assert.equal(s.main.inert,false);
});
test('un motor cargado que nunca dibuja también tiene un límite de arranque',async()=>{
    const s=fixture();s.start();await flush();await s.advance(2500);assert.equal(s.core.cancels,1);assert.equal(s.scene.hidden,true);
});
test('un motor que se atasca después del primer fotograma se cancela a los seis segundos',async()=>{
    const s=fixture();s.start();await flush();s.core.settings.onFrame(0);await s.advance(5999);assert.equal(s.scene.hidden,false);await s.advance(1);assert.equal(s.scene.hidden,true);assert.equal(s.core.cancels,1);
});
test('error, cambio de pestaña, pagehide y movimiento reducido liberan la escena',async()=>{
    for(const reason of ['error','hidden','pagehide','reduced']){const s=fixture();s.start();await flush();if(reason==='error')s.core.settings.onError(Error('context lost'));if(reason==='hidden'){s.doc.hidden=true;s.doc.emit('visibilitychange');}if(reason==='pagehide')s.env.emit('pagehide');if(reason==='reduced'){s.media.matches=true;s.media.emit('change');}assert.equal(s.scene.hidden,true);assert.equal(s.main.inert,false);assert.equal(s.timers.size,0);s.core.settings.onFrame(1);assert.equal(s.root.classList.contains('rp-cinematic-playing'),false);}
});
test('el contenido ya inerte por otra función conserva su estado',async()=>{
    const s=fixture();s.header.inert=true;const binding=s.start();await flush();binding.destroy();assert.equal(s.header.inert,true);assert.equal(s.main.inert,false);
});
test('una página oculta o sin contenedor 3D se libera sin importar el motor',async()=>{
    const hidden=fixture();hidden.doc.hidden=true;hidden.start();await flush();assert.equal(hidden.calls.length,0);const absent=fixture({noHost:true});absent.start();assert.equal(absent.root.classList.contains('rp-cinematic-pending'),false);
});
test('si vence el respaldo externo se cancela también el reproductor activo',async()=>{
    const s=fixture();s.start();await flush();s.root.classList.remove('rp-cinematic-pending');s.notify();assert.equal(s.core.cancels,1);assert.equal(s.main.inert,false);
});
test('la preferencia se comprueba otra vez al terminar el cargador',async()=>{
    const s=fixture();s.root.classList.add('rp-loading');s.start();s.media.matches=true;s.root.classList.remove('rp-loading');s.notify();await flush();assert.equal(s.calls.length,0);
});
test('cancelar durante una importación impide crear un renderer tardío',async()=>{
    const s=fixture();let resolve;const binding=s.start(()=>new Promise(done=>{resolve=done;}));await flush();binding.destroy();resolve(s.core);await flush();assert.equal(s.core.playCalls,0);assert.equal(s.main.inert,false);
});
test('un motor que comunica un error síncrono también recibe su cancelación',async()=>{
    const s=fixture({syncError:true});s.start();await flush();assert.equal(s.core.cancels,1);assert.equal(s.scene.hidden,true);
});
