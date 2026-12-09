import test from 'node:test';
import assert from 'node:assert/strict';
import {makeQr, enhanceInviteDisclosure} from '../../public/ui/match-invite.js';

// Controla Web Animations para comprobar medidas, apertura y clics rápidos.
// La revisión de composición visual se hace además en el navegador.
function disclosure({open=false,animate=true,reduced=false,onOpen=()=>{}}={}){
    const listeners=new Map(),summary={getBoundingClientRect:()=>({height:56}),addEventListener:(name,fn)=>listeners.set(name,fn)};
    const body={height:320,getBoundingClientRect(){return {height:this.height};}};
    const panel={open,style:{height:'',overflow:''},animations:[],querySelector:s=>s==='summary'?summary:body,
        getBoundingClientRect(){return {height:this.style.height?parseFloat(this.style.height):58+(this.open?body.height:0)};},
        get offsetHeight(){return this.getBoundingClientRect().height;},get clientHeight(){return this.offsetHeight-2;}};
    if(animate)panel.animate=(frames,options)=>{
        const animation={frames,options,cancelled:false,onfinish:null,cancel(){this.cancelled=true;},finish(){this.onfinish?.();}};
        panel.animations.push(animation);return animation;
    };
    const options={reducedMotion:()=>reduced,onOpen:()=>onOpen(body)};
    enhanceInviteDisclosure(panel,options);
    return {panel,body,click(){const e={defaultPrevented:false,preventDefault(){this.defaultPrevented=true;}};listeners.get('click')(e);return e;}};
}

test('la invitación anima desde el summary hasta la altura completa y libera el tamaño',()=>{
    const s=disclosure();assert.equal(s.click().defaultPrevented,true);
    assert.equal(s.panel.open,true);const a=s.panel.animations[0];
    assert.deepEqual(a.frames,[{height:'58px'},{height:'378px'}]);assert.equal(a.options.duration,260);
    a.finish();assert.equal(s.panel.open,true);assert.equal(s.panel.style.height,'');assert.equal(s.panel.style.overflow,'');
});
test('el QR se prepara antes de medir para no provocar una segunda expansión',()=>{
    const s=disclosure({onOpen:body=>body.height=480});s.click();
    assert.equal(s.panel.animations[0].frames[1].height,'538px');
});
test('cerrar mantiene details abierto mientras baja y lo cierra al terminar',()=>{
    const s=disclosure({open:true});s.click();assert.equal(s.panel.open,true);
    assert.deepEqual(s.panel.animations[0].frames,[{height:'378px'},{height:'58px'}]);
    s.panel.animations[0].finish();assert.equal(s.panel.open,false);assert.equal(s.panel.style.height,'');
});
test('un segundo clic invierte la apertura sin que la animación antigua reabra el panel',()=>{
    const s=disclosure();s.click();const first=s.panel.animations[0];s.click();
    assert.equal(first.cancelled,true);assert.equal(first.onfinish,null);
    s.panel.animations[1].finish();assert.equal(s.panel.open,false);first.finish();assert.equal(s.panel.open,false);
});
test('tres clics rápidos terminan abiertos y permiten volver a cerrar',()=>{
    const s=disclosure();s.click();s.click();s.click();s.panel.animations[2].finish();
    assert.equal(s.panel.open,true);s.click();s.panel.animations[3].finish();assert.equal(s.panel.open,false);
});
test('el movimiento reducido abre y cierra sin animar ni fijar alturas',()=>{
    let prepared=0;const s=disclosure({reduced:true,onOpen:()=>prepared++});
    s.click();assert.equal(s.panel.open,true);assert.equal(prepared,1);assert.equal(s.panel.animations.length,0);
    s.click();assert.equal(s.panel.open,false);assert.equal(s.panel.style.height,'');
});
test('sin Web Animations se conserva la activación nativa del summary',()=>{
    const s=disclosure({animate:false});assert.equal(s.click().defaultPrevented,false);assert.equal(s.panel.style.height,'');
});
test('si falla la animación se recupera el estado final sin altura bloqueada',()=>{
    const s=disclosure();s.panel.animate=()=>{throw Error('No disponible');};s.click();
    assert.equal(s.panel.open,true);assert.equal(s.panel.style.height,'');assert.equal(s.panel.style.overflow,'');
});
test('el QR sigue codificando enlaces de invitación distintos con módulos válidos',()=>{
    for(const id of [1,999]){
        const code=makeQr(`https://example.test/matches?invitation=${id}`),size=code.getModuleCount();
        assert.ok(size>=21);assert.equal((size-21)%4,0);assert.equal(typeof code.isDark(0,0),'boolean');
    }
});
