import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeFinderItems,groupFinderClubs,createFinderPopup,mountMatchFinder} from '../../public/ui/match-finder.js';
const origin = 'https://reserva.example.test';
const option = (extra={}) => ({id:'court-3-18',club_id:2,club_name:'Club de prueba',lat:41.5,lng:2.1,url:'/clubs/2?date=2026-11-28&sports%5B0%5D=padel#court-3',sport_name:'Pádel',time_label:'18:00–19:00',...extra});

test('conserva enlaces locales, fecha, filtro y ancla preparados por el servidor',()=>{
    const [item]=normalizeFinderItems([option()],origin);
    assert.equal(item.url,new URL(option().url,origin).href);assert.equal(item.clubId,'2');assert.equal(item.lat,41.5);
});
test('rechaza enlaces externos, ejecutables, vacíos y con credenciales',()=>{
    for(const url of ['https://externo.test/a','javascript:alert(1)','data:text/html,test','','https://user:pass@reserva.example.test/clubs/2',null,undefined]) {
        assert.deepEqual(normalizeFinderItems([option({url})],origin),[]);
    }
});
test('ignora identidades inválidas, nombres vacíos y duplicados',()=>{
    assert.deepEqual(normalizeFinderItems([null,option({id:'<img>'}),option({club_id:NaN}),option({club_name:' '})],origin),[]);
    assert.equal(normalizeFinderItems([option(),option()],origin).length,1);
    assert.throws(()=>normalizeFinderItems({},origin));
});
test('una opción sin coordenadas válidas permanece disponible en la lista',()=>{
    for(const lat of [null,'',true,91,Infinity,'  ']) {
        const [item]=normalizeFinderItems([option({lat})],origin);assert.equal(item.lat,null);assert.equal(item.lng,null);assert.equal(item.url,new URL(option().url,origin).href);
    }
});
test('acepta coordenadas numéricas del servidor y agrupa varias horas por club',()=>{
    const items=normalizeFinderItems([option({lat:'41.5'}),option({id:'match-9'}),option({id:'court-4-19',club_id:3})],origin);
    const groups=groupFinderClubs(items);assert.equal(groups.length,2);assert.equal(groups[0].items.length,2);assert.equal(groups[0].lat,41.5);
});
test('el popup usa nodos de texto y una referencia local incluso con nombres maliciosos',()=>{
    const doc={createElement(tag){return {tag,children:[],append(...nodes){this.children.push(...nodes);},set innerHTML(_){throw Error('HTML no permitido');}};}};
    const name='<img src=x onerror=alert(1)>',group=groupFinderClubs(normalizeFinderItems([option({club_name:name})],origin))[0];
    const popup=createFinderPopup(group,doc);assert.equal(popup.children[0].textContent,name);assert.equal(popup.children[2].href,'#finder-result-court-3-18');
});

class Events {
    constructor(){this.handlers=new Map();}
    addEventListener(n,fn){const handlers=this.handlers.get(n)||new Set();handlers.add(fn);this.handlers.set(n,handlers);}
    removeEventListener(n,fn){this.handlers.get(n)?.delete(fn);}
    dispatchEvent(event){for(const fn of this.handlers.get(event.type)||[])fn(event);return true;}
}
function fixture({leaflet=true,items=[option()],ready='complete',badJson=false,throwMap=false}={}) {
    const status={textContent:''},wrap={hidden:true,scrollIntoView(){this.scrolled=true;}},element={dataset:{tilesUrl:'https://tile.openstreetmap.org/{z}/{x}/{y}.png'}},preset=new Events();preset.hidden=true;preset.dataset={finderTomorrow:'2026-11-28'};
    const date=new Events(),from=new Events(),to=new Events();date.value='2026-11-27';from.value='9';to.value='12';
    const card={dataset:{clubId:'2'},classList:{toggle(name,value){card.selected=value;}}};
    const button=new Events();button.dataset={finderLocate:'2'};button.hidden=true;
    const root={},doc={},env=new Events();env.Event=class{constructor(type){this.type=type;}};env.location={origin};env.matchMedia=()=>({matches:true});
    const entries=new Map([['[data-finder-tomorrow]',preset],['#finder-date',date],['#finder-from',from],['#finder-to',to],['[data-finder-map-wrap]',wrap],['#finder-map',element],['[data-finder-map-status]',status]]);
    root.querySelector=q=>entries.get(q)||null;root.querySelectorAll=q=>q==='[data-finder-result]'?[card]:q==='[data-finder-locate]'?[button]:[];
    doc.createElement=tag=>({tag,children:[],append(...nodes){this.children.push(...nodes);},set innerHTML(_){throw Error('HTML no permitido');}});
    doc.querySelector=()=>root;doc.getElementById=()=>({textContent:badJson?'{':JSON.stringify(items)});doc.readyState=ready;
    const markers=[],calls=[],map={fitBounds(...args){calls.push(['bounds',...args]);},panTo(...args){calls.push(['pan',...args]);},remove(){calls.push(['remove']);}};
    if(leaflet)env.L={map(){if(throwMap)throw Error('Mapa fallido');return map;},tileLayer(){return {addTo(){return {on(){}};}};},divIcon(o){return o;},marker(coords,options){const marker={coords,options,addTo(){return this;},bindPopup(){return this;},on(name,fn){this.click=fn;},getElement(){return {classList:{toggle(){}}};},openPopup(){this.opened=true;}};markers.push(marker);return marker;}};
    return {root,doc,env,preset,date,from,to,status,wrap,element,button,card,markers,calls};
}

