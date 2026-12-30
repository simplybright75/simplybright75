import { esc } from './render.js';
export const TYPES={source:['Source','#8fa3b8'],agent:['AI agent','#e5484d'],process:['Process','#c9a46a'],store:['Data store','#7fb0a0'],app:['Application','#a99bd0'],output:['Outcome','#eae6e0']};
export const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
let dgSeq=0;
export function ranks(nodes,edges){
  const r={};nodes.forEach(n=>r[n.id]=0);
  const fwd=edges.filter(e=>!e.back&&r[e.from]!==undefined&&r[e.to]!==undefined&&e.from!==e.to);
  for(let i=0;i<nodes.length;i++){let ch=false;fwd.forEach(e=>{if(r[e.to]<r[e.from]+1&&r[e.from]+1<nodes.length){r[e.to]=r[e.from]+1;ch=true}});if(!ch)break}
  return r;
}
function wrapTxt(s,max){const w=String(s).split(' '),o=[''];w.forEach(x=>{const c=o[o.length-1];if(!c)o[o.length-1]=x;else if((c+' '+x).length<=max)o[o.length-1]=c+' '+x;else o.push(x)});if(o.length>2){o.length=2;o[1]+='…'}return o.map(l=>l.length>max+2?l.slice(0,max)+'…':l)}
const pulse=(uid,i,rank)=>{const t=(rank*.45+(i%3)*.12).toFixed(2);return `<circle r="3" class="pulse" opacity="0"><animateMotion dur="2.4s" begin="${t}s" repeatCount="indefinite"><mpath href="#${uid}e${i}"/></animateMotion><set attributeName="opacity" to="1" begin="${t}s"/></circle>`};
export function link(a,b,W,H){const dx=b.x-a.x,dy=b.y-a.y;let x1,y1,x2,y2,d;
  if(Math.abs(dx)/W>Math.abs(dy)/H){x1=a.x+(dx>0?W:0);y1=a.y+H/2;x2=b.x+(dx>0?0:W);y2=b.y+H/2;const m=(x1+x2)/2;d=`M${x1} ${y1} C${m} ${y1} ${m} ${y2} ${x2} ${y2}`}
  else{x1=a.x+W/2;y1=a.y+(dy>0?H:0);x2=b.x+W/2;y2=b.y+(dy>0?0:H);const m=(y1+y2)/2;d=`M${x1} ${y1} C${x1} ${m} ${x2} ${m} ${x2} ${y2}`}
  return{d,lx:(x1+x2)/2,ly:(y1+y2)/2-6}}
