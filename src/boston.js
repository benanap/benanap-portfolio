import * as THREE from 'three';
import { STOPS, PAGE_SPACING, LAND_Y, WATER_Y, centerX, pageY, clampProgress } from './journey.js';
import { loadContent } from './content.js';
import { checkPdf } from './panels.js';

const HALF = 20;
// Five shades of river blue, one per section, with a sharp seam between them.
// Paper map palette (same values as the CSS variables in styles.css).
const P = {
  paper: '#FBFAF6', cream: '#F4EFE4', sand: '#E8DCC0', stone: '#DDD5C2',
  navy: '#23324A', navySide: '#2F4566', slate: '#5B6678', ink2: '#3E4A5E',
  water: '#3F6E9E', waterDeep: '#2F5A85', waterLine: '#8FB0CF', waterTick: '#A9C3DB',
  sage: '#8FB27A', red: '#CC0000', redDark: '#A30000',
};
const PAPER = P.paper;
// The riverside trail runs 2.2-3.2 units beyond the river's edge; buildings
// and name plates keep at least a unit clear of it.
const TRAIL = HALF + 2.7;
const TRAIL_CLEAR = HALF + 4.2;
const SKY = '#DCE6EA';
const v = (x,y,z) => new THREE.Vector3(x,y,z);
const canv = (width,height) => Object.assign(document.createElement('canvas'),{width,height});

// ---------------------------------------------------------------- page curl
// Optional effect: everything ahead of the camera's focus point (smaller z)
// bends upward like a page lifting off a table, in the vertex shader only.
// Switched off (uBendK = 0) so the map lies flat; set it to about .03 to
// bring the curl back. Clicks are only reliable while it is 0.
const bend = { uBendZ: { value: 0 }, uBendStart: { value: 23 }, uBendK: { value: 0 } };
const BEND_GLSL = `uniform float uBendZ, uBendStart, uBendK;
vec4 bendWorld(vec4 w) { float d = (uBendZ - uBendStart) - w.z; if (d > 0.) w.y += d * d * uBendK; return w; }
`;
function bendable(material) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, bend);
    shader.vertexShader = BEND_GLSL + shader.vertexShader.replace('#include <project_vertex>',
      'vec4 mvPosition = viewMatrix * bendWorld(modelMatrix * vec4(transformed, 1.0));\ngl_Position = projectionMatrix * mvPosition;');
  };
  return material;
}
const basic = (color, extra = {}) => bendable(new THREE.MeshBasicMaterial({ color, ...extra }));

function texture(canvas, anisotropy) {
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = anisotropy;
  return map;
}

function lines(parent, points, color) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
  parent.add(new THREE.LineSegments(geometry,bendable(new THREE.LineBasicMaterial({color}))));
}

function addLine(points, a, b) { points.push(...a,...b); }

function frameAt(scene, u,z, lift=0) {
  const frame = new THREE.Group();
  frame.position.set(centerX(z)+u,pageY(z)+lift,z);
  scene.add(frame);
  return frame;
}

