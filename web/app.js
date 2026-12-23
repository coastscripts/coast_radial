(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const overlay = $('overlay'), pieces = $('pieces'), needle = $('needle');
  const native = typeof GetParentResourceName === 'function';
  const radians = Math.PI / 180;
  const point = (r, a) => [r * Math.sin(a*radians), -r * Math.cos(a*radians)];

  const escape = s => String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
  const icon = (glyph,size,x=0,y=0) => `<path class="fa" transform="translate(${x} ${y}) scale(${size/640}) translate(${-glyph[0]/2} ${-glyph[1]/2})" d="${glyph[2]}"/>`;
  function lookup(key) {
    const at=FA.indexOf('|'+key+':');
    if(at<0) return;
    const from=at+key.length+2, value=FA.slice(from,FA.indexOf('|',from));
    return value[0]==='='?lookup(value.slice(1)):value.split(',',2).concat(value.slice(value.indexOf(',',value.indexOf(',')+1)+1));
  }
  const aliases={bag:'bag-shopping'};
  function glyph(name) {
    const found=lookup(aliases[name]||String(name).trim().split(/\s+/).pop().replace(/^fa-/,''));
    if(!found) console.warn(`[coast_radial] unknown Font Awesome icon: ${name}`);
    return found||lookup('circle-question');
  }
  const BACK=glyph('reply'), MORE=glyph('ellipsis');
  const MAX=8;
  let text={}, busy=false;
  const say=(key,value)=>String(text[key]||'').replace('%s',()=>value);
  let cx=0, cy=0, dead=0;
  let viaKeys=false, openKey,root, entries, stack, active, rotation, step, session, opened=false;
  let hideTimer, lastScroll=0, lastPoint, center=true;
  function post(route, data={}) {
    if (!native) return Promise.resolve(window.demo?.(route,{session,...data}));
    return fetch(`https://${GetParentResourceName()}/${route}`, {
      method:'POST',headers:{'Content-Type':'application/json; charset=UTF-8'},
      body:JSON.stringify({session,...data})
    }).then(r=>r.json()).catch(()=>{});
  }

  function sector(degrees) {
    const half=degrees/2;
    const edge=r=>half-Math.asin(5.5/r)/radians;
    const p=(r,side=1)=>point(r,edge(r)*side);
    const outer=292, inner=123;
    const [x,y]=p(outer);
    const [u,v]=point(inner,edge(inner)-10);
    if(degrees>60){
      const crown=283, turn=edge(crown)-6, [cx,cy]=point(crown,turn), [tx,ty]=point(crown+7,edge(crown)-.6);
      return `M${-cx} ${cy}
        A${crown} ${crown} 0 0 1 ${cx} ${cy}
        Q${tx} ${ty} ${p(outer-35)}
        L${p(inner+21)}
        Q${p(inner-3)} ${u} ${v}
        A${inner} ${inner} 0 0 0 ${-u} ${v}
        Q${p(inner-3,-1)} ${p(inner+21,-1)}
        L${p(outer-35,-1)}
        Q${-tx} ${ty} ${-cx} ${cy}Z`;
    }
    const bend=degrees<60?(x/141.2)**2:1, top=degrees<60?y-28.4*bend:-283, crown=y-15*bend, lip=y-7*bend;
    return `M0 ${top}
      C${x*.47} ${top} ${x*.72} ${crown} ${x*.89} ${lip}
      Q${x+6} ${y+2} ${p(outer-35)}
      L${p(inner+21)}
      Q${p(inner-3)} ${u} ${v}
      A${inner} ${inner} 0 0 0 ${-u} ${v}
      Q${p(inner-3,-1)} ${p(inner+21,-1)}
      L${p(outer-35,-1)}
      Q${-x-6} ${y+2} ${-x*.89} ${lip}
      C${-x*.72} ${crown} ${-x*.47} ${top} 0 ${top} Z`;
  }
  const layer='M-32 -4 L-5 -18 Q0 -20 5 -18 L32 -4 Q39 0 32 4 L5 18 Q0 20 -5 18 L-32 4 Q-39 0 -32 -4Z';
  const mark=['#5f86b5','#94b6de','#e8f0fa'].map((fill,i)=>
    `<g transform="translate(0 ${-8-i*13})"><path class="layer" style="--pause:${i*48}ms" d="${layer}" fill="${fill}"/></g>`
  ).join('');
  function slice(item,i) {
    const angle=step*i, [x,y]=point(201,angle), [dx,dy]=point(11,angle);
    const [ix,iy]=point(-36,angle), [ox,oy]=point(21,angle);
    return `<g class="slice" role="menuitem" style="--x:${dx}px;--y:${dy}px;--ix:${ix}px;--iy:${iy}px;--ox:${ox}px;--oy:${oy}px">
      <g class="surface">
        <g transform="rotate(${angle})">
          <path class="face" d="${sector(step)}"/>
          <g clip-path="url(#cut-${entries.length})">
            <circle class="wash" r="400" fill="url(#glow)"/>
          </g>
          <path class="rim" d="${sector(step)}"/>
        </g>
        <g class="slot" transform="translate(${x} ${y})"></g>
      </g>
    </g>`;
  }
  function wrap(text,limit) {
    if(text.length<=limit||!text.includes(' ')) return [text];
    let best=[text], size=text.length;
    for(let i=text.indexOf(' ');i>0;i=text.indexOf(' ',i+1)){
      const longest=Math.max(i,text.length-i-1);
      if(longest<size){size=longest;best=[text.slice(0,i),text.slice(i+1)]}
    }
    return best;
  }
  function label(item) {
    const lines=wrap(item.label,entries.length>6?9:12);
    const longest=Math.max(...lines.map(l=>l.length),1), two=lines.length>1;
    const size=Math.min(two?18:20.5,(entries.length>6?178:226)/longest);
    return `<g transform="translate(0 ${two?-24:-16})"><g class="glyph">${icon(item.glyph,entries.length>6?43:48)}</g></g>
      ${lines.map((line,i)=>`<text y="${two?22+i*19:33}" font-size="${size}">${escape(line)}</text>`).join('')}`;
  }
  function replaceContent(slot, markup, animate) {
    slot.querySelector('.departing')?.remove();
    const previous=slot.querySelector('.content');
    if(previous && animate && previous.getAnimations().length===0) {
      previous.setAttribute('class','departing');
      previous.setAttribute('aria-hidden','true');
      previous.addEventListener('animationend',()=>previous.remove(),{once:true});
    } else previous?.remove();
    slot.insertAdjacentHTML('beforeend',`<g class="content">${markup}</g>`);
  }
  const peek=$('peek');
  let previewing=null;
  function preview(item) {
    if(!opened || stack.length || !item?.items){
      if(previewing!==null) {
        previewing=null;
        $('dial').classList.remove('unfolded');
      }
      return;
    }
    if(item.id===previewing)return;
    const list=item.items;
    if(!list.length)return preview(null);
    const already=previewing!==null;
    previewing=item.id;
    const shown=list.slice(0,3);
    const slides=shown.map((action,i)=>{
      const pos=i-(shown.length-1)/2;
      const front=pos===0;
      const fill=front?'#dfe9f5':pos<0?'#4a6485':'#56728f';
      return {front,art:`<g class="card" style="--dx:${pos*43}px;--dy:${Math.abs(pos)*8}px;--rot:${pos*16}deg">
        <rect x="-24" y="-27" width="48" height="54" rx="12" fill="${fill}"/>
        <g class="sample" color="${front?'#33506f':'#eef4fb'}">${icon(action.glyph,30)}</g>
        </g>`};
    }).sort((a,b)=>Number(a.front)-Number(b.front));
    peek.innerHTML=`<g transform="translate(0 -22)">${slides.map(i=>i.art).join('')}</g>
      <text y="41" font-size="21">${escape(say('options',list.length))}</text>`;
    peek.classList.toggle('changing',already);
    $('dial').classList.add('unfolded');
  }
  function select(index, instant=false) {
    if(!entries.length || (!instant && active===index)) return;
    pieces.children[active]?.classList.remove('active');
    active=index;
    pieces.children[index].classList.add('active');
    const diff=((index*step-rotation)%360+540)%360-180;
    rotation=instant?index*step:rotation+diff;
    if(instant) needle.style.transition='none';
    needle.style.transform=`rotate(${rotation}deg)`;
    if(instant) requestAnimationFrame(()=>requestAnimationFrame(()=>needle.style.transition=''));
  }
  function render(reverse=false, start=null, first=false) {
    const wasPreviewing=previewing!==null;
    preview(null);
    const parent=stack.at(-1);
    const oldCount=entries?.length, origin=first?0:active??0;
    entries=parent?.items||root;
    step=360/Math.max(2,entries.length);
    const rebuild=first||oldCount!==entries.length;
    const refresh=!reverse&&start!==null;
    const focus=reverse && start!==null?start:origin;
    pieces.removeAttribute('class');
    const outgoing=$('retiring');
    outgoing.replaceChildren();
    if(rebuild) {
      if(!first){
        outgoing.append(...pieces.children);
        outgoing.onanimationend=e=>{
          if(e.target===outgoing)outgoing.replaceChildren();
        };
      }
      const clipId='cut-'+entries.length;
      if(!$(clipId))$('dial').querySelector('defs').insertAdjacentHTML('beforeend',
        `<clipPath id="${clipId}"><path d="${sector(step)}"/></clipPath>`);

      pieces.innerHTML=entries.map(slice).join('');
    }
    const title=parent?.label||text.title;
    const centerArt=parent?icon(BACK,47,0,-22):mark;
    if(!refresh)replaceContent($('hub'),`${centerArt}
      <text y="38" font-size="${Math.min(26,290/title.length)}">${escape(title)}</text>`,!first&&!wasPreviewing);
    entries.forEach((item,i)=>{
      const el=pieces.children[i], distance=Math.abs(i-focus)%entries.length;
      el.style.setProperty('--lag',(rebuild?i*17:Math.min(distance,entries.length-distance)*28)+'ms');
      el.setAttribute('aria-label',item.label);
      replaceContent(el.querySelector('.slot'),label(item),!rebuild&&!refresh);
    });
    pieces.getBoundingClientRect();
    pieces.setAttribute('class',refresh?'refresh':first?'arrive':rebuild?'reshape':reverse?'reverse':'forward');
    let index=Math.min(start??0,entries.length-1);
    if(start===null && lastPoint && !center) index=pointerIndex(...lastPoint)??index;
    if(rebuild)active=-1;
    if(index!==active||first)select(index,first);
  }
  function page(items) {
    if(items.length<=MAX)return items;
    const rest=items.slice(MAX-1);
    return [...items.slice(0,MAX-1),{id:'~'+rest[0].id,label:text.more,glyph:MORE,items:page(rest)}];
  }
  function prepare(items) {
    return page((Array.isArray(items)?items:[]).map(source=>{
      const item={id:source.id,label:source.label,glyph:glyph(source.icon),keep:source.keep};
      if(source.items)item.items=prepare(source.items);
      return item;
    }).filter(item=>!item.items||item.items.length));
  }
  function setMenu(data) {
    text=data.text||{};
    document.documentElement.lang=data.language||'tr';
    root=prepare(data.menu);
    openKey=data.key||'F3';
    if(/^[a-z]$/i.test(openKey))openKey='Key'+openKey.toUpperCase();
    else if(/^\d$/.test(openKey))openKey='Digit'+openKey;
    document.fonts.load("660 16px 'Manrope Variable'",'aış');
  }
  function measure() {
    cx=innerWidth/2; cy=innerHeight/2;
    dead=$('wheel').offsetWidth*120/640;
  }
  function open(data) {
    clearTimeout(hideTimer);
    session=data.session;
    busy=false;
    stack=[]; viaKeys=false; opened=true; center=true; lastPoint=null;
    if(!root?.length)return close();
    overlay.hidden=false; overlay.classList.remove('exit');
    measure();
    render(false,null,true);
  }
  overlay.addEventListener('animationend',e=>{
    if(e.target===overlay && e.animationName==='leave' && !opened){
      clearTimeout(hideTimer);
      overlay.hidden=true;
    }
  });
  function close(send=true) {
    if(!opened)return;
    opened=false;
    preview(null);
    overlay.classList.add('exit');
    hideTimer=setTimeout(()=>overlay.hidden=true,650);
    if(send)post('close');
  }
  function back() {
    if(!stack.length)return close();
    const prev=stack.pop();
    render(true,Math.max(0,(stack.at(-1)?.items||root).indexOf(prev)));
  }
  function activate(item=entries[active]) {
    if(!item)return;
    if(item.items){
      stack.push(item); render();
    }else if(item.keep) {
      keepOpen(item);
    }else{
      close(false);post('choose',{id:item.id});
    }
  }
  async function keepOpen(item) {
    if(busy)return;
    busy=true;
    const ticket=session, slot=pieces.children[active];
    await post('choose',{id:item.id});
    if(ticket!==session)return;
    busy=false;
    slot?.querySelector('.content:not(.departing)')
      ?.animate([{transform:'scale(.9)'},{transform:'none'}],{duration:260,easing:'cubic-bezier(.22,.7,.24,1)'});
  }
  function pointerIndex(x,y) {
    const dx=x-cx, dy=y-cy;
    center=dx*dx+dy*dy<dead*dead;
    if(center)return;
    const a=(Math.atan2(dx,-dy)/radians+360)%360;
    const i=Math.round(a/step)%Math.round(360/step);
    if(i<entries.length)return i;
    center=true;
  }
  function pointAt(e){
    const i=pointerIndex(e.clientX,e.clientY);
    if(i!==undefined)select(i);
    preview(entries[i]);
  }
  addEventListener('pointermove',e=>{
    if(!opened || (lastPoint && lastPoint[0]===e.clientX && lastPoint[1]===e.clientY))return;
    viaKeys=false; lastPoint=[e.clientX,e.clientY];pointAt(e);
  });
  addEventListener('contextmenu',e=>e.preventDefault());
  addEventListener('pointerdown',e=>{
    if(!opened)return;
    e.preventDefault();
    lastPoint=[e.clientX,e.clientY];
    if(e.button===2)return back();
    if(e.button!==0)return;
    if(!viaKeys) pointAt(e);
    else {center=false;lastPoint=null}
    center?back():activate();
  });
  function move(n){
    viaKeys=true;lastPoint=null;
    select((active+n+entries.length)%entries.length);
    preview(entries[active]);
  }
  addEventListener('wheel',e=>{
    if(!opened||performance.now()-lastScroll<80||!e.deltaY)return;
    lastScroll=performance.now();move(Math.sign(e.deltaY));
  });
  addEventListener('keydown',e=>{
    if(opened&&e.code===openKey){e.preventDefault();if(!e.repeat)close();return}
    if(!opened)return;
    e.preventDefault();
    if(e.repeat)return;
    viaKeys=true; lastPoint=null;
    switch(e.code){
      case 'Escape': return close();
      case 'Backspace':return back();
      case 'ArrowRight':case 'ArrowDown':return move(1);
      case 'ArrowLeft':case 'ArrowUp':return move(-1);
      case 'Enter':case 'Space':return activate();
    }
    const i=Number(e.key)-1;
    if(entries[i]){lastPoint=null;activate(entries[i])}
  });
  addEventListener('message',({data})=>{
    if(!data)return;
    if(data.type==='menu')setMenu(data);
    if(data.type==='open')open(data);
    if(data.type==='close'&&data.session===session)close(false);
  });
  addEventListener('resize',()=>{if(opened)measure()});
  post('ready');
})();
