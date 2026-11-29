import test from 'node:test';
import assert from 'node:assert/strict';
import * as Three from '../../public/brand/serve3d/three-r165.a25dae49acd53b68.js';
import {createServePlayer} from '../../public/brand/serve3d/scene.js';
function fixture(options={}) {
    let next=0,done=0;const jobs=new Map(),errors=[],frames=[],renderers=[];
    const canvas={listeners:new Map(),removed:false,style:{},addEventListener(n,fn){this.listeners.set(n,fn);},removeEventListener(n){this.listeners.delete(n);},remove(){this.removed=true;}};
    const host={clientWidth:options.width||800,clientHeight:options.height||450,children:[],append(c){this.children.push(c);}};
    const env={devicePixelRatio:options.ratio||2,matchMedia:()=>({matches:!!options.reduced}),queueMicrotask:fn=>queueMicrotask(fn),requestAnimationFrame(fn){const id=++next;jobs.set(id,fn);return id;},cancelAnimationFrame(id){jobs.delete(id);}};
    const geometries=new Map(),materials=new Map();let shadowDisposed=0;
    function track(world){world.traverse(o=>{
        if(o.geometry&&!geometries.has(o.geometry)){const original=o.geometry.dispose.bind(o.geometry);geometries.set(o.geometry,0);o.geometry.dispose=()=>{geometries.set(o.geometry,geometries.get(o.geometry)+1);original();};}
        if(o.material&&!materials.has(o.material)){const original=o.material.dispose.bind(o.material);materials.set(o.material,0);o.material.dispose=()=>{materials.set(o.material,materials.get(o.material)+1);original();};}
        if(o.shadow&&!o.shadow.tracked){o.shadow.tracked=true;const original=o.shadow.dispose.bind(o.shadow);o.shadow.dispose=()=>{shadowDisposed++;original();};}
    });}
    class Renderer {
        constructor(){if(options.constructorError)throw Error('WebGL no disponible');this.domElement=canvas;this.shadowMap={mapSize:{}};this.sizes=[];this.draws=[];this.disposals=0;this.losses=0;this.clears=0;renderers.push(this);}
        setPixelRatio(r){this.ratio=r;}
        setSize(w,h){this.sizes.push([w,h]);}
        render(world,camera){track(world);if(options.renderError)throw Error('GPU');this.world=world;this.camera=camera;this.draws.push({position:camera.position.toArray(),quaternion:camera.quaternion.toArray(),aspect:camera.aspect,fov:camera.fov});}
        setClearColor(){}
        clear(){this.clears++;}
        dispose(){this.disposals++;}
        forceContextLoss(){this.losses++;}
    }
    const play=createServePlayer({...Three,WebGLRenderer:Renderer});
    const start=()=>play(host,()=>{done++;},{env,onError:error=>errors.push(error),onFrame:t=>frames.push(t)});
    const tick=now=>{const first=jobs.entries().next().value;assert.ok(first,'Hay un fotograma pendiente');jobs.delete(first[0]);first[1](now);};
    return {host,canvas,env,jobs,errors,frames,renderers,geometries,materials,start,tick,get done(){return done;},get shadowDisposed(){return shadowDisposed;}};
}
test('la escena mantiene un único canvas y termina una vez a los cinco segundos',()=>{
    const s=fixture(),stop=s.start();s.tick(0);s.tick(1000);s.tick(4690);assert.equal(s.renderers[0].clears,1);s.tick(5000);
    assert.equal(s.done,1);assert.equal(s.host.children.length,1);assert.equal(s.canvas.removed,true);assert.equal(s.jobs.size,0);assert.equal(s.renderers[0].disposals,1);assert.equal(s.renderers[0].losses,1);stop();assert.equal(s.done,1);
});
test('resize se ejecuta solo al cambiar el tamaño y limita los píxeles en pantallas grandes',()=>{
    const s=fixture({width:3840,height:2160}),stop=s.start();s.tick(0);s.tick(16);s.tick(32);assert.deepEqual(s.renderers[0].sizes,[[1600,900]]);assert.equal(s.renderers[0].ratio,1.5);
    s.host.clientWidth=390;s.host.clientHeight=844;s.tick(48);assert.deepEqual(s.renderers[0].sizes.at(-1),[390,844]);assert.equal(s.renderers[0].camera.aspect,390/844);assert.equal(s.renderers[0].camera.fov,86);stop();
});
test('cancelar libera geometrías compartidas una vez, materiales, sombras y contexto',()=>{
    const s=fixture(),stop=s.start();s.tick(0);stop();stop();assert.ok(s.geometries.size>2);assert.ok(s.materials.size>2);
    assert.ok([...s.geometries.values()].every(n=>n===1));assert.ok([...s.materials.values()].every(n=>n===1));assert.ok(s.shadowDisposed>=1);assert.equal(s.jobs.size,0);assert.equal(s.done,0);assert.equal(s.canvas.listeners.size,0);
});
test('sin WebGL se comunica el fallo sin iniciar animación',()=>{
    const s=fixture({constructorError:true});s.start();assert.equal(s.errors.length,1);assert.equal(s.jobs.size,0);assert.equal(s.done,0);
});
test('un error durante render libera el canvas y comunica una sola salida',()=>{
    const s=fixture({renderError:true});s.start();s.tick(0);assert.equal(s.errors.length,1);assert.equal(s.canvas.removed,true);assert.equal(s.jobs.size,0);assert.equal(s.renderers[0].disposals,1);
});
test('la pérdida del contexto cancela el bucle y retira su listener',()=>{
    const s=fixture();s.start();s.tick(0);let prevented=false;const lost=s.canvas.listeners.get('webglcontextlost');lost({preventDefault(){prevented=true;}});assert.equal(prevented,true);assert.equal(s.errors.length,1);assert.equal(s.jobs.size,0);assert.equal(s.canvas.listeners.size,0);
});
test('movimiento reducido no crea renderer y termina de manera asíncrona',async()=>{
    const s=fixture({reduced:true});s.start();assert.equal(s.renderers.length,0);assert.equal(s.done,0);await Promise.resolve();assert.equal(s.done,1);
});
test('la cámara y la pelota comparten posición y la pelota queda fuera de su capa visible',()=>{
    const s=fixture(),stop=s.start();for(const time of [0,1000,2200,3500,4600]){s.tick(time);const r=s.renderers[0];const hidden=r.world.children.filter(o=>o.isMesh&&o.layers.mask===2);assert.equal(hidden.length,1);assert.ok(hidden[0].position.distanceTo(r.camera.position)<1e-12);assert.ok(r.camera.position.toArray().every(Number.isFinite));assert.ok(r.camera.quaternion.toArray().every(Number.isFinite));}stop();
});
test('una respuesta de RAF ya extraída no revive una escena cancelada',()=>{
    const s=fixture(),stop=s.start();const callback=s.jobs.values().next().value;stop();callback(0);assert.equal(s.jobs.size,0);assert.equal(s.frames.length,0);assert.equal(s.done,0);
});
test('cancelar antes de la salida reducida impide su callback tardío',async()=>{
    const s=fixture({reduced:true}),stop=s.start();stop();await Promise.resolve();assert.equal(s.done,0);assert.equal(s.jobs.size,0);
});
