// A tap is a destination in the world, separate from held keys and fingers.
// Feed the usual steering and jump physics. Never spend a spell to move.
function makeTapTravel(button){
  let goal=null;
  const steering=held=>held.has('left')||held.has('right');
  function clear(){goal=null;}
  // Capture keeps the original button as the event target. Let the thumb
  // roll to the other arrow without lifting or touching a spell.
  function slide(e,current){
    if(e.pointerType!=='touch'||(current!=='left'&&current!=='right'))return;
    const b=document.elementFromPoint(e.clientX,e.clientY)?.closest('button');
    const next=b?.dataset.key||b?.dataset.act;
    if(next!==current&&(next==='left'||next==='right'))return next;
  }
  function tap(world,point){
    const {s,held}=world;
    if(s.miss||s.done||s.stun>0)return;
    const manual=steering(held);
    const sign=Math.sign(point.x-s.x);
    const step=manual||!sign||!s.floor?null:world.tapLanding(point,sign);
    const jump=manual||!!step||point.y<s.y-52;
    const x=step?Math.max(step.left+32,Math.min(point.x,step.right-32)):point.x;
    const dx=x-s.x;
    // Tapping straight above her is a vertical jump. With an arrow down,
    // the thumb on that arrow owns the direction, even after landing.
    goal=manual||Math.abs(dx)<32?null:{
      x,sign,room:s.room,until:s.t+Math.abs(dx)/300+1
    };
    function hop(){
      if(held.has('jump'))return;
      world.press('jump');
      world.release('jump');
    }
    // Only a tap on a real, adjacent landing gets a run-up. The sky is
    // always immediate. One gesture cannot queue a second jump or power.
    function planJump(landing){
      const runway=landing?Math.min((landing.edge-s.x)*sign-18,Math.abs(x-s.x)-218,landing.maxRun??Infinity):0;
      if(goal&&runway>12){
        goal.takeoff=s.x+sign*runway;
        goal.hop=hop;
      }else hop();
    }
    if(jump)planJump(step);
    else if(goal&&s.floor){
      // A short ledge can overhang the runway. After walking down, check
      // the same destination once, from the ground now under her feet.
      goal.from=s.floor;
      const height=s.y;
      goal.onDrop=()=>{
        if(s.y<=height)return;
        const next=world.tapLanding(point,sign);
        if(next)planJump(next);
      };
    }
    // A brief glint on the painted key acknowledges a tap before the
    // run-up finishes. No marker covers the target or intercepts input.
    if(button&&(jump||goal)){
      button(jump?'jump':sign<0?'left':'right')?.animate?.([
        {filter:'brightness(1.65) drop-shadow(0 0 6px #ffe496)'},{}
      ],{duration:270,easing:'ease-out'});
    }
  }
  function direction(s,held,brake){
    if(!goal)return 0;
    const remaining=(goal.x-s.x)*goal.sign;
    const v=Math.max(0,s.vx*goal.sign);
    // Let go early enough to coast to the tap, including while airborne.
    if(steering(held)||s.stun>0||s.miss||s.done||s.room!==goal.room||
       s.t>=goal.until||remaining<=Math.max(5,v*v/(2*brake))){
      clear();
      return 0;
    }
    if(goal.onDrop){
      if(s.vy<0)goal.onDrop=null;
      else if(s.floor&&s.floor!==goal.from){
        goal.onDrop();
        goal.onDrop=null;
      }
    }
    if(goal.hop){
      if(!s.floor)goal.hop=null;
      else if((s.x-goal.takeoff)*goal.sign>=0){
        goal.hop();
        goal.hop=null;
      }
    }
    return goal.sign;
  }
  return {tap,direction,clear,slide};
}
if(typeof module!=='undefined')module.exports=makeTapTravel;

;
// Sprite lighting study. Texels and the hand-fitted volumes share atlas coordinates.
// X points right, Y points up, Z points at the viewer. Only the surface normals
// change between the two renders. The flat pass uses (0,0,1) at every texel.
function canvas2d(width, height, options) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas.getContext('2d',options);
}

const subjects = {
  pebble: {sheet:'pebble', rect:[866,521,594,481], base:0.963, contact:0.38,
    note:'Follow the glint along Pebble’s curled horn, then watch the ridges on his paws.'},
  kettle: {sheet:'guardian', rect:[41,506,438,474], base:0.972, contact:0.50,
    note:'Follow the narrow glint down the neck and across the hammered copper.'},
  prism: {sheet:'guardian', rect:[1114,465,320,511], base:0.972, contact:0.50,
    note:'Watch the triangular faces take turns catching the light.'}
};

// Two box passes for a low-frequency relief and a narrow bevel on the carved details.
function blurField(a,w,h,r) {
  const t = new Float32Array(a.length), out = new Float32Array(a.length);
  function line(src,dst,start,stride,length) {
    const count = 2*r+1;
    let sum = src[start]*(r+1);
    for(let j=1;j<=r;j++) sum+=src[start+j*stride];
    for(let j=0;j<length;j++) {
      dst[start+j*stride] = sum/count;
      sum+=src[start+Math.min(length-1,j+r+1)*stride]-src[start+Math.max(0,j-r)*stride];
    }
  }
  for(let y=0;y<h;y++) line(a,t,y*w,1,w);
  for(let x=0;x<w;x++) line(t,out,x,w,h);
  return out;
}

// Shared by the studio and the glass renderer. The gold mounting is separate.
function prismFaces(){
  const t=[1278,478,0],l=[1170,659,0],r=[1386,657,0],b=[1278,857,0];
  const cap=[1278,574,53],west=[1230,633,59],swCorner=[1255,705,86],
        seCorner=[1303,730,73],east=[1339,642,56],mid=[1278,658,105];
  return [
    [t,l,west],[t,west,cap],[t,cap,east],[t,east,r],[l,west,swCorner],
    [l,swCorner,b],[b,swCorner,seCorner],[b,seCorner,r],[r,seCorner,east],
    [cap,west,mid],[west,mid,swCorner],[mid,swCorner,seCorner],
    [mid,seCorner,east],[cap,east,mid]
  ].map(([[x,y,z],q,v])=>{
    const dx=q[0]-x,dy=q[1]-y,dz=q[2]-z, ex=v[0]-x,ey=v[1]-y,ez=v[2]-z;
    const det=dx*ey-dy*ex;
    return {x,y,z,dx,dy,dz,ex,ey,ez,det,nx:(dy*ez-dz*ey)/det,ny:(dx*ez-dz*ex)/det};
  });
}

function makeSurface(atlas, kind, limit=448) {
  const info = subjects[kind], [sx,sy,sw,sh] = info.rect;
  const scale = Math.min(1, limit/Math.max(sw,sh));
  const w = Math.round(sw*scale), h = Math.round(sh*scale);
  const base = canvas2d(w,h), map = canvas2d(w,h);
  base.drawImage(atlas,sx,sy,sw,sh,0,0,w,h);
  const paint = base.getImageData(0,0,w,h);
  const a = paint.data, pixels = w*h;
  const alpha = new Float32Array(pixels), value = new Float32Array(pixels);
  const normal = new Float32Array(pixels*3), sheen = new Float32Array(pixels);
  const visible = [];
  for(let i=0;i<pixels;i++) {
    const j=i*4;
    alpha[i]=a[j+3]/255;
    if(alpha[i] < 0.025) continue;
    visible.push(i);
    value[i]=(a[j]*.26+a[j+1]*.57+a[j+2]*.17)/255 * alpha[i];
  }
  const detail = blurField(blurField(value,w,h,2),w,h,2);
  const outline = blurField(blurField(alpha,w,h,7),w,h,6);
  const relief = blurField(blurField(value,w,h,6),w,h,5);
  const mapImage = map.createImageData(w,h);

  const faces=kind==='prism'?prismFaces():[];

  let u,v,nx,ny,nz,gloss,fine;
  function slope(i,step) {
    return (outline[i-step]-outline[i+step])*3.6 +
      fine*((detail[i-step]-detail[i+step])*1.68+(relief[i-step]-relief[i+step])*2.55);
  }
  // Feather local domes toward their boundaries to avoid circular seams.
  function dome(cx,cy,rx,ry,depth=1,weight=1,shine) {
    const x = (u-cx)/rx, y = (cy-v)/ry, d=x*x+y*y;
    if (d>=1) return;
    const mix = Math.min(1,(1-d)*4.6)*weight;
    nx += (x*depth-nx)*mix; ny += (y*depth-ny)*mix;
    nz += (Math.sqrt(1-d)-nz)*mix;
    if(shine!==undefined) gloss += (shine-gloss)*mix;
  }
  for(const i of visible) {
    const x=i%w, y=Math.floor(i/w), p=i*4;
    u=sx+(x+.5)*sw/w; v=sy+(y+.5)*sh/h;
    nx=ny=0; nz=1; fine=1;
    if(kind==='pebble'){
      gloss=.09;
      // A softer stone body and overlapping scales, polished horns and crystal tips.
      dome(1182,865,256,147,.8);
      dome(1370,827,73,113,.9);
      dome(1347,744,93,74,.95,1,.21);
      dome(1344,741,62,45,-.7,1,.35);
      dome(1073,846,103,130,.86);
      dome(1028,846,57,112,.85,.86,.17);
      dome(975,920,62,60);
      dome(1190,908,69,72);
      dome(1168,968,63,37);
      dome(1084,859,55,89);
      dome(1078,904,52,50);
      dome(1068,960,67,38,.85);
      dome(947,806,61,49); dome(929,775,42,44);
      dome(1053,663,130,115,.96);
      dome(1024,706,102,61,.87);
      dome(995,682,36,22,.75,.94,.19);
      // Keep eye highlights painted. Broad light should leave the expression intact.
      dome(984,646,26,37,.5,.84,.05);
      dome(1075,675,39,38,.5,.88,.05);
      dome(1023,586,71,42,1.12,.95,.52);
      dome(1183,641,63,46,1.03,1,.54);
      dome(1245,658,34,43,.94,.83,.49);
      if(v<616 && a[p+2]>a[p]*1.03) gloss=.32;
    } else if(kind==='kettle') {
      gloss=.49;
      nx=(u-259)/215; ny=(778-v)/153;
      nz=Math.sqrt(Math.max(.05,1-nx*nx-ny*ny));
      if(v<661) {
        nx=(u-260)/(55+.005*(v-592)**2);
        ny=(v-596)/93;
        nz=Math.sqrt(Math.max(.06,1-nx*nx));
      }
      if(v<565) {
        const k=(u-260)/83, m=(541-v)/23;
        if(k*k+m*m<.67){ nx=-k; ny=-m; nz=.6; gloss=.04; }
        else {nx=k*.58;ny=m;nz=.63;}
      }
      dome(258,784,67,72,.63,.88);
      dome(141,740,46,35,.68,.9);dome(409,727,43,37,.69,.87);
      dome(139,845,51,42,.72,.9);dome(372,823,53,41,.65,.87);
      dome(117,916,35,35); dome(259,943,32,32); dome(400,916,35,36);
      if(a[p]>a[p+1]*1.65 && a[p+2]<60) gloss*=.46;
    } else {
      gloss=.45; nx=(u-1278)/171; ny=(880-v)/107; nz=.98;
      dome(1278,884,43,40); dome(1206,869,44,33); dome(1350,869,44,33);
      if(v<862) for(const face of faces){
        const du=u-face.x, dv=v-face.y;
        const m=(du*face.ey-dv*face.ex)/face.det, k=(dv*face.dx-du*face.dy)/face.det;
        if(m<0 || k<0 || m+k>1)continue;
        nx=face.nx;ny=face.ny;nz=1; fine=.10;gloss=.93;break;
      }
    }
    // Small relief from the painted carvings, smoothed to suppress noise.
    const dx = (x>0 && x<w-1)?1:0, dy = (y>0 && y<h-1)?w:0;
    nx+=slope(i,dx); ny-=slope(i,dy);
    const inv=1/Math.sqrt(nx*nx+ny*ny+nz*nz);
    const m=mapImage.data;
    normal[i*3]=nx*inv; normal[i*3+1]=ny*inv; normal[i*3+2]=nz*inv;
    m[p]=127.5*(1+nx*inv); m[p+1]=127.5*(1+ny*inv);m[p+2]=127.5*(1+nz*inv);
    m[p+3]=a[p+3]; sheen[i]=gloss;
  }
  map.putImageData(mapImage,0,0);

  // Cache all texture work. No canvas readbacks, geometry building or pixel
  // allocations inside the animation loop. Approximate linear RGB with gamma 2.
  const lit = [canvas2d(w,h),canvas2d(w,h)];
  const buffers = lit.map(c=>c.createImageData(w,h));
  const xy = new Float32Array(pixels*2);
  for(const i of visible){
    xy[i*2]=(i%w-w/2)/h; xy[i*2+1]=(h/2-Math.floor(i/w))/h;
    buffers[0].data[i*4+3]=buffers[1].data[i*4+3]=a[i*4+3];
  }
  function illuminate(lx,ly,light,glints) {
    const flat=buffers[0].data, shaped=buffers[1].data;
    const lz=.57, [red,green,blue]=light, shine=glints?1:0;
    for(let j=0;j<visible.length;j++) {
      const i=visible[j], k=i*3, p=i*4, x=lx-xy[2*i], y=ly-xy[2*i+1];
      const d2=x*x+y*y+lz*lz, inv=1/Math.sqrt(d2), z=lz*inv;
      const power=1.76/(.88+d2*.82), half=1/Math.sqrt(2+2*z);
      const facing=(normal[k]*x+normal[k+1]*y+normal[k+2]*lz)*inv;
      const lo=255*255*sheen[i]*power*shine;
      const angle=Math.max(0,(facing+normal[k+2])*half);
      // Matching Blinn-Phong specular model, evaluated once per normal.
      let g0=(z+1)*half, g1=angle;
      g0*=g0; g0*=g0; g0*=g0; g0*=g0; g0*=g0;
      g1*=g1; g1*=g1; g1*=g1; g1*=g1; g1*=g1;
      const spec0=lo*g0*g0, spec1=facing<=0?0:lo*g1*g1;
      const kd0=power*z, kd1=power*Math.max(0,facing);
      const cr=a[p]*a[p], cg=a[p+1]*a[p+1], cb=a[p+2]*a[p+2];
      flat[p]=Math.sqrt(cr*.39 + red*((cr+1100)*kd0+spec0));
      flat[p+1]=Math.sqrt(cg*.41 + green*((cg+1150)*kd0+spec0));
      flat[p+2]=Math.sqrt(cb*.51 + blue*((cb+1350)*kd0+spec0));
      shaped[p]=Math.sqrt(cr*.39 + red*((cr+1100)*kd1+spec1));
      shaped[p+1]=Math.sqrt(cg*.41 + green*((cg+1150)*kd1+spec1));
      shaped[p+2]=Math.sqrt(cb*.51 + blue*((cb+1350)*kd1+spec1));
    }
    lit[0].putImageData(buffers[0],0,0);
    lit[1].putImageData(buffers[1],0,0);
  }
  return {info,w,h,illuminate,flat:lit[0].canvas,shaped:lit[1].canvas,map:map.canvas,
    material:{paint:a,normal,sheen,visible,alpha}};
}

;
// Sunwheel • surrogate for a cut crystal, fitted to the painted rim.
// Trace the stationary cut once. During playback only the light and the image
// sampled through it move. No full-frame readback, blur or tracing per frame.
function makeGlass(atlas) {
  const [sx,sy,w,h] = subjects.prism.rect;
  const layer=canvas2d(w,h), result=layer.createImageData(w,h);
  layer.drawImage(atlas,sx,sy,w,h,0,0,w,h);
  const paint=layer.getImageData(0,0,w,h).data, dst=result.data;
  const front=prismFaces();
  // A shallower, mirrored pavilion behind the visible facets. Coordinates are
  // in painting pixels with +Y down, +Z toward the player.
  const rear=front.map(f=>({
    x:2556-f.x, y:f.y, z:-.74*f.z, dx:-f.dx, dy:f.dy, dz:-.74*f.dz,
    ex:-f.ex, ey:f.ey, ez:-.74*f.ez, det:-f.det, nx:.74*f.nx, ny:-.74*f.ny
  }));
  const all=front.concat(rear);
  for(const [i,f] of all.entries()){
    const scale=(i<front.length?-1:1)/Math.hypot(f.nx,f.ny,1);
    // Interior normal, facing the incoming ray at exit.
    f.a=scale*f.nx; f.b=-scale*f.ny; f.c=scale;
    f.dist=f.a*f.x+f.b*f.y+f.c*f.z;
  }

  function trace(x,y,z,f,ior) {
    // Enter at normal camera incidence, refract again on the back or bounce
    // internally. Stop trapped rays after four reflections.
    const eta=1/ior, into=-f.c;
    const gain=Math.sqrt(1-eta*eta*(1-into*into))-eta*into;
    let dx=gain*f.a, dy=gain*f.b, dz=-eta+gain*f.c;
    let count=0, length=0;
    for(;count<5;count++){
      let face=null, d=1e6, cos=0;
      for(let k=0;k<all.length;k++){
        const q=all[k];
        const dot=dx*q.a+dy*q.b+dz*q.c;
        if(dot>-.00001)continue;
        const hit=(q.dist-q.a*x-q.b*y-q.c*z)/dot;
        if(hit<=.00001 || hit>=d)continue;
        const u=x+hit*dx-q.x,v=y+hit*dy-q.y;
        const s=(u*q.ey-v*q.ex)/q.det,t=(v*q.dx-u*q.dy)/q.det;
        if(s<-.00001 || t<-.00001 || s+t>1.00001)continue;
        d=hit;face=q;cos=-dot;
      }
      if(!face)break;
      x+=dx*d;y+=dy*d;z+=dz*d;length+=d;
      const k=1-ior*ior*(1-cos*cos);
      if(k>0){
        const g=ior*cos-Math.sqrt(k);
        dx=ior*dx+g*face.a;dy=ior*dy+g*face.b;dz=ior*dz+g*face.c;
        break;
      }
      dx+=2*cos*face.a;dy+=2*cos*face.b;dz+=2*cos*face.c;
    }
    // The environment is a painting, so use a finite curved projection even
    // for rays that would leave through the side or toward the viewer.
    const range=(dz>0?320:260)/(.67+Math.abs(dz));
    return {x:x-1278+dx*range,y:y-658+dy*range,dx,dy,dz,count,length};
  }

  const capacity=44000;
  const pixel=new Uint32Array(capacity);
  const field=()=>new Float32Array(capacity);
  const posX=field(),posY=field(),u=field(),v=field(),rx=field(),ry=field(),bx=field(),by=field();
  const vx=field(),vy=field(),vz=field(),weight=field(),rim=field(),seam=field();
  const cut=new Uint8Array(capacity),reflections=field();
  const clamp=x=>Math.min(1,Math.max(0,x));
  const limit=x=>Math.min(48,Math.max(-48,x));
  let n=0;
  for(let row=0;row<h;row++)for(let col=0;col<w;col++) {
    const x=col+sx+.5,y=row+sy+.5;
    // Do not relight the gold outline, the lotus petals or their engraved feet here.
    const X=x-1278,Y=y-658;
    const edge=(1-Math.abs(X)/101.4-Math.abs(Y)/(Y<0?169:192))*88;
    if(edge<=0 || y>=851)continue;
    let f=null,d=0,depth=0;
    for(let j=0;j<front.length;j++) {
      const q=front[j], xx=x-q.x, yy=y-q.y;
      const s=(xx*q.ey-yy*q.ex)/q.det,t=(yy*q.dx-xx*q.dy)/q.det;
      if(s<0||t<0||s+t>1)continue;
      f=q;cut[n]=j; depth=q.z+s*q.dz+t*q.ez;
      d=Math.min(s*Math.abs(q.det)/Math.hypot(q.ex,q.ey),t*Math.abs(q.det)/Math.hypot(q.dx,q.dy),
        (1-s-t)*Math.abs(q.det)/Math.hypot(q.dx-q.ex,q.dy-q.ey));
      break;
    }
    if(!f)continue;
    const red=trace(x,y,depth,f,1.462),green=trace(x,y,depth,f,1.50),blue=trace(x,y,depth,f,1.558);
    const p=(row*w+col)*4;
    pixel[n]=p;
    posX[n]=X;posY[n]=Y;
    u[n]=green.x-X; v[n]=green.y-Y;
    // Bound the color fringe at critical angles, where one wavelength can
    // escape through an entirely different facet.
    rx[n]=limit(red.x-green.x);ry[n]=limit(red.y-green.y);
    bx[n]=limit(blue.x-green.x);by[n]=limit(blue.y-green.y);
    vx[n]=green.dx;vy[n]=green.dy;vz[n]=green.dz;
    weight[n]=Math.max(.54,1.08-.00098*green.length);
    reflections[n]=Math.min(1,green.count*.34);
    seam[n]=Math.exp(-d*1.6);
    rim[n]=Math.exp(-edge*.21);
    dst[p+3]=Math.round(255*clamp(edge/1.65));
    n++;
  }
  const specular=new Float32Array(front.length);
  let env,envW,envH,envX,envY,unit;
  function setEnvironment(texture,x,y,scale) {
    env=texture.data;envW=texture.width;envH=texture.height;
    envX=x;envY=y;unit=scale;
  }
  // Mirror samples at the edges of a narrow portrait view.
  function texel(x,y) {
    let a=x*unit+envX,b=y*unit+envY;
    if(a<0||a>=envW)a=envW-Math.abs(Math.abs(a)%(2*envW)-envW);
    if(b<0||b>=envH)b=envH-Math.abs(Math.abs(b)%(2*envH)-envH);
    return ((Math.min(envH-1,b|0)*envW+Math.min(envW-1,a|0))<<2);
  }
  const raise8=x=>{x*=x;x*=x;return x*x};
  function shade(lampX,lampY,bend,dispersion) {
    const inv=1/Math.hypot(lampX,lampY,.71);
    const lx=lampX*inv,ly=lampY*inv,lz=.71*inv;
    const hh=1/Math.sqrt(2+2*lz);
    const split=bend*dispersion;
    for(let k=0;k<front.length;k++){
      const f=front[k];
      const nf=Math.max(0,-hh*(lx*f.a+ly*f.b+(lz+1)*f.c));
      const flash=raise8(nf);
      specular[k]=flash*flash*(.27+flash*flash*.92);
    }
    for(let i=0;i<n;i++){
      const p=pixel[i],j=cut[i],f=front[j];
      const xx=posX[i]+bend*u[i],yy=posY[i]+bend*v[i];
      const R=env[texel(xx+rx[i]*split,yy+ry[i]*split)];
      const G=env[texel(xx,yy)+1];
      const B=env[texel(xx+bx[i]*split,yy+by[i]*split)+2];
      const facing=-f.a*lx-f.b*ly-f.c*lz;
      // The moving lamp grazes different escape directions as it passes.
      const flash=raise8(Math.max(0,vx[i]*lx+vy[i]*ly+vz[i]*lz));
      const lit=specular[j],inner=flash*flash;
      const intensity=weight[i]*(.78+.17*facing+.25*inner);
      const dark=reflections[i];
      const P=.14+.13*(1-dark)+.07*facing;
      const purple=.5+.5*f.a,teal=.5-.5*vy[i];
      const spark=(.46+lit+flash)*seam[i]+rim[i]*(.34+lit);
      const highlight=(lit*.78+flash*.31+inner*.59+spark)*206;
      const tint=split*(.27+.73*dark);
      // The original paint supplies inclusions and a trace of violet body color.
      // Brighter values only occur at bevels, reflected lights and selected facets.
      dst[p]  =R*intensity*(.83+.24*purple)+paint[p]*P+highlight+39*tint*purple;
      dst[p+1]=G*intensity*(.94+.21*teal)+paint[p+1]*P+highlight*(1.04-.08*purple)+tint*teal*53;
      dst[p+2]=B*intensity*.96+paint[p+2]*P+highlight*.96+32+tint*(26+32*purple);
    }
    layer.putImageData(result,0,0);
    return layer.canvas;
  }
  return {setEnvironment,shade};
}

;
// Directional backlight for a painted character. Use the actual sun position
// projected by the camera. Palette and occlusion come from the original atlas.
function makeSunlight(model){
  const {w,h,material}=model,{paint,normal,sheen,alpha,visible}=material;
  const lit=canvas2d(w,h), bloom=canvas2d(w,h), shadow=canvas2d(w,h);
  const lightPixels=lit.createImageData(w,h), glowPixels=bloom.createImageData(w,h);
  const p=lightPixels.data,g=glowPixels.data;
  const shadowPixels=shadow.createImageData(w,h), s=shadowPixels.data;
  for(const i of visible){
    const j=4*i;
    s[j]=38; s[j+1]=17; s[j+2]=59; s[j+3]=paint[j+3];
    p[j+3]=paint[j+3];
  }
  const hard=canvas2d(w,h);
  hard.putImageData(shadowPixels,0,0);
  shadow.filter='blur(12px)';shadow.drawImage(hard.canvas,0,0);shadow.filter='none';
  const edge=blurField(alpha,w,h,2), wide=blurField(blurField(alpha,w,h,5),w,h,6);
  const halo=canvas2d(w+64,h+64);
  let cache='';
  function shade(dirX,dirY,rimPower=1,fill=1,details=true){
    const d=Math.hypot(dirX,dirY)||1, ux=dirX/d, uy=dirY/d;
    const key=[Math.round(ux*34),Math.round(uy*34),rimPower,fill,details].join('/');
    if(cache===key)return;
    cache=key;
    const step=amt=>Math.round(ux*amt)+Math.round(-uy*amt)*w;
    const d1=step(2.65),d2=step(7),d3=step(17),d4=step(38),d5=step(64);
    const power=1/Math.hypot(1,.42), lx=ux*power, ly=uy*power,lz=-.42*power;
    const half=1/Math.sqrt(2+2*lz);
    for(const i of visible){
      const j=i*4,k=i*3;
      const x=(i%w)/w,y=((i/w)|0)/h;
      const nx=normal[k],ny=normal[k+1],nz=normal[k+2];
      const side=nx*lx+ny*ly, facing=side+nz*lz;
      const outside=1-(edge[i+d1]??0),near=1-(edge[i+d2]??0);
      const broad=1-(wide[i+d3]??0);
      // A raised paw can catch light but must also cast shade on the belly.
      const access=1-.40*(wide[i+d4]??0)-.30*(wide[i+d5]??0);
      const thin=(.76*outside+.57*near+.35*broad)*(.48+.52*access);
      const transmission=thin*(.86+.28*Math.max(0,side));
      const wrap=Math.max(0,.23+facing)*(.52+access*.48);
      const facingSky=Math.max(0,.26+side);
      let shine=Math.max(0,(facing+nz)*half);
      shine*=shine;shine*=shine;shine*=shine;shine*=shine;
      const highlight=(details?shine*(.12+sheen[i]*1.45):0)*(.66+access*.34);
      const slope=ux*(x-.48)+uy*(.56-y);
      const warm=Math.max(0,.37+slope);
      const bounce=(1-Math.max(0,ny))*(.21+.55*y);
      // Warm, softly wrapped sunlight at the contour. A broad sky and a
      // secondary bounce off the meadow leave the painted face legible.
      const keyLight=fill*(wrap*.86+.22*warm+.094*facingSky);
      const edgeLight=rimPower*transmission;
      const sparkle=fill*highlight*228;
      const r=paint[j], green=paint[j+1], b=paint[j+2];
      const soft=fill*(.94+.14*bounce);
      p[j]=r*(soft+keyLight*.73)+fill*(7+16*bounce+12*warm)+edgeLight*232+sparkle;
      p[j+1]=green*(soft+.52*keyLight)+fill*(3+9*bounce+6*warm)+edgeLight*157+sparkle*.82;
      p[j+2]=b*(.945+.14*fill+.17*keyLight)+fill*(4+3*bounce)+edgeLight*67+sparkle*.44;
      g[j]=255;g[j+1]=173;g[j+2]=54;
      g[j+3]=paint[j+3]*Math.min(.94,edgeLight*.97+.54*highlight);
    }
    lit.putImageData(lightPixels,0,0);bloom.putImageData(glowPixels,0,0);
    // Halo is cached at sprite resolution, including space outside its edges.
    halo.clearRect(0,0,w+64,h+64);
    halo.filter='blur(4px)';halo.drawImage(bloom.canvas,32,32);
    halo.globalAlpha=.68;halo.filter='blur(13px)';halo.drawImage(bloom.canvas,32,32);
    halo.filter='none';halo.globalAlpha=1;
  }
  function cast(c,x,foot,width,height,sunX,sunY){
    const dir=(x-sunX)/(Math.abs(x-sunX)+Math.max(1,foot-sunY)*.38);
    // Pin all three feet. Project the head and the tail across the ground.
    c.save();c.translate(x,foot);
    c.transform(1,0,-dir*.55,-.056,0,0);
    c.globalAlpha=.32;
    c.drawImage(shadow.canvas,-width/2,-height*model.info.base,width,height);
    c.restore();
  }
  function draw(c,x,y,width,height) {
    c.drawImage(lit.canvas,x,y,width,height);
    c.save();c.globalCompositeOperation='screen';c.globalAlpha=.81;
    const bx=width*32/w,by=height*32/h;
    c.drawImage(halo.canvas,x-bx,y-by,width+2*bx,height+2*by);
    c.restore();
  }
  return {shade,cast,draw};
}

;
function pool(c,x,y,rx,ry,color,strength){
  if(rx<=0||ry<=0||strength<=0)return;
  c.save();c.translate(x,y);c.scale(rx,ry);
  const g=c.createRadialGradient(0,0,0,0,0,1);
  g.addColorStop(0,color);g.addColorStop(.35,color+'79');g.addColorStop(1,color+'00');
  c.globalAlpha*=Math.min(1,strength);
  c.fillStyle=g;c.fillRect(-1,-1,2,2);c.restore();
}
function twinkle(c,x,y,r,angle,col,alpha=1){
  if(alpha<.005)return;
  c.save();c.translate(x,y);c.rotate(angle);c.globalCompositeOperation='screen';
  c.globalAlpha*=Math.min(1,alpha);
  pool(c,0,0,r*1.65,r*1.65,col,.47);
  pool(c,0,0,r*.39,r*.39,'#fff4df',.84);
  for(let i=0;i<4;i++){
    c.rotate(Math.PI/4);
    const k=(i%2===0?.46:1)*(i===3?1.3:1);
    c.scale(k,k);
    const g=c.createLinearGradient(-r,0,r,0);
    g.addColorStop(0,col+'00');g.addColorStop(.5,'#fffde8');g.addColorStop(1,col+'00');
    c.fillStyle=g;c.beginPath();c.moveTo(-r,0);
    c.quadraticCurveTo(-.1*r,.015*r,0,.116*r);c.quadraticCurveTo(.1*r,.015*r,r,0);
    c.quadraticCurveTo(.1*r,-.015*r,0,-.116*r);c.quadraticCurveTo(-.1*r,-.015*r,-r,0);c.fill();
    c.scale(1/k,1/k);
  }
  c.restore();
}
// Scattering from the sun has a broad penumbra. The large uneven gaps
// come from cloud cover and finer detail fades with the distance.
let solarMist;
function sunMist(){
  if(solarMist)return solarMist;
  const size=640,c=canvas2d(size,size),pixels=c.createImageData(size,size);
  const n=2048,mask=new Float32Array(n+1),tau=2*Math.PI;
  for(let i=0;i<n;i++){
    const a=tau*i/n;
    const cover=.52+.25*Math.sin(7*a+.6)+.135*Math.sin(13*a-1)+.09*Math.sin(2*a);
    const fine=.50+.21*Math.cos(33*a-3)+.16*Math.sin(53*a)+.085*Math.sin(114*a+.5)+.045*Math.sin(137*a-3.2);
    const cloud=Math.max(0,.67+.37*Math.sin(14*a+.4)+.32*Math.cos(26*a-.8));
    mask[i]=Math.min(1,cover*cloud*(.14+1.21*fine*fine));
  }
  mask[n]=mask[0];
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const u=(x+.5)*2/size-1,v=(y+.5)*2/size-1,r=Math.sqrt(u*u+v*v);
    if(r>=1)continue;
    const a=(.5+Math.atan2(v,u)/tau)*n,k=a|0;
    const scatter=mask[k]+(mask[k+1]-mask[k])*(a-k);
    const tint=(1-r)*(1-r)*Math.min(1,r*11)*(.86+.14*Math.cos(13*u+18*v+.45*Math.sin(v*42)));
    const i=(y*size+x)*4;
    pixels.data[i]=255;pixels.data[i+1]=227;pixels.data[i+2]=146;
    pixels.data[i+3]=Math.round(130*tint*scatter);
  }
  c.putImageData(pixels,0,0);
  solarMist=c.canvas;
  return solarMist;
}
// Sample a volume of unevenly lit dust once. A near-white core, a broad
// scattered glow and a dispersed transmission share the same soft falloff.
// The light has a finite aperture. Its color fans out with distance.
function beamTextures(){
  let seed=96837;
  const random=()=>((seed=Math.imul(1664525,seed)+1013904223|0)>>>0)/4294967296;
  const noise=new Float32Array(128*128);
  for(let i=0;i<noise.length;i++)noise[i]=random();
  function cloud(x,y){
    let a=Math.floor(x),b=Math.floor(y),u=x-a,v=y-b;
    u*=u*(3-2*u);v*=v*(3-2*v);
    const k=(a&127)+((b&127)<<7),j=((a+1)&127)+((b&127)<<7);
    const lo=noise[k]*(1-u)+noise[j]*u,hi=noise[(k+128)&16383]*(1-u)+noise[(j+128)&16383]*u;
    return lo+(hi-lo)*v;
  }
  const w=832,h=432;
  const beam=canvas2d(w,h),plain=canvas2d(w,h);
  const rgb=beam.createImageData(w,h),mist=plain.createImageData(w,h);
  const palette=[
    [255,73,83],[255,132,63],[255,207,87],[255,237,158],[167,255,138],
    [70,255,218],[67,209,255],[98,134,255],[155,103,255],[241,129,245]
  ];
  const gauss=x=>Math.exp(-x*x);
  const tanh=x=>Math.tanh(1.32*Math.max(0,x));
  for(let i=0;i<w;i++){
    const s=(i+.5)/w,width=.054+.94*s;
    const fog=.93-.47*s;
    const end=Math.min(1,(1-s)*2.2);
    const taper=end*end*(3-2*end)*Math.min(1,s*60);
    for(let j=0;j<h;j++){
      const v=(j+.5)/h*2-1;
      const p=(j*w+i)*4;
      const plume=cloud(s*4,3.9*v+55)+.52*cloud(12*s,15*v)+.24*cloud(37*s,39*v);
      const turbulence=(plume-.88)*.066;
      const y=v/width;
      const path=y+turbulence;
      const grit=.902+.196*random();
      const density=(.41+.65*plume)*grit;
      // Vary intensity across the fan like light leaving several polished
      // facets. Neighboring wavelengths overlap to keep the bands luminous.
      const ray=cloud(1.12*s+12,10.55*path)+.26*cloud(2.9*s,34.5*path);
      const lobe=.97*gauss((path+.30)*6)+.89*gauss((path-.17)*7)+.66*gauss((path-.46)*9);
      const light=(.245+.80*ray+.32*lobe)*fog*density*taper;
      const f=Math.min(1,Math.max(0,path*.87+.49))*(palette.length-1);
      const k=Math.min(palette.length-2,Math.floor(f)),b=f-k;
      const shape=gauss(path*1.91)*.71 + .26*gauss(path*3.05)+.18*gauss(path*1.42);
      const scatter=.17*gauss(v/(.14+.83*s))*density*taper;
      const white=.47*gauss(path*3.6)*Math.exp(-s*5)*taper;
      const softEdge=Math.min(1,(1-Math.abs(v))*9);
      const rayPower=light*shape;
      for(let a=0;a<3;a++){
        const color=(palette[k][a]*(1-b)+palette[k+1][a]*b)/255;
        rgb.data[p+a]=255*tanh(color*rayPower+scatter*(.3+.68*color)+white)*softEdge;
      }
      rgb.data[p+3]=255;
      const center=v/.93+turbulence+.024*Math.sin(s*6);
      const flare=(gauss(center*7.4)*.52+gauss(center*3.8)*.25+gauss(center*1.73)*.13);
      const rad=flare*density*(.83+cloud(s*2,center*16)*.28)*(.38+.62*Math.sin(s*Math.PI)**.58)*Math.min(1,s*28,(1-s)*29);
      mist.data[p]=255*tanh(rad);
      mist.data[p+1]=255*tanh(rad*.85);
      mist.data[p+2]=255*tanh(rad*.57);
      mist.data[p+3]=255;
    }
  }
  beam.putImageData(rgb,0,0);plain.putImageData(mist,0,0);
  return {spectrum:beam.canvas,plain:plain.canvas};
}

function makeRays(){
  const {spectrum,plain}=beamTextures();
  const hue=['#ff757d','#ffa953','#ffea92','#b8ff9f','#58ffee','#5acaff','#9c87ff','#ef8fff'];
  const fract=t=>t-Math.floor(t);
  // Only the dust within the light volume brightens. It drifts independently
  // of the lamp so steering the beam lights fresh particles.
  function scatter(c,x,y,theta,distance,radius,k,t,split,opacity){
    const cs=Math.cos(theta),sn=Math.sin(theta);
    const span=distance+radius;
    for(let i=0;i<286;i++){
      const px=(fract(i*.618034+.006*t)-.5)*span*2;
      const py=(fract(i*.414213-.016*t+.018*Math.sin(t*1.42+i))-.5)*span*2;
      const z=(px*cs+py*sn)/distance,lat=py*cs-px*sn;
      if(z<.025||z>1)continue;
      const off=lat/(radius*(.17+.85*z));
      if(Math.abs(off)>.8)continue;
      const q=(1-off*off)*Math.sin(z*Math.PI)*(.58+.38*Math.sin(i*34+t*2.7));
      const col=split>.14?hue[Math.round(7*Math.min(1,Math.max(0,off+.5)))]:'#ffedbb';
      const r=Math.max(1,k)*(.7+2.9*q);
      pool(c,x+px,y+py,r*2.5,r*2.5,col,q*opacity*.70);
      pool(c,x+px,y+py,r*.7,r*.7,'#fffcde',q*opacity*1.65);
    }
  }
  function render(c,x,y,height,sourceX,sourceY,bend,spread,time,floor,amount,ledge=Infinity){
    if(amount<=0)return;
    const k=height/511,cx=x+4*k,cy=y-62.5*k;
    const angle=Math.atan2(cy-sourceY,cx-sourceX);
    const sep=spread*bend;
    const out=angle+(Math.cos(angle)>=0?1:-1)*bend*(.178+.034*Math.sin(time*1.07));
    function hit(theta){
      const a=Math.cos(theta),b=Math.sin(theta);
      const t=k/(Math.abs(a)/101+Math.abs(b)/(b<0?172:190));
      return [cx+t*a,cy+t*b];
    }
    const [inX,inY]=hit(angle+Math.PI),[ox,oy]=hit(out);
    const dx=sourceX-inX,dy=sourceY-inY;
    const distance=Math.hypot(dx,dy);
    const power=amount*Math.min(1,Math.max(0,(Math.hypot(cx-sourceX,cy-sourceY)-height*.17)/(height*.35)));
    if(power<.001)return;
    c.save();c.globalCompositeOperation='screen';
    const stamp=(texture,ox,oy,theta,len,half,opacity)=>{
      if(opacity<.002)return;
      c.save();c.translate(ox,oy);c.rotate(theta);c.globalAlpha*=Math.min(1,opacity);
      c.drawImage(texture,0,-half,len,half*2);c.restore();
    };
    // A veil of warm air before the glass, with a glancing valley of shadow.
    const breath=.93+.07*Math.sin(time*1.22);
    const reach=k*56+.068*distance;
    stamp(plain,sourceX,sourceY,angle,distance,reach,power*.69*breath);
    stamp(plain,sourceX,sourceY,angle-.019,distance,reach*1.84,power*.23);
    stamp(plain,sourceX,sourceY,angle+.009,distance,reach*.38,power*.31);
    scatter(c,sourceX,sourceY,angle,distance,reach,k,time,0,power);
    c.globalAlpha=Math.min(1,power);
    pool(c,inX,inY,97*k,90*k,'#ffb644',.65);
    pool(c,inX,inY,35*k,33*k,'#ffe889',.74);
    stamp(plain,inX,inY,angle,Math.hypot(inX-cx,inY-cy),k*51,power*.53);
    pool(c,cx,cy,81*k,70*k,'#83edff',.34);
    c.globalAlpha=1;
    const sa=Math.sin(out),rise=floor-oy;
    const depth=sa>.012&&rise>0?rise/sa:1e8;
    const length=Math.min(height*1.76,depth*1.23);
    const half=length*(.126+.30*sep)+12*k;
    const blend=Math.min(1,sep*2.35);
    stamp(spectrum,ox,oy,out,length,half,power*blend);
    stamp(spectrum,ox,oy,out+.026*Math.sin(time*.73),length*.93,half*1.37,power*.34*blend);
    stamp(plain,ox,oy,out,length*.85,half*.82,power*(.92-.77*blend));
    // A ghost reflection from another face, much dimmer than the first.
    stamp(spectrum,cx,cy,out+.19*bend,length*.48,half*.61,power*.23*blend);
    scatter(c,ox,oy,out,length,half,k,time*.84+37,sep,power);
    for(let i=0;i<hue.length;i++){
      const q=i/(hue.length-1)-.5,theta=out+q*sep*.41;
      if(Math.sin(theta)<.07)continue;
      const reach=rise/Math.sin(theta);
      if(reach>height*1.64||reach<0)continue;
      const hitX=ox+reach*Math.cos(theta);
      const coverage=Math.max(0,Math.min(1,(ledge-Math.abs(hitX-x))/(k*82)));
      if(!coverage)continue;
      const lit=coverage*Math.min(1,power*(1-reach/(height*1.64))*1.86)*(.38+.62*blend);
      const col=blend>.12?hue[i]:'#fff0cd';
      // Broken pools of projected color repeat in polished stone.
      c.save();c.translate(hitX,floor+5*k*Math.sin(q*4+time*.57));c.rotate(-.075*Math.cos(theta));
      pool(c,0,0,k*(72+reach/height*36),22*k,col,lit*.72);
      pool(c,8*k,1*k,57*k,5.3*k,col,lit*.91);
      pool(c,-16*k,-4*k,21*k,2*k,'#fff4d7',lit*.43);
      for(let j=0;j<7;j++){
        const z=i*1.366+j*2.5;
        const amp=.5+.48*Math.sin(z+time*1.42);
        pool(c,35*k*Math.cos(z+time*.13),18*k*Math.sin(j*4.32+time*.21),
          k*(3.3+9*amp),k*(.94+1.6*amp),col,lit*amp*.59);
      }
      c.restore();
    }
    c.globalAlpha=Math.min(1,power);
    pool(c,ox,oy,112*k,95*k,'#7dd9ff',.48);
    pool(c,ox,oy,55*k,49*k,'#f6afff',.68);
    pool(c,ox,oy,20*k,18*k,'#fffdf3',.91);
    twinkle(c,inX,inY,k*24,time*.11,'#ffec9b',.69);
    twinkle(c,ox,oy,k*(27+7*Math.sin(time*3)),time*.09,'#f3faff',.79);
    c.restore();
  }
  return render;
}
function atmosphere(c,w,h,time,sunX,sunY,opacity,beams){
  c.save();c.globalCompositeOperation='screen';c.globalAlpha=opacity;
  const radius=h*.66;
  pool(c,sunX,sunY,radius,radius,'#ffa643',.53);
  pool(c,sunX,sunY,h*.28,h*.28,'#ffca55',.67);
  pool(c,sunX,sunY,h*.107,h*.107,'#ffe598',.97);
  pool(c,sunX,sunY,h*.042,h*.042,'#fffde2',1);
  if(beams){
    const air=sunMist();
    c.translate(sunX,sunY);
    c.rotate(.038*Math.sin(time*.39));
    c.globalAlpha=opacity*(.76+.14*Math.cos(.67*time));
    c.drawImage(air,-radius,-radius,radius*2,radius*2);
    c.rotate(.91+.054*Math.sin(time*.26));
    c.globalAlpha=opacity*(.34+.08*Math.sin(.46*time));
    c.drawImage(air,-h*.48,-h*.48,h*.96,h*.96);
  }
  c.restore();
}
function motes(c,w,h,t,color){
  c.save();c.globalCompositeOperation='screen';
  for(let i=0;i<56;i++){
    const z=1+Math.cos(3.6*i),p=1.84*i;
    const x=w*((.9417*i+.019*Math.sin(p+t*.47)+1)%1),y=h*((.2149*i-.009*(1+z)*t+1000)%1);
    const v=(.5+.49*Math.sin(t*1.45+p))*(.36+.32*z);
    const r=h*.003*(.72+z);
    pool(c,x,y,r,r,color,.66*v);
    pool(c,x,y,.36*r,.36*r,'#fffde6',v);
  }
  c.restore();
}

;
// Painted scenery is split at real silhouettes. The same distances drive
// the gray preview, the camera projection and the position of the sun.
// Each path is in the original 1672 x 941 landscape, from far to near.
const landscapes = {
  valley: {
    image:'valley',sun:[213,161], foot:.86, anchor:.51,
    planes:[
      [.02,'M0 0H1672V941H0Z'],
      [.13,'M0 271L57 269 105 277 164 278 222 284 274 274 349 282 419 276 479 262 554 278 597 282 641 277 723 285 824 314 891 279 918 247 995 216 1035 188 1091 157 1280 187 1380 199 1449 194 1489 213 1540 210 1584 222 1628 201 1672 200V941H0Z'],
      [.25,'M0 301Q98 331 170 355L260 375 328 346 430 336 480 311 526 311 602 324 666 305 719 310 781 330 842 318 879 291 922 250 969 234 1017 175 1044 160 1070 122 1090 118 1114 94 1135 96 1169 129 1188 139 1212 137 1259 95 1272 89 1290 93 1352 135 1411 177 1457 196 1508 208 1546 243 1607 242 1672 223V941H0Z'],
      [.36,'M0 371Q108 379 211 414L275 433 352 393 422 374 461 345 513 330 534 316 560 317 604 318 645 311 668 315 747 322 807 349 837 333 860 313 913 304 942 282 984 281 1017 258 1051 255 1078 264 1135 251 1176 239 1208 241 1240 236 1302 249 1326 257 1360 247 1396 234 1428 241 1465 258 1506 242 1571 265 1614 250 1672 231V941H0Z'],
      [.49,'M0 401L43 402 70 408 130 411 183 418 211 432 329 461 458 437 526 408 572 380 658 365 690 368 733 385 780 377 819 392 856 373 921 367 944 359 990 358 1006 350 1065 344 1110 333 1166 336 1206 360 1244 359 1284 335 1356 320 1431 303 1477 294 1519 312 1565 317 1630 317 1672 298V941H0Z'],
      [.61,'M0 430L38 452 71 438 112 455 179 456 242 489 293 505 351 502 391 490 430 501 517 490 591 457 672 439 705 446 728 468 745 481 792 467 837 465 864 462 910 454 957 425 1001 397 1040 396 1067 415 1117 445 1143 466 1186 473 1218 450 1259 439 1310 420 1335 425 1357 396 1370 420 1439 429 1480 445 1497 439 1540 401 1593 386 1641 368 1672 363V941H0Z'],
      [.73,'M0 483L62 493 107 500 146 495 202 531 227 530 293 561 335 576 372 552 418 556 452 544 491 551 526 542 579 553 632 540 697 539 746 545 799 560 826 578 918 585 951 569 961 545 959 512Q1075 500 1208 510L1248 491 1301 476 1350 484 1400 477 1439 486 1490 478 1534 451 1595 447 1672 429V941H0Z'],
      [.86,'M0 553Q135 580 277 621T538 647Q642 657 740 645T970 668Q1134 704 1258 652L1357 620 1407 592 1471 574 1519 562 1594 540 1672 500V941H0Z'],
      [1,'M0 678Q340 781 724 764T1256 731Q1500 719 1672 647V941H0Z']
    ]
  },
  sunset:{
    image:'terrace',sun:[1139,241],foot:.865,anchor:.45,
    planes:[
      [.02,'M0 0H1672V941H0Z'],
      [.14,'M0 185L377 175 419 177 443 184 484 174 515 190 557 176 614 171 640 159 666 176 690 182 724 204 755 201 792 210 850 222 888 216 931 226 968 233 1014 233 1065 237 1112 251 1187 247 1240 236 1287 227 1339 231 1390 226 1672 215V941H0Z'],
      [.25,'M0 376L475 256 530 258 597 255 667 294 764 272 780 274 811 256 845 272 894 287 950 296 991 278 1033 282 1077 286 1123 310 1164 282 1204 271 1262 298 1389 236 1496 220 1672 229V941H0Z'],
      [.39,'M1112 421L1166 392 1249 366 1281 343 1300 309 1320 297 1333 260 1366 238 1364 219Q1322 96 1398 36L1440 8 1534 4 1582 30 1616 76 1637 137 1625 201 1609 234 1618 258 1641 281 1672 304V941H1160Z'],
      [.49,'M0 551L562 438 681 385 753 395 795 411 852 410Q1027 444 1181 406L1213 379 1256 371 1293 395 1357 375 1456 380 1516 360 1587 386 1672 407V941H0Z'],
      [.62,'M0 0H439L437 109 414 131 412 184 449 202 476 219 491 270 505 275 572 287 688 306 835 331 909 333 925 360 935 425 960 501 996 526 1079 537 1223 493 1387 454 1573 424 1672 440V941H0Z'],
      [.79,'M0 548L96 555 160 552 226 564 328 565 426 559 516 565 645 565 748 582 842 594 914 598 1057 575 1288 552 1354 557 1441 516 1491 494 1580 476 1672 443V941H0Z'],
      [.9,'M0 573L83 551 141 554 195 583 238 576 292 590 367 574 451 590 586 609 768 619 933 611 1142 600 1320 620 1403 602 1526 609 1598 571 1672 567V941H0Z'],
      [1,'M0 619L114 634 176 648 187 680 286 696 383 705 405 729 484 723 567 733 677 753 732 785 769 841 964 864 1167 796 1310 742 1400 735 1455 693 1496 667 1579 648 1672 599V941H0Z']
    ]
  }
};

// Fill hidden pixels behind a nearer silhouette from its own distant plate,
// never from the foreground. Only a thin guard band is required for this pan.
function prepareLandscape(info, image) {
  const w=image.naturalWidth,h=image.naturalHeight;
  const source=canvas2d(w,h);
  source.drawImage(image,0,0);
  const paint=source.getImageData(0,0,w,h);
  const map=canvas2d(w,h), labels=info.planes.map(([z])=>Math.round(z*255));
  const count=w*h,fields=new Uint8Array(count),mask=canvas2d(w,h,{willReadFrequently:true});
  const raster=map.createImageData(w,h);
  // Resolve coverage within each band. Blending depth values across a
  // silhouette would strand single pixels on an unrelated moving plane.
  mask.scale(w/1672,h/941);
  for(let k=1;k<info.planes.length;k++){
    mask.clearRect(0,0,1672,941);
    mask.fill(new Path2D(info.planes[k][1]),'evenodd');
    const coverage=mask.getImageData(0,0,w,h).data;
    for(let j=0;j<count;j++)if(coverage[4*j+3]>=128)fields[j]=k;
  }
  for(let j=0;j<count;j++){
    const i=j*4;
    raster.data[i]=raster.data[i+1]=raster.data[i+2]=labels[fields[j]];
    raster.data[i+3]=255;
  }
  map.putImageData(raster,0,0);
  const queue=new Int32Array(count),distance=new Uint8Array(count);
  const rgb=new Uint32Array(paint.data.buffer);
  const plates=[];
  for(let k=0;k<labels.length;k++){
    const z=info.planes[k][0];
    // Include the largest diagonal separation this camera can expose.
    const pad=Math.ceil((w*.034+h*.018)*(1-z))+3;
    const colors=new Uint32Array(count);
    let minX=w,maxX=0,minY=h,maxY=0,first=0,last=0;
    distance.fill(255);
    for(let i=0;i<count;i++){
      if(fields[i]>k)continue;
      // At a three-way join the farther layer must compete for hidden
      // coverage too, or the middle layer smears into open sky.
      if(fields[i]===k){
        const x=i%w,y=(i/w)|0;
        minX=Math.min(x,minX);maxX=Math.max(x,maxX);minY=Math.min(y,minY);maxY=Math.max(y,maxY);
        colors[i]=rgb[i];
      }
      distance[i]=0;
      if(fields[i-w]>k||fields[i+w]>k||fields[i-1]>k||fields[i+1]>k)queue[last++]=i;
    }
    while(first<last){
      const i=queue[first++],d=distance[i]+1;
      if(d>pad)break;
      for(let j=0;j<4;j++){
        const q=i+(j===0?-w:j===1?w:j===2?-1:1);
        if(distance[q]!==255||fields[q]<=k)continue;
        if((j===2&&i%w===0)||(j===3&&i%w===w-1))continue;
        distance[q]=d;colors[q]=colors[i];queue[last++]=q;
      }
    }
    // Diffuse the newly exposed sky and haze inward from the painted
    // contour. This keeps individual pixels from growing into long lines.
    // Work in wavefront order, leaving every original texel untouched.
    const ring=[-w-1,-w,1-w,-1,1,w-1,w,w+1];
    for(let j=0;j<last;j++){
      const i=queue[j],d=distance[i];
      if(!d||!colors[i]||i%w===0||i%w===w-1)continue;
      let r=0,g=0,b=0,n=0;
      for(let s=0;s<8;s++){
        const p=i+ring[s],ink=colors[p];
        if(!ink||distance[p]>=d)continue;
        r+=ink&255;g+=(ink>>>8)&255;b+=(ink>>>16)&255;n++;
      }
      if(n>1)colors[i]=0xff000000|(Math.round(b/n)<<16)|(Math.round(g/n)<<8)|Math.round(r/n);
    }
    const x=Math.max(0,minX-pad),y=Math.max(0,minY-pad);
    const c=canvas2d(Math.min(w,maxX+pad+1)-x,Math.min(h,maxY+pad+1)-y);
    c.putImageData(new ImageData(new Uint8ClampedArray(colors.buffer),w,h),-x,-y);
    plates.push({pic:c.canvas,z,x,y});
  }
  function project(W,H,panX,panY,mode='motion'){
    const scale=Math.max(W*1.095/w,H*1.055/h);
    const anchor=info.sun[0]/1672,side=anchor<.5?.147:.772;
    const x=Math.max(W-w*scale*.965,Math.min(-w*scale*.035,W*side-anchor*w*scale));
    const y=Math.max(H-h*scale*.98,Math.min(-h*scale*.02,(H-h*scale)*.235));
    const dx=panX*scale*w*.034,dy=panY*scale*h*.018;
    const motion=mode==='motion';
    const sunX=x+anchor*w*scale+(motion?.02*dx:0),sunY=y+info.sun[1]/941*h*scale+(motion?.02*dy:0);
    return {sunX,sunY,x,y,scale,dx,dy,mode};
  }
  function draw(c,camera,skyMotion){
    const {x,y,scale,dx,dy,mode}=camera;
    c.save();c.translate(x,y);c.scale(scale,scale);
    if(mode==='motion'){
      // A full painting behind the planes guarantees solid antialiased edges.
      c.drawImage(image,0,0);
      for(const p of plates){
        c.drawImage(p.pic,p.x+dx*p.z/scale,p.y+dy*p.z/scale);
        if(skyMotion&&p===plates[0])skyMotion(c);
      }
    }else c.drawImage(mode==='map'?map.canvas:image,0,0);
    c.restore();
  }
  return {draw,project,map:map.canvas};
}

;
// Background motion is attached to landscape planes. A static camera is
// useful for separating the movement of water and air from camera parallax.
function skyFlight(c,t,place){
  c.save();
  const dusk=place==='sunset';
  // Thin cloud wisps in the high sky. Nearer mountain silhouettes occlude them.
  for(let j=0;j<6;j++){
    const x=((j*393+72+t*7)%2230)-240;
    pool(c,x,134+Math.sin(j*1.6)*104,245,26,'#fff2db',.125);
  }
  const size=dusk?4:6, speed=dusk?56:71;
  const lead=((t*speed+(dusk?1302:704))%2080)-128;
  for(let i=0;i<size;i++){
    const phase=i*2.157, s=10+4*Math.sin(phase);
    const x=lead-i*31+7*Math.sin(t*.73+phase),y=(dusk?177:224)+62*Math.sin(x*.0041+t*.19)+15*Math.cos(phase)+10*Math.sin(t*1.23+phase);
    const beat=Math.sin(t*8.6+phase)*Math.max(0,Math.min(1,Math.sin(t*1.08+phase)*2+.72))-.22;
    c.save();c.translate(x,y);c.scale(s,s);c.rotate(.16*Math.cos(t*1.45+phase));
    c.fillStyle=dusk?'#522b4fc9':'#232547b7';
    c.beginPath();c.moveTo(-.82,.31*beat-.24);
    c.quadraticCurveTo(-.34,.61*beat-.41,0,-.1);
    c.quadraticCurveTo(.32,.61*beat-.38,.89,.62*beat-.24);
    c.quadraticCurveTo(.41,.66*beat-.22,.16,.068);
    c.quadraticCurveTo(.04,.15,-.15,.03);
    c.quadraticCurveTo(-.41,.57*beat-.28,-.82,.31*beat-.24);c.fill();
    c.restore();
  }
  c.restore();
}
function animateLandscape(c,cam,place,t){
  function plane(z){
    c.setTransform(cam.scale,0,0,cam.scale,offsetX+cam.x+cam.dx*z,offsetY+cam.y+cam.dy*z);
  }
  const transform=c.getTransform(),offsetX=transform.e,offsetY=transform.f;
  function river(x,y,w,h,count,tint){
    for(let j=0;j<count;j++){
      const phase=j*3.237, q=(.5+.5*Math.sin(phase*8.6+t*(1.45+j%5)))**4;
      const px=x+(j*.61803%1-.5)*w+Math.sin(t*1.75+j)*5;
      const py=y+h*(j*.87246%1-.5)+1.75*Math.sin(phase+t*1.58);
      if(q<.04)continue;
      c.globalAlpha=.22+q*.77;
      const len=2+q*7;
      c.fillStyle=tint;c.beginPath();c.ellipse(px,py,len,.35+q*.88,.05*Math.sin(phase),0,Math.PI*2);c.fill();
      if(j%4===0){
        pool(c,px,py,len*3,4,tint,q*.42);
        if(j%8===0)twinkle(c,px,py,7*q,.04,tint,q);
      }
    }
    c.globalAlpha=1;
  }
  function fall(x,y,width,height,drift,count){
    for(let j=0;j<count;j++){
      const k=(j*.7236+t*(.72+.16*(j%4))*(height>66?.53:1.86))%1;
      const dx=x+(j*.61803%1)*width,dy=y+height*k*k;
      const p=Math.sin(k*Math.PI),len=Math.min(height*(1-k*k),k*height*.31);
      c.globalAlpha=.68*p;c.strokeStyle=j%2?'#e4fbff':'#8ce9ff';c.lineWidth=.8+(j%4)*.45;
      c.beginPath();c.moveTo(dx+k*drift,dy);c.quadraticCurveTo(dx+k*drift+1,dy+len*.27,dx+k*drift+len*drift/height,dy+len);c.stroke();
      const v=(j*.391+t*.72)%1;
      c.globalAlpha=1;
      pool(c,dx+drift+Math.sin(j)*v*16,y+height-v*height*.43,9+v*15,5+v*9,'#dbf4ff',.27*Math.sin(v*Math.PI));
    }
  }
  c.save();c.globalCompositeOperation='screen';
  if(place==='valley'){
    plane(.36);fall(1210,274,13,60,-4,12);river(1217,255,40,9,14,'#fcffdf');
    plane(.49);fall(1062,386,25,19,-6,7);fall(1078,419,24,19,6,8);
    river(232,440,41,10,12,'#ffedbf');
    plane(.61);river(282,515,51,17,22,'#ffde8f');
    // A wisp of smoke from each of two chimneys, carried into the valley.
    for(const [baseX,baseY] of [[1274,464],[1398,444]])for(let i=0;i<13;i++){
      const q=(t*.183+i/13)%1;
      const x=baseX+36*q*q+Math.sin(t*1.32+q*7+baseX)*5*q;
      pool(c,x,baseY-69*q,4+20*q,6+9*q,'#ffeed3',.24*(1-q));
    }
    plane(.73);fall(1108,583,145,35,4,35);
    river(1157,648,190,41,59,'#ffe397');river(627,606,101,11,13,'#b5fcff');
  }else{
    plane(.62);fall(558,339,23,191,-3,16);fall(527,384,9,115,-7,9);
    plane(.39);
    const k=.5+.5*Math.cos(t*1.85);
    pool(c,1492,117,111,98,'#ffaf34',.21+k*.28);
    twinkle(c,1492,117,26+k*28,t*.12,'#ffe998',.65+.35*k);
    for(let j=0;j<7;j++){
      const a=j*1.8+t*.38,va=Math.max(0,Math.cos(t*1.86+j*5.1));
      twinkle(c,1491+Math.cos(a)*106,125+Math.sin(a)*98,va*9,a,'#ffe8aa',va*.92);
    }
    plane(1);
    river(295,800,112,29,29,'#ffa354');river(453,865,159,35,34,'#ffe678');
    fall(14,607,88,32,-3,12);fall(74,657,76,43,4,9);fall(41,706,51,61,-5,13);
    for(let i=0;i<18;i++){
      const q=(t*.19+i/18)%1;
      pool(c,119+69*q*q+27*Math.sin(t*1.26+i),672-233*q,47+54*q,38+35*q,'#ffbc70',.10*Math.sin(q*Math.PI));
    }
    plane(.9);
    pool(c,885+155*Math.cos(t*.45),657,139,13,'#fee7a7',.27+.11*Math.sin(t*2));
  }
  c.restore();
  // A broad soft moving patch of shade, confined to the far side of the meadow.
  if(place==='valley'){
    c.save();plane(.86);
    pool(c,718+682*Math.sin(.28*t),785+19*Math.sin(t*.39),470,78,'#463261',.135);
    c.restore();
  }
}
function foregroundLife(c,w,h,t,place,strength){
  c.save();c.globalAlpha=strength;
  motes(c,w,h,t,'#ffe784');
  // Sparse loose petals, progressively nearer, drifting with the same breeze.
  const petals=place==='sunset';
  for(let j=0;j<(petals?14:8);j++){
    const s=(h/630)*(1.45+(j%4)*.64),phase=j*2.79;
    const x=((j*.6991+t*(.017+.004*s))%1.12-.06)*w;
    const y=(.26+.78*((j*.368+t*.046)%1)+.043*Math.sin(t*1.67+phase))*h;
    c.save();c.translate(x,y);c.rotate(phase+t*1.46+.61*Math.sin(phase+t*2));
    c.scale(s,s*(.21+.82*Math.abs(Math.sin(phase+t*2.17))));
    c.fillStyle=petals?'#ffcbc2d9':'#fff3c7d3';
    c.beginPath();c.moveTo(-1.8,0);c.quadraticCurveTo(.55,-1.76,1.84,.3);
    c.quadraticCurveTo(-.12,1.31,-1.8,0);c.fill();c.restore();
  }
  c.restore();
}

// Hold the roots on the ledge. The flower tips and the visitor follow the
// same motion at the instant it lands. Wings slow and fold while it feeds.
function wildflowers(c,art,w,h,foot,pan,t,animated,place){
  const narrow=w/h<1.32;
  const width=Math.min(w*.29,h*.415),s=width/663;
  const x=w-width*.27+pan*.58,y=foot+width*.10;
  const wind=animated?.028*Math.sin(t*1.57)+.017*Math.sin(t*2.5):0;
  c.save();c.translate(x,y);c.rotate(wind-.075);
  c.drawImage(art,590,790,663,392,-width/2,-391*s,width,392*s);
  const stem=c.getTransform().transformPoint(new DOMPoint(-88*s,-267*s));
  c.restore();
  if(!animated)return;
  const phase=t%11.8;
  const progress=Math.min(1,Math.max(0,(phase-1.5)/8.1));
  const lift=Math.sin(progress*Math.PI)**2;
  const px=stem.x-width*lift*(.60+.32*Math.cos(1.46*t))+.024*width*Math.sin(t*4)*lift;
  const py=stem.y-width*(.035+lift*(.58+.32*Math.sin(t*1.97)))+.033*width*lift*Math.sin(t*6.1);
  const size=Math.min(h*.028,w*.021)*(narrow?1.14:1);
  const flap=.5+.5*Math.sin(37*t+Math.sin(4*t));
  const open=.14+.14*Math.sin(t*2.45)**2+lift*(.13+.56*flap);
  c.save();c.resetTransform();c.translate(px,py);
  c.rotate(.42*Math.cos(t*1.46)*lift-.31);
  c.scale(size,size);
  const amber=place==='valley';
  c.fillStyle='#40283d';c.beginPath();c.ellipse(0,0,.084,.42,0,0,Math.PI*2);c.fill();
  for(const dir of [-1,1]){
    c.save();c.transform(dir*open,dir*.12-.21*(1-open),0,1,0,0);
    const ink=c.createLinearGradient(0,.38,1,-.63);
    ink.addColorStop(0,amber?'#fa6213':'#4236ab');
    ink.addColorStop(.52,amber?'#ffae27':'#31dffe');
    ink.addColorStop(.78,amber?'#ffed94':'#dbfffa');
    ink.addColorStop(.84,'#633152');ink.addColorStop(1,'#361e44');
    c.fillStyle=ink;c.strokeStyle='#402846';c.lineWidth=.053;
    c.beginPath();c.moveTo(.01,.1);c.bezierCurveTo(.19,-.38,.64,-.94,1.11,-.77);
    c.bezierCurveTo(1.1,-.34,1.07,.045,.54,.18);
    c.bezierCurveTo(.89,.59,.25,.91,.015,.24);c.closePath();c.fill();c.stroke();
    c.lineWidth=.028;c.beginPath();c.moveTo(.04,.16);c.lineTo(.56,.19);
    c.moveTo(.05,.075);c.quadraticCurveTo(.55,-.3,.94,-.47);c.stroke();
    c.fillStyle='#fffbcb';c.beginPath();c.arc(.88,-.54,.086,0,Math.PI*2);c.fill();
    c.restore();
  }
  c.restore();
}

;
// Each rigid painted piece attaches to a pivot in its parent bone's frame.
(() => {
  const {sin,cos,PI,atan2,acos,hypot,min,max}=Math;
  const clamp=(x,a=0,b=1)=>min(b,max(a,x));
  const mix=(a,b,k)=>a+(b-a)*k;
  // Measure the grip and the centre of the spell independently for each painting.
  // The same crop supplies the player's hand, casting origin and button.
  const wands={
    bubble:{x:72,y:28,w:315,h:560,grip:237,palm:440,gem:165,scale:.145,light:'#ff9fe9'},
    ice:{x:475,y:16,w:306,h:572,grip:628,palm:440,gem:171,scale:.149,light:'#a1e6ff'},
    water:{x:852,y:0,w:368,h:588,grip:1025,palm:440,gem:156,scale:.185,light:'#51fffa'},
    luck:{x:64,y:604,w:348,h:608,grip:225,palm:1054,gem:754,scale:.14,light:'#90ffd2'},
    fire:{x:482,y:589,w:283,h:630,grip:620,palm:1054,gem:765,scale:.146,light:'#ff973d'},
    gold:{x:841,y:589,w:372,h:630,grip:1028,palm:1054,gem:758,scale:.148,light:'#ffe458'}
  };
  function wandKind(s){
    if(s.wandKind)return s.wandKind;
    if(s.type==='luck')return 'luck';
    if(s.friend)return s.type==='star'?'bubble':s.type;
    return s.cleared?'bubble':'star';
  }
  function paintWand(c,sheet,p){
    c.drawImage(sheet,p.x,p.y,p.w,p.h,p.x-p.grip,p.y-p.palm,p.w,p.h);
  }
  window.dragonWands={kind:wandKind,update(button,images,s){
    const kind=wandKind(s),p=wands[kind],sheet=images['dragon-wands.png'];
    if(!sheet||button.dataset.wand===kind)return;
    const icon=button.querySelector('i'),switched=!!button.dataset.wand;
    button.dataset.wand=kind;
    icon.replaceChildren();
    icon.classList.toggle('equipped',!!p);
    if(!p)return;
    const tile=document.createElement('canvas');
    tile.width=tile.height=192;
    const c=tile.getContext('2d');
    c.translate(96,96);c.rotate(.72);c.scale(.32,.32);
    c.translate(0,p.palm-p.y-p.h/2);
    paintWand(c,sheet,p);
    icon.append(tile);
    if(switched&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
      const flash=tile.cloneNode();
      flash.getContext('2d').drawImage(tile,0,0);
      flash.className='wandReveal';
      flash.onanimationend=()=>flash.remove();
      icon.append(flash);
    }
  }};
  class Bone {
    constructor(x,y,r=0) { this.x=x; this.y=y; this.r=r; }
    child(x,y,r=0) {
      const c=cos(this.r), s=sin(this.r);
      return new Bone(this.x+x*c-y*s,this.y+x*s+y*c,this.r+r);
    }
  }
  // Share Splash's precomposited sheet across the stage and HUD portraits.
  // The extra alpha pass keeps the halo from stacking at overlapping joints.
  const waterSheets=new WeakMap(),waterScale=.375;
  function waterSheet(image){
    if(!image)return;
    if(waterSheets.has(image))return waterSheets.get(image);
    const sheet=document.createElement('canvas');
    sheet.width=(image.naturalWidth||image.width)*waterScale;
    sheet.height=(image.naturalHeight||image.height)*waterScale;
    const g=sheet.getContext('2d');
    function paintSheet(){
      g.imageSmoothingQuality='high';
      g.setTransform(waterScale,0,0,waterScale,0,0);
      g.globalCompositeOperation='source-over';
      g.drawImage(image,0,0);
      g.globalCompositeOperation='destination-in';
      g.drawImage(image,0,0);
    }
    paintSheet();
    sheet.addEventListener('contextrestored',paintSheet);
    waterSheets.set(image,sheet);
    return sheet;
  }
  window.makeActors=(c,images)=>{
    const sheet=images['dragon-wands.png'];
    const hero=images['cast-hero.png'], hatchling=images['cast-dragon.png'], ice=images['cast-ice.png'];
    const water=waterSheet(images['cast-water.png']);
    const gold=window.makeGoldenBoots?.(hero);
    // [sheet, source rectangle, pivot on sheet]. The face swaps share a joint.
    const ruby=images['ruby-head.png'],mantle=images['star-mantle.png'];
    const parts={
      crowned:[ruby,0,0,887,887,522,739],
      crownedBlink:[ruby,887,0,887,887,1409,739],
      starDress:[mantle,20,40,706,817,414,676],
      cape:[mantle,730,70,1025,750,1663,157],
      hair:[hero,830,30,464,337,1220,168],
      face:[hero,25,20,391,333,255,330],
      blink:[hero,442,23,384,331,665,331],
      dress:[hero,42,388,363,399,230,699],
      sleeve:[hero,96,834,222,306,219,927],
      arm:[hero,516,816,231,338,586,879],
      leg:[hero,930,801,231,241,1044,857],
      knee:[hero,1003,985,122,101,1065,1037],
      shaft:[hero,450,438,164,241,537,645],
      boot:[hero,450,623,271,127,537,645],
    };
    const dragons={
      bubble:{
        laugh:[hatchling,38,3,459,347,220,262],
        breath:[hatchling,528,3,459,347,710,262],
        squeeze:[hatchling,1043,3,459,347,1228,262],
        wing:[hatchling,10,357,522,318,491,500],
        chest:[hatchling,571,373,416,350,778,547],
        tail:[hatchling,1056,350,437,364,1390,412],
        paw:[hatchling,137,760,300,216,219,893],
        pad:[hatchling,634,733,258,265,765,868]
      },
      ice:{
        laugh:[ice,35,1,445,337,248,258],
        breath:[ice,545,1,451,337,760,258],
        squeeze:[ice,1057,1,461,337,1272,258],
        wing:[ice,8,349,499,326,465,503],
        chest:[ice,574,342,383,349,770,515],
        tail:[ice,1066,343,449,347,1421,425],
        paw:[ice,117,739,307,240,213,893],
        pad:[ice,603,697,297,295,716,786]
      },
      water:{
        laugh:[water,3,3,500,337,258,242,waterScale],
        breath:[water,515,3,500,337,770,242,waterScale],
        squeeze:[water,1027,3,500,337,1282,242,waterScale],
        wing:[water,2,344,504,340,458,474,waterScale],
        chest:[water,576,350,385,334,768,513,waterScale],
        tail:[water,1021,343,509,341,1446,402,waterScale],
        paw:[water,102,735,321,211,195,852,waterScale],
        pad:[water,615,691,274,315,742,783,waterScale]
      }
    };
    // Shade far limbs once. Reapplying canvas filters per limb costs a
    // full compositing pass, even if the camera has moved off that ledge.
    const shaded=new Map();
    function attach(name,pivot,sx,sy=sx,angle=0,shade=false) {
      const part=typeof name==='string'?parts[name]:name;
      const [sheet,u,v,a,b,x,y,sample=1]=part;
      c.save();
      c.translate(pivot.x,pivot.y);
      c.rotate(pivot.r+angle);
      c.scale(sx,sy);
      if(name==='knee'){
        c.beginPath();c.ellipse(0,0,44,46,0,0,PI*2);c.clip();
      }
      if(shade){
        if(!shaded.has(part)){
          const tile=document.createElement('canvas');
          tile.width=Math.ceil(a*.35);tile.height=Math.ceil(b*.35);
          const k=tile.getContext('2d');
          k.imageSmoothingQuality='high';
          k.drawImage(sheet,u*sample,v*sample,a*sample,b*sample,0,0,tile.width,tile.height);
          k.globalCompositeOperation='source-atop';
          k.fillStyle='#26104140';k.fillRect(0,0,tile.width,tile.height);
          tile.addEventListener('contextrestored',()=>shaded.delete(part),{once:true});
          shaded.set(part,tile);
        }
        c.drawImage(shaded.get(part),u-x,v-y,a,b);
      }else c.drawImage(sheet,u*sample,v*sample,a*sample,b*sample,u-x,v-y,a,b);
      c.restore();
    }
    function closed(t,times,span=.05) {
      return times.some(start=>Math.abs(t-start)<span);
    }
    const elemental={
      star:{edge:'#a34523',shade:'#f38724',light:'#ffdb45',shine:'#fff6a2'},
      bubble:{edge:'#863063',shade:'#f443ae',light:'#ff92d6',shine:'#ffecfe'},
      ice:{edge:'#4234a4',shade:'#5964ff',light:'#91abff',shine:'#d9fcff'},
      water:{edge:'#045386',shade:'#00a4cd',light:'#23f8e0',shine:'#d4fff7'}
    };
    const tau=2*PI;
    function gradient(x,y,u,v,...stops){
      const g=c.createLinearGradient(x,y,u,v);
      stops.forEach((color,i)=>g.addColorStop(i/(stops.length-1),color));
      return g;
    }
    function gleam(x,y,r,color,alpha){
      const g=c.createRadialGradient(x,y,0,x,y,r);
      g.addColorStop(0,color);g.addColorStop(.36,color+'87');g.addColorStop(1,color+'00');
      c.save();c.globalAlpha*=alpha;c.fillStyle=g;
      c.fillRect(x-r,y-r,2*r,2*r);c.restore();
    }
    function dot(x,y,r,color){
      c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,tau);c.fill();
    }
    function outline(color,width){
      c.lineWidth=width;c.strokeStyle=color;c.stroke();
    }
    function twinkle(x,y,r,color){
      c.save();c.translate(x,y);c.scale(r*.76,r);
      c.beginPath();c.moveTo(0,-1);c.quadraticCurveTo(.1,-.11,1,0);
      c.quadraticCurveTo(.1,.11,0,1);c.quadraticCurveTo(-.1,.11,-1,0);
      c.quadraticCurveTo(-.1,-.11,0,-1);c.fillStyle=color;c.fill();c.restore();
    }
    // Ten facets catch the light as the setting turns.
    function gem(r,p,rotation){
      c.save();c.rotate(rotation);c.lineJoin='round';
      const x=[],y=[];
      c.beginPath();
      for(let i=0;i<10;i++){
        const a=i*PI/5, length=i%2?.50*r:r;
        x.push(length*sin(a));y.push(-length*cos(a));c.lineTo(x[i],y[i]);
      }
      c.closePath();
      outline('#693548',r*.45);outline(gradient(0,-r,0,r,'#fffacf','#ffc454','#bc6723','#ffe794'),r*.32);
      c.fillStyle=p.light;c.fill();
      for(let i=0;i<10;i++){
        const j=(i+1)%10;
        c.beginPath();c.moveTo(0,0);c.lineTo(x[i],y[i]);c.lineTo(x[j],y[j]);c.closePath();
        c.fillStyle=i%2?p.shade:p.shine;c.fill();
      }
      gleam(0,0,r*.75,p.shine,.93);
      twinkle(0,-.06*r,.42*r,'white');c.restore();
    }
    function wand(grip,type,t,fire){
      const p=elemental[type];
      c.save();c.translate(grip.x,grip.y);c.rotate(grip.r);
      const art=sheet&&wands[type];
      if(art){
        const tip=(art.palm-art.gem)*art.scale;
        gleam(tip,0,33+18*fire,art.light,.54+.09*sin(t*5)+fire*.32);
        c.save();c.rotate(PI/2);c.scale(art.scale,art.scale);
        paintWand(c,sheet,art);c.restore();
        twinkle(tip+6,-9,3+2.7*cos(5*t)+4*fire,'#fff');
        if(type==='water'){
          for(let i=0;i<3;i++){
            const u=(t*1.15+i/3)%1;
            const x=tip+13+17*u, y=-14-16*sin(PI*u)+5*i;
            const r=sin(PI*u)*(2.6+fire);
            dot(x,y,r+0.1,'#64eeff');dot(x+.4,y-.7,r*.54,'#fff');
          }
        }
        c.restore();return;
      }
      c.lineCap='round';c.lineJoin='round';
      const brass=gradient(0,-2.3,0,2.3,'#fff9bd','#ffdb6a','#ae5721','#ffe58a');
      c.beginPath();c.moveTo(-11,0);c.lineTo(33,0);
      outline('#512633',6.3);outline(brass,4.75);
      c.beginPath();c.moveTo(-8,0);c.lineTo(22,0);
      outline('#763e37',3.35);outline('#dc8152',1.25);
      for(let i=8;i<=21;i+=6){
        c.beginPath();c.moveTo(i,-2);c.lineTo(i+2,2);outline(brass,1.85);
      }
      dot(-11,0,4.1,'#783944');dot(-11,0,3.25,brass);dot(-11,0,1.86,p.shade);
      dot(-11.55,-.63,.86,'white');
      c.translate(42,0);
      gleam(0,0,24+16*fire,p.light,.46+.09*sin(t*5)+fire*.33);
      for(const sign of [-1,1]){
        c.save();c.scale(1,sign);
        c.beginPath();c.moveTo(-20,0);c.bezierCurveTo(-11,0,-16,7,-5,8);
        c.bezierCurveTo(-11,13,-13,5,-9,5);
        outline('#703238',3.94);outline('#f09c34',2.64);outline('#ffed99',1.12);c.restore();
      }
      dot(-15,0,3.4,'#803830');dot(-15,0,2.6,brass);dot(-15,0,1.48,p.light);
      gem(10+fire*1.8,p,.31+.06*sin(4*t));
      twinkle(3.4,-6.4,3.5+2.6*cos(5*t),'#fff');
      for(let i=0;i<4;i++){
        const u=(t*1.24+i*.25)%1;
        const a=2.4*i+t*.93,r=11+u*(10+13*fire);
        twinkle(r*cos(a),r*sin(a),(.15+sin(PI*u))*(2.5+3*fire),i%2?p.shine:'white');
      }
      c.restore();
    }
    function pearl(x,y,r){
      c.save();c.translate(x,y);c.scale(r,r);
      const film=c.createRadialGradient(-.12,-.2,.08,0,0,1);
      film.addColorStop(0,'#eba7ff21');film.addColorStop(.55,'#bd7fe663');
      film.addColorStop(.81,'#ff92ddaa');film.addColorStop(.94,'#ffe1cbed');film.addColorStop(1,'#ffc7ff');
      dot(0,0,1,film);outline('#803a9e',.19);
      outline(gradient(-.55,-.84,.55,.84,'#fff4ff','#ff91d5','#ffc089','#fff2db','#75fffa','#fff1f4'),.14);
      c.beginPath();c.arc(0,0,.81,2.93,4.95);
      outline(gradient(-1,-.5,.1,-1,'#62ebe7','#fbffff','#fff67c'),.14);
      c.beginPath();c.arc(0,0,.78,.33,1.82);
      outline(gradient(0,.7,.74,.43,'#fff8b9','#ff84ac','#acf7ff'),.13);
      c.fillStyle='white';c.beginPath();c.ellipse(-.44,-.57,.25,.116,-.52,0,tau);c.fill();
      dot(.51,.51,.116,'white');dot(.69,.21,.058,'white');c.restore();
    }
    function flake(x,y,r,rot){
      c.save();c.translate(x,y);c.scale(r,r);c.rotate(rot);
      c.beginPath();
      for(let i=0;i<6;i++){
        c.moveTo(0,0);c.lineTo(0,-1);c.moveTo(-.19,-.8);c.lineTo(0,-.61);c.lineTo(.19,-.8);
        c.moveTo(-.26,-.46);c.lineTo(0,-.33);c.lineTo(.26,-.46);
        c.rotate(PI/3);
      }
      outline('#44359e',.255);outline('#849aff',.192);outline('#e5ffff',.108);
      dot(0,0,.24,'#80caff');twinkle(0,0,.38,'white');c.restore();
    }
    function surge(r,t){
      c.save();c.scale(r,r);
      c.beginPath();c.moveTo(-1.72,.63);c.bezierCurveTo(-.84,.68,-.71,-1.07,.25,-.94);
      c.bezierCurveTo(.84,-.94,1.18,-.21,.85,.14);
      c.bezierCurveTo(.94,-.34,.28,-.36,.34,.07);
      c.bezierCurveTo(.42,.51,1.04,.34,1.22,.17);
      c.bezierCurveTo(1,.95,.02,1.26,-1.72,.63);c.closePath();
      c.fillStyle=gradient(.01,-.82,.15,.95,'#edffff','#5affed','#00bfdb','#136cd4','#6fffff');
      outline('#12457c',.22);c.fill();outline('#a0ffed',.08);
      c.beginPath();c.moveTo(-1.12,.67);c.bezierCurveTo(-.31,.65,-.5,-.73,.38,-.75);
      c.bezierCurveTo(.84,-.78,.98,-.18,.86,-.05);
      c.bezierCurveTo(.41,-.68,-.04,-.19,.1,.21);
      c.quadraticCurveTo(-.48,-.07,-1.12,.67);
      c.fillStyle=gradient(.12,-.7,-.59,.57,'#ffffff','#d0fffbc9','#b0fcff13');c.fill();
      c.beginPath();c.moveTo(-.94,.54);c.quadraticCurveTo(.4,.98,.86,.58);
      outline('#97fffa',.085);
      for(let i=0;i<6;i++){
        const u=(t*1.65+i*.1667)%1;
        dot(.79-u*1.86,-.46-.65*sin(u*PI)+.07*sin(23*u),.038+.085*sin(u*PI),'#ecffff');
      }
      c.restore();
    }
    function bolt(x,y,type,angle,t){
      const p=elemental[type]||elemental.star;
      c.save();c.translate(x,y);c.rotate(angle);
      if(cos(angle)<0)c.scale(1,-1);
      c.lineJoin=c.lineCap='round';
      const pulse=sin(t*14);
      // Winding trails recede in the projectile's own frame, including
      // mirrored leftward shots. All sparkle phases use simulation time.
      c.save();c.scale(2.35,.78);gleam(-12,0,25,p.light,.65);c.restore();
      const ribbon=gradient(-65,0,-6,0,p.shade+'00',p.shade+'bb',p.light,p.shine);
      for(let i=0;i<3;i++){
        const h=sin(t*11+i*tau/3);
        c.beginPath();c.moveTo(-72+6*i,0);
        c.bezierCurveTo(-35,12*h,-35,-17*h,-6,-5*h-3);
        c.lineTo(-5,4-3*h);c.bezierCurveTo(-31,-11*h,-43,15*h,-72+6*i,0);
        c.fillStyle=ribbon;c.fill();
      }
      for(let i=0;i<7;i++){
        const u=(i/7+t*2.54)%1, distance=12+u*58;
        const v=sin(2.4*i+u*5)*(7+6*u),r=(1-u)*4+1;
        c.save();c.globalAlpha*=1-u*.86;
        if(type==='bubble'&&i%2===0)pearl(-distance,v,r);
        else if(type==='water')dot(-distance,v,r*.65,i%2?p.shine:p.light);
        else twinkle(-distance,v,r,i%2?p.shine:p.light);
        c.restore();
      }
      gleam(0,0,31+2*pulse,p.light,.86);
      if(type==='bubble'){
        pearl(0,0,14+.55*pulse);twinkle(-10,-10,5+1.9*pulse,'white');
      }else if(type==='ice')flake(0,0,14.6,t*4.1);
      else if(type==='water')surge(14.2+.4*pulse,t);
      else gem(13.5,p,t*4.8);
      c.restore();
    }
    function impact(x,y,type,q,t){
      const p=elemental[type]||elemental.star;
      if(q>=1)return;
      c.save();c.translate(x,y);c.lineCap=c.lineJoin='round';
      const k=1-q,d=1-k*k*k,r=8+36*d;
      gleam(0,0,46+d*21,p.light,k*.9);
      gleam(0,0,28+d*10,p.shine,k*k);
      c.save();c.globalAlpha*=k*k;
      c.beginPath();c.arc(0,0,r,0,tau);outline(p.shade,6*k);outline(p.shine,2.7*k);
      for(let i=0;i<9;i++){
        c.rotate(tau/9);
        c.beginPath();c.moveTo(4,-r*.22);c.quadraticCurveTo(0,-r*.72,0,-r*1.33);
        c.quadraticCurveTo(-3,-r*.8,-4,-r*.22);c.fillStyle=p.shine;c.fill();
      }
      c.restore();
      for(let i=0;i<12;i++){
        const a=i*tau/12+.21+sin(i*17)*.12, dist=9+d*(28+15*cos(i*5.79)+18*(i%2));
        const px=dist*cos(a),py=dist*sin(a)+(type==='bubble'?-24:19)*q*q;
        const size=(5+2*cos(i*17.7)+4*sin(PI*q))*(1-q*q);
        c.save();c.translate(px,py);c.globalAlpha*=1-q*q*q;
        if(i%2)twinkle(0,0,size,p.shine);
        else if(type==='bubble')pearl(0,0,size*.89);
        else if(type==='ice')flake(0,0,size*.82,a+t*6);
        else if(type==='water'){
          c.rotate(a);
          c.beginPath();c.moveTo(-1.25*size,0);
          c.bezierCurveTo(.96*size,-1.51*size,1.32*size,1.31*size,-1.25*size,0);
          c.fillStyle=p.light;c.fill();outline(p.shine,size*.16);dot(.13*size,-.16*size,.14*size,'white');
        }else gem(size*.76,p,a+t*5);
        c.restore();
      }
      twinkle(0,0,k*k*32,'white');c.restore();
    }
    // The cape's clasp sits inside the tunic's red shoulder fold. Its hem
    // trails the shoulder on turns and lifts as the relative wind grows.
    function starCape(neck,s) {
      const wind=clamp(Math.abs(s.trailing??s.run)+.28*s.dash);
      const drift=clamp(wind+.46*s.air*(1-s.lift));
      const swing=-.54+.89*drift-.14*s.air*s.lift+.06*sin(4.1*s.t)
        +.055*s.gait*sin(2*s.stride-.9)-.46*s.reverse;
      const clasp=neck.child(-11,-1);
      attach('cape',clasp,.085,.085,swing-neck.r);
    }
    function scarf(neck,s,flow) {
      // The ribbon follows a short chain. Heading oscillations travel
      // from the neck toward the embroidered tips with a phase delay.
      const parts=36,step=550/parts,sy=.181;
      const width=(98+29*flow+8*s.dash)*(1-.49*sin(s.reverse*PI));
      let link=neck.child(18*s.reverse-9,0);
      for(let i=0;i<parts;i++) {
        const natural=-.57+.51*flow-.36*s.lift*s.air+.23*sin(7.39*s.t-.20*i)+.16*s.crouch+.09*s.dash
          +.055*s.gait*sin(2*s.stride-.22*i);
        // Reversal starts at the knot. The embroidered tips retain their
        // old world heading, following only as the turn pulse dissipates.
        const drag=clamp(s.reverse+.43*(i/parts-.5)*sin(s.reverse*PI));
        const a=mix(natural,-PI-natural,drag);
        link=link.child(0,0,a-link.r);
        const u=1284-step*(i+1);
        c.save();
        c.translate(link.x,link.y);
        c.rotate(link.r);
        c.drawImage(hero,u-5,474,step+10,208,-width*(step+5)/550,-15.9,width*(step+10)/550,208*sy);
        c.restore();
        link=link.child(-width/parts,0);
      }
    }
    // Height under the ankle, measured around the heel and the curved toe.
    function sole(r) {
      const c=cos(r),s=sin(r);
      return max(9.8*c+8.5*s,9.58*c-5.17*s,9.35*c-6.6*s,9*c+16.17*s,7.75*c+18.59*s);
    }
    // A curved runner underneath each painted boot. Solve its contact from
    // the same local coordinates used to draw the steel, even on the ramp.
    function runnerDepth(r){
      const c=cos(r),s=sin(r);
      return max(19*c-10*s,19*c+15*s,17*c+21*s,12*c+25*s);
    }
    const runner=new Path2D('M-13 12Q-10 15 -4 15H14 Q21 15 24 8 Q26 11 24 14 L26 13 Q23 19 15 19 H-10 Z');
    const posts=new Path2D('M-8 8H-1L-3 15 H-8L-6 12Z M8 8H16L14 12 17 15H10Z');
    const heelFin=new Path2D('M-6 10 Q-17 5 -17 -3 L-9 3 -10 -1 -4 5Z');
    function skateBlade(boot,t,side){
      c.save();c.translate(boot.x,boot.y);c.rotate(boot.r);
      c.lineJoin='round';c.lineCap='round';
      const pulse=.5+.5*cos(t*7+side),near=side===1;
      gleam(6,14,28,'#58faff',near?.58:.37);
      const enamel=gradient(-14,-3,-3,9,'#eeffff','#77fcff','#5184ec','#f4fcff');
      c.fillStyle=enamel;c.strokeStyle='#264989';c.lineWidth=1.55;c.stroke(heelFin);c.fill(heelFin);
      c.fillStyle=gradient(-7,8,-6,16,'#57a7fc','#f8feff','#72dfff','#446cc7');
      c.lineWidth=2.1;c.stroke(posts);c.fill(posts);
      c.beginPath();c.moveTo(-7,8);c.lineTo(14,8);outline('#23539d',3.2);outline('#a0faff',1.4);
      c.lineWidth=2.6;c.strokeStyle=near?'#163e85':'#213065';c.stroke(runner);
      c.fillStyle=gradient(0,13,0,19,'#4784ea','#67f8ff','#fff','#7ebeff');c.fill(runner);
      c.beginPath();c.moveTo(-9,17.3);c.lineTo(14,17.3);c.quadraticCurveTo(20,17.3,23,13.1);
      outline(near?'white':'#dbffff',1.48);
      twinkle(22,13,2.4+3.7*pulse,'#fff');twinkle(-12,3,4.6-2*pulse,'#d1ffff');
      c.restore();
    }
    // Normalized time, ankle x, y, boot angle and their first derivatives.
    // The heel folds up behind the hip, passes below it, then reaches forward
    // before sweeping back at ground speed for the next footfall.
    const recovery=[
      [.23,-29.13,-19.38,.90,-103,-48,8.9],
      [.32,-37,-35,1.36,-30,-160,1.6],
      [.445,-30,-48,1.37,96,-12,-1.3],
      [.56,-16,-43,1.12,135,83,-3.2],
      [.685,3,-34,.61,168,53,-4.5],
      [.81,24,-27,.06,124,64,-3.8],
      [.90,30,-20,-.16,-2,95,-.2],
      [.96,25,-13.8,-.16,-155,95,.5],
      [1,16.52,-10.1,-.10,-250,38,2]
    ];
    function strideFoot(p){
      if(p<.23){
        // Contact stays fixed as the foot rolls from heel through toe.
        const r=-.1*max(0,1-p/.06)**2+.9*clamp((p-.098)/.132)**1.32;
        const pivot=r<0?-5.17:16.17;
        return [17.5-260*p+pivot*(1-cos(r))+9*sin(r),-sole(r),r];
      }
      let j=1;while(p>recovery[j][0])j++;
      const a=recovery[j-1],b=recovery[j],d=b[0]-a[0],u=(p-a[0])/d,v=1-u;
      const value=i=>a[i]*v*v*(1+2*u)+b[i]*u*u*(1+2*v)
        +d*u*v*(v*a[i+3]-u*b[i+3]);
      const r=value(3);
      return [value(1),min(value(2),-sole(r)),r];
    }
    function leg(hips,side,s) {
      const near=side===1;
      const phase=(s.stride/(2*PI)+(near?0:.5))%1;
      const [x,y,pitch]=strideFoot(phase);
      const shift=mix(-side*5,-side*1.6,s.gait);
      const apex=1-s.lift*s.lift;
      const x0=-side*(s.skating?17:14)+s.skid*(near?-6:12)+7*s.hurt;
      // Bank over the front skate, pushing off once per two strides.
      const skate=s.skating?(near?21+3*s.push:-31-9*s.push):(near?20+2*s.push:-26-6*s.push);
      const origin=hips.child(shift,0);
      const plant=x0+(x-x0)*s.gait+(skate-x0)*s.glide;
      const pitchOnIce=s.skating?(near?0:.23+.22*s.push):(near?-.045:.39+.21*s.push);
      const rest=(near?.07:-.21)*s.skid+s.glide*pitchOnIce+s.footSlope;
      const toe=mix(mix(mix(rest,pitch,s.gait),near?1.02+.33*apex-.23*s.lift:-.08-.24*apex+.14*s.lift,s.air),near?-.57:-.81,s.brace);
      const dx=mix(mix(plant-origin.x,near?-28-13*apex:21+16*apex,s.air),near?26:22,s.brace);
      const trailing=near?0:s.glide*(s.skating?10:6)*(.5+.5*s.push)**2;
      const swing=s.gait*(near?1-clamp(1.6*s.glide):1);
      const floor=s.y+plant*Math.tan(s.footSlope);
      const depth=s.skating?runnerDepth:sole;
      const dy=mix(mix(floor-depth(toe-s.footSlope)/cos(s.footSlope)+swing*(y+sole(pitch))-origin.y-trailing,near?18+12*s.lift:24-12*s.lift-8*apex,s.air),near?7:34,s.brace);
      const length=22.75;
      const alpha=acos(clamp(hypot(dx,dy)/(2*length)));
      const thigh=origin.child(0,0,atan2(-dx,dy)-alpha);
      const shin=thigh.child(0,length,alpha*2);
      const ankle=shin.child(0,length);
      const boot=ankle.child(0,0,toe-shin.r);
      attach('leg',thigh,.108,.117,.092,!near);
      attach('knee',shin,.101,.104,.087,!near);
      const gilded=s.boots&&gold;
      if(gilded)gleam(ankle.x,ankle.y-4,23,'#ffbb25',.39+.11*sin(s.t*5+side));
      attach(gilded?gold.shaft:'shaft',ankle,.11,.112,0,!near);
      attach(gilded?gold.foot:'boot',boot,.11,.114,0,!near);
      if(s.skating)skateBlade(boot,s.t,side);
      if(gilded){
        const cuff=ankle.child(-4.73,-13),toe=boot.child(13.3,2);
        twinkle(cuff.x,cuff.y,2.6+2.3*sin(6*s.t+side),'#fffad3');
        twinkle(toe.x,toe.y,1.9+1.8*cos(8*s.t+side),'#fff');
      }
    }
    function arm(spine,side,s,tipOnly=false) {
      const near=side===1;
      const swing=cos(s.stride-.75*PI)*side;
      const stretch=near?1.91-.39*s.lift:-1.81-.41*s.lift;
      const reachOut=s.skating?(near?-1.02-.17*s.push:1.71+.19*s.push):(near?-.83-.13*s.push:1.53+.18*s.push);
      const coast=mix(side*.27+side*.07*sin(6*s.t),reachOut,s.glide);
      let angle=mix(mix(coast,.20-1.02*swing,s.gait),stretch,s.air)+.55*s.crouch;
      angle=mix(angle,near?1.32:-1.25,s.skid);
      angle=mix(angle,near?1.75:.88,s.dash);
      angle=mix(angle,side*1.56,s.float);
      angle=mix(angle,near?.51:-1.74,s.cast);
      angle=mix(angle,side*1.27,s.hurt);
      angle=mix(angle,near?.88:-1.26,s.brace);
      // Extend the near arm on the firing frame, then follow through with
      // a little lift at the wrist before settling back into the run.
      const fire=near?clamp(s.wand):0, release=clamp(fire/.73);
      const reach=release*release*(3-2*release);
      const recoil=fire*sin(PI*(1-fire)*2);
      const upperAngle=mix(angle,side*(1.93+.10*sin(15*s.t)),s.cheer);
      const upper=spine.child(-side*10,-33,mix(upperAngle,-1.27+.24*recoil,reach)-spine.r);
      const elbowFlex=mix(-.43,-1.26-.18*swing-.09*side*sin(s.stride),s.gait);
      const bend=mix(elbowFlex,near?-.33:-.26,s.air)*(1-.81*s.cast);
      const elbow=upper.child(0,19,mix(mix(bend,side*.15,s.cheer),-.54-.34*recoil,reach));
      let grip;
      if(near){
        const carry=(sheet&&wands[wandKind(s)]?-.59:-.31)+.065*sin(4.62*s.t)+.27*s.gait*sin(s.stride-.31)+s.glide*(.19-.11*s.push)
          +mix(.89*s.skid+.93*s.dash,2.55+.38*s.dash,s.air);
        const direction=mix(carry,s.aim-.36*recoil-s.bank,reach);
        // Center of the curled fingers on the painted gauntlet.
        grip=elbow.child(.34,23.31,direction-elbow.r);
        if(tipOnly){
          const art=sheet&&wands[wandKind(s)];
          return grip.child(art?(art.palm-art.gem)*art.scale:42,0);
        }
      }
      attach('sleeve',upper,.095,.111,-.29,!near);
      if(near)wand(grip,sheet?wandKind(s):s.friend?s.type:'star',s.t,fire);
      attach('arm',elbow,.102,.102,.405,!near);
    }
    // The body follows most of the ramp's pitch. The boots take the last
    // few degrees independently so the forward skate stays on the ice.
    const leanRatio=.72;
    function girl(s,tipOnly=false) {
      s.brace=s.brace||0;
      s.skating=!!s.skating&&s.type==='ice';
      const slope=(s.slope||0)*(s.face||1);
      s.bank=slope*leanRatio;s.footSlope=slope-s.bank;
      const {t,run,air,crouch,cheer,lift}=s;
      const flow=clamp(run+air+s.dash+s.skid);
      const drive=run*(1-s.skid)*(1-air);
      const slip=clamp(s.slip*1.18),glide=s.glide=drive*slip*slip*(3-2*slip),gait=s.gait=drive-glide;
      const push=s.push=sin(.5*s.stride);
      const step=2*s.stride-.40*PI;
      const height=mix(51-1.6*sin(4.62*t)-(12.5+1.9*push)*glide,50-4.45*cos(step),gait)+(s.skating?7.5:0);
      const hips=new Bone(s.x-9*crouch-7*s.skid-6*s.hurt-10*s.brace-3.2*glide,s.y-height+min(17,14*crouch+10*s.skid+4*s.dash+6*s.hurt)-cheer*2);
      const spine=hips.child(0,0,.035+.208*gait+(.4+.045*push)*glide+.034*gait*cos(step-.55)+.52*crouch+.125*air-.12*cheer+.14*s.lean-.39*s.skid-.22*s.hurt+.25*s.dash);
      spine.r=mix(spine.r,-.18,s.brace);
      if(tipOnly)return arm(spine,1,s,true);
      const neck=spine.child(0,-42);
      const heads=images['expressions.png'];
      // She looks down the path. Only glance up at a companion in front of her.
      const nearby=(s.pipX-s.x)*s.face;
      const glance=nearby>0&&s.pipY<s.y-87?
        clamp((nearby-30)/55)*clamp((185-nearby)/55)*(1-flow)*clamp((sin(t*1.5)-.48)*2):0;
      const look=heads ? .12-.18*glance-.10*lift*air+.09*max(0,-lift)*air+.16*s.aim*s.wand:
        -.19*(1-flow)-.22*lift*air-.32*s.gaze;
      const head=neck.child(3,1,-.72*spine.r-.093*glide+look+.032*sin(5.55*t)+.09*crouch+.12*s.hurt-.24*s.bank);
      const hair=head.child(-19,-42,.05+.14*sin(7.39*t)-.086*gait*sin(step-.45)+.42*lift*air+.17*crouch+1.56*s.reverse+.15*s.skid);
      const hitAge=t-(s.bumpAt??-Infinity);
      const startled=hitAge>=0&&hitAge<.36;
      const blink=s.hurt>.44||(startled&&hitAge<.09)||closed(t%6.97,[.54,2.37,3.55,5.16,6.59],.055);
      attach('hair',hair,(.187+.015*flow)*(1-.30*s.reverse),.179);
      const caped=mantle&&(s.regalia&1);
      if(caped)starCape(neck,s);
      else scarf(neck,s,flow);
      leg(hips,-1,s); arm(spine,-1,s);
      leg(hips,1,s);
      if(caped)attach('starDress',spine,.089,.084);
      if(ruby&&(s.regalia&2)){
        attach(blink?'crownedBlink':'crowned',head,.095);
      }else if(heads){
        c.save();c.translate(head.x,head.y);c.rotate(head.r);c.scale(.173,.173);
        // A short gasp on impact and a grin on victory. The rest of
        // the time keep the relaxed, closed-mouth expression.
        const expression=startled?3:cheer>.5?1:0;
        c.drawImage(heads,Math.round(expression*heads.width/4),0,443,443,-262,-388,443,443);
        if(blink){
          c.beginPath();c.ellipse(84,-166,65,40,-.1,0,2*PI);c.clip();
          c.drawImage(heads,277,611,130,100,280-262,168-388,130,100);
        }
        c.restore();
      }else attach(blink?'blink':'face',head,.204);
      if(caped){
        // The neck goes inside the collar. Only the near fold overlaps it.
        c.save();c.translate(spine.x,spine.y);c.rotate(spine.r);
        c.scale(.089,.084);c.translate(-414,-676);
        c.beginPath();c.moveTo(252,104);
        c.bezierCurveTo(277,140,387,142,492,211);
        c.lineTo(537,158);c.lineTo(565,268);c.lineTo(226,277);c.closePath();c.clip();
        c.drawImage(mantle,220,98,350,185,220,98,350,185);c.restore();
      }else attach('dress',spine,.174,.17);
      arm(spine,1,s);
        return {head,neck};
    }
    function wing(body,near,s,size,d) {
      const u=sin(s.flap-(near?0:.16));
      const extension=.17+(s.type==='ice'?.68:s.type==='water'?.72:.78)*u+.075*s.puff+.09*s.chat-.45*s.huddle;
      const shoulder=body.child((near?-23:25)*size,-15*size,-body.r+(near?extension:-extension));
      const wrist=shoulder.child(near?-9:7,0,(near?1:-1)*.155*sin(s.flap-1.1));
      const width=(near?.232:-.164+.092*s.blow)*(1-.32*s.huddle);
      attach(d.wing,wrist,width*(.94+.08*cos(s.flap)),(.84+.13*u+.09*cos(s.flap))*(near?.229:.195));
    }
    // Eye positions differ within the three paintings. Frame each partner
    // on the same upward sightline as Lucky, allowing room for a wingbeat.
    const dialogueFrame={
      bubble:{x:789,y:198,size:2.75},
      ice:{x:780,y:189,size:2.51},
      water:{x:785,y:192,size:2.75}
    };
    function dragon(s) {
      const {t,puff,flap,joy,chat,mouth,type}=s;
      const blow=chat>.06?0:s.blow;
      const d=dragons[type], sea=type==='water', snow=type==='ice';
      const swim=sea?.18*sin(4.38*t):0;
      const body=new Bone(0,0,-.14+.08*sin(t*5.54)+.12*blow-.14*joy+swim-.11*chat);
      const size=1+.27*puff+.026*sin(t*6.47);
      const head=body.child(9,-25-3*puff-chat*4,-body.r+.077+.072*sin(5.54*t)-.16*joy+chat*(.26+.11*sin(10.75*t))+.07*mouth);
      if(s.conversation)head.r+=.25-.15*chat;
      head.r+=.31*s.huddle;head.y+=5*s.huddle;
      const sx=(sea?.251:.259)+.017*puff,sy=.257+.008*puff;
      const lipX=(sea?187:snow?192:215)*sx,lipY=(sea?-38:snow?-44:-51)*sy;
      // Counter-rotate the neck as the chest inflates, keeping the breath
      // aligned to the shared gameplay anchor (+35, -18) in world pixels.
      head.r=mix(head.r,.16,blow);
      head.x=mix(head.x,62-cos(head.r)*lipX+sin(head.r)*lipY,blow);
      head.y=mix(head.y,-32-sin(head.r)*lipX-cos(head.r)*lipY,blow);
      const tail=body.child(-22*size,12*size,.27*sin(6.47*t)+.15*chat);
      const end=tail.child(-4,6,.18*sin(6.47*t-1)+swim+(snow?-.15:sea?.21:0));
      wing(body,false,s,size,d);
      attach(d.tail,end,sea?.237:.222,sea?.219:.203);
      attach(d.chest,body,(sea?.235:.243)*size,.263*(1+.23*puff));
      wing(body,true,s,size,d);
      const rear=body.child(34*size,22*size,.18*sin(flap+.5));
      const sole=body.child(-6*size,23*size,.19*sin(flap+.7)+.13);
      if(type==='bubble'){
        attach(d.pad,rear.child(1,3,-.16),.138,.143);
        attach(d.pad,sole.child(0,4,.26*sin(6.47*t)),.163,.162);
      } else {
        attach(d.pad,rear.child(-7,-9,.12),.143,.143,0,true);
        attach(d.pad,sole.child(-5,-7,-.27+.19*sin(6.47*t)),.166,.166);
      }
      const reach=clamp(.42*joy+chat*(.49+.25*cos(t*8)));
      const l=body.child(-13*size-6*reach,-6*size-3*reach,.23*sin(flap)-.56*reach);
      const r=body.child(37*size+5*reach,-4*size+6*chat,-.22*sin(flap)+.18*reach);
      // The far paw can reach up behind the cheek without hiding a syllable.
      attach(d.paw,r.child(2,3,-.22),-.118,.127);
      const blink=closed(t%6.91,[.23,.91,2.34,3.55,5.96,6.48],.059);
      const speaking=s.conversation?mouth<.39:chat>.06&&mouth>0&&mouth<.43;
      const expression=blow>.05?d.breath:blink?d.squeeze:speaking||s.huddle>.06?d.breath:d.laugh;
      attach(expression,head,sx,sy*(1+.028*mouth));
      attach(d.paw,l.child(0,2,.19),.138,.144);
    }
    const idle={run:0,stride:0,slip:0,air:0,lift:0,crouch:0,cheer:0,skid:0,lean:0,hurt:0,
      gaze:0,dash:0,float:0,cast:0,wand:0,aim:0,puff:0,blow:0,joy:0,chat:0,mouth:1,huddle:0,t:0,flap:0,type:'bubble'};
    return {
      bolt,impact,
      wandTip(s){
        const tip=girl({...idle,...s,x:0,y:0},true);
        const tilt=(s.slope||0)*leanRatio,x=tip.x*(s.face||1)*.783,y=tip.y*.783;
        return {x:s.x+x*cos(tilt)-y*sin(tilt),y:s.y+x*sin(tilt)+y*cos(tilt)};
      },
      hero(s){
        c.save();c.translate(s.x,s.y);c.rotate((s.slope||0)*leanRatio);c.scale((s.face||1)*.783,.783);
        c.imageSmoothingQuality='high';
        // At rest the measured airspeed is zero. Only negative airspeed
        // pushes the trailing silk forward, and inertia lingers after a turn.
        const wind=clamp(-(s.trailing??0));
        const turn=clamp((s.turn||0)*max(s.run||0,s.skid||0,s.air||0));
        const reverse=s.trailing==null?s.turn||0:max(wind,.74*turn+.26*wind);
        const pose=girl({...idle,...s,x:0,y:0,reverse});
        c.restore();
        return pose;
      },
      talkingDragon(type,t,chat,mouth,offsetY=0){
        const {x,y,size}=dialogueFrame[type];
        c.save();
        c.translate(x-26*chat,y+offsetY+sin(t*3.6)*8-5*chat);
        c.scale(size,size);
        this.dragon({dx:0,dy:0,type,t,dface:-1,conversation:true,
          chat,flap:t*8,joy:.39+.3*chat,blow:0,puff:.16*mouth,mouth});
        c.restore();
      },
      dragon(s){
        c.save();c.translate(s.dx,s.dy);c.scale((s.dface||1)*.56,.56);
        c.imageSmoothingQuality='high';
        dragon({...idle,...s});
        c.restore();
      },
      portrait(type,x,y,r){
        c.save();c.beginPath();c.arc(x,y,r,0,2*PI);c.clip();
        c.translate(x,y);c.scale(r,r);
        c.imageSmoothingQuality='high';
        const shades={ice:['#bfc5ff','#3f56bb'],water:['#97ffee','#087499'],bubble:['#ffd5d9','#bc338f']};
        const bg=c.createLinearGradient(0,-1,0,1);
        shades[type].forEach((col,i)=>bg.addColorStop(i,col));
        c.fillStyle=bg;c.fillRect(-1,-1,2,2);
        const d=dragons[type];
        attach(d.chest,new Bone(0,1.24),.0048);
        attach(d.laugh,new Bone(type==='bubble'?-.33:-.20,.43),.0054);
        c.restore();
      }
    };
  };
})();

;
// Both levels use the same cut lines. All dimensions here are source pixels.
// left/right bound the walkable lip. Keep the margin outside it for overhangs.
// A run of intact bays always ends at a matching column or rock face.
function makeLedges(c,images,atlas){
 const layouts={
   //          row, bottom, lip, left, right, first join, last join, bays, nominal zoom, compact column/row
   grass:     [ 34, 350,  97,  26,1510, 266,1270,4,.60, 0,0],
   timber:    [365, 686, 422,  22,1514, 413,1123,3,.54, 0,2],
   stone:     [690,1010, 741,  19,1517, 319,1217,3,.53, 1,0],
   snow:      [  0, 360, 111,  41,1490, 298,1238,4,.53, 0,1],
   vault:     [365, 688, 409,  40,1496, 386,1150,3,.47, 1,0],
   ice:       [690,1010, 753,  40,1492, 227,1309,4,.43, 1,1],
   crystal:   [690,1010, 753,  40,1492, 227,1309,4,.50, 1,2]
 };
 const small=[[121,432,176],[494,795,546],[875,1190,941]];
 const cache=new Map();
 function assemble(kind,w){
   const [top,bottom,lip,left,right,a,b,bays,zoom,col,row]=layouts[kind];
   if(w<=323){
     const [y,end,surface]=small[row],x=col*627;
     return {pic:images['compact.png'],x,y,width:627,h:end-y,dx:21,dy:surface-y,span:585};
   }
   // Alternate forward and reflected spans. Adjacent pieces share the very
   // same edge pixels. For partial runs, turn at an interior pier and return
   // to the left end. No tile is cut off at the edge of a platform.
   const count=Math.max(0,Math.round((w/zoom-2*(a-left))/((b-a)/bays)));
   const cacheKey=kind+count;
   if(cache.has(cacheKey))return cache.get(cacheKey);
   const parts=[[0,a]];
   let n=count,forward=true;
   while(n>=bays){
     parts.push(forward?[a,b]:[b,a]);forward=!forward;n-=bays;
   }
   const src=images[atlas+'.png'];
   const end=forward?a:b,step=(forward?1:-1)*(b-a)/bays;
   if(n){
     const cut=Math.round(end+n*step/2);
     parts.push([end,cut],[cut,end]);
   }
   parts.push(forward?[a,0]:[b,src.width]);
   const pic=document.createElement('canvas');
   pic.width=parts.reduce((sum,[u,v])=>sum+Math.abs(v-u),0);
   pic.height=bottom-top;
   const g=pic.getContext('2d');
   let x=0;
   for(const [u,v] of parts){
     const width=Math.abs(u-v);
     g.setTransform(u<v?1:-1,0,0,1,u<v?x:x+width,0);
     g.drawImage(src,Math.min(u,v),top,width,pic.height,0,0,width,pic.height);
     x+=width;
   }
   const result={pic,x:0,y:0,width:pic.width,h:pic.height,dx:left,dy:lip-top,
     span:pic.width-left-(forward?left:src.width-right)};
   // A restored offscreen canvas is empty. Reassemble it from the source
   // sheet the next time this width is visible.
   pic.addEventListener('contextrestored',()=>cache.delete(cacheKey),{once:true});
   cache.set(cacheKey,result);
   return result;
 }
 return function draw(kind,x,y,w){
   const tile=assemble(kind,w),scale=w/tile.span;
   c.drawImage(tile.pic,tile.x,tile.y,tile.width,tile.h,
     x-tile.dx*scale,y-tile.dy*scale,tile.width*scale,tile.h*scale);
 };
}

function sizeGameCanvas(canvas){
 const w=Math.min(2560,Math.max(1600,Math.round(canvas.getBoundingClientRect().width*devicePixelRatio/16)*16));
 if(canvas.width!==w){canvas.width=w;canvas.height=w*9/16}
}

// Piers sit behind the playable layer. Keep the space around lower paths
// clear, and let the far ends disappear into the valley haze.
function makePiers(c,images){
 const src=images['piers.png'],w=418,h=1220;
 const plates=[];
 function plate(j){
   const tile=document.createElement('canvas');
   tile.width=w;tile.height=h;
   const g=tile.getContext('2d');
   g.drawImage(src,j*w,12,w,h,0,0,w,h);
   g.globalCompositeOperation='source-atop';g.fillStyle='#140c43a3';g.fillRect(0,0,w,h);
   g.globalCompositeOperation='destination-in';
   const mask=g.createLinearGradient(0,0,0,h);
   mask.addColorStop(0,'#fff');mask.addColorStop(.48,'#ffffffdf');mask.addColorStop(1,'#ffffff00');
   g.fillStyle=mask;g.fillRect(0,0,w,h);
   tile.addEventListener('contextrestored',()=>{plates[j]=null},{once:true});
   return tile;
 }
 return function support(p,r,kind){
   if(p.lock||p.w<410)return;
   const size=kind===0?Math.min(373,p.w*.75):kind===1?188:159;
   const n=Math.max(1,Math.floor(p.w/(kind===0?370:365)));
   for(let j=0;j<n;j++){
     const x=p.x+p.w*(j+.5)/n;
     if(r.platforms.some(o=>o.y>p.y&&x+size*.32>o.x&&x-size*.32<o.x+o.w))continue;
     c.drawImage(plates[kind]??=plate(kind),x-size/2,p.y+(kind===0?21:9),size,size*h/w);
   }
 };
}

;
// Lucky faces right in the atlas. The same travelling bend drives the spine,
// shoulders and tail. Links keep their length when the coils tighten.
function drawLucky(c,art,x,y,w,face,t,speech=0,dialogue=false){
 const scale=w/880, phase=t*2.62;
 const hx=334+10*Math.cos(t*2.1),hy=-48+20*Math.sin(t*2.1)-5*speech;
 const links=[],n=w>300?90:45,len=674/n;
 let px=hx-68,py=hy+35;
 for(let i=0;i<n;i++){
   const u=i/n,trail=Math.max(0,(u-.78)/.22);
   const a=.63*Math.exp(-u*10)+(.99-.52*Math.exp(-u*7)-.42*trail*trail)*Math.sin(12.45*u-phase);
   links.push({x:px,y:py,a,h:59-46*u*u});
   px-=len*Math.cos(a);py+=len*Math.sin(a);
 }
 c.save();c.translate(x,y);c.scale(face*scale,scale);
 function paw(u,far){
   const j=links[Math.floor(u*n)],size=(u>.5?.17:.215)*(far?.88:1);
   c.save();c.translate(j.x,j.y+j.h*.17);c.rotate(-j.a*.52+(far?-.45:.19)+.24*Math.sin(phase-10*u));
   c.scale(size,size);c.drawImage(art,1075,108,367,347,-267,-121,367,347);c.restore();
 }
 paw(.09,true);paw(.64,true);
 // Carry the spine right into the plume. Match the width and tangent at
 // the thick part of its painted root, with the last scales overlapping it.
 c.save();c.translate(px,py);c.rotate(-links[n-1].a+.08);
 c.scale(.25,.25);c.drawImage(art,9,689,590,334,-551,-234,590,334);c.restore();
 for(let i=n-1;i>=0;i--){
   const {x,y,a,h}=links[i];
   c.save();c.translate(x,y);c.rotate(-a);
   // Bleed the texture across adjacent joints so bends stay seamless.
   const tex=1440/n;
   c.drawImage(art,48+(n-i-1)*tex-5,536,tex+10,131,-len-2.2,-h*.5,len+4.4,h);
   c.restore();
 }
 paw(.17,false);paw(.72,false);
 c.translate(hx,hy);c.rotate((dialogue?.31:.13)+.065*Math.sin(phase-.7)+.037*speech);
 c.scale(.39,.39);c.translate(-787,-262);
 if(dialogue){
   // Hinge the painted lower jaw behind the muzzle. Leave the whisker,
   // upper lip and pearl attached to the skull.
   c.save();c.translate(796,324);c.rotate(-.54*(1-speech));c.translate(-796,-324);
   c.beginPath();c.moveTo(780,322);c.lineTo(910,322);c.lineTo(910,425);
   c.lineTo(791,425);c.lineTo(791,375);c.closePath();c.clip();
   c.drawImage(art,755,320,160,110,755,320,160,110);c.restore();
   c.beginPath();c.moveTo(55,0);c.lineTo(975,0);c.lineTo(975,350);
   c.lineTo(909,327);c.quadraticCurveTo(861,346,815,319);
   c.quadraticCurveTo(823,353,842,364);c.quadraticCurveTo(834,382,782,388);c.lineTo(779,520);c.lineTo(55,520);c.closePath();c.clip();
 }
 c.drawImage(art,55,0,920,520,55,0,920,520);
 c.restore();
}

;
// Pivots are expressed in each painting's own coordinates. Render the
// articulated silhouette at twice game resolution before sampling it.
function makeSkyDragon(sheet,kind,resolution=536){
  const {min,max,cos,sin,PI,abs}=Math,gold=kind==='gold',tau=2*PI;
  const sat=x=>max(0,min(1,x)),smooth=x=>(x=sat(x),x*x*(3-2*x));
  function layer(w,h){
    const a=document.createElement('canvas');a.width=w;a.height=h;
    return a.getContext('2d');
  }
  const W=resolution,H=Math.ceil(W*.85),c=layer(W,H);
  const pivot=gold?[811,560]:[792,551],span=gold?1470:1280;
  // Build clean pieces with space for texture filtering. Overlap rounded
  // limb ends at the shoulder, so a reaching paw never opens a seam.
  function part(x,y,w,h,ax,ay,mask){
    const a=layer(w+4,h+4);a.translate(2-x,2-y);
    if(mask)a.clip(new Path2D(mask));
    a.drawImage(sheet,x,y,w,h,x,y,w,h);
    return {pic:a.canvas,ox:ax-x+2,oy:ay-y+2};
  }
  const faces=gold?[0,480,960].map(dx=>part(100+dx,0,379,312,dx+253,195)):
    [0,495,990].map(dx=>part(67+dx,0,423,350,dx+292,261));
  const torso=gold?part(552,318,516,368,...pivot,
    'M552 318H1068V686H622L598 670Q607 645 570 637L552 636Z'):
    part(589,383,422,316,...pivot,'M589 383H1011V699H641V649Q637 612 606 589L589 569Z');
  const near=gold?part(4,315,530,378,476,606):part(7,352,534,366,503,643,
    'M7 352H541V718H207V672H7Z');
  const far=gold?part(1160,315,353,380,1210,625):part(1066,382,451,315,1104,627);
  const arm=gold?part(1164,696,281,320,1221,751):part(1160,741,290,196,1227,802,
    'M1160 826Q1223 812 1244 745H1450V937H1160Z');
  const leg=gold?part(740,694,289,324,932,760):part(650,710,317,310,878,790,
    'M650 710H862Q887 780 950 788L967 805V1020H650Z');
  const tail=gold?part(7,693,695,325,633,864):part(20,674,536,335,512,882,
    'M20 674H184V740H556V1009H20Z');
  // Keep the root of the near wing tucked into the shoulder scales.
  if(!gold){
    const g=near.pic.getContext('2d');g.resetTransform();const fade=g.createLinearGradient(458,285,516,321);
    fade.addColorStop(0,'#fff');fade.addColorStop(.65,'#fff0');g.globalCompositeOperation='destination-in';
    g.fillStyle=fade;g.fillRect(0,0,near.pic.width,near.pic.height);
  }
  const shadow=far.pic.getContext('2d');
  shadow.resetTransform();shadow.globalCompositeOperation='source-atop';
  shadow.fillStyle=gold?'#be661838':'#55142a41';
  shadow.fillRect(0,0,far.pic.width,far.pic.height);
  // The shadowed paws are behind the rib cage, the spine covers the root.
  function paint(piece,x,y,scale=1,rotation=0){
    c.save();c.translate(x,y);c.rotate(rotation);c.scale(scale,scale);
    c.drawImage(piece.pic,-piece.ox,-piece.oy);c.restore();
  }
  function glint(x,y,r,a,warm=true){
    if(a<.02||r<.1)return;
    c.save();c.translate(x,y);c.scale(r,r);c.globalCompositeOperation='screen';c.globalAlpha*=sat(a);
    const g=c.createRadialGradient(0,0,0,0,0,1);
    g.addColorStop(0,'#fffde9');g.addColorStop(.13,warm?'#ffef90':'#e7ffff');
    g.addColorStop(.42,warm?'#ffab3577':'#67f8ff77');g.addColorStop(1,'#ff741000');
    c.fillStyle=g;c.fillRect(-1,-1,2,2);
    if(gold){
      c.fillStyle='#ffffe9';c.rotate(.21);
      for(let j=0;j<4;j++){
        c.beginPath();c.moveTo(-.031,0);c.quadraticCurveTo(0,-.21,0,-(j%2?.76:1.08));
        c.quadraticCurveTo(.014,-.2,.032,0);c.fill();c.rotate(PI/2);
      }
    }
    c.restore();
  }
  // Project a bent wing along its span. The shoulder starts the downstroke,
  // the wrist follows and the outside flight feathers flex last. Each strip
  // shares both endpoints with its neighbour, including at full extension.
  function wing(front,time,phase,fold,spell){
    const piece=front?near:far,{pic,ox,oy}=piece;
    const dir=front?-1:1,reach=front?ox:pic.width-ox;
    const size=gold?(front?1.31:1.20):(front?1.04:.99);
    const x=gold?(front?23:132):(front?24:105);
    const y=gold?(front?-49:4):(front?-38:-53);
    c.save();c.translate(x,y);c.scale(size,size);
    const beat=phase+(front?0:.16);
    const tuck=sat(fold*.5+.11*cos(beat-.9));
    const down=(.5+.5*sin(beat-.42))*(1-.35*spell);
    const wide=1-.22*tuck+.025*sin(beat-.6);
    const chord=1-.23*down-.30*tuck;
    const count=front?24:18;
    let prevX=0,prevY=0;
    for(let j=1;j<=count;j++){
      const u=j/count,d=u*reach;
      const swing=.5+.5*sin(beat-.95*u-.48*u*u);
      const flex=u*(.085*cos(2*beat-2.4*u)+.07*sin(beat-2*u));
      const theta=(front?-.20:gold?.33:.13)+.27*tuck-.13*spell+
        (front?1.12:.69)*swing*(1-.39*spell)+flex;
      const dx=prevX+dir*reach/count*wide*cos(theta),dy=prevY+reach/count*sin(theta);
      const len=reach/count;
      const l=dir>0?ox+(j-1)*len:ox-d;
      const r=l+len;
      const a=max(0,l-(j===1&&front===false?ox:1.2));
      const b=min(pic.width,r+(j===1&&front?pic.width-ox:1.2));
      c.save();c.translate(prevX,prevY);
      c.transform((dx-prevX)*dir/len,(dy-prevY)*dir/len,-dir*.29*down,chord,0,0);
      c.drawImage(pic,a,0,b-a,pic.height,a-(dir>0?l:r),-oy,b-a,pic.height);
      c.restore();
      prevX=dx;prevY=dy;
      if(gold&&front&&j===15)glint(dx+10,dy-143*chord,57,Math.pow(max(0,sin(time*3.6)),16));
    }
    c.restore();
  }
  // The tail's last link carries the flame / feather fan. Propagate rotations
  // down connected links, following the painted centreline along the curve.
  function train(t,phase,speed,spell){
    c.save();c.translate(gold?-157:-121,gold?88:64);
    const scale=gold?.87:.91;
    c.scale(scale,scale);
    const {pic,ox,oy}=tail,len=(ox-(gold?250:142))/14;
    let x=ox,y=oy;
    for(let i=0;i<=14;i++){
      const u=i/14,theta=.22*sin(3.8*t-u*3.6)+.13*sin(phase-u*2.31)
        +.1*speed-.09+u*(.18*cos(3.2*t-u*2)+spell*.16);
      const a=i===14?0:Math.floor(x-len-1),b=i?Math.ceil(x+1):pic.width;
      c.save();c.rotate(theta);c.drawImage(pic,a,0,b-a,pic.height,a-x,-y,b-a,pic.height);
      if(i===14){
        if(gold){
          glint(193-x,58-y,47,Math.pow(max(0,sin(2.96*t+.3)),12));
        }else{
          c.translate(85-x,139-y);
          glint(0,-36,110,.52+.11*sin(16*t)+.25*spell);
          glint(13*sin(t*7),-55+17*sin(t*12),65,.38+.19*cos(21*t));
          c.globalCompositeOperation='lighter';
          for(let j=0;j<11;j++){
            const v=(t*(.87+.064*j)+j*.628)%1;
            const q=sin(v*PI);c.globalAlpha=q*(.73+.22*spell);
            const px=-v*(92+50*speed)+sin(j*25+v*7)*37,py=-64-v*(88+25*cos(j));
            c.fillStyle=j%3?'#ffa222':'#fff69b';
            c.beginPath();c.ellipse(px,py,3.4*q,7*q,-.36,0,tau);c.fill();
          }
        }
      }
      c.restore();
      const nx=x-len,ny=oy+(gold?110:76)*smooth((i+1)/15);
      const dy=ny-y;
      c.translate(-len*cos(theta)-dy*sin(theta),-len*sin(theta)+dy*cos(theta));
      x=nx;y=ny;
    }
    c.restore();
  }
  // Use a moving key and a fainter return light on the metallic silhouette.
  // Keep the original darks in the feather grooves and the eyelashes.
  function polish(t){
    const k=(t*.3+.18)%1,peak=W*(k*1.65-.3);
    c.save();c.globalCompositeOperation='source-atop';
    const g=c.createLinearGradient(peak-.27*W,.1*H,peak+.17*W,.25*H);
    g.addColorStop(0,'#5c1d0000');g.addColorStop(.23,'#9e320022');
    g.addColorStop(.46,'#ffcc4800');g.addColorStop(.56,'#fffbd037');
    g.addColorStop(.60,'#ffffeb8a');g.addColorStop(.64,'#fff8de34');
    g.addColorStop(.76,'#fda31a09');g.addColorStop(1,'#ffc21b00');
    c.fillStyle=g;c.fillRect(0,0,W,H);c.restore();
  }
  function draw(ctx,x,y,width,face,t,pose={}){
    const {spell=0,run=0,lift=0,castAge=-1}=pose;
    // A quick brace, then the head leads the paws into the cast. The tail
    // and shoulders relax on a longer clock than the wand's flash.
    const at=(start,duration)=>smooth((castAge-start)/duration);
    const brace=at(0,.06)-at(.06,.097),send=at(.044,.145)-at(.19,gold?.41:.29);
    const settle=at(.16,.15)-at(.36,.26);
    const phase=t*(gold?5.79:8.76)+(gold?.71:.29)+.14*sin(2.6*t);
    const push=sin(phase),reach=sat(spell),speed=sat(run),dive=sat(-lift);
    const flap=(gold?14:18)*sin(phase-1.24)+8*cos(2.54*t);
    c.clearRect(0,0,W,H);
    c.save();c.translate(W*(gold?.581:.57),H*.58);c.scale(W/span,W/span);
    c.translate(10*reach+26*send-13*brace,flap-16*send+9*settle);
    c.rotate(.046*cos(phase)-.102*lift+.091*speed-.059*reach+.084*brace-.064*send);
    const tuck=dive*.72+.29*speed+.21*brace;
    wing(false,t,phase,tuck,reach);
    const step=.15*sin(phase-1.86)-.19*speed+.19*dive;
    paint(leg,gold?-61:-39,54,gold?.72:.73,step-.23);
    paint(arm,gold?159:122,gold?-42:11,gold?.56:.69,.02+.09*push-.18*reach);
    train(t,phase,speed,reach);
    paint(torso,0,0);
    wing(true,t,phase,tuck,reach);
    paint(leg,gold?-122:-107,gold?34:36,gold?.77:.74,.17+.126*sin(phase-.91)+.21*speed-.14*dive);
    c.save();
    c.translate((gold?181:152)+12*send,(gold?-191:-97)+9*brace);
    c.rotate((gold?-.05:.118)+.042*sin(3.1*t)-.044*cos(phase-.6)-.084*lift+.091*reach-.087*brace+.079*send);
    const blink=t%(gold?6.7:5.5);
    const closed=abs(blink-1.43)<.071||abs(blink-4.11)<.076||(!gold&&abs(blink-4.43)<.048);
    const expression=reach>.19||send>.48?2:closed?1:0;
    const scale=gold?.943:1.055;
    paint(faces[expression],0,0,scale);
    if(gold)glint(73,18,27,Math.pow(max(0,cos(t*2.21)),14),false);
    const breath=max(reach*.68,send);
    if(breath>.03){
      glint(gold?145:140,gold?36:15,gold?62:88,breath*.79);
      // Small rising cinders and gold dust indicate which dragon answered.
      for(let j=0;j<12;j++){
        const v=(j*.618+t*(1.38+.05*j))%1;
        if(castAge>=0&&v>castAge*2.6)continue;
        const a=breath*sin(v*PI),u=gold?145:140;
        const px=u+v*(72+42*sin(j*3.84)),py=(gold?36:15)-v*v*103+v*33*sin(7*t+2.36*j);
        glint(px,py,gold?27:19,a*.8);
        c.save();c.globalAlpha=sat(a);c.fillStyle=gold?'#fffbc8':'#ffac2b';
        c.beginPath();c.ellipse(px,py,4.3,7.8,.84,0,tau);c.fill();c.restore();
      }
    }
    c.restore();
    paint(arm,gold?94:49,gold?-51:-13,gold?.659:.741,(gold?.21:.26)+.12*sin(phase-1.02)-reach*.57-.29*settle+.07*lift);
    if(gold){
      glint(24,23,49,Math.pow(max(0,sin(3.21*t-1)),10));
      glint(107,-64,74,.2*reach+.73*Math.pow(max(0,cos(2.4*t+.7)),15));
    }
    c.restore();
    if(gold)polish(t);
    ctx.save();ctx.translate(x,y);ctx.scale(face,1);ctx.imageSmoothingQuality='high';
    ctx.drawImage(c.canvas,-width/2,-width*H/W/2,width,width*H/W);ctx.restore();
  }
  function portrait(ctx,size){
    ctx.fillStyle=gold?'#65402c':'#66282d';ctx.fillRect(0,0,size,size);
    const k=size/(gold?360:384);
    ctx.save();ctx.scale(k,k);ctx.imageSmoothingQuality='high';
    const {pic,ox,oy}=faces[0];
    ctx.translate(gold?139:183,gold?223:259);ctx.scale(1.07,1.07);
    ctx.drawImage(pic,-ox,-oy);
    ctx.restore();
  }
  return {draw,portrait};
}

// Both mountain playtests use screen coordinates. Leave room above the
// hero for a turn when she has her back to the edge of the screen.
function mountainCompanions(c,art){
  const fliers={fire:makeSkyDragon(art['blaze-rig'],'fire'),gold:makeSkyDragon(art['gold-rig'],'gold')};
  const sheet=document.createElement('canvas');sheet.width=576;sheet.height=328;
  const fine=sheet.getContext('2d');
  fine.scale(2,2);fine.imageSmoothingQuality='high';
  function draw(p,height=158,compact=false){
    const {dragon:k,face,t}=p;
    if(!fliers[k]&&k!=='luck')return false;
    const size=compact?.82:1;
    const x=Math.max(109,Math.min(1491,p.x-151*size*face));
    const gap=Math.max(0,1-Math.abs(x-p.x)/116);
    const y=Math.max(87,p.y-height-87*gap+10*Math.sin(t*3.14));
    if(k==='luck'){
      fine.clearRect(0,0,288,164);
      drawLucky(fine,art['lucky-rig.png'],144,82,220*size,face,t);
      c.drawImage(sheet,x-144,y-82,288,164);
    }else{
      const isCaster=p.shot&&(p.shot.k||p.shot.kind||(p.shot.fire?'fire':'gold'))===k;
      fliers[k].draw(c,x,y,(k==='fire'?209:235)*size,face,t,{spell:isCaster?p.wand:0,run:p.run,lift:p.lift,
        castAge:isCaster?t-p.shot.t:-1});
    }
    return true;
  }
  return {draw,fliers};
}

;
// A small moving combustion field shared by the crossing and mountain.
// All points are in the caller's drawing space. The camera moves the plume,
// shadow and reflections together. No readback from the destination canvas.
function makeBlazeLight(){
  const {sin,cos,PI,sqrt,floor,abs,min,max,hypot}=Math;
  const sat=v=>max(0,min(1,v)),ease=x=>(x=sat(x),x*x*(3-2*x));
  const mix=(x,y,t)=>x+(y-x)*t,tau=PI*2;
  function layer(w,h){
    const a=document.createElement('canvas');a.width=w;a.height=h;
    return a.getContext('2d');
  }
  const heat=layer(464,292),copy=layer(496,324),wash=layer(672,672);
  const fire=layer(440,262),pixels=fire.createImageData(440,262),rgba=pixels.data;
  // Seamless, filtered density and curl. Large billows roll over smaller
  // ridges at different velocities so separated sparks rise with the gas.
  const noise=new Float32Array(256*256),sine=new Float32Array(1024);
  let seed=827449;
  const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  for(let i=0;i<1024;i++)sine[i]=sin(i*PI/512);
  for(let n=4;n<=64;n*=2){
    const table=Float32Array.from({length:n*n},()=>rand()*2-1);
    const weight=.95*Math.pow(n/4,-.82);
    for(let j=0;j<256;j++){
      const y=j*n/256,v=floor(y),a=v*n,b=((v+1)%n)*n,fy=ease(y-v);
      for(let i=0;i<256;i++){
        const x=i*n/256,u=floor(x),uu=(u+1)%n,fx=ease(x-u);
        noise[j*256+i]+=weight*mix(mix(table[a+u],table[a+uu],fx),mix(table[b+u],table[b+uu],fx),fy);
      }
    }
  }
  const N=(x,y)=>noise[(((y+65536)|0)&255)*256+(((x+65536)|0)&255)];
  const S=a=>sine[(a*162.975|0)&1023];
  // Emission lookup from the cool, translucent red envelope through orange,
  // lemon and the pearl-white inner flame. Keep contrast on a bright sky.
  const colors=[[142,24,9,0],[199,30,4,109],[248,53,5,218],[255,91,4,255],
    [255,146,5,255],[255,188,21,255],[255,222,67,255],[255,242,132,255],
    [255,251,185,255],[255,255,239,255]];
  const lut=new Uint8ClampedArray(1024);
  for(let i=0;i<256;i++){
    const u=i/255*(colors.length-1),id=min(colors.length-2,floor(u));
    for(let j=0;j<4;j++)lut[4*i+j]=mix(colors[id][j],colors[id+1][j],u-id);
  }
  const lamps=[],spangles=Array.from({length:64},()=>[rand(),rand(),rand(),rand()]);
  let t,jet,vent,beat;
  function begin(time,stream,stove){
    t=time;jet=null;vent=stove;lamps.length=0;
    beat=.96+.065*sin(t*18)+.038*sin(37*t+1.6)+.053*sin(t*8.86);
    if(stream&&stream.power>.001){
      const {x,y,tx,ty,face,power,age}=stream;
      const dx=(tx-x)*face,h=ty-y,reach=ease(age/.22);
      const dist=stream.aimed?Math.hypot(dx,h):dx;
      const length=38+(max(42,min(342,dist))-38)*reach;
      const rise=stream.aimed?0:min(112,max(-120,h))*reach;
      const angle=stream.aimed?Math.atan2(h,dx):0;
      const stretch=stream.aimed?(38+(max(18,dist)-38)*reach)/length:1;
      const spanX=length*stretch*cos(angle),spanY=rise+length*stretch*sin(angle);
      const strength=sat(power)*ease(age/.064);
      jet={x,y,length,rise,spanX,spanY,angle,stretch,face,power:strength,age,impact:Number(stream.impact||0)*reach};
      const hot=power*beat*ease(age/.046);
      lamps.push({x:x+face*min(32,length*.21),y:y-6,r:304,a:1.07*hot},
        {x:x+face*spanX*.84,y:y+spanY*.84-20,r:325,a:hot*.82*reach});
    }
    if(vent&&vent.power>.001)lamps.push({x:vent.x,y:vent.y,r:284,a:vent.power*.77*beat});
  }
  function pool(ctx,x,y,rx,ry,col,a){
    if(a<=.002)return;
    ctx.save();ctx.globalAlpha*=sat(a);ctx.translate(x,y);ctx.scale(rx,ry);
    const g=ctx.createRadialGradient(0,0,0,0,0,1);
    g.addColorStop(0,col);g.addColorStop(.24,col+'a6');g.addColorStop(.55,col+'42');g.addColorStop(1,col+'00');
    ctx.fillStyle=g;ctx.fillRect(-1,-1,2,2);ctx.restore();
  }
  // Warm the painted surface and wrap the brighter amber along boundaries
  // that face the flame. Offset the *exact* pose, including fingers and hair.
  function shade(ctx,ox=0,oy=0,body=false){
    const pic=ctx.canvas,w=pic.width,h=pic.height;
    for(const l of lamps){
      const x=l.x-ox,y=l.y-oy,r=l.r;
      if(x<-r||x>w+r||y<-r||y>h+r||l.a<.01)continue;
      const ax=max(0,floor(x-r)),ay=max(0,floor(y-r));
      const sw=min(w-ax,Math.ceil(2*r)+1),sh=min(h-ay,Math.ceil(2*r)+1);
      if(sw<1||sh<1)continue;
      const mx=body?w*.5:x,my=body?h*.43:y+120;
      const d=hypot(x-mx,y-my)||1,dx=(mx-x)/d,dy=(my-y)/d;
      wash.clearRect(0,0,sw,sh);wash.save();
      // Whole-surface bounce, stronger on skin and cloth.
      wash.drawImage(pic,ax,ay,sw,sh,0,0,sw,sh);
      wash.globalCompositeOperation='source-in';
      const g=wash.createRadialGradient(x-ax,y-ay,0,x-ax,y-ay,r);
      g.addColorStop(0,'#ff993d');g.addColorStop(.28,'#ff7115de');
      g.addColorStop(.59,'#f9460b78');g.addColorStop(1,'#ff2c0200');
      wash.fillStyle=g;wash.fillRect(0,0,sw,sh);
      ctx.save();ctx.globalCompositeOperation='screen';
      ctx.globalAlpha=sat(l.a*(body?.21:.33));
      ctx.drawImage(wash.canvas,0,0,sw,sh,ax,ay,sw,sh);
      // The covered side of each edge gets less light.
      wash.globalCompositeOperation='destination-out';
      wash.globalAlpha=.97;
      const reach=body?9:17;
      wash.drawImage(pic,ax,ay,sw,sh,dx*reach,dy*reach,sw,sh);
      ctx.globalCompositeOperation='lighter';ctx.globalAlpha=sat(l.a*(body?.19:.34));
      ctx.drawImage(wash.canvas,0,0,sw,sh,ax,ay,sw,sh);
      wash.globalAlpha=.95;wash.drawImage(pic,ax,ay,sw,sh,dx*3,dy*3,sw,sh);
      ctx.globalAlpha=sat(l.a*(body?.62:.71));
      ctx.drawImage(wash.canvas,0,0,sw,sh,ax,ay,sw,sh);
      ctx.restore();wash.restore();
    }
  }
  // Split turbulent columns into horizontal and vertical refractions. An
  // elliptical mask feathers the displacement back to the undistorted scene.
  function shimmer(c,cx,cy,rx,ry,energy,phase){
    const matrix=c.getTransform(),amp=energy*beat;
    const left=Math.round(cx-rx),top=Math.round(cy-ry),w=Math.ceil(rx*2),h=Math.ceil(ry*2);
    const sx=left+matrix.e,sy=top+matrix.f;
    if(amp<.025||sx>=c.canvas.width||sx+w<0||sy>=c.canvas.height||sy+h<0)return;
    copy.clearRect(0,0,w+32,h+32);
    copy.drawImage(c.canvas,sx-16,sy-16,w+32,h+32,0,0,w+32,h+32);
    heat.clearRect(0,0,w,h);
    for(let j=0;j<h;j+=2){
      const v=j+120*t,u=v*.094+phase;
      const bend=(3.8*sin(u+.61*sin(.022*v))+2*sin(2.16*u-1.9*t)+1.3*sin(u*3.72+phase))*amp;
      const lift=(1.5*sin(u*1.37)+1.3*sin(u*.53-t*2.1))*amp;
      heat.drawImage(copy.canvas,16+bend,16+j+lift,w,2,0,j,w,2);
    }
    heat.save();heat.globalCompositeOperation='destination-in';heat.translate(rx,ry);heat.scale(rx,ry);
    const mask=heat.createRadialGradient(0,.12,0,0,0,1);
    mask.addColorStop(0,'#ffffffff');mask.addColorStop(.38,'#ffffffcf');mask.addColorStop(.79,'#ffffff49');mask.addColorStop(1,'#ffffff00');
    heat.fillStyle=mask;heat.fillRect(-1,-1,2.1,2.1);heat.restore();
    c.save();c.globalAlpha*=sat(amp*1.31);
    // A smaller sideways deflection travels through the broad rising curl.
    for(let j=0;j<w;j+=4){
      const dy=amp*(2.22*sin(j*.084+t*7+phase)+1.08*sin(j*.178-t*9));
      c.drawImage(heat.canvas,j,0,min(w-j,4),h,left+j,top+dy,min(w-j,4),h);
    }
    c.restore();
  }
  function distort(c){
    if(vent)shimmer(c,vent.x,vent.y-124,88,130,vent.power*.79,1.7);
    if(jet){
      const {x,y,face,spanY:rise,spanX:length,power}=jet;
      shimmer(c,x+face*length*.58,y+rise*.63-101,min(219,abs(length)*.45+70),126,power,3.2);
    }
  }
  // Rippling vertical images of both fires, broken up by the wavelets.
  function water(c,waterline){
    c.save();c.globalCompositeOperation='screen';
    for(const l of lamps){
      const dy=max(0,waterline-l.y),k=sat(1-dy/610)*l.a;
      if(k<.02)continue;
      pool(c,l.x,waterline+3,218,166,'#ff6011',.36*k);
      for(let i=0;i<48;i++){
        const f=i/48,u=t*3.27+i*13.5;
        const flicker=(.47+.53*cos(u*.39))**2;
        const y=waterline-62+f*271+sin(u)*5;
        const x=l.x+sin(i*3.9+t*2)*(.29+f)*80+sin(i*9.1-t)*19;
        const a=k*(1-f)*min(1,8*f)*flicker;
        pool(c,x,y,(35+49*flicker),4+2*f,'#ff9328',a);
        c.globalAlpha=sat(a*.91);c.fillStyle='#fff5a9';c.fillRect(x-15,y,30,1.4);c.globalAlpha=1;
      }
    }
    c.restore();
  }
  // The stream is attached to the wand. A fast horizontal flow feeds a
  // slower upward plume at the contact point. Sample both in the same field
  // so the flame breaks into curls instead of ending in a hard-edged decal.
  function flame(c){
    const {x,y,length:len,rise,face,power,age,impact}=jet;
    if(power<.005)return;
    const size=.44+.56*power,tip=sin(t*17)*2,edge=min(440,Math.ceil(len+92));
    const rush=t*311,drift=t*126,inv=1/len;
    rgba.fill(0);
    for(let i=0;i<edge;i++){
      const dx=i-10,u=sat(dx*inv),taper=ease((dx+8)/16),band=sin(u*PI);
      const sway=(S(dx*.048-t*11)*5+S(dx*.115-t*22)*1.9)*u;
      const axis=rise*u-(10+4*S(11*t))*band+(7*S(dx*.026-8*t)+6*S(dx*.041-11*t))*band-
          (1-impact)*32*u*u*u;
      const r=size*(6.1+(30-3*impact)*u+7*band),nx=dx-rush;
      const falloff=max(0,dx-len)*.032+(1-impact)*.79*u*u*u*u,top=-113*u-40*band-33;
      const lo=max(-182,floor(axis+top)),hi=min(76,Math.ceil(axis+r*1.58+20));
      for(let j=lo;j<hi;j++){
        const dy=j-axis,up=max(0,-dy),v=dy+drift;
        const a=N(nx*.89+up*.52,v*.98),b=N(dx*1.45+drift*.28,j+drift*1.37),
          curl=N(nx*1.68+31*b+v*.27,v*2.31+20*a),
          fine=N(dx*4.91-rush*2.1+curl*19,j*4.3+drift*2.47+14*b);
        const eddy=(a*.58+curl*.35+fine*.18);
        const spread=r*(.96+.41*eddy),h=dy+sway+r*(.45*a+.19*curl)+r*.16;
        const streak=abs(h)/max(2,spread);
        const jetDensity=1.19-streak*(h>0?1.12:.95)-u*.54+.36*eddy-falloff;
        // Fast fire rises off the slower upper edge of the stream.
        const tongues=.61-(abs(dy+19*u)/(r+up*.62))-.18*(1-u)+
          eddy*.53+b*.38+.15*fine-falloff*.74-.0045*up;
        const p=dx-len+up*(.13+.24*b)+9*b+4*curl;
        const plume=impact*(.93-abs(p)/(size*37)-abs(dy+12-tip)/(dy<0?size*89:21)+
          .49*b+.24*curl+.13*fine);
        let e=max(jetDensity,tongues,plume)*taper;
        if(e<=0)continue;
        e*=sat((dy-top)/25)*sat((i-1)*.19)*sat((hi-j)/10)*sat((edge-i)/38);
        const k=(min(255,e*242*(.68+.32*power))|0)*4,q=(i+(j+183)*440)*4;
        rgba[q]=lut[k];rgba[q+1]=lut[k+1];rgba[q+2]=lut[k+2];rgba[q+3]=lut[k+3]*power;
      }
    }
    fire.putImageData(pixels,0,0);
    c.save();c.translate(x,y);c.scale(face,1);
    if(jet.angle)c.rotate(jet.angle);
    if(jet.stretch!==1)c.scale(jet.stretch,1);
    c.globalCompositeOperation='screen';
    pool(c,len*.5,rise*.49-9,len*.74+26,85,'#ff5a0c',power*.87);
    pool(c,len,rise-18,99,127,'#ff6316',power*.79);
    c.globalCompositeOperation='source-over';
    c.drawImage(fire.canvas,0,0,edge,262,-10,-183,edge,262);
    c.globalCompositeOperation='lighter';
    pool(c,4,-1,24,18,'#ff9131',power*.66);
    pool(c,len*.48,rise*.49-14,len*.61,28,'#ff5c00',power*.33);
    for(let i=0;i<spangles.length;i++){
      const [a,b,d,e]=spangles[i],v=(a+t*(1.04+e*.83))%1;
      if(v>age*2.3)continue;
      const u=min(1,d*.7+v*.84);
      const px=len*u+v*(e-.29)*86+sin(7*v+tau*b)*12*u;
      const py=rise*u-10*sin(u*PI)+30*(b-.55)-v*v*(58+121*e)+9*v*sin(9*v+d*7);
      const f=sat(power*beat*sin(v*PI)*(.52+e*.88));
      ember(c,px,py,f,1.2+2.2*b,v-1);
    }
    c.restore();
  }
  function ember(c,x,y,f,r,tilt){
    if(f<.04)return;
    pool(c,x,y,r*3.4,r*3.4,'#ff670b',f*.42);
    c.save();c.translate(x,y);c.rotate(tilt);
    c.globalAlpha=f;c.fillStyle='#ffad32';
    c.beginPath();c.ellipse(0,0,.54*r,1.39*r,0,0,tau);c.fill();
    c.globalAlpha*=.85;c.fillStyle='#fff5b2';c.fillRect(-r*.23,-r*.62,r*.46,r*1.24);
    c.restore();
  }
  function stove(c){
    if(vent&&vent.power>.01){
      const {x,y,power}=vent;
      c.save();c.globalCompositeOperation='lighter';
      pool(c,x,y,60,58,'#ff5109',power*.73*beat);
      pool(c,x,y,18,29,'#ffac19',power*.86*beat);
      for(let i=0;i<17;i++){
        const [a,b,d,e]=spangles[i],v=(a+t*(.57+.47*e))%1;
        const px=x+v*(b-.5)*106+sin(7*v+tau*a)*11;
        ember(c,px,y-v*(82+70*d),power*sin(PI*v)*.91,.8+1.3*d,b-.4);
      }
      c.restore();
    }
  }
  function draw(c){if(jet)flame(c)}
  return {begin,shade,distort,water,stove,draw};
}

;
// Materials have world coordinates. This simulation knows about ground and
// water surfaces, but nothing about a route, a kettle, an exit or a hero.
function makeElementField(width,emit=()=>{},wave){
  const {abs,min,max,hypot,exp}=Math,limit=(v,a,b)=>min(b,max(a,v));
  const patches=[],links=[],pending=[];
  let serial=0,clock=0;
  const clear=()=>{patches.length=links.length=pending.length=serial=0};
  const solid=p=>p.type==='light'||p.type==='ice'||p.type==='platform';
  // A spill freezes downstream from its source. A still pool freezes out
  // from the point of impact. Share the moving edge with the renderer.
  const radius=p=>solid(p)&&!p.crest&&p.type!=='platform'?p.r*Math.sqrt(limit((clock-p.born)/.32,0,1)):p.r;
  const center=(p,r=radius(p))=>p.grade?p.x-p.r+r:p.x;
  const freezeDelay=(p,dx)=>.32*(p.grade ? .5+.5*dx/p.r : dx/p.r)**2;
  function at(id){return id==null?null:id<0?links[-id-1]:patches.find(p=>p.id===id)}
  function top(p,x){
    if(p.grade)return p.y+(x-p.x+p.r)*p.grade;
    if(p.link){
      const u=limit(.5+(x-p.x)/(2*p.r),0,1);
      return p.startY+(p.endY-p.startY)*u-p.rise*4*u*(1-u);
    }
    if(!p.crest)return p.y+(p.type==='light'?19:p.type==='ice'?6:0)*((x-p.x)/p.r)**2;
    const fraction=min(1,.5+.5*(x-p.x)*p.dir/p.r);
    return p.base-wave.drop(fraction)*p.scale;
  }
  function slope(p,x){
    return Math.atan((top(p,x+1)-top(p,x-1))*.5);
  }
  // Gold can close a modest gap between two light anchors. Check the nearest
  // anchor on either side, never a more distant one behind it. A vertical
  // climb or a long open stretch still needs lift or speed.
  function neighbors(p){
    const pair=[null,null];
    for(const q of patches){
      if(q===p||q.type!=='light')continue;
      const i=q.x>p.x?1:0;
      if(!pair[i]||abs(q.x-p.x)<abs(pair[i].x-p.x))pair[i]=q;
    }
    return pair.filter(q=>{
      if(!q)return false;
      const gap=abs(q.x-p.x)-p.r-q.r;
      return gap>0&&gap<=410&&abs(q.y-p.y)<=16+gap*.33;
    });
  }
  // Links have their own negative ids. They cost no extra material slots,
  // can't be targeted again and remain walkable after later casts and retries.
  function join(p,t){
    for(const q of neighbors(p)){
      const [a,b]=p.x<q.x?[p,q]:[q,p];
      const left=a.x+a.r-26,right=b.x-b.r+26;
      const startY=top(a,left),endY=top(b,right);
      links.push({id:-links.length-1,link:true,type:'light',from:p.id,to:q.id,x:(left+right)/2,r:(right-left)/2,
        startY,endY,rise:min(25,(right-left)*.07),dir:p===a?1:-1,
        born:t+.29,duration:.15+(right-left)/1300});
    }
  }
  // Painting and support share the same advancing front of light.
  const litLength=p=>2*p.r*limit((clock-p.born)/p.duration,0,1);
  function support(x,before,after,walk=false){
    let best=null;
    function consider(p){
      const y=top(p,x);
      if(walk?abs(y-after)>13:y>after||y<before-3)return;
      if(!best||y<best.y)best={id:p.id,type:p.type,y};
    }
    for(const p of patches){
      if(!solid(p))continue;
      if(p.crest){
        const along=p.r+p.dir*(x-p.x);
        if(along>2*p.r||along< -159*p.scale||abs(along)>(clock-p.born)*p.r*wave.rate*2)continue;
      }else{
        const r=radius(p);
        if(abs(x-center(p,r))>r)continue;
      }
      consider(p);
    }
    for(const p of links){
      if(clock<=p.born||abs(x-p.x)>p.r||p.r+(x-p.x)*p.dir>litLength(p))continue;
      consider(p);
    }
    return best;
  }
  function target(kind,who,grounds,point){
    const {x,y,face}=who;
    const direction=point&&abs(point.x-x)>24?Math.sign(point.x-x):face;
    const reach=kind==='gold'?890:660;
    const ahead=kind==='water'?182:kind==='ice'?310:426;
    const aim=point||{x:x+ahead*direction,y};
    const canReach=(px,py)=>hypot(px-x,(py-y)*.8)<=reach;
    const inFront=px=>(px-x)*direction>=-35;
    const eligible={fire:['wet','ice','wave'],gold:['mist'],ice:['wet','mist','wave'],luck:['mist']}[kind]||[];
    let match=null,score=Infinity;
    for(const p of patches){
      if(!eligible.includes(p.type)||!inFront(p.x+p.r*direction*.69))continue;
      // A broad cloud is still in reach when its nearer droplets are.
      const hitX=p.type==='mist'?limit(x,p.x-.74*p.r,p.x+.74*p.r):p.x;
      if(!canReach(hitX,p.y))continue;
      const d=hypot(max(0,abs(p.x-aim.x)-p.r*.78),p.y-aim.y);
      if(point&&d>(p.crest?161:119))continue;
      if((kind==='fire'||kind==='ice')&&p.id===who.foot&&!point)continue;
      const cost=point?d:hypot(p.x-x,p.y-y);
      if(cost<score){score=cost;match=p}
    }
    const shot=(material,px,py,id)=>({kind,material,x:px,y:py,id,dir:direction});
    if(match){
      const result=shot(match.type,match.x,match.y,match.id);
      if(match.crest&&kind==='ice'){
        result.x=match.x-match.dir*match.r*.88;result.y=top(match,result.x);
      }
      return result;
    }
    if(kind==='luck'||kind==='gold')return null;
    let best=null;
    for(const g of grounds){
      if(kind!=='water'&&g.type!=='water')continue;
      const left=g.left+12,right=g.right-12;
      if(right<left)continue;
      const px=limit(aim.x,left,right);
      if(!canReach(px,g.y)||!inFront(px))continue;
      if(point&&(abs(aim.x-px)>57||abs(aim.y-g.y)>167))continue;
      if(!point&&kind!=='water'&&abs(px-x)<70)continue;
      if(!point&&kind==='water'&&abs(px-x)<45)continue;
      const cost=hypot(px-aim.x,(g.y-aim.y)*(point?1:.2));
      if(cost<score){
        score=cost;best=shot(g.type,px,g.y);
        best.bounds=[g.left,g.right];
      }
    }
    return best;
  }
  function cast(action,t){
    if(!action)return;
    const wait=action.kind==='gold'?.23:.18;
    pending.push({...action,when:t+wait});
  }
  function apply(a,t){
    let p=a.id?patches.find(el=>el.id===a.id):null;
    // Rapid switches cannot convert the same droplet twice.
    if(a.id&&(!p||p.type!==a.material))return;
    const type=a.kind==='water'&&a.material==='water'?'wave':
      {gold:'light',fire:'mist',ice:'ice',water:'wet'}[a.kind];
    if(!type)return;
    if(type==='wave'){
      // A single body of moving water can only have one crest at a point.
      const w=a.bounds[1]-a.bounds[0],r=min(w*.43,wave.run*.411);
      const cx=limit(a.x,a.bounds[0]+r,a.bounds[1]-r);
      const overlaps=patches.filter(q=>q.crest&&abs(q.x-cx)<q.r+r&&q.base===a.y);
      if(overlaps.some(q=>q.type==='ice')){emit('occupied');return}
      // Recast on moving water to raise the next curl where you aimed.
      for(const q of overlaps)patches.splice(patches.indexOf(q),1);
      if(patches.length>=32){emit('full');return}
      p={id:++serial,x:cx,type,base:a.y,r,born:t,crest:true,raised:t,dir:a.dir,scale:r*2/wave.run};
      p.y=top(p,cx);patches.push(p);emit('puddle',p);
      return;
    }
    if(p?.type==='wave'&&type==='ice'){
      p.type='ice';p.born=t;emit('frost',a);return;
    }
    if(!p){
      p=patches.find(el=>el.type===type&&abs(el.x-a.x)<(type==='wet'?70:85)&&abs(el.base-a.y)<9);
      if(p){
        if(type==='mist'){p.r=min(288,p.r+31);p.heated=t}
        return;
      }
      // Full scenes keep existing footholds. A predictable reset is safer
      // than removing a platform under a player to make room for a new one.
      if(patches.length>=32){emit('full');return}
      p={id:++serial,x:a.x,y:a.y};
      patches.push(p);
    }
    const air=p.type==='mist',base=p.y,oldR=p.r;
    p.crest=false;
    Object.assign(p,{type,base,source:p.x,born:t,heated:t,vx:0,push:-10,drift:0});
    if(type==='wet'){
      p.r=min(126,(a.bounds[1]-a.bounds[0])/2);
      p.x=limit(p.x,a.bounds[0]+p.r,a.bounds[1]-p.r);
    }else if(type==='mist'){
      p.r=173;p.y=base-14;
    }else if(type==='ice'){
      // A frozen cloud fans out into a runway with room for a skating start.
      p.r=air?min(356,oldR+68):a.id?127:214;
      p.y=air?base:base-(a.id?24:35);
    }else{
      p.r=oldR;
      join(p,t);
    }
    emit(({light:'reveal',ice:'frost',mist:'boil',wet:'puddle'})[type],p);
  }
  function tick(t,dt,heating,wind){
    clock=t;
    for(let i=0;i<pending.length;){
      if(pending[i].when>t){i++;continue}
      apply(pending.splice(i,1)[0],t);
    }
    for(const p of patches){
      if(p.type!=='mist')continue;
      const age=t-p.born;
      if(heating&&abs(heating.tx-p.source)<90&&abs(heating.ty-p.base)<50){
        p.heated=t;p.r=min(288,p.r+dt*78);
      }
      // Use the exact pressure that bends the reeds and ruffles the river.
      // One gust can move multiple clouds. Solid surfaces never move.
      const force=wind?.pressure(p.x)||0;
      if(force){p.vx=limit(p.vx+force*1700*dt,-830,830);p.push=t}
      const decay=exp(-2.23*dt);
      p.x=limit(p.x+p.vx*(1-decay)/2.23,70,width-70);
      p.vx*=decay;
      p.drift=min(72,p.drift+dt*abs(p.vx)*.092);
      // The first cloud rises quickly, then comes to rest. A slow reader
      // can still use it. Gold catches it at its current altitude.
      p.y=max(p.minY??172,p.base-14-117*(1-exp(-4.1*age))-82*(1-exp(-.94*age))-p.drift);
    }
  }
  return {patches,links,clear,at,top,slope,radius,center,freezeDelay,litLength,neighbors,target,cast,tick,support,inFlight:()=>pending.length>0};
}
if(typeof module!=='undefined')module.exports=makeElementField;

;
// A single piece of geography. All teams share the banks, water and boat.
// Drawing, collisions, replays and the deterministic movement tests use this model.
const crossingLayout = {
  width:3510, height:900, west:606, bank:615, water:725, lip:1186,
  freezeRate:1.66, strike:35,
  east:2395, terrace:503, prism:3080, deck:290, mooring:1455,kettle:510,
  pairs:{ice:['ice','bubble'],sail:['water','luck'],chase:['ice','luck'],leap:['water','bubble'],
    sun:['fire','gold'],steam:['fire','bubble']},
  titles:{ice:'Ice arch',sail:'Red sail',chase:'Sail chase',leap:'Bubble leap',sun:'Sun bridge',steam:'Steam lift',free:'Free play'},
  names:{ice:'Frost',bubble:'Pip',water:'Splash',luck:'Lucky',fire:'Blaze',gold:'Gold'}
};
function sunwheelCrossing(event=()=>{},challenge=null,travel=null){
  const L=crossingLayout,{min,max,sin,abs,hypot}=Math;
  const clamp=(v,l=0,h=1)=>min(h,max(l,v)),approach=(v,n,d)=>v+clamp(n-v,-d,d);
  const wave={run:L.lip-L.west,rate:L.freezeRate,
    drop:u=>L.water-L.bank+(u<0?-.00286*(u*(L.lip-L.west))**2:129*u*u)};
  const ramp=x=>L.water-wave.drop(clamp((x-L.west)/wave.run));
  const slope=x=>Math.atan(-258*clamp((x-L.west)/(L.lip-L.west))/(L.lip-L.west));
  const held=new Set(),won=new Set(),best=Object.fromEntries(Object.keys(L.pairs).map(key=>[key,0]));
  const s={t:0},ship={},stars=[];
  const createField=typeof module!=='undefined'?require('./playfield.js'):makeElementField;
  const wind=(typeof module!=='undefined'?require('./wind.js'):makeWindField)();
  const field=createField(L.width,(name,patch)=>{
    if(name==='full')say('The river is full. Restart to clear your creations.');
    else if(name==='occupied')say('Melt the ice with Blaze to make room.',1.9);
    else event(name,patch);
  },wave);
  const grounds=[{type:'ground',left:0,right:L.west,y:L.bank},
    {type:'water',left:L.west,right:L.east,y:L.water},
    {type:'ground',left:L.east,right:L.width,y:L.terrace}];
  function sunlight(x){
    const u=clamp((x-L.west)/(L.east-L.west));
    return L.bank+(L.terrace-L.bank)*u-190*sin(Math.PI*u);
  }
  const hot=()=>s.heatAt>=0&&s.t>=s.heatAt;
  const span=()=>s.bridgeAt<0?0:clamp((s.t-s.bridgeAt)*.85);
  const end=L.east-L.deck-34;
  const gravity=1730;
  function say(note,duration=2.35){s.note=note;s.until=s.t+duration}
  function place(x,y,floor){
    travel?.clear();
    Object.assign(s,{x,y,floor,vx:0,vy:0,face:1,groundTime:0,buffer:0,flight:0,
      coyote:0,burst:false,floating:false,surf:false,windup:false,skating:false,skateCarry:0,
      stride:0,chain:0,land:-4,launched:false,miss:0,wet:0,wand:0,swap:-2,shot:null,
      aim:0,turn:0,launchAt:-3,lock:0,boarding:false,deckJump:false,queuedBubble:false,fireUntil:-1,foot:null,queuedCast:null});
    held.clear();
  }
  function moor(){
    Object.assign(ship,{x:L.mooring,y:L.water-38,v:0,wind:-5,aboard:false,
      driven:false,beached:false,heave:-4});
  }
  function begin(route='ice'){
    if(puzzle)route='free';
    const free=route==='free',team=free?['fire','gold','bubble','ice','water','luck']:L.pairs[route];
    if(!team)return;
    field.clear();wind.clear();
    Object.assign(s,{route,free,team,kind:team[0],partner:team[1],note:'',until:0,ice:0,freeze:-1,heatAt:-1,bridgeAt:-1,
      reached:false,done:false,finish:-1,count:0,checkpoint:'west',fails:0});
    moor();
    place(285,L.bank,'west');
    stars.length=0;
    const trail={
      ice:[[762,530],[1053,473],[1430,315],[1770,227],[2130,274]],
      sail:[[826,540],[1188,476],[1648,600],[2060,602],[2388,411]],
      chase:[[762,530],[1053,473],[1430,304],[1783,440],[2403,391]],
      leap:[[826,540],[1188,476],[1648,600],[1910,376],[2256,330]],
      sun:[805,1150,1500,1850,2200].map(x=>[x,sunlight(x)-81]),
      steam:[[705,306],[1000,165],[1420,192],[1810,235],[2180,300]],
      free:[[387,304],[1012,419],[1475,211],[2030,462],[2640,293]]
    }[route];
    for(const [x,y] of trail)stars.push({x,y,got:false});
    puzzle?.start();
    event('begin');
  }
  function select(next){
    if(!s.team.includes(next)||next===s.kind||s.miss||s.done)return;
    if(s.kind==='fire')s.fireUntil=min(s.fireUntil,s.t);
    s.partner=s.kind;
    if(s.free){s.until=0;s.queuedCast=null}
    s.kind=next;s.swap=s.t;s.wand=0;s.floating=false;s.queuedBubble=false;
    if(next!=='ice')s.skating=false;
    if(next!=='water')s.surf=false;
    event('swap');
    if(!puzzle&&next==='bubble'&&(s.launched||s.skateCarry)&&held.has('power'))bubble();
  }
  function retry(fromStart=false){
    const ice=s.ice,where=fromStart?'west':s.checkpoint;
    if(s.done||fromStart){begin(s.route);return}
    if(puzzle){puzzle.respawn();event('retry');return}
    if(where==='boat'){
      place(ship.x+L.deck*.48,ship.y,'boat');
      if(!s.free)s.kind=s.team[1];
    }else if(where==='east'){
      place(L.east+120,L.terrace,'east');
    }else{
      // A gust cast in midair can send an empty boat downriver.
      // Until she actually boards, a retry brings it back to the mooring.
      moor();place(345,L.bank,'west');if(!s.free)s.kind=s.team[0];
      if(ice>0){s.freeze=s.t-1;s.ice=1}
    }
    s.until=0;wind.clear();event('retry');
  }
  function bolt(tx,ty,kind,sail=false){
    s.shot={t:s.t,x:s.x,y:s.y,tx,ty,kind,face:s.face,sail,free:s.free&&!puzzle};
    s.aim=Math.atan2(ty-s.y+87,max(20,abs(tx-s.x)-65));s.wand=1;
    if(kind==='luck')wind.send(s.shot);
    event('wand',s.shot);
  }
  function aim(point,touch=false){
    if(puzzle)return puzzle.aim(point,touch);
    if(!s.free||s.kind==='bubble')return null;
    const chosen=field.target(s.kind,s,grounds,point);
    const mast=ship.x+L.deck*.62,top=ship.y-155;
    if(s.kind==='luck'&&abs(s.x-mast)<566&&abs(s.y-top)<328&&
      (point?abs(point.x-mast)<139&&abs(point.y-top)<169:!chosen&&(mast-s.x)*s.face>=-168)){
      return {x:mast,y:top,kind:s.kind,material:'sail'};
    }
    return chosen;
  }
  function create(point,buffer=true){
    if(s.kind==='bubble'){bubble();return}
    // A second wand can be pressed while the first spell is travelling.
    // Resolve against the actual material when that spell hits, even if
    // another surface further away would be eligible for auto-aim now.
    if(buffer&&field.inFlight()&&s.kind!=='luck'){
      s.queuedCast={point,expires:s.t+.25};return;
    }
    const a=aim(point),sail=a?.material==='sail';
    if(a&&abs(a.x-s.x)>22&&!(sail&&s.floor==='boat'&&!point))s.face=a.x<s.x?-1:1;
    else if(point&&abs(point.x-s.x)>22)s.face=point.x<s.x?-1:1;
    if(s.kind==='fire')s.fireUntil=s.t+.47;
    bolt(a?.x??s.x+320*s.face,a?.y??s.y-104,s.kind,sail);
    s.shot.material=a?.material;
    if(a?.material==='mist')s.shot.follow=a.id;
    s.until=0;
    if(!a){
      if(s.kind!=='luck')say(({gold:'Shine on a cloud of mist.',fire:'Heat the river, ice or a puddle.',
        ice:'Aim at water or mist.',water:'Aim at grass to make a puddle.'})[s.kind],1.9);
    }else if(a.kind!=='luck')field.cast(a,s.t);
  }
  function cast(point){
    if(s.wand>.65&&!(s.free&&s.kind==='fire'&&s.t>=s.fireUntil))return;
    if(s.free){create(point);return}
    if(s.kind==='fire'||s.kind==='gold'){
      const fire=s.kind==='fire',dx=L.kettle-s.x;
      const aimed=s.floor==='west'&&abs(dx)<=387&&dx*s.face>=-86;
      const kindle=fire&&aimed&&s.heatAt<0;
      const reveal=!fire&&aimed&&s.heatAt>=0&&s.bridgeAt<0;
      if(kindle)s.heatAt=s.t+.21;
      if(reveal)s.bridgeAt=max(s.heatAt,s.t)+.23;
      if(fire)s.fireUntil=s.t+.68;
      if((kindle||reveal)&&abs(dx)>65)s.face=dx>0?1:-1;
      bolt(kindle?L.kettle:reveal?L.west+19:s.x+352*s.face,
        kindle?L.bank-70:reveal?L.bank-156:s.y-112,s.kind);
      s.shot.target=kindle||reveal;
      return;
    }
    if(s.kind==='ice'&&s.x<=L.west+85&&s.ice===0){
      s.face=1;bolt(L.west+L.strike,L.bank-2,s.kind);
      if(s.freeze<0)s.freeze=s.t+.14;
      return;
    }
    const mast=ship.x+L.deck*.62;
    // Once moored, leave the wand free to blow through either bank.
    if(s.kind==='luck'&&!ship.beached&&abs(s.x-mast)<549&&abs(s.y-(ship.y-155))<292){
      s.face=s.x>mast?-1:1;bolt(mast,ship.y-155,s.kind,true);
      ship.wind=s.t;ship.driven=true;
      ship.v=max(ship.aboard?135:208,ship.v);
      event('wind');return;
    }
    if(s.kind==='bubble'){bubble();return}
    if(s.kind==='water'){surf();return}
    bolt(s.x+320*s.face,s.y-104,s.kind);
  }
  function launch(vy){
    s.floor=null;s.foot=null;s.vy=vy;s.buffer=0;s.coyote=0;s.flight=0;s.lock=0;
    s.skating=s.surf=s.boarding=false;
  }
  function jump(){
    if(!s.floor&&!s.surf&&s.coyote<=0){s.buffer=.16;return}
    const ice=s.floor==='ice'&&s.skating, riding=s.floor==='boat';
    // A smooth runway rewards a running jump. Preserve the speed the player
    // earned, even when skating left. The curled wave still launches itself.
    if(s.floor)s.skateCarry=(ice||s.floor==='shelf'&&s.kind==='ice')?Math.sign(s.vx):0;
    s.chain=!puzzle&&s.kind==='luck'?(s.t-s.land<.44?min(5,s.chain+1):1):0;
    if(riding)s.vx+=ship.v*.62;
    s.deckJump=riding;
    if(ice&&s.vx>548){s.launched=true;s.launchAt=s.t}
    launch(s.surf?-584:s.chain?-902-119*(s.chain-1):-719);
    event(s.chain?'cloud':s.skateCarry&&abs(s.vx)>500?'lift':'jump');
  }
  function launchFromCurl(){
    s.skateCarry=Math.sign(s.vx);
    s.launched=true;s.launchAt=s.t;
    launch(-651);event('lift');
  }
  function bubble(){
    if(s.burst)return;
    // Buffer a slightly early press to the actual edge. Starting the
    // bounce lower down the curve otherwise costs just enough height to miss.
    if(s.floor==='ice'&&s.vx>537&&s.x>L.lip-115){s.queuedBubble=true;return}
    s.queuedBubble=false;
    s.burst=true;
    // An immediate swap keeps the lift from the lip. A late bounce
    // still has to happen above the river to reach the high terrace.
    const steam=s.route==='steam'&&s.launched;
    // Add only the energy needed to crest the vapour column. An early
    // swap keeps the steam's upward momentum without doubling its height.
    const lift=steam?Math.sqrt(2*gravity*max(36,s.y-204)):max(610,751-470*(s.t-s.launchAt));
    // A free bounce carries some of the upward velocity already earned.
    // Its reach depends on the takeoff and never on the far bank.
    const impulse=s.free?min(955,807+.23*max(0,-s.vy)):s.launched?lift:807;
    launch(-impulse);
    event('bubble');
  }
  function surf(){
    if(s.free){
      if(s.surf)return;
      s.windup=true;
      const onRiver=s.x>L.west&&s.x<L.east;
      const leaving=s.floor==='west'&&s.x>=L.west-22&&s.face>0||
        s.floor==='east'&&s.x<=L.east+22&&s.face<0;
      if(leaving||onRiver&&s.floor!=='boat'&&s.y>L.bank-58){
        s.surf=true;s.floor=null;s.foot=null;s.coyote=0;s.vy=0;s.wet=0;s.rideAt=s.t;s.skateCarry=0;
        event('surf');
      }
      return;
    }
    if(s.floor==='boat'||s.floor==='east'||s.surf)return;
    // A cutback lands inside the launch zone. Let Lorelei step ashore
    // before starting another wave, even if Surf is still held.
    if(s.x<=L.west&&(s.vx<0||s.face<0||held.has('left')))return;
    s.windup=true;
    if(s.x>=L.west-22&&s.x<L.east&&s.y>L.bank-42){
      s.surf=true;s.floor=null;s.coyote=0;s.vy=0;s.wet=0;
      event('surf');
    }
  }
  // Use the live collision surfaces, including the wheel baskets and ice.
  function tapLanding(point,sign){
    const here=field.at(s.foot);
    if(here?.grade)return;
    const edge=here?field.center(here)+sign*field.radius(here):
      s.floor==='west'?L.west:s.floor==='east'?L.east:ship.x+(sign>0?L.deck:0);
    const hit=field.support(point.x,point.y-72,point.y+42);
    const p=hit&&field.at(hit.id);
    let left,right;
    if(p&&p!==here&&!p.grade&&hit.y>=s.y-142){
      left=field.center(p)-field.radius(p);right=field.center(p)+field.radius(p);
    }else if(point.x>=L.east&&Math.abs(point.y-L.terrace)<65){
      left=L.east;right=L.width;
    }else if(point.x<=L.west&&Math.abs(point.y-L.bank)<65){
      left=0;right=L.west;
    }else return;
    const gap=sign>0?left-edge:edge-right;
    if(gap<0||gap>=300)return;
    // A short hop from ice only needs running speed. A longer automatic
    // approach would build skate momentum and sail over the landing.
    const maxRun=s.kind==='ice'&&s.floor==='shelf'?(432**2-max(0,s.vx*sign)**2)/(2*1380):Infinity;
    return {edge,left,right,maxRun};
  }
  function press(key,point){
    if(key==='left'||key==='right'||key==='cast'||key==='power')travel?.clear();
    if(held.has(key))return;
    held.add(key);
    if(key==='retry'){retry();return}
    if(puzzle&&key==='rewind'){travel?.clear();puzzle.rewind();return}
    if(s.done||s.miss)return;
    if(puzzle&&(key==='cast'||key==='power')){puzzle.cast(point);return}
    if(key==='swap')select(s.free?s.partner:s.team.find(k=>k!==s.kind));
    else if(s.team.includes(key))select(key);
    else if(key==='cast')cast(point);
    else if(key==='jump')jump();
    else if(key==='power'){
      if(s.kind==='bubble')bubble();
      else if(s.kind==='water')surf();
      else if(s.kind==='luck')jump();
      else cast();
    }
  }
  function release(key){held.delete(key)}
  function land(id,y,foot=null){
    const arriving=s.floor!==id,fromWave=s.surf;
    if(arriving&&s.vy>320)event('land');
    s.floor=id;s.foot=foot;s.y=y;s.vy=0;s.wet=0;s.burst=false;s.surf=false;s.skateCarry=0;
    s.floating=false;s.windup=false;s.launched=false;s.flight=0;s.coyote=.11;s.deckJump=false;
    if(arriving){s.land=s.t;s.groundTime=0}
    if(id==='boat'&&!ship.aboard){
      travel?.clear();
      ship.aboard=true;ship.heave=s.t;
      s.x=clamp(s.x,ship.x,ship.x+L.deck-12);
      s.boarding=fromWave&&s.vx>0;
      if(puzzle&&s.vx>0){
        // Coast off the cargo slide, braking toward the center of the
        // deck. A jump that lands near the bow has less room to brake.
        s.boarding=true;
        s.vx=min(s.vx,Math.sqrt(2*1720*max(0,ship.x+L.deck*.51-s.x)));
      }
      if(!s.boarding)s.vx=0;
      // A held direction while boarding should not walk her off the bow.
      s.lock=held.has('right')?1:0;
      if(s.free)s.checkpoint='boat';
      else if(s.team[0]==='fire')say('Retry from the warm kettle.',2);
      else if(s.team[0]==='water'||ship.driven)s.checkpoint='boat';
      else if(s.team[1]==='luck')say('Lucky can blow the sail from here.',3);
      else say('Try a jump, then a bubble bounce from the bow.',3);
      event('deck');
    }
    if(id==='east'&&!s.reached){
      s.checkpoint='east';s.reached=true;event('east');
    }
    if(s.buffer>0)jump();
  }
  function steerInAir(dir,dt){
    // Releasing forward never brakes an ice jump. Before the swap the
    // skater follows the same arc as a full run at the ferry. Pip takes
    // over at the actual horizontal speed, even after a partial brake.
    if(s.skateCarry){
      const brake=held.has('left')&&held.has('right');
      if((!dir&&!brake)||dir*s.vx>=432){
        if(s.kind!=='bubble'){
          const cruise=s.launched?572:432;
          if(abs(s.vx)>cruise)s.vx=approach(s.vx,s.skateCarry*cruise,(s.launched?150:108)*dt);
        }
        return;
      }
      s.vx=approach(s.vx,dir*432,dt*1510);
      if(s.vx*s.skateCarry<=0)s.skateCarry=0;
      return;
    }
    const fast=s.launched&&s.route==='steam'&&dir*s.vx>430&&s.x<L.east;
    const rate=fast?150:dir?1510:1040;
    s.vx=approach(s.vx,dir*(fast?572:432),dt*rate);
  }
  function tick(dt){
    const previous=s.t;
    s.t+=dt;
    wind.update(s.t);
    if(s.free){
      const burning=s.kind==='fire'&&s.shot?.material&&s.t<s.fireUntil&&s.face===s.shot.face&&
        hypot(s.shot.tx-s.x,s.shot.ty-s.y)<775;
      field.tick(s.t,dt,burning&&!puzzle?s.shot:null,puzzle?null:wind);
      if(s.queuedCast&&(!field.inFlight()||s.t>=s.queuedCast.expires)){
        const aim=s.queuedCast.point;s.queuedCast=null;
        if(!s.miss)create(aim,false);
      }
      if(s.shot?.follow){
        const spot=field.at(s.shot.follow);
        if(spot){s.shot.tx=spot.x;s.shot.ty=spot.y}
      }
    }
    if(previous<s.heatAt&&hot())event('boil');
    if(previous<s.bridgeAt&&s.t>=s.bridgeAt)event('reveal');
    const oldX=ship.x,oldY=ship.y;
    if(puzzle)puzzle.step(dt);
    else if(s.free){
      // The same moving air can carry the boat, several clouds, and Pip.
      // With no pressure on the sail it coasts to rest in either direction.
      const pressure=wind.pressure(ship.x+L.deck*.62);
      const force=abs(pressure)<.05?0:pressure;
      if(abs(force)>.05){ship.wind=s.t;ship.driven=true}
      ship.v=clamp(ship.v*Math.exp(-dt*.97)+force*dt*966,-476,476);
      const left=L.west+34;
      ship.x=clamp(ship.x+dt*ship.v,left,end);
      if(ship.x===left||ship.x===end){
        if(!ship.beached)event('dock');
        ship.v=0;ship.beached=true;
      }else ship.beached=false;
    }else if(ship.driven&&!ship.beached){
      ship.v=approach(ship.v,min(443,Math.sqrt(2*630*(end-ship.x))),dt*600);
      ship.x=min(end,ship.x+ship.v*dt);
      if(ship.x>=end-.1){ship.x=end;ship.beached=true;ship.v=0;event('dock')}
    }
    const q=s.t-ship.heave;
    ship.y=L.water-38+sin(s.t*2.6)*4+13*sin(q*9)*Math.exp(-q*3)+sin(s.t*6)*ship.v*.006;
    if(s.freeze>=0&&s.t>=s.freeze){
      if(!s.ice)event('frost');
      s.ice=clamp((s.t-s.freeze)*L.freezeRate,.001,1);
    }
    if(s.done)return;
    if(s.miss){
      s.miss+=dt;
      if(s.miss>.5){
        retry();
        if(puzzle)return;
        say(s.free?'Back on solid ground. Your creations stayed.':s.team[0]==='fire'&&s.checkpoint==='west'?(hot()?'The kettle is still hot!':'Start with Blaze at the kettle.'):
          s.checkpoint==='boat'?(s.kind==='bubble'?'Bounce near the top of your jump.':'Back on deck. Jump from the bow.'):
          s.checkpoint==='east'?'Safe on the far bank.':s.team[0]==='water'?'Hold Surf as you leave the bank.':
          !s.ice?'Freeze the wave with Frost first.':s.route==='chase'?'Send the sail ahead while you’re in the air.':'Try swapping at the top of the ice.');
      }
      return;
    }
    if(s.floor==='boat'){s.x+=ship.x-oldX;s.y=ship.y}
    const skating=(s.floor==='ice'||s.floor==='shelf')&&s.kind==='ice';
    const brake=s.floor==='shelf'&&!field.at(s.foot)?.crest?2360:920;
    const stopping=s.floor?(skating?brake:3380):1040;
    const direction=+held.has('right')-+held.has('left')||(travel?.direction(s,held,stopping)??0);
    if(direction!==s.lock)s.lock=0;
    if(direction<=0||s.vx<=537||s.floor!=='ice')s.queuedBubble=false;
    const dir=s.lock?0:direction;
    if(dir&&s.face!==dir){s.turn=1;s.face=dir}
    s.buffer=max(0,s.buffer-dt);s.coyote=max(0,s.coyote-dt);
    s.wand=max(0,s.wand-dt*2.86);s.turn=max(0,s.turn-dt*4.4);
    if(s.shot?.kind==='fire'){
      if(!puzzle&&s.kind==='fire'&&!s.launched&&s.t<=s.fireUntil&&(held.has('cast')||held.has('power'))){
        s.fireUntil=max(s.fireUntil,s.t+.16);
      }
      if(s.kind==='fire'&&s.t<s.fireUntil+.16)s.wand=.88+.065*sin(s.t*14);
      if(s.t>s.fireUntil+.57)s.shot=null;
    }else if(s.shot&&s.t-s.shot.t>(s.shot.kind==='gold'?.76:.5))s.shot=null;
    if(!puzzle&&s.kind==='water'&&(held.has('power')||s.windup)&&!s.surf)surf();
    s.floating=s.kind==='bubble'&&s.burst&&held.has('power')&&s.vy>=0&&!s.floor;
    s.skating=skating;
    if(s.floor){
      s.groundTime+=dt;
      const top=s.skating?806:s.floor==='boat'?326:439;
      if(dir||s.vx<=0)s.boarding=false;
      const carry=s.floor==='ice'&&s.x>L.lip-115&&s.vx>537&&dir>0;
      // Let the surf's momentum settle through the first half of the deck.
      // On a short flat shelf, releasing the key plants the skates. Keep
      // the longer coast on the frozen wave for the handoff to Pip.
      s.vx=approach(s.vx,dir*top,dt*(s.boarding?1720:s.skating?(dir?1380:brake):carry?290:3380));
      s.stride+=abs(s.vx)*dt*(s.skating?.020:.026);
    }else if(s.surf){
      s.vx=approach(s.vx,(dir||s.face)*720,dt*2480);
    }else{
      steerInAir(dir,dt);
      s.flight+=dt;
    }
    const before=s.y,was=s.floor;
    const draft=s.free&&s.kind==='bubble'&&s.burst&&held.has('power')?wind.pressure(s.x)*390:0;
    s.x=clamp(s.x+(s.vx+draft)*dt,67,L.width-54);
    if(before>L.terrace+5&&s.x>L.east-12){s.x=L.east-12;s.vx=0}
    if((s.x===67&&s.vx<0)||(s.x===L.width-54&&s.vx>0))s.vx=0;
    if(!s.vx)s.skateCarry=0;
    const edge=L.west+s.ice*(L.lip-L.west);
    const surface=s.free&&was&&field.support(s.x,before,before,true);
    if(surface){
      land(surface.type==='ice'?'shelf':surface.type,surface.y,surface.id);
    }else if(was==='light'||was==='shelf'||was==='platform'){
      const lip=field.at(s.foot);
      s.floor=null;s.foot=null;
      if(lip?.crest&&s.skating&&lip.dir*s.vx>537&&lip.dir*(s.x-lip.x)>lip.r){
        launchFromCurl();
      }else if(s.x<=L.west&&abs(before-L.bank)<14)land('west',L.bank);
      else if(lip?.grade&&abs(s.x-ship.x)<16&&abs(before-ship.y)<14)land('boat',ship.y);
      else if(s.x>=L.east&&abs(before-L.terrace)<14)land('east',L.terrace);
      else if(s.skating)s.skateCarry=Math.sign(s.vx);
    }else if(was==='west'&&s.route==='steam'&&hot()&&s.x>=L.kettle-18&&dir>0){
      s.launched=true;s.launchAt=s.t;s.vx=928;
      s.fireUntil=min(s.fireUntil,s.t);launch(-1130);event('steam');
      if(s.kind==='bubble'&&held.has('power'))bubble();
    }else if(s.route==='sun'&&span()>0&&s.x>L.west&&s.x<L.east&&s.x<=L.west+span()*(L.east-L.west)
      &&(was==='west'||was==='beam'||was==='east'||(s.vy>=0&&before<=sunlight(s.x)+7&&s.y>=sunlight(s.x)))){
      land('beam',sunlight(s.x));
    }else if(was==='beam'){
      if(s.x>=L.east)land('east',L.terrace);
      else if(s.x<=L.west)land('west',L.bank);
      else s.floor=null;
    }else if(was==='west'||was==='ice'){
      if(s.x<=L.west+4)land('west',L.bank);
      else if(s.x<=edge+.01)land('ice',ramp(s.x));
      else if(was==='ice'&&s.vx>537&&edge>L.lip-3){
        launchFromCurl();
        if(s.queuedBubble)bubble();
      }else s.floor=null;
    }else if(was==='east'&&s.x<L.east-7||was==='boat'&&(s.x<ship.x-7||s.x>ship.x+L.deck+6)){
      s.floor=null;
    }
    if(s.surf){
      // Ride up the shoulder of the same wave Frost can solidify.
      const crest=clamp((s.x-825)/319),back=clamp((s.x-1144)/271);
      const swell=crest*crest*(3-2*crest)-back*back*(3-2*back);
      let surface=608+77*back-74*swell+5*sin(s.t*8);
      if(s.free){
        surface=L.water-111-24*sin((s.t-s.rideAt)*4.6)+6*sin(s.t*9);
        for(const p of field.patches)if(p.type==='wave'&&abs(s.x-p.x)<=p.r){
          surface=min(surface,field.top(p,s.x));
        }
      }
      s.y=approach(s.y,surface,dt*694);
      if(s.x>=ship.x-16&&s.x<=ship.x+L.deck+15)land('boat',ship.y);
      else if(s.x<=L.west&&s.vx<0){s.x=L.west-18;land('west',L.bank)}
      else if(s.x>L.east-20&&(!s.free||s.vx>0)){s.x=L.east-21;s.vx=0}
    }else if(!s.floor){
      s.vy+=gravity*dt;
      if(s.floating)s.vy=min(s.vy,122);
      s.y+=s.vy*dt;
      if(s.vy>=0){
        const hit=s.free&&field.support(s.x,before,s.y);
        if(hit)land(hit.type==='ice'?'shelf':hit.type,hit.y,hit.id);
        else if(s.x>=L.east-7&&before<=L.terrace+2&&s.y>=L.terrace)land('east',L.terrace);
        else if(s.x<=L.west+4&&before<=L.bank+2&&s.y>=L.bank)land('west',L.bank);
        else if(s.ice&&s.x>=L.west-3&&s.x<=edge+3&&before<=ramp(s.x)+4&&s.y>=ramp(s.x))land('ice',ramp(s.x));
        else if(s.x>=ship.x-7&&s.x<=ship.x+L.deck+7&&before<=max(oldY,ship.y)+3&&s.y>=ship.y)land('boat',ship.y);
      }
      if(s.y>L.water+5){
        if(!s.wet)event('splash');
        s.wet+=dt;s.vy=min(s.vy,310);
        if(s.wet>.28){s.miss=.001;s.fails++;event('fall')}
      }
    }
    for(const a of stars)if(!a.got&&hypot(a.x-s.x,a.y-(s.y-74))<105){
      a.got=true;s.count++;event('star',a);
    }
    if(puzzle){puzzle.after(dt);return}
    if(s.floor==='east'&&s.x>=L.prism-110&&s.finish<0){
      if(s.free){s.finish=s.t;event('win');say('Prism lit! Keep exploring.',2.4);return}
      s.done=true;s.finish=s.t;s.vx=0;s.face=1;s.wand=0;held.clear();
      won.add(s.route);best[s.route]=max(s.count,best[s.route]);
      event('win');
    }
  }
  const puzzle=challenge?.({s,L,ship,field,wind,stars,held,event,place,bolt,say});
  begin('ice');
  function pace(){
    // Stretch the first part of the launch until the player starts to
    // float. It leaves room to change hands without moving the takeoff.
    if(s.deckJump&&s.kind==='bubble'&&!s.burst)return .48+.52*clamp((abs(s.vy)-324)/155);
    return s.launched&&!s.burst?.46+.54*clamp((s.t-s.launchAt-.53)/.26):1;
  }
  return {s,ship,stars,held,won,best,field,wind,aim,tapLanding,begin,select,press,release,tick,retry,ramp,slope,pace,hot,span,sunlight,layout:L,puzzle};
}
if(typeof module!=='undefined')module.exports=sunwheelCrossing;

;
// The wand, sail and camera can all move on after a cast. Keep the air
// moving in world space, on the same clock as the jump and the ferry.
function makeWindField(){
  const speed=1130, gusts=[];
  const smooth=f=>f<=0?0:f>=1?1:f*f*(3-2*f);
  function send(shot){
    const {x,y,t,face,sail,tx,ty}=shot;
    // The sail redirects the air downriver, even from the bow.
    const dir=sail&&!shot.free?1:face,source=x+face*65;
    const g={t,dir,x:sail&&!shot.free?Math.min(source,tx):source,y:y-94,tx,ty,sail,age:0,strength:1};
    const last=gusts[gusts.length-1];
    // A flurry of taps sustains a gust without stacking dozens of effects.
    if(last&&last.dir===dir&&t-last.t<.35&&Math.abs(g.x-last.x)<180){
      last.boost=t;return;
    }
    gusts.push(g);
  }
  function update(t){
    for(let i=gusts.length-1;i>=0;i--){
      const g=gusts[i],age=g.age=t-g.t;
      if(age>3.08||age<0){gusts.splice(i,1);continue}
      const newer=gusts[i+3];
      const fade=newer?smooth((t-newer.t)/.26):0;
      g.strength=(1-fade)*(1+.15*smooth(((g.boost??g.t)-g.t)/.2))*(1-smooth((age-2.62)/.45));
      if(!g.strength)gusts.splice(i,1);
    }
  }
  // The fringe entrains nearby air just behind the caster. The leading
  // edge and the release travel together. Twigs spring back after it passes.
  function range(d){return smooth(1+d/475)*(1-smooth((d-1170)/690))}
  function arrival(d){return (d>=0?d:-d*.47)/speed}
  function pressure(x,lag=0){
    let v=0;
    for(let j=0;j<gusts.length;j++){
      const g=gusts[j],d=(x-g.x)*g.dir,k=g.age-arrival(d)-lag;
      if(k<=0||k>=1.27)continue;
      const pull=smooth(k/.17)*(1-smooth((k-.245)/.41));
      const spring=k<.49?0:Math.sin((k-.49)*12)*.235*(1-smooth((k-.49)/.76));
      v+=g.dir*g.strength*range(d)*(pull-spring);
    }
    return Math.min(1.16,Math.max(-1.16,v));
  }
  function clear(){gusts.length=0}
  return {gusts,speed,send,update,pressure,arrival,range,clear};
}
if(typeof module!=='undefined')module.exports=makeWindField;

// Air made visible by sunlit mist. Roll a sheet of fine filaments around
// two counter-rotating eddies, then advect the highlights through them.
// Work in the gust's moving frame so no full-screen filter is required.
function makeLuckyAir(c,wind,L){
  const {min,max,floor,sin,cos,PI,exp,abs}=Math;
  const sat=x=>min(1,max(0,x)),ease=x=>(x=sat(x),x*x*(3-2*x));
  const w=500,h=190,step=1.25;
  const fog=canvas2d(w,h+2*168),layer=fog.createImageData(w,h+2*168),rgba=layer.data;
  const coords=new Float32Array(w*h*6);
  const strands=new Float32Array(256*128);
  const sine=new Float32Array(1024);
  for(let i=0;i<1024;i++)sine[i]=4.6*sin(i*PI/512);
  for(let j=0;j<128;j++)for(let i=0;i<256;i++){
    const u=i*PI/128,v=j*PI/64;
    const a=cos(2*v+sin(u)+.44*sin(3*u-3*v));
    const b=sin(8*v-2*u+.81*a+sin(4*u+v));
    const threads=sin(21*v-u+1.5*b)+.54*cos(41*v+3*u+2*b);
    strands[256*j+i]=.53+.21*a+.17*b+.11*threads;
  }
  // Store the inverse streamline coordinates. Both radii diminish smoothly
  // to zero influence at their edges, leaving no rectangular texture seam.
  const cores=[[-234,29,-4.8,1030],[-87,-27,7.6,2490]];
  for(let i=0;i<w;i++){
    const x=i-w;
    for(let j=0;j<h;j++){
      let u=x,v=j-h*.5;
      const p=(i*h+j)*6;
      for(const [ox,oy,turn,r] of cores){
        const dx=u-ox,dy=v-oy,angle=turn*exp(-(dx*dx+dy*dy)/r);
        const ax=dx*cos(angle)-dy*sin(angle),ay=dx*sin(angle)+dy*cos(angle);
        coords[p+4]+=angle*.137*ax;coords[p+5]+=angle*.137*ay;
        u=ox+ax;v=oy+ay;
      }
      const q=ease((u+w)/310)*ease((-u-20)/63);
      const edge=ease((h/2-abs(j-h/2))/17)*ease(i/66)*ease(-x/24);
      coords[p]=u;coords[p+1]=v;coords[p+2]=q*edge;coords[p+3]=1/(.38+.62*ease(i/238));
    }
  }
  // Aim through a moving sail and let the gust climb the lip of the bank.
  function height(g,d){
    const f=ease(d/(g.sail?max(130,g.tx-g.x):184));
    const x=g.x+g.dir*d;
    const up=ease((x-L.east+376)/473);
    const y=g.y+(g.ty-g.y)*f;
    const follow=ease((d-110)/493);
    const r=y+(min(552,y+121)-y)*follow;
    return r-min(181,max(0,r-L.terrace+112))*up*follow+
      f*(19*sin(d*.0105+g.age*1.9)+9*sin(d*.018-g.age*2.8));
  }
  function mist(g,X){
    const length=g.age*wind.speed;
    const front=g.x+length*g.dir-X;
    if(length>=2100||front<-w*step||front>1600+w*step)return;
    const age=g.age,opacity=g.strength*(1-ease((length-1180)/880));
    rgba.fill(0);
    const oy=floor(height(g,length)/step);
    const grow=.23+.77*ease(length/296);
    const roll=sin(age*5.8+g.t*.88);
    for(let i=0;i<w;i++){
      const d=length+(i-w)*step;
      if(d<=0)continue;
      const center=height(g,d)/step,offset=168+Math.round((center-oy)/grow);
      const energy=opacity*ease(d/74);
      const breath=sin(i*.041+age*7)*3.8+sin(i*.020-age*10)*4.8;
      for(let j=max(0,-offset);j<min(h,layer.height-offset);j++){
        const k=(i*h+j)*6;
        if(coords[k+2]<.002)continue;
        const u=coords[k]-roll*coords[k+5],v=coords[k+1]+breath+roll*coords[k+4];
        const line=(v+sine[((u*6.19+age*1303.8+v*7.334)|0)&1023])*coords[k+3];
        if(abs(line)>69)continue;
        const a=strands[(((line*2.5+age*18)|0)&127)*256+(((u*.8+age*95)|0)&255)];
        const b=strands[(((line*1.29-age*28)|0)&127)*256+(((u*.34-age*172)|0)&255)];
        const centerline=1/(1+line*line*.0019),delta=abs(line)-17;
        const edge=1/(1+delta*delta*.37);
        const brightness=(.15+.68*centerline+.48*edge)*(.22+a*.84+b*.8);
        const lit=brightness*brightness;
        const alpha=energy*coords[k+2]*(.11+.32*lit+.29*edge)*sat(1-abs(line)/67);
        if(alpha<.013)continue;
        const q=4*((j+offset)*w+i);
        rgba[q]=82+78*lit+69*b;
        rgba[q+1]=199+61*brightness;
        rgba[q+2]=184+67*a+9*lit;
        rgba[q+3]=min(207,255*alpha);
      }
    }
    fog.putImageData(layer,0,0);
    c.save();c.translate(X+front,oy*step);c.scale(g.dir*step,step*grow);
    c.drawImage(fog.canvas,-w,-h*.5-168);
    c.restore();
    // Fine pollen catches the sun as it rolls into and out of the eddies.
    c.save();c.globalCompositeOperation='screen';
    for(let j=0;j<49;j++){
      const q=j*2.493+g.t,flight=age-.0072*j;
      if(flight<=0)continue;
      const d=flight*(899+138*cos(q*1.45));
      const size=(.89+.6*cos(q))*(1+.33*sin(21*age+q));
      const angle=9*flight+q,spread=(12+41*abs(cos(q*2.53)))*sat(d/172);
      const x=g.x+g.dir*(d+spread*cos(angle)),y=height(g,d)+spread*sin(angle);
      c.globalAlpha=sat(opacity*sat(flight*14)*(.52+.45*cos(13*age+q)));
      pool(c,x,y,9*size,size*3,j%2?'#ffe696':'#b2ffdf',.75);
      c.fillStyle='#fffde0';c.beginPath();c.ellipse(x,y,size*2.3,size,.37*sin(angle),0,PI*2);c.fill();
    }
    c.restore();
  }
  return function draw(X){
    for(const g of wind.gusts)mist(g,X);
  };
}

;
// The sun is fixed in the sky painting, so its position in the local space of
// each object changes with the camera. Derive the relief once from its paint.
// Both axes here follow the canvas (positive Y points towards the river).
function makeDayRelief(image,settings,material){
  const {width:w,height:h,data:paint}=image,boat=material==='ferry';
  const {min,max,abs,sqrt}=Math,sat=v=>max(0,min(1,v));
  const count=w*h,alpha=new Float32Array(count),value=new Float32Array(count);
  let size=0;
  for(let i=0;i<count;i++){
    const j=i*4;
    if(!paint[j+3])continue;
    size++;
    alpha[i]=paint[j+3]/255;
    value[i]=(paint[j]*.27+paint[j+1]*.6+paint[j+2]*.13)*alpha[i]/255;
  }
  const close=blurField(alpha,w,h,2),far=blurField(alpha,w,h,10);
  const carving=blurField(value,w,h,1),volume=blurField(value,w,h,5);
  // Compact the nonempty texels. The arches and space around the mast are
  // mostly sky, which should neither pick up colour nor cost a lighting pass.
  const indices=new Uint32Array(size),surface=new Float32Array(size*8);
  const span=(w-64)/max(1,Math.floor((w-64)/365));
  const slope=(a,i,step)=>a[max(0,i-step)]-a[min(count-1,i+step)];
  let n=0;
  for(let i=0;i<count;i++){
    if(!alpha[i])continue;
    const x=i%w,y=(i/w)|0,j=i*4,k=n*8;
    const ex=slope(close,i,2)*1.12+slope(far,i,8)*.62;
    const ey=slope(close,i,2*w)*1.12+slope(far,i,8*w)*.62;
    let nx=ex*.62+slope(carving,i,1)*1.37+slope(volume,i,4)*1.08;
    let ny=ey*.62+slope(carving,i,w)*1.37+slope(volume,i,4*w)*1.08;
    let silk=0,cylinder=0,altitude=0;
    if(boat){
      // Silk transmits light between the opaque ribs. Give the timber hull
      // a long curved belly and a cool upward reflection at the waterline.
      silk=sat((paint[j]-paint[j+1]-49)/53)*sat((305-y)/18)*sat((x-215)/42);
      nx+=silk*(x-384)/177;
      nx+=sat((y-338)/26)*(x-w*.51)/246;
      ny+=sat((y-357)/46)*.74;
      altitude=sat((y-350)/39);
    }else if(material==='botanical'||material==='petals'||material==='timber'||material==='enamel'){
      // The bowl and cradle are rounded. Keep their relief independent of
      // the spacing of columns and moldings in the modular masonry.
      nx+=(x/w-.5)*.97;
      ny+=(y/h-.58)*.58;
      altitude=sat(1.65*y/h-.64);
    }else{
      const side=(x-32)%span-span*.5;
      cylinder=sat((y-98)/75)*sat((69-abs(side))/20);
      nx+=cylinder*max(-1,min(1,side/36))*1.26;
      const lip=sat(1-abs(y-40)/10);
      ny-=lip*.82;
      altitude=sat((y-46)/65);
    }
    const inv=1/sqrt(nx*nx+ny*ny+.54);
    indices[n++]=j;
    surface[k]=x;surface[k+1]=y;
    surface[k+2]=nx*inv;surface[k+3]=ny*inv;
    surface[k+4]=ex;surface[k+5]=ey;
    surface[k+6]=boat?silk:cylinder;surface[k+7]=altitude;
  }
  let lastX=Infinity,lastY=Infinity,lastRim,lastWarm,lit;
  function moved(sx,sy){
    // Compare incidence angles, not distance travelled by the camera.
    // A pan parallel to the sun can move the sky a long way on screen
    // without changing which face of the stone or sail catches the light.
    const v=boat?h*.53:44,dy=sy-v,oldY=lastY-v;
    for(let x=0;x<=w;x+=w/4){
      const dx=sx-x,oldX=lastX-x;
      const cross=oldX*dy-oldY*dx,dot=oldX*dx+oldY*dy;
      if(dot<=0||abs(cross)>.031*dot)return true;
    }
    return false;
  }
  // The output can be used directly as the input to animated cloth. Never
  // read back the moving artwork or feed a previous highlight into the next.
  return function shade(out,sunX,sunY){
    const {light,rim,warm}=settings;
    if(lit===light&&(!light||(lastRim===rim&&lastWarm===warm&&!moved(sunX,sunY))))return false;
    lit=light;lastRim=rim;lastWarm=warm;lastX=sunX;lastY=sunY;
    if(!light){out.set(paint);return true}
    for(let m=0;m<size;m++){
      const j=indices[m],k=m*8;
      const x=surface[k],y=surface[k+1],a=surface[k+6],depth=surface[k+7];
      const dx=sunX-x,dy=sunY-y,inv=1/sqrt(1+dx*dx+dy*dy);
      const lx=dx*inv,ly=dy*inv;
      const facing=lx*surface[k+2]+ly*surface[k+3];
      const edge=sat(lx*surface[k+4]+ly*surface[k+5]);
      const key=sat(.19+facing*1.12),gloss=key*key*key*key;
      const r=paint[j],g=paint[j+1],b=paint[j+2];
      const metal=sat((r-b-18)/68)*sat((g-59)/80);
      let diffuse,spec,bounce;
      if(boat){
        const silk=a*sat(.41+lx*(x-381)/186-ly*(210-y)/272);
        diffuse=.67-.12*depth+.45*key+.41*silk;
        spec=rim*(edge*1.03+gloss*(.1+.35*metal))+.32*silk;
        bounce=depth*(1-key);
      }else if(material==='petals'){
        diffuse=.91+.14*key;
        spec=rim*(edge*.29+.08*key);
        bounce=depth*(1-key)*.2;
      }else if(material==='timber'||material==='enamel'){
        diffuse=.8-.08*depth+.33*key;
        spec=rim*(edge*.68+gloss*(.1+.21*metal));
        bounce=depth*(1-key)*.74;
        if(material==='enamel'){
          out[j]=r*(diffuse+key*warm*.09)+spec*139;
          out[j+1]=g*diffuse+spec*206+bounce*16;
          out[j+2]=b*(diffuse+.13)+spec*248+bounce*29+10;
          continue;
        }
      }else{
        const opening=1-.29*depth+.23*a;
        diffuse=.69-.11*depth+.55*key*opening;
        spec=rim*(edge*(1-.34*depth)+gloss*(.15+.53*metal))*opening;
        bounce=depth*(1-key)*.64;
      }
      out[j]=r*(diffuse+warm*.2*key)+spec*210;
      out[j+1]=g*(diffuse+.04*key)+spec*(182-36*warm)+bounce*12;
      out[j+2]=b*(diffuse+.22-.36*key*warm)+spec*(147-85*warm)+bounce*25+7*(1-key);
    }
    return true;
  };
}

function makeSunBank(art,settings,x,y,width){
  // Bake the supports and the complete modular run together. This keeps the
  // lighting continuous across mirrored bays and hides internal seam edges.
  const g=canvas2d(width+64,534,{willReadFrequently:true});
  makePiers(g,art)({x:32,y:38,w:width},{platforms:[]},2);
  makeLedges(g,art,'vale')('stone',32,38,width);
  const frame=g.getImageData(0,0,width+64,534);
  const shade=makeDayRelief(frame,settings,'stone');
  const output=new ImageData(frame.data.slice(),frame.width,frame.height);
  const left=x-32,top=y-38;
  return function draw(c,cam,X){
    if(left-X>1600||left+frame.width<X)return;
    if(shade(output.data,cam.sunX-left,cam.sunY-top))g.putImageData(output,0,0);
    c.drawImage(g.canvas,left,top);
  };
}

// Leaves and pendants move independently. Keep their light in screen space
// so a mirrored branch still faces the same sun as the one beside it.
function makeGardenLight(terrain,settings){
  const layer=canvas2d(1600,900),rim=canvas2d(1200,540);
  const shadow=canvas2d(264,200);
  const {min,max,hypot}=Math;
  function cast(canopy,x,y,left,top,sun){
    if(!settings.light)return;
    // A low, foreshortened projection onto the walkable lip. The arch alpha
    // keeps the wind-blown shadow off the river visible through each span.
    const dx=sun.sunX-x,dy=sun.sunY-y,side=dx/(hypot(dx,dy)||1);
    shadow.globalCompositeOperation='copy';
    shadow.drawImage(canopy,0,0,264,200);
    shadow.globalCompositeOperation='source-in';
    shadow.fillStyle='#191139';shadow.fillRect(0,0,264,200);
    terrain.save();terrain.globalCompositeOperation='source-atop';
    terrain.translate(x,y);
    terrain.transform(.87,0,side*.84,-.099,0,0);
    terrain.globalAlpha=.39;
    terrain.drawImage(shadow.canvas,left-x,top-y,528,399);
    terrain.globalAlpha=.19;
    terrain.drawImage(shadow.canvas,left-x+3,top-y-12,528,399);
    terrain.restore();
  }
  function apply(x,y,cam){
    const {e,f}=terrain.getTransform();
    const left=max(0,Math.floor(x+e-360)),top=max(0,Math.floor(y+f-388));
    const w=min(1200,Math.ceil(x+e+824)-left,1600-left);
    const h=min(540,900-top);
    if(w<1||h<1)return;
    const ox=left-e,oy=top-f;
    if(!settings.light){
      terrain.drawImage(layer.canvas,left,top,w,h,ox,oy,w,h);
      return;
    }
    const dx=cam.sunX-x,dy=cam.sunY-y+178,dist=hypot(dx,dy)||1;
    const lx=dx/dist,ly=dy/dist;
    const cx=x+e,cy=y+f-178;
    const sx=cam.sunX+e,sy=cam.sunY+f;
    const grad=layer.createRadialGradient(sx,sy,max(0,dist-195),sx,sy,dist+195);
    grad.addColorStop(0,'#ffb3382c');
    grad.addColorStop(.3,'#6733270c');
    grad.addColorStop(.58,'#26143b48');
    grad.addColorStop(1,'#18133f70');
    layer.save();layer.globalCompositeOperation='source-atop';
    layer.fillStyle=grad;layer.fillRect(left,top,w,h);
    pool(layer,cx+lx*110,cy+ly*108,159,126,'#ffc542',.29*settings.warm);
    layer.restore();
    terrain.drawImage(layer.canvas,left,top,w,h,ox,oy,w,h);
    // Expand around the projected sun. Each leaf samples its own light
    // direction, even when the sun is between the tree and the flower bed.
    function wrap(offset,tint,amount){
      rim.globalCompositeOperation='copy';
      rim.drawImage(layer.canvas,left,top,w,h,0,0,w,h);
      rim.globalCompositeOperation='source-in';rim.fillStyle=tint;rim.fillRect(0,0,w,h);
      rim.globalCompositeOperation='destination-out';
      const spread=offset/max(530,dist);
      rim.drawImage(layer.canvas,left,top,w,h,(left-sx)*spread,(top-sy)*spread,w*(1+spread),h*(1+spread));
      terrain.globalAlpha=min(1,amount);
      terrain.drawImage(rim.canvas,0,0,w,h,ox,oy,w,h);
    }
    terrain.save();terrain.globalCompositeOperation='screen';
    wrap(10,'#ff7326',settings.warm*.45);
    wrap(1.65,'#ffdc83',settings.rim*.96);
    terrain.restore();
  }
  return {layer,cast,apply};
}

;
// A trunk, articulated boughs and clusters of hanging flowers. The banks
// share one gust clock with the river, even when the camera is panning.
function makeRiverGarden(terrain,art,world,wind,front,settings){
  const {s,layout:L}=world,{sin,cos,PI,abs,min,max,exp}=Math;
  const sunlight=makeGardenLight(terrain,settings),c=sunlight.layer;
  const sheet=art['wisteria.png'],trail=art['trail.png'],flowers=art['flowers.png'];
  // Reduce each isolated piece to just above its projected size. Sampling
  // straight from the full atlas skips whole flowers as the branches sway.
  function filtered(img,x,y,w,h,scale,edge){
    let pic=canvas2d(w,h);
    if(edge)pic.clip(new Path2D(edge));
    pic.drawImage(img,x,y,w,h,0,0,w,h);
    const dw=Math.ceil(w*scale),dh=Math.ceil(h*scale);
    while(pic.canvas.width>dw){
      const next=canvas2d(max(dw,Math.round(pic.canvas.width/2)),max(dh,Math.round(pic.canvas.height/2)));
      next.drawImage(pic.canvas,0,0,next.canvas.width,next.canvas.height);
      pic=next;
    }
    return pic.canvas;
  }
  function part(x,y,w,h,px,py,scale,edge){
    const pic=filtered(sheet,x,y,w,h,scale,edge);
    const shade=canvas2d(pic.width,pic.height);
    shade.drawImage(pic,0,0);
    shade.globalCompositeOperation='source-atop';
    shade.fillStyle='#27133752';shade.fillRect(0,0,w,h);
    return (far=false,g=c)=>g.drawImage(far?shade.canvas:pic,-px,-py,w,h);
  }
  const trunk=part(0,0,774,877,0,0,.76,'M0 0H719V218L767 227V412H722V877H0Z');
  const green=part(719,0,503,375,489,255,.7,'M0 0H503V274L379 298 252 357 0 375V286L58 220 0 201Z');
  const pink=part(1221,0,553,361,13,320,.7);
  const cluster=scale=>part(850,364,271,504,231,10,scale,'M100 0H271V504H0V60Z');
  const tassel=cluster(.172),pendant=cluster(.30);
  const oats=part(1228,383,510,470,246,445,.15);
  const details=new Map();
  const marker=filtered(trail,1014,0,521,450,.42);
  const trees=[[38,L.bank,.378,1],[L.east+296,L.terrace,.298,-1]];
  // Sockets are in the trunk painting. The last entries are the pendants
  // on a bough, positioned relative to the joint so they follow it in an arc.
  const limbs=[
    [250,168,-1,.91,.12,false,[]],[444,164,1,.92,-.14,false,[]],
    [342,268,1,1.04,.24,true,[[377,-140,.50],[431,-104,.32]]],
    [233,255,-1,.79,-.29,false,[[258,-70,.41],[318,-110,.31]]],
    [194,391,1,.73,.12,false,[[363,-113,.44]]],
    [215,135,1,.95,.04,true,[[271,-91,.44],[314,-117,.62]]],
    [421,174,-1,.83,.37,true,[[258,-110,.41],[340,-116,.51]]],
    [390,272,1,.82,-.31,false,[[373,-111,.38]]],
    [228,320,-1,.69,.08,true,[[299,-103,.54]]],
    [459,289,1,.69,.24,true,[[334,-132,.55],[285,-111,.69]]]
  ];
  // Position the high-resolution tree in device pixels. Fractional camera
  // motion is sampled here, so the downsample needs only one filter.
  const canopy=canvas2d(1056,798);
  function tree(x,y,k,side,cam){
    const t=s.t,push=wind.pressure(x,.09);
    pool(c,x,y,118*k/.32,9,'#33223a',.68);
    const {e,f}=c.getTransform();
    const left=Math.floor(x+e)-264,top=Math.floor(y+f)-373;
    const g=canopy;
    g.clearRect(0,0,1056,798);
    g.save();g.scale(2,2);g.translate(x+e-left,y+f-top+3);g.scale(k*side,k);
    g.transform(1,0,-.062*push*side,1,0,0);
    g.translate(-325,-839);
    for(let i=0;i<limbs.length;i++){
      if(i===3)trunk(false,g);
      const [u,v,d,z,r,flower,drops]=limbs[i],phase=x+i*2.176;
      const root=x+(u-325)*k*side,tip=root+side*d*341*k*z;
      const load=wind.pressure(tip,.055+.021*(i%4)),f=load*side*d;
      const swish=sin(2*t+phase)*.015+sin(3.43*t+i)*.012+f*.039*sin(14*t+phase);
      const bend=r+swish+f*.327;
      g.save();g.translate(u,v);g.rotate(r*d*.05);
      g.scale(d*z,z);g.rotate(bend);
      if(!flower)g.scale(-1,1);
      (flower?pink:green)(i<3,g);
      if(!flower)g.scale(-1,1);
      for(const [a,b,size] of drops){
        const motion=wind.pressure(tip,.135+size*.096);
        g.save();g.translate(a,b);
        g.rotate(-bend-.246-1.13*side*d*motion+.069*sin(phase+size*15+3*t));
        g.scale(size,size);pendant(i<3,g);g.restore();
      }
      g.restore();
    }
    g.restore();
    sunlight.cast(g.canvas,x,y,left-e,top-f,cam);
    c.drawImage(g.canvas,left-e,top-f,528,399);
  }
  function meadow(x,y,h,seed){
    const v=wind.pressure(x),t=s.t;
    const idle=.068*sin(2.16*t+x)+.042*sin(3*t+seed);
    const sign=seed%2?1:-1;
    pool(c,x,y-2,h*.65,h*.114,'#3b3316',.62);
    // Flex at the roots. Stems in front lag the low, dense grass.
    c.save();c.translate(x,y+2);c.scale(sign*h/445,h/445);
    const a=idle+sign*v*.91;
    c.transform(1,0,-sin(a),cos(a),0,0);
    oats(seed%3===2);c.restore();
    const lift=wind.pressure(x,.034);
    const sweep=lift*1.07+idle;
    const sun=seed%2?'#f6d66e':'#ffe9a1';
    const grassInk=c.createLinearGradient(0,y,0,y-h*.75);
    grassInk.addColorStop(0,'#41471c');grassInk.addColorStop(.45,seed%2?'#657626':'#839232');
    grassInk.addColorStop(.86,'#b7b944');grassInk.addColorStop(1,'#efce71');
    c.fillStyle=grassInk;
    for(let i=0;i<13;i++){
      const q=i/12,b=sin(i*4.777+seed);
      const ox=x+(q-.5)*h*.69,oy=y+1;
      const lean=(q-.5)*2.56+.42*b;
      const len=h*(.42+.235*cos(i*4.3+seed)+.16*sin(q*PI));
      const bend=lean+sweep*(.88+.1*b)+.056*sin(i+6*t);
      const mx=ox+.49*len*sin(bend*.57),my=oy-.49*len*cos(bend*.57);
      const tx=mx+.54*len*sin(bend),ty=my-.54*len*cos(bend);
      c.beginPath();c.moveTo(ox-1,oy);c.quadraticCurveTo(mx-1.3,my,tx,ty);
      c.quadraticCurveTo(mx+1.15,my,ox+1,oy);c.fill();
      if(i%4===2&&len>24){
        c.fillStyle=sun;
        c.beginPath();c.ellipse(tx,ty,1.12,len*.079,bend,0,2*PI);c.fill();c.fillStyle=grassInk;
      }
    }
  }
  const grass=[
    [65,72],[127,39],[191,23],[208,30],[317,22],[360,27],[393,38],
    [426,61],[456,47],[485,32],[544,48],[564,31],[588,17],
    [2413,38],[2443,55],[2485,43],[2516,63],[2550,38],[2570,54],[2590,78],
    [2614,51],[2648,32],[2694,35],[2730,45],[2764,62],[2805,36],[2836,70],
    [2887,46],[2924,30],[2955,18],[3013,13],[3162,35],[3218,29],[3443,56]
  ];
  // Let the long racemes hang out over the water. Their stems sit in
  // the ivy at the edge of the stonework, below the walkable surface.
  const vines=[[185,49,45],[211,50,57],[343,9,53],[368,17,71],[549,4,84],[578,13,59],
    [2455,13,75],[2483,5,62],[2505,16,82],[2650,11,56],[2670,18,73],[2834,49,53],
    [2855,51,61],[2980,10,73],[3002,15,53],[3117,18,69],[3141,9,48],[3265,52,62],
    [3285,50,48],[3450,14,64]];
  function tuft(img,sx,sy,w,h,x,y,dw,dh){
    if(!details.has(x))details.set(x,filtered(img,sx,sy,w,h,1.16*dw/w));
    c.save();c.translate(x+dw*.5,y+dh*.89);
    c.rotate(wind.pressure(x+dw*.5,.05)*.48+.031*sin(s.t*2.18+x));
    c.drawImage(details.get(x),-dw*.5,-dh*.89,dw,dh);c.restore();
  }
  function draw(X,cam){
    if(X>760&&X+1600<L.east-85)return;
    c.clearRect(0,0,1600,900);
    c.save();c.setTransform(terrain.getTransform());
    for(const [x,top,len] of vines){
      if(x<X-100||x>X+1700)continue;
      const hinge=sin(s.t*2.5+x*.1)*.064-.27-wind.pressure(x,.12+len*.001)*.94;
      c.save();c.translate(x,(x<L.west?L.bank:L.terrace)+top);
      c.rotate(hinge);c.scale(len/573,len/482);tassel(true);c.restore();
    }
    for(const [x,y,z,dir] of trees)if(x>X-374&&x<X+1974)tree(x,y,z,dir,cam);
    if(X<780)c.drawImage(marker,40,L.bank-163,201,174);
    for(let i=0;i<grass.length;i++){
      const [x,h]=grass[i];
      if(x<X-98||x>X+1698)continue;
      meadow(x,x<L.west?L.bank:L.terrace,h,i);
    }
    if(X<780){
      tuft(trail,0,0,487,451,-24,L.bank-126,154,142);
      tuft(trail,0,0,487,451,469,L.bank-57,73,66);
    }
    if(X+1600>L.east-40){
      tuft(flowers,590,790,663,392,L.east-11,L.terrace-64,132,78);
      tuft(trail,0,0,487,451,2581,L.terrace-41,55,48);
      tuft(trail,0,0,487,451,2756,L.terrace-36,48,42);
      tuft(trail,0,0,487,451,3451,L.terrace-116,147,136);
      tuft(flowers,0,644,595,531,3146,L.terrace-73,97,87);
    }
    c.restore();
    const [x,y]=trees[X<780?0:1];
    sunlight.apply(x,y,cam);
  }
  // Petals come from the flowering boughs. Smaller husks tumble off the
  // grass. Their release times use the same front that bends each stem.
  function flake(shadow,mid,edge,leaf){
    const a=canvas2d(48,30);
    const ink=a.createLinearGradient(22,4,22,27);
    ink.addColorStop(0,edge);ink.addColorStop(.4,mid);ink.addColorStop(1,shadow);
    a.fillStyle=ink;a.strokeStyle=shadow;a.lineWidth=1;
    a.beginPath();a.moveTo(2,19);
    a.bezierCurveTo(14,-4,32,leaf?11:-3,46,leaf?7:13);
    a.bezierCurveTo(37,leaf?23:31,18,27,2,19);
    a.fill();a.stroke();
    a.beginPath();a.moveTo(3,19);a.quadraticCurveTo(20,10,43,12);
    a.lineWidth=1.6;a.strokeStyle=edge;a.stroke();
    return a.canvas;
  }
  const flecks=[flake('#79366e','#fd98d3','#fff2bd'),flake('#563c94','#c993ff','#fff4f1'),
    flake('#667523','#b7cd30','#fff686',true),flake('#ac602d','#ffd453','#fffdcd',true)];
  const litter=[],frac=x=>x-Math.floor(x),sat=x=>min(1,max(0,x));
  for(const [x,y,k,side] of trees){
    for(let i=0;i<39;i++){
      const dx=sin(i*7.36)*355;
      litter.push([x+side*k*dx,y-k*(660+98*cos(i*2.08)-abs(dx)*.22),i%3,8+frac(i*.396)*13]);
    }
  }
  for(const [x,h] of grass)if(h>35)for(let j=0;j<2;j++){
    litter.push([x,(x<L.west?L.bank:L.terrace)-h*.84,2+j,7+5*frac(x*.1421)]);
  }
  function scatter(X,c=front){
    for(const g of wind.gusts)for(let i=0;i<litter.length;i++){
      const [x,y,id,w]=litter[i],d=g.dir*(x-g.x),q=i*1.736+g.t*4.06;
      const u=g.age-wind.arrival(d)-.103-.28*frac(i*.747);
      if(u<=0||u>=1.77)continue;
      const force=wind.range(d)*g.strength;
      if(force<.14)continue;
      const f=1-exp(-u*3),rise=id<2?72:142;
      const px=x+g.dir*(f*force*(230+156*cos(q))+u*157+23*f*sin(q+u*9));
      if(px<X-30||px>X+1630)continue;
      const py=y+u*u*92-f*(rise*(.5+.4*sin(3.2*q))+39*cos(u*7.4+q));
      const alpha=sat(u*24)*sat((1.77-u)*2.4)*sat(force*1.42);
      c.save();c.translate(px,py);
      c.rotate(sin(u*8+q)*1.09+u*cos(q)*5);
      c.scale(1,.17+.98*abs(cos(q*5+u*7)));
      c.globalAlpha=alpha;
      c.drawImage(flecks[id],-w*.5,-w*.32,w,w*.64);
      c.restore();
    }
  }
  return {draw,scatter};
}

;
// Water is part of the collision model. The reflection samples the lit view
// before the boat and the near bank are drawn. The colour bands are cached.
function crossingRiver(c,art,world,air,settings){
  const {s,ship,layout:L}=world;
  const {sin,cos,PI,min,max,abs}=Math;
  const sat=n=>min(1,max(0,n)),frac=x=>x-Math.floor(x);
  const reflection=canvas2d(848,238);
  const texture=canvas2d(1024,256);
  const data=texture.createImageData(1024,256);
  // Periodic wave trains at several scales. Their slope breaks up the
  // reflected sky and focuses a few luminous ridges in the shallows.
  const tau=2*PI;
  for(let i=0;i<1024;i++)for(let j=0;j<256;j++){
    const u=i/1024*tau,v=j/256*tau,idx=4*(j*1024+i);
    const a=sin(7*u+5*v)+.59*cos(12*u+3*v)+.24*sin(38*u+21*v);
    const b=sin(20*v+2*u+1.85*sin(3*u-7*v)+a)+.61*cos(44*v-7*u+2.9*a);
    const d=cos(83*v+8*u+3*b)+.39*cos(u*29+91*v+1.31*a);
    const q=.55*b+.27*d+.18*a,sharp=max(0,q-.48)**3;
    data.data[idx]=20+37*q+116*sharp;
    data.data[idx+1]=138+52*q+88*sharp;
    data.data[idx+2]=166+34*q+61*sharp;
    data.data[idx+3]=255*sat(j/43)*sat((255-j)/22);
  }
  texture.putImageData(data,0,0);
  function mathLimit(x,a,b){return min(b,max(x,a))}
  const flow=art['surf.png'];
  const sail=makeSailcloth(art['boats.png'],settings);
  const gustRipples=makeWindOnWater(c,air,L);
  function water(X,Y,skyX,t,dusk){
    // Align adjacent translucent strips on pixel boundaries. Subpixel
    // overlaps drew bright scanlines in the reflection during high jumps.
    const top=555+Math.round(Y*.24);
    const h=1005-top;
    const image=reflection.canvas;
    reflection.save();reflection.translate(0,238);reflection.scale(1,-1);
    reflection.drawImage(c.canvas,0,52,1600,top-52,0,0,848,238);
    reflection.restore();
    c.save();
    const water=c.createLinearGradient(0,top-45,0,top+h);
    water.addColorStop(0,'#9594c200');
    water.addColorStop(.105,dusk?'#e3ac92':'#94d6c7');
    water.addColorStop(.23,dusk?'#8168a4':'#478cbb');
    water.addColorStop(.47,dusk?'#265880':'#1e83a3');
    water.addColorStop(.70,'#195478');water.addColorStop(1,'#101f50');
    c.fillStyle=water;c.fillRect(0,top-45,1600,h+45);
    for(let row=0;row<h;row+=4){
      const depth=row/h,wave=sin(t*2.8+row*.32)+cos(t*1.3-row*.11);
      const tilt=4+depth*13;
      const sx=17+tilt*.55*wave,sy=mathLimit(depth*229+wave*2,0,234);
      c.globalAlpha=.41*(1-depth)**1.6*min(1,row*.026);
      c.drawImage(image,sx,sy,814,3,0,top+row,1600,4);
    }
    c.globalCompositeOperation='soft-light';
    for(let plane=0;plane<2;plane++){
      const w=1200-plane*408;
      const off=(X*(.3+plane*.33)-t*(24+13*plane)+120000*w)%w;
      c.globalAlpha=plane?.36:.8;
      for(let j=-off;j<1600;j+=w)c.drawImage(texture.canvas,j,top+19+plane*67,w+1,h);
    }
    c.globalCompositeOperation='screen';
    const shine=dusk?'#ffb959':'#ffec96';
    c.globalAlpha=.52;pool(c,skyX,top+73,236,154,shine,.88);
    pool(c,skyX,top+195,186,257,shine,.42);
    for(let i=0;i<175;i++){
      const z=frac(i*.61803398+t*.032),q=sin(i*1.873+1.7*t)**6;
      if(q<.022)continue;
      const x=skyX+(frac(i*.382537)-.5)*(122+543*z)+21*sin(t*1.43+3.163*i);
      const y=top+12+z*z*408;
      const stretch=(8+16*q+19*z)*(1-.74*z);
      c.globalAlpha=q*(1-z)*min(1,z*10);
      pool(c,x,y,stretch*1.7,3+4*z,shine,.72);
      c.fillStyle=i%2?'#ffecd1':'#ffe487';
      c.beginPath();c.ellipse(x,y,stretch*.64,1.09+.93*z,.022*cos(t+i),0,tau);c.fill();
    }
    c.restore();
    gustRipples(X,Y,top,skyX,t,dusk);
  }
  function foam(x,y,width,height,clock,opacity){
    c.save();c.globalAlpha*=opacity;
    const crest=x+width*.89,rise=y+height*.32;
    c.translate(crest+width*.015*sin(clock*.75),rise+height*.019*cos(clock));
    c.rotate(.012*sin(clock*.56));
    c.drawImage(flow,-width*.89,-height*.32,width,height);
    // The light travels through the curl while the painted foam stays intact.
    c.globalCompositeOperation='screen';
    for(let i=0;i<7;i++){
      const u=frac(clock*.12+i*.618);
      const px=(u-.98)*width*.59,py=height*(.43-.405*u*u+.054*sin(i*1.4+clock+u*4));
      pool(c,px,py,width*(.05+i%2*.041),height*.078,'#64fff7',.26*sin(u*PI));
    }
    c.restore();
  }
  function spray(x,y,w,h,t,count){
    c.save();c.globalCompositeOperation='screen';
    for(let i=0;i<count;i++){
      const u=frac(i*.618+t*(.58+.37*frac(i*.958))),q=sin(PI*u);
      const dx=x+w*((.35+frac(i*.414)*.6)*u-.4),dy=y-h*q*(.19+.81*frac(i*.237));
      const r=q*(1+3*frac(i*.572));
      c.fillStyle=i%2?'#fff5c9':'#bcffff';c.globalAlpha=q*.87;
      c.beginPath();c.ellipse(dx,dy,r*.68,r*1.62,u-.6,0,tau);c.fill();
    }
    c.restore();
  }
  function ferry(cam,X){
    const t=s.t,x=ship.x-97,y=ship.y-276;
    if(x-X>1920||x+562<X)return;
    const roll=sin(t*2.15)*.014+ship.v/26000;
    const wake=sat(ship.v/385);
    const wind=ship.wind<0?0:Math.exp(-1.45*(t-ship.wind));
    const cx=ship.x+L.deck*.5;
    // A distant cast can ruffle the cloth. Only a hit on the mast
    // unfurls it fully and sends the ferry across.
    // Undo the hull's roll to place the sun in the ship painting. The
    // highlighted silk then bends with Lucky's gust and reflects as one.
    const dx=cam.sunX-cx,dy=cam.sunY-ship.y;
    const side=dx/(Math.hypot(dx,dy)||1);
    const sunX=cx-x+dx*cos(roll)+dy*sin(roll),sunY=ship.y-y+dy*cos(roll)-dx*sin(roll);
    const shipArt=sail(t,air.pressure(cx+50)*(ship.driven?1:.24),wake,sunX,sunY);
    pool(c,cx-(settings.light?side*54:0),L.water+6,268,32,'#101435',.65);
    c.save();c.translate(cx,ship.y);c.rotate(roll);c.translate(-cx,-ship.y);
    const top=L.water-4;
    for(let i=0;i<22;i++){
      const f=i/22,shift=sin(3*t+i*1.43)*6+sin(4.1*t-i*.96)*8;
      const sy=(top-y)*(1-f*.91)-13;
      c.globalAlpha=.52*(1-f)**1.3;
      c.drawImage(shipArt,0,sy*shipArt.width/490,shipArt.width,18,x+shift*(.34+f),top+i*5,490,5.4);
    }
    c.globalAlpha=1;
    c.drawImage(shipArt,x,y,490,326.67);
    const wick=x+48;
    c.globalCompositeOperation='screen';pool(c,wick,y+245,46,48,'#ff6b26',.5+.16*sin(5*t));
    if(settings.light){
      const warmth=settings.warm;
      pool(c,cx+48+side*70,y+154,112,119,'#ff962d',.34*warmth);
      pool(c,cx+side*148,L.water-2,103,17,'#ffc66e',warmth*.57);
      pool(c,cx+47,y+19,22,20,'#ffcc68',settings.rim*.38);
    }
    if(wind>.02||wake>.1){
      pool(c,cx+43,y+112,128,152,'#ffaf58',.41*wind+.23*wake);
    }
    c.restore();
    foam(x-44,L.water-34,468,99,t*5.8,.55+.33*wake);
    if(wake>.025){
      foam(x-275,L.water-43,416,104,t*7.7,.85*wake);
      spray(x+382,L.water,152,53,t*1.61,17);
    }
  }
  return {water,ferry,spray};
}

// Read the reflected sky before drawing the boat. Short, wind-driven
// ripples refract it and break up its sunlight along the moving front.
function makeWindOnWater(c,air,L){
  const {min,max,sin,cos,PI,abs}=Math;
  const sat=v=>min(1,max(0,v)),tau=PI*2;
  const w=800,h=180,reflection=canvas2d(w,h),creases=canvas2d(w,h);
  const result=creases.createImageData(w,h),rgb=result.data;
  const slopes=new Float32Array(512*128*2);
  // Two families of slanting ridges with much finer capillary detail.
  // All phases meet at the tile edges.
  for(let j=0;j<128;j++)for(let i=0;i<512;i++){
    const u=i*tau/512,v=j*tau/128,p=2*(j*512+i);
    const arch=sin(4*u-4*v)+.45*sin(9*u+v);
    const chop=sin(10*u-14*v+arch*2.3)+.79*cos(6*u+12*v+2.7*arch);
    const fine=sin(17*u+31*v+3.6*chop)+.66*cos(29*u-47*v+chop*2);
    slopes[p]=.59*arch+.46*chop+.23*fine;
    slopes[p+1]=.65*chop+.45*fine+.33*arch;
  }
  // A narrow pressure ridge gives way to small wavelets and a long tail.
  const envelope=new Float32Array(512);
  for(let j=0;j<512;j++){
    const u=sat(j/43),q=1-j/512;
    envelope[j]=u*u*(3-2*u)*q*q*(1+.21*cos(.098*j));
  }
  return function draw(X,Y,top,sun,t,dusk){
    if(!air.gusts.length)return;
    const base=top+22,rows=min(h,Math.floor((c.canvas.height-base)/2));
    let wet=false;
    c.save();
    for(const g of air.gusts){
      const sign=g.dir,d=g.age*air.speed-49-max(0,530-g.y)*.41;
      const front=g.x-X+sign*d;
      if(d<0||d>2720||front*sign<min(0,1600*sign)||front*sign>max(0,1600*sign)+1300)continue;
      if(!wet){
        // Keep the river copy on the GPU. An extra full readback during
        // the ice handoff would stall the camera just as the sail opens.
        reflection.drawImage(c.canvas,0,base,w*2,h*2,0,0,w,h);
        wet=true;rgb.fill(0);
      }
      const shift=t*94,drift=t*32;
      for(let j=1;j<rows;j++){
        const r=(base+j*2-L.water-Y*.6)/157;
        const z=max(0,1-r*r)*sat(j/34)*sat((h-j)/14)*g.strength;
        if(!z)continue;
        const shove=front*.5-sign*(r*r*101+sin(j*.071+t*2)*8);
        const a=max(0,Math.ceil(shove-(sign>0?511:0))),b=min(w,1+Math.floor(shove+(sign>0?0:511)));
        const row=(((j+drift)|0)&127)<<9,row2=(((j*1.34-drift*.9)|0)&127)<<9;
        if(a>=b)continue;
        // Bend the reflection in narrow horizontal strips under the
        // advancing ridges. Ease the width in as the front leaves shore.
        const start=sign>0?max(a,Math.ceil((g.x-X)/2)):a;
        const end=sign<0?min(b,Math.floor((g.x-X)/2)):b;
        const span=min(end-start,256);
        if(span>1){
          const sx=sign>0?end-span:start;
          const p=2*(row+((Math.round(shove-shift)&511)));
          const sy=max(0,min(rows-1,j+slopes[p+1]*z*7));
          c.globalAlpha=sat(.58*z*sat(span/87)*air.range(d-127));
          c.drawImage(reflection.canvas,sx+slopes[p]*z*9,sy,span,1,2*sx,base+j*2,span*2,2);
        }
        for(let i=a;i<b;i++){
          const k=((shove-i)*sign)|0,dist=(2*i+X-g.x)*sign;
          if(dist<-69||dist>1850)continue;
          const m=(2*i+X)*sign*.5;
          const p=2*(row+(((m-shift)|0)&511)),q=2*(row2+(((m*.729-shift*.51)|0)&511));
          const power=z*envelope[k]*min(1,(dist+69)/165,(1850-dist)/590);
          if(power<.005)continue;
          const ny=slopes[p+1]+.56*slopes[q+1],to=4*(j*w+i);
          const flash=max(0,ny-.68),sunlight=sat(1-abs(i*2-sun)/430);
          const light=flash*flash*(.66+sunlight*.39);
          const coverage=power*(35+abs(ny)*54+light*178);
          if(coverage<rgb[to+3])continue;
          rgb[to]=17+ny*38+light*(121+82*sunlight);
          rgb[to+1]=119+ny*75+light*77;
          rgb[to+2]=183+ny*59+light*44-(dusk?47:9)*sunlight*sat(light);
          rgb[to+3]=coverage;
        }
      }
    }
    c.restore();
    if(!wet)return;
    creases.putImageData(result,0,0);
    c.drawImage(creases.canvas,0,base,w*2,h*2);
    // The crests shed spray. Each tuft starts on the water a moment after
    // the wind reaches it and breaks apart downwind, ahead of the boat.
    c.save();c.globalCompositeOperation='screen';
    for(const g of air.gusts){
      for(let i=0;i<64;i++){
        const distance=82+26*i,phase=i*3.786+g.t,z=sin(phase)*78;
        const lag=49+max(0,530-g.y)*.41+z*z*.009;
        const age=g.age-(distance+lag)/air.speed-.04;
        if(age<0||age>.37)continue;
        const x=g.x-X+g.dir*(distance+407*age),y=L.water+.6*Y+z;
        if(x<-60||x>1660||y<base+1)continue;
        const u=age/.37,force=g.strength*air.range(distance)*sin(PI*u);
        const ripple=13+11*cos(phase*1.7);
        c.globalAlpha=sat(force*.67);
        pool(c,x,y,2*ripple,4,dusk?'#ffeea6':'#abfcff',.69);
        c.fillStyle='#bcf9ff';c.beginPath();c.ellipse(x,y,ripple,.83,.055*cos(phase),0,tau);c.fill();
        for(let j=0;j<4;j++){
          const size=(1.1+.72*sin(i+3.69*j))*(1-.41*u);
          const dx=x+g.dir*u*(j*11+15*cos(phase+j*2));
          const dy=y-sin(PI*u)*(14.5+12*sin(phase*2+j*7))-u*j;
          c.fillStyle=j%2?'#fff8d2':'#a8faff';
          c.beginPath();c.ellipse(dx,dy,size*1.58,size,g.dir*(u-.5),0,tau);c.fill();
        }
      }
    }
    c.restore();
  };
}

// The mast, cabin and battens anchor the silk. Cache its slack and shading
// in sheet coordinates. Only resample the moving rows while under load.
function makeSailcloth(sheet,settings){
  const w=654,h=436,k=w/1086;
  const cloth=canvas2d(w,h,{willReadFrequently:true}),still=canvas2d(w,h);
  cloth.imageSmoothingQuality='high';
  cloth.drawImage(sheet,1086,0,1086,724,0,0,w,h);
  still.drawImage(cloth.canvas,0,0);
  const frame=cloth.getImageData(0,0,w,h),out=frame.data,source=out.slice();
  const shade=makeDayRelief(new ImageData(out.slice(),w,h),settings,'ferry');
  const ribs=[[578,84,137,264],[504,153,224,324],[448,232,301,379],
    [419,328,372,430],[408,421,431,470],[402,520,478,480]];
  const {sin,cos,min,max,PI}=Math,sat=x=>max(0,min(1,x));
  const field=new Float32Array(w*h*4);
  const x0=215,x1=531,y1=304;
  const left=new Uint16Array(y1),right=new Uint16Array(y1);
  for(let j=0;j<y1;j++){
    let a=x0,b=x1;
    while(a<b&&source[4*(j*w+a)+3]<3)a++;
    while(b>a&&source[4*(j*w+b)+3]<3)b--;
    left[j]=max(x0,a-46);
    right[j]=min(x1,b+54);
  }
  for(let i=x0;i<x1;i++){
    const x=i/k;
    const heights=ribs.map(([start,left,mid,right])=>x<663?
      mid+(left-mid)*sat((663-x)/(663-start)):mid+(right-mid)*sat((x-663)/139));
    for(let j=0;j<y1;j++){
      const y=j/k,p=(j*w+i)*4;
      const travel=sat((456-y)/414)*sat((865-x)/205);
      const mast=656+y*.026;
      const loose=sat((Math.abs(x-mast)-12)/116)*sat((480-y)/62)*sat((x-360)/51)*sat((834-x)/36);
      field[p]=travel*24*k;
      field[p+1]=loose*33*k;
      for(let r=1;r<heights.length;r++){
        if(y<heights[r-1]||y>heights[r])continue;
        const v=sat((y-heights[r-1])/(heights[r]-heights[r-1]));
        const arch=sin(PI*v)**2;
        field[p+2]=loose*arch*15*k;
        field[p+3]=loose*(sin(2*PI*v)*.23+arch*.15);
        break;
      }
    }
  }
  return function frameAt(t,pressure,wake,sunX,sunY){
    if(shade(source,sunX*w/490,sunY*w/490)){
      out.set(source);
      still.putImageData(frame,0,0);
      cloth.putImageData(frame,0,0);
    }
    const load=pressure*.81+wake*.49;
    if(Math.abs(load)<.01)return still.canvas;
    for(let j=0;j<y1;j++){
      const crease=.89+.17*sin(t*15-j*.074)+.09*cos(t*22-j*.144);
      const ripple=sin(j*.046-t*8.8);
      const end=(j*w+right[j])*4;
      for(let p=(j*w+left[j])*4;p<end;p+=4){
        const dx=-load*(field[p]+field[p+1]*crease+field[p+2]*(1+.23*ripple));
        const a=Math.floor(dx),u=dx-a,ix=p+4*a;
        const tone=1+field[p+3]*load*(1+.44*ripple);
        for(let ch=0;ch<3;ch++)out[p+ch]=tone*(source[ix+ch]*(1-u)+source[ix+4+ch]*u);
        out[p+3]=source[ix+3]*(1-u)+source[ix+7]*u;
      }
    }
    cloth.putImageData(frame,0,0,x0,0,x1-x0,y1);
    return cloth.canvas;
  };
}

// Both ways across use the same illuminated scenery, water normals and foam.
function makeRiverOptics(c,art){
  const {abs,min,max,cos,sin,PI}=Math;
  const sat=x=>min(1,max(0,x)),ease=n=>(n=sat(n),n*n*(3-2*n));
  // Read the environment at half resolution. This filters fine detail
  // before refraction and keeps the CPU readback small on phones.
  const sample=canvas2d(c.canvas.width/2,c.canvas.height/2,{willReadFrequently:true});
  let environment,exposure=-1;
  const stride=sample.canvas.width,edgeX=stride*2-8,edgeY=sample.canvas.height*2-1;
  // Tileable trains of capillary waves. Store slopes and focused light
  // once. Advect two fields at different speeds over the wave face.
  const normal=new Float32Array(256*256*3),idx=(u,v)=>3*(((v&255)<<8)|(u&255));
  const tau=2*PI;
  for(let i=0;i<256;i++)for(let j=0;j<256;j++){
    const u=i*tau/256,v=j*tau/256;
    const m=sin(u*3+v+sin(v*3))*.56+cos(4*v-2*u)*.37;
    const n=cos(5*v+u*2+m*2)+.46*sin(9*v-u+m*4);
    const a=sin(7*u+v*3+n*.7+m)+.55*cos(v*11-u*4+m*2.5);
    const b=sin(8*v-2*u+1.73*a+n)+.46*sin(11*u+v*13+3*m);
    const z=idx(i,j);
    normal[z]=m+.32*a+.12*sin(u*21+v*14+b);
    normal[z+1]=n*.48+.37*b+.085*cos(v*27-u*9+a);
    normal[z+2]=max(0,1-2.25*abs(a-.43*b-.17))**2;
  }
  // The painted surf supplies the colour, lace and flecks of sea foam.
  // Its silhouette is never used to define the moving water.
  const painting=art['surf.png'];
  const paint=canvas2d(512,128,{willReadFrequently:true});
  // Pad the transparent notch above the left shoulder with adjacent
  // painted foam. The refracted colour lookup ignores sprite alpha.
  paint.drawImage(painting,1244,330,502,155,0,0,512,128);
  paint.drawImage(painting,822,323,1010,191,0,0,512,128);
  const pigment=paint.getImageData(0,0,512,128).data;
  const patches=[[1514,339,190,103],[1356,332,163,87],[1148,301,165,100],
    [1659,312,167,102],[1020,366,176,92],[1878,200,157,99],[1767,243,143,96]];
  const foam=patches.map(([x,y,w,h])=>{
    const p=canvas2d(112,74,{willReadFrequently:true});
    p.drawImage(painting,x-w/2,y-h/2,w,h,0,0,112,74);
    const f=p.getImageData(0,0,112,74),d=f.data;
    for(let j=0;j<74;j++)for(let i=0;i<112;i++){
      const k=4*(j*112+i),r=(i/56-1)**2+(j/37-1)**2;
      d[k+3]*=ease((1-r)*1.86)*ease((d[k]-54)/131);
    }
    p.putImageData(f,0,0);
    return p.canvas;
  });
  const dropArt=canvas2d(36,36,{willReadFrequently:true});
  const ink=dropArt.createRadialGradient(18,18,1,18,18,17);
  ink.addColorStop(0,'#fffdf1ff');ink.addColorStop(.63,'#e4f9ffea');ink.addColorStop(.84,'#8cdeffb4');
  ink.addColorStop(1,'#defeff00');dropArt.fillStyle=ink;dropArt.fillRect(0,0,36,36);
  pool(dropArt,23,10,8,8,'#fffef5',1);
  function dab(i,x,y,w,h,r,opacity){
    if(opacity<.01||w<.4||h<.4)return;
    c.save();c.translate(x,y);c.rotate(r);c.globalAlpha*=sat(opacity);
    c.drawImage(foam[i%foam.length],-w*.5,-h*.5,w,h);c.restore();
  }
  function snapshot(t,refresh=false){
    if(refresh||t<exposure||t-exposure>=1/24){
      const {width,height}=sample.canvas;
      sample.drawImage(c.canvas,0,0,width,height);
      environment=sample.getImageData(0,0,width,height).data;
      exposure=t;
    }
    return environment;
  }
  return {normal,idx,pigment,dropArt,dab,snapshot,stride,edgeX,edgeY};
}

;
// Model the film as a cushion of trapped air. Squeezing the vertical axis
// expands both horizontal axes so their product stays constant.
function pipBubbleShape(age,pressure){
  const r=79,ring=Math.sin(age*28-1)*Math.exp(-age*4.4);
  const k=.902+.139*ring+.024*Math.sin(age*5.6)-.142*pressure;
  const rx=r/Math.sqrt(k);
  return {rx,ry:r*k,rz:rx};
}
if(typeof module!=='undefined')module.exports=pipBubbleShape;

// Pip's soap film. The large sphere samples this frame of the playable
// world before the actors are drawn. All coordinates here are y-down.
function makePipFloat(c,world,settings,onPop){
  const {s,ship,layout:L,held}=world;
  const {PI,sin,cos,min,max,exp,sqrt,abs,hypot}=Math;
  const sat=x=>max(0,min(1,x));
  const ease=x=>(x=sat(x),x*x*(3-2*x));
  const size=184,radius=size/2-2,skin=canvas2d(size,size);
  const film=skin.createImageData(size,size),dst=film.data;
  const sample=canvas2d(256,400,{willReadFrequently:true});
  // Cache the sphere's normals, screen-space lens, reflection directions
  // and coverage. A compressed cap makes a shallow seat for both boots.
  const N=size*size,texels=new Uint32Array(N),normal=new Float32Array(N*3);
  const bend=new Uint32Array(N),env=new Uint32Array(N),edge=new Float32Array(N*4);
  const phase=new Float32Array(N),ripples=new Float32Array(N);
  const wave=Float32Array.from({length:1024},(_,i)=>sin(2*PI*i/1024));
  let count=0;
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const u=(x+.5-size/2)/radius,fy=(y+.5-size/2)/radius;
    const v=fy-.043*exp(-10*u*u-24*(fy+1)**2);
    const d=u*u+v*v,r=sqrt(d);
    if(r>1.006)continue;
    const i=count++,j=i*3,k=i*4,o=(y*size+x)*4;
    texels[i]=o;dst[o+3]=255*sat(.53+(1-r)*radius);
    const z=sqrt(max(0,1-d));
    normal[j]=u;normal[j+1]=v;normal[j+2]=z;
    // Glass-like magnification at the pole gives way to a narrow,
    // compressed view of the surroundings at the edge.
    const ray=radius*(.77+.51*d*d+.084*d*d*d);
    bend[i]=4*((128+u*ray|0)+256*(128+v*ray|0));
    env[i]=4*((128+236*z*u|0)+256*(327+139*z*v|0));
    const grazing=1-z;
    edge[k]=.095+.17*d+.45*grazing*grazing;
    edge[k+1]=.085+.29*d+.40*d*d+.19*exp(-((r-.79)**2)*350);
    edge[k+2]=sat((r-.955)*22)+.29*exp(-((r-.897)**2)*2900);
    edge[k+3]=.36*exp(-20*u*u-40*(fy+.9)**2);
    phase[i]=2.75*v+3.8*d+2.8*grazing+.55*sin(3*u+3*v)+.5*sin(6*v-2*u);
    ripples[i]=130*(u*2.2-v*3.2+1.3*sin(u*3+v*1.3));
  }

  function shade(x,y,rx,ry,cam,t){
    const transform=c.getTransform(),screen=c.canvas;
    const px=x+transform.e,py=y+transform.f;
    const scaleX=rx/radius,scaleY=ry/radius;
    sample.clearRect(0,0,256,400);
    sample.drawImage(screen,px-128*scaleX,py-128*scaleY,256*scaleX,256*scaleY,0,0,256,256);
    sample.drawImage(screen,0,0,screen.width,screen.height,0,256,256,144);
    const src=sample.getImageData(0,0,256,400).data;
    // The highlight is half way between the viewer and the sun. Keep
    // the sun behind the bubble even as it climbs above the horizon.
    const dx=cam.sunX-x,dy=cam.sunY-y;
    const D=hypot(dx,dy,165),az=dx/D,el=dy/D;
    const nz=sqrt(max(.04,1-.69*(az*az+el*el)));
    const nx=.83*az,ny=.83*el;
    const sun=settings.light?settings.rim:.12,heat=settings.light?settings.warm:0;
    const slide=83*t,drift=119*t,twist=.64*sin(1.41*t);
    const axis=rx/ry;
    for(let i=0;i<count;i++){
      const j=3*i,k=4*i,o=texels[i],a=bend[i],b=env[i];
      const u=normal[j],v=normal[j+1],z=normal[j+2];
      // A slowly draining, rippled film. Three phase-shifted wavelengths
      // separate especially strongly near grazing angles.
      const flow=wave[(ripples[i]+slide)&1023];
      const q=(phase[i]+twist*u+flow*.69+.21*wave[(phase[i]*377-drift+flow*81)&1023])*165;
      const red=.5+.5*wave[(q+520)&1023],green=.5+.5*wave[(q*1.12+137)&1023],blue=.5+.5*wave[(q*1.28+834)&1023];
      const f=edge[k],coat=edge[k+1],line=edge[k+2],shade=edge[k+3];
      const align=max(0,(nx*u+ny*v*axis+nz*z)/sqrt(1+v*v*(axis*axis-1)));
      const h2=align*align,h4=h2*h2,h8=h4*h4,h16=h8*h8,h32=h16*h16,h64=h32*h32;
      const highlight=(h8*.14+h32*.23+h64*h64*h64*1.13)*sun;
      const lower=max(0,v)*(.6+.4*max(0,-u*az));
      const caustic=lower*max(0,1-7.8*abs(z-.52+.055*flow));
      const transmission=(1-f)*(1-coat*.39)-.67*shade;
      const mirror=f*(.91+.09*flow);
      const sky=max(0,-v)*z;
      const rim=line*132+sky*16;
      dst[o]=src[a]*transmission+src[b]*mirror+coat*(33+red*115+blue*26)+rim+highlight*303+caustic*45;
      dst[o+1]=src[a+1]*transmission+src[b+1]*mirror+coat*(6+green*101+blue*17)+rim+highlight*(271-heat*45)+caustic*123+sky*32;
      dst[o+2]=src[a+2]*transmission+src[b+2]*mirror+coat*(54+blue*93+red*20)+rim+highlight*(246-heat*96)+caustic*155+sky*61;
    }
    skin.putImageData(film,0,0);
    return [nx,ny];
  }

  let was=null,lastT=-1,nextDrop=0,popped=false,release=null,tear=null;
  const beads=[];
  function clear(){was=null;beads.length=0;nextDrop=0;lastT=-1;popped=false;release=tear=null}
  function addDrop(x,y,vx,vy,r,life,delay=0){
    beads.push({x,y,vx,vy,r,life,t:s.t+delay});
  }
  // The film breaks at the contact. A wave runs over both hemispheres
  // and lets go of beads in sequence as it reaches the silhouette.
  const opening=canvas2d(size,size),remnant=opening.createImageData(size,size);
  const duration=.218;
  function rupture(p,angle){
    const vx=p.vx*(abs(sin(angle))>.6 ? .68 : .22);
    tear={...p,angle,vx,t:s.t};
    onPop?.();
    for(let i=0;i<20;i++){
      const f=(i+.36*sin(i*8.9))/20,a=angle+f*2*PI;
      const delay=duration*min(f,1-f)*1.8;
      const d=(.17+.83*sin(1.16*i+.2)**2)*min(1,p.rx/68);
      const u=cos(a),v=sin(a),trail=delay/duration;
      const dx=u*p.rx+vx*delay*(1-.33*trail);
      const dy=v*p.ry-15*trail*trail;
      addDrop(p.x+dx,p.y+dy,vx*.42+u*216*d,v*168*d-69,1.7+6.2*d,.21+.25*d,delay);
    }
  }
  function openFilm(){
    if(!tear)return;
    const p=tear,t=s.t-p.t,f=t/duration;
    if(f>=1){tear=null;return}
    // The near wall tears first. The dimmer back wall briefly remains
    // visible through the opening, with a second curl on the inside.
    const ax=cos(p.angle),ay=sin(p.angle),sweep=PI*(.062+.938*f);
    const front=cos(sweep),width=.026+.067*sin(sweep),tail=1-ease((f-.76)/.24);
    const ink=remnant.data;
    for(let i=0;i<count;i++){
      const j=3*i,o=texels[i],u=normal[j],v=normal[j+1],z=normal[j+2];
      const ripple=wave[(ripples[i]*2.8-f*676)&1023];
      const d=.94*(u*ax+v*ay)-front+width*.32*ripple;
      const near=(d+.341*z)/width,far=(d-.341*z)/width;
      const outside=sat(.56-near*2),inside=sat(.57-far*2);
      const lip=max(0,1-abs(near)),curl=max(0,1-abs(far));
      const rim=lip*lip+.56*curl*curl;
      const alpha=tail*max(.35*inside+.65*outside,rim);
      ink[o+3]=dst[o+3]*alpha;
      if(!ink[o+3])continue;
      const rainbow=wave[(phase[i]*414+f*521)&1023];
      ink[o]=dst[o]+rim*(167+rainbow*72);
      ink[o+1]=dst[o+1]+rim*(146-rainbow*79);
      ink[o+2]=dst[o+2]+rim*247;
    }
    opening.putImageData(remnant,0,0);
    c.save();c.translate(p.x+p.vx*t*(1-.33*f),p.y-15*f*f);
    c.scale(p.rx/radius,p.ry/radius);
    c.drawImage(opening.canvas,-size/2,-size/2);
    c.globalCompositeOperation='screen';
    const flash=1-ease(f*3.8);
    pool(c,ax*radius,ay*radius,57,50,'#ffc2ec',flash*.84);
    twinkle(c,ax*radius,ay*radius,29,.4+f,'#fff9c8',flash);
    for(const sign of [-1,1]){
      const a=p.angle+sign*sweep,x=radius*cos(a),y=radius*sin(a);
      pool(c,x,y,22,22,sign>0?'#ff93ec':'#93faff',tail*.88);
      twinkle(c,x,y,9+8*f,a,'#ffffed',tail);
    }
    c.restore();
  }
  // Paint a tiny bead once. Rebuilding gradients in every droplet can
  // stall the renderer just as the first film starts flexing.
  const bead=canvas2d(48,48,{willReadFrequently:true});
  const glint=bead.createRadialGradient(24,24,0,24,24,24);
  glint.addColorStop(0,'#7a80bf22');glint.addColorStop(.48,'#aefbff36');
  glint.addColorStop(.79,'#e582e0bd');glint.addColorStop(.94,'#fff9ff');glint.addColorStop(1,'#f9d9ff00');
  bead.fillStyle=glint;bead.fillRect(0,0,48,48);
  pool(bead,34,12,10,9,'#ffffff',1);
  pool(bead,21,40,12,6,'#8dfff8',.96);
  function droplets(cam){
    const light=cam.sunX>s.x?1:-1;
    for(let j=beads.length-1;j>=0;j--){
      const b=beads[j],dt=s.t-b.t,u=dt/b.life;
      if(dt<0)continue;
      if(u>=1){beads.splice(j,1);continue}
      const x=b.x+b.vx*dt+3*sin(8*dt+b.r*2),y=b.y+b.vy*dt-55*dt*dt,r=b.r*(1-u*.56);
      c.save();c.globalAlpha=1-ease((u-.3)/.7);
      c.translate(x,y);c.scale(light,1);
      c.drawImage(bead.canvas,-r,-r,r*2,r*2);c.restore();
    }
  }
  let wall=null;
  function clearance(){
    // As the rim encounters a ledge, pressure spreads across the sphere.
    wall=null;
    let gap=L.water-s.y;
    function ledge(x0,x1,y){
      const outside=max(x0-s.x,s.x-x1);
      // A low approach touches the wall with the side of the film.
      // Break it there, before a top contact could lift the rider.
      if(was&&outside>0&&outside<=was.rx&&y-s.y<65&&s.vy>=0){
        wall=s.x<x0?x0:x1;
        gap=0;
        return;
      }
      if(y<s.y)return;
      const reach=ease((121-outside)/101);
      gap+=reach*(min(gap,y-s.y)-gap);
    }
    ledge(0,L.west,L.bank);
    if(s.ice)ledge(L.west,L.west+(L.lip-L.west)*s.ice,world.ramp(s.x));
    ledge(ship.x,ship.x+L.deck,ship.y);
    ledge(L.east,L.width,L.terrace);
    return gap;
  }
  function float(cam){
    const t=s.t,age=s.flight;
    if(!s.burst||!s.floating&&s.vy<0)popped=false;
    const on=s.kind==='bubble'&&s.burst&&!s.wet&&!s.miss&&(held.has('power')||s.vy<125);
    const gap=on?clearance():0;
    if(on&&s.vy>=0&&gap<65)popped=true;
    if(!on||popped){
      if(was){
        if(on&&wall!==null){
          const right=wall>s.x;
          rupture({...was,x:wall+(right?-was.rx:was.rx)},right?0:PI);
        }else{
          rupture(was,on||s.floor||s.wet?PI/2:-PI/2);
        }
        const settle=on&&s.vy>0?max(.09,min(.36,gap/s.vy)):.18;
        release={t,boost:was.boost,settle};
      }
      was=null;openFilm();droplets(cam);
      const fade=release&&!s.floor?1-ease((t-release.t)/release.settle):0;
      if(!fade)release=null;
      return fade?{balance:fade,boost:release.boost*fade}:null;
    }
    tear=null;
    const press=ease((142-gap)/50);
    const axes=pipBubbleShape(age,press);
    // Size changes only while inflating. After that the displaced air
    // lifts the rider instead of squashing the bubble through the bank.
    const rise=ease(age/.158),fill=.14+.86*rise;
    const rx=axes.rx*fill,ry=axes.ry*fill;
    const lift=max(0,2*ry-6-gap);
    const boost=was?min(lift,was.boost+max(0,t-lastT)*225):0;
    const speed=s.vx/810;
    const x=s.x-4*speed+2*sin(t*3),y=s.y-boost+ry-5;
    const [sx,sy]=shade(x,y,rx,ry,cam,t);
    c.save();c.globalAlpha=sat(age/.065);
    c.translate(x,y);c.scale(rx/radius,ry/radius);
    c.drawImage(skin.canvas,-size/2,-size/2);
    c.globalCompositeOperation='screen';
    const a=sin(4.1*t)*.5+.5,flame=settings.light?settings.rim:.16;
    pool(c,sx*radius,sy*radius,34,31,'#ffb066',flame*.39);
    twinkle(c,sx*radius,sy*radius,11+10*a,.2+t*.19,'#fff6da',flame);
    twinkle(c,-sx*radius,-sy*radius,6+8*(1-a),-.41,'#b7ffff',.8);
    c.restore();
    if(age>.12&&t!==lastT&&t>=nextDrop){
      const d=s.face,wobble=sin(t*17);
      addDrop(x-d*rx*.79,y+ry*wobble*.39,s.vx*.12-48*d,-56+38*cos(t*15),7+3*wobble,.41+.06*cos(t*10));
      nextDrop=t+.088+.022*wobble;
    }
    was={x,y,rx,ry,boost,vx:s.vx};lastT=t;droplets(cam);
    return {balance:rise,boost};
  }
  function carry(x,y,r,cam){
    if(r<1)return;
    const [sx,sy]=shade(x,y,r,r,cam,s.t);
    c.save();c.translate(x,y);c.scale(r/radius,r/radius);
    c.drawImage(skin.canvas,-size/2,-size/2);
    c.globalCompositeOperation='screen';
    pool(c,sx*radius,sy*radius,37,29,'#ffc597',.54);
    twinkle(c,sx*radius,sy*radius,16+6*sin(s.t*4),s.t*.26,'#fffabd',.94);
    twinkle(c,-sx*radius,-sy*radius,12,.16,'#92ffff',.96);
    c.restore();
  }
  const burstCargo=(x,y,r)=>rupture({x,y,rx:r,ry:r,vx:0},PI/2);
  return {draw:float,clear,carry,burstCargo};
}

;
// Splash's wave is a moving section of water. The shore, the back of
// the swell and the overturning lip all use the same world coordinates.
function curlFactor(q){
  return 1-(.18+.32*q)*q*q;
}
function breakerSection(age,depth,runout=0){
  const {sin,cos,PI,min,max}=Math;
  const ease=n=>(n=max(0,min(1,n)),n*n*(3-2*n));
  const grow=ease(age/.32),fall=ease(runout);
  // The leading sheet first rolls out over an air pocket, then gravity
  // carries it down. The lip hits the trough ahead of the rider.
  const clock=min(1,age/1.12+fall*.82);
  const turn=ease((clock-.09)/.53),theta=(.035+.465*turn)*PI;
  const drop=min(1,max(0,(clock-.62)/.199))**1.56;
  const impact=ease((clock-.74)/.185);
  const h=max(27,min(224,depth+24));
  const energy=(.28+.72*grow)*(1-.75*impact)*(1-.83*fall);
  const cx=22+52*energy,cy=h*(.405-.03*turn);
  const rise=(9+16*turn)*energy,inner=cy*(.28+.5*turn);
  const w=8+63*energy,thick=9+29*energy;
  const span=(146+330*grow)*(1+.21*fall);
  const outer=w+thick;
  const reach=outer*sin(theta);
  const lipX=cx+reach*curlFactor(drop);
  const lipY=cy-(cy+rise)*cos(theta)+(h-cy)*drop*.86;
  return {age,grow,fall,h,turn,theta,drop,impact,energy,cx,cy,rise,inner,w,thick,span,outer,lipX,lipY};
}
if(typeof module!=='undefined')module.exports=breakerSection;

function makeSplashBreaker(c,optics,world,settings,onBreak){
  const {normal,idx,pigment,dropArt,dab,snapshot,stride,edgeX,edgeY}=optics;
  const {s,layout:L}=world;
  const {abs,min,max,cos,sin,PI,sqrt,exp,floor}=Math;
  const sat=x=>min(1,max(0,x)),ease=n=>(n=sat(n),n*n*(3-2*n));
  const frac=x=>x-floor(x);
  const W=852,H=334,X=588,Y=68;
  const surface=canvas2d(W,H),pixels=surface.createImageData(W,H),rgba=pixels.data;
  let environment;
  const back=new Float32Array(W),slope=new Float32Array(W);
  const trail=[],spray=[];
  let ride=null,remnant=null,previous=-1;
  function clear(){ride=remnant=null;previous=-1;trail.length=spray.length=0}
  function start(dir=s.face){
    // On a cutback the first wave carries on without its rider. Keep
    // at most one collapsing crest, even if the player taps rapidly.
    if(ride&&s.t-ride.born>.08){
      remnant=ride;
      remnant.ended??=s.t;
    }
    ride={x:s.x,y:s.y,dir,born:s.t,ended:null,broken:false,last:s.t-.03};
  }
  function profile(f,x){
    if(x>0)return -f.rise*ease(x/f.cx);
    const a=sat(-x/f.span);
    const wake=sin(a*PI);
    return (f.h-6)*a**1.24+wake*(sin(a*9.7+f.age*6.7)*.068*f.h+
        5.6*sin(a*24+12*f.age)+2.3*sin(a*43+17*f.age));
  }
  function crown(f,u){
    const angle=f.theta*u;
    return {x:f.cx+f.outer*sin(angle),y:f.cy-(f.cy+f.rise)*cos(angle)};
  }
  function spout(f,u){
    const q=f.drop*u;
    return {x:f.cx+f.outer*curlFactor(q),y:f.cy+(f.h-f.cy)*q*.86};
  }

  function refract(f,originX,dir,cam){
    const {h,cx,cy,inner,w,outer,rise,span,drop,impact,theta,age}=f;
    const src=environment,{e:screenX,f:screenY}=c.getTransform();
    const light=settings.light?settings.rim:.1,warm=settings.light?settings.warm:.1;
    const sun=(cam.sunX-originX)*dir,t=s.t,lean=sun/sqrt(sun*sun+190000);
    const phase=age*123,slide=age*82;
    const left=-min(X-1,Math.ceil(span)),right=Math.ceil(cx+outer+3);
    const neck=cx-w;
    for(let x=left-1;x<=right;x++){
      back[X+x]=profile(f,x);
      if(x>left-1)slope[X+x]=back[X+x]-back[X+x-1];
    }
    rgba.fill(0);
    const maxY=min(H-Y-1,Math.ceil(h+27));
    const tipX=cos(theta),tipY=sin(theta),ry=cy+rise,rs=cy-inner;
    const invW=1/w,invOuter=1/outer,invH=1/max(32,h),invSpan=1/span;
    const root=min(inner,w)*.47,outRoot=min(ry,outer)*.48;
    const runout=36+2.21*w;
    // Scan the two walls separately. A column may contain water, open
    // air below the overhang and a second patch of water in the trough.
    for(let y=-Math.ceil(rise)-4;y<=maxY;y++){
      const a=(y-cy)/(h-cy),b=(cy-y)/inner,arch=(cy-y)/ry;
      const insideHole=y>=rs&&y<cy;
      const deep=sqrt(max(0,1-a*a));
      const face=y<rs?cx:y<cy?cx-w*sqrt(max(0,1-b*b)):
        neck+runout*(1-deep)+impact*max(0,a)*63;
      const ay=sat(a);
      const roll=sqrt(max(0,1-arch*arch)),rimX=outer*roll;
      const baseH=(y-h);
      let lo,hi;
      if(y<cy){
        lo=cx+(insideHole?w*sqrt(max(0,1-b*b)):0);
        hi=cx+rimX;
      }else{
        const q=a/.86;
        lo=cx+(w+5*q)*curlFactor(q);
        hi=q<=drop+.27?cx+outer*curlFactor(q):0;
      }
      const rear=left+max(0,floor((-left)*(.75-min(1,max(0,y/h+0.42)))));
      const end=min(W-X-1,Math.ceil(max(face,hi)+4));
      const z=sin((y+age*97)*.047),accel=(y-cy)*(y-cy)*invH;
      const chop=sin(y*.17-age*16)+.57*sin(y*.071-age*9+.5*z);
      const hollow=1-b*b,skyArc=1-arch*arch,limit=(cy-y)*tipY+drop*(h-cy)*.86;
      const spread=ease((a-.33)/.73);
      for(let x=rear;x<=end;x++){
        const k=x+X,cap=x>cx?-rise:back[k],delta=y-cap;
        if(delta<-8&&x<=cx)continue;
        const arc=x>face&&x>=cx&&hi>lo;
        if(!arc&&x>face+3)continue;
        if(arc&&(x<lo-4||x>hi+4))continue;
        // Follow the curl instead of scrolling straight across its face.
        const under=sat((x+122)/185);
        const advect=under*accel*(.86+under*.55);
        const qx=x-advect+5*z,by=y-.29*cap;
        const k0=idx(qx*.67+.22*y-phase,by*.81+slide);
        const k1=idx(qx*.39-y*.4+age*32,by*1.47+.2*qx+phase*.42);
        const n=normal[k0]+normal[k1]*.39,v=normal[k1+1]*.66+normal[k0+1]*.76;
        const waterline=delta+v*3.1+n*1.1;
        const ax=(x-cx)*invW,ox=(x-cx)*invOuter;
        const interior=(ax*ax-hollow)*root;
        const exterior=(skyArc-ox*ox)*outRoot;
        // The face and the pouring lip share a continuous normal field
        // across the top. Let small ripples break up the inner silhouette.
        const fromWall=arc?(y<cy?interior:x-lo):
          (y<cy?interior:face-x);
        const crest=arc?min(hi-x,y<cy?exterior:hi-x):waterline;
        const edge=min(crest,fromWall+(n+chop)*2.07);
        const taper=sat((face-x+9*n+7*v)*.014);
        const tips=arc?sat((limit-(x-cx)*tipX+13+6*n+9*v)*.064):1;
        const edgeAlpha=sat(.56+edge*.48)*sat((span+x)*.012)*
          sat((23-baseH+v*11+n*5)*.026)*(1-spread*(1-taper)*(arc?0:1))*tips;
        if(edgeAlpha<=0)continue;
        const curl=arc?1:sat(1.08-fromWall*.011)*sat((h+4-y)*invH*2.5);
        const rollMix=sat((ax+.82)*1.25)*sat(1-a*4);
        const flat=arc?sat((hi-x)/max(1,hi-lo)):sat(delta/max(22,h-cap));
        const u=flat+rollMix*(sat(exterior/max(1,interior+exterior))-flat);
        const bevel=1-sat((edge+1)/27);
        const side=arc?(.5-u)*1.64:under*(.43-.79*ay)+(x>cx?0:slope[k]*.47);
        const nx=side*(1-rollMix)+ox*(1.4-2*u)*rollMix+.082*n+.056*v;
        const ny=(.51-u)*(1+rollMix*arch)+.13*v;
        // The bent view displaces the opposite shore much further near
        // the rolled lip. A small separation at grazing angles catches
        // a warm/cool fringe. Deep water absorbs more of that view.
        const offset=.4+.49*curl+.15*bevel+.12*n;
        const sx=screenX+dir*(x+(nx*127+n*4+v*3)*offset);
        const sy=screenY+y-(129+73*curl+22*bevel+ny*117+10*n+7*v)*(.66+.32*(1-u));
        const address=4*((min(edgeX,max(8,sx))>>1)+stride*(min(edgeY,max(1,sy))>>1));
        const split=dir*4*((1+curl+.5*bevel)|0);
        const intensity=sat(.59+.14*n+.08*v);
        const depth=sat((span+x)*invSpan*1.61);
        const pigmentU=abs((((qx*1.39+slide*.55+v*11+5248)|0)&1023)-511);
        const pigmentV=min(127,max(0,16+u*94+v*14+n*6))|0;
        const p=4*(min(511,pigmentU)+512*pigmentV);
        const sunspot=max(0,1-abs(nx*.84+ny*.28-.66*lean)*2.7);
        const lightNet=normal[k0+2]*sat(.36+v*.64)+normal[k1+2]*sat(.4+n*.65);
        const filament=lightNet*lightNet*light*1.35;
        const square=sunspot*sunspot;
        const glow=light*(square*square*square*(.24+bevel*.78)+.46*bevel)*(.61+.38*intensity);
        const clear=sat((.34+.41*curl+.08*bevel+.034*n)*(1-.5*ay));
        const pigmentWeight=(.41-.28*curl)*(.58+.42*depth);
        const blue=sat(.59+.23*v+.14*n+.15*z);
        const tint=sat(.24+.61*curl+.21*sunspot+.13*v);
        const saline=sat(1-crest/16+.36*v+.16*n);
        const air=sat((saline*.66+impact*under*sat(.53+.42*v+.33*n)*.78)*(.6+.39*intensity));
        const o=4*((y+Y)*W+k);
        const liquid=1-air;
        rgba[o]=(src[address+split]*clear+pigment[p]*pigmentWeight+1+7*tint+16*blue-
          18*depth+filament*118+glow*(98+118*warm))*liquid+air*244;
        rgba[o+1]=(src[address+1]*clear+pigment[p+1]*pigmentWeight+14+47*tint+26*blue+
          filament*132+glow*135)*liquid+air*250;
        rgba[o+2]=(src[address+2-split]*clear+pigment[p+2]*pigmentWeight+62+23*blue-
          9*tint+filament*88+glow*(120-warm*60))*liquid+air*255;
        rgba[o+3]=255*edgeAlpha;
      }
    }
    surface.putImageData(pixels,0,0);
    c.drawImage(surface.canvas,-X,-Y);
  }

  function lip(f,u){
    const inner=(f.w+5*f.drop)*curlFactor(f.drop)*sin(f.theta);
    return {x:f.lipX+(f.cx+inner-f.lipX)*u,
      y:f.lipY+(f.cy+f.rise-f.inner)*cos(f.theta)*u};
  }
  function whitewater(f){
    const {age,span,cx,cy,turn,drop,energy,h,theta,outer,impact}=f;
    // Independent trains shear past each other along the back and rim.
    for(let layer=0;layer<2;layer++){
      const count=layer?52:31;
      for(let i=0;i<count;i++){
        const a=frac((i+sin(i*31.2)*.24)/count+age*(layer?.39:.25));
        const x=a*(span+cx)-span;
        const y=profile(f,x);
        const q=sin(i*3.76+9*age)*.44+.56;
        const r=Math.atan(slope[X+(x|0)])+.19*sin(i+age*7);
        const v=layer?1:.53;
        const size=(layer?27:58)*(1+q*.66);
        const pressure=ease((a-.67)*3);
        dab(i+layer,x,y+(layer?2:8)+5*sin(i*5.19+age*9),size,(layer?18:30)*(q*.61+.56),r,
          (.5+.44*q)*v*ease(a*4)*(.77+.23*pressure));
      }
    }
    const arcLength=theta*outer;
    for(let i=0;i<25;i++){
      const u=frac(i*.6343+f.age*.99),a=u*theta;
      const at=crown(f,u),q=sin(5*i+11*age);
      const wavelet=3.9*q;
      const r=Math.atan2((cy+f.rise)*sin(a),outer*cos(a));
      dab(i,at.x+wavelet*sin(a),at.y-wavelet*cos(a)+2,36+10*q,21+6*q,r+.08*q,
        sat((arcLength+2)/96)*(.57+.33*q));
    }
    for(let i=0;i<16;i++){
      const u=frac(i*.617+age*1.57),at=spout(f,u);
      dab(i,at.x-5+4*sin(i*3.3+age*13),at.y,29,17+8*u,1.48+u*.7,
        sat(drop*1.6)*(.65+.34*cos(i*5)));
    }
    const curl=ease((age-.07)/.44);
    // A row of short, aerated streams overtakes the glassy sheet.
    const forward=cos(theta)-drop*.83,down=sin(theta)*(1-impact);
    for(let i=0;i<27;i++){
      const u=frac(i*.618),at=lip(f,u),q=sin(i*2.83+age*14);
      const length=5+(10+11*drop)*(.57+.43*q);
      const angle=theta+.65*drop+.47*sin(i*7+age*8);
      const x=at.x+(length-8)*forward+q*5,y=at.y+(length-7)*down;
      const wet=ease((h+3-y)/34);
      dab(i,x,y,24+length,16+(1+q)*9,angle,wet*(.29+.59*curl)*(.8+.19*q));
      if(i%2===0)dab(i+2,x+forward*length*.65,y+down*length*.59,15+.63*length,7+4*q,angle,.62*curl*wet);
    }
    // White water wells up on impact and fills the hollow from below.
    if(impact>0)for(let i=0;i<45;i++){
      const u=frac(i*.6381),v=sin(i*4.867+age*19);
      const q=sin(u*PI),x=f.lipX-97+u*183-28*impact;
      const y=h-(.25+.56*q)*impact*h*(.71+.29*v)-7;
      dab(i,x,y,39+26*q+23*v,26+16*q+7*v,.64*v,impact*(.39+.54*q));
    }
    // Runoff flowing into the barrel, then a fan of breaking surf.
    for(let i=0;i<34;i++){
      const u=frac(i*.613+age*.58),q=sin(i*41.7+7*age);
      const b=u*1.54-.49;
      const x=f.lipX*b+q*16, y=h-8-(21+12*q)*sin(u*PI)*impact;
      dab(i+3,x,y+sin(5*i+age*20)*7,65+31*q,(16+6*q)*(1+impact*.85),.1*q,
        (.23+.62*impact)*sin(u*PI));
    }
    if(settings.light){
      c.save();c.globalCompositeOperation='screen';
      pool(c,f.lipX-12,f.lipY,59,45,'#ffcd81',.42*settings.warm*energy);
      pool(c,cx-6,cy+4,86,68,'#66fff5',.36*settings.rim*turn*energy);
      for(let i=0;i<13;i++){
        const a=frac(i*.619+age*.37),x=-(1-a)*span+cx;
        const q=sin(i*4.1+age*9)**8;
        twinkle(c,x,profile(f,x)+6*sin(19*i+age*14),6+q*11,age*.6+i,'#fff1bb',q*a*.86);
      }
      c.restore();
    }
  }
  function launch(r,f,x,y){
    const {dir}=r;
    const age=s.t-r.born;
    if(age<=.01)return;
    const dt=min(.045,s.t-r.last);
    if(dt<1/90)return;
    r.last=s.t;
    const hit=f.impact;
    const seq=Math.round(age*90);
    const burst=f.drop>.84&&!r.broken;
    if(burst){
      r.broken=true;onBreak?.();
      trail.push({x:x+dir*f.lipX,y:L.water+8,t:s.t,dir,impact:true});
    }
    const n=burst?72:Math.ceil(dt*(310+128*hit));
    for(let i=0;i<n;i++){
      const seed=(i+seq*127)*2.399963;
      const a=frac(sin(seed*4.7)*5739),b=frac(sin(seed*8.9)*8391),z=frac(sin(seed*1.73)*2673);
      const boots=i%4===0&&!burst;
      const plume=i%4===1&&!burst;
      const at=lip(f,b);
      const speed=abs(s.vx);
      const px=boots?1-32*b:plume?f.cx-34+63*b:at.x+(burst?86:14)*(a-.5);
      const py=boots?-1+5*b:plume?profile(f,px):at.y+10*a-4;
      const vx=boots?152-b*372:plume?speed*(.32+.52*b):burst?(a-.36)*994:
        speed+65+284*a-224*f.drop;
      const vy=boots?-37-z*163:plume?-69-224*z:burst?-150-419*b:
        41-238*z+f.drop*229;
      const size=.85+2.92*(z*z)+(burst?1.77:0);
      const life=.185+.24*a+(burst?.17:0);
      spray.push({x:x+px*dir,y:y+py,t:s.t,vx:vx*dir,vy,size,life,seed,burst,plume});
    }
    if(!r.ended&&s.t-(trail.at(-1)?.t??-2)>.029){
      trail.push({x:x-dir*(61+31*sin(age*8)),y:L.water+12+9*cos(10*age),t:s.t,dir});
    }
  }
  function drawWake(){
    for(let i=trail.length-1;i>=0;i--){
      const w=trail[i],dt=s.t-w.t,f=dt/.83;
      if(f>=1){trail.splice(i,1);continue}
      const a=(1-f)**1.7;
      if(w.impact){
        for(let j=0;j<24;j++){
          const spread=sin(j*2.4)*(.28+.72*f),churn=sin(13*j+dt*18);
          const dx=spread*184+w.dir*dt*66;
          dab(j,w.x+dx,w.y+5*churn+f*27,70+f*49+19*churn,25-13*f,.09*churn,.86*a);
        }
        continue;
      }
      dab((w.t*48|0),w.x-w.dir*72*dt,w.y+11*sin(dt*10+w.x)+f*26,
        93+155*f,33-18*f,.05*sin(w.x),.72*a);
      dab((w.t*25|0),w.x+w.dir*22*dt,w.y-13-f*29,108+103*f,32-24*f,.045*cos(w.x),.42*a);
    }
  }
  function sprayOver(){
    for(let i=spray.length-1;i>=0;i--){
      const d=spray[i],t=s.t-d.t,u=t/d.life;
      if(u>=1){spray.splice(i,1);continue}
      const x=d.x+d.vx*t*(1-.21*u),y=d.y+d.vy*t+674*t*t;
      const alpha=sat((1-u)*2.4)*sat((L.water+46-y)/24);
      if(alpha<=0)continue;
      const size=d.size*(1-.43*u);
      c.save();c.globalAlpha=.94*alpha;
      c.translate(x,y);c.rotate(Math.atan2(d.vy+1348*t,d.vx*(1-.42*u)));
      const length=size*(1.04+abs(d.vy+1348*t)*.0029);
      c.drawImage(dropArt.canvas,-length,-size*.85,2*length,size*1.7);
      if(d.burst&&d.size>3.39||d.plume&&d.size>3.24)
        dab((d.seed|0),0,0,53-34*u,31-22*u,.29*sin(d.seed),.85*(1-u));
      if(d.size>3.15&&settings.light){
        const q=max(0,sin(20*t+d.seed))**6;
        twinkle(c,0,0,3+9*q,d.seed+3*t,'#fff2c2',q*.87);
      }
      c.restore();
    }
  }
  function drawSection(cam,r,cutback){
    const t=s.t,elapsed=r.ended===null?0:t-r.ended;
    const dt=cutback?elapsed*1.7:elapsed;
    if(dt>=.51)return false;
    const x=r.x+r.dir*57*(1-exp(-dt*6)),y=r.y+(L.water-r.y)*ease(dt/.43);
    const f=breakerSection(t-r.born,L.water-y,dt/.42);
    c.save();c.translate(x,y);c.scale(r.dir,1);
    c.globalAlpha=ease((t-r.born+.023)/.089)*(1-ease((dt-.06)/.45));
    refract(f,x,r.dir,cam);
    whitewater(f);
    c.restore();
    if(dt<.08&&!cutback)launch(r,f,x,y);
    return true;
  }
  function draw(cam){
    if(s.t<previous)clear();
    if(s.surf){
      if(!ride||ride.ended!==null)start();
      else if(s.vx*ride.dir<-36)start(-ride.dir);
      ride.x=s.x;ride.y=s.y;
    }else if(ride&&ride.ended===null)ride.ended=s.t;
    if(ride||remnant)environment=snapshot(s.t,previous<0||previous===s.t);
    previous=s.t;
    drawWake();
    if(remnant&&!drawSection(cam,remnant,true))remnant=null;
    if(ride&&!drawSection(cam,ride,false))ride=null;
  }
  return {draw,sprayOver,clear,start};
}

;
// A single standing breaker. The back is the skate collision curve. The
// same shell also describes the hollow, the overturning lip and the pool
// at the bottom. Positive distances are inside the water.
function frostProfile(world){
  const {layout:L,ramp,slope}=world;
  const {min,max,abs,sqrt,atan2,sin,cos}=Math;
  const sat=v=>min(1,max(0,v)),ease=v=>(v=sat(v),v*v*(3-2*v));
  const extension=28,grade=Math.tan(slope(L.lip));
  const cx=L.lip+extension,cy=L.water-130;
  const top=ramp(L.lip)+extension*grade*.5;
  const outer=cy-top,inner=outer-52,arc=2.21;
  const length=L.lip-L.west;
  function ridge(x){
    if(x<L.west)return L.bank+.00286*(x-L.west)**2;
    if(x<=L.lip)return ramp(x);
    const u=min(1,(x-L.lip)/extension);
    return top-extension*grade*.5*(1-u)**2;
  }
  // The crest throws water forward. The falling sheet folds back
  // toward the channel, held at the instant before it closes.
  function throwAt(y){
    return .34*max(0,y-top)-69*ease((y-cy+35)/141);
  }
  function onLip(a){
    const r=outer-29*ease((a-1.14)/1.04),y=cy-cos(a)*r;
    return {x:cx+sin(a)*r+throwAt(y),y};
  }
  function sample(x,y){
    const offset=throwAt(y),dx=x-cx-offset,dy=y-cy,r=sqrt(dx*dx+dy*dy);
    const a=atan2(dx,-dy);
    const run=sat(dy/(L.water-cy+15));
    const apron= -dx-inner+152*(1-sqrt(1-run*run));
    let edge,skin=y-ridge(x),path=x-L.west;
    if(dx<=0){
      edge=min(skin,dy>0?apron:r-inner);
    }else{
      const taper=ease((a-1.14)/1.04);
      const out=outer-29*taper,inside=inner-11*taper;
      const end=(arc-a)*85-((r-(out+inside)*.5)**2)*.026;
      const wall=min(out-r,r-inside,end);
      if(dy>0&&apron>wall){
        edge=apron;
      }else{
        edge=wall;skin=out-r;
        path=cx-L.west+a*(outer-16)+offset*(1-ease(a));
      }
    }
    const along=L.strike+abs(path-L.strike);
    // The front runs along the polished surface first. The deeper
    // branches and the underside of the lip follow a moment later.
    const onset=along+.63*max(0,skin-3);
    return {edge,skin,path,onset,angle:a,r};
  }
  return {cx,cy,outer,inner,arc,length,ridge,onLip,sample};
}
if(typeof module!=='undefined')module.exports=frostProfile;

function makeFrostWave(c,art,optics,world,settings){
  const {s,layout:L,ramp,slope}=world;
  const {normal,idx,pigment,dropArt,dab,snapshot,stride,edgeX,edgeY}=optics;
  const {min,max,abs,sin,cos,PI,sqrt,floor,ceil,exp}=Math;
  const sat=n=>min(1,max(0,n)),ease=n=>(n=sat(n),n*n*(3-2*n));
  const frac=n=>n-floor(n);
  const shape=frostProfile(world),{cx,cy,outer,inner,arc,length,ridge,onLip}=shape;
  const x0=L.west-214,y0=floor(cy-outer)-26,W=ceil(cx+outer+49)-x0,H=L.water+55-y0;
  const body=canvas2d(W,H),image=body.createImageData(W,H),pixel=image.data;
  // Only shade texels along the breaker, including a narrow margin for
  // the undulating surface. Everything that is fixed in the ice is baked
  // once, independently of which sky or camera angle is seen through it.
  const N=W*H,field=()=>new Float32Array(N);
  const points=new Uint32Array(N),edge=field(),depth=field(),u=field(),arrival=field();
  const nx=field(),ny=field(),prismX=field(),prismY=field(),shine=field(),grain=field();
  const fade=new Uint8Array(N),clear=new Uint8Array(N);
  let count=0;
  // Use the entire painted underside, at a fixed scale for every ledge.
  // Different spans take different windows into this shared crystal field.
  const plateW=816,plateH=134;
  const plate=canvas2d(plateW,plateH,{willReadFrequently:true});
  plate.imageSmoothingQuality='high';
  plate.drawImage(art['winter.png'],44,746,1448,238,0,0,plateW,plateH);
  const enamel=plate.getImageData(0,0,plateW,plateH).data;
  const plane=()=>new Float32Array(plateW*plateH);
  const ledgeX=plane(),ledgeY=plane(),ledgeShine=plane(),ledgeGrain=plane(),transmission=plane();

  // Sparse dendrites nucleate ahead of the main front. A single mask
  // controls when each branch turns and how much light remains in it.
  function inclusions(){
    const g=canvas2d(W,H,{willReadFrequently:true});
    g.translate(-x0,-y0);
    let index=0;
    const random=()=>frac(sin(++index*731.27)*14124.39);
    function fern(x,y,a,size,n){
      const steps=3+n*2,len=size/steps;
      g.strokeStyle='rgba(255,255,255,'+(.2+.14*n)+')';
      g.lineWidth=.49+.32*n;
      g.beginPath();g.moveTo(x,y);
      for(let i=1;i<=steps;i++){
        const w=a+.12*(random()-.5);
        x+=len*cos(w);y+=len*sin(w);
        g.lineTo(x,y);
      }
      g.stroke();
      if(!n)return;
      for(let i=1;i<steps;i++){
        const xx=x-(steps-i)*len*cos(a),yy=y-(steps-i)*len*sin(a);
        const spread=size*(.46-.3*i/steps);
        for(const side of [-1,1])if(random()>.24){
          fern(xx,yy,a+side*(.87+.22*random()),spread*(.35+.74*random()),n-1);
        }
      }
    }
    for(let j=0;j<27;j++){
      const x=L.west-103+random()*(length+99);
      const y=ridge(x)+8+random()*101;
      fern(x,y,slope(max(x,L.west))+(random()-.5)*1.5,46+random()*72,2);
    }
    for(let j=0;j<245;j++){
      const x=L.west-60+random()*(length+140),y=ridge(x)+random()*180;
      const r=.55+2.08*random()**5;
      g.strokeStyle='#ecffff8e';g.lineWidth=.74;
      g.beginPath();g.ellipse(x,y,r,r*1.42,.51,.25,PI*1.53);g.stroke();
    }
    return g.getImageData(0,0,W,H).data;
  }
  // Drops hang from the first underside they meet, including the
  // inside of the barrel. They grow into tapered prisms as it sets.
  const pendants=[];
  for(const [dx,h,w] of [[-18,25,5],[-9,43,8],[0,14,4],[12,21,4],[21,9,3],
    [45,15,4],[50,28,6],[64,20,4],[70,38,7],[78,51,9],[88,29,6],[97,18,5],[104,10,4]]){
    const x=cx+dx;
    let y=cy+68;
    while(y>cy-78&&shape.sample(x,y).edge<0)y--;
    pendants.push({x,y:y-5,h,w,arrive:shape.sample(x,y).onset});
  }

  function bake(){
    const veins=inclusions();
    const stone=canvas2d(1280,116,{willReadFrequently:true});
    stone.drawImage(art['winter.png'],128,746,1280,116,0,0,1280,116);
    const mineral=stone.getImageData(0,0,1280,116).data;
    // Slender growth planes follow the current. Neighbouring crystals
    // refract the same shore at different angles, especially at seams.
    const seed=new Float32Array(1024);
    for(let i=0;i<seed.length;i++)seed[i]=frac(2316.47*sin(i*1.718+8.4));
    // Interpolate the low-frequency normals before bending the rays.
    // A nearest-neighbour lookup here leaves steps in reflected arches.
    function smooth(x,y,ch){
      const a=x%1,b=y%1;
      return (normal[idx(x,y)+ch]*(1-a)+normal[idx(x+1,y)+ch]*a)*(1-b)
        +(normal[idx(x,y+1)+ch]*(1-a)+normal[idx(x+1,y+1)+ch]*a)*b;
    }
    // The cut of the facets is shared by frozen waves, puddles and mist.
    // Their normals stay attached to the ice as the camera travels.
    function facet(x,y,path,h){
      const tap=idx(x*.79,y*.87);
      const ripple=normal[tap],bend=smooth(x*.24,y*.29,0),swirl=smooth(x*.24,y*.29,1);
      const along=path+sin(h*.035)*6+3*swirl;
      const iceU=(along+.44*h+5*bend+ripple*.8)*.015;
      const iceV=(h-.26*along+4*swirl+.7*normal[tap+1])*.010;
      const ii=floor(iceU),jj=floor(iceV);
      let near=10,next=10,gx=0,gy=0,key=0;
      for(let l=jj-1;l<=jj+1;l++)for(let m=ii-1;m<=ii+1;m++){
        const id=(m*139+l*311)&1023;
        const dx=iceU-m-.12-.76*seed[id],dy=iceV-l-.12-.76*seed[(id+33)&1023];
        const dd=dx*dx+dy*dy;
        if(dd<near){next=near;near=dd;gx=dx;gy=dy;key=id}
        else if(dd<next)next=dd;
      }
      const fissure=sat(1-(sqrt(next)-sqrt(near))*36);
      const cu=abs(((along*1.41+h*.5+15*swirl+4*ripple+5230)|0)%2560-1280);
      const cv=abs(((h*.98+15*bend+300)|0)%212-106);
      const p=4*(min(1279,cu)+cv*1280),mix=mineral[p+3]/255;
      const frost=(mineral[p]*.65+mineral[p+1]*.35)/255;
      const detail=(frost-.47)*mix;
      const light=seed[(key+235)&1023]-.5,tilt=seed[(key+154)&1023]-.5;
      const faceX=-gx*.12+light*.63+.006*ripple+.057*bend;
      const faceY=-gy*.12+tilt*.69+.069*swirl+.008*normal[tap+1];
      return {tap,ripple,bend,swirl,detail,light,faceX,faceY,fissure};
    }
    for(let j=0;j<H;j++)for(let k=0;k<W;k++){
      const x=x0+k,y=y0+j;
      const f=shape.sample(x,y),h=f.skin,d=f.edge;
      if(d< -21)continue;
      const {tap,ripple,bend,swirl,detail,light,faceX,faceY,fissure}=facet(x,y,f.path,h);
      const a=sat((x-L.west)/length),wrap=ease((x-cx+113)/116)*sat((L.water-y)/75);
      const bevel=sat(1-d/29),band=sat(1-h/36),r=max(1,f.r);
      const curve=wrap*(1-(f.r-inner)/(outer-inner));
      const throat=ease((x-cx+185)/141)*ease((y-cy+42)/128);
      const side=(x-cx)/r,up=(y-cy)/r;
      const tx=.43*a+.084*bend+.29*throat+wrap*(curve-.6)*side*1.6;
      const ty=.12*swirl-.56+.009*min(129,h)+wrap*(curve-.5)*up*1.66;
      const i=count++;
      points[i]=j*W+k;
      edge[i]=d;depth[i]=h;u[i]=f.path;
      // Deep water freezes a little later. Keep the leading line clean
      // right on the skating surface and fork it inside the wave.
      const vein=veins[(j*W+k)*4+3]/255;
      arrival[i]=f.onset+sat(h/27)*(17*swirl+11*bend+6*ripple-13*fissure-71*vein);
      nx[i]=tx;ny[i]=ty;
      prismX[i]=tx*.71+faceX+.15*side*bevel;
      prismY[i]=ty*.61+faceY+.12*up*bevel;
      grain[i]=detail*.63+.17*fissure+.042*ripple+.064*light+.47*vein;
      shine[i]=sat(.07+detail*.53+.11*normal[tap+2]+fissure*.42+.64*bevel+.07*band+.42*vein);
      clear[i]=sat(.74+.04*bend-.13*light-.17*bevel-.096*wrap-.34*sat(h/177))*255;
      // Taper into the current, rather than a horizontal image edge.
      fade[i]=255*ease(k/134)*ease((L.water+35-y+8*swirl+6*ripple)/49)*
        (1-ease((y-cy-88)/50)*ease((x-cx+14)/90));
    }
    for(let h=0;h<plateH;h++)for(let x=0;x<plateW;x++){
      const i=x+h*plateW,k=i*4;
      if(enamel[k+3]<6)continue;
      const {faceX,faceY,bend,swirl,detail,fissure,ripple}=facet(x+L.west,h+L.bank,x,h);
      const light=(enamel[k]*.66+enamel[k+1]*.34)/255;
      const bevel=sat(1-h/21),deep=sat(h/92);
      const vein=veins[4*(x+floor(ridge(max(L.west,x0+x))-y0+h)*W)+3]/255;
      ledgeX[i]=faceX+.10*bend-.28*(light-.5);
      ledgeY[i]=faceY+.08*swirl-.38+.71*deep-.2*bevel;
      ledgeGrain[i]=(light-.54)*.69+detail*.22+.16*fissure+.32*vein+.036*ripple;
      ledgeShine[i]=sat(.10+.49*bevel+.33*fissure+.38*vein+.82*(light-.48));
      transmission[i]=sat(.69-.20*deep+.055*bend-.11*bevel);
    }
  }
  bake();

  // One optical model for all solid ice. The glass bends the actual
  // half-resolution scene, splitting the channels at the steeper facets.
  // Reuse the sample so the inner loop creates no garbage.
  function iceLens(cam,t,src,run,center){
    const {e:screenX,f:screenY,a:scaleX,d:scaleY}=c.getTransform();
    const sun=cam.sunX-center,tilt=sun/sqrt(sun*sun+540000);
    const rim=settings.light?settings.rim:.08,warm=settings.light?settings.warm:.1;
    // The view vector is relative to this lens, including on a reversed
    // wave or on a high platform at the far end of the level.
    const view=(center*scaleX+screenX-c.canvas.width*.5)*.00076*scaleX+tilt*.64;
    const wash=cos(t*1.41)*.082;
    const sunX=cam.sunX*scaleX+screenX,sunY=cam.sunY*scaleY+screenY;
    const rgb={r:0,g:0,b:0};
    return function light(x,sx,sy,h,gx,gy,relief,fresnel,through){
      const bend=1+.33*fresnel,split=4*min(3,(1+fresnel*1.63+.6*abs(gx))|0);
      const rx=sx+scaleX*(gx*179-view*(79+gx*31))*bend;
      const ry=sy-180+(gy*185-view*82*gx)*bend;
      const k=4*((min(edgeX,max(8,rx))>>1)+stride*(min(edgeY,max(1,ry))>>1));
      const du=(rx-sunX)/147,dv=(ry-sunY)/123;
      const sunbeam=sat(1-du*du-dv*dv);
      const amber=warm*sunbeam*sunbeam*(.42+.74*fresnel);
      const facing=sat(1-abs(gx*.87+gy*.38-view*.59-wash)*3.04);
      const facing2=facing*facing;
      const brilliance=facing2*facing2*facing2*facing*(.13+fresnel*.51)*rim;
      const sheer=sat(.56-gx*.49+.42*gy+relief*.8);
      const azure=sat(1-abs(h-19)/44);
      const top=sat(1-abs(h-1)/5.4);
      const lightBand=sat(1-abs(x-run-gy*46)/145)*sat(1-h/129);
      const white=top*.65+fresnel*.39+relief*.58+lightBand*(.05+fresnel*.34);
      rgb.r=src[k+split]*through*.87+white*157+sheer*35-18+brilliance*(138+135*warm)+amber*226;
      rgb.g=src[k+1]*through+white*135+sheer*41+40+azure*10+brilliance*154+amber*79;
      rgb.b=src[k+2-split]*through+white*116+90+sheer*40+azure*14+brilliance*(111-56*warm)-amber*26;
      return rgb;
    };
  }

  // A changing wave and a solid lens share one signed outline. The
  // liquid advects ripples over it. The ice locks its normals in world
  // space, so only parallax, reflections and moving light can change it.
  function shade(cam,t,front,src,run=s.skating?s.x:-2000,target=body){
    const {e:screenX,f:screenY,a:scaleX,d:scaleY}=c.getTransform();
    const sun=cam.sunX-cx,tilt=sun/sqrt(sun*sun+540000);
    const rim=settings.light?settings.rim:.08,warm=settings.light?settings.warm:.1;
    const age=t*121,drift=cos(t*2.63),light=iceLens(cam,t,src,run,cx);
    for(let i=0;i<count;i++){
      const pt=points[i],o=pt*4,x=x0+pt%W,y=y0+floor(pt/W);
      const sx=x*scaleX+screenX,sy=y*scaleY+screenY;
      if(sx< -64||sx>c.canvas.width+64)continue;
      const d=edge[i],p=u[i],h=depth[i];
      const dist=front-arrival[i];
      const frozen=ease((dist+19)/37);
      const flash=sat(1-abs(dist)/52);
      let red=0,green=0,blue=0,opacity=0;
      if(frozen<1){
        const a=idx(p*.6+h*.28-age,h*.86-p*.14+age*.31);
        const b=idx(p*.31-h*.52-age*.57,h*1.3+p*.14-age*.11);
        const v=normal[a]+.51*normal[b],n=normal[a+1]+.45*normal[b+1];
        const rough=d+3.1*v+2.3*n+drift*3;
        if(rough> -2){
          const gx=nx[i]+.17*v,gy=ny[i]+.24*n;
          const bendX=sx+scaleX*(gx*113+v*8);
          const bendY=sy-135-gy*102+n*13;
          const k=4*((min(edgeX,max(8,bendX))>>1)+stride*(min(edgeY,max(1,bendY))>>1));
          const side=sat(1-rough/45),loud=sat(1-rough/16+.24*v);
          const trans=.23+.27*side+.093*v;
          const flow=abs(((p*1.36+h*.19+12*v-age%1024+6144)|0)%1024-512);
          const ink=4*(min(511,flow)+512*(max(0,min(127,18+.48*h+17*n+7*v))|0));
          const caustic=normal[a+2]*sat(.37+.48*n)+normal[b+2]*sat(.33+.55*v);
          const sunny=sat(1-abs(gx*.82+gy*.34-tilt*.64)*3);
          const sun2=sunny*sunny;
          const glints=rim*(caustic*caustic*1.34+sun2*sun2*sun2*(.31+.64*side));
          const foam=sat(loud*(.69+.14*v+.12*n));
          const water=1-foam;
          red=water*(src[k+4]*trans+pigment[ink]*.47-22+glints*(101+warm*54))+foam*246;
          green=water*(src[k+1]*trans+pigment[ink+1]*.45+26+26*side+7*n+glints*152)+foam*253;
          blue=water*(src[k-2]*trans+pigment[ink+2]*.48+53+11*n+glints*118)+foam*255;
          opacity=sat((rough+1)*.53);
        }
      }
      if(frozen>0){
        const relief=grain[i];
        const {r,g,b}=light(x,sx,sy,h,prismX[i],prismY[i],relief,shine[i],clear[i]/254);
        red+=(r-red)*frozen;green+=(g-green)*frozen;blue+=(b-blue)*frozen;
        opacity+=(sat(.64+d*.72+relief*1.9)-opacity)*frozen;
      }
      const cold=flash*flash*(.56+.92*shine[i]);
      pixel[o]=red+144*cold;
      pixel[o+1]=green+182*cold;
      pixel[o+2]=blue+212*cold;
      pixel[o+3]=opacity*fade[i];
    }
    target.putImageData(image,0,0);
  }


  // Use the same little crystal at three scales for suspended droplets,
  // sprays of rime and the fine edge left by a skate.
  function makeShard(){
    const g=canvas2d(56,146),tile=g.createImageData(56,146),data=tile.data;
    for(let y=0;y<146;y++)for(let x=0;x<56;x++){
      const u=y/146,at=idx(x*2+y*.45,y);
      const z=normal[at],v=normal[at+1],a=normal[at+2];
      const width=(25+1.5*z)*(1-u)*(1+.4*u);
      const across=(x-28+2.5*sin(5*u)+z*.35)/width;
      const facet=across<-.25?.1:across<.31+.17*v?.79:.35;
      const rim=sat((abs(across)-.77)*5)+sat(1-abs(across+.23)*11)*.69;
      const k=4*(y*56+x),b=.26*z+v*.14+a*.2+facet*.73;
      data[k]=24+112*b+rim*157+u*72;
      data[k+1]=102+98*b+rim*114+u*58;
      data[k+2]=176+78*b+rim*105+u*42;
      data[k+3]=255*sat((1-abs(across))*width*.98)*ease((u+.03)/.24);
    }
    g.putImageData(tile,0,0);
    return g.canvas;
  }
  const shard=makeShard();
  function icicles(t,front){
    for(const {x,y,w,h,arrive} of pendants){
      const q=ease((front-arrive+3)/126);
      if(q<=0)continue;
      c.save();c.translate(x,y-1);
      c.rotate(.055*sin(x*7));
      c.drawImage(shard,-w-1,-3,2*w+2,(h+4)*q);
      const intensity=sin(x*1.47+t*2.8)**16;
      if(settings.light&&intensity>.04)
        twinkle(c,0,h*q-1,6+w*.61,t*.83,'#b4ffff',intensity*q);
      c.restore();
    }
  }

  function topAt(path){
    const x=L.west+path;
    if(x<=cx)return {x,y:ridge(x),a:slope(x)};
    const a=min(arc,(x-cx)/(outer-16));
    return {...onLip(a),a};
  }

  const endPath=cx-L.west+arc*(outer-16);
  function spray(t,front){
    // Foam follows the geometry around the lip and goes still in the
    // wake of the freezing front. Only the wash below it keeps moving.
    for(let i=0;i<44;i++){
      const u=frac(i*.618+t*.068),q=sin(PI*u),v=sin(i*1.477+t*5.7);
      const x=x0+u*(cx-x0+148)+23*cos(i*4.49+t*1.25);
      dab(i,x,L.water+14+v*13,(84+81*q)*(1+.29*v),18+10*v,.05*v,(.13+.12*v)*q);
    }
    if(front>endPath+270)return;
    for(let i=0;i<127;i++){
      const u=frac(i*.618+t*.164);
      const p=u*(endPath+124)-124;
      const q=ease((p-front+44)/72)*ease(u*4);
      if(q===0)continue;
      const {x,y,a}=topAt(p);
      const v=sin(i*1.936+t*7);
      const r=3.5+v*6;
      dab(i,x-r*sin(a),y+r*cos(a),48+16*v,24+13*v,a+.18*cos(7*i+t*12),q*(.71+.26*v));
    }
    for(let i=0;i<58;i++){
      const f=frac(i*1.353+t*1.56);
      const p=endPath-240+frac(i*.617)*265;
      const q=sin(f*PI)*ease((p-front+33)/86);
      if(q===0)continue;
      const {x,y,a}=topAt(p);
      const r=1+2.83*frac(i*.956);
      const px=x+f*69*cos(a)+f*19,py=y+30*f*sin(a)-q*(14+32*frac(i*.26));
      c.save();c.globalAlpha=q*.87;
      c.drawImage(dropArt.canvas,px-r,py-1.36*r,2*r,3*r);c.restore();
    }
    if(front<0)return;
    // Crystals push out in short fans, then shear away from the top.
    for(let i=0;i<207;i++){
      const p=frac(i*.61803)*(endPath-18)+22;
      const age=(front-p)/(213+74*sin(i*1.003));
      if(age<=0||age>=1)continue;
      const {x,y,a}=topAt(p);
      const v=frac(sin(i*3.31)*247),q=frac(cos(i*8.93)*177);
      const lift=age*(1-age)*(41+181*v);
      const size=sin(age*PI)*(.57+q*.69);
      const sx=x+sin(a)*lift+(19+q*117)*age;
      const sy=y-cos(a)*lift+22*age*age;
      c.save();c.translate(sx,sy);c.rotate(a+age*5+q*7);c.globalAlpha=min(1,size);
      if(i%4===0)c.drawImage(shard,-2*size,-6*size,4*size,12*size);
      else c.drawImage(dropArt.canvas,-2*size,-3*size,4*size,6*size);
      if(i%7===0)twinkle(c,0,0,12*size,t+q,'#ccffff',1);
      c.restore();
    }
    const {x,y}=topAt(max(L.strike,front));
    const flash=ease(front/L.strike)*(1-ease((front-endPath+8)/139));
    c.save();c.globalCompositeOperation='screen';
    pool(c,x,y,88,70,'#92fff8',.82*flash);
    twinkle(c,x,y,28,8*t,'#e4ffff',flash);
    c.restore();
  }


  // Reflect the live character rig about the local tangent. The clear
  // upper layer gradually loses the silhouette in the deeper facets.
  const mirror=canvas2d(280,98);
  const absorb=mirror.createLinearGradient(0,0,0,98);
  absorb.addColorStop(0,'#ffffffac');
  absorb.addColorStop(.34,'#ffffff89');
  absorb.addColorStop(.7,'#ffffff44');
  absorb.addColorStop(1,'#ffffff00');
  function reflect(pic,x,y){
    const p=s.foot?world.field.at(s.foot):null;
    const a=p?world.field.slope(p,x):slope(x);
    const visible=p?ease((world.field.radius(p)-abs(x-world.field.center(p))+9)/29):ease((x-L.west)/39)*ease((L.lip+14-x)/72);
    if(!visible)return;
    mirror.clearRect(0,0,280,98);
    mirror.save();mirror.translate(140,0);mirror.scale(1,-.59);mirror.rotate(-a);
    mirror.drawImage(pic,-180,-206);mirror.restore();
    mirror.save();mirror.globalCompositeOperation='source-atop';
    mirror.fillStyle='#27bffc52';mirror.fillRect(0,0,280,98);
    mirror.globalCompositeOperation='destination-in';
    mirror.fillStyle=absorb;mirror.fillRect(0,0,280,98);
    const tile=p&&shelves.get(p);
    if(tile){
      // The same alpha that shapes the icicles clips the reflection.
      mirror.translate(140,-2);mirror.rotate(-a);
      mirror.drawImage(tile.surface.canvas,p.x-x-tile.w/2,p.y-y);
    }
    mirror.restore();
    c.save();
    c.beginPath();
    if(p)c.rect(p.x-p.r,y-52,2*p.r,p.crest?109:152);
    else c.rect(L.west,ramp(L.lip),length,L.water-ramp(L.lip));
    c.clip();
    c.translate(x,y+2);c.rotate(a);
    c.globalAlpha=visible*.84;
    for(let i=0;i<98;i+=7){
      const distortion=sin(x*.026+i*.4)*i*.079;
      c.drawImage(mirror.canvas,0,i,280,7,distortion-140,i,280,7);
    }
    c.restore();
  }
  const skateMarks=[];
  function glints(t,front,run=s.skating?s.x:null,sign=s.face,sheet=null){
    const slab=sheet&&!sheet.crest;
    const top=slab?x=>world.field.top(sheet,x):ramp;
    const speed=abs(s.vx);
    if(run!==null&&speed>120&&(!skateMarks.length||t-skateMarks.at(-1).t>=.014)){
      skateMarks.push({x:run-sign*17,t,sign,sheet});
    }
    c.save();c.globalCompositeOperation='screen';
    for(let i=skateMarks.length-1;i>=0;i--){
      const q=skateMarks[i],elapsed=t-q.t;
      if(elapsed>.48){skateMarks.splice(i,1);continue}
      if(q.sheet!==sheet)continue;
      const amount=1-elapsed/.48,y=top(q.x);
      c.save();c.translate(q.x,y);c.rotate(slab?world.field.slope(sheet,q.x):slope(q.x));
      pool(c,0,3,49,3,'#a6fffc',.65*amount);
      pool(c,0,9,40,9,'#51cfff',.31*amount);
      c.restore();
      for(let j=0;j<3;j++){
        const seed=q.x*7.9+j*51;
        const px=q.x-(52+59*sin(seed))*elapsed*q.sign;
        const py=y-4-(159+109*cos(seed*1.79))*elapsed+635*elapsed*elapsed;
        if(py>top(px)+6)continue;
        const r=amount*(2.2+1.32*sin(seed*.39));
        c.globalAlpha=amount;
        c.drawImage(dropArt.canvas,px-r,py-r,2*r,2*r);
        if(j===1&&sin(seed)>.41)twinkle(c,px,py,12*amount,elapsed*7,'#ccffff',amount);
      }
    }
    c.globalAlpha=1;
    if(front>0&&settings.light)for(let j=0;j<37;j++){
      const path=frac(j*.618+sin(j*4.09)*.031)*endPath;
      const a=max(0,cos(t*(3+sin(j*3.2))+j*43))**15;
      if(a<.04||path>front)continue;
      const pos=topAt(path);
      const h=1+20*frac(j*.3891);
      twinkle(c,pos.x-h*sin(pos.a),pos.y+h*cos(pos.a),7+10*a+.27*h,t*.62+j,
        j%4?'#b6faff':'#fff0b4',.83*a);
    }
    c.restore();
  }
  function wash(t,source=body.canvas){
    // The wave casts its colour back onto the moving river.
    c.save();c.globalCompositeOperation='screen';
    for(let j=0;j<23;j++){
      const w=sin(t*4+j*.72)+sin(j*1.27-t*1.73);
      c.globalAlpha=.26*(1-j/23)**1.8;
      c.drawImage(source,0,L.water-y0-11-5*j,W,7,x0+15*w,L.water+15+3*j,W,3);
    }
    c.restore();
  }

  // Keep the relief still while the sky moves through it. The brushwork
  // stays at its natural scale, including on a short patch of frozen spray.
  const shelves=new WeakMap();
  const tips=new Uint8Array(plateW);
  for(let i=0;i<plateW*plateH;i++)if(enamel[i*4+3]>73)tips[i%plateW]=floor(i/plateW);
  function shelfTile(p){
    const w=2*ceil(p.r),h=plateH+8+ceil(w*(p.grade||0));
    const surface=canvas2d(w,h);
    // Retain both naturally tapered ends of the painting. Join the two
    // runs at a notch between icicles rather than slicing off a crystal.
    const skip=plateW-w,mid=w*(.32+.36*frac(.618*p.id+.043*p.x));
    let join=0,best=Infinity;
    for(let i=72;i<w-72;i++){
      const a=tips[i-1],b=tips[i+skip];
      const cost=max(a,b)+.96*abs(a-b)+.09*abs(i-mid);
      if(cost<best){best=cost;join=i}
    }
    // Meet along an oblique fracture. The very tip of the join stays at
    // the notch, and a narrow blend at its top softens the refracted sky.
    const seam=new Float32Array(plateH),drop=min(tips[join-1],tips[join+skip]);
    for(let h=0;h<plateH;h++)seam[h]=join+max(0,drop-h)*.58;
    return {surface,image:surface.createImageData(w,h),w,skip,seam,born:p.born,at:-1};
  }
  function shadeShelf(p,tile,cam,refresh){
    const {w,skip,seam,image,surface}=tile,pixels=image.data;
    const {e:tx,f:ty}=c.getTransform(),age=s.t-p.born;
    const run=s.foot===p.id&&s.skating?s.x:-2000;
    const light=iceLens(cam,s.t,snapshot(s.t,refresh),run,p.x);
    const radius=world.field.radius(p),center=world.field.center(p,radius);
    const strength=settings.light?settings.rim:0,warm=settings.warm;
    pixels.fill(0);
    const start=max(0,floor(w/2-p.x-tx)-3);
    const finish=min(w,ceil(w/2-p.x-tx)+c.canvas.width+3);
    for(let col=start;col<finish;col++){
      const dx=col+.5-w/2,margin=radius-abs(p.x+dx-center);
      if(margin<-.5)continue;
      const x=p.x+dx,y=world.field.top(p,x),row=floor(y-p.y);
      const side=Math.sign(dx),delta=cam.sunX-x;
      const lx=delta/(Math.hypot(delta,cam.sunY-y)||1);
      const end=sat(1-margin/112)*sat(lx*side);
      const sub=y-p.y-row;
      const reach=age-world.field.freezeDelay(p,dx);
      // A bevel closes either end. Under the waterline the tips are
      // absorbed slowly, while ice from a puddle meets the stone below.
      const water=p.base===L.water;
      const foot=p.base>p.y?p.base-y:Infinity;
      const bevel=14+margin*2.5+ease((age-.25)/.22)*plateH;
      const limit=min(plateH-1,ceil(bevel));
      let lastA=0,lastR=0,lastG=0,lastB=0;
      for(let h=0;h<=limit;h++){
        const seamDist=col-seam[h],i=col+(seamDist<0?0:skip)+h*plateW;
        const j=4*i,o=4*(col+(h+row)*w);
        const alpha=enamel[j+3],cut=bevel-h;
        if(alpha<6&&!lastA)continue;
        const facet=sat(1-cut/9),front=reach-h*.00145;
        const fog=1-(water?.91:1)*ease((h-foot+3)/(water?48:10));
        const a=alpha*sat(margin+.5)*sat(cut)*sat(1+front*25)*fog;
        if(a<1&&!lastA)continue;
        let nx=ledgeX[i],ny=ledgeY[i],etched=ledgeGrain[i],shine=ledgeShine[i];
        if(abs(seamDist)<9){
          const other=i+(seamDist<0?skip:-skip);
          const blend=.5*ease(1-abs(seamDist)/9)*enamel[4*other+3]/255;
          nx+=(ledgeX[other]-nx)*blend;ny+=(ledgeY[other]-ny)*blend;
          etched+=blend*(ledgeGrain[other]-etched+.13);
          shine+=blend*(ledgeShine[other]-shine+.4);
        }
        const ray=light(x,x+tx,y+h+ty,h,nx+facet*side*.34,ny,etched,shine+facet*.33,transmission[i]);
        const flash=140*sat(1-abs(front-.012)/.10)**2;
        const facing=sat(lx*nx*1.7-.47*ny);
        const glow=strength*sat(1-h/73)*(.28+.72*shine)*(end+facing*facing*.64);
        const r=ray.r*.82+enamel[j]*.18+flash+glow*(102+159*warm);
        const g=ray.g*.82+enamel[j+1]*.18+flash*1.25+glow*78;
        const b=min(255,ray.b*.82+enamel[j+2]*.18+flash*1.6)-glow*102*warm;
        // Fractional vertical coverage follows the same six-pixel round
        // crown as foot collision, without visible seams between columns.
        const opacity=a*(1-sub)+lastA*sub;
        const weight=lastA*sub/max(.001,opacity);
        pixels[o]=r+(lastR-r)*weight;
        pixels[o+1]=g+(lastG-g)*weight;
        pixels[o+2]=b+(lastB-b)*weight;
        pixels[o+3]=opacity;
        lastA=a;lastR=r;lastG=g;lastB=b;
      }
    }
    surface.putImageData(image,0,0);
    tile.at=s.t;tile.sx=tx;tile.sy=ty;tile.run=run;tile.place=settings.place;tile.lit=settings.light;
    tile.rim=settings.rim;tile.warm=settings.warm;tile.depth=settings.depth;
  }
  function ledge(cam,p){
    const t=s.t,age=t-p.born,r=world.field.radius(p);
    if(r<1)return;
    let tile=shelves.get(p);
    if(!tile||tile.born!==p.born){tile=shelfTile(p);shelves.set(p,tile)}
    // Keep the moving reflections, skate trail and sparks at display rate.
    // Refract the distant scenery only when the view changes appreciably.
    const view=c.getTransform();
    const change=tile.at>=0&&(tile.place!==settings.place||tile.lit!==settings.light||
      tile.rim!==settings.rim||tile.warm!==settings.warm||tile.depth!==settings.depth);
    const shift=abs(tile.sx-view.e)+abs(tile.sy-view.f);
    const run=s.foot===p.id&&s.skating?s.x:-2000;
    if(age<.63||tile.at<0||t<tile.at||change||shift>2||abs(tile.run-run)>8||t-tile.at>=.16)
      shadeShelf(p,tile,cam,change);
    c.save();
    const x=p.x-tile.w*.5,center=world.field.center(p,r);
    if(p.base===L.water){
      for(let j=0;j<10;j++){
        c.globalAlpha=.27*(1-j/10)**2;
        c.drawImage(tile.surface.canvas,0,32-3*j,tile.w,4,x+sin(t*4+j)*9,L.water+2+3*j,tile.w,3);
      }
      c.globalAlpha=1;
    }
    c.drawImage(tile.surface.canvas,x,p.y);
    c.globalCompositeOperation='screen';
    if(settings.light){
      const side=cam.sunX-p.x,ratio=side/(Math.hypot(side,cam.sunY-p.y)||1);
      const xx=center+r*ratio*.93,yy=world.field.top(p,xx);
      const exposed=settings.rim*ease(age/.34);
      pool(c,xx,yy,93,20,'#ffac48',.67*exposed);
      pool(c,xx,yy,51,5,'#fff7b5',.86*exposed);
    }
    const burst=1-ease((age-.30)/.28);
    if(burst>0)for(const side of [-1,1]){
      const xx=center+side*r,yy=world.field.top(p,xx);
      pool(c,xx,yy,70,55,'#adfaff',.7*burst);
      twinkle(c,xx,yy,24*burst,8*t,'#e4ffff',burst);
    }
    for(let j=0;j<p.r*.073;j++){
      const seed=j*2.4+p.id;
      const dx=p.r*(frac(.618*j+p.id*.33)*2-1);
      if(abs(p.x+dx-center)>r)continue;
      const xx=p.x+dx,yy=world.field.top(p,xx);
      const u=(age-world.field.freezeDelay(p,dx))/.32;
      if(u>=0&&u<1){
        const v=sin(PI*u),size=6*v;
        c.save();c.translate(xx+dx/p.r*u*23,yy-v*(16+22*frac(seed*.65)));
        c.rotate(seed+u*3);c.drawImage(shard,-size/2,-size,size,size*2);c.restore();
      }
      const sparkle=max(0,cos(t*(2.6+sin(seed))+j*43))**17;
      if(settings.light&&sparkle>.04)
        twinkle(c,xx,yy+4+11*sin(seed)**2,7+sparkle*12,t*.62+j,j%4?'#b6faff':'#fff0b4',.84*sparkle);
    }
    c.restore();
    glints(t,0,s.foot===p.id&&s.skating?s.x:null,s.face,p);
  }

  let last=-1,shaded=-1,restored=false;
  function reset(){
    last=shaded=-1;skateMarks.length=0;
    // A retry on an existing bridge must not replay the spray at its tip.
    restored=s.ice===1;
  }
  function draw(cam){
    const t=s.t,front=restored?Infinity:s.freeze<0?-Infinity:(t-s.freeze)*length*L.freezeRate;
    const refresh=last<0||t<=last;
    if(refresh||s.skating||(front>=0&&front<endPath+150)||t-shaded>=1/32){
      shade(cam,t,front,snapshot(t,refresh));
      shaded=t;
    }
    wash(t);
    c.drawImage(body.canvas,x0,y0);
    icicles(t,front);spray(t,front);
    glints(t,front);
    last=t;
  }
  // The refracting breaker has a local coordinate system. Translate and
  // mirror it to the water that was actually hit, including its sunlight.
  // Budget one expensive refraction pass per frame, even if the player
  // fills the water with breakers. Spray, silhouettes and physics continue
  // on every frame. Prefer the active freeze front or a wave being skated.
  const tiles=new WeakMap();
  function placed(cam,X,width){
    let next=null,priority=0;
    const visible=[];
    for(const p of world.field.patches){
      if(!p.crest||p.x+p.r<X-226||p.x-p.r>X+width+226)continue;
      visible.push(p);
      const last=tiles.get(p)?.time;
      const busy=p.type==='ice'&&(s.t-p.born<1.26||p.id===s.foot);
      const score=last==null?Infinity:(s.t-last)*(busy?60:p.type==='wave'?30:18);
      if(score>.96&&score>priority){priority=score;next=p}
    }
    for(const p of visible)drawPlaced(cam,p,p===next);
  }
  function drawPlaced(cam,p,update){
    const t=s.t,center=L.west+length/2;
    const sy=p.scale*(.1+.9*ease((t-p.raised)/.34)),sx=p.scale*p.dir;
    const front=p.type==='ice'?(t-p.born)*length*L.freezeRate:-Infinity;
    const viewX=x=>center+(x-p.x)/sx;
    const local={sunX:viewX(cam.sunX),sunY:L.water+(cam.sunY-p.base)/sy};
    const run=s.skating&&s.foot===p.id?viewX(s.x):null;
    c.save();c.translate(p.x,p.base);c.scale(sx,sy);c.translate(-center,-L.water);
    let tile=tiles.get(p);
    if(!tile){tile={g:canvas2d(W,H)};tiles.set(p,tile)}
    if(update||tile.time==null||tile.light!==settings.light||tile.place!==settings.place){
      shade(local,t,front,snapshot(t),run??-2000,tile.g);
      tile.time=t;tile.light=settings.light;tile.place=settings.place;
    }
    wash(t,tile.g.canvas);c.drawImage(tile.g.canvas,x0,y0);
    icicles(t,front);spray(t,front);
    glints(t,front,run,s.face*p.dir,p);
    c.restore();
  }
  return {draw,placed,ledge,reset,reflect};
}

;
// The same kettle can feed a pillar of steam or a road of condensed light.
// The leading edge in both the collision model and the art is world.span().
function makeSunBridge(c,art,world,settings){
  const {s,layout:L,sunlight,span}=world;
  const {abs,min,max,sin,cos,PI,floor,sqrt}=Math,tau=2*PI;
  const sat=x=>min(1,max(0,x)),fract=x=>x-floor(x),ease=v=>(v=sat(v),v*v*(3-2*v));
  const kettle=makeSurface(art['guardians.png'],'kettle',258);
  const copper=makeSunlight(kettle);
  const x=L.kettle,y=L.bank,range=L.east-L.west;
  let temp=-1,mode=null;
  const plume=canvas2d(192,192);
  // A soft-edged billow built from different sized eddies, with a thin lit
  // contour. Rotation and increasing radius make steam spread as it rises.
  const mist=plume.createImageData(192,192);
  for(let j=0;j<192;j++)for(let i=0;i<192;i++){
    const dx=(i-96)/96,dy=(j-96)/96;
    const d=sqrt(dx*dx+dy*dy),r=sat(1-d);
    const q=sin(dx*11+dy*4),z=cos(dy*10+dx*3+q)+.53*sin(dx*16-dy*3+q);
    const n=.21*z+.12*sin(dx*17+z*3-dy*8)+.08*cos(27*dy+q*3+z);
    const density=ease(1.21-1.57*d+n)*sat(5*r);
    const edge=1-sat(abs(density-.52)*2),k=(192*j+i)*4;
    const lit=sat(.52-dy+.31*dx+.42*n);
    mist.data[k]=151+89*lit+24*edge;mist.data[k+1]=193+54*lit+12*edge;
    mist.data[k+2]=247-7*lit+8*edge;mist.data[k+3]=234*density;
  }
  plume.putImageData(mist,0,0);
  // A single optical profile for Gold's beam, free-standing ledges and sun
  // bridge. Zero is the line her feet touch. Keep the saturated light separate
  // from its bloom so the sunset can glow through without bleaching the hues.
  const spectrum=[
    [-.10,'#ffd16900'],[-.042,'#ffdf8d91'],[-.008,'#fffff8ff'],[.021,'#fffbe5ff'],
    [.054,'#ffbd6bfb'],[.096,'#ff6685f5'],[.15,'#ff2458f2'],[.214,'#ff5c25ed'],
    [.29,'#ffa813f0'],[.355,'#fff535fa'],[.408,'#fff987f4'],[.496,'#83ff56db'],
    [.573,'#00fe91d8'],[.652,'#0dfbffeb'],[.722,'#05b5ffe4'],[.797,'#4146ffe0'],
    [.861,'#8413ffd7'],[.92,'#de42ffbd'],[.969,'#ffa9fa9a'],[.993,'#ffefffb9'],
    [1.03,'#ee7fff6e'],[1.12,'#8f54ff32'],[1.25,'#697aff00']
  ];
  const aura=[
    [-1.1,'#ff6c3100'],[-.58,'#ff882115'],[-.26,'#ffb02053'],[-.08,'#ffcd36b1'],
    [0,'#fff598fc'],[.52,'#ffa6829a'],[.96,'#a285ffe5'],[1.18,'#7e79ffa2'],
    [1.42,'#5aacff53'],[1.89,'#558bff14'],[2.26,'#616fff00']
  ];
  function paintProfile(stops){
    const g=canvas2d(1,1024),ink=g.createLinearGradient(0,0,0,1024);
    const low=stops[0][0],high=stops[stops.length-1][0];
    for(const [at,color] of stops)ink.addColorStop((at-low)/(high-low),color);
    g.fillStyle=ink;g.fillRect(0,0,1,1024);
    return {low,high,strip:new Uint32Array(g.getImageData(0,0,1,1024).data.buffer)};
  }
  const colors=paintProfile(spectrum),halo=paintProfile(aura);
  // Project a continuous gradient onto the curve once, at pixel centers.
  // Reuse the bitmap as the camera moves. No repeating tiles on the curve.
  function project({low,high,strip},w,height,top,depth,fade){
    const g=canvas2d(w,height),im=g.createImageData(w,height);
    const pixels=new Uint32Array(im.data.buffer);
    for(let i=0;i<w;i++){
      const u=(i+.5)/w,h=depth(u),y=top(u)+low*h,scale=1024/((high-low)*h),k=fade(u);
      const start=max(0,Math.ceil(y-.5)),end=min(height,Math.ceil(y+1024/scale-.5));
      for(let j=start;j<end;j++){
        const ix=i+j*w;
        pixels[ix]=strip[floor((j+.5-y)*scale)];
        if(k<1)im.data[ix*4+3]*=k;
      }
    }
    g.putImageData(im,0,0);
    return g.canvas;
  }
  const ribbons=new WeakMap();
  function bake(p){
    const left=p?p.x-p.r:L.west,length=p?2*p.r:range;
    const surface=u=>p?world.field.top(p,left+length*u):sunlight(left+length*u);
    // Tuck the colours into the edge of each bank. On smaller ledges the
    // lower edge follows the arc, with light dispersing at both tips.
    const depth=u=>{
      const taper=length*min(u,1-u);
      const peak=sin(PI*u);
      if(p?.link)return 12+min(25,length*.095)*peak;
      const height=p?46+5*peak:56+6*peak;
      return height*(1-(p?.76:.92)*Math.exp(-taper/(p?34:61)));
    };
    const high=p?.link?min(p.startY,p.endY)-p.rise:p?p.y:L.terrace-190;
    const low=p?.link?max(p.startY,p.endY):p?p.y+19:L.bank;
    const y=floor(high-76),w=Math.ceil(length),h=Math.ceil(low+146-y);
    const fade=u=>ease(min(u,1-u)*length/(p?.link?21:p?47:10));
    const skin=profile=>project(profile,w,h,u=>surface(u)-y,depth,fade);
    return {left,length,y,surface,depth,body:skin(colors),glow:skin(halo)};
  }
  // Build the long guided curve at load time, away from the first cast.
  ribbons.set(world,bake(null));
  // Mask only the advancing light while it grows. The stable ribbon can
  // then be composited directly, including every player-made platform.
  let growing;
  function reveal(image,left,y,length,lo,hi){
    if(lo<=0&&hi>=1){c.drawImage(image,left,y,length,image.height);return}
    const w=image.width,h=image.height;
    if(!growing||growing.canvas.width<w||growing.canvas.height<h)
      growing=canvas2d(max(w,growing?.canvas.width||0),max(h,growing?.canvas.height||0));
    const a=w*lo,b=w*hi,feather=min(68,(b-a)*.49);
    const mask=growing.createLinearGradient(a,0,b,0);
    mask.addColorStop(0,lo>0?'#0000':'#000');
    mask.addColorStop(feather/(b-a),'#000');
    mask.addColorStop(1-feather/(b-a),'#000');
    mask.addColorStop(1,hi<1?'#0000':'#000');
    growing.globalCompositeOperation='copy';growing.fillStyle=mask;
    growing.fillRect(0,0,w,h);
    growing.globalCompositeOperation='source-in';growing.drawImage(image,0,0);
    c.drawImage(growing.canvas,0,0,w,h,left,y,length,h);
  }
  function rainbow(p,start,end,cam){
    const key=p||world;
    if(!ribbons.has(key))ribbons.set(key,bake(p));
    const {left,length,y,surface,depth,body,glow}=ribbons.get(key);
    const t=s.t,seed=p?p.id*.478:0;
    const lo=sat((start-left)/length),hi=end>=left+length-.01?1:sat((end-left)/length);
    if(hi<=lo)return;
    c.save();
    c.globalCompositeOperation='screen';reveal(glow,left,y,length,lo,hi);
    c.globalCompositeOperation='source-over';reveal(body,left,y,length,lo,hi);
    c.globalCompositeOperation='screen';
    if(settings.light){
      // The coloured road emits its own light. Reflect the sun only in
      // the clear top edge, leaving the saturated bands underneath intact.
      const u=min(hi,max(lo,(cam.sunX-left)/length));
      const edge=left+u*length;
      const focus=ease((end-start)/128)*sat(1-abs(cam.sunX-edge)/680);
      pool(c,edge,surface(u),124,9,'#ffdd8d',focus*.76*settings.rim);
    }
    // A soft shaft of sunlight travels along the rim. Its cool echo moves
    // more slowly along the underside. The landing surface stays steady.
    for(let i=0;i<(p?.link?2:p?3:8);i++){
      const lower=i%2,u=fract(seed+i*.61803+t*(lower?-.056:.083)*(p?2:1));
      if(u<lo||u>hi)continue;
      const x=left+length*u,y=surface(u)+depth(u)*(lower?.96:.012);
      const a=ease(min(u-lo,hi-u)*length/94);
      const v=(surface(u+.012)-surface(u-.012))/(length*.024);
      c.save();c.translate(x,y);c.rotate(Math.atan(v));
      pool(c,0,0,149,41,lower?'#78f1ff':'#ffbf56',.62*a);
      // A little light glances across the colours like polished glass.
      if(!lower){
        c.save();c.translate(0,20);c.rotate(-.73+.14*cos(t+3.1*i));
        pool(c,0,0,72,32,'#fff3ad',.42*a);
        pool(c,0,0,51,6,'#fffded',.29*a);
        c.restore();
      }
      pool(c,0,0,105,5,'#fffbe3',.91*a);
      c.restore();
    }
    for(let i=0;i<(p?.link?7:p?14:42);i++){
      const phase=fract(seed+i*.5813+t*(.38+.09*cos(4*i)));
      const u=fract(seed+(.5+i)*.61803+t*(14+8*sin(2.54*i))/length);
      if(u<lo||u>hi)continue;
      const onRim=i%3===0,low=i%4===1;
      const x=left+length*u,h=surface(u)+(low?depth(u):0)-(onRim?0:phase*(low?-23:31));
      const a=ease(min(u-lo,hi-u)*length/26)*sin(PI*phase)**3;
      twinkle(c,x,h,(onRim?19:9)*sqrt(a),i*.67+t*.31,low?'#e1faff':'#fffad6',a);
    }
    // Light collects at the ends of the walkable surface.
    for(const u of [lo,hi]){
      if(p?.link&&(u===0||u===1))continue;
      const a=p?.65:.92,x=left+u*length,h=surface(u);
      pool(c,x,h+3,83,48,'#ffaf49',a);
      pool(c,x,h+1,52,12,'#fff276',a);
      twinkle(c,x,h,12+4*sin(2*t+u*5+seed),.14,'#fff6d5',.93);
    }
    c.restore();
  }
  function arch(X,cam){
    const d=span(),end=L.west+d*range;
    if(!d||L.west>X+1680||end<X-80)return;
    rainbow(null,L.west,end,cam);
    const t=s.t,age=t-s.bridgeAt;
    if(age<1.58){
      const a=1-ease((age-1.13)/.45),h=sunlight(end);
      c.save();c.globalCompositeOperation='screen';
      pool(c,end,h,149,101,'#ff9831',.83*a);pool(c,end,h+23,87,64,'#ffeb93',.98*a);
      twinkle(c,end,h,49,.8*t,'#ffffed',a);
      for(let i=0;i<16;i++){
        const q=fract(i*.852+t*1.34),x=max(L.west,end-214*q);
        twinkle(c,x,sunlight(x)+sin(i*3.79)*72*q,13*(1-q),i+t,hues[i%6],a*(1-q));
      }
      c.restore();
    }
  }
  // Shared between the guided kettle plume and every free cloud. Droplets
  // keep their phase on the way from neutral mist to refracted sunlight.
  const hues=['#ffbd54','#fc8274','#ffe565','#92f6d9','#9ecbff','#e2aeff'];
  function puff(px,py,size,angle,opacity,wide=1){
    if(opacity<.005||size<=0)return;
    c.save();c.translate(px,py);c.rotate(angle);c.globalAlpha=sat(opacity);
    c.drawImage(plume.canvas,-size*wide,-size,2*size*wide,2*size);
    c.restore();
  }
  function droplets(px,py,r,k,seed,shine){
    const t=s.t;
    c.save();c.globalCompositeOperation='screen';
    for(let i=0;i<51;i++){
      const a=seed+i*5.17,z=fract(t*(.33+.11*cos(a))+i*.382);
      const f=sin(z*PI),dx=(2*fract(i*.75487+seed)-1)*r;
      const x=px+dx+9*sin(t*1.34+a),y=py+cos(a*17.2)*25+48*(z-.6)+.00037*dx*dx;
      const alpha=f*k*(.72+.27*sin(10*t+a));
      const color=shine>.15?hues[i%6]:i%3?'#c2fdff':'#fff6cd';
      if((i%3)===0)twinkle(c,x,y,(3+f*(4+shine*6)),t*.51+i,color,alpha);
      else{
        c.fillStyle=color;c.globalAlpha=sat(alpha);c.beginPath();
        c.ellipse(x,y,1.9*f,2.6*f,.6*sin(a),0,tau);c.fill();
      }
    }
    c.restore();
  }
  // The same colours fan out from a sunlit droplet into the forming bridge.
  // The falloff at both ends is baked in so even a very short beam is soft.
  const cone=u=>8+63*u+7*sin(PI*u);
  const fan=project(colors,384,128,()=>64,cone,u=>ease(u*10)*ease((1-u)*4));
  function scatter(ax,ay,bx,by,d,alpha){
    const len=Math.hypot(bx-ax,by-ay),t=s.t;
    if(len<1||alpha<=0)return;
    c.save();c.translate(ax,ay);c.rotate(Math.atan2(by-ay,bx-ax));
    c.globalAlpha=sat(alpha*.84);
    if(bx<ax&&abs(bx-ax)>abs(by-ay))c.scale(1,-1);
    c.transform(1,-.5*d/len,0,1,0,0);
    c.drawImage(fan,0,-d,len,2*d);
    c.globalAlpha=1;
    for(let j=0;j<9;j++){
      const u=fract(t*.94+j*.61803),f=sin(u*PI),h=u*d*(.5+.44*sin(7.6*j));
      twinkle(c,u*len,h,2+6*f,j+t,hues[j%6],f*alpha);
    }
    c.restore();
  }
  function sunOnMist(cam,x,y,width,amount){
    if(!settings.light||width<=0||amount<=0)return;
    const dx=cam.sunX-x,dy=cam.sunY-y,dist=Math.hypot(dx,dy)||1;
    c.save();c.globalCompositeOperation='screen';
    pool(c,x+dx/dist*width*.59,y+dy/dist*29,width*.71,53,'#ffb65e',amount*settings.warm*.83);
    c.restore();
  }
  function kettleMist(power,cam){
    const t=s.t,lit=s.bridgeAt>=0,age=lit?t-s.bridgeAt:-1;
    const cooled=lit?ease(age/1.45):0;
    const grow=max(ease((t-s.heatAt)/.58),lit?ease((age+.23)/.23):0);
    const opacity=power*(1-.86*cooled),reach=428;
    const cx=L.west+19,cy=L.bank-156;
    const trail=u=>y-119-69*sin(PI*u*.94)+25*u+11*sin(u*9+t*1.12);
    c.save();
    for(let i=0;i<49;i++){
      const q=fract(.27*t+i*.61803),f=.54+.45*fract(i*.77);
      const u=q*q*.48+.52*q,edge=sat(1.5-u*1.5),z=sin(q*PI);
      const xx=x+reach*u+sin(q*13+i*6)*17*z,yy=trail(u)+cos(i*2.3+t)*34*z;
      puff(xx,yy,(35+66*z)*f,i+t*.41+q*4,opacity*.25*edge*sat((grow-u)*6)*(.67+z));
    }
    sunOnMist(cam,cx+58,cy-12,139*grow,opacity*grow);
    droplets(cx+58,cy-12,134*grow,opacity*grow,4,sat(age*3));
    if(lit&&age>-.05&&age<1.63){
      // Send the spectrum down through the mist to the advancing edge.
      const bright=ease((age+.05)*8)*(1-ease((age-.63)/.8));
      const to=L.west+min(482,span()*range);
      scatter(cx,cy,to,sunlight(to)+2,79,bright*.99);
      scatter(cx,cy,L.west+5,L.bank-4,48,bright*.81);
      c.globalCompositeOperation='screen';
      pool(c,cx,cy,121,78,'#ffbd31',bright*.88);
      twinkle(c,cx,cy,38,t,'#fff8ba',bright*.96);
      droplets(cx+104,cy+15,155,bright*.84,3,1);
    }
    c.restore();
  }
  function billow(p,cam,fade=1,shine=0){
    const t=s.t,age=t-p.born,r=p.r,swirl=p.vx/780;
    const birth=ease(age/.26),cx=p.x,cy=p.y;
    const trail=sat(1-(age-.36)/1.05)*sat(1-abs(cx-p.source)/230);
    c.save();
    if(trail>.02){
      for(let i=0;i<21;i++){
        const v=fract(t*1.25+i*.619),f=sin(PI*v);
        const x=p.source+(cx-p.source)*v+sin(i+t*3)*(10+v*31);
        const y=p.base+(cy-p.base)*v;
        puff(x,y,29+v*43,i*.55-v*2,fade*.27*f*trail*birth);
      }
      pool(c,p.source,p.base,121,20,'#a4e4ff',.65*trail*fade*birth);
    }
    for(let i=0;i<37;i++){
      const phase=fract(i*.618033+t*(.077+.021*sin(i)));
      const z=i*2.971+(t+phase)*.52,depth=sin(phase*PI);
      const u=2*fract(i*.33803+p.id*.216)-1;
      const px=cx+(u*.92*r+13*sin(z)-swirl*41*depth)*birth;
      const py=cy+18*u*u+17*cos(i*5.7+t*.55)+39*(.41-phase);
      const size=(36+34*depth+19*sin(i*1.49))*(1-.31*u*u)*birth;
      puff(px,py,size,i+phase*1.4,.41*fade*depth,1.29+.22*abs(swirl));
    }
    c.globalCompositeOperation='screen';
    pool(c,cx,cy-7,r*1.15,83,shine?'#fdce78':'#a1ebff',.34*fade*birth);
    sunOnMist(cam,cx,cy,r,fade*birth);
    droplets(cx,cy,r*.93*birth,fade*birth,p.id*.47,shine);
    c.restore();
  }
  // The skim of water mirrors the scenery already rendered above this spot.
  // The reflected image breaks into wide ripples as it hits uneven ground.
  const reflection=canvas2d(780,209);
  function puddle(p,cam){
    const a=s.t-p.born,r=p.r*ease(a/.24);
    if(r<1)return;
    const x=p.x,y=p.y+3,t=s.t;
    const m=c.getTransform();
    reflection.clearRect(0,0,330,180);
    reflection.drawImage(c.canvas,x-r+m.e,y-195+m.f,2*r,180,0,0,2*r,180);
    c.save();pool(c,x,y,r*1.14,21,'#082450',.92);
    c.beginPath();
    for(let i=0;i<=76;i++){
      const u=i*tau/76,xx=x+cos(u)*r,yy=y+sin(u)*(11+sin(u*5+t)*2.1+1.2*sin(u*12-t));
      if(i)c.lineTo(xx,yy);else c.moveTo(xx,yy);
    }
    c.closePath();c.strokeStyle='#a4fbff';c.lineWidth=2.1;c.stroke();c.clip();
    c.fillStyle='#0b6199';c.fill();
    c.globalAlpha=.57;
    for(let i=0;i<16;i++){
      c.drawImage(reflection.canvas,0,160-i*10,r*2,10,x-r+4*sin(i*5+t*6),y-16+i*2,r*2,2);
    }
    c.globalCompositeOperation='screen';pool(c,x,y+2,r,16,'#28ddff',.72);
    if(settings.light){
      const dx=cam.sunX-x,side=dx/(Math.hypot(dx,cam.sunY-y)||1);
      pool(c,x+r*.73*side,y-4,r*.64,7,'#ffd269',settings.warm);
    }
    for(let i=0;i<4;i++){
      const q=fract(t*.5+i*.25);
      c.strokeStyle='#beffff';c.lineWidth=1.64;c.globalAlpha=.88*(1-q);
      c.beginPath();c.ellipse(x,y,r*q,13*q,0,0,tau);c.stroke();
    }
    c.restore();
    for(let i=0;i<6;i++){
      const z=fract(.63*t+i*.3819);
      twinkle(c,x+sin(i*7.1)*r*.85,y+4-22*z,7*sin(z*PI),t*.6,'#bbfaff',sin(PI*z));
    }
  }
  function lightLedge(p,cam){
    const r=world.field.radius(p),age=s.t-p.born;
    if(r<1)return;
    c.save();
    rainbow(p,p.x-r,p.x+r,cam);
    c.globalAlpha=1;c.globalCompositeOperation='screen';
    const burst=sat((.72-age)*2.4);
    for(const sign of [-1,1]){
      const x=p.x+sign*r,y=world.field.top(p,x);
      pool(c,x,y,91,67,'#ffb454',burst*.79);
      twinkle(c,x,y,4+22*burst,s.t,'#fffce6',burst);
    }
    c.restore();
  }
  function materials(X,cam,frost){
    // Weave underneath the little platforms so that their tips stay legible.
    for(const p of world.field.links){
      const length=world.field.litLength(p);
      if(length<1||p.x+p.r<X-80||p.x-p.r>X+1680)continue;
      const left=p.x-p.r,right=p.x+p.r;
      if(p.dir>0)rainbow(p,left,left+length,cam);
      else rainbow(p,right-length,right,cam);
    }
    for(const p of world.field.patches){
      if(p.crest||p.type==='platform'||p.x+p.r<X-80||p.x-p.r>X+1680)continue;
      if(p.type==='wet')puddle(p,cam);
      else if(p.type==='mist')billow(p,cam);
      else{
        const a=s.t-p.born;
        if(p.type==='ice'){
          if(p.base===p.y&&a<.45)billow({...p,r:p.r-68,born:p.born-2},cam,1-ease(a/.45));
          frost.ledge(cam,p);
          continue;
        }
        if(a<.7)billow({...p,born:p.born-2},cam,1-ease(a/.7),1);
        if(a<.67){
          const r=world.field.radius(p);
          for(const sign of [-1,1])scatter(p.x,p.y-12,p.x+sign*r,p.y+44,84,.68*(1-ease((a-.15)/.37)));
        }
        lightLedge(p,cam);
      }
    }
  }
  function steam(power,cam){
    const t=s.t,age=t-s.heatAt,high=s.route==='steam',burst=high?1-sat((t-s.launchAt)/1.08):0;
    if(!high)kettleMist(power,cam);
    const dist=high?310:138;
    c.save();
    if(high){
      sunOnMist(cam,x,y-210,68,power);
      c.globalCompositeOperation='screen';
      pool(c,x,y-195,82,208,'#ffb37b',power*.35);
      pool(c,x,y-168,50,159,'#ffeec5',power*.63);
    }
    for(let i=0;i<37;i++){
      const speed=(high?1.09:.7)*(.78+.38*fract(.572*i));
      const q=fract(t*speed+i*.28541);
      if(q>age*speed)continue;
      const fade=sat(9*q)*(1-q)**1.06;
      const drift=sin(i*12.5+t*2.8+q*6)+(high?.28:1.1)*q;
      const xx=x+drift*(32*q+5)+cos(i*20.2)*(6+q*32);
      const yy=y-120-dist*q*(.85+.21*cos(i*3.6));
      const r=(15+57*q)*(1+.28*sin(i*7));
      c.save();c.translate(xx,yy);c.rotate(i+q*cos(i*7)*2.4);
      c.globalAlpha=sat((.31+.24*burst)*power*fade);
      c.drawImage(plume.canvas,-r,-r,r*2,r*2);c.restore();
      if(high&&i%4===1)twinkle(c,xx,yy,8,1.2*q,'#ffedc7',fade*.84);
    }
    c.restore();
  }
  function stove(X,heat,cam){
    if(X>x+530)return;
    const t=s.t;
    const flicker=.94+.052*sin(8*t)+.043*sin(12.65*t+1.9);
    const hue=heat*flicker,h=146,w=h*kettle.w/kettle.h;
    const v=Math.round(13*hue)/13;
    if(v!==temp||mode!==settings.light){
      temp=v;mode=settings.light;
      kettle.illuminate(-.43+.47*v,.6-.76*v,[1.2+1.38*v,.93-.28*v,.64-.39*v],mode);
    }
    pool(c,x+3,y-1,89,14,'#271124',.86);
    pool(c,x,y-61,96,91,'#ff541b',.4*hue);
    if(mode){
      copper.shade(cam.sunX-x,y-h*.5-cam.sunY,settings.rim,.76+.19*settings.warm);
      copper.cast(c,x,y,w,h,cam.sunX,cam.sunY);
      copper.draw(c,x-.5*w,y-kettle.info.base*h,w,h);
      if(hue>0){
        c.save();c.globalCompositeOperation='screen';c.globalAlpha=sat(hue*.7);
        c.drawImage(kettle.shaped,x-.5*w,y-kettle.info.base*h,w,h);
        c.restore();
      }
    }else c.drawImage(kettle.flat,x-.5*w,y-kettle.info.base*h,w,h);
    if(heat>0){
      c.save();c.globalCompositeOperation='lighter';
      pool(c,x,y-129,27,8,'#ff7a19',.84*hue);
      pool(c,x,y-125,38,51,'#fa410f',.35*hue);
      c.restore();steam(heat,cam);
    }
  }
  function goldCast(tip){
    const shot=s.shot;
    if(shot?.kind!=='gold')return;
    const age=s.t-shot.t,lit=sat(age/.24);
    const ox=shot.x+shot.face*88,oy=shot.y-114,lead=1-ease(age/.35);
    const px=ox+lead*(tip.x-ox),py=oy+lead*(tip.y-oy);
    c.save();c.globalCompositeOperation='screen';
    for(let i=0;i<61;i++){
      const f=sat((age-i*.0031)/.23),z=sat(1-max(0,age-i*.0031-.23)*4.5);
      if(!f||!z)continue;
      const k=sin(f*PI),r=1-i/61,theta=i*.27+s.t*19;
      const x=px+(shot.tx-px)*f+cos(theta)*k*9;
      const y=py+(shot.ty-py)*f-42*k+sin(theta)*k*16;
      pool(c,x,y,15*r+2,13*r+1,i%3?'#ffc92d':'#ffea99',.49*z);
      if(i%6===0)twinkle(c,x,y,7+6*r,theta,'#fffad5',z);
    }
    const a=lit*sat((.73-age)*2.7);
    pool(c,shot.tx,shot.ty,100,90,'#ffb421',a);
    twinkle(c,shot.tx,shot.ty,33,.16+age,'#fffdf2',a);
    c.restore();
  }
  return {arch,stove,goldCast,materials};
}

;
function crossingStage(c,art,world,settings,playEffect){
  const {s,layout:L,ship,stars}=world, W=1600,H=900;
  const {min,max,sin,cos,PI,abs,hypot}=Math;
  const sat=x=>min(1,max(0,x)),fract=x=>x-Math.floor(x);
  const bodies=canvas2d(360,306),rim=canvas2d(360,306);
  // Render small, articulated dragons above display resolution. Composite
  // the joined silhouette once before taking rim-light samples from it.
  const fine=canvas2d(720,612);
  const rig=makeActors(bodies,art),spells=makeActors(c,art);
  const terrain=canvas2d(W,H),rays=canvas2d(W,H);
  const banks=[makeSunBank(art,settings,-275,L.bank,881),makeSunBank(art,settings,L.east,L.terrace,1330)];
  const wind=world.wind,garden=makeRiverGarden(terrain,art,world,wind,c,settings);
  const fliers={fire:makeSkyDragon(art['blaze-rig.png'],'fire'),gold:makeSkyDragon(art['gold-rig.png'],'gold')};
  const firelight=makeBlazeLight(),bridge=makeSunBridge(c,art,world,settings);
  const gust=makeLuckyAir(c,wind,L);
  const river=crossingRiver(c,art,world,wind,settings),light=makeRays();
  const soap=makePipFloat(c,world,settings,()=>playEffect('pop',1.24));
  const optics=makeRiverOptics(c,art);
  const seed=world.puzzle?crossingPuzzle.paint(c,art,world,settings,soap,optics):null;
  const breaker=makeSplashBreaker(c,optics,world,settings,()=>playEffect('splash',1.12));
  const frost=makeFrostWave(c,art,optics,world,settings);
  const stone=makeSurface(art['pebble.png'],'pebble',364),backlit=makeSunlight(stone);
  const gem=seed?null:makeSurface(art['guardians.png'],'prism',282),glass=seed?null:makeGlass(art['guardians.png']);
  const skies={},tints={ice:'#affaff',water:'#4ee9ff',bubble:'#ffb7ee',luck:'#96ffbe',fire:'#ff8037',gold:'#ffe468'};
  // Exercise subpixel filtering while loading. Compiling it at the first
  // camera pan can stall the frame just as Lorelei reaches the bank.
  let X=.5,Y=0,place='',sky,cam,partnerX=s.x-141,partnerY=s.y-151,lastFace=1;
  let particles=[],glints=[],prismTime=-1,glowFrame=0,moon=false;
  function reset(){
    X=min(L.width-W,max(.5,s.x-585));Y=0;
    partnerX=s.x-141;partnerY=s.y-160;lastFace=s.face;
    particles.length=glints.length=0;prismTime=-1;soap.clear();breaker.clear();frost.reset();
  }
  function burst(x,y,tint,n,size=1){
    for(let i=0;i<n;i++){
      const angle=i*2.399+.6,velocity=(45+fract(i*.717)*234)*size;
      particles.push({x,y,dx:velocity*cos(angle),dy:velocity*sin(angle)-82*size,
        hue:i%3?tint:'#fffadc',size:(4+6*fract(i*.752))*size,life:.48+.49*fract(.347*i),age:0});
    }
  }
  function effect(key,item){
    const t=s.t,col=tints[s.kind];
    if(key==='begin'||key==='retry'){reset();return}
    if(key==='surf')breaker.start();
    if(key==='star')burst(item.x,item.y,'#ffcf53',16,.67);
    if(key==='swap')burst(partnerX,partnerY,col,19,.8);
    if(key==='boil')burst(item?.x??L.kettle,item?.base??L.bank-59,'#ff9833',14,.75);
    if(key==='puddle')burst(item.x,item.y,'#9deeff',22,.68);
    if(key==='reveal')burst(item?.x??L.west+19,item?.y??L.bank-156,'#ffdc4d',26,.86);
    if(key==='steam')burst(L.kettle,L.bank-87,'#ffe6c0',25,.85);
    if(key==='bubble')burst(s.x,s.y,col,21);
    if(key==='capture')burst(item.x,item.y,tints.bubble,23,.72);
    if(key==='undo')burst(s.x,s.y-84,'#a6fffa',16,.64);
    if(key==='plant')soap.burstCargo(L.prism,L.terrace-65,48);
    if(key==='burst')soap.burstCargo(item.x,item.y+(item.offset??54),item.radius||50);
    if(key==='lift'||key==='frost')burst(item?.x??(key==='lift'?s.x:L.west),item?.y??s.y,'#abffff',24);
    if(key==='splash'||key==='deck')burst(s.x,s.y,'#9bffff',19);
    if(key==='win'){
      burst(L.prism,L.terrace-142,'#ffca5f',62,1.67);
      burst(s.x,s.y-100,'#ffc466',23,1.3);
    }
    if(key==='land'||key==='jump'||key==='cloud')burst(s.x,s.y,col,7,.42);
  }
  function setPlace(){
    place=settings.place;
    moon=place==='valley'&&!!(seed?.night||seed?.cool);
    const edition=place==='valley'&&seed?.skyInfo;
    const pic=art[edition?seed.skyImage:moon?'lake.png':place==='sunset'?'sunwheel.png':'foothills.png'];
    sky=skies[place]??=prepareLandscape(edition||(moon?seed.night:landscapes[place]),pic);
    if(!glass)return;
    // Cache the distant environment for the crystal when changing skies.
    const e=canvas2d(1000,562,{willReadFrequently:true});
    e.drawImage(pic,0,0,1000,562);
    glass.setEnvironment(e.getImageData(0,0,1000,562),675,238,.415);
    prismTime=-1;
  }
  function camera(dt){
    const dest=max(0,min(L.width-W,world.puzzle?.pan?.()??s.x-540+max(0,s.vx-450)*.33));
    X+=(dest-X)*(1-Math.exp(-dt*7.5));
    X=min(L.width-W,max(0,s.x-1120,min(s.x-170,X)));
    const lift=sat((465-s.y)/225);
    const target=min(218,max(lift*91,293-s.y));
    Y+=((settings.depth?target:max(0,264-s.y))-Y)*(1-Math.exp(-dt*7));
    Y=max(Y,222-s.y);
    const tracked=X;
    if(settings.scout){
      const edge=settings.scout>0?L.width-W:0;
      X+=(edge-X)*abs(settings.scout);
    }
    const pan=settings.depth?.93-1.86*X/(L.width-W):0;
    cam=sky.project(W,H,pan,settings.depth?min(1,Y/94)-.13:0,settings.depth?'motion':'flat');
    cam.sunX+=X;cam.sunY-=Y;
    return tracked;
  }
  // Return the light to the actual opening in the Sunwheel, or to the
  // headwater pool in the valley. Both anchors share the scenery's depth.
  function returnLight(t){
    if(s.finish<0)return;
    const age=t-s.finish-(seed ? .94 : 0),evening=place==='sunset';
    if(age<0)return;
    const z=evening?.39:.36;
    const x=cam.x+cam.scale*(evening?1492:1217)+cam.dx*z;
    const y=cam.y+cam.scale*(evening?117:255)+cam.dy*z;
    const u=sat((age-.04)*1.29),pulse=Math.exp(-((age-.93)**2)/.13);
    c.save();c.globalCompositeOperation='screen';
    if(age<1.34){
      const ox=L.prism-X,oy=L.terrace+Y-161;
      for(let j=0;j<33;j++){
        const f=(age-.008*j)*1.29;
        if(f<0||f>1)continue;
        const spread=sin(PI*f),angle=2.4*j+f*7;
        const px=ox+(x-ox)*f+spread*(24*cos(angle)-61),py=oy+(y-oy)*f+spread*(14*sin(angle)-48);
        const strength=1-j/36;
        pool(c,px,py,14+22*strength,9+15*strength,j%2?'#ffca5f':'#8beaff',.27*strength);
        if(j%3===0)twinkle(c,px,py,6+10*strength,angle,'#fffbde',strength);
      }
    }
    const gold=evening?'#ffac42':'#5bebff';
    pool(c,x,y,146+76*pulse,104+49*pulse,gold,.21*u+.44*pulse);
    pool(c,x,y,69+30*pulse,57+26*pulse,'#ffeca2',.36*u+.45*pulse);
    twinkle(c,x,y,63*pulse+35*u,.18*t,'#ffffea',u);
    c.restore();
  }
  function drawSky(){
    const t=s.t;
    if(place==='valley'&&seed?.skyPaint){seed.skyPaint(sky,cam,t,X,Y);return}
    if(moon){seed.paintLake(sky,cam,t,X,Y);return}
    sky.draw(c,cam,g=>skyFlight(g,t,place));
    animateLandscape(c,cam,place,t);
    if(settings.light){
      c.save();c.globalCompositeOperation='soft-light';c.globalAlpha=.24*settings.warm;
      c.fillStyle='#ffa857';c.fillRect(0,0,W,H);c.restore();
      atmosphere(c,W,H,t,cam.sunX-X,cam.sunY+Y,.92*settings.warm,true);
    }
    returnLight(t);
    river.water(X,Y,cam.sunX-X,t,place==='sunset');
  }
  function platforms(){
    terrain.clearRect(0,0,W,H);
    terrain.save();terrain.translate(-X,Y);
    for(const drawBank of banks)drawBank(terrain,cam,X);
    garden.draw(X,cam);
    if(settings.light){
      terrain.save();terrain.globalCompositeOperation='source-atop';
      const y=s.x<L.west?L.bank:L.terrace;
      pool(terrain,s.x,y,130,56,tints[s.kind],.22*sat(1-abs(y-s.y)/118));
      terrain.restore();
    }
    terrain.restore();
    if(moon&&settings.light)seed.shade(terrain,X,Y);
    if(settings.light)firelight.shade(terrain,X,-Y);
    c.drawImage(terrain.canvas,X,-Y);
  }
  function objective(){
    if(seed?.noStatue)return;
    const x=L.prism,y=L.terrace,t=s.t;
    if(x-X>W+144)return;
    const complete=s.finish>=0;
    const lit=complete?1:.13+.13*sat(1-abs(s.x-x)/700);
    const p=3313,alt=195+1.55*sin(t*3.54)+(complete?6*max(0,sin((t-s.finish)*7))*max(0,1-(t-s.finish)/2):0);
    const pw=alt*stone.w/stone.h;
    const dx=cam.sunX-p,dy=y-alt*.5-cam.sunY;
    pool(c,p,y,110,13,'#2b1026',.87);
    if(settings.light){
      backlit.shade(dx,dy,settings.rim,.82+.18*settings.warm);
      backlit.cast(c,p,y,pw,alt,cam.sunX,cam.sunY);
      backlit.draw(c,p-pw*.5,y-alt*stone.info.base,pw,alt);
    }else{
      stone.illuminate(-.75,.61,[1.2,.84,.58],false);
      c.drawImage(stone.shaped,p-pw*.5,y-alt*stone.info.base,pw,alt);
    }
    if(seed)return;
    const height=232,w=height*320/511,cy=y-height*.472;
    const lx=(cam.sunX-x)/height,ly=(cam.sunY-cy)/height;
    pool(c,x,y,118,14,'#241234',.77);
    if(settings.light){
      c.save();c.globalCompositeOperation='screen';
      pool(c,x,cy-27,182,213,'#c19afb',.24+.64*lit);
      pool(c,x,y,205,22,'#ffd682',.23+.67*lit);c.restore();
      // At game size a capped update rate is enough for the faceted glass.
      if(prismTime<0||t-prismTime>.083||complete&&t-s.finish<.12){
        const f=Math.max(1,hypot(lx,ly));
        gem.illuminate(lx/f,-ly/f,[1.37,1,.78],true);
        glowFrame=glass.shade(lx/f+.25*sin(t*.72),ly/f,.85,.8);
        prismTime=t;
      }
      c.drawImage(gem.shaped,x-w/2,cy-height/2,w,height);
      c.save();c.globalAlpha=complete?1:.83;
      c.drawImage(glowFrame,x-w/2,cy-height/2,w,height);c.restore();
      // The incoming shaft travels behind the garden. Leave transmitted
      // light on the deck and the split at the prism in the foreground.
      rays.clearRect(0,0,W,H);
      rays.save();rays.translate(-X,Y);
      light(rays,x,cy,height,cam.sunX,cam.sunY,.85,.8,t,y,complete?.99:.23);
      rays.restore();rays.save();
      rays.globalCompositeOperation='destination-out';rays.globalAlpha=.9;
      const cut=Math.max(0,min(H,y+Y-17));
      rays.drawImage(terrain.canvas,0,0,W,cut,0,0,W,cut);
      // The dispersed colours reach Pebble's scales without clipping the
      // highlights on his face or washing out the expression underneath.
      rays.globalAlpha=.56;
      rays.drawImage(art['pebble.png'],...stone.info.rect,p-pw*.5-X,y-alt*stone.info.base+Y,pw,alt);
      rays.restore();
      c.save();c.globalCompositeOperation='screen';
      c.drawImage(rays.canvas,X,-Y);c.restore();
    }else c.drawImage(art['guardians.png'],1114,465,320,511,x-w/2,cy-height/2,w,height);
    twinkle(c,x+1,cy-height*.455,18+8*sin(t*2.3),.11*t,'#f0fcff',.93);
    if(complete){
      c.save();c.globalCompositeOperation='screen';
      for(let i=0;i<18;i++){
        const q=fract(t*.31+i*.618);
        twinkle(c,x+sin(i*3.5+q*2)*(69+q*108),y-56-272*q,12*sin(PI*q),i+t*.36,i%3?'#ffe995':'#a7fffd',.92*sin(PI*q));
      }
      pool(c,x,cy-47,247,252,'#ffe586',.48*Math.exp(-(t-s.finish)*1.7));
      c.restore();
    }
  }
  function paintStars(){
    const pic=art['charms.png'];
    for(const [i,star] of stars.entries()){
      if(star.got||star.x-X<-56||star.x-X>W+56)continue;
      const x=star.x,y=star.y+sin(i*2+s.t*2.64)*4;
      pool(c,x,y,40,41,'#923712',.65);
      c.save();c.globalCompositeOperation='screen';
      pool(c,x,y,52,52,'#ffe37c',.53);c.restore();
      c.drawImage(pic,939,939,311,311,x-25,y-25,50,50);
      twinkle(c,x+5,y-10,15,.23*s.t,'#fff9b4',max(0,cos(i*1.67+s.t*2))**8);
    }
  }
  // Relight the exact animated silhouette. One short offset reveals the
  // fine edge of a wing, a longer one warms hair and fabric toward the sun.
  function litRig(x,y,paint,scale,tone,reflect,detail=false){
    const width=bodies.canvas.width,height=bodies.canvas.height;
    const layer=detail?fine:bodies;
    // Account for fractional camera movement before downsampling to avoid
    // resampling the same curved edge again when compositing onto the world.
    const px=detail?Math.round(x-X)+X:x,py=detail?Math.round(y+Y)-Y:y;
    layer.clearRect(0,0,layer.canvas.width,layer.canvas.height);layer.save();
    if(detail){layer.scale(2,2);layer.imageSmoothingQuality='high'}
    layer.translate(180+x-px,206+y-py);layer.scale(scale,scale);paint(layer);layer.restore();
    if(detail){
      bodies.save();bodies.globalCompositeOperation='copy';
      bodies.drawImage(layer.canvas,0,0,width,height);bodies.restore();
    }
    x=px;y=py;
    if(settings.light)firelight.shade(bodies,x-180,y-206,true);
    const pic=bodies.canvas;
    if(reflect)reflect(pic,x,y);
    c.drawImage(pic,x-180,y-206);
    if(!settings.light)return;
    const vx=x-cam.sunX,vy=y-78-cam.sunY,dist=hypot(vx,vy)||1;
    const ux=vx/dist,uy=vy/dist;
    function edge(dx,dy,colour,a){
      rim.globalCompositeOperation='copy';rim.drawImage(pic,0,0);
      rim.globalCompositeOperation='source-in';rim.fillStyle=colour;rim.fillRect(0,0,width,height);
      rim.globalCompositeOperation='destination-out';rim.drawImage(pic,dx,dy);
      c.globalAlpha=sat(a);c.drawImage(rim.canvas,x-180,y-206);
    }
    c.save();c.globalCompositeOperation='screen';
    edge(ux*7,uy*7,moon?'#929cff':'#ff8942',settings.rim*.45);
    edge(ux*2.7,uy*2.7,moon?'#a5fff7':'#ffe18b',settings.rim*.93);
    edge(0,-2.2,tone,.37);
    c.globalAlpha=1;
    pool(c,x-ux*54,y-73-uy*46,95,99,moon?'#88beff':'#ffb643',settings.warm*.2);
    c.restore();
  }
  function pose(dt,tracked){
    const k=s.kind,t=s.t,face=s.face;
    const deck=s.floor==='boat',aerial=!s.floor&&!s.surf;
    const distance=k==='luck'?169:k==='fire'?153:k==='gold'?164:134;
    const tx=s.x-distance*face;
    partnerX+=(tx-partnerX)*(1-Math.exp(-dt*10.7));
    const margin=fliers[k]?123:k==='luck'?132:100;
    partnerX=max(tracked+margin,min(tracked+W-margin,partnerX));
    const headroom=fliers[k]?sat(1-abs(partnerX-s.x)/135)*87:0;
    const ty=s.y-(world.puzzle?.wingHeight?.()??(deck?180:aerial?121:fliers[k]?177:154))+sin(t*3.46)*11-headroom;
    partnerY+=(ty-partnerY)*(1-Math.exp(-dt*9.4));
    partnerY=max(103-Y,partnerY);
    if(face!==lastFace&&abs(partnerX-s.x)<70)partnerY-=dt*208;
    lastFace=face;
    const v=sat((t-s.swap)*6),swap=.57+.43*(1-(1-v)**3);
    const p={x:0,y:0,face,type:k,friend:true,wandKind:k,t,
      run:s.floor?sat(abs(s.vx)/439):s.surf?.59:0,turn:s.turn,stride:s.stride,
      slip:s.skating||s.surf?1:0,skating:s.skating,slope:s.floor==='ice'?world.slope(s.x):0,
      air:aerial?1:0,lift:min(1,max(-1,-s.vy/760)),float:s.floating?1:0,
      dash:s.surf?.49:0,wand:s.wand,aim:s.aim,cheer:s.done?1:0,
      pipX:partnerX-s.x,pipY:partnerY-s.y};
    if(s.foot){
      const surface=world.field.at(s.foot);
      if(surface)p.slope=world.field.slope(surface,s.x);
    }
    if(s.floor==='beam')p.slope=Math.atan((world.sunlight(s.x+1)-world.sunlight(s.x-1))*.5);
    if(s.surf){
      const drop=sat((s.x-1110)/161);
      p.crouch=.16+.17*drop+.05*sin(8*t);
      p.lean=-1.06+.47*drop;
      p.dash=.08+.095*drop;p.run=.9;
      p.stride=7*t;p.slope=.12*sin((s.x-1040)*.008);
    }
    return {p,swap};
  }
  function firePass(p){
    const {shot,t,face,kind}=s,isHot=world.hot();
    const heat=isHot?sat((t-s.heatAt)*5.5):0;
    const stove=isHot?{x:L.kettle,y:L.bank-56,power:heat}:null;
    let stream;
    if(shot?.kind==='fire'&&kind==='fire'&&t<s.fireUntil+.31){
      const hand=rig.wandTip(p);
      const x=s.x+hand.x*1.09,y=s.y+hand.y*1.09;
      // As the wand passes the kettle, the flame rolls over its mouth and
      // reaches out into the open air instead of jumping to full length.
      const u=shot.target&&face===shot.face&&s.floor==='west'?sat(((L.kettle-x)*face+20)/76):0;
      const contact=u*u*(3-2*u);
      const tx=x+288*face*(1-contact)+(L.kettle-x)*contact;
      const ty=y-15+(shot.ty-y+15)*contact;
      stream={x,y,tx,ty,face,impact:contact,power:1-sat((t-s.fireUntil)/.31)**2,age:t-shot.t};
      if(s.free&&shot.material&&face===shot.face&&Math.hypot(shot.tx-x,shot.ty-y)<(seed?1100:740)){
        stream.tx=shot.tx;stream.ty=shot.ty;stream.aimed=true;stream.impact=1;
      }
    }
    firelight.begin(t,stream,stove);
    return heat;
  }
  function players({p,swap}){
    const {face,t,kind:k}=s,color=tints[k];
    const onLight=s.floor==='light'||s.floor==='beam';
    if(s.surf)pool(c,s.x,s.y,43,6,'#175267',.57);
    if(s.floor){
      const dir=(s.x-cam.sunX)/max(180,abs(s.x-cam.sunX)+s.y-cam.sunY);
      c.save();c.translate(s.x,s.y+1);c.rotate(p.slope);
      if(onLight){
        // The rainbow is a light source. Keep a small contact shadow and
        // let the bright rim wrap around the soles of Lorelei's boots.
        c.globalCompositeOperation='screen';
        pool(c,0,-1,82,28,'#ffb339',.84);pool(c,0,-2,53,7,'#fff5c4',.97);
        c.globalCompositeOperation='source-over';pool(c,0,-1,30,4,'#851755',.48);
      }else{
        pool(c,dir*46,0,89,11,'#28163a',.67);pool(c,0,-1,43,6,'#1e102b',.96);
      }
      c.restore();
    }
    const floatPose=soap.draw(cam),heroY=s.y-(floatPose?.boost||0);
    if(floatPose){
      const seated=floatPose.balance;
      p.float=seated;p.air=1-seated;
      p.crouch=seated*(.16+.06*sin(t*5.2));
      p.lean=seated*(.28+.14*cos(t*4.5));
    }
    litRig(partnerX,partnerY,g=>{
      if(k==='luck')drawLucky(g,art['lucky-rig.png'],0,0,255,face,t);
      else if(fliers[k])fliers[k].draw(g,0,0,k==='fire'?231:248,face,t,{
        spell:s.wand,run:p.run,lift:p.lift,castAge:s.shot?.kind===k?t-s.shot.t:-1});
      else rig.dragon({dx:0,dy:0,type:k,t,dface:face,joy:.55,flap:t*9.6,blow:s.wand});
    },swap*(k==='luck'?1:1.05),color,null,k==='luck'||!!fliers[k]);
    litRig(s.x,heroY,g=>rig.hero(p),1.09,color,s.floor==='ice'||s.floor==='shelf'?frost.reflect:null);
    const hand=rig.wandTip(p);
    c.save();c.globalCompositeOperation='screen';
    if(onLight)pool(c,s.x,heroY,46,23,'#ffd67a',.55);
    pool(c,s.x+hand.x*1.09,heroY+hand.y*1.09,46,46,color,.32+.48*s.wand);c.restore();
    if(s.team[0]==='fire'){
      firelight.draw(c);
      bridge.goldCast({x:s.x+hand.x*1.09,y:heroY+hand.y*1.09});
    }
    if(s.shot&&s.shot.kind!=='luck'&&!fliers[s.shot.kind]){
      const shot=s.shot,age=s.t-shot.t,u=sat(age/.18);
      const px=shot.x+shot.face*70,py=shot.y-92;
      const bx=px+(shot.tx-px)*u,by=py+(shot.ty-py)*u-32*sin(PI*u);
      if(u<1)spells.bolt(bx,by,shot.kind,Math.atan2(shot.ty-py-92*cos(PI*u),shot.tx-px),s.t);
      else spells.impact(shot.tx,shot.ty,shot.kind,(age-.18)/.32,s.t);
    }
    if(s.wet>0)river.spray(s.x,L.water,140,69,t,30);
  }
  function particlesOver(dt){
    for(let i=particles.length-1;i>=0;i--){
      const p=particles[i];
      if((p.age+=dt)>p.life){particles.splice(i,1);continue}
      p.x+=p.dx*dt;p.y+=p.dy*dt;p.dy+=dt*305;
      const k=sat(1-p.age/p.life);twinkle(c,p.x,p.y,p.size*k,p.age*2,p.hue,k);
    }
    if(s.launched&&!s.burst&&s.t-s.launchAt<.81||s.surf||s.skating&&abs(s.vx)>250||s.skateCarry){
      if(glints.length<14)glints.push({x:s.x-13*s.face,y:s.y,age:0,c:s.skateCarry?tints.ice:tints[s.kind]});
    }
    for(let i=glints.length-1;i>=0;i--){
      const g=glints[i];g.age+=dt;
      if(g.age>.18){glints.splice(i,1);continue}
      pool(c,g.x,g.y+20*g.age,43,10,g.c,.32*(1-g.age/.18));
    }
  }
  function aiming(){
    const point=settings.aim;
    if(!s.free||s.wand>.1||s.miss||!point||seed?.ownAim)return;
    const aim=world.aim({x:point.x+X,y:point.y-Y});
    if(!aim)return;
    const {x,y}=aim,a=sin(s.t*4),tone=tints[s.kind];
    c.save();c.globalCompositeOperation='screen';
    pool(c,x,y,51,28,tone,.44);
    c.strokeStyle='#fff1c1';c.lineWidth=2.25;c.globalAlpha=.86;
    c.beginPath();c.ellipse(x,y,22+a*4,aim.material==='mist'?19+a*4:7+a,0,0,PI*2);c.stroke();
    twinkle(c,x,y,9+a*3,s.t*.55,tone,.96);
    c.restore();
  }
  function draw(dt){
    if(settings.place!==place)setPlace();
    const tracked=camera(dt);
    const actors=pose(dt,tracked),heat=firePass(actors.p);
    drawSky();
    c.save();c.translate(-X,Y);
    if(X<1410&&s.team[0]==='ice')frost.draw(cam);
    if(s.free)frost.placed(cam,X,W);
    if(settings.light)firelight.water(c,L.water);
    if(!world.puzzle?.noBoat)river.ferry(cam,X);
    if(s.route==='sun')bridge.arch(X,cam);
    breaker.draw(cam);
    seed?.back?.(cam,X);
    platforms();gust(X);garden.scatter(X);objective();
    if(s.team[0]==='fire'){
      if(s.free)bridge.materials(X,cam,frost);
      else bridge.stove(X,heat,cam);
      firelight.distort(c);
      firelight.stove(c);
    }
    seed?.draw(cam,X);
    paintStars();players(actors);breaker.sprayOver();particlesOver(dt);aiming();
    seed?.over?.(cam,X,Y);
    c.restore();
    foregroundLife(c,W,H,s.t,place,.54);
    if(s.miss)pool(c,s.x-X,797,1160,724,'#c5fffe',.74*sin(PI*sat(s.miss/.50)));
    X=tracked;
  }
  // Exercise the heat lens while the loading screen is still up. A first
  // cast otherwise pays for the graphics driver to prepare the filters
  // while the ice samples the scene for its next reflection.
  function warm(){
    firelight.begin(0,{x:258,y:460,tx:530,ty:521,face:1,impact:1,power:1,age:.45},null);
    firelight.water(c,L.water);
    firelight.distort(c);
    firelight.shade(bodies,160,270,true);
    firelight.draw(c);
    firelight.begin(0,null,null);
  }
  warm();
  return {draw,effect,reset,fliers,unproject:(x,y)=>({x:x+X,y:y-Y})};
}

;
// Save the world once per accepted spell. A retry only replaces Lorelei,
// whereas a rewind restores the moving surfaces and the spell in her hand.
function makeSpellbook({s,L,ship,stars,held,field,wind,place,say,event,bolt}){
  const cargo={},steps=[];
  function replace(obj,source){
    for(const k of Object.keys(obj))delete obj[k];
    Object.assign(obj,source);
  }
  function start(initial,kind,partner,x=245){
    steps.length=stars.length=0;
    s.t=0;ship.x=-L.width;
    place(x,L.bank,'west');
    s.kind=kind;s.partner=partner;
    replace(cargo,{serial:0,spent:{},pending:null,perch:null,...initial});
  }
  function spend(kind){
    steps.push(structuredClone({s,ship,cargo,patches:field.patches,links:field.links,gusts:wind.gusts}));
    cargo.spent[kind]=true;s.until=0;
  }
  function rewind(){
    const past=steps.pop();
    if(!past){say('Cast a spell first. Then you can rewind it.');return false}
    replace(s,past.s);replace(ship,past.ship);replace(cargo,past.cargo);
    field.clear();field.patches.push(...past.patches);field.links.push(...past.links);field.tick(s.t,0);
    wind.clear();wind.gusts.push(...past.gusts);
    held.clear();s.buffer=0;s.lock=0;
    event('retry');event('undo');
    say(L.names[s.kind]+' has one cast again.',1.75);
    return true;
  }
  function status(){
    return {casts:steps.length,rewindsAvailable:steps.length,
      left:Object.fromEntries(s.team.map(k=>[k,Number(!cargo.spent[k])])),
      pending:cargo.pending?.kind||null,last:steps.at(-1)?.s.kind||null};
  }
  function patch(type,x,y,r){
    const p={id:++cargo.serial,type,x,y,r,source:x,base:L.water,born:s.t,heated:s.t,
      drift:0,vx:0,push:-10,crest:false};
    field.patches.push(p);return p;
  }
  function available(){
    return !s.done&&!s.miss&&s.floor&&!cargo.spent[s.kind]&&!cargo.pending;
  }
  function cast(a,missing){
    if(s.done||s.miss||cargo.pending)return;
    if(cargo.spent[s.kind]){say(L.names[s.kind]+' has cast. Rewind to get that spell back.');return}
    if(!s.floor){say('Land before casting.');return}
    if(!a){say(missing,2.8);return}
    const {kind,x,y}=a;
    spend(kind);
    if(a.face)s.face=a.face;
    else if(Math.abs(x-s.x)>24)s.face=x>s.x?1:-1;
    if(kind==='fire')s.fireUntil=s.t+.62;
    bolt(x,y,kind);s.shot.material=a.material;
    const delay=kind==='luck'?Math.max(.16,Math.abs(s.x-x)/wind.speed):kind==='gold'?.23:.18;
    cargo.pending={...a,at:s.t+delay};
  }
  function advance(resolve){
    if(!cargo.pending||s.t<cargo.pending.at)return;
    const a=cargo.pending;cargo.pending=null;resolve(a);
  }
  function move(p,x,y){
    // Preserve the passenger's local offset even during a turn.
    if(s.foot===p.id&&s.floor){s.x+=x-p.x;s.y+=y-p.y}
    p.x=x;p.y=y;
  }
  function checkpoint(){
    if(s.floor==='east'||s.floor==='west'){s.checkpoint=s.floor;cargo.perch=null}
    else if(s.floor&&s.foot!=null)cargo.perch=s.foot;
  }
  function respawn(){
    const p=field.at(cargo.perch);
    if(p){
      place(p.x,field.top(p,p.x),p.type==='ice'?'shelf':p.type);
      s.foot=p.id;
    }else if(s.checkpoint==='east')place(L.east+98,L.terrace,'east');
    else place(410,L.bank,'west');
    say('Try the jump again. Your spells stayed put.',1.9);
  }
  function finish(){
    s.finish=s.t;s.done=true;s.vx=s.vy=s.wand=0;s.face=1;held.clear();
    event('win');
  }
  return {start,cargo,status,rewind,spend,available,patch,cast,advance,move,checkpoint,respawn,finish};
}
if(typeof module!=='undefined')module.exports=makeSpellbook;

;
function makeFerryUI({$,root,world,settings,art,sound,portraits,roster,route,clear}){
  const {puzzle,s,layout:L}=world;
  const ui=puzzle.ui||{},atlas=art[ui.atlas||'sunseed.png'];
  function cut(sx,sy,sw,sh,sheet=atlas){
    const tile=document.createElement('canvas');tile.width=140;tile.height=Math.round(140*sh/sw);
    const ctx=tile.getContext('2d');ctx.imageSmoothingQuality='high';
    ctx.drawImage(sheet,sx,sy,sw,sh,0,0,140,tile.height);tile.setAttribute('aria-hidden','true');return tile;
  }
  function tool(id,name,key,icon){
    const b=document.createElement('button'),kbd=document.createElement('kbd'),label=document.createElement('span');
    b.className='round';b.id=id;b.type='button';b.setAttribute('aria-keyshortcuts',key);
    b.setAttribute('aria-label',name);b.title=name+' ('+key+')';
    label.textContent=name;kbd.textContent=key;b.append(icon,kbd,label);return b;
  }
  const glyph=$('retry').firstElementChild.cloneNode(true);
  glyph.querySelector('path').setAttribute('d','M24 11 9 24l15 13M41 11 26 24l15 13');
  const rewind=tool('rewind','Rewind','Z',glyph);
  const reset=tool('retry','Reset','R',$('retry').firstElementChild);
  $('retry').replaceWith(rewind,reset);
  const flower=()=>cut(11,8,757,438,art['lotus.png']);
  const help=tool('hint','Hint','H',ui.hint?cut(...ui.hint):flower());
  $('swap').before(help);
  const lookButton=tool('scout','Look ahead','M',cut(...(ui.look||[110,674,530,287])));
  lookButton.className='';lookButton.setAttribute('aria-pressed','false');
  root.querySelector('.line').append(lookButton);
  const caption=$('view');
  const shortcuts=root.querySelector('.hotkeys');
  const aim=ui.aim||'Take the sunseed to the purple flower across the river.';
  root.classList.add('creating','sunseed');
  caption.setAttribute('aria-label',aim);
  $('guide').setAttribute('aria-label','Goal and selected spell');
  $('fieldGuide').hidden=false;
  for(const id of ['power','guided','routes'])$(id).hidden=true;
  $('roster').hidden=false;
  for(const b of roster){
    const count=document.createElement('strong');count.className='castCount';
    count.setAttribute('aria-hidden','true');b.append(count);
  }
  root.querySelector('.line i').replaceWith(cut(...(ui.icon||[190,9,334,441])));
  root.querySelector('#finish .seal i').replaceWith(ui.icon?cut(...ui.icon):flower());
  root.querySelector('.pairing').hidden=true;
  $('objective').textContent=aim+' Each dragon can cast once. Swaps and ordinary jumps are free. Missing a jump keeps your progress. Rewind puts everything back just before your last spell.';
  const keyboardHelp='Pick a portrait or press 1–6. Tap a target, use the wand button, or press Space or E on solid ground. A and D or the arrows move. W or ↑ jumps. Q swaps your last two dragons. H gives a hint. Z rewinds one cast. R resets the whole puzzle.';
  const touchHelp='Tap the ground to run or a nearby ledge to jump there. Tap the sky to jump right away. You can also hold an arrow and tap Jump. Pick a dragon and tap a target or Cast on solid ground. Swap switches between your last two dragons. Rewind undoes one spell.';
  shortcuts.textContent=keyboardHelp;
  let showTapHint=true;
  $('won').textContent=ui.won||'The sun lotus blooms!';
  $('result').textContent=ui.result||'Six dragons, one tiny seed.';
  $('again').textContent='Play again';$('trade').textContent='Rewind';
  $('reset').textContent='Reset puzzle';
  let hintKey='',hintDepth=0,signature='',time=0;
  // The preview pans the live camera, never the player. It spends no
  // charges, advances no spells and keeps the rewind history untouched.
  function stopScout(){
    if(settings.scout==null)return false;
    settings.scout=null;settings.aim=null;clear();
    return true;
  }
  function scout(){
    if(stopScout()||s.done||s.miss)return;
    clear();settings.aim=null;time=0;settings.scout=0;
    caption.focus({preventScroll:true});
  }
  function look(dt){
    if(settings.scout==null)return false;
    time+=dt;
    const duration=Math.min(2.35,Math.max(.72,(s.x>L.east?1850:2480-s.x)/855));
    const u=Math.max(0,Math.min(1,time/duration,(duration*2+2.5-time)/duration));
    settings.scout=(s.x>L.east?-1:1)*u*u*(3-2*u);
    if(time>=duration*2+2.5)stopScout();
    return true;
  }
  lookButton.onclick=scout;
  function undo(){
    stopScout();sound.start();clear();settings.aim=null;puzzle.rewind();
    hintKey='';caption.focus({preventScroll:true});
  }
  function hint(){
    if(s.done)return;
    stopScout();sound.start();
    const tips=puzzle.hint();
    if(hintKey!==tips[0])hintDepth=0;
    hintKey=tips[0];s.note=tips[hintDepth];s.until=s.t+6.6;
    hintDepth=(hintDepth+1)%tips.length;
    caption.focus({preventScroll:true});
  }
  help.onclick=hint;rewind.onclick=$('trade').onclick=undo;
  reset.onclick=$('again').onclick=()=>{stopScout();hintKey='';route('free');caption.focus({preventScroll:true})};
  $('reset').onclick=()=>{reset.onclick();$('options').close()};
  const message={
    rooted:aim,
    afloat:'The seed is floating. How will it reach the boat?',
    rolling:'The seed is rolling toward the ferry!',
    aboard:'The sunseed is on deck. Take it to the purple flower.',
    held:'The seed follows you. Bring it to the purple flower.',
    adrift:'The seed fell in. Rewind to try a different cast.'
  };
  function update(touch,arrows,point){
    const {cargo}=puzzle,mode=cargo.mode,active=s.kind,partner=s.partner;
    if(showTapHint&&(s.t>6||s.vx||s.vy||cargo.pending||settings.scout!=null))showTapHint=false;
    const tip=touch&&showTapHint&&settings.guide&&!puzzle.run?'Tap ground to run  ·  Tap higher to jump':'';
    const note=s.until>s.t?s.note:tip,showEnd=s.done&&s.t-s.finish>=(ui.delay||2.25);
    const viable=ui.viable?ui.viable():mode==='held'&&world.field.patches.some(p=>p.type==='light'&&p.x===puzzle.far);
    const scouting=settings.scout!=null,back=s.x>L.east;
    const coaching=ui.coach?ui.coach():message[mode]||'';
    const verb=ui.verb?.(active,point)||puzzle.verbs[active];
    const walk=s.floor==='east';
    const tag=[mode,active,partner,s.team.map(id=>+!!cargo.spent[id]).join(''),viable,touch,arrows,note,showEnd,settings.guide,scouting,back,coaching,verb,walk].join('/');
    if(tag===signature)return;
    signature=tag;
    if(!puzzle.run){
      const instructions=touch?touchHelp:keyboardHelp;
      if(shortcuts.textContent!==instructions)shortcuts.textContent=instructions;
      if(touch&&$('jump').parentElement===$('left').parentElement){
        root.classList.add('tap-play');
        $('right').after(help);
        $('cast').before($('jump'));
        const label=document.createElement('span');
        label.textContent='Jump';$('jump').append(label);
      }
    }
    const {left,casts,last}=puzzle.status();
    const view=scouting?'Go back':back?'Look back':'Look ahead';
    lookButton.querySelector('span').textContent=view;
    lookButton.title=view+' (M)';
    lookButton.setAttribute('aria-pressed',String(scouting));lookButton.setAttribute('aria-label',view);
    lookButton.disabled=s.done;
    rewind.disabled=!last;
    rewind.title=last?'Rewind '+L.names[last]+'’s cast (Z)':'Cast a spell to rewind it';
    rewind.setAttribute('aria-label',last?'Rewind '+L.names[last]+'’s cast':'Rewind');
    help.disabled=s.done;
    $('score').textContent=(6-casts)+' left';$('goal').textContent=s.done?(ui.end||'In bloom'):'One cast each';
    for(const b of roster){
      const id=b.dataset.dragon;
      b.setAttribute('aria-pressed',String(id===active));b.toggleAttribute('data-next',id===partner);
      b.toggleAttribute('data-spent',!left[id]);
      b.querySelector('.castCount').textContent=left[id];
      b.setAttribute('aria-description',(left[id]?'One cast. ':'No casts left. ')+puzzle.talents[id]);
      root.querySelector('[data-pick="'+id+'"]').toggleAttribute('data-spent',!left[id]);
    }
    for(const [id,k] of [['left','A'],['right','D'],['jump','W']])$(id).querySelector('kbd').textContent=arrows?({left:'←',right:'→',jump:'↑'})[id]:k;
    const icon=$('swap').querySelector('canvas').getContext('2d');
    icon.clearRect(0,0,104,104);icon.drawImage(portraits[partner],0,0,104,104);
    $('swap').querySelector('span').textContent=touch?'Swap':'To '+L.names[partner];
    $('swap').setAttribute('aria-label','Swap to '+L.names[partner]);
    dragonWands.update($('cast'),art,{wandKind:active});
    $('cast').toggleAttribute('data-spent',!left[active]);
    $('cast').querySelector('span').textContent=left[active]?'Cast':'Used';
    $('cast').setAttribute('aria-label',L.names[active]+(left[active]?' cast':' has no casts left'));
    $('guide').hidden=!settings.guide&&!scouting||s.done;
    const label=document.createElement('div'),cap=document.createElement('kbd');
    label.className='step active';cap.textContent=touch?'Cast':'Space';
    if(scouting){cap.textContent=touch?'Tap':'M';label.append(cap,'Back to Lorelei')}
    else if(left[active])label.append(cap,L.names[active]+' · '+verb);
    else if(casts===6&&viable){
      cap.textContent=walk?(touch||arrows?'→':'D'):(touch?'Jump':arrows?'↑':'W');
      label.append(cap,(walk?'Walk right':'Jump')+' · No spells needed');
    }else if(casts===6)label.append('No spells left. Rewind to try another way.');
    else label.append(L.names[active]+' has cast. '+(casts===5?'One spell left.':(6-casts)+' spells left.'));
    $('steps').replaceChildren(label);
    $('coaching').textContent=scouting?'The puzzle is paused while you look around.':coaching;
    $('notice').hidden=!note||s.done||scouting;$('notice').textContent=note;
    $('finish').hidden=!showEnd;
    if(showEnd)clear();
  }
  return {update,undo,hint,scout,stopScout,look,reset:reset.onclick};
}

;
// Cache the appropriate mip for each painted prop. Light is sampled in
// prop space so a turning wheel doesn't take its highlights along with it.
function puzzleSprites(c,art,settings){
  function sprite(sheet,x,y,w,h,size,material=null,originX=.5,originY=.5){
    const height=Math.round(size*h/w);
    const g=canvas2d(size,height,{willReadFrequently:!!material});
    g.imageSmoothingQuality='high';
    g.drawImage(art[sheet+'.png'],x,y,w,h,0,0,size,height);
    const ink=material&&g.getImageData(0,0,size,height);
    const lighting=ink&&makeDayRelief(ink,settings,material);
    const output=ink&&new ImageData(ink.data.slice(),size,height);
    return function paint(cam,px,py,width,angle=0,alpha=1,side=1){
      if(width<.25||alpha<=0)return;
      const k=width/size;
      if(lighting){
        const dx=(cam.sunX-px)/k,dy=(cam.sunY-py)/k;
        const u=Math.cos(angle),v=Math.sin(angle);
        if(lighting(output.data,originX*size+side*(dx*u+dy*v),originY*height+dy*u-dx*v))
          g.putImageData(output,0,0);
      }
      c.save();c.translate(px,py);c.rotate(angle);c.scale(side*k,k);
      c.globalAlpha*=alpha;
      c.drawImage(g.canvas,-originX*size,-originY*height);
      c.restore();
    };
  }
  function target(){
    const pt=settings.aim;
    if(!pt||settings.scout!=null)return null;
    const {e,f}=c.getTransform();
    return {x:pt.x-e,y:pt.y-f};
  }
  return {sprite,target};
}

;
// Shared optics for the evening puzzles. Each painting has its own sun
// and cut lines, including the distant bridge and the near canopy.
function eveningStage(c,art,world,settings,scene){
  const {sin,cos,floor,min,max,PI,abs}=Math;
  const {s,puzzle}=world,{sprite,target}=puzzleSprites(c,art,settings);
  const dark=scene!=='foxglove',snow=scene==='highrail';
  const sun=snow?[266,163]:dark?[299,178]:[287,104];
  const atmosphere=snow?[
    [.17,'M0 146L74 194 157 228 275 265 391 320 468 244 616 355 692 326 840 251 918 307 1104 244 1192 276 1290 143 1330 171 1371 132 1414 94 1508 189 1544 172 1672 229V941H0Z'],
    [.33,'M0 238L170 284 269 342 359 328 592 423 873 448 973 396 1194 379 1250 389 1473 281 1672 297V941H0Z'],
    [.5,'M0 327L70 292 228 381 324 403 399 466 635 515 753 519 1021 542 1150 511 1466 398 1526 308 1601 267 1672 232V941H0Z'],
    [.76,'M0 463L67 479 213 550 253 521 376 601 691 655 820 705 1015 691 1176 650 1373 570 1417 510 1560 506 1672 461V941H0Z'],
    [.94,'M0 665L179 744 415 838 660 877 1121 926 1396 826 1672 638V941H0Z']
  ]:dark?[
    [.26,'M0 334L133 363 363 412 608 410 1031 391 1148 379 1320 350 1365 301 1384 323 1397 264 1448 233 1453 201 1502 236 1522 292 1538 267 1569 322 1672 310V941H0Z'],
    [.47,'M0 490Q220 521 453 538Q792 567 956 540L1156 515 1418 485 1672 482V941H0Z'],
    [.65,'M0 535Q115 540 149 619Q195 594 231 674Q364 587 479 697Q560 625 713 677Q789 710 809 767Q886 660 976 713Q1062 622 1197 680Q1376 567 1443 620Q1521 488 1672 538V941H0Z'],
    [.98,'M0 690Q218 671 355 778Q674 733 734 811Q1174 622 1318 754Q1606 556 1672 621V941H0Z']
  ]:[
    [.19,'M0 109L355 120 490 197 644 265 751 292 884 286 972 153 1095 142 1242 179 1350 36 1672 112V941H0Z'],
    [.43,'M0 213L363 268 493 358 672 463 768 461 818 502 951 412 1026 331 1124 318 1247 122 1459 82 1672 11V941H0Z'],
    [.67,'M0 0H251L265 78 351 164 354 280 435 437 547 520 619 572 833 616 922 539 1047 496 1292 484 1451 321 1585 317 1672 281V941H0Z'],
    [.91,'M0 378Q183 454 266 544L377 550 527 686 761 814 837 868 1003 771 1116 747 1277 657 1375 632 1469 431 1672 416V941H0Z']
  ];
  const skyInfo={sun,planes:[[.02,'M0 0H1672V941H0Z'],...atmosphere]};
  const clamp=x=>max(0,min(x,1)),frac=x=>x-floor(x),smooth=x=>{const u=clamp(x);return u*u*(3-2*u)};
  const hue={ice:'#89f6ff',bubble:'#ff94e0',water:'#49ccff',luck:'#96ffb9',fire:'#ff9b35',gold:'#ffd951'};
  function skyPaint(sky,cam,t,X,Y){
    const sx=cam.sunX-X,sy=cam.sunY+Y;
    sky.draw(c,cam);
    c.save();
    const v=c.createLinearGradient(0,0,0,900);
    v.addColorStop(0,'#08103900');v.addColorStop(.67,snow?'#09103b2b':dark?'#07174f3b':'#0d283018');
    v.addColorStop(1,dark?'#08083192':'#06313e77');
    c.fillStyle=v;c.fillRect(0,0,1600,900);
    c.globalCompositeOperation='screen';
    if(settings.light){
      pool(c,sx,sy,dark?278:450,dark?278:361,dark?'#ffb96e':'#ffcb5e',.23+.04*sin(t*.68));
      if(!dark){
        const u=cam.scale;
        const ax=cam.x+u*831+cam.dx*.19,ay=cam.y+u*194+cam.dy*.19;
        for(let i=0;i<27;i++){
          const p=frac(i*.419+t*(.7+.23*sin(i)));
          pool(c,ax+sin(8*i)*31-18*p,ay+p*122,4+sin(i),32,'#ecf7ff',.23*sin(PI*p));
        }
      }
    }
    if(dark)for(let i=0;i<51;i++){
      const a=.5+.5*sin(t*1.65+i*.829),x=frac(.711*i)*1600+cam.dx*.16,y=76+frac(.451*i)*318;
      if(i%7===0)twinkle(c,x,y,3+5*a*a,t*.25+i,'#fff7be',a);
      else pool(c,x,y,2.8,2.8,'#fffeed',a*.8);
    }
    for(let j=0;j<48;j++){
      const z=.38+.6*frac(j*.8931);
      const x=frac(j*.618+3+sin(t*.55+j)*.016-X*z/1800)*1800-100;
      const y=frac(j*.457+t*(snow?.061:-.039)*z)*900;
      const a=sin(t*1.5+j)**2,r=2+z*2;
      pool(c,x,y,r,r,snow?'#baffff':'#fff5a7',a*.81);
      if(!snow&&j%3===0)pool(c,x,y,4*r,4*r,'#ffb638',a*.26);
    }
    c.restore();
  }
  function shade(terrain,X,Y){
    terrain.save();terrain.globalCompositeOperation='source-atop';
    const g=terrain.createLinearGradient(0,374+Y,0,818+Y);
    g.addColorStop(0,snow?'#1410442f':'#2c0b6822');
    g.addColorStop(.55,snow?'#11205633':'#48277019');
    g.addColorStop(1,'#070a3a89');
    terrain.fillStyle=g;terrain.fillRect(0,0,1600,900);
    terrain.restore();
  }
  function sparkle(x,y,w,h,col,phase=0,strength=1){
    for(let i=0;i<4;i++){
      const v=phase+i*PI/2+s.t*1.7;
      twinkle(c,x+cos(v)*w,y+sin(v)*h,5+3*sin(v*3),v,col,(.6+.35*cos(v*2))*strength);
    }
  }
  function highlight(a,w,h){
    if(!a||s.miss||s.done||s.wand>.2||settings.scout!=null)return;
    c.save();c.globalCompositeOperation='screen';
    const color=hue[a.kind];
    pool(c,a.x,a.y,w*1.59,h*1.46,color,.3+.1*sin(s.t*4));
    sparkle(a.x,a.y,w,h,color);
    c.restore();
  }
  function arc(a,b,rise,size,tone,time=s.t){
    const n=max(9,Math.ceil(Math.hypot(b.x-a.x,b.y-a.y)/18));
    c.save();c.globalCompositeOperation='screen';
    for(let i=0;i<n;i++){
      const u=(i+frac(time*2.47))/n;
      const px=a.x+(b.x-a.x)*u,py=a.y+(b.y-a.y)*u-rise*sin(u*PI);
      const r=size*(.7+.29*sin(i+.953*time));
      pool(c,px,py,r*2.5,r*2.5,tone,.57);
      pool(c,px,py,r,r,'#fffad5',.94);
    }
    c.restore();
  }
  function ledge(n,pixels){
    const rect=[[8,33,747,298,.33],[778,32,746,301,.33],[16,400,732,247,.034],[784,400,739,247,.034],
      [9,741,740,253,.053],[780,740,744,228,.056]][n];
    const [x,y,w,h,top]=rect;
    return sprite('skybridges',x,y,w,h,pixels,'enamel',.5,top);
  }
  const picture={skyInfo,skyPaint,shade,skyImage:scene+'.png',noStatue:true,cool:dark,ownAim:true};
  return {sprite,target,clamp,smooth,frac,sparkle,highlight,arc,ledge,picture,hue,
    focus:()=>puzzle.aim(target())||puzzle.aim()};
}
