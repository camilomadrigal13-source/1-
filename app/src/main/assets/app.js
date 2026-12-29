'use strict';
const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const iso = d => d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const today = () => iso(new Date());
const addDays = (s,n) => { const d = new Date(s+'T12:00'); d.setDate(d.getDate()+n); return iso(d); };
const dow = s => new Date(s+'T12:00').getDay();
const uid = () => Date.now().toString(36)+Math.random().toString(36).slice(2,6);
const native = window.Android;

const blank = () => ({habits:[], scorecard:[], audits:{}, reviews:[], contract:{}});
// Deja cualquier dato cargado o importado con la forma esperada.
function clean(o){
  const d = blank();
  if(!o || typeof o!=='object' || !Array.isArray(o.habits)) return null;
  d.habits = o.habits.filter(h=>h&&typeof h.name==='string').map(h=>({...h,
    id: /^[a-z0-9]+$/.test(h.id)?h.id:uid(),
    days: Array.isArray(h.days)?h.days.filter(n=>Number.isInteger(n)&&n>=0&&n<7):[0,1,2,3,4,5,6],
    log: h.log&&typeof h.log==='object'?h.log:{},
    start: /^\d{4}-\d{2}-\d{2}$/.test(h.start)?h.start:today()}));
  d.scorecard = Array.isArray(o.scorecard)?o.scorecard.filter(x=>x&&typeof x.text==='string'):[];
  d.reviews = Array.isArray(o.reviews)?o.reviews.filter(x=>x&&typeof x.date==='string'):[];
  if(o.audits&&typeof o.audits==='object') d.audits=o.audits;
  if(o.contract&&typeof o.contract==='object') d.contract=o.contract;
  return d;
}
function load(){
  try { const raw = native ? native.load() : localStorage.getItem('uno'); return clean(JSON.parse(raw)) || blank(); }
  catch(e){ return blank(); }
}
let db = load();
function save(){
  const s = JSON.stringify(db);
  if(native) native.save(s); else try{ localStorage.setItem('uno',s); }catch(e){}
}

/* ---------- cálculos ---------- */
const active = () => db.habits.filter(h=>!h.archived);
const due = (h,d) => d>=h.start && h.days.includes(dow(d));
// log: 1 = completo, 2 = versión de 2 minutos (cuenta para la racha)
function streak(h){
  let n=0, d=today();
  if(!h.log[d]) d=addDays(d,-1);
  for(; d>=h.start; d=addDays(d,-1)){
    if(h.log[d]) n++; else if(due(h,d)) break;
  }
  return n;
}
function best(h){
  let n=0,m=0; const t=today();
  for(let d=h.start; d<=t; d=addDays(d,1)){
    if(h.log[d]) m=Math.max(m,++n); else if(due(h,d) && d!==t) n=0;
  }
  return m;
}
function rate(h,len){
  let p=0,q=0; const t=today();
  for(let i=0;i<len;i++){
    const d=addDays(t,-i);
    if(!due(h,d) || (i===0&&!h.log[d])) continue;
    p++; if(h.log[d]) q++;
  }
  return p?Math.round(q*100/p):null;
}
function missedLast(h){
  for(let i=1;i<=7;i++){ const d=addDays(today(),-i); if(due(h,d)) return !h.log[d]; }
  return false;
}
const votes = h => Object.values(h.log).filter(Boolean).length;

/* ---------- navegación ---------- */
const TABS = [['hoy','☀','Hoy'],['habitos','＋','Hábitos'],['mapa','◎','Diagnóstico'],['progreso','▦','Progreso'],['guia','✦','Guía'],['mas','⚙','Más']];
let route = {tab:'hoy'};
function go(tab,extra){ route={tab,...extra}; render(); $('#view').scrollTop=0; }
window.goBack = () => { if(route.form||route.sel){ go(route.tab); return true; } if(route.tab!=='hoy'){ go('hoy'); return true; } return false; };
window.onResumeApp = () => { if(!route.form && !/INPUT|TEXTAREA/.test(document.activeElement?.tagName||'')) render(); };

function render(){
  const t = TABS.find(x=>x[0]===route.tab);
  $('#title').textContent = route.form ? (route.form.id?'Editar hábito':'Nuevo hábito') : t[2];
  $('#sub').textContent = new Date().toLocaleDateString('es-CO',{weekday:'long',day:'numeric',month:'long'});
  $('#nav').innerHTML = TABS.map(x=>`<button data-a="tab" data-v="${x[0]}" class="${x[0]===route.tab?'on':''}"><b>${x[1]}</b>${x[2]}</button>`).join('');
  $('#view').innerHTML = route.form ? formView(route.form) : VIEWS[route.tab]();
}

