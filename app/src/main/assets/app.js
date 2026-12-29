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
    id: typeof h.id==='string'&&/^[a-z0-9]+$/.test(h.id)?h.id:uid(),
    kind: h.kind==='romper'?'romper':'construir',
    days: Array.isArray(h.days)&&h.days.length?h.days.filter(n=>Number.isInteger(n)&&n>=0&&n<7):[0,1,2,3,4,5,6],
    log: h.log&&typeof h.log==='object'?h.log:{},
    time: typeof h.time==='string'?h.time:'',
    hist: Array.isArray(h.hist)?h.hist.filter(x=>x&&typeof x.until==='string'&&Array.isArray(x.days)):[],
    pauses: Array.isArray(h.pauses)?h.pauses.filter(x=>Array.isArray(x)):[],
    notes: h.notes&&typeof h.notes==='object'?h.notes:{},
    start: typeof h.start==='string'&&/^20\d{2}-\d{2}-\d{2}$/.test(h.start)?h.start:today()}));
  d.scorecard = Array.isArray(o.scorecard)?o.scorecard.filter(x=>x&&typeof x.text==='string'):[];
  d.reviews = Array.isArray(o.reviews)?o.reviews.filter(x=>x&&typeof x.date==='string'):[];
  if(o.audits&&typeof o.audits==='object') d.audits=o.audits;
  if(o.contract&&typeof o.contract==='object') d.contract=o.contract;
  return d;
}
// Si lo guardado no se puede leer, no se sobrescribe hasta que el usuario decida.
let broken = false;
function load(){
  let raw='';
  try { raw = native ? native.load() : localStorage.getItem('uno'); } catch(e){}
  if(!raw) return blank();
  try { const d=clean(JSON.parse(raw)); if(d) return d; } catch(e){}
  broken = true; return blank();
}
let db = load();
function save(){
  if(broken) return;
  const s = JSON.stringify(db);
  if(native) native.save(s); else try{ localStorage.setItem('uno',s); }catch(e){}
}