export function autoPos(nodes,edges){const t=document.createElement('div');t.innerHTML=drawSVG(nodes,edges,true,null).svg;[...t.querySelectorAll('.node')].forEach(g=>{const m=g.getAttribute('transform').match(/translate\(([-\d.]+) ([-\d.]+)\)/),n=nodes.find(n=>n.id===g.dataset.node);n.x=Math.round(+m[1]/10)*10;n.y=Math.round(+m[2]/10)*10})}
export function drawSVG(nodes,edges,vertical,sel,free){
  const uid='d'+(++dgSeq),W=136,H=58,gx=vertical?14:46,gy=vertical?38:20;
  const r=ranks(nodes,edges),cols=[];
  nodes.forEach(n=>(cols[r[n.id]]=cols[r[n.id]]||[]).push(n));
  const C=cols.filter(Boolean),mx=Math.max(1,...C.map(c=>c.length));
  const pad=26;
  const vw=vertical?mx*W+(mx-1)*gx+pad*2:C.length*W+(C.length-1)*gx+pad*2;
  const vh=vertical?C.length*H+(C.length-1)*gy+pad*2:mx*H+(mx-1)*gy+pad*2+24;
  const pos={};let box=null;
  if(free){nodes.forEach(n=>pos[n.id]={x:n.x||0,y:n.y||0});const xs=nodes.map(n=>n.x||0),ys=nodes.map(n=>n.y||0);box=[Math.min(...xs)-pad,Math.min(...ys)-pad,Math.max(...xs)-Math.min(...xs)+W+pad*2,Math.max(...ys)-Math.min(...ys)+H+pad*2+24]}
  else
  C.forEach((c,i)=>c.forEach((n,j)=>{
    if(vertical){const tot=c.length*W+(c.length-1)*gx;pos[n.id]={x:(vw-tot)/2+j*(W+gx),y:pad+i*(H+gy)}}
    else{const tot=c.length*H+(c.length-1)*gy;pos[n.id]={x:pad+i*(W+gx),y:(vh-24-tot)/2+j*(H+gy)}}
  }));
  let es='',ps='';
  edges.forEach((e,i)=>{
    const a=pos[e.from],b=pos[e.to];if(!a||!b)return;
    let d,lx,ly;
    if(free){const L=link(a,b,W,H);d=L.d;lx=L.lx;ly=L.ly;const hot=sel&&(e.from===sel||e.to===sel);es+=`<path id="${uid}e${i}" d="${d}" class="edge${e.back?' back':''}${hot?' hot':''}"${e.direction==='none'?'':` marker-end="url(#${uid}a)"`}${e.direction==='both'?` marker-start="url(#${uid}a)"`:''}/>`;if(e.label)es+=`<text class="elab" x="${lx}" y="${ly}" text-anchor="middle">${esc(e.label)}</text>`;if(!reduced())ps+=pulse(uid,i,r[e.from]);return}
    const back=e.back||(vertical?b.y<=a.y:b.x<=a.x);
    if(vertical){
      if(back){const x=vw-8;d=`M${a.x+W} ${a.y+H/2} C${x+6} ${a.y+H/2} ${x+6} ${b.y+H/2} ${b.x+W} ${b.y+H/2}`;lx=x-10;ly=(a.y+b.y+H)/2}
      else{const x1=a.x+W/2,y1=a.y+H,x2=b.x+W/2,y2=b.y,m=(y1+y2)/2;d=`M${x1} ${y1} C${x1} ${m} ${x2} ${m} ${x2} ${y2}`;lx=(x1+x2)/2+6;ly=m+3}
    }else{
      if(back){const y=vh-8;d=`M${a.x+W/2} ${a.y+H} C${a.x+W/2} ${y+8} ${b.x+W/2} ${y+8} ${b.x+W/2} ${b.y+H}`;lx=(a.x+b.x+W)/2;ly=y-6}
      else{const x1=a.x+W,y1=a.y+H/2,x2=b.x,y2=b.y+H/2,m=(x1+x2)/2;d=`M${x1} ${y1} C${m} ${y1} ${m} ${y2} ${x2} ${y2}`;lx=m;ly=(y1+y2)/2-7}
    }
    const hot=sel&&(e.from===sel||e.to===sel);
    es+=`<path id="${uid}e${i}" d="${d}" class="edge${back?' back':''}${hot?' hot':''}" marker-end="url(#${uid}a)"/>`;
    if(e.label)es+=`<text class="elab" x="${lx}" y="${ly}" text-anchor="${vertical?(back?'end':'start'):'middle'}">${esc(e.label)}</text>`;
    if(!reduced())ps+=pulse(uid,i,r[e.from]);
  });
  let ns='';
  nodes.forEach(n=>{const p=pos[n.id],t=TYPES[n.type]||TYPES.process,l=wrapTxt(n.label,18);
    const rx=n.type==='store'?18:n.type==='source'?4:n.type==='output'?29:10;
    ns+=`<g class="node t-${n.type}${sel===n.id?' sel':''}" data-node="${esc(n.id)}" tabindex="0" role="button" aria-label="${esc(n.label)}, ${t[0]}. Inspect component" transform="translate(${p.x} ${p.y})"><rect width="${W}" height="${H}" rx="${rx}" style="--c:${t[1]}"/><circle cx="14" cy="14" r="3.5" fill="${t[1]}"/><text class="ntype" x="23" y="17" fill="${t[1]}">${t[0]}</text>${l.map((s,i)=>`<text class="nlab" x="14" y="${l.length>1?34+i*14:41}">${esc(s)}</text>`).join('')}</g>`});
  const vb=box||[0,0,vw,vh];
  return {w:vb[2],svg:`<svg class="dg" viewBox="${vb.join(' ')}" style="max-width:${vb[2]*1.1}px" aria-label="System architecture diagram"><defs><marker id="${uid}a" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 0L8 4L0 8z" fill="#77747a"/></marker></defs>${es}${ps}${ns}</svg>`};
}
/* mount an interactive diagram */
export function Diagram(el,nodes,edges,opt={}){
  let sel=opt.sel!==undefined?opt.sel:(opt.inspect?(nodes[0]||{}).id:null),paused=false,vert=null;
  el.innerHTML=`<div class="dgwrap">${opt.controls===false?'':`<div class="dgbar"><div class="legend">${[...new Set(nodes.map(n=>n.type))].map(t=>`<span><i style="background:${(TYPES[t]||TYPES.process)[1]}"></i>${(TYPES[t]||TYPES.process)[0]}</span>`).join('')}</div><div class="dgbtns">${reduced()?'<span class="muted sm">Motion reduced by your settings</span>':'<button class="btn sm" data-d="pause">Pause</button><button class="btn sm" data-d="replay">Replay</button>'}</div></div>`}<div class="dgstage"></div>${opt.inspect?'<div class="inspect" aria-live="polite"></div>':''}</div>`;
  const stage=el.querySelector('.dgstage');
  function info(){const box=el.querySelector('.inspect');if(!box)return;const n=nodes.find(x=>x.id===sel);if(!n){box.innerHTML='<p class="muted">Select a component to see what it does.</p>';return}
    const nm=id=>(nodes.find(x=>x.id===id)||{}).label,i=edges.filter(e=>e.to===sel).map(e=>nm(e.from)).filter(Boolean),o=edges.filter(e=>e.from===sel).map(e=>nm(e.to)).filter(Boolean);
    box.innerHTML=`<div><span class="tag" style="color:${(TYPES[n.type]||TYPES.process)[1]}">${(TYPES[n.type]||TYPES.process)[0]}</span><h3>${esc(n.label)}</h3><p>${esc(n.desc)}</p></div><dl><dt>Receives from</dt><dd>${esc(i.join(', ')||'Starting point')}</dd><dt>Sends to</dt><dd>${esc(o.join(', ')||'End point')}</dd></dl>`}
  function paint(){
    const cw=stage.clientWidth||el.clientWidth||360;
    let v=!!opt.vertical||opt.flow==='down';
    let free=opt.flow==='custom'&&nodes.every(n=>n.x!==undefined);
        if(!free&&!v&&opt.flow!=='across'){const depth=Math.max(0,...Object.values(ranks(nodes,edges)))+1;v=cw<(depth*182)*.86}el.firstElementChild.classList.toggle("side",v&&!free&&!!opt.inspect&&(el.clientWidth||cw)>=640);
    vert=v;const d=drawSVG(nodes,edges,v,sel,free);stage.innerHTML=d.svg;
    if(opt.flow==='across'||free){stage.style.overflowX='auto';stage.firstChild.style.minWidth=Math.min(d.w,d.w*.75)+'px'}
    if(paused)stage.firstChild.pauseAnimations();
  }
  function choose(id){sel=id;stage.querySelectorAll('.node').forEach(g=>g.classList.toggle('sel',g.dataset.node===id));
    stage.querySelectorAll('.edge').forEach(p=>p.classList.remove('hot'));
    let i=0;edges.forEach((e,k)=>{if(e.from===id||e.to===id){const p=stage.querySelector(`path[id$="e${k}"]`);p&&p.classList.add('hot')}});info()}
  stage.onclick=ev=>{const g=ev.target.closest('.node');if(g){choose(g.dataset.node);opt.onPick&&opt.onPick(nodes.find(n=>n.id===sel))}};
  stage.onkeydown=ev=>{if((ev.key==='Enter'||ev.key===' ')&&ev.target.closest('.node')){ev.preventDefault();stage.onclick(ev)}};
  el.querySelectorAll('[data-d]').forEach(b=>b.onclick=()=>{const s=stage.firstChild;
    if(b.dataset.d==='pause'){paused=!paused;paused?s.pauseAnimations():s.unpauseAnimations();b.textContent=paused?'Play':'Pause'}
    else{paused=false;paint();el.querySelector('[data-d="pause"]').textContent='Pause'}});
  paint();info();
  if(window.ResizeObserver){let last=stage.clientWidth;const ro=new ResizeObserver(()=>{if(!el.isConnected){ro.disconnect();return}if(Math.abs(stage.clientWidth-last)>40){last=stage.clientWidth;paint()}});ro.observe(stage)}
}