/* ---------- Hoy ---------- */
function todayCard(h){
  const v=h.log[today()];
  const cue = [h.stack?'Después de '+h.stack:'', h.time, h.place].filter(Boolean).join(' · ');
  return `<div class="card ${missedLast(h)&&!v?'warn':''}">
  <div class="row"><button class="check ${v===1?'on':v===2?'half':''}" data-a="done" data-id="${h.id}" aria-label="Marcar">${v?'✓':''}</button>
  <div class="grow"><h3>${h.kind==='romper'?'Sin ':''}${esc(h.name)}</h3><div class="mute">${esc(cue)}</div>
  <span class="tag">Racha ${streak(h)} · ${votes(h)} votos</span></div></div>
  ${h.two&&!v?`<button class="link" data-a="two" data-id="${h.id}">Hice la versión de 2 min: ${esc(h.two)}</button>`:''}
  ${missedLast(h)&&!v?'<p class="mute">Fallaste la última vez. Hoy no falles dos veces.</p>':''}
  ${v&&h.reward?`<p class="mute">Tu recompensa: ${esc(h.reward)}</p>`:''}</div>`;
}
const VIEWS = {};
VIEWS.hoy = () => {
  const list = active().filter(h=>due(h,today())).sort((a,b)=>(a.time||'99').localeCompare(b.time||'99'));
  if(!active().length) return `<div class="card"><h2>Empieza pequeño</h2><p>Mejorar 1 % cada día, sostenido un año, multiplica por cerca de 37.</p><p>Primero haz el inventario de lo que ya haces (Diagnóstico) o crea tu primer hábito.</p>
  <button class="btn" data-a="new">Crear mi primer hábito</button><button class="btn alt" data-a="tab" data-v="mapa">Hacer el diagnóstico</button></div>`;
  const done = list.filter(h=>h.log[today()]).length;
  return (list.length?`<p><b>${done} de ${list.length}</b> hoy</p><div class="bar"><div style="width:${done*100/list.length}%"></div></div>`:'<div class="card">Hoy no tienes hábitos programados.</div>')
   + list.map(todayCard).join('');
};

/* ---------- Hábitos y asistente ---------- */
VIEWS.habitos = () => `<button class="btn" data-a="new" style="margin:0 0 12px">Nuevo hábito</button>` +
  db.habits.map(h=>`<div class="card"><h3>${esc(h.name)} ${h.archived?'(archivado)':''}</h3><div class="mute">${h.kind==='romper'?'Romper':'Construir'}${h.identity?' · Soy '+esc(h.identity):''}</div>
  <button class="link" data-a="edit" data-id="${h.id}">Editar</button><button class="link" data-a="archive" data-id="${h.id}">${h.archived?'Reactivar':'Archivar'}</button><button class="link" data-a="del" data-id="${h.id}">Borrar</button></div>`).join('');