/* ---------- cálculos ---------- */
const active = () => db.habits.filter(h=>!h.archived);
// Los días y las pausas anteriores se conservan para no reescribir el historial.
const daysAt = (h,d) => (h.hist||[]).find(x=>d<x.until)?.days || h.days;
const paused = (h,d) => (h.pauses||[]).some(([a,b])=>d>=a&&d<b);
const due = (h,d) => d>=h.start && !paused(h,d) && daysAt(h,d).includes(dow(d));
// log: 1 = completo, 2 = lo mínimo (cuenta igual), 3 = recaída (solo al romper un hábito)
const hit = v => v===1||v===2;
function streak(h){
  let n=0, d=today();
  if(!h.log[d]) d=addDays(d,-1);
  for(; d>=h.start; d=addDays(d,-1)){
    if(hit(h.log[d])) n++; else if(h.log[d]===3 || due(h,d)) break;
  }
  return n;
}
function best(h){
  let n=0,m=0; const t=today();
  for(let d=h.start; d<=t; d=addDays(d,1)){
    if(hit(h.log[d])) m=Math.max(m,++n); else if(h.log[d]===3 || (due(h,d) && d!==t)) n=0;
  }
  return m;
}
function count(h,len){
  let p=0,q=0; const t=today();
  for(let i=0;i<len;i++){
    const d=addDays(t,-i);
    if(!due(h,d) || d<h.start || (i===0&&!h.log[d])) continue;
    p++; if(hit(h.log[d])) q++;
  }
  return [q,p];
}
// Cuántos días programados seguidos quedaron sin cumplir antes de hoy.
function misses(h){
  let n=0;
  for(let i=1;i<=30;i++){ const d=addDays(today(),-i); if(d<h.start) break; if(!due(h,d)) continue; if(hit(h.log[d])) break; n++; }
  return n;
}
const votes = h => Object.values(h.log).filter(hit).length;
// Temas en los que contar rachas puede hacer daño.
const plain = t => String(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
function sensitive(name){
  const t=plain(name);
  if(/\b(cortarme|lastimarme|hacerme dano|autolesion\w*|suicid\w*)\b/.test(t)) return 'Lamento que estés pasando por algo así. No tienes que manejarlo a solas ni como un reto de días seguidos. Habla hoy con alguien de confianza o con un profesional. Si estás en peligro ahora, en Colombia llama al 123.';
  if(/\b(no comer|dejar de comer|ayun\w*|calorias|adelgazar|bajar de peso|vomit\w*|laxantes?|atracon\w*)\b/.test(t)) return 'Con la comida y el peso, contar días y rachas a veces hace daño. Antes de seguir, vale la pena hablarlo con un profesional de salud.';
  if(/\b(alcohol|trago|tomar licor|beber|drogas?|cocaina|bazuco|marihuana|apostar|apuestas|casino)\b/.test(t)) return 'Esto puede costar más que un hábito común, y no es falta de voluntad. Usa la app como apoyo y háblalo también con un profesional. Si el consumo es diario y de largo tiempo, consulta antes de suspender de golpe: puede ser peligroso.';
  return '';
}
const quiet = h => { const t=plain(h.name); return /comer|ayun|calorias|adelgazar|peso|vomit|laxante|atracon|cortarme|lastimarme|dano|suicid/.test(t) && !!sensitive(h.name); };

/* ---------- navegación ---------- */
const TABS = [['hoy','☀','Hoy'],['habitos','＋','Hábitos'],['mapa','◎','Diagnóstico'],['progreso','▦','Progreso'],['guia','✦','Guía'],['mas','⚙','Más']];
let route = {tab:'hoy'};
let draft = {}, shownDay = today(), newVersion = '';
const leaveForm = () => !route.dirty || confirm('¿Descartar los cambios del hábito?');
function go(tab,extra){ route={tab,...extra}; render(); $('#view').scrollTop=0; }
window.goBack = () => { if(route.form){ if(leaveForm()) go(route.tab); return true; } if(route.tab!=='hoy'){ go('hoy'); return true; } return false; };
window.openToday = () => { if(!route.form || leaveForm()) go('hoy'); };
window.onResumeApp = () => { if(!route.form && !/INPUT|TEXTAREA/.test(document.activeElement?.tagName||'')) render(); };

function render(){
  shownDay = today();
  const t = TABS.find(x=>x[0]===route.tab);
  $('#title').textContent = route.form ? (route.form.id?'Editar hábito':'Nuevo hábito') : t[2];
  $('#sub').textContent = new Date().toLocaleDateString('es-CO',{weekday:'long',day:'numeric',month:'long'});
  if(broken && route.tab!=='hoy') route={tab:'hoy'};
  $('#nav').hidden = broken;
  $('#nav').innerHTML = TABS.map(x=>`<button data-a="tab" data-v="${x[0]}" class="${x[0]===route.tab?'on':''}"><b>${x[1]}</b>${x[2]}</button>`).join('');
  $('#view').innerHTML = route.form ? formView(route.form) : VIEWS[route.tab]();
}

/* ---------- Hoy ---------- */
const sentence = h => [h.stack?'Después de '+h.stack:'', h.time?'a las '+h.time:'', h.place?'en '+h.place:''].filter(Boolean).join(', ');
function todayCard(h){
  const d=today(), v=h.log[d], stop=h.kind==='romper', n=misses(h), y=addDays(d,-1);
  const label = (stop?'Sin ':'')+h.name.replace(/^(no|dejar de)\s+/i, stop?'':'$&');
  const plan = [['identity','Quiero ser alguien que'],...LAWS[stop?'romper':'construir'].map(l=>[l[0],l[1]]),['fun','Para disfrutarlo'],['reward','Recompensa']].filter(([k])=>h[k]);
  const btn=(act,txt,alt)=>`<button class="btn ${alt?'alt':''}" data-a="${act}" data-id="${h.id}">${txt}</button>`;
  let actions;
  if(v) actions = `<p><b>${v===3?'Anotado. Un tropiezo no borra los '+votes(h)+' días que ya lograste.':h.identity?'✓ Un voto más por ser alguien que '+esc(h.identity)+'.':'✓ Hecho. Volver mañana es lo que cuenta.'}</b></p>
    ${v===3?`<p class="mute">¿Qué lo disparó?</p><div class="chips">${['Aburrimiento','Estrés','Cansancio','Lo tenía a la vista','Otra cosa'].map(x=>`<button class="chip ${h.notes[d]===x?'on':''}" data-a="trigger" data-id="${h.id}" data-v="${x}">${x}</button>`).join('')}</div>${btn('edit','Poner un obstáculo para la próxima',true)}`:''}
    ${hit(v)&&h.reward?`<p class="mute">Tu recompensa: ${esc(h.reward)}</p>`:''}
    <button class="link" data-a="undo" data-id="${h.id}">Deshacer</button>`;
  else if(stop) actions = btn('done','Hoy lo evité')+btn('slip','Recaí',true)+'<p class="mute">Márcalo al final del día.</p>';
  else actions = (h.two?btn('two','Hice lo mínimo: '+esc(h.two)):'')+btn('done','Lo hice completo',!!h.two);
  return `<div class="card">
  <h3>${v&&v!==3?'✓ ':''}${esc(label)}</h3><div class="mute">${esc(sentence(h))}</div>
  ${quiet(h)?'':`<span class="tag">${votes(h)?'Cumplido '+votes(h)+(votes(h)===1?' vez':' veces')+' · '+streak(h)+(streak(h)===1?' seguido':' seguidos'):'Hoy es buen día para la primera'}</span>`}
  ${!v&&n===1?'<p class="mute">La última vez quedó sin marcar. Hoy basta con lo mínimo para retomar.</p>':''}
  ${!v&&n>=2?`<p class="mute">Van varias veces sin marcar. Suele faltar ajustar el plan, no más fuerza de voluntad.</p><button class="link" data-a="edit" data-id="${h.id}">Hacerlo más fácil o cambiar la señal</button>`:''}
  ${!v&&y>=h.start&&due(h,y)&&!h.log[y]?`<button class="link" data-a="yday" data-id="${h.id}">Ayer sí lo cumplí y no lo marqué</button>`:''}
  ${actions}
  ${plan.length?`<details><summary class="mute">Mi plan</summary>${plan.map(([k,t])=>`<p class="mute"><b>${t}:</b> ${esc(h[k])}</p>`).join('')}</details>`:''}</div>`;
}
const VIEWS = {};
VIEWS.hoy = () => {
  if(broken) return `<div class="card warn"><h2>No pude leer tus datos</h2><p>No se ha borrado nada. Guarda una copia y luego restaura un respaldo o empieza de cero.</p>
  <button class="btn" data-a="export">Guardar copia</button><button class="btn alt" data-a="import">Restaurar respaldo</button><button class="btn danger" data-a="wipe">Empezar de cero</button></div>`;
  if(!db.habits.length) return `<div class="card"><h2>Empieza con un solo hábito</h2><p>Algo tan pequeño que puedas hacerlo en tu peor día. El diagnóstico puede esperar.</p>
  <button class="btn" data-a="new">Crear mi primer hábito</button><button class="btn alt" data-a="tab" data-v="mapa">Primero quiero hacer el diagnóstico</button></div>`;
  if(!active().length) return `<div class="card">Todos tus hábitos están archivados.<button class="btn" data-a="tab" data-v="habitos">Ver y reactivar</button></div>`;
  const list = active().filter(h=>due(h,today())).sort((a,b)=>(a.time||'99').localeCompare(b.time||'99'));
  const done = list.filter(h=>h.log[today()]).length;
  const last = db.reviews[db.reviews.length-1];
  const since = last?last.date:active().map(h=>h.start).sort()[0];
  let top = '';
  if(newVersion) top+=`<div class="card"><b>Hay una versión nueva (${esc(newVersion)}).</b><p class="mute">Tus datos se conservan.</p><button class="btn" data-a="update">Actualizar</button></div>`;
  if(native && active().some(h=>h.remind) && !native.notificationsEnabled()) top+='<div class="card warn">Las notificaciones están apagadas: los recordatorios no sonarán.<button class="btn alt" data-a="notifSettings">Activarlas</button></div>';
  if(addDays(since,7)<=today()) top+='<div class="card">Revisión de 3 minutos: mira tu semana y ajusta una sola cosa.<button class="btn" data-a="tab" data-v="progreso">Hacer revisión</button></div>';
  else if(last&&last.next) top+=`<div class="card"><b>Tu ajuste de esta semana:</b> ${esc(last.next)}</div>`;
  return top + (list.length?`<p><b>${done} de ${list.length}</b> anotados hoy</p><div class="bar"><div style="width:${done*100/list.length}%"></div></div>`:'<div class="card">Hoy no tienes hábitos programados. Los verás el día que les toque.</div>')
   + list.map(todayCard).join('');
};

/* ---------- Hábitos y asistente ---------- */
VIEWS.habitos = () => `<button class="btn" data-a="new" style="margin:0 0 12px">Nuevo hábito</button>` +
  db.habits.map(h=>`<div class="card"><h3>${esc(h.name)} ${h.archived?'(archivado)':''}</h3><div class="mute">${h.kind==='romper'?'Romper':'Construir'}${h.identity?' · Quiero ser alguien que '+esc(h.identity):''}</div>
  <button class="link" data-a="edit" data-id="${h.id}">Editar</button><button class="link" data-a="archive" data-id="${h.id}">${h.archived?'Reactivar':'Archivar'}</button><button class="link" data-a="del" data-id="${h.id}">Borrar</button></div>`).join('');

const LAWS = {
  construir:[['l1','Hacerlo obvio','¿Qué señal vas a dejar a la vista?'],['l2','Hacerlo atractivo','¿Con qué gusto lo vas a juntar? ¿Quién a tu alrededor ya lo hace?'],['l3','Hacerlo fácil','¿Qué vas a dejar listo para quitarle pasos?'],['l4','Hacerlo satisfactorio','¿Cómo verás de inmediato que avanzaste?']],
  romper:[['l1','Hacerlo invisible','¿Qué señal vas a quitar de tu vista?'],['l2','Hacerlo poco atractivo','¿Qué ganas al no hacerlo?'],['l3','Hacerlo difícil','¿Qué obstáculo o compromiso vas a poner?'],['l4','Hacerlo insatisfactorio','¿Quién te acompaña y cómo celebrarás cada logro?']]
};
const field = (f,k,title,hint,ph) => `<label>${title}${hint?`<small>${hint}</small>`:''}<input data-f="${k}" value="${esc(f[k])}" placeholder="${ph||''}" maxlength="200"></label>`;
function formView(f){
  const r = f.kind==='romper';
  const cues = db.scorecard.filter(x=>x.mark!=='−').slice(0,6);
  return `<div class="card">${f.id?'':`<div class="chips">${['construir','romper'].map(k=>`<button class="chip ${f.kind===k?'on':''}" data-a="kind" data-v="${k}">${k==='construir'?'Construir uno bueno':'Romper uno malo'}</button>`).join('')}</div>`}
  ${field(f,'name',r?'¿Qué vas a dejar de hacer?':'¿Qué vas a hacer?','',r?'revisar el celular en la cama':'leer un libro')}
  ${field(f,'identity','Quiero ser alguien que…','','cuida su mente')}
  ${r?'':field(f,'two','Tu versión mínima (2 minutos)','Tan fácil que puedas hacerla en tu peor día.','leer una página')}
  ${r?'':field(f,'stack','¿Después de qué lo harás?','Algo que ya haces todos los días.','servir el café')}
  ${!r&&cues.length?`<div class="chips" style="margin-top:6px">${cues.map(x=>`<button class="chip" data-a="cue" data-v="${esc(x.text)}">${esc(x.text)}</button>`).join('')}</div>`:''}
  <label>¿A qué hora?<input type="time" data-f="time" value="${esc(f.time)}"></label>
  <label><input type="checkbox" data-f="remind" ${f.remind?'checked':''}>Avisarme a esa hora</label>
  ${field(f,'place','¿Dónde?','','la sala')}
  <label>Días</label><div class="chips">${['D','L','M','X','J','V','S'].map((d,i)=>`<button class="chip ${f.days.includes(i)?'on':''}" data-a="day" data-v="${i}">${d}</button>`).join('')}</div></div>
  <div class="card"><details data-k="more" ${f.more?'open':''}><summary>${r?'Obstáculos y apoyo':'Más ayudas para sostenerlo'}</summary>
  ${field(f,'reward','Recompensa inmediata','','mi café favorito')}
  ${r?'':field(f,'fun','¿Cómo hacerlo divertido?','','con música o en compañía')}
  ${LAWS[f.kind].map(l=>field(f,l[0],l[1],l[2])).join('')}</details></div>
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
  ${db.scorecard.map((x,i)=>`<div class="row" style="margin-bottom:6px"><button class="check ${x.mark==='+'?'on':''}" data-a="mark" data-v="${i}">${esc(x.mark)}</button><div class="grow">${esc(x.text)}<br><button class="link" data-a="${x.mark==='−'?'breakIt':'anchor'}" data-v="${i}">${x.mark==='−'?'Romper este':'Usar como señal'}</button></div><button class="link" data-a="delScore" data-v="${i}">quitar</button></div>`).join('')}
  <input id="score" data-draft="score" value="${esc(draft.score)}" placeholder="Ej: reviso el celular al despertar" maxlength="200"><button class="btn" data-a="addScore">Agregar</button></div>`
  + Object.entries(AUDITS).map(([k,[t,qs]])=>`<div class="card"><details data-k="${k}" ${route.open===k?'open':''}><summary>${t}</summary>${qs.map((q,i)=>`<label>${q}<textarea data-audit="${k}.${i}" maxlength="1000">${esc(db.audits[k+'.'+i])}</textarea></label>`).join('')}</details></div>`).join('');

/* ---------- Progreso y revisión ---------- */
function calendar(h){
  const t=today(), start=addDays(t,-34-((dow(addDays(t,-34))+6)%7));
  let out='';
  for(let d=start; d<=t; d=addDays(d,1)){
    const v=h.log[d], c=v===1?'d':v===2?'h':v===3?'m':'', m=v===1?' ✓':v===2?' ½':v===3?' ✗':'';
    out+= d<h.start ? `<i class="x">${+d.slice(8)}</i>` : `<i class="${c}" data-a="past" data-id="${h.id}" data-v="${d}">${+d.slice(8)}${m}</i>`;
  }
  return `<div class="grid">${['L','M','X','J','V','S','D'].map(x=>`<i class="e">${x}</i>`).join('')}${out}</div>`;
}
VIEWS.progreso = () => {
  const cards = active().map(h=>{
    const [q,n]=count(h,30), r=n?q*100/n:null, [w,wn]=count(h,7), age=Math.round((new Date(today())-new Date(h.start))/864e5), stop=h.kind==='romper';
    const triggers = Object.entries(h.notes).filter(([d])=>h.log[d]===3).map(x=>x[1]);
    return `<div class="card"><h3>${esc(h.name)}</h3>
    ${quiet(h)?'':`<div class="stats"><div><div class="big">${q}/${n}</div><span class="mute">últimos 30 días</span></div><div><div class="big">${streak(h)}</div><span class="mute">seguidos</span></div><div><div class="big">${best(h)}</div><span class="mute">mejor tramo</span></div></div>
    <p class="mute">Esta semana: ${w} de ${wn}.</p>`}
    ${calendar(h)}<p class="mute" style="margin-top:8px">${stop?'✓ lo evité · ✗ recaída':'✓ completo · ½ mínimo'} · en blanco: sin marcar. Toca un día para cambiarlo.</p>
    ${triggers.length?`<p class="mute">Disparadores anotados: ${esc(triggers.slice(-5).join(', '))}</p>`:''}
    ${r!==null&&age>=14&&age<60&&r>=50?'<p class="mute">Los resultados pueden tardar en notarse. Lo que repites se va acumulando.</p>':''}
    ${r!==null&&age>=7&&r<50?`<p class="tag">${stop?'Está costando, y eso da pistas. Cambia una sola cosa del momento en que aparece.':'Está costando. Prueba una versión más pequeña o cambia la señal.'}</p>`:''}
    ${r!==null&&age>=30&&r>=90&&!quiet(h)?'<p class="tag">Va muy bien. Mantenlo así o, si quieres, sube un poco el reto.</p>':''}
    <button class="link" data-a="edit" data-id="${h.id}">Ajustar este hábito</button></div>`;
  }).join('') || '<div class="card">Aún no hay hábitos.</div>';
  return cards + `<div class="card"><h2>Revisión semanal</h2>
  <label>¿Qué salió bien?<textarea id="r1" data-draft="r1" maxlength="1000">${esc(draft.r1)}</textarea></label><label>¿Qué no salió y por qué?<textarea id="r2" data-draft="r2" maxlength="1000">${esc(draft.r2)}</textarea></label><label>¿Qué única cosa voy a ajustar esta semana?<textarea id="r3" data-draft="r3" maxlength="1000">${esc(draft.r3)}</textarea></label>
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
 ['4. Satisfactorio / insatisfactorio','Date una recompensa inmediata, registra tu avance y, si un día no sale, vuelve en la siguiente oportunidad. Para lo malo, busca quién te acompañe.'],
 ['Que sea divertido','Si lo disfrutas, vuelves. Cambia el formato, conviértelo en juego o hazlo acompañado.'],
 ['La meseta','Al principio el esfuerzo no se ve. No abandones justo antes de que se acumule.'],
 ['Reto justo','La motivación se sostiene cuando la dificultad es un poco mayor que tu nivel. Ni trivial ni imposible.'],
 ['Revisar y adaptar','Un hábito automático puede estancarse. Revisa cada semana y ajusta cuando cambie tu vida.']
];
VIEWS.guia = () => GUIDE.map(g=>`<div class="card"><h3>${g[0]}</h3><p>${g[1]}</p></div>`).join('') + '<p class="mute">Resumen con palabras propias, inspirado en el método de James Clear. App no oficial. Para profundizar, lee sus libros.</p>';

/* ---------- Más ---------- */
const CONTRACT = [['habit','Me comprometo a'],['cost','Si me cuesta, voy a'],['partner','Mi persona de apoyo']];
VIEWS.mas = () => `<div class="card"><h2>Mi acuerdo de apoyo</h2>${CONTRACT.map(([k,t])=>`<label>${t}<input data-contract="${k}" value="${esc(db.contract[k])}" maxlength="300"></label>`).join('')}
  <button class="btn" data-a="shareContract">Compartir con mi persona de apoyo</button></div>
  <div class="card"><h2>Actualizaciones</h2><p class="mute">Versión instalada: ${native?esc(native.version()):'web'}. La app busca versiones nuevas al abrirse.</p>
  <button class="btn alt" data-a="checkUpdate">Buscar actualización</button>${newVersion?'<button class="btn" data-a="update">Actualizar a '+esc(newVersion)+'</button>':''}</div>
  <div class="card"><h2>Tus datos</h2><p class="mute">Todo queda en este teléfono. Guarda un respaldo de vez en cuando.</p>
  <button class="btn alt" data-a="export">Guardar respaldo</button><button class="btn alt" data-a="import">Restaurar respaldo</button><button class="btn danger" data-a="wipe">Borrar todo</button></div>`;

window.onUpdate = (name,error,manual) => {
  newVersion = name;
  if(manual && !name) alert(error||'Ya tienes la última versión.');
  if(!route.form && !/INPUT|TEXTAREA/.test(document.activeElement?.tagName||'')) render();
};

window.onImport = text => {
  let d=null; try{ d=clean(JSON.parse(text)); }catch(e){}
  if(!d){ alert('Ese archivo no es un respaldo válido.'); return; }
  if(confirm('¿Reemplazar los datos actuales por el respaldo?')){ db=d; broken=false; save(); askIfNeeded(); go('hoy'); }
};

/* ---------- eventos ---------- */
const newHabit = extra => ({kind:'construir',days:[0,1,2,3,4,5,6],remind:false,time:'',log:{},notes:{},start:today(),...extra});
const mark = (id,d,v) => { const h=find(id); if(v) h.log[d]=v; else { delete h.log[d]; delete h.notes[d]; } save(); };
const keep = fn => { const y=$('#view').scrollTop; fn(); render(); $('#view').scrollTop=y; };
const find = id => db.habits.find(h=>h.id===id);
const ACT = {
  tab:e=>{ if(leaveForm()) go(e.v); },
  new:()=>go('habitos',{form:newHabit()}),
  edit:e=>go('habitos',{form:structuredClone(find(e.id))}),
  cancel:()=>{ if(leaveForm()) go('habitos'); },
  kind:e=>{route.form.kind=e.v;route.dirty=true;render();},
  day:e=>{const d=route.form.days, n=+e.v; d.includes(n)?d.splice(d.indexOf(n),1):d.push(n); route.dirty=true; render();},
  saveHabit:()=>{
    const f=route.form; f.name=(f.name||'').trim();
    if(!f.name) return alert('Escribe qué vas a hacer.');
    if(!f.days.length) return alert('Elige al menos un día.');
    if(f.remind&&!f.time) return alert('Para avisarte necesito la hora.');
    if(f.kind!=='romper'){
      if(!(f.time||(f.stack||'').trim())) return alert('Elige cuándo lo harás: una hora o algo que ya haces.');
      if(!(f.two||'').trim()) return alert('Escribe cómo empezar en 2 minutos.');
    }
    const warn = !f.id && sensitive(f.name);
    if(warn) alert(warn);
    if(!f.id && active().length>=3 && !confirm('Ya tienes '+active().length+' hábitos activos. Empezar con pocos suele ser más fácil de sostener. ¿Agregar otro?')) return;
    if(f.kind==='romper'){ f.two=''; f.stack=''; f.fun=''; }
    delete f.more; delete f.askedRemind;
    if(f.id){
      const i=db.habits.findIndex(h=>h.id===f.id), old=db.habits[i], t=today();
      if([...old.days].sort().join()!==[...f.days].sort().join() && !(f.hist||[]).some(x=>x.until===t))
        f.hist=[...(f.hist||[]),{until:t,days:old.days}];
      db.habits[i]=f;
    } else db.habits.push({...f,id:uid(),start:today()});
    if(f.remind&&native) native.askNotifications();
    save();
    if(f.days.includes(dow(today()))) go('hoy');
    else { go('habitos'); alert('Guardado. Lo verás en Hoy el día que le toque.'); }
  },
  done:e=>keep(()=>mark(e.id,today(),1)),
  two:e=>keep(()=>mark(e.id,today(),2)),
  slip:e=>keep(()=>mark(e.id,today(),3)),
  undo:e=>keep(()=>mark(e.id,today(),0)),
  yday:e=>keep(()=>mark(e.id,addDays(today(),-1),1)),
  trigger:e=>keep(()=>{find(e.id).notes[today()]=e.v;save();}),
  // Al corregir: vacío → completo → mínimo (o recaída) → vacío
  past:e=>keep(()=>{const h=find(e.id), v=h.log[e.v]||0; mark(e.id,e.v,v===0?1:v===1?(h.kind==='romper'?3:2):0);}),
  cue:e=>{route.form.stack=e.v;route.dirty=true;keep(()=>{});},
  anchor:e=>go('habitos',{form:newHabit({stack:db.scorecard[+e.v].text})}),
  breakIt:e=>go('habitos',{form:newHabit({kind:'romper',name:db.scorecard[+e.v].text})}),
  notifSettings:()=>native.notificationSettings(),
  update:()=>native&&native.openUpdate(),
  checkUpdate:()=>native&&native.checkUpdate(true),
  archive:e=>{const h=find(e.id);h.archived=!h.archived;
    if(h.archived) h.archivedOn=today();
    else { const marked=Object.keys(h.log).sort().pop(); const from=h.archivedOn||(marked?addDays(marked,1):h.start); (h.pauses=h.pauses||[]).push([from,today()]); delete h.archivedOn; }
    save();render();},
  del:e=>{if(confirm('¿Borrar este hábito y su historial?')){db.habits=db.habits.filter(h=>h.id!==e.id);save();render();}},
  addScore:()=>{const v=$('#score').value.trim(); if(v){draft.score='';db.scorecard.push({text:v,mark:'='});save();render();}},
  mark:e=>{const x=db.scorecard[+e.v]; x.mark={'=':'+','+':'−','−':'='}[x.mark]||'=';save();render();},
  delScore:e=>{if(confirm('¿Quitar esta anotación?')){db.scorecard.splice(+e.v,1);save();render();}},
  review:()=>{const [good,bad,next]=['#r1','#r2','#r3'].map(s=>$(s).value.trim()); if(!(good||bad||next)) return alert('Escribe algo primero.'); db.reviews.push({date:today(),good,bad,next});draft={};save();render();},
  shareContract:()=>{const c=db.contract; const t=CONTRACT.map(([k,l])=>l+': '+(c[k]||'')).join('\n'); if(native) native.share(t); else alert(t);},
  export:()=>{ if(native) native.exportData(JSON.stringify(db)); },
  import:()=>{ if(native) native.importData(); },
  wipe:()=>{if(confirm('¿Borrar TODOS tus datos? No se puede deshacer.')){db=blank();broken=false;save();go('hoy');}}
};
document.addEventListener('click',ev=>{
  const b=ev.target.closest('[data-a]'); if(!b) return;
  // Si cambió el día con la app abierta, primero se actualiza la pantalla.
  if(!route.form && today()!==shownDay) return render();
  ACT[b.dataset.a]({...b.dataset});
});
document.addEventListener('input',ev=>{
  const t=ev.target, d=t.dataset;
  if(d.f&&route.form){
    const f=route.form; f[d.f]=t.type==='checkbox'?t.checked:t.value; route.dirty=true;
    // Al poner la hora se propone el aviso.
    if(d.f==='time'&&t.value&&!f.askedRemind){ f.remind=true; const c=$('[data-f=remind]'); if(c) c.checked=true; }
    if(d.f==='remind') f.askedRemind=true;
  }
  if(d.draft) draft[d.draft]=t.value;
  if(d.audit){db.audits[d.audit]=t.value;save();}
  if(d.contract){db.contract[d.contract]=t.value;save();}
});
document.addEventListener('toggle',ev=>{
  const k=ev.target.dataset.k;
  if(k==='more'){ if(route.form) route.form.more=ev.target.open; }
  else if(k&&ev.target.open) route.open=k;
},true);
const askIfNeeded = () => { if(native && active().some(h=>h.remind)) native.askNotifications(); };
setInterval(()=>{ if(!route.form && today()!==shownDay) render(); }, 30000);
askIfNeeded();
render();
if(native) native.checkUpdate(false);
