/* Presentación 3D opcional. Solo se importa la escena si esta portada puede
   mostrarla; el mapa y sus formularios quedan disponibles al terminar o fallar. */
const mounted = new WeakMap();
export function mountCinematic(doc=document, env=globalThis,{loadScene=(source,engine)=>Promise.all([import(source),import(engine)]).then(([core,Three])=>({playServe:core.createServePlayer(Three)}))}={}) {
    if (mounted.has(doc)) return mounted.get(doc);
    const scene = doc.querySelector('[data-rp-cinematic]'), root = doc.documentElement;
    if (!scene || !root.classList.contains('rp-cinematic-pending')) return null;
    const host = scene.querySelector('[data-cinematic-host]'), skip = scene.querySelector('[data-cinematic-skip]');
    if (!host || !skip) {scene.hidden=true;root.classList.remove('rp-cinematic-pending');return null;}
    const media = env.matchMedia('(prefers-reduced-motion: reduce)');
    const status = scene.querySelector('[data-cinematic-status]'), previous = doc.activeElement;
    let closed = false, started = false, playing = false, observer, cancelScene;
    const timers = new Set(), listeners = [], owned = [];
    const on = (target,type,listener) => {target.addEventListener?.(type,listener);listeners.push(()=>target.removeEventListener?.(type,listener));};
    const later = (fn,ms) => {const id=env.setTimeout(()=>{timers.delete(id);fn();},ms);timers.add(id);return id;};
    const finish = () => {
        if (closed) return;
        closed = true;observer?.disconnect();for (const id of timers) env.clearTimeout(id);timers.clear();listeners.forEach(remove=>remove());
        const cancel=cancelScene;cancelScene=undefined;
        try {cancel?.();} catch { /* La limpieza de GPU no debe impedir abrir la página. */ }
        host.replaceChildren();scene.hidden = true;root.classList.remove('rp-cinematic-pending','rp-cinematic-playing');
        for (const element of owned) {element.inert=false;element.removeAttribute('data-rp-cinematic-inert');}
        if (scene.contains(doc.activeElement) && previous?.isConnected && previous !== doc.body) previous.focus?.({preventScroll:true});
        if (status) status.textContent = 'Página preparada.';
    };
    const reveal = () => {if (closed) return;scene.classList.add('is-revealing');later(finish,160);};
    const start = () => {
        if (closed || started || root.classList.contains('rp-loading')) return;
        if (media.matches || env.navigator?.connection?.saveData || doc.hidden) {finish();return;}
        started = true;scene.hidden = false;
        doc.querySelectorAll('body > header, body > main, body > footer, body > nav').forEach(element => {
            if (!element.inert) {element.inert=true;element.setAttribute('data-rp-cinematic-inert','');owned.push(element);}
        });
        skip.focus({preventScroll:true});
        later(()=>{if(!playing)finish();},2500);later(finish,8500);
        if (!scene.dataset.sceneSrc || !scene.dataset.engineSrc) {finish();return;}
        Promise.resolve().then(()=>loadScene(scene.dataset.sceneSrc,scene.dataset.engineSrc)).then(core=>{
            if (closed) return;
            const cancel=core.playServe(host,reveal,{env,onError:finish,onFrame:()=>{
                if(closed||playing)return;playing=true;root.classList.add('rp-cinematic-playing');
                if(status)status.textContent='Presentación 3D. Pulsa Escape para saltarla.';
                // Cubre también un motor sustituido que deja de devolver fotogramas.
                later(finish,6000);
            }});
            cancelScene=typeof cancel==='function'?cancel:undefined;
            if(closed){cancelScene?.();cancelScene=undefined;}
        }).catch(finish);
    };
    on(skip,'click',finish);
    on(doc,'keydown',event=>{if(closed||!started)return;if(event.key==='Escape'){event.preventDefault();finish();}else if(event.key==='Tab'){event.preventDefault();skip.focus({preventScroll:true});}});
    on(doc,'visibilitychange',()=>{if(doc.hidden)finish();});on(env,'pagehide',finish);on(media,'change',()=>{if(media.matches)finish();});
    observer = new env.MutationObserver(()=>{if(!root.classList.contains('rp-cinematic-pending'))finish();else start();});
    observer.observe(root,{attributes:true,attributeFilter:['class']});
    const binding = {destroy:finish};mounted.set(doc,binding);start();return binding;
}
if (typeof document !== 'undefined') mountCinematic(document);
