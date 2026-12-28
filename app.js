'use strict';

const schedule = [
  { time: 9*3600, person: 1, lead: 7.0, dial: [67.8,50.5,54.9,58.4], cream: [228,201,168] },
  { time: 10*3600, person: 2, lead: 18, dial: [70.0,50.7,54.0,53.8], cream: [244,217,183] },
  { time: 11*3600+30*60, person: 3, lead: 6.0, dial: [71.6,51.9,50.4,54.5], cream: [229,213,189] },
  { time: 13*3600, person: 4, lead: 4.8, dial: [66.0,50.8,56.2,58.8], cream: [222,201,174] },
  { time: 14*3600, person: 5, lead: 5.6, dial: [68.3,53.3,56.0,59.1], cream: [224,200,173] },
];
const acts=[
  {name:'Открытие цирка',symbol:'✦',ink:'#942528',accent:'#6b331e',meta:'#411018'},
  {name:'Клоунада',symbol:'●',ink:'#174f8e',accent:'#403370',meta:'#132b64'},
  {name:'Иллюзионист',symbol:'✧',ink:'#70358b',accent:'#452c69',meta:'#27133f'},
  {name:'Цирковой силач',symbol:'◆',ink:'#205e46',accent:'#503725',meta:'#173b31'},
  {name:'Гранд-финал',symbol:'✷',ink:'#a05b19',accent:'#233960',meta:'#171c37'}
];
const day = 86400, breakDuration = 600;
const stateAt = t => {
  const local = ((t % day) + day) % day;
  let index = schedule.findIndex(slot => local < slot.time + breakDuration);
  const tomorrow = index < 0;
  if (tomorrow) index=0;
  const slot=schedule[index], start=slot.time+(tomorrow?day:0), active=local>=start;
  const left=start+(active?breakDuration:0)-local;
  return {index,slot,local,start,active,left,tomorrow,phase:active?'break':left<=slot.lead?'animation':'waiting'};
};
// Preview the real-time lead-in, show the first four seconds of the break,
// then skip to its last two seconds and let the next artist enter.
const DEMO_BREAK_START=4,DEMO_BREAK_END=2,DEMO_NEXT=7,DEMO_LEAD_IN=1.5;
function demoAt(index,elapsed){
  const slot=schedule[index],since=elapsed-slot.lead-DEMO_LEAD_IN;
  if(since<DEMO_BREAK_START)return {time:slot.time+since,part:'number'};
  const endPreview=since-DEMO_BREAK_START;
  if(endPreview<DEMO_BREAK_END)return {time:slot.time+breakDuration-DEMO_BREAK_END+endPreview,part:'ending'};
  const nextPreview=endPreview-DEMO_BREAK_END;
  if(nextPreview<DEMO_NEXT)return {time:slot.time+breakDuration+nextPreview,part:'next'};
  return null;
}
function shouldHandover(previousIndex,previousPhase,state){
  if(previousIndex<0||previousPhase!=='break'||state.phase!=='waiting')return false;
  const previous=schedule[previousIndex];
  const after=state.local-(previous.time+breakDuration);
  return state.index===(previousIndex+1)%schedule.length&&after>=0&&after<=3;
}
const pad=n=>String(n).padStart(2,'0');
const formatTime=n=>pad(Math.floor(n/3600)%24)+':'+pad(Math.floor(n/60)%60);
const formatClock=n=>formatTime(n)+':'+pad(Math.floor(n)%60);
const remaining=n=>{
  n=Math.max(0,Math.ceil(n));
  const h=Math.floor(n/3600),m=Math.floor(n/60)%60,s=n%60;
  return (h>0?pad(h)+':':'')+pad(m)+':'+pad(s);
};
function clockAngles(t){
  const local=((t%day)+day)%day;
  return {hour:local/120%360,minute:local/10%360,second:local*6%360};
}
if(typeof module!=='undefined')module.exports={schedule,stateAt,demoAt,shouldHandover,remaining,formatTime,formatClock,clockAngles,day,breakDuration};