const LAWS = {
  construir:[['l1','Hacerlo obvio','¿Qué señal vas a dejar a la vista?'],['l2','Hacerlo atractivo','¿Con qué gusto lo vas a juntar? ¿Quién a tu alrededor ya lo hace?'],['l3','Hacerlo fácil','¿Qué vas a dejar listo para quitarle pasos?'],['l4','Hacerlo satisfactorio','¿Cómo verás de inmediato que avanzaste?']],
  romper:[['l1','Hacerlo invisible','¿Qué señal vas a quitar de tu vista?'],['l2','Hacerlo poco atractivo','¿Qué ganas al no hacerlo?'],['l3','Hacerlo difícil','¿Qué obstáculo o compromiso vas a poner?'],['l4','Hacerlo insatisfactorio','¿Quién te vigila y qué pagas si fallas?']]
};
const field = (f,k,title,hint,ph) => `<label>${title}${hint?`<small>${hint}</small>`:''}<input data-f="${k}" value="${esc(f[k])}" placeholder="${ph||''}" maxlength="200"></label>`;
function formView(f){
  const r = f.kind==='romper';
  return `<div class="card"><div class="chips">${['construir','romper'].map(k=>`<button class="chip ${f.kind===k?'on':''}" data-a="kind" data-v="${k}">${k==='construir'?'Construir uno bueno':'Romper uno malo'}</button>`).join('')}</div>
  ${field(f,'identity','Quiero ser alguien que…','La identidad va antes que la meta.','cuida su cuerpo')}
  ${field(f,'name',r?'¿Qué vas a dejar de hacer?':'¿Qué vas a hacer?',r?'En la pantalla Hoy marcarás los días sin hacerlo.':'',r?'revisar el celular en la cama':'leer 10 páginas')}
  <label>Días</label><div class="chips">${['D','L','M','X','J','V','S'].map((d,i)=>`<button class="chip ${f.days.includes(i)?'on':''}" data-a="day" data-v="${i}">${d}</button>`).join('')}</div>
  <label>Hora<input type="time" data-f="time" value="${esc(f.time)}"></label>
  <label><input type="checkbox" data-f="remind" ${f.remind?'checked':''}>Recordarme a esa hora</label>
  ${field(f,'place','Lugar','','la sala')}
  ${field(f,'stack','Después de…','Encadénalo a algo que ya haces.','servir el café')}
  ${r?'':field(f,'two','Versión de 2 minutos','El arranque tan pequeño que no puedas negarte.','abrir el libro y leer una página')}
  ${field(f,'reward','Recompensa inmediata','','mi café favorito')}
  ${field(f,'fun','¿Cómo hacerlo divertido?','','con música, en compañía, como un reto')}</div>
  <div class="card"><h3>Las cuatro leyes${r?' al revés':''}</h3>${LAWS[f.kind].map(l=>field(f,l[0],l[1],l[2])).join('')}</div>
  <button class="btn" data-a="saveHabit">Guardar</button><button class="btn alt" data-a="cancel">Cancelar</button>`;
}

/* ---------- Diagnóstico ---------- */
const AUDITS = {
  fisico:['Entorno físico',['¿Qué ves primero al despertar y al llegar a casa?','¿Qué objetos te invitan a tus malos hábitos?','¿Qué pondrías a la vista para los buenos?','¿Qué espacio tendrá un solo propósito?']],
  social:['Entorno social',['¿Con quién pasas más tiempo y qué es normal para ellos?','¿En qué grupo tu hábito deseado es lo normal?','¿Quién puede acompañarte?']],
  tiempo:['Tu tiempo y energía',['¿En qué se te va el tiempo en un día normal?','¿A qué horas tienes más energía?','¿Cuáles son tus momentos decisivos del día?']],
  cambios:['Cambios de vida',['¿Qué cambio viene (trabajo, viaje, mudanza, familia)?','¿Cuál es la versión mínima de tus hábitos en esa etapa?','¿Qué señal nueva reemplaza a la que vas a perder?']]
};
VIEWS.mapa = () => `<div class="card"><h2>Inventario de hábitos</h2><p class="mute">Anota lo que haces en un día normal y califícalo: + me ayuda, − me estorba, = neutro.</p>
  ${db.scorecard.map((x,i)=>`<div class="row" style="margin-bottom:6px"><button class="check ${x.mark==='+'?'on':''}" data-a="mark" data-v="${i}">${esc(x.mark)}</button><div class="grow">${esc(x.text)}</div><button class="link" data-a="delScore" data-v="${i}">quitar</button></div>`).join('')}
  <input id="score" placeholder="Ej: reviso el celular al despertar" maxlength="200"><button class="btn" data-a="addScore">Agregar</button></div>`
  + Object.entries(AUDITS).map(([k,[t,qs]])=>`<div class="card"><details data-k="${k}" ${route.open===k?'open':''}><summary>${t}</summary>${qs.map((q,i)=>`<label>${q}<textarea data-audit="${k}.${i}" maxlength="1000">${esc(db.audits[k+'.'+i])}</textarea></label>`).join('')}</details></div>`).join('');