// Satellite-style land: parkland along the banks with a riverside path,
// then city blocks and streets. The river is cut out of the land so the
// water sits below the banks.
function land(scene) {
  const geo = new THREE.PlaneGeometry(900, 900, 24, 450);
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, LAND_Y, PAGE_SPACING * 2);
  const ground = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    uniforms: { ...bend, uHalf: { value: HALF }, uHaze: { value: new THREE.Color(SKY) } },
    vertexShader: `uniform float uBendZ, uBendStart, uBendK; varying vec3 wp;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.);
        wp = w.xyz;
        float d = (uBendZ - uBendStart) - w.z;
        if (d > 0.) w.y += d * d * uBendK;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: `uniform float uHalf; uniform vec3 uHaze; varying vec3 wp;
      float cx(float z) { return 3.6 * sin(z / 39.) + 2. * sin(z / 67.); }
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
      }
      void main() {
        float d = abs(wp.x - cx(wp.z)) - uHalf;   // distance from the river's edge
        if (d < 0.) discard;
        float n = noise(wp.xz * .35) * .6 + noise(wp.xz * 1.7) * .4;
        vec3 grass = mix(vec3(.53, .68, .45), vec3(.62, .75, .53), n);
        grass = mix(grass, vec3(.43, .59, .38), smoothstep(.6, .74, noise(wp.xz * .8 + 7.)));  // tree canopy
        vec3 col = grass;
        col = mix(vec3(.79, .76, .69), col, smoothstep(.3, .65, d));                          // stone embankment
        col = mix(col, vec3(.91, .86, .75), smoothstep(.22, 0., abs(d - 2.7) - .5));         // riverside path
        vec2 g = wp.xz / vec2(9., 7.);
        vec2 f = abs(fract(g) - .5);
        float street = step(.43, max(f.x, f.y));
        vec3 block = mix(vec3(.87, .84, .76), vec3(.92, .90, .84), noise(floor(g) * 3.1));
        block = mix(block, grass * .95, step(.72, noise(floor(g) * 1.7 + 3.)));              // pocket parks
        block = mix(block, vec3(.79, .76, .69), street);
        col = mix(col, block, smoothstep(5.5, 7.5, d));
        col = mix(col, uHaze, smoothstep(110., 300., length(wp - cameraPosition)));
        gl_FragColor = vec4(col, 1.);
      }`,
  }));
  scene.add(ground);
}

// The river: one strip per section, flat, with ruler ticks along both edges.
function river(scene) {
  const rules=[], marks=[], last=STOPS.length-1;
  for(let i=0;i<STOPS.length;i++){
    const top = STOPS[i].z-PAGE_SPACING/2-(i===0?300:0);   // runs on into the distance past the harbor
    const bottom = STOPS[i].z+PAGE_SPACING/2+(i===last?45:0);
    const segs=Math.ceil((bottom-top)/1.1), W=HALF+.45;
    const positions=[], indices=[];
    for(let j=0;j<=segs;j++){
      const z=THREE.MathUtils.lerp(top,bottom,j/segs), x=centerX(z);
      positions.push(x-W,WATER_Y,z,x+W,WATER_Y,z);
      if(j){ const k=2*j; indices.push(k-2,k,k-1,k-1,k,k+1); }
    }
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3)); geo.setIndex(indices);
    scene.add(new THREE.Mesh(geo,basic(P.water,{side:THREE.DoubleSide})));
    for(let z=Math.ceil(top);z<bottom;z++){
      const x=centerX(z), y=WATER_Y+.03;
      for(const side of [-1,1]){
        const length=z%5===0?.85:.22;
        addLine(marks,[x+side*(HALF-.35),y,z],[x+side*(HALF-.35-length),y,z]);
      }
    }
    if(i<last){ const z=bottom; addLine(rules,[centerX(z)-HALF,WATER_Y+.04,z],[centerX(z)+HALF,WATER_Y+.04,z]); }
  }
  lines(scene,rules,P.waterLine); lines(scene,marks,P.waterTick);
}

// Trace the actual system-font glyphs into contours, retaining counters (B, a,
// etc.). The title has real top and side faces when the camera flies past it.
function simplify(points, tolerance) {
  if(points.length<=3) return points;
  const keep=new Set([0,points.length-1]), pending=[[0,points.length-1]];
  while(pending.length){
    const [a,b]=pending.pop(), from=points[a], to=points[b];
    const dx=to.x-from.x, dy=to.y-from.y, norm=dx*dx+dy*dy;
    let farthest=-1, best=tolerance*tolerance;
    for(let i=a+1;i<b;i++){
      const p=points[i], t=norm?THREE.MathUtils.clamp(((p.x-from.x)*dx+(p.y-from.y)*dy)/norm,0,1):0;
      const d=(p.x-from.x-t*dx)**2+(p.y-from.y-t*dy)**2;
      if(d>best){best=d;farthest=i;}
    }
    if(farthest!==-1){keep.add(farthest);pending.push([a,farthest],[farthest,b]);}
  }
  return [...keep].sort((a,b)=>a-b).map(k=>points[k]);
}

function glyphShapes(label) {
  const canvas=canv(2,96), pen=canvas.getContext('2d',{willReadFrequently:true});
  const font='bold 68px Arial, sans-serif';
  pen.font=font;
  canvas.width=Math.ceil(pen.measureText(label).width)+8;
  pen.font=font; pen.fillText(label,4,72);
  const w=canvas.width, h=canvas.height, rgba=pen.getImageData(0,0,w,h).data;
  const filled=(x,y)=>x>=0&&x<w&&y>=0&&y<h&&rgba[(y*w+x)*4+3]>128;
  const edges=new Map(), stride=w+1;
  function edge(a,b){if(!edges.has(a)) edges.set(a,[]); edges.get(a).push(b);}
  for(let y=0;y<h;y++) for(let x=0;x<w;x++) if(filled(x,y)){
    const a=y*stride+x, b=a+1, c=b+stride, d=a+stride;
    if(!filled(x,y-1)) edge(a,b);
    if(!filled(x+1,y)) edge(b,c);
    if(!filled(x,y+1)) edge(c,d);
    if(!filled(x-1,y)) edge(d,a);
  }
  const contours=[];
  while(edges.size){
    const start=edges.keys().next().value, loop=[];
    let at=start;
    do {
      loop.push(new THREE.Vector2(at%stride,-Math.floor(at/stride)));
      const next=edges.get(at);
      if(!next) break;
      const dest=next.pop(); if(!next.length) edges.delete(at); at=dest;
    } while(at!==start);
    if(loop.length>4) contours.push(simplify([...loop,loop[0]],.78).slice(0,-1));
  }
  const outers=contours.filter(c=>THREE.ShapeUtils.isClockWise(c)).map(c=>({c,shape:new THREE.Shape(c)}));
  function inside(p,c) {
    let yes=false;
    for(let i=0,j=c.length-1;i<c.length;j=i++){
      const a=c[i], b=c[j];
      if((a.y>p.y)!==(b.y>p.y) && p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x) yes=!yes;
    }
    return yes;
  }
  for(const hole of contours.filter(c=>!THREE.ShapeUtils.isClockWise(c))){
    outers.find(({c})=>inside(hole[0],c))?.shape.holes.push(new THREE.Path(hole));
  }
  return outers.map(o=>o.shape);
}

function title(scene,label,z) {
  const shapes=glyphShapes(label);
  if(!shapes.length) return;
  const geo=new THREE.ExtrudeGeometry(shapes,{depth:9,bevelEnabled:false,curveSegments:1});
  geo.computeBoundingBox();
  const bounds=geo.boundingBox, size=bounds.getSize(v(0,0,0));
  geo.translate(-bounds.min.x,-bounds.min.y,0);
  const scale=Math.min(34/size.x,4.5/size.y);
  const materials=[basic(P.paper),basic(P.navySide)];
  const mesh=new THREE.Mesh(geo,materials);
  mesh.scale.setScalar(scale);
  // Letters lie on the page reading towards -Z, letter tops towards -X.
  mesh.rotation.set(-Math.PI/2,0,Math.PI/2,'XYZ');
  mesh.position.set(0,0,scale*size.x/2);
  const frame=frameAt(scene,-14.65,z,.79);
  frame.add(mesh);
  // World z where each prefix of the label ends (same font as glyphShapes).
  const pen=canv(2,2).getContext('2d');pen.font='bold 68px Arial, sans-serif';
  const zAt=c=>z+scale*size.x/2-scale*(c-bounds.min.x);
  const cuts=[...label].map((_,i)=>zAt(4+pen.measureText(label.slice(0,i)).width)).concat(zAt(4+pen.measureText(label).width));
  return {label,materials,cuts,x:frame.position.x,y:frame.position.y,height:scale*size.y,depth:9*scale,length:scale*size.x,z};
}

function wordWrap(ctx,text,x,y,width,lineHeight,limit=8){
  const words=String(text||'').split(/\s+/).filter(Boolean);
  let row='', count=0;
  for(let i=0;i<words.length;i++){
    const test=row?row+' '+words[i]:words[i];
    if(row&&ctx.measureText(test).width>width){
      if(count===limit-1){ctx.fillText(row+'…',x,y,width);return y+lineHeight;}
      ctx.fillText(row,x,y); count++; y+=lineHeight; row=words[i];
    } else row=test;
  }
  if(row) ctx.fillText(row,x,y,width);
  return row?y+lineHeight:y;
}

function paintDiagram(ctx,kind,w,h,accent){
  ctx.save(); ctx.fillStyle=P.navy;ctx.fillRect(0,0,w,h);
  ctx.strokeStyle='#34496b';ctx.lineWidth=1;
  ctx.beginPath();
  for(let x=0;x<w;x+=w/14){ctx.moveTo(x,0);ctx.lineTo(x,h);}
  for(let y=0;y<h;y+=w/14){ctx.moveTo(0,y);ctx.lineTo(w,y);}
  ctx.stroke();
  ctx.translate(w*.5,h*.5); const s=Math.min(w,h);ctx.scale(s,s);
  const ring=(x,y,r)=>{ctx.beginPath();ctx.arc(x,y,r,0,2*Math.PI);ctx.stroke();};
  const line=(x,y,xx,yy)=>{ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(xx,yy);ctx.stroke();};
  ctx.strokeStyle=accent;ctx.fillStyle=accent;ctx.lineWidth=.008;
  if(kind==='d-jay'){
    for(const x of [-.32,.32]){
      ctx.fillStyle=P.navySide;ctx.beginPath();ctx.arc(x,0,.285,0,Math.PI*2);ctx.fill();
      for(let i=0;i<7;i++)ring(x,0,.10+i*.028);
      ctx.fillStyle=accent;ctx.beginPath();ctx.arc(x,0,.067,0,Math.PI*2);ctx.fill();
      line(x+.20,-.24,x+.12,-.025);
    }
    for(let i=0;i<5;i++){line(-.072+i*.036,.25,-.072+i*.036,.37);ctx.fillRect(-.082+i*.036,.27+(i%3)*.022,.02,.025);}
  } else if(kind==='bu-sy'){
    const path=[[-.60,.25],[-.37,-.04],[-.14,-.04],[.09,-.27],[.40,-.27],[.60,-.06]];
    ctx.lineWidth=.045;ctx.beginPath();path.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.stroke();
    for(const [x,y] of path){ctx.fillStyle='#15172a';ctx.strokeStyle='#f3ffe2';ctx.lineWidth=.014;ctx.beginPath();ctx.arc(x,y,.04,0,6.29);ctx.fill();ctx.stroke();}
  } else if(kind==='6man'){
    const nodes=Array.from({length:6},(_,i)=>[Math.cos(i*Math.PI/3)*.58,Math.sin(i*Math.PI/3)*.37]);
    for(let i=0;i<6;i++)for(let j=i+1;j<6;j++)line(...nodes[i],...nodes[j]);
    for(const [x,y] of nodes){ctx.fillStyle=accent;ctx.fillRect(x-.038,y-.038,.076,.076);}
  } else if(kind==='concert-tickets'){
    for(let i=0;i<2;i++){ctx.save();ctx.translate((i-.5)*.39,(i-.5)*.18);ctx.rotate(i?.08:-.12);
      ctx.fillStyle=i?accent:P.sand;ctx.fillRect(-.39,-.23,.78,.46);ctx.fillStyle=P.navy;
      for(let k=0;k<18;k++)ctx.fillRect(-.31+k*.017,-.14,k%3===0?.012:.006,.26);
      ctx.fillRect(.12,-.13,.19,.035);ctx.fillRect(.12,-.045,.14,.018);ctx.restore();}
  } else if(kind==='simple-pvp'){
    for(const x of [-.43,.12]){const points=[[x,-.08],[x+.23,-.23],[x+.48,-.08],[x+.24,.08]];
      for(let i=0;i<4;i++){line(...points[i],...points[(i+1)%4]);line(...points[i],points[i][0],points[i][1]+.27);
        line(points[i][0],points[i][1]+.27,points[(i+1)%4][0],points[(i+1)%4][1]+.27);}}
  } else {
    for(let j=-8;j<=8;j++){ctx.beginPath();for(let i=0;i<=64;i++){
      const x=i/42-.76, y=.12*Math.sin(x*6+j*.09)+.17*Math.sin(x*2.3)+j*.032;
      if(i)ctx.lineTo(x,y);else ctx.moveTo(x,y);
    }ctx.stroke();}
  }
  ctx.restore();
}

// Planes and boxes are subdivided along the page so they follow the curl.
const PANEL_SEGMENTS = 10;

function printedPage(scene,content,anisotropy) {
  const items=content.projects.items, site=content.site, about=content.about, resume=content.resume;
  const targets=[], floaters=[];
  let homeTitle=null, section=0;
  const swatches=[P.red,P.sage,P.sand,P.cream,P.waterTick,P.red];
  const boxGeo=new THREE.BoxGeometry(1,1,1,1,1,PANEL_SEGMENTS);
  const SANS='Arial, Helvetica, sans-serif';
  // Content area on every section (page units across the river, which spans -20..20).
  const L=-11.2, R=15.8, CW=R-L, CX=(L+R)/2;

  // ---- building blocks
  function block(parent,x,y,z,w,h,d,material){
    const mesh=new THREE.Mesh(boxGeo,material);
    mesh.position.set(x,y,z);mesh.scale.set(w,h,d);parent.add(mesh);return mesh;
  }
  function print(parent,canvas,w,h,x,y,z,angle=-Math.PI/2){
    const map=texture(canvas,anisotropy);
    const face=new THREE.Mesh(new THREE.PlaneGeometry(w,h,1,PANEL_SEGMENTS),bendable(new THREE.MeshBasicMaterial({
      map,transparent:true,alphaTest:.04,depthWrite:true,
    })));
    face.position.set(x,y,z);face.rotation.x=angle;parent.add(face);return face;
  }
  function tag(frame,text,x,y,z,width,justify='left'){
    if(!text) return;
    const canvas=canv(640,76), ctx=canvas.getContext('2d');
    ctx.font='bold 43px Consolas, monospace';
    canvas.width=Math.ceil(Math.min(1600,ctx.measureText(text).width+16));
    ctx.font='bold 43px Consolas, monospace';ctx.textBaseline='middle';
    ctx.textAlign=justify;ctx.fillStyle=PAPER;ctx.fillText(text,justify==='right'?canvas.width-8:8,38,canvas.width-16);
    const w=Math.min(width,canvas.width/68);
    return print(frame,canvas,w,w*canvas.height/canvas.width,x+(justify==='right'?-w:w)/2,y,z);
  }
  // Something that bobs on the water: a group whose height and tilt drift.
  function floating(frame,x,z,{amp=.05,tilt=.012,speed=.75,phase=Math.random()*6.28,lift=.32,spin=0}={}){
    const g=new THREE.Group();g.position.set(x,lift,z);frame.add(g);
    floaters.push({obj:g,base:lift,amp,tilt,speed,phase,spin});
    return g;
  }
  // Invisible, clickable rectangle on the page (for text links).
  function hitArea(parent,x,z,w,h,data){
    const m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({transparent:true,opacity:0,depthWrite:false}));
    m.rotation.x=-Math.PI/2;m.position.set(x,.45,z);m.userData={section,...data};parent.add(m);targets.push(m);return m;
  }
  // ---- solid 3D letters, like alphabet cereal floating in milk
  // Each glyph is traced once (the same way as the section titles) and reused.
  const GLYPH_FONT='bold 68px Arial, sans-serif', GLYPH_CAP=49;   // capital height of that font, in canvas px
  const glyphPen=canv(2,2).getContext('2d');glyphPen.font=GLYPH_FONT;
  const glyphCache=new Map();
  const letterTop=basic(P.paper), letterSide=basic(P.navySide);
  function glyph(ch){
    if(!glyphCache.has(ch)){
      const shapes=glyphShapes(ch);
      let geo=null;
      if(shapes.length){
        geo=new THREE.ExtrudeGeometry(shapes,{depth:9,bevelEnabled:false,curveSegments:1});
        geo.translate(-4,72,0);   // left edge at x = 0, baseline at y = 0
      }
      glyphCache.set(ch,geo);
    }
    return glyphCache.get(ch);
  }
  // A line of solid 3D letters on the water, reading left to right. x is the
  // left edge and height the capital-letter height. Each letter sits at its
  // own slight angle and bobs only a little, slowly.
  // Largest capital height (up to height) at which text fits in maxWidth.
  function letterFit(text,maxWidth,height){
    return Math.min(height,maxWidth/glyphPen.measureText(text).width*GLYPH_CAP);
  }
  function letters3D(frame,text,x,z,height,{float={},align='left',maxWidth}={}){
    // Shrink the line if it would run past the content area.
    const room=maxWidth??(align==='center'?CW:R-x);
    const s=letterFit(text,room,height)/GLYPH_CAP, line=new THREE.Group(), chars=[...text];
    const width=glyphPen.measureText(text).width*s, left=align==='center'?x-width/2:x;
    x=left;
    frame.add(line);
    chars.forEach((ch,k)=>{
      const geo=ch.trim()?glyph(ch):null;
      if(!geo)return;
      const adv=glyphPen.measureText(chars.slice(0,k).join('')).width, w=glyphPen.measureText(ch).width;
      const g=floating(line,x+(adv+w/2)*s,z,{amp:.035,tilt:.012,speed:.7,lift:0,...float,phase:(float.phase||0)+k*.85});
      g.rotation.y=(Math.sin(k*12.9898+text.length)*.5)*.14;
      const m=new THREE.Mesh(geo,[letterTop,letterSide]);
      m.scale.setScalar(s);m.rotation.x=-Math.PI/2;m.position.set(-w/2*s,0,0);
      g.add(m);
    });
    return {group:line,width,left};
  }
  const floatingLine=(frame,text,x,z,height,opts={})=>letters3D(frame,text,x,z,height,opts);
  const floatingLetters=(frame,text,x,z,height,opts={})=>letters3D(frame,text,x,z,height,opts).width;
  // Load a picture into part of a canvas, then refresh the texture that shows it.
  function drawPicture(src,ctx,rect,face,{contain=false}={}){
    if(!src)return;
    const pic=new Image();
    pic.onload=()=>{
      const [x,y,w,h]=rect;
      // Small pictures (logos) are shown whole, centred on their own
      // background colour, instead of being cropped and blown up.
      const fit=contain||pic.width<700;
      ctx.save();ctx.beginPath();ctx.rect(x,y,w,h);ctx.clip();
      if(fit&&!contain){
        const probe=canv(1,1).getContext('2d',{willReadFrequently:true});
        probe.drawImage(pic,0,0,1,1,0,0,1,1);
        const [r0,g0,b0]=probe.getImageData(0,0,1,1).data;
        ctx.fillStyle=`rgb(${r0},${g0},${b0})`;ctx.fillRect(x,y,w,h);
      }
      const r=fit?Math.min(w/pic.width,h/pic.height)*(contain?1:.8):Math.max(w/pic.width,h/pic.height);
      const dw=pic.width*r, dh=pic.height*r;
      ctx.drawImage(pic,x+(w-dw)/2,y+(h-dh)/2,dw,dh);ctx.restore();
      if(face.material.map)face.material.map.needsUpdate=true;
    };
    pic.src=src;
  }
  // A raised card floating on the water. Returns the printed face.
  function slab(frame,canvas,x,z,w,h,{side=P.stone,under=P.waterDeep,data,float}={}){
    const g=floating(frame,x,z,{amp:.045,tilt:.01,...float});
    block(g,.16,-.14,.2,w,.12,h,basic(under));
    block(g,0,-.04,0,w,.2,h,basic(side));
    const face=print(g,canvas,w,h,0,.075,0);
    if(data){face.userData={section,...data};targets.push(face);}
    return face;
  }

  // ---- project card: picture (or drawing), title, one line, tools
  function projectCard(frame,p,n,x,z,w,h){
    const W=520, H=Math.round(W*h/w), canvas=canv(W,H), ctx=canvas.getContext('2d');
    ctx.fillStyle=P.paper;ctx.fillRect(0,0,W,H);
    ctx.strokeStyle=P.stone;ctx.lineWidth=4;ctx.strokeRect(2,2,W-4,H-4);
    ctx.fillStyle=P.red;ctx.fillRect(0,0,W,8);
    const inset=18, artH=Math.round(H*.46), art=[inset,inset,W-2*inset,artH];
    ctx.save();ctx.translate(inset,inset);paintDiagram(ctx,p.id,W-2*inset,artH,swatches[n%swatches.length]);ctx.restore();
    let y=inset+artH+22;
    ctx.textBaseline='top';ctx.fillStyle=P.slate;ctx.font='bold 19px Consolas, monospace';
    const kicker=(p.tools.slice(0,3).join(' / ')||p.role||'').toUpperCase();
    if(kicker)y=wordWrap(ctx,kicker,24,y,W-48,24,1)+6;
    ctx.fillStyle=P.navy;ctx.font=`bold 40px ${SANS}`;
    y=wordWrap(ctx,p.title,24,y,W-48,44,2)+8;
    ctx.fillStyle=P.ink2;ctx.font=`23px ${SANS}`;
    const lines=Math.max(1,Math.floor((H-y-20)/29));
    wordWrap(ctx,p.summary,24,y,W-48,29,lines);
    const face=slab(frame,canvas,x,z,w,h,{data:{project:n},float:{phase:n*1.3}});
    drawPicture(p.photo||(p.gallery&&p.gallery[0]),ctx,art,face);
    return face;
  }

  // ---- download icon (tray and arrow), built from blocks
  function downloadIcon(frame,x,z,href){
    const g=floating(frame,x,z,{amp:.06,tilt:.015,speed:.7,lift:.5});
    const white=basic(P.paper), blue=basic(P.red);
    block(g,0,0,1.55,4.2,.5,.5,white);block(g,-1.85,0,.75,.5,.5,2.1,white);block(g,1.85,0,.75,.5,.5,2.1,white);
    block(g,0,.06,-.9,.7,.5,2.6,blue);
    const head=new THREE.Mesh(new THREE.ConeGeometry(1.05,1.3,4),blue);
    head.rotation.set(Math.PI/2,Math.PI/4,0);head.position.set(0,.06,.85);g.add(head);
    const hit=hitArea(g,0,.2,4.8,4.6,{download:href});hit.position.y=.3;
    return g;
  }

  for(let i=0;i<STOPS.length;i++){
    section=i;
    const z=STOPS[i].z, stop=STOPS[i], frame=frameAt(scene,0,z,.10);
    const name=[site.name,about.heading||'About me','Projects','Resume','Contact'][i];
    const made=title(scene,name,z);
    if(i===0)homeTitle=made;
    const pad=new THREE.Mesh(new THREE.PlaneGeometry(33,36),new THREE.MeshBasicMaterial({transparent:true,opacity:0,depthWrite:false}));
    pad.rotation.x=-Math.PI/2;pad.position.set(CX,.02,0);pad.userData={section:i};frame.add(pad);targets.push(pad);
    tag(frame,stop.place.toUpperCase(),-12.4,.28,-17.6,14);
    tag(frame,String(i).padStart(2,'0')+' / 04',16.3,.28,17.7,6,'right');

    if(i===0){
      // Home: who you are, then the status, left-aligned in the content area.
      const words=(site.tagline||'').split(' ');
      const cut=Math.ceil(words.length*.5);
      const [l1,l2]=words.length>3?[words.slice(0,cut).join(' '),words.slice(cut).join(' ')]:[site.tagline,''];
      const big=Math.min(
        letterFit(l1,CW,2.3),
        l2?letterFit(l2,CW,2.3):2.3);          // both lines the same size
      floatingLetters(frame,l1,L,-3.4,big);
      if(l2)floatingLetters(frame,l2,L,-3.4+big*2.1,big);
      if(site.status){
        const zs=-3.4+big*(l2?4.4:2.3);
        const g=floating(frame,L+.36,zs-.42,{lift:.1});
        g.add(new THREE.Mesh(new THREE.CylinderGeometry(.34,.34,.3,24),basic(P.sage)));
        floatingLine(frame,site.status,L+1.15,zs,1.05);
      }
    }
    if(i===1){
      // About: the degree across the top; a left column (BU sign, what you
      // do) beside the photo; one line along the bottom.
      const photoW=8.2, photoH=10.25, photoX=R-photoW/2, colW=photoX-photoW/2-1.6-L;
      if(about.degree)floatingLine(frame,about.degree,L,-10.4,1.6,{maxWidth:CW});
      const sign=canv(760,240), sx=sign.getContext('2d');
      sx.fillStyle='#cc0000';sx.fillRect(0,0,760,240);
      sx.strokeStyle='#ffffff';sx.lineWidth=6;sx.strokeRect(14,14,732,212);
      sx.fillStyle='#ffffff';sx.textAlign='center';sx.textBaseline='middle';
      sx.font='bold 74px Georgia, "Times New Roman", serif';sx.fillText('BOSTON',380,88);
      sx.font='bold 50px Georgia, "Times New Roman", serif';sx.fillText('UNIVERSITY',380,160);
      slab(frame,sign,L+4.6,-5.7,9.2,2.9,{side:P.redDark,under:P.waterDeep,float:{phase:.4}});
      about.highlights.forEach((label,k)=>{
        const href=about.highlightLinks[label];
        const lz=-1+k*3;
        const {width}=floatingLine(frame,href?`${label} \u2197`:label,L,lz,1.4,{maxWidth:colW,float:{phase:k*1.1}});
        if(href)hitArea(frame,L+width/2,lz-.45,width+.6,2.2,{href});
      });
      if(about.photo){
        const W=600, H=750, c=canv(W,H), cx=c.getContext('2d');
        cx.fillStyle='#f7f7fb';cx.fillRect(0,0,W,H);
        cx.fillStyle=P.stone;cx.fillRect(24,24,W-48,H-48);
        const face=slab(frame,c,photoX,-1.6,photoW,photoH,{float:{phase:2.1}});
        face.parent.rotation.y=-.05;
        drawPicture(about.photo,cx,[24,24,W-48,H-48],face);
      }
      if(about.text)floatingLine(frame,about.text,L,10.2,1.15,{maxWidth:CW,float:{phase:3}});
    }
    if(i===2){
      // Projects: a 3 x 2 grid of floating cards filling the content area.
      const gap=.9, w=(CW-gap*2)/3, h=11.4;
      const xs=[0,1,2].map((k)=>L+w/2+k*(w+gap)), zs=[-(h+gap)/2,(h+gap)/2];
      items.slice(0,6).forEach((p,n)=>projectCard(frame,p,n,xs[n%3],zs[Math.floor(n/3)],w,h));
      if(!items.length)floatingLine(frame,'Coming soon.',L,0,2);
    }
    if(i===3){
      // Resume: the page on the right, a download icon centred in the space to its left.
      const pw=19.5, ph=pw*1.294, px=R-pw/2;
      const W=1000, H=1294, c=canv(W,H), cx=c.getContext('2d');
      cx.fillStyle='#ffffff';cx.fillRect(0,0,W,H);
      if(!resume.image){
        cx.fillStyle=P.navy;cx.font=`bold 64px ${SANS}`;cx.fillText('Resume',60,120);
      }
      const face=slab(frame,c,px,0,pw,ph,{float:{amp:.07,tilt:.012,speed:.55,spin:.045}});
      drawPicture(resume.image,cx,[0,0,W,H],face,{contain:true});
      if(resume.pdf){
        const icon=downloadIcon(frame,(L+px-pw/2)/2,-.3,resume.pdf);
        icon.visible=false;
        // Show the download only when the PDF really exists.
        checkPdf(resume.pdf).then((ok)=>{icon.visible=ok;});
      }
    }
    if(i===4){
      // Contact: LinkedIn and GitHub side by side, the email centred below.
      const cw=8.4, ch=9.2;
      const card=(label,handle,href,x,cz,dark)=>{
        if(!href)return;
        const W=520,H=570,c=canv(W,H),cx=c.getContext('2d');
        cx.fillStyle=P.paper;cx.fillRect(0,0,W,H);
        cx.strokeStyle=P.stone;cx.lineWidth=5;cx.strokeRect(3,3,W-6,H-6);
        cx.fillStyle=P.red;cx.fillRect(0,0,W,8);
        cx.fillStyle=P.navy;cx.font=`bold 68px ${SANS}`;cx.textBaseline='top';cx.fillText(label,40,48);
        cx.font='bold 30px Consolas, monospace';cx.fillStyle=P.slate;
        wordWrap(cx,handle,40,150,W-80,38,2);
        cx.font=`bold 120px ${SANS}`;cx.fillStyle=P.red;cx.textAlign='right';cx.textBaseline='bottom';cx.fillText('\u2197',W-40,H-20);
        slab(frame,c,x,cz,cw,ch,{data:{href},float:{phase:x}});
      };
      const short=(u)=>(u||'').replace(/^https?:\/\/(www\.)?/,'').replace(/\/$/,'');
      card('LinkedIn',short(site.linkedin),site.linkedin,CX-cw/2-.6,-4.4,false);
      card('GitHub',short(site.github),site.github,CX+cw/2+.6,-4.4,true);
      if(site.email){
        const {width,left}=letters3D(frame,site.email,CX,5.6,1.5,{align:'center',maxWidth:CW});
        hitArea(frame,left+width/2,5.2,width+.8,2.4,{href:`mailto:${site.email}`});
      }
    }
  }

  // Bob everything gently. t is seconds.
  function animateFloat(t){
    for(const f of floaters){
      const s=t*f.speed+f.phase;
      f.obj.position.y=f.base+Math.sin(s)*f.amp;
      f.obj.rotation.x=Math.sin(s*.8+1.3)*f.tilt;
      f.obj.rotation.z=Math.cos(s*.9)*f.tilt;
      // A slow, slight turn back and forth, like something drifting on water.
      if(f.spin){f.yaw0??=f.obj.rotation.y;f.obj.rotation.y=f.yaw0+Math.sin(s*.45)*f.spin;}
    }
  }
  return {targets,homeTitle,animateFloat};
}

// ------------------------------------------------------------ landmarks
// Wireframe models of real landmarks for the area each section represents.
// Edges are drawn as lines over dark solid faces (two draw calls in total).
// Everything stands on the land (y = LAND_Y), above the river's waterline.
// Scale is roughly 1 unit = 12 m, with small buildings exaggerated to read.
function cityMargins(scene, anisotropy) {
  const wire=[], faces=[];
  // Returns how far the structure was pushed away from the river so that it
  // never stands on the riverside trail. Bridges (crossing) are left in place.
  function structure(offsetX,offsetZ,yaw,build,{crossing=false}={}){
    const cx=centerX(offsetZ)+offsetX, cos=Math.cos(yaw), sin=Math.sin(yaw);
    const world=([x,y,z])=>[cx+x*cos+z*sin, y+LAND_Y, offsetZ-x*sin+z*cos];
    const w=[], f=[];
    const line=(a,b)=>addLine(w,world(a),world(b));
    function box(x,y,z,w,h,d,topW=w,topD=d){
      const corners=(a,b,level)=>[[-a,-b],[a,-b],[a,b],[-a,b]].map(([i,j])=>[x+i*.5,y+level,z+j*.5]);
      const lo=corners(w,d,0), hi=corners(topW,topD,h);
      for(let i=0;i<4;i++){
        const j=(i+1)%4;
        line(lo[i],lo[j]);line(lo[i],hi[i]);line(hi[i],hi[j]);
        f.push(...world(lo[i]),...world(hi[i]),...world(lo[j]),...world(lo[j]),...world(hi[i]),...world(hi[j]));
      }
      f.push(...world(hi[0]),...world(hi[2]),...world(hi[1]),...world(hi[0]),...world(hi[3]),...world(hi[2]));
    }
    function ring(x,y,z,r,seg=18){
      for(let i=0;i<seg;i++){
        const a=i/seg*Math.PI*2, b=(i+1)/seg*Math.PI*2;
        line([x+Math.cos(a)*r,y,z+Math.sin(a)*r],[x+Math.cos(b)*r,y,z+Math.sin(b)*r]);
      }
    }
    function dome(x,y,z,r){
      for(let k=0;k<5;k++){ const t=k/5*Math.PI/2; ring(x,y+Math.sin(t)*r,z,Math.cos(t)*r); }
      for(let m=0;m<8;m++){
        const a=m/8*Math.PI*2;
        for(let k=0;k<5;k++){
          const t0=k/5*Math.PI/2, t1=(k+1)/5*Math.PI/2;
          line([x+Math.cos(a)*Math.cos(t0)*r,y+Math.sin(t0)*r,z+Math.sin(a)*Math.cos(t0)*r],
               [x+Math.cos(a)*Math.cos(t1)*r,y+Math.sin(t1)*r,z+Math.sin(a)*Math.cos(t1)*r]);
        }
      }
    }
    function arch(x0,x1,y,z,rise,steps=10){
      for(let i=0;i<steps;i++){
        const a=i/steps, b=(i+1)/steps;
        line([x0+(x1-x0)*a,y+Math.sin(a*Math.PI)*rise,z],[x0+(x1-x0)*b,y+Math.sin(b*Math.PI)*rise,z]);
      }
    }
    build({box,line,ring,dome,arch});
    let shift=0;
    if(!crossing){
      const side=Math.sign(offsetX)||1;
      let inner=Infinity;
      for(const pts of [w,f])for(let k=0;k<pts.length;k+=3)inner=Math.min(inner,side*(pts[k]-centerX(pts[k+2])));
      shift=Math.max(0,TRAIL_CLEAR-inner)*side;
      if(shift)for(const pts of [w,f])for(let k=0;k<pts.length;k+=3)pts[k]+=shift;
    }
    for(const n of w)wire.push(n);
    for(const n of f)faces.push(n);
    return shift;
  }

  // ----- Boston Harbor
  function customHouse({box,line}){
    box(0,0,0,5.5,1.9,4);box(0,1.9,0,3.15,5.9,2.8);box(0,7.8,0,3.5,.44,3.2);
    box(0,8.24,0,2.85,2.75,2.85);box(0,11,0,3.1,2.7,3.1,.43,.43);
    line([0,13.7,0],[0,14.7,0]);
    const clock=(a)=>[Math.cos(a)*.90,9.64+Math.sin(a)*.90,1.44];
    for(let i=0;i<24;i++)line(clock(i*Math.PI/12),clock((i+1)*Math.PI/12));
    line([-.47,9.91,1.45],[0,9.64,1.45]);line([0,9.64,1.45],[.48,10.14,1.45]);
  }
  function faneuilHall({box,line}){
    box(0,0,0,7,2.4,3);box(0,2.4,0,7,1.1,3,7,.15);
    for(let i=-3;i<=3;i++)line([i,.5,1.5],[i,1.9,1.5]);
    box(-2.4,3.2,0,.9,.9,.9);box(-2.4,4.1,0,.6,.7,.6,.05,.05);line([-2.4,4.8,0],[-2.4,5.6,0]);
  }
  function oldNorthChurch({box,line}){
    box(0,0,-1.2,2.8,3,4.4);box(0,3,-1.2,2.8,1,4.4,.15,4.4);
    box(0,0,1.8,1.6,4.8,1.6);box(0,4.8,1.8,1.25,1.3,1.25);box(0,6.1,1.8,.9,1.1,.9);
    box(0,7.2,1.8,.6,2.8,.6,.03,.03);line([0,10,1.8],[0,10.7,1.8]);
  }
  // ----- The Charles River
  function zakimBridge({box,line}){
    // Deck spans the river (local z becomes world x when placed with yaw π/2).
    box(0,2.85,0,3.6,.42,50);
    for(const z of [-13,13]){
      box(0,0,z,4.4,.85,1.36);
      for(const side of [-1,1]){
        const x=side*2;
        line([x,.84,z],[x,3.35,z]);line([x,3.35,z],[0,7.9,z]);line([x+side*.34,3.35,z],[side*.31,8.3,z]);
        for(const dir of [-1,1])for(let k=1;k<=8;k++) line([0,7.9+k*.25,z],[side*1.76,3.31,z+dir*(.68+k*.9)]);
      }
      box(0,7.9,z,.42,3,.55,.31,.4);
    }
  }
  function stateHouse({box,line,dome,ring}){
    box(0,0,0,7,2.8,3.4);box(0,0,2.1,3.4,2.4,.9);box(0,2.4,2.1,3.4,.7,.9,.2,.9);
    for(let i=-3;i<=3;i++)if(i)line([i*.5,0,2.55],[i*.5,2.4,2.55]);
    box(0,2.8,0,2.6,.7,2.6);ring(0,3.5,0,1.25);dome(0,3.5,0,1.25);
    box(0,4.75,0,.5,.6,.5);line([0,5.35,0],[0,6,0]);
  }
  function longfellowBridge({box,line,arch}){
    box(0,1.6,0,50,.35,2.8);
    for(const x of [-18,-9,0,9,18])box(x,0,0,1.5,1.6,3);
    for(const [a,b] of [[-25,-18],[-18,-9],[-9,0],[0,9],[9,18],[18,25]])for(const z of [-1.4,1.4])arch(a+.75,b-.75,0,z,1.4);
    // The "salt and pepper shaker" towers on the central piers.
    for(const x of [-4.5,4.5])for(const z of [-1.7,1.7]){box(x,1.95,z,.9,2.4,.9);box(x,4.35,z,.9,.8,.9,.1,.1);line([x,5.15,z],[x,5.5,z]);}
  }
  function museumOfScience({box,dome}){
    box(0,0,0,8,2.2,3.6);box(2.6,2.2,0,2.4,.4,2.4);dome(2.6,2.6,0,1.1);
  }
  // ----- Back Bay
  function prudential({box,line}){
    box(0,0,0,4.8,.4,4.2);box(0,.4,0,3.75,14.1,2.8);box(0,14.5,0,3.25,1.2,2.35);
    box(0,15.7,0,.55,.72,.55);line([0,16.42,0],[0,19.5,0]);
    for(let i=1;i<15;i++) line([-1.875,.5+i*.93,1.406],[1.875,.5+i*.93,1.406]);
    for(let i=1;i<7;i++) line([-1.875+i*.54,.4,1.406],[-1.875+i*.54,14.5,1.406]);
  }
  function hancock({box,line}){
    box(0,0,0,5.6,15.6,2.7);
    for(const x of [-1.43,0,1.43])line([x,0,1.36],[x,15.6,1.36]);
    for(let y=2;y<15;y+=2)line([-2.8,y,1.36],[2.8,y,1.36]);
    line([-.15,0,1.36],[.42,15.6,1.36]);
  }
  function trinityChurch({box,line}){
    box(0,0,0,6,2.6,3);box(0,0,0,3,2.6,6);box(0,2.6,0,6,1,3,6,.2);box(0,2.6,0,3,1,6,.2,6);
    box(0,2.6,0,2.4,2.4,2.4);box(0,5,0,2.4,1.8,2.4,.25,.25);
    for(const [x,z] of [[-1.2,-1.2],[1.2,-1.2],[1.2,1.2],[-1.2,1.2]])line([x,5,z],[x,6.1,z]);
  }
  function mitGreatDome({box,line,dome}){
    box(0,0,0,9,2.6,3.2);box(0,0,2.1,3.6,2.6,1);box(0,2.6,2.1,3.6,.8,1,.2,1);
    for(let i=0;i<8;i++)line([-1.6+i*.46,0,2.6],[-1.6+i*.46,2.6,2.6]);
    box(0,2.6,0,3,.6,3);dome(0,3.2,0,1.6);
  }
  function harvardBridge({box,line}){
    box(0,1.1,0,50,.3,2.4);
    for(let x=-19.8;x<=19.9;x+=4.4)box(x,0,0,.7,1.1,2.6);   // piers stay in the water
    // Smoot marks painted along the sidewalk.
    for(let x=-24;x<=24;x+=1.6)line([x,1.41,1.15],[x,1.41,.75]);
    line([-25,1.8,1.2],[25,1.8,1.2]);line([-25,1.8,-1.2],[25,1.8,-1.2]);
  }
  // ----- Boston University
  function cdsTower({box,line}){
    // BU Center for Computing & Data Sciences: stacked, offset blocks ("Jenga").
    box(0,0,0,6,1.6,5);
    const stack=[[0,0,5.2,4.2],[.7,-.4,5.4,4],[-.5,.5,5,4.4],[.6,.3,5.6,3.8],[-.4,-.5,5.2,4.2],[.5,.4,5,4],[-.3,-.2,4.6,3.8]];
    let y=1.6;
    stack.forEach(([x,z,w,d],i)=>{
      const h=i===stack.length-1?1.2:1.55;
      box(x,y,z,w,h,d);
      for(let k=1;k<3;k++)line([x-w/2,y+k*h/3,z+d/2],[x+w/2,y+k*h/3,z+d/2]);
      y+=h;
    });
    line([0,y,0],[0,y+.9,0]);
  }
  function citgoSign({box,line}){
    box(0,0,0,5.9,1.9,4.7);
    for(const x of [-1.45,1.45]){line([x,1.9,0],[x,7,0]);line([x,1.9,-1.1],[x,6.5,0]);}
    box(0,4.6,0,4.4,3.9,.22);
    line([0,8.04,.13],[-1.52,5.53,.13]);line([-1.52,5.53,.13],[1.52,5.53,.13]);line([1.52,5.53,.13],[0,8.04,.13]);
  }
  function marshChapel({box,line}){
    box(0,0,-1,3,2.6,5);box(0,2.6,-1,3,1.2,5,.15,5);
    box(0,0,2.2,1.8,5,1.8);
    for(const [x,z] of [[-.9,1.3],[.9,1.3],[.9,3.1],[-.9,3.1]])line([x,5,z],[x,6,z]);
    for(let i=-1;i<=1;i++)line([i*.8,.6,1.5],[i*.8,2.2,1.5]);
  }
  function buBridge({box,line,arch}){
    box(0,1.5,0,50,.3,2.4);
    for(const x of [-12.5,0,12.5])box(x,0,0,1.2,1.5,2.6);
    for(const [a,b] of [[-25,-12.5],[-12.5,0],[0,12.5],[12.5,25]])for(const z of [-1.2,1.2]){
      arch(a+.6,b-.6,1.8,z,3,12);
      for(let k=1;k<6;k++){const x=a+.6+(b-a-1.2)*k/6;line([x,1.8,z],[x,1.8+Math.sin(k/6*Math.PI)*3,z]);}
    }
  }
  // ----- The Esplanade
  function hatchShell({box,arch}){
    box(0,0,0,7.5,.5,4);
    // Nested half-rings of the band shell, stepping back from the stage.
    for(let k=0;k<6;k++){ const r=3.4-k*.38; arch(-r,r,.5,-1.6+k*.5,r*.95,14); }
  }
  function brownstones({box,line}){
    for(let i=0;i<6;i++){
      const x=-6.25+i*2.5, h=2.6+(i%3)*.3;
      box(x,0,0,2.3,h,3.2);box(x,h,0,2.3,.6,3.2,1.9,2.8);
      box(x+.35,.4,1.75,1,h-.6,.35);
      line([x-.9,1.2,1.62],[x+.9,1.2,1.62]);
    }
  }
  function cityBlocks(seed){
    return ({box})=>{
      for(let k=0;k<6;k++){
        const x=(k%3)*2.9-2.9, z=Math.floor(k/3)*3.3;
        const h=1.3+((k*3+seed*5)%7)*.6;
        box(x,0,z,2.2,h,2.6);box(x,h,z,1.6,.45,1.8);
      }
    };
  }

  // Left (x < 0) is the Boston bank, right is Cambridge. Bridges sit in the
  // gap between sections and cross the river.
  const S=PAGE_SPACING, seam=(i)=>STOPS[i].z+S/2;
  const labels=[];
  const place=(x,z,yaw,build,name)=>{ const shift=structure(x,z,yaw,build); if(name)labels.push([name,x+shift,z]); };
  // Harbor
  place(-26,-10,.25,customHouse,'Custom House Tower');
  place(-25.5,4,.1,faneuilHall,'Faneuil Hall');
  place(25.5,-8,-.2,oldNorthChurch,'Old North Church');
  // The Charles (lower basin), opening with the Zakim at the river mouth
  structure(0,seam(0),Math.PI/2,zakimBridge,{crossing:true}); labels.push(['Zakim Bridge',27,seam(0)-3]);
  place(-26.5,S-8,.15,stateHouse,'Massachusetts State House');
  place(26.5,S+2,-.15,museumOfScience,'Museum of Science');
  structure(0,seam(1),0,longfellowBridge,{crossing:true}); labels.push(['Longfellow Bridge',27,seam(1)-3]);
  // Back Bay, with MIT across the river
  place(-26,2*S-14,.2,prudential,'Prudential Tower');
  place(-26.5,2*S-1,.35,hancock,'John Hancock Tower');
  place(-25.5,2*S+10,.1,trinityChurch,'Trinity Church');
  place(27,2*S-4,-.1,mitGreatDome,'MIT Great Dome');
  structure(0,seam(2),0,harvardBridge,{crossing:true}); labels.push(['Harvard Bridge',27,seam(2)-3]);
  // Boston University
  place(-26,3*S-5,.12,cdsTower,'BU Computing & Data Sciences');
  place(-26,3*S-18,.2,citgoSign,'Citgo Sign');
  place(-25,3*S+9,.1,marshChapel,'Marsh Chapel');
  structure(0,seam(3),0,buBridge,{crossing:true}); labels.push(['BU Bridge',27,seam(3)-3]);
  // The Esplanade
  place(-25.5,4*S-6,Math.PI/2,hatchShell,'Hatch Shell');
  place(-29,4*S+9,Math.PI/2,brownstones,'Back Bay brownstones');
  // Ordinary city fabric further from the river.
  for(let i=0;i<STOPS.length;i++) for(const side of [-1,1]) structure(side*44,STOPS[i].z-6+side*5,.09*side,cityBlocks(i));

  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(faces,3));
  // Polygon offset keeps the face from hiding its own wire edges.
  scene.add(new THREE.Mesh(geometry,basic(P.cream,{side:THREE.DoubleSide,
    polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:1})));
  lines(scene,wire,P.navy);

  // Name plates on the ground in front of each landmark.
  for(const [name,x,z] of labels){
    const text=name.toUpperCase(), canvas=canv(8,64), ctx=canvas.getContext('2d');
    ctx.font='bold 34px Consolas, monospace';
    canvas.width=Math.ceil(ctx.measureText(text).width)+28;
    ctx.fillStyle=P.paper;ctx.fillRect(0,0,canvas.width,64);ctx.strokeStyle=P.navy;ctx.lineWidth=3;ctx.strokeRect(1.5,1.5,canvas.width-3,61);
    ctx.font='bold 34px Consolas, monospace';ctx.fillStyle=P.navy;ctx.textBaseline='middle';ctx.fillText(text,14,33);
    const w=canvas.width/58, h=64/58;
    const plate=new THREE.Mesh(new THREE.PlaneGeometry(w,h),bendable(new THREE.MeshBasicMaterial({map:texture(canvas,anisotropy),transparent:true})));
    plate.rotation.x=-Math.PI/2;
    // In front of the landmark, and always fully on land (never over the river).
    const off=Math.sign(x)*Math.max(Math.abs(x),TRAIL_CLEAR+w/2);
    plate.position.set(centerX(z)+off,LAND_Y+.04,z+5.2);
    scene.add(plate);
  }
}

// ------------------------------------------------------------ trail life
// Small runners and cyclists on the riverside trail on both banks. They are
// exaggerated in size (about 1 unit tall) so they read from the camera.
// Opposite directions keep to separate lanes. Each one faces local -Z.
function trailLife(scene,count=40) {
  const skins=['#f1c7a5','#c98d63','#8d5a3b','#e0b08a'];
  const shirts=[P.red,P.navy,P.cream,P.sand,P.slate,P.sage,P.water,P.redDark];
  const mats=new Map();
  const mat=c=>{ if(!mats.has(c))mats.set(c,basic(c)); return mats.get(c); };
  const shadowMat=basic('#000000',{transparent:true,opacity:.22,depthWrite:false});
  const cube=new THREE.BoxGeometry(1,1,1), ball=new THREE.SphereGeometry(.5,8,6);
  const disc=new THREE.CircleGeometry(.5,14).rotateX(-Math.PI/2);
  const wheel=new THREE.TorusGeometry(.27,.035,4,16).rotateY(Math.PI/2);
  function part(parent,geo,material,x,y,z,sx,sy,sz){
    const mesh=new THREE.Mesh(geo,material);
    mesh.position.set(x,y,z);mesh.scale.set(sx,sy,sz);parent.add(mesh);return mesh;
  }
  function limb(parent,material,x,y,len,thick){
    const pivot=new THREE.Group();pivot.position.set(x,y,0);
    part(pivot,cube,material,0,-len/2,0,thick,len,thick);parent.add(pivot);return pivot;
  }
  function runner(i){
    const g=new THREE.Group(), body=new THREE.Group();g.add(body);
    part(g,disc,shadowMat,0,.03,0,.6,1,.6);
    const legs=mat(i%3?P.navy:P.navySide), skin=mat(skins[i%skins.length]);
    const limbs=[limb(body,legs,-.08,.44,.44,.11),limb(body,legs,.08,.44,.44,.11),
      limb(body,skin,-.2,.82,.32,.08),limb(body,skin,.2,.82,.32,.08)];
    part(body,cube,mat(shirts[i%shirts.length]),0,.64,0,.3,.42,.18);
    part(body,ball,skin,0,.97,0,.22,.24,.22);
    return {g,body,limbs,speed:1.7+(i%4)*.28,stride:9};
  }
  function cyclist(i){
    const g=new THREE.Group(), body=new THREE.Group();g.add(body);
    part(g,disc,shadowMat,0,.03,0,.5,1,1.3);
    const dark=mat(P.navy), frame=mat([P.red,P.navy,P.cream,P.slate,P.sage][i%5]);
    part(body,wheel,dark,0,.3,.38,1,1,1);part(body,wheel,dark,0,.3,-.38,1,1,1);
    part(body,cube,frame,0,.46,0,.05,.05,.66);part(body,cube,frame,0,.38,.08,.05,.24,.05);
    const legs=[limb(body,mat(P.navySide),-.07,.62,.34,.09),limb(body,mat(P.navySide),.07,.62,.34,.09)];
    part(body,cube,mat(shirts[(i+3)%shirts.length]),0,.76,.02,.26,.34,.17).rotation.x=-.5;
    part(body,ball,mat(skins[(i+1)%skins.length]),0,.97,-.12,.2,.22,.2);
    part(body,ball,mat(shirts[(i+5)%shirts.length]),0,1.04,-.12,.23,.13,.25);
    return {g,body,limbs:legs,speed:3.4+(i%3)*.55,stride:5};
  }
  const MIN=STOPS[0].z-70, MAX=STOPS[STOPS.length-1].z+60, SPAN=MAX-MIN;
  const people=[];
  for(let i=0;i<count;i++){
    const p=i%5===2||i%5===4?cyclist(i):runner(i);
    p.g.scale.setScalar(1.5);
    p.side=i%2?1:-1;
    p.dir=(i*7)%3===0?-1:1;                     // which way along the river
    p.lane=p.dir*p.side*.26;                     // keep right, by direction
    p.z=MIN+((i*0.6180339)%1)*SPAN;              // spread evenly along the river
    p.phase=i*1.7;
    scene.add(p.g);people.push(p);
  }
  function place(p){
    const x=centerX(p.z), slope=(centerX(p.z+.5)-centerX(p.z-.5));
    p.g.position.set(x+p.side*(TRAIL+p.lane),LAND_Y,p.z);
    p.g.rotation.y=(p.dir>0?Math.PI:0)-Math.atan(slope)*p.dir;
  }
  people.forEach(place);
  return function update(dt){
    for(const p of people){
      p.z+=p.dir*p.speed*dt;
      if(p.z>MAX)p.z-=SPAN; else if(p.z<MIN)p.z+=SPAN;
      p.phase+=dt*p.speed*p.stride/2;
      const swing=Math.sin(p.phase);
      p.limbs.forEach((l,k)=>{l.rotation.x=(k%2?swing:-swing)*(k<2?.75:.9);});
      p.body.position.y=p.limbs.length>2?Math.abs(Math.cos(p.phase))*.05:0;
      place(p);
    }
  };
}

export function createBoston(container,{reducedMotion=false,content=loadContent(),onProject,onSection,intro:playIntro=false,onIntroDone}={}) {
  const renderer=new THREE.WebGLRenderer({alpha:false,antialias:true,powerPreference:'low-power'});
  renderer.localClippingEnabled=true;
  const scene=new THREE.Scene();
  scene.background=new THREE.Color(SKY);
  scene.fog=new THREE.FogExp2(SKY,.0042);
  const anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
  land(scene);
  river(scene);
  cityMargins(scene,anisotropy);
  const {targets,homeTitle,animateFloat}=printedPage(scene,content,anisotropy);
  let floatClock=0;
  // Phones and small screens: fewer people and 30 frames a second, to save battery.
  const lite=matchMedia('(pointer: coarse)').matches||Math.min(innerWidth,innerHeight)<700;
  const animateTrail=trailLife(scene,lite?16:40);
  const camera=new THREE.PerspectiveCamera(56,1,.2,650);
  const eyeCurve=new THREE.CatmullRomCurve3(STOPS.map(s=>v(...s.eye)));
  const lookCurve=new THREE.CatmullRomCurve3(STOPS.map(s=>v(...s.look)));
  const look=v(0,0,0), offset=v(0,0,0), flightPos=v(0,0,0), overPos=v(0,0,0);
  const flightQuat=new THREE.Quaternion();
  // Straight down, with the top of the page at the top of the screen.
  const overQuat=new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI/2,0,0));
  const canvas=renderer.domElement;
  container.append(canvas);
  let paused=false,disposed=false,frame=0,previous=0,wanted=0,current=0;
  let focusIndex=null, focusShown=0, focusAmount=0, overZ=null;

  // ---- Opening: straight above the home title, reading upright, while a 3D
  // cursor types the name; then the camera settles into the normal view.
  const INTRO={wait:.75,perChar:.12,hold:.65,settle:2.5};
  let intro=null;
  const introPos=v(0,0,0), introQuat=new THREE.Quaternion();
  // Camera axes: right = -Z (reading direction), up = -X (letter tops), looking down.
  introQuat.setFromRotationMatrix(new THREE.Matrix4().makeBasis(v(0,0,-1),v(-1,0,0),v(0,1,0)));
  let cursor=null, clip=null;
  if(playIntro&&homeTitle&&!reducedMotion){
    clip=new THREE.Plane(new THREE.Vector3(0,0,1),-(homeTitle.cuts[0]+1));
    for(const m of homeTitle.materials)m.clippingPlanes=[clip];
    const top=basic(P.paper), sides=basic(P.navySide);
    cursor=new THREE.Mesh(new THREE.BoxGeometry(homeTitle.height*1.12,homeTitle.depth*1.5,.34),[sides,sides,top,sides,sides,sides]);
    cursor.position.set(homeTitle.x-homeTitle.height/2,homeTitle.y+homeTitle.depth*.75,homeTitle.cuts[0]);
    scene.add(cursor);
    intro={clock:0,settle:INTRO.settle};
  } else if(playIntro) queueMicrotask(()=>onIntroDone?.());
  function finishIntro(){
    if(!intro)return;
    intro=null;
    for(const m of homeTitle.materials)m.clippingPlanes=[];
    cursor?.removeFromParent();
    onIntroDone?.();
  }
  const picker=new THREE.Raycaster(), pointer=new THREE.Vector2();
  function pick(e){
    if(paused || document.hidden || disposed || !container.clientWidth) return null;
    const rect=canvas.getBoundingClientRect();
    pointer.set((e.clientX-rect.left)/rect.width*2-1,1-(e.clientY-rect.top)/rect.height*2);
    picker.setFromCamera(pointer,camera);
    return picker.intersectObjects(targets,false)[0]?.object;
  }
  const hover=e=>{
    if(e.pointerType==='touch')return;
    const d=pick(e)?.userData;
    const useful=d&&(d.href||d.download||d.project!==undefined||d.section!==focusIndex);
    canvas.style.cursor=useful?'pointer':'';
  };
  let press=null;
  const down=e=>{press=[e.clientX,e.clientY];};
  const cancel=()=>{press=null;};
  function activate(e){
    if(intro)return;
    const moved=!press || Math.hypot(e.clientX-press[0],e.clientY-press[1])>=7;
    press=null;
    if(moved) return;
    const hit=pick(e);
    if(!hit) return;
    const {section,project,href,download}=hit.userData;
    // Links work straight away: email, LinkedIn, GitHub, Instagram, the resume.
    if(href){
      if(href.startsWith('mailto:'))location.href=href;
      else window.open(href,'_blank','noopener,noreferrer');
      return;
    }
    if(download){
      const a=Object.assign(document.createElement('a'),{href:download,download:''});
      document.body.append(a);a.click();a.remove();
      return;
    }
    // From above, a project card opens its details; otherwise fly to that section.
    if(project!==undefined && focusIndex===section) onProject?.(project);
    else onSection?.(section);
  }
  const ease=t=>t*t*(3-2*t);
  const render=now=>{
    frame=0;
    if(disposed||paused||document.hidden)return;
    if(lite&&previous&&now-previous<30){schedule();return;}
    const dt=previous?Math.min(.09,(now-previous)/1000):1/60;
    previous=now;
    // Reduced motion jumps straight to the scrolled position instead of gliding.
    current=reducedMotion?wanted:THREE.MathUtils.damp(current,wanted,12,dt);
    if(!reducedMotion&&Math.abs(current-wanted)<.00005)current=wanted;
    const focusTarget=focusIndex===null?0:1;
    focusAmount=reducedMotion?focusTarget:THREE.MathUtils.damp(focusAmount,focusTarget,5,dt);
    if(Math.abs(focusAmount-focusTarget)<.001)focusAmount=focusTarget;

    eyeCurve.getPoint(current,camera.position);lookCurve.getPoint(current,look);
    // Keep the page width in a portrait viewport by pulling the camera back.
    const widen=Math.max(1,1.50/camera.aspect);
    offset.subVectors(camera.position,look);
    camera.position.copy(look).addScaledVector(offset,widen);
    camera.up.set(0,1,0);camera.lookAt(look);
    let bendZ=look.z;
    if(focusAmount>0){
      flightPos.copy(camera.position);flightQuat.copy(camera.quaternion);
      const target=STOPS[focusShown].z, t=ease(focusAmount);
      // Moving between sections while already overhead: glide along the river
      // instead of jumping, rising a little while travelling.
      if(overZ===null||focusAmount<1||reducedMotion)overZ=target;
      else{
        overZ=THREE.MathUtils.damp(overZ,target,3.4,dt);
        if(Math.abs(overZ-target)<.02)overZ=target;
      }
      const zc=overZ, travel=Math.min(14,Math.abs(target-overZ)*.3);
      // Height that fits the whole section (about 46 x 40 units) in view.
      const tan=Math.tan(THREE.MathUtils.degToRad(camera.fov/2));
      const height=Math.max(20/tan,23.5/(tan*camera.aspect))+travel;
      overPos.set(centerX(zc),WATER_Y+height,zc);
      camera.position.lerpVectors(flightPos,overPos,t);
      camera.position.y+=Math.sin(t*Math.PI)*6;
      camera.quaternion.slerpQuaternions(flightQuat,overQuat,t);
      bendZ=THREE.MathUtils.lerp(look.z,zc,t);
    }
    if(intro){
      intro.clock+=dt;
      const n=homeTitle.label.length, t=intro.clock;
      const typeEnd=INTRO.wait+INTRO.perChar*n, holdEnd=typeEnd+INTRO.hold;
      const typed=t<INTRO.wait?0:Math.min(n,Math.floor((t-INTRO.wait)/INTRO.perChar)+1);
      const cut=homeTitle.cuts[typed];
      clip.constant=-(typed?cut:homeTitle.cuts[0]+1);
      cursor.position.z=cut-.45;
      // Solid while typing, blinking while it waits.
      cursor.visible=t>=holdEnd?false:(typed>0&&typed<n)||Math.floor(t/.45)%2===0;
      // Fit the full name to about 72% of the screen width.
      const tan=Math.tan(THREE.MathUtils.degToRad(camera.fov/2));
      const height=(homeTitle.length/.72)/(2*tan*camera.aspect);
      introPos.set(homeTitle.x-homeTitle.height/2,homeTitle.y+height,homeTitle.z);
      flightPos.copy(camera.position);flightQuat.copy(camera.quaternion);
      const k=t<holdEnd?0:Math.min(1,(t-holdEnd)/intro.settle);
      const soft=k<.5?4*k*k*k:1-Math.pow(-2*k+2,3)/2;   // ease in-out
      camera.position.lerpVectors(introPos,flightPos,soft);
      camera.quaternion.slerpQuaternions(introQuat,flightQuat,soft);
      bendZ=THREE.MathUtils.lerp(homeTitle.z,bendZ,soft);
      if(k>=1)finishIntro();
    }
    bend.uBendZ.value=bendZ;
    // People on the trail keep moving; with reduced motion they stand still.
    if(!reducedMotion){animateTrail(dt);floatClock+=dt;animateFloat(floatClock);}
    renderer.render(scene,camera);
    if(!reducedMotion)schedule();
    else previous=0;
  };
  function schedule(){
    if(!disposed && !paused && !document.hidden && !frame)frame=requestAnimationFrame(render);
  }
  function resume(){
    cancelAnimationFrame(frame);previous=frame=0;schedule();
  }
  function resize(){
    const w=Math.max(1,container.clientWidth),h=Math.max(1,container.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,2));   // sharp on phones and high-DPI screens
    renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();
    // Resizing clears the canvas: draw again right away so there is no blank frame.
    if(!disposed&&!paused)renderer.render(scene,camera);
    previous=0;schedule();
  }
  const observer=new ResizeObserver(resize);
  observer.observe(container);
  canvas.addEventListener('pointerdown',down);
  canvas.addEventListener('pointerup',activate);
  canvas.addEventListener('pointercancel',cancel);
  canvas.addEventListener('pointermove',hover);
  document.addEventListener('visibilitychange',resume);
  resize();
  return {
    setProgress(p){wanted=clampProgress(p);schedule();},
    setReducedMotion(value){reducedMotion=Boolean(value);current=wanted;if(reducedMotion)finishIntro();resume();},
    /** Jump past the typing and settle quickly (any user input during the opening). */
    skipIntro(){
      if(!intro)return;
      const n=homeTitle.label.length, holdEnd=INTRO.wait+INTRO.perChar*n+INTRO.hold;
      if(intro.clock<holdEnd){intro.clock=holdEnd;intro.settle=1.2;}
      schedule();
    },
    get introPlaying(){return Boolean(intro);},
    setPaused(value){paused=Boolean(value);resume();},
    /** Look straight down on a section like a page (index), or return to flight (null). */
    setFocus(index){
      focusIndex=Number.isInteger(index)&&STOPS[index]?index:null;
      if(focusIndex!==null)focusShown=focusIndex;
      schedule();
    },
    dispose(){
      disposed=true;cancelAnimationFrame(frame);observer.disconnect();
      canvas.removeEventListener('pointerdown',down);canvas.removeEventListener('pointerup',activate);
      canvas.removeEventListener('pointermove',hover);canvas.removeEventListener('pointercancel',cancel);
      document.removeEventListener('visibilitychange',resume);
      const materials=new Set(),geometries=new Set();
      scene.traverse(obj=>{
        if(obj.geometry)geometries.add(obj.geometry);
        if(obj.material)for(const mat of [].concat(obj.material))materials.add(mat);
      });
      for(const g of geometries)g.dispose();
      for(const m of materials){m.map?.dispose();m.dispose();}
      renderer.dispose();canvas.remove();
    },
  };
}