if(typeof document!=='undefined'){
  const $=id=>document.getElementById(id);
  const stage=$('stage'),set=$('set'),scene=$('scene'),poster=$('poster'),clock=$('clock'),curtain=$('changeCurtain');
  const actualTime=$('actualTime'),detail=$('detail'),phaseLabel=$('phase'),countdown=$('countdown'),title=$('breakTitle');
  const dateLabel=$('date'),zoneLabel=$('clockZone'),fullscreen=$('fullscreen'),leaveDemo=$('leaveDemo'),demoBanner=$('demoBanner'),errorLabel=$('videoError');
  const zone={timeZone:'Europe/Moscow'},dateFmt=new Intl.DateTimeFormat('ru-RU',{...zone,weekday:'long',day:'numeric',month:'long'}),timeFmt=new Intl.DateTimeFormat('ru-RU',{...zone,hourCycle:'h23',hour:'2-digit',minute:'2-digit',second:'2-digit'});

  // The rendered dial is live. A sampled luminance/chroma mask keeps the hands
  // and numerals behind the performer's arm wherever it crosses the ivory face.
  const canvas=$('clockCanvas'),ctx=canvas.getContext('2d');
  const dialLayer=document.createElement('canvas'),dialCtx=dialLayer.getContext('2d');
  const sample=document.createElement('canvas'),mask=document.createElement('canvas');
  const sampleSize=208;sample.width=sample.height=mask.width=mask.height=sampleSize;
  const sampleCtx=sample.getContext('2d',{willReadFrequently:true}),maskCtx=mask.getContext('2d');
  const maskPixels=maskCtx.createImageData(sampleSize,sampleSize);
  maskPixels.data.fill(255);
  let dialCache='',maskCache='',maskValid=false,sampledColors=null;
  function fitDial(c,slot,size){
    const [x,y,w,h]=slot.dial;
    c.translate(x/100*size,y/100*size);c.scale(w/200*size/100,h/200*size/100);
  }
  function paintDial(slot,size){
    const key=slot.person+'-'+size;
    if(dialCache===key)return;
    dialCache=key;dialLayer.width=dialLayer.height=size;
    const c=dialCtx;c.save();fitDial(c,slot,size);
    for(let i=0;i<60;i++){
      const a=i*Math.PI/30,major=i%5===0,inner=major?87:91.5,outer=96;
      c.beginPath();c.moveTo(Math.sin(a)*inner,-Math.cos(a)*inner);c.lineTo(Math.sin(a)*outer,-Math.cos(a)*outer);
      c.strokeStyle=major?acts[slot.person-1].ink:acts[slot.person-1].accent;c.lineWidth=major?1.8:0.85;c.lineCap='round';c.stroke();
    }
    for(let i=1;i<=12;i++){
      const a=i*Math.PI/6,cardinal=i%3===0;
      c.fillStyle=cardinal?acts[slot.person-1].ink:acts[slot.person-1].accent;c.font='bold '+(cardinal?18.2:16.5)+'px Georgia, serif';
      c.textAlign='center';c.textBaseline='middle';c.fillText(String(i),Math.sin(a)*77,-Math.cos(a)*77+1);
    }
    c.restore();
  }
  function paintHand(c,angle,length,width){
    c.save();c.rotate(angle*Math.PI/180);
    const g=c.createLinearGradient(-width/2,0,width/2,0);
    g.addColorStop(0,'#2c1810');g.addColorStop(.45,'#69432b');g.addColorStop(1,'#29140d');
    c.fillStyle=g;c.beginPath();c.moveTo(0,-length);c.lineTo(width*.35,-length*.77);c.lineTo(width*.5,-length*.64);
    c.lineTo(width*.18,1);c.lineTo(0,4);c.lineTo(-width*.18,1);c.lineTo(-width*.5,-length*.64);c.lineTo(-width*.35,-length*.77);c.closePath();c.fill();
    c.restore();
  }
  function updateMask(slot){
    const motionVisible=stage.classList.contains('playing')&&lastMotionFrame>=0;
    const source=motionVisible?scene:poster;
    const ready=motionVisible||poster.complete&&poster.naturalWidth>0;
    if(!ready){maskValid=false;return}
    const key=slot.person+'-'+(motionVisible?'frame-'+lastMotionFrame:'poster-'+poster.currentSrc);
    if(maskCache===key&&maskValid)return;
    try{
      sampleCtx.drawImage(source,0,0,sampleSize,sampleSize);
      const data=sampleCtx.getImageData(0,0,sampleSize,sampleSize).data,alpha=maskPixels.data;
      sampledColors=data;
      const [r0,g0,b0]=slot.cream;
      for(let i=0;i<data.length;i+=4){
        const dr=(data[i]-r0)*.75,dg=data[i+1]-g0,db=(data[i+2]-b0)*.85;
        const distance=Math.sqrt(dr*dr+dg*dg+db*db);
        const t=Math.max(0,Math.min(1,(34-distance)/15));
        alpha[i+3]=Math.round(255*t*t*(3-2*t));
      }
      maskCtx.putImageData(maskPixels,0,0);
      maskCache=key;maskValid=true;
    }catch{maskValid=false}
  }
  function drawClock(slot,angles){
    const size=Math.round(clock.clientWidth*Math.min(2,window.devicePixelRatio||1));
    if(size<1)return;
    if(canvas.width!==size||canvas.height!==size){canvas.width=canvas.height=size;}
    paintDial(slot,size);updateMask(slot);ctx.clearRect(0,0,size,size);
    if(!maskValid)return;
    ctx.drawImage(dialLayer,0,0);ctx.save();fitDial(ctx,slot,size);
    paintHand(ctx,angles.hour,54,10);paintHand(ctx,angles.minute,85,7.5);
    ctx.save();ctx.rotate(angles.second*Math.PI/180);
    ctx.strokeStyle='#ac2433';ctx.lineWidth=1.6;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(0,19);ctx.lineTo(0,-101);ctx.stroke();ctx.lineWidth=3.0;ctx.beginPath();ctx.moveTo(0,13);ctx.lineTo(0,19);ctx.stroke();ctx.restore();
    const axle=ctx.createRadialGradient(-1.5,-1.7,.3,0,0,4.7);axle.addColorStop(0,'#ffe0a2');axle.addColorStop(.65,'#bf914c');axle.addColorStop(1,'#7c5424');
    ctx.fillStyle=axle;ctx.strokeStyle='#755325';ctx.lineWidth=.8;ctx.beginPath();ctx.arc(0,0,4.5,0,2*Math.PI);ctx.fill();ctx.stroke();ctx.restore();
    ctx.save();ctx.globalCompositeOperation='destination-in';ctx.drawImage(mask,0,0,size,size);ctx.restore();
    // During the corrected numbers, the working end of the second hand slides
    // over the brass rim up to the performer's grip. Keep the angular position
    // tied to real time; stop the tip at the first non-dial/non-brass pixel.
    if(slot.person!==2&&stage.dataset.mode==='animation'&&sampledColors){
      const theta=angles.second*Math.PI/180;
      const [x,y,w,h]=slot.dial,ux=Math.sin(theta),uy=-Math.cos(theta);
      let end=90;
      for(let radius=90;radius<=112;radius+=.5){
        const px=Math.round((x/100+w/200*radius/100*ux)*sampleSize);
        const py=Math.round((y/100+h/200*radius/100*uy)*sampleSize);
        if(px<0||py<0||px>=sampleSize||py>=sampleSize)break;
        const i=(py*sampleSize+px)*4;
        const r=sampledColors[i],g=sampledColors[i+1],b=sampledColors[i+2];
        if(r<88||g<28||r-g>1.25*(g-b)+12)break;
        end=radius;
      }
      if(end>95){
        ctx.save();fitDial(ctx,slot,size);ctx.rotate(theta);
        ctx.strokeStyle='#ac2433';ctx.lineWidth=1.6;ctx.lineCap='round';
        ctx.beginPath();ctx.moveTo(0,-90);ctx.lineTo(0,-end);ctx.stroke();ctx.restore();
      }
    }
  }
  $('schedule').innerHTML=schedule.map((slot,i)=>'<button class="slot" data-index="'+i+'" title="Показать номер '+formatTime(slot.time)+'" aria-label="Посмотреть сцену перекура в '+formatTime(slot.time)+'"><span class="slot-copy"><strong>'+formatTime(slot.time)+'</strong><span class="slot-name">'+acts[i].name+'</span></span><span class="slot-mark" aria-hidden="true">'+acts[i].symbol+'</span></button>').join('');
  const slots=[...$('schedule').children];
  let demo=null,handover=null,lastIndex=-1,lastPhase='',lastPoster='',lastMotionFrame=-1,lastSecond='',lastDate='',lastEpochSecond=-1,realBase=0;
  const base=(person,type)=>'circus/person-'+person+'-'+type;

  function showPoster(path){
    if(lastPoster!==path){poster.src=path;lastPoster=path}
  }
  const themeImages=acts.map((_,i)=>{const img=new Image();img.src='themes/arena-'+(i+1)+'.webp';return img});
  const ambient=$('ambient');
  ambient.innerHTML=Array.from({length:26},(_,i)=>'<i style="--x:'+((i*37+7)%100)+'%;--y:'+((i*53+11)%100)+'%;--delay:'+((i%8)*-.8)+'s;--turn:'+((i*67)%360)+'deg;--sz:'+(5+i%5*2)+'px"></i>').join('');
  function applyTheme(index){
    const act=acts[index];
    document.body.dataset.theme=String(index+1);
    $('actName').textContent=act.name;
    document.querySelectorAll('.act-symbol').forEach(el=>el.textContent=act.symbol);
    document.querySelector('meta[name="theme-color"]').content=act.meta;
  }
  function prepareScene(index){
    if(lastIndex===index)return;
    lastIndex=index;lastMotionFrame=-1;
    applyTheme(index);
    const slot=schedule[index];
    stage.classList.remove('playing');errorLabel.hidden=true;
    prepareFrames(index);
    showPoster(base(slot.person,'first.webp'));
    maskCache='';maskValid=false;
  }
  // The next still is already cached, so the curtains never open on a blank
  // image. At a break boundary the countdown changes at once, while the
  // outgoing performer stays visible until the curtain completely closes.
  const preloadedPosters=schedule.flatMap(slot=>['first','last'].map(type=>{
    const img=new Image();img.src=base(slot.person,type)+'.webp';return img;
  }));
  const reduceMotion=window.matchMedia('(prefers-reduced-motion: reduce)');
  const CLOSE_MS=650,HOLD_MS=180,OPEN_MS=800;
  const ease=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t)};
  function curtainCover(amount){
    const shift=(1-amount)*102;
    curtain.style.setProperty('--shift-left',-shift+'%');
    curtain.style.setProperty('--shift-right',shift+'%');
  }
  function cancelHandover(){
    handover=null;document.body.classList.remove('handover');curtainCover(0);
  }
  function updateHandover(state){
    if(reduceMotion.matches){if(handover)cancelHandover();return false}
    const now=performance.now();
    if(handover&&(handover.to!==state.index||state.phase!=='waiting'))cancelHandover();
    if(!handover&&shouldHandover(lastIndex,lastPhase,state)){
      handover={to:state.index,started:now,openedAt:null};
      curtainCover(0);document.body.classList.add('handover');
    }
    if(!handover)return false;
    const elapsed=now-handover.started;
    if(elapsed<CLOSE_MS){
      curtainCover(ease(elapsed/CLOSE_MS));
      return true; // Keep the outgoing scene until the curtain is closed.
    }
    if(lastIndex!==state.index){
      curtainCover(1);
      prepareScene(state.index);
    }
    if(handover.openedAt===null){
      curtainCover(1);
      const ready=poster.complete&&poster.naturalWidth>0&&themeImages[state.index].complete;
      if(elapsed>=CLOSE_MS+HOLD_MS&&(ready||elapsed>=CLOSE_MS+1400))handover.openedAt=now;
    }
    if(handover.openedAt!==null){
      const opening=(now-handover.openedAt)/OPEN_MS;
      if(opening>=1)cancelHandover();
      else curtainCover(1-ease(opening));
    }
    return false;
  }
  // Render the predecoded image strips against the same wall clock used by
  // the hands. No MP4 autoplay, media buffering, repeated video seeks, or
  // asynchronous video playback clock can freeze or drift independently.
  const FRAMES_PER_SECOND=24,FRAMES_PER_STRIP=24,COLUMNS=6,TILE=312;
  const motionCtx=scene.getContext('2d',{alpha:false});
  let frameSet=null;
  function prepareFrames(index){
    if(frameSet?.index===index)return frameSet;
    const slot=schedule[index],count=Math.round(slot.lead*FRAMES_PER_SECOND);
    const set={index,count,strips:[],loaded:0,failed:0};
    frameSet=set;lastMotionFrame=-1;
    const strips=Math.ceil(count/FRAMES_PER_STRIP);
    for(let i=0;i<strips;i++){
      const img=new Image();
      const entry={img,ready:false,failed:false};
      set.strips.push(entry);
      const url='circus/frames/'+slot.person+'/'+pad(i)+'.webp';
      let attempted=false;
      img.onload=()=>{if(!entry.ready){entry.ready=true;set.loaded++}};
      img.onerror=()=>{if(!attempted){attempted=true;img.src=url+'?retry=1'}else{entry.failed=true;set.failed++}};
      img.src=url;
    }
    return set;
  }
  function stopMotion(){
    stage.classList.remove('playing');lastMotionFrame=-1;delete scene.dataset.frame;maskCache='';errorLabel.hidden=true;
  }
  function syncMotion(t,index){
    const set=prepareFrames(index);
    const f=Math.max(0,Math.min(set.count-1,Math.floor(t*FRAMES_PER_SECOND)));
    if(lastMotionFrame===f&&stage.classList.contains('playing'))return;
    const stripIndex=Math.floor(f/FRAMES_PER_STRIP),entry=set.strips[stripIndex];
    if(!entry?.ready){
      errorLabel.hidden=!entry?.failed;
      return;
    }
    const tile=f%FRAMES_PER_STRIP;
    motionCtx.drawImage(entry.img,(tile%COLUMNS)*TILE,Math.floor(tile/COLUMNS)*TILE,TILE,TILE,0,0,TILE,TILE);
    lastMotionFrame=f;scene.dataset.frame=String(f);scene.dataset.total=String(set.count);stage.classList.add('playing');errorLabel.hidden=true;
    // Decode the following strip early without holding a second video player.
    const next=set.strips[stripIndex+1];
    if(next?.ready&&!next.decoding){next.decoding=true;next.img.decode?.().catch(()=>{})}
  }

  function reset(){
    demo=null;lastPhase='';cancelHandover();stopMotion();demoBanner.hidden=true;leaveDemo.hidden=true;zoneLabel.textContent='МСК';
    render();
  }
  function startDemo(index){
    demo={index,started:null,requested:performance.now()};
    lastPhase='';cancelHandover();stopMotion();
    demoBanner.hidden=false;leaveDemo.hidden=false;zoneLabel.textContent='ДЕМО';
    $('demoTime').textContent='· '+formatTime(schedule[index].time);
    render();
  }
  slots.forEach((slot,i)=>slot.onclick=()=>startDemo(i));
  leaveDemo.onclick=reset;
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&demo)reset()});
  if(document.fullscreenEnabled){fullscreen.onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{}}}
  else fullscreen.hidden=true;

  function render(){
    const now=new Date(), epochSecond=Math.floor(now.getTime()/1000);
    if(epochSecond!==lastEpochSecond){
      const parts=timeFmt.format(now).split(':').map(Number);
      realBase=parts[0]*3600+parts[1]*60+parts[2];lastEpochSecond=epochSecond;
      const d=dateFmt.format(now);if(d!==lastDate){dateLabel.textContent=d;lastDate=d}
    }
    const real=realBase+now.getMilliseconds()/1000;
    let virtual=real;
    if(demo){
      if(demo.started===null){
        const frames=prepareFrames(demo.index);
        if(frames.loaded+frames.failed===frames.strips.length||performance.now()-demo.requested>12000)
          demo.started=performance.now();
      }
      const elapsed=demo.started===null?0:(performance.now()-demo.started)/1000,preview=demoAt(demo.index,elapsed);
      if(!preview){reset();return}
      virtual=preview.time;
      const label=demo.started===null?'· загрузка анимации':preview.part==='ending'?'· конец перекура':preview.part==='next'?'· следующий артист':'· '+formatTime(schedule[demo.index].time);
      if($('demoTime').textContent!==label)$('demoTime').textContent=label;
    }

    const state=stateAt(virtual),{index,slot,active,phase,left,local,start,tomorrow}=state;
    const timeText=formatClock(local);
    if(lastSecond!==timeText){
      actualTime.textContent=timeText;clock.setAttribute('aria-label','Аналоговые часы '+timeText+(demo?' демонстрация':' МСК'));lastSecond=timeText;
    }
    const angles=clockAngles(local);
    const closing=updateHandover(state);
    if(stage.dataset.mode!==phase)stage.dataset.mode=phase;
    if(!closing){
      prepareScene(index);
      if(phase==='waiting'){
        if(lastPhase!=='waiting')stopMotion();
        showPoster(base(slot.person,'first.webp'));
      }else if(phase==='animation'){
        showPoster(base(slot.person,'first.webp'));
        syncMotion(slot.lead-left,index);
      }else{
        if(lastPhase!=='break')stopMotion();
        showPoster(base(slot.person,'last.webp'));
      }
    }
    title.hidden=!active;phaseLabel.hidden=active;
    const phaseText=handover?'Смена артиста':'До перекура';
    if(phaseLabel.textContent!==phaseText)phaseLabel.textContent=phaseText;
    const countText=remaining(left),detailText=active?'До '+formatTime(start+breakDuration):(tomorrow?'Завтра в ':'В ')+formatTime(start);
    if(countdown.textContent!==countText){countdown.textContent=countText;countdown.classList.toggle('long',countText.length>5)}
    if(detail.textContent!==detailText)detail.textContent=detailText;
    if(lastPhase!==phase)document.title=active?'ВРЕМЯ ПЕРЕКУРА!':'Цирк перекуров';
    slots.forEach((el,i)=>{
      let c='slot';
      if(i===index)c+=active?' live':' next';
      else if(local>=schedule[i].time+breakDuration)c+=' past';
      if(demo&&i===index)c+=' demo';
      if(el.className!==c)el.className=c;
    });
    lastPhase=phase;
    drawClock(closing?schedule[lastIndex]:slot,angles);
  }
  let lastPaint=-Infinity;
  function loop(now){if(now-lastPaint>=24){render();lastPaint=now}requestAnimationFrame(loop)}
  requestAnimationFrame(loop);
  document.addEventListener('visibilitychange',render);
  window.addEventListener('pageshow',render);
}