/* ---------- Progreso y revisión ---------- */
function calendar(h){
  const t=today(), start=addDays(t,-34-((dow(addDays(t,-34))+6)%7));
  let out='';
  for(let d=start; d<=t; d=addDays(d,1)){
    const v=h.log[d], c = v===1?'d':v===2?'h':(due(h,d)&&d<t?'m':'');
    out+=`<i class="${c}" data-a="past" data-id="${h.id}" data-v="${d}">${+d.slice(8)}</i>`;
  }
  return `<div class="grid">${['L','M','X','J','V','S','D'].map(x=>`<i class="e">${x}</i>`).join('')}${out}</div>`;
}
VIEWS.progreso = () => {
  const cards = active().map(h=>{
    const r=rate(h,30), age=Math.round((new Date(today())-new Date(h.start))/864e5);
    return `<div class="card"><h3>${esc(h.name)}</h3><div class="stats"><div><div class="big">${streak(h)}</div><span class="mute">racha</span></div><div><div class="big">${best(h)}</div><span class="mute">mejor</span></div><div><div class="big">${r===null?'–':r+'%'}</div><span class="mute">30 días</span></div></div>
    ${calendar(h)}<p class="mute" style="margin-top:8px">Toca un día pasado para corregirlo.</p>
    ${age>=14&&age<60?'<p class="mute">Meseta: los resultados tardan en verse. Lo que repites se está acumulando.</p>':''}
    ${r!==null&&age>=7&&r<50?'<p class="tag">Está difícil: hazlo más pequeño o cambia la señal.</p>':''}
    ${r!==null&&age>=30&&r>=90?'<p class="tag">Ya lo dominas: sube un poco el reto para no aburrirte.</p>':''}</div>`;
  }).join('') || '<div class="card">Aún no hay hábitos.</div>';
  return cards + `<div class="card"><h2>Revisión semanal</h2>
  <label>¿Qué salió bien?<textarea id="r1" maxlength="1000"></textarea></label><label>¿Qué no salió y por qué?<textarea id="r2" maxlength="1000"></textarea></label><label>¿Qué 1 % ajusto la próxima semana?<textarea id="r3" maxlength="1000"></textarea></label>
  <button class="btn" data-a="review">Guardar revisión</button></div>`
  + db.reviews.slice().reverse().map(r=>`<div class="card"><b>${esc(r.date)}</b><p>✓ ${esc(r.good)}</p><p>✗ ${esc(r.bad)}</p><p>→ ${esc(r.next)}</p></div>`).join('');
};

/* ---------- Guía (textos propios) ---------- */
const GUIDE = [
 ['Pequeño y constante','Un cambio mínimo casi no se nota hoy, pero repetido se acumula. Cuida el sistema diario más que la meta.'],
 ['Identidad','Cada repetición es un voto por la persona que quieres ser. Decide quién, y demuéstralo con victorias pequeñas.'],
 ['El ciclo','Todo hábito pasa por señal, deseo, respuesta y recompensa. Cada ley actúa sobre una etapa.'],
 ['1. Obvio / invisible','Haz el inventario. Define hora y lugar. Encadena hábitos. Pon a la vista las señales buenas y esconde las malas.'],
 ['2. Atractivo / poco atractivo','Junta lo que debes con lo que disfrutas. Acércate a gente para quien ese hábito es normal. Crea un pequeño ritual de arranque.'],
 ['3. Fácil / difícil','Quita pasos, prepara el ambiente, empieza en 2 minutos, automatiza. A lo que quieres evitar, ponle obstáculos.'],
 ['4. Satisfactorio / insatisfactorio','Date una recompensa inmediata, registra tu avance y nunca falles dos veces. Para lo malo, busca quién te haga rendir cuentas.'],
 ['Que sea divertido','Si lo disfrutas, vuelves. Cambia el formato, conviértelo en juego o hazlo acompañado.'],
 ['La meseta','Al principio el esfuerzo no se ve. No abandones justo antes de que se acumule.'],
 ['Reto justo','La motivación se sostiene cuando la dificultad es un poco mayor que tu nivel. Ni trivial ni imposible.'],
 ['Revisar y adaptar','Un hábito automático puede estancarse. Revisa cada semana y ajusta cuando cambie tu vida.']
];
VIEWS.guia = () => GUIDE.map(g=>`<div class="card"><h3>${g[0]}</h3><p>${g[1]}</p></div>`).join('') + '<p class="mute">Resumen con palabras propias, inspirado en el método de James Clear. App no oficial. Para profundizar, lee sus libros.</p>';