test('sin Leaflet mantiene el listado y explica el fallo sin mostrar botones inertes',()=>{
    const s=fixture({leaflet:false}),binding=mountMatchFinder(s.doc,s.env);assert.equal(s.element.hidden,true);assert.equal(s.button.hidden,true);assert.match(s.status.textContent,/lista/);binding.destroy();
});
test('JSON incorrecto y coordenadas ausentes no bloquean las opciones de la lista',()=>{
    for(const settings of [{badJson:true},{items:[option({lat:null})]}]) {
        const s=fixture(settings),binding=mountMatchFinder(s.doc,s.env);assert.equal(s.element.hidden,true);assert.equal(s.button.hidden,true);assert.match(s.status.textContent,/lista/);binding.destroy();
    }
});
test('el mapa agrupa marcadores y Ver en mapa selecciona las tarjetas correspondientes',()=>{
    const s=fixture({items:[option(),option({id:'court-3-19'})]}),binding=mountMatchFinder(s.doc,s.env);
    assert.equal(s.markers.length,1);assert.equal(s.button.hidden,false);s.button.dispatchEvent({type:'click'});
    assert.equal(s.card.selected,true);assert.equal(s.markers[0].opened,true);assert.equal(s.wrap.scrolled,true);assert.match(s.status.textContent,/2 opciones/);binding.destroy();
});
test('el acceso rápido usa la fecha del servidor y anuncia cambios sin enviar el formulario',()=>{
    const s=fixture({leaflet:false}),binding=mountMatchFinder(s.doc,s.env),changes=[];
    for(const [name,field] of [['date',s.date],['from',s.from],['to',s.to]])field.addEventListener('change',()=>changes.push(name));
    s.preset.dispatchEvent({type:'click'});assert.equal(s.date.value,'2026-11-28');assert.equal(s.from.value,'18');assert.equal(s.to.value,'22');assert.deepEqual(changes,['date','from','to']);binding.destroy();
});
test('el montaje repetido no duplica controles y destruir libera mapa y listeners',()=>{
    const s=fixture(),binding=mountMatchFinder(s.doc,s.env);assert.equal(mountMatchFinder(s.doc,s.env),binding);assert.equal(s.button.handlers.get('click').size,1);
    binding.destroy();assert.equal(s.button.handlers.get('click').size,0);assert.equal(s.preset.handlers.get('click').size,0);assert.equal(s.button.hidden,true);assert.equal(s.calls.at(-1)[0],'remove');
});
test('espera la biblioteca y cancelar antes de load impide montar un mapa tardío',()=>{
    const s=fixture({ready:'interactive'}),binding=mountMatchFinder(s.doc,s.env);assert.equal(s.markers.length,0);binding.destroy();s.env.dispatchEvent({type:'load'});assert.equal(s.markers.length,0);
});
test('un error de inicialización deja los enlaces utilizables y muestra una alternativa',()=>{
    const s=fixture({throwMap:true}),binding=mountMatchFinder(s.doc,s.env);assert.equal(s.element.hidden,true);assert.equal(s.button.hidden,true);assert.match(s.status.textContent,/lista/);binding.destroy();
});
