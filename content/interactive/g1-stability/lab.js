'use strict';
const by=id=>document.getElementById(id);
const sections=[...document.querySelectorAll('[data-ch]')];
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const trials=[
 null,
 ['Torque',['0.15','0.30','0.60'],'N·m'],
 ['Load',['0.5','1','2'],'kg'],
 ['Damping',['0.35','1.5','3.29','7'],''],
 ['Lever',['15','25','40'],'cm'],
 ['Stiffness',['25','80','300'],''],
 ['Friction',['0.3','0.5','0.8'],''],
 ['Push',['None','Forward','Backward'],'',['rest','front','back']],
 ['Duration',['60','200'],'ms',['short','long']],
 ['Bias',['−0.2','0','+0.2'],'m/s',['minus','rest','plus']],
 ['Ankle feedback',['Off','On'],'',['pd','fb']],
 ['Arm caps',['25/5','300'],'N·m'],
 ['Yield',['Off','On'],'',['300-0.7','soft']]
];
const metrics=[
 null,
 ['Angle|rad','Speed|rad/s','Torque|N·m','Table|N','Peak|N','Goal|rad','Length|m','Accel.|rad/s²'],
 ['Travel|cm','Floor|N','μN|N','Push|N','Lift|N'],
 ['Table|N','Feet|N','Pelvis|cm','Pitch|°','CoM|cm','CoP|cm','Push|N','Elbow|N·m','Speed|m/s','Estimate|m/s','Peak|N']
];
const picks=[null,[2,3,1,8],[1,3,2],[1,2,3],[4,7,3],[4,5,3,1],[1,2,3,4,5],[5,6,4,7],[4,3,7],[3,9,10],[4,3,2],[1,11,2,8,3,4],[1,11,2,99,8]];
const ui={play:by('play'),scrub:by('scrub'),scene:by('scene'),plot:by('plot'),trace:by('trace')};
let data,ch=0,run,other,index=0,time=0,playing=false,last=0,yaw=.41,angle='0.7',metric=1;
let choices=[0,1,1,0,1,1,1,1,1,2,1,1,1];
const key=i=>ch===11?(i?'300':'25')+'-'+angle:trials[ch][3]?.[i]??ch+'-'+i;
const label=i=>i===99?['Target','rad']:metrics[ch<=5?1:ch===6?2:3][i-1].split('|');
const fmt=(v,u)=>v==null?'—':v.toFixed(u==='N'?0:u==='rad'||u==='m/s'?3:2)+' '+u;
function toggle(v){
  playing=v;ui.play.textContent=v?'Pause':index===run.length-1?'Replay':'Play';
  last=performance.now();
}
function select(n,reset=true){
  if(!data)return;
  const changed=n!==ch;
  ch=n;
  const [name,values,unit]=trials[n],choice=choices[n];
  run=data[key(choice)];
  const alt=choice===0?1:0;
  other=data[key(alt)];
  by('lab').value=n;by('number').textContent=String(n).padStart(2,'0');
  sections.forEach((s,i)=>s.classList.toggle('active',i+1===n));
  const controls=by('conditions');
  if(changed){
    controls.innerHTML='<span class="micro">'+name+'</span>';
    values.forEach((v,i)=>{
      const b=document.createElement('button');b.textContent=v+(unit?' '+unit:'');
      b.onclick=()=>{choices[ch]=i;select(ch,false)};controls.append(b);
    });
    if(ch===11){
      let a=document.createElement('select');a.setAttribute('aria-label','Elbow target in radians');
      for(let v of ['0.48','0.7','1.0'])a.add(new Option(v+' rad',v));
      a.value=angle;a.onchange=()=>{angle=a.value;select(ch,false)};controls.append(a);
    }
    metric=picks[ch][0];
    ui.trace.innerHTML=picks[ch].map(i=>'<option value="'+i+'">'+label(i).join(' · ')+'</option>').join('');
    by('stats').innerHTML=picks[ch].slice(0,3).map(i=>'<div><span class="micro">'+label(i)[0]+'</span><output></output></div>').join('');
  }
  [...controls.querySelectorAll('button')].forEach((b,i)=>b.setAttribute('aria-pressed',i===choice));
  by('legend').textContent='– –  '+values[alt]+' '+unit;
  ui.trace.setAttribute('title','Dashed comparison · '+values[alt]+' '+unit);
  ui.scrub.max=run.length-1;
  if(reset){time=reduced.matches?run.at(-1)[0]*.6:0;toggle(!reduced.matches)}
  else time=Math.min(time,run.at(-1)[0]);
  seek(Math.min(run.length-1,Math.round(time/run[1][0])));
  if(!playing)toggle(false);
}
function seek(i){
  index=i;ui.scrub.value=i;
  by('time').textContent=run[i][0].toFixed(2)+' / '+run.at(-1)[0].toFixed(2)+' s';
  [...by('stats').querySelectorAll('output')].forEach((el,j)=>{const k=picks[ch][j];el.textContent=fmt(run[i][k],label(k)[1])});
  draw();
}
function manual(i){if(!run)return;time=run[i][0];seek(i);toggle(false)}
ui.scrub.oninput=()=>manual(+ui.scrub.value);
ui.play.onclick=()=>{if(!run)return;if(index===run.length-1)manual(0);toggle(!playing)};
by('reset').onclick=()=>{if(run){yaw=.41;manual(0)}};
ui.trace.onchange=()=>{metric=+ui.trace.value;draw()};
by('lab').onchange=e=>{const n=+e.target.value;select(n);go(sections[n-1])};
function go(s){history.replaceState(null,'','#'+s.id);s.scrollIntoView();if(innerWidth<=860&&innerHeight<=540)by('view').scrollIntoView()}
function track(){
  if(!data||innerWidth<=860&&innerHeight<=540)return;
  const line=innerWidth<=860?Math.max(312,innerHeight*.46)+110:innerHeight*.39;
  const n=sections.filter(s=>s.getBoundingClientRect().top<=line).length||11;
  if(n!==ch)select(n);
}
addEventListener('scroll',track,{passive:true});
function tick(now){
  if(playing&&run){
    time+=Math.min(100,now-last)*.001*Number(by('speed').value);
    const i=Math.min(run.length-1,Math.round(time/run[1][0]));
    if(i!==index)seek(i);
    if(i===run.length-1)toggle(false);
  }
  last=now;requestAnimationFrame(tick);
}
let drag=null;
ui.scene.onpointerdown=e=>{drag=e.clientX;ui.scene.setPointerCapture(e.pointerId)};
ui.scene.onpointermove=e=>{if(drag!=null){yaw+=(e.clientX-drag)*.012;drag=e.clientX;draw()}};
ui.scene.onlostpointercapture=()=>drag=null;
ui.scene.onkeydown=e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();yaw+=e.key==='ArrowLeft'?-.12:.12;draw()}};
ui.plot.onclick=e=>{if(!run)return;let t=Math.max(0,Math.min(1,(e.offsetX-34)/(ui.plot.clientWidth-40)))*Math.max(run.at(-1)[0],other.at(-1)[0]);manual(Math.min(run.length-1,Math.round(t/run[1][0])))};
function surface(el){
  const w=el.clientWidth,h=el.clientHeight,d=Math.min(2,devicePixelRatio||1);
  if(el.width!==Math.round(w*d)||el.height!==Math.round(h*d)){el.width=Math.round(w*d);el.height=Math.round(h*d)}
  const c=el.getContext('2d');c.setTransform(d,0,0,d,0,0);c.clearRect(0,0,w,h);
  function line(a,b,col,width=1,dash=[]){c.beginPath();c.setLineDash(dash);c.moveTo(...a);c.lineTo(...b);c.strokeStyle=col;c.lineWidth=width;c.stroke();c.setLineDash([])}
  function dot(a,r,col){c.beginPath();c.arc(...a,r,0,Math.PI*2);c.fillStyle=col;c.fill()}
  function words(t,a,col,align='center',sz=12){c.font='500 '+sz+'px "Geist Mono",monospace';c.fillStyle=col;c.textAlign=align;c.fillText(t,...a)}
  function arrow(a,b,col){let theta=Math.atan2(b[1]-a[1],b[0]-a[0]);line(a,b,col,2.5);for(let x of [-.55,.55])line(b,[b[0]-8*Math.cos(theta+x),b[1]-8*Math.sin(theta+x)],col,2.5)}
  return {w,h,c,line,dot,words,arrow};
}
function graph({acc,ink,muted,lineColor,red}){
  let {w,h,c,line,dot,words}=surface(ui.plot);
  let all=run.concat(other).map(r=>r[metric]).filter(Number.isFinite);
  let hi=Math.max(0,...all),lo=Math.min(0,...all);if(hi-lo<.001)hi=lo+1;
  let end=Math.max(run.at(-1)[0],other.at(-1)[0]);
  let x=t=>34+t/end*(w-40),y=v=>9+(hi-v)/(hi-lo)*(h-17);
  for(let v of [hi,lo]){line([34,y(v)],[w-6,y(v)],lineColor);words(Number(v.toPrecision(3)).toString(),[31,y(v)+3],muted,'right',10)}
  if(hi>0&&lo<0)line([34,y(0)],[w-6,y(0)],lineColor);
  for(let rows of [other,run]){
    c.beginPath();let init=false;
    for(let r of rows){if(r[metric]==null){init=false;continue}c[init?'lineTo':'moveTo'](x(r[0]),y(r[metric]));init=true}
    c.strokeStyle=rows===run?acc:muted;c.lineWidth=rows===run?2:1.2;c.setLineDash(rows===run?[]:[4,3]);c.stroke();
  }
  let r=run[index],a=x(r[0]);line([a,1],[a,h-1],ink);if(r[metric]!=null)dot([a,y(r[metric])],3.6,acc);
}
function draw(){
  if(!run)return;
  const dark=document.documentElement.dataset.theme==='dark'||(!document.documentElement.dataset.theme&&matchMedia('(prefers-color-scheme: dark)').matches);
  // Resolve light-dark tokens using the actual themed document.
  let ink=getComputedStyle(document.body).color,acc=getComputedStyle(by('number')).color,muted=getComputedStyle(by('legend')).color;
  const red=dark?'#ff9566':'#c74714',lineColor=dark?'#3b4147':'#d8dce2',shell=dark?'#c7d0dc':'#fdfefe',metal='#454f60',teal=dark?'#54d7cd':'#087f77';
  graph({ink,acc,muted,lineColor,red});
  const {w,h,c,line,dot,words,arrow}=surface(ui.scene),r=run[index],big=w>300&&h>205;
  c.lineCap='round';c.lineJoin='round';
  if(ch<=5){
    const L=r[7],k=Math.min(w*(ch===1?1.31:1.67),h*1.23),p=[w*(ch===1 ? .5 : .20),h*.43],end=q=>[p[0]+L*k*Math.cos(q),p[1]+L*k*Math.sin(q)],b=end(r[1]);
    const radius=k*.025;
    line([w*.06,p[1]],[w*.94,p[1]],muted,1,[3,5]);
    if(ch>=4){
      let y=p[1]+radius;line([w*.29,y+4],[w*.95,y+4],metal,8);
      for(let x=w*.31;x<w*.94;x+=10)line([x,y+9],[x-5,y+14],muted);
    }
    if([2,3,5].includes(ch)){const g=end(r[6]);line(p,g,acc,2,[4,5]);dot(g,4,acc);if(big)words('target',[g[0]+10,g[1]+5],acc,'left')}
    line(p,b,metal,k*.042);line(p,b,shell,k*.029);dot(p,k*.041,metal);dot(p,k*.025,shell);dot(p,k*.011,acc);dot(b,radius,acc);
    if(ch===2)arrow(b,[b[0],b[1]+.18*h],red);
    if(r[4]>1)arrow(b,[b[0],b[1]-Math.min(.32*h,h*(.08+r[4]*.003))],red);
    if(big){words(['','Torque pulse','Gravity compensation','Target 0.55 rad','Static load','Blocked reach'][ch],[w/2,h*.065],muted);words(ch===1?(r[0]<.3?'Motor on':'Coasting'):ch===2?(r[0]<.8?'PD only':'PD + gravity'):ch===3?'Kp = 30 N·m/rad':ch===4?'6 N·m at the pivot':'25 N·m motor limit',[w/2,h*.93],ink)}
    return;
  }
  if(ch===6){
    const x=w*(.23+r[1]*.014),y=h*.65,b=Math.min(w*.24,h*.44);
    line([w*.05,y],[w*.95,y],muted,2);c.fillStyle=metal;c.fillRect(x-b/2,y-.45*b,b,.45*b);
    words('10 kg',[x,y-.22*b+4],'white','center',big?15:10);
    if(r[4])arrow([x+b/2,y-.2*b],[x+b*.98,y-.2*b],acc);
    if(r[5])arrow([x,y-.45*b],[x,y-.45*b-h*.23],red);
    arrow([x,y+h*.22],[x,y+h*.22-r[2]*h*.0021],teal);
    if(big)words(r[5]?'60 N upward lift':r[4]?'24 N push':'No applied push',[w/2,h*.13],ink);
    return;
  }
  const k=Math.min(h/1.67,w/1.8),P=Array.from({length:17},(_,i)=>r.slice(12+3*i,15+3*i));
  const cs=Math.cos(yaw),sn=Math.sin(yaw);
  const project=([x,y,z])=>[w*.5+k*((x-.13)*cs-y*sn),h*.88-k*(z+.135*((x-.13)*sn+y*cs))];
  const p=P.map(project);
  for(let i=-4;i<=4;i++){
    let v=i*.2;
    line(project([v,-.52,0]),project([v,.52,0]),lineColor);
    line(project([-.65,v,0]),project([.84,v,0]),lineColor);
  }
  function poly(v,fill,edge){c.beginPath();for(let a of v)c.lineTo(...project(a));c.closePath();c.fillStyle=fill;c.fill();c.lineWidth=1;c.strokeStyle=edge;c.stroke()}
  if(ch>=11){
    for(let y of [-.37,.37])for(let x of [.24,.68])line(project([x,y,0]),project([x,y,.73]),lineColor,k*.023);
    poly([[.2,-.42,.74],[.72,-.42,.74],[.72,.42,.74],[.2,.42,.74]],dark?'#3a414a':'#d9e0e8',muted);
    line(project([.2,-.42,.72]),project([.72,-.42,.72]),muted,k*.037);
  }
  const part=(a,b,width,fill=shell)=>{line(p[a],p[b],metal,k*width+2);line(p[a],p[b],fill,k*width)};
  const hinge=(a,R)=>{dot(p[a],R*k,metal);dot(p[a],R*k*.62,shell);dot(p[a],R*k*.33,acc)};
  function side(far){
    let [knee,foot,toe,heel,sh,el,pad]=far?[10,11,12,13,14,15,16]:[1,2,3,4,7,8,9];
    part(0,knee,.092);part(knee,foot,.067);hinge(knee,.049);part(toe,heel,.032,metal);hinge(foot,.027);
    part(sh,el,.064);part(el,pad,.046);hinge(sh,.043);hinge(el,.037);dot(p[pad],.035*k,ch>=11?acc:metal);
    if(ch>=11&&r[1]>1){let [x,y]=p[pad];arrow([x,y],[x,y-k*(.05+.0011*r[1])],red)}
  }
  side(cs>=0);
  part(0,5,.15,metal);let a=p[5],b=p[6],mid=t=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
  line(mid(.07),mid(.59),metal,k*.205);line(mid(.1),mid(.57),shell,k*.19);line(mid(.67),mid(.94),metal,k*.06);
  line(mid(.91),b,metal,k*.147);line(mid(.92),b,'#232c39',k*.12);dot([b[0]+.045*k*cs,b[1]],k*.012,'#81b9ff');
  side(cs<0);
  if(ch<11){
    const z=project([r[5]/100,0,0]),cm=project([r[5]/100,0,.69]);
    line(cm,z,acc,1.5,[4,4]);dot(z,4,acc);
    if(r[6]!==null){let cp=project([r[6]/100,0,0]);dot(cp,4,red);arrow([cp[0],cp[1]+.085*k],cp,red)}
    if(r[7]){let t=mid(.46);arrow([t[0]-Math.sign(r[7])*k*.39,t[1]],t,red)}
  }
  if(big){
    words(ch>=11?'↑  Table reaction':'●  Pressure center',[12,23],red,'left');
    words(ch>=11?'●  Hand pads':'●  Mass projection',[12,44],acc,'left');
    words('Drag to orbit',[w-8,23],muted,'right');
    if(r[0]===run.at(-1)[0]&&r[0]<2.4)words('Posture limit reached',[w/2,h-4],red)
  }
}
new ResizeObserver(draw).observe(by('stage'));
new MutationObserver(draw).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
matchMedia('(prefers-color-scheme: dark)').addEventListener('change',draw);
async function init(){
  try{
    data=window.REPLAYS||await fetch('runs.json').then(r=>r.json());
    select(11);track();requestAnimationFrame(tick);
  }catch(err){by('time').textContent='Replay unavailable. Reload to retry.';console.error(err)}
}
init();