/* ---------- Más ---------- */
const CONTRACT = [['habit','Me comprometo a'],['cost','Si fallo, pago o hago'],['partner','Mi compañero de control']];
VIEWS.mas = () => `<div class="card"><h2>Contrato de hábito</h2>${CONTRACT.map(([k,t])=>`<label>${t}<input data-contract="${k}" value="${esc(db.contract[k])}" maxlength="300"></label>`).join('')}
  <button class="btn" data-a="shareContract">Compartir con mi compañero</button></div>
  <div class="card"><h2>Tus datos</h2><p class="mute">Todo queda en este teléfono. Guarda un respaldo de vez en cuando.</p>
  <button class="btn alt" data-a="export">Guardar respaldo</button><button class="btn alt" data-a="import">Restaurar respaldo</button><button class="btn danger" data-a="wipe">Borrar todo</button></div>`;

window.onImport = text => {
  let d=null; try{ d=clean(JSON.parse(text)); }catch(e){}
  if(!d){ alert('Ese archivo no es un respaldo válido.'); return; }
  if(confirm('¿Reemplazar los datos actuales por el respaldo?')){ db=d; save(); go('hoy'); }
};

/* ---------- eventos ---------- */
const newHabit = () => ({kind:'construir',days:[0,1,2,3,4,5,6],remind:false,time:'',log:{},start:today()});
const find = id => db.habits.find(h=>h.id===id);
function toggle(h,d,val){ if(h.log[d]) delete h.log[d]; else h.log[d]=val; save(); }
const ACT = {
  tab:e=>go(e.v),
  new:()=>go('habitos',{form:newHabit()}),
  edit:e=>go('habitos',{form:structuredClone(find(e.id))}),
  cancel:()=>go('habitos'),
  kind:e=>{route.form.kind=e.v;render();},
  day:e=>{const d=route.form.days, n=+e.v; d.includes(n)?d.splice(d.indexOf(n),1):d.push(n); render();},
  saveHabit:()=>{
    const f=route.form; f.name=(f.name||'').trim();
    if(!f.name) return alert('Escribe qué vas a hacer.');
    if(!f.days.length) return alert('Elige al menos un día.');
    if(f.remind&&!f.time) return alert('Para recordarte necesito la hora.');
    if(f.id) db.habits[db.habits.findIndex(h=>h.id===f.id)]=f; else db.habits.push({...f,id:uid()});
    if(f.remind&&native) native.askNotifications();
    save(); go('hoy');
  },
  done:e=>{toggle(find(e.id),today(),1);render();},
  two:e=>{toggle(find(e.id),today(),2);render();},
  past:e=>{const h=find(e.id); if(e.v<h.start) h.start=e.v; toggle(h,e.v,1); const y=$('#view').scrollTop; render(); $('#view').scrollTop=y;},
  archive:e=>{const h=find(e.id);h.archived=!h.archived;save();render();},
  del:e=>{if(confirm('¿Borrar este hábito y su historial?')){db.habits=db.habits.filter(h=>h.id!==e.id);save();render();}},
  addScore:()=>{const v=$('#score').value.trim(); if(v){db.scorecard.push({text:v,mark:'='});save();render();}},
  mark:e=>{const x=db.scorecard[+e.v]; x.mark={'=':'+','+':'−','−':'='}[x.mark]||'=';save();render();},
  delScore:e=>{db.scorecard.splice(+e.v,1);save();render();},
  review:()=>{const [good,bad,next]=['#r1','#r2','#r3'].map(s=>$(s).value.trim()); if(!(good||bad||next)) return alert('Escribe algo primero.'); db.reviews.push({date:today(),good,bad,next});save();render();},
  shareContract:()=>{const c=db.contract; const t=CONTRACT.map(([k,l])=>l+': '+(c[k]||'')).join('\n'); if(native) native.share(t); else alert(t);},
  export:()=>{ if(native) native.exportData(JSON.stringify(db)); },
  import:()=>{ if(native) native.importData(); },
  wipe:()=>{if(confirm('¿Borrar TODOS tus datos? No se puede deshacer.')){db=blank();save();go('hoy');}}
};
document.addEventListener('click',ev=>{
  const b=ev.target.closest('[data-a]'); if(b) ACT[b.dataset.a]({...b.dataset});
});
document.addEventListener('input',ev=>{
  const t=ev.target, d=t.dataset;
  if(d.f&&route.form) route.form[d.f]=t.type==='checkbox'?t.checked:t.value;
  if(d.audit){db.audits[d.audit]=t.value;save();}
  if(d.contract){db.contract[d.contract]=t.value;save();}
});
document.addEventListener('toggle',ev=>{ if(ev.target.open) route.open=ev.target.dataset.k; },true);
render();
