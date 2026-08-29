// Nothing — WebGL2 renderer: PBR sphere + env reflections + physics.
// v11: momentum/flick orbit physics, damped ripple wave-trains, sphere impact response,
// click-driven atmospheric glow, adaptive quality scaling, idle drift.
// Click path stays off the GL thread: handlers only write to small buffers/uniform state.

export function initGL(canvas){
  const gl = canvas.getContext('webgl2', {antialias:true, alpha:false, powerPreference:'high-performance'});
  if(!gl) return null;

  const VERT = `#version 300 es
  in vec2 p; out vec2 uv;
  void main(){ uv = p*0.5+0.5; gl_Position = vec4(p,0.,1.); }`;

  const FRAG = `#version 300 es
  precision highp float;
  in vec2 uv; out vec4 frag;
  uniform vec2  iRes;
  uniform float iTime;
  uniform vec2  iOrbit;
  uniform int   nRip;
  uniform vec3  rip[8];
  uniform float ripStr[8];
  uniform float ripT[8];
  uniform float iPulse;   // sphere impact amplitude (jelly bounce), set by JS
  uniform float iGlow;    // total live ripple energy -> atmosphere lights up
  uniform float iQual;    // adaptive quality: 1.0 full, 0.5 reduced

  #define PI 3.14159265

  float hash(vec3 p){ p=fract(p*0.3183099+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
  float hash21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
  float vnoise(vec3 x){
    vec3 i=floor(x), f=fract(x); f=f*f*(3.-2.*f);
    float n=i.x+i.y*57.+i.z*113.;
    float a=hash(vec3(n)),b=hash(vec3(n+1.)),c=hash(vec3(n+57.)),d=hash(vec3(n+58.));
    float e=hash(vec3(n+113.)),g=hash(vec3(n+114.)),h=hash(vec3(n+170.)),ii=hash(vec3(n+171.));
    return mix(mix(mix(a,b,f.x),mix(c,d,f.x),f.y),mix(mix(e,g,f.x),mix(h,ii,f.x),f.y),f.z);
  }
  float fbm(vec3 p){ float v=0.,a=.5; for(int i=0;i<5;i++){ v+=a*vnoise(p); p*=2.03; a*=.5; } return v; }

  mat3 rotY(float a){ float c=cos(a),s=sin(a); return mat3(c,0,s, 0,1,0, -s,0,c); }
  mat3 rotX(float a){ float c=cos(a),s=sin(a); return mat3(1,0,0, 0,c,-s, 0,s,c); }

  // Directional environment: reused for background AND sphere reflections.
  // Cinematic grade: deep blacks, tiny sharp stars, subtle desaturated nebula.
  vec3 envColor(vec3 dir){
    vec3 col=vec3(0.0);
    // subtle, dark nebula — low coverage, desaturated, film-like
    float n1=fbm(dir*2.0 + vec3(0.0,0.0,iTime*0.006));
    float n2=fbm(dir*4.3 + vec3(7.0,3.0,-iTime*0.005));
    float n3=fbm(dir*1.1 + vec3(-4.0,9.0,iTime*0.003));
    col += smoothstep(0.68,1.0,n1) * vec3(0.030,0.048,0.085) * 0.55;
    col += smoothstep(0.74,1.0,n2)  * vec3(0.070,0.030,0.075) * 0.40;
    col += smoothstep(0.72,1.0,n3) * vec3(0.020,0.060,0.062) * 0.30;
    // near-black base gradient
    col += mix(vec3(0.002,0.003,0.006), vec3(0.005,0.008,0.016), dir.y*0.5+0.5);
    // stars: tiny sharp points, gentle twinkle, mostly dim with rare bright ones
    float maxL = iQual>0.75 ? 6.0 : 4.0;
    for(int L=0; L<6; L++){
      float fl=float(L);
      if(fl>=maxL) break;
      float scale=14.0+fl*18.0;
      vec3 d=dir;
      d.xy += vec2(sin(iTime*0.012+fl), cos(iTime*0.010+fl))*0.0012*(fl+1.0);
      vec3 pos=d*scale;
      vec3 cell=floor(pos), f=fract(pos);
      float h=hash(cell+fl*23.1);
      if(h>0.990-fl*0.002){
        vec2 jit=(vec2(hash(cell+1.7),hash(cell+3.9))-0.5)*0.7;
        float dd=length(f.xy-0.5-jit);
        float core=smoothstep(0.035,0.0,dd);          // tighter, sharper points
        float glow=smoothstep(0.14,0.0,dd)*0.06;      // much subtler glow
        float tw=0.7+0.3*sin(iTime*(0.6+h*1.6)+h*80.0); // gentler twinkle
        float mag=0.35+0.65*pow(hash(cell+8.4),3.0);  // most stars dim, few bright
        vec3 tint=mix(vec3(0.65,0.76,1.0), vec3(1.0,0.85,0.72), hash(cell+6.2));
        col += (core*0.9+glow)*tw*mag*tint*(1.0-fl*0.12);
      }
    }
    return col;
  }

  bool hitSphere(vec3 ro, vec3 rd, float r, out float t, out vec3 n, out vec3 pos){
    float b=dot(ro,rd); float c=dot(ro,ro)-r*r; float h=b*b-c; if(h<0.0) return false;
    h=sqrt(h); t=-b-h; if(t<0.0) return false; pos=ro+rd*t; n=normalize(pos); return true;
  }

  float dGGX(float ndh, float rough){ float a=rough*rough; float a2=a*a; float d=(ndh*ndh)*(a2-1.0)+1.0; return a2/(PI*d*d); }
  float gSchlick(float ndv, float k){ return ndv/(ndv*(1.0-k)+k); }
  vec3 fresnelSchlick(float ct, vec3 f0){ return f0 + (1.0-f0)*pow(1.0-ct,5.0); }

  vec3 shadeSphere(vec3 n, vec3 V, vec3 objN, vec3 rdR, mat3 rot){
    // one soft key + gentle fill, camera-fixed. Dark obsidian, restrained.
    vec3 L1=rot*normalize(vec3(0.35,0.45,0.82));
    vec3 L2=rot*normalize(vec3(-0.7,0.1,0.4));
    vec3 baseAlbedo=vec3(0.06,0.08,0.135);   // dark obsidian, a touch more readable
    float rough=0.48;
    vec3 F0=vec3(0.07);

    vec3 col=vec3(0.0);
    vec3 R=reflect(-V,n);
    vec3 envRefl=envColor(R)*0.4;
    float ndv=max(dot(n,V),0.0);
    vec3 F=fresnelSchlick(ndv,F0);
    vec3 envDiff=envColor(n)*0.30;

    for(int i=0;i<2;i++){
      vec3 L = i==0?L1:L2;
      vec3 lc = i==0?vec3(1.0,0.96,0.90):vec3(0.4,0.55,0.9);
      float lint = i==0?1.35:0.45;            // slightly stronger key so form reads
      vec3 H=normalize(L+V);
      float ndl=max(dot(n,L),0.0);
      float ndh=max(dot(n,H),0.0);
      float D=dGGX(ndh,rough);
      float k=(rough+1.0); k=k*k/8.0;
      float G=gSchlick(ndl,k)*gSchlick(ndv,k);
      vec3 Fs=fresnelSchlick(max(dot(H,V),0.0),F0);
      vec3 spec=(D*G*Fs)/max(4.0*ndl*ndv,0.001);
      vec3 kd=(vec3(1.0)-Fs);
      col += (kd*baseAlbedo/PI + spec)*lc*lint*ndl;
    }
    col += baseAlbedo*(envDiff + vec3(0.025,0.035,0.06));
    col += F*envRefl*0.8;
    float rim=pow(1.0-ndv,3.5);
    col += rim*vec3(0.12,0.26,0.48)*0.5;      // clearer cool rim to define silhouette
    return col;
  }

  void main(){
    vec2 p=(uv*iRes-0.5*iRes)/iRes.y;
    vec3 ro=vec3(0.0,0.0,7.0); vec3 rd=normalize(vec3(p*1.35,-1.0));
    mat3 rot=rotY(iOrbit.x)*rotX(iOrbit.y);
    vec3 rdR=rot*rd; vec3 roR=rot*ro;

    vec3 col=envColor(rdR);

    // sphere radius breathes on impact (jelly response, driven by JS spring)
    float radius=1.0+iPulse;

    float t; vec3 n, pos;
    if(hitSphere(roR,rdR,radius,t,n,pos)){
      vec3 V=-rdR;
      col = shadeSphere(n,V,pos,rdR,rot);

      // --- bioluminescent DAMPED WAVE TRAINS (real-water feel) ---
      float bio=0.0;
      for(int i=0;i<8;i++){
        if(i>=nRip) break;
        vec3 c=normalize(rip[i]);
        float ang=acos(clamp(dot(n,c),-1.0,1.0));
        float age=iTime-ripT[i];
        if(age<0.0||age>3.8) continue;
        float front=age*1.3;
        float d=ang-front;
        // wave train: leading crest + two trailing crests, each weaker & wider (dispersion)
        float w1=exp(-24.0*d*d);
        float d2=d+0.30; float w2=0.45*exp(-16.0*d2*d2);
        float d3=d+0.62; float w3=0.20*exp(-11.0*d3*d3);
        float env=exp(-age*0.85)*smoothstep(0.0,0.10,age);
        bio+=(w1+w2+w3)*env*ripStr[i];
      }
      vec3 bioCol=mix(vec3(0.12,0.55,0.5),vec3(0.22,0.7,0.58),0.5+0.5*sin(iTime*0.5));
      col += bioCol*bio*1.1;   // restrained — a glow, not a flare
    } else {
      // atmospheric halo — subtle, brightens gently with ripple energy (never blows out)
      float rr=length(p*1.35);
      float halo=smoothstep(0.40,0.17,rr);
      float glowBoost = 0.12 + min(iGlow,2.0)*0.10;
      vec3 haloCol = mix(vec3(0.05,0.12,0.28), vec3(0.06,0.22,0.24), min(iGlow*0.4,1.0));
      col += haloCol*halo*halo*glowBoost;
    }

    // HDR bloom on bright env points (skipped at reduced quality) — gentle
    if(iQual>0.75){
      vec3 bloom=vec3(0.0);
      for(int i=0;i<6;i++){
        float a=float(i)*1.0472;
        vec2 off=vec2(cos(a),sin(a))*(2.5/iRes.y);
        vec3 rdo=normalize(vec3((p+off)*1.35,-1.0));
        vec3 e=envColor(rot*rdo);
        float el=dot(e,vec3(0.299,0.587,0.114));
        bloom += e*smoothstep(0.7,1.6,el);
      }
      col += bloom*0.08;
    }

    col *= 0.82;                          // lower exposure for a cinematic, moody feel
    col *= 1.0-0.45*dot(p,p);             // deeper vignette
    col = (col*(2.51*col+0.03))/(col*(2.43*col+0.59)+0.14);  // ACES-ish
    col = clamp(col,0.0,1.0);
    // gentle S-curve contrast for filmic depth
    col = col*col*(3.0-2.0*col);
    col = mix(col, col*col*(3.0-2.0*col), 0.25);
    col = pow(col, vec3(1.0/2.2));
    // animated film grain (subtle) + dither
    float grain=(hash21(uv*iRes+fract(iTime))-0.5)*0.02;
    col += grain;
    col += (hash21(uv*iRes)-0.5)/255.0;
    frag=vec4(col,1.0);
  }`;

  function sh(type,src){ const s=gl.createShader(type); gl.shaderSource(s,src); gl.compileShader(s);
    if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; }
  let prog;
  try{
    prog=gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER,VERT));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER,FRAG));
    gl.linkProgram(prog);
    if(!gl.getProgramParameter(prog,gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
  }catch(e){ console.warn('GL shader failed', e); return null; }

  gl.useProgram(prog);
  const quad=gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER,quad);
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1, 3,-1, -1,3]),gl.STATIC_DRAW);
  const loc=gl.getAttribLocation(prog,'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc,2,gl.FLOAT,false,0,0);

  const U={};
  for(const u of ['iRes','iTime','iOrbit','nRip','rip','ripStr','ripT','iPulse','iGlow','iQual'])
    U[u]=gl.getUniformLocation(prog,u);

  const MAXR=8;
  const rip=new Float32Array(MAXR*3), ripStr=new Float32Array(MAXR), ripT=new Float32Array(MAXR);
  let ripCount=0, ripHead=0;
  let dead=false, start=performance.now();

  // ---------- orbit physics: momentum + flick + damping + idle drift ----------
  let orbit=[0.0,0.0];          // current
  let orbitTarget=[0.0,0.0];    // grab target while dragging
  let vel=[0.0,0.0];            // angular velocity (rad/s) after release
  let dragging=false;
  let lastInteract=performance.now();

  // ---------- impact spring (jelly bounce) ----------
  let pulseT=-10;

  // ---------- adaptive quality ----------
  let qual=1.0, frameAcc=0, frameN=0, lastFrame=performance.now();

  function resize(){
    const dpr=Math.min(window.devicePixelRatio||1, 2);
    const w=Math.floor(canvas.clientWidth*dpr), h=Math.floor(canvas.clientHeight*dpr);
    if(canvas.width!==w||canvas.height!==h){ canvas.width=w; canvas.height=h; gl.viewport(0,0,w,h); }
  }

  function applyRot(v, ox, oy){
    let cx=Math.cos(ox), sx=Math.sin(ox);
    let x=cx*v[0]+sx*v[2], y=v[1], z=-sx*v[0]+cx*v[2];
    let cy=Math.cos(oy), sy=Math.sin(oy);
    let y2=cy*y - sy*z, z2=sy*y + cy*z;
    return [x, y2, z2];
  }

  // precise physics: ray-cast with current orbit so the ripple starts at the true tap point
  function addRipple(u,v,strength){
    const px=(u*canvas.clientWidth-0.5*canvas.clientWidth)/canvas.clientHeight;
    const py=(v*canvas.clientHeight-0.5*canvas.clientHeight)/canvas.clientHeight;
    let rd=[px*1.35,-py*1.35,-1.0]; const rl=Math.hypot(rd[0],rd[1],rd[2]); rd=[rd[0]/rl,rd[1]/rl,rd[2]/rl];
    let ro=[0,0,7.0];
    rd=applyRot(rd, orbit[0], orbit[1]);
    ro=applyRot(ro, orbit[0], orbit[1]);
    const b=ro[0]*rd[0]+ro[1]*rd[1]+ro[2]*rd[2];
    const c=ro[0]*ro[0]+ro[1]*ro[1]+ro[2]*ro[2]-1.0;
    const disc=b*b-c;
    let dir;
    if(disc>=0){ const t=-b-Math.sqrt(disc); dir=[ro[0]+rd[0]*t, ro[1]+rd[1]*t, ro[2]+rd[2]*t];
      const dl=Math.hypot(dir[0],dir[1],dir[2]); dir=[dir[0]/dl,dir[1]/dl,dir[2]/dl]; }
    else {
      const closest=[ro[0]-b*rd[0], ro[1]-b*rd[1], ro[2]-b*rd[2]];
      const cl=Math.hypot(closest[0],closest[1],closest[2])||1;
      dir=[closest[0]/cl, closest[1]/cl, closest[2]/cl];
    }
    const idx=ripHead*3;
    rip[idx]=dir[0]; rip[idx+1]=dir[1]; rip[idx+2]=dir[2];
    ripStr[ripHead]=Math.min(2.0, strength||1.0);
    ripT[ripHead]=(performance.now()-start)/1000;
    ripHead=(ripHead+1)%MAXR; ripCount=Math.min(MAXR, ripCount+1);
    pulseT=performance.now();          // sphere physically reacts
    lastInteract=performance.now();
  }
  function pulse(){ addRipple(0.5,0.5,1.2); }

  // drag lifecycle for momentum physics
  function beginDrag(){ dragging=true; vel=[0,0]; lastInteract=performance.now(); }
  function setPointer(dx,dy){ orbitTarget[0]=dx; orbitTarget[1]=Math.max(-1.1,Math.min(1.1,dy)); lastInteract=performance.now(); }
  function release(vx,vy){ dragging=false; vel=[vx,vy]; lastInteract=performance.now(); }

  function totalGlow(nowS){
    let g=0;
    for(let i=0;i<ripCount;i++){
      const age=nowS-ripT[i];
      if(age>=0&&age<3.8) g+=Math.exp(-age*0.85)*ripStr[i];
    }
    return g;
  }

  function loop(){
    if(dead) return;
    resize();
    const now=performance.now();
    const dt=Math.min(0.05,(now-lastFrame)/1000); lastFrame=now;
    const time=(now-start)/1000;

    // --- adaptive quality: distinguish GPU-can't-keep-up from healthy vsync cap ---
    // 60Hz vsync = ~16.6ms/frame is HEALTHY, not slow. Only reduce when we're clearly
    // missing frames (>22ms ≈ under 45fps). Restore when comfortably fast (<12ms ≈ 83fps+,
    // reachable on 120Hz ProMotion). On a 60Hz display we sit in the neutral band and
    // stay at full quality.
    frameAcc+=dt; frameN++;
    if(frameN>=60){
      const avg=frameAcc/frameN*1000;
      if(avg>22 && qual>0.5) qual=0.5;
      else if(avg<12 && qual<1.0) qual=1.0;
      frameAcc=0; frameN=0;
    }

    // --- orbit integration ---
    if(dragging){
      orbit[0]+=(orbitTarget[0]-orbit[0])*0.25;   // stiff grab
      orbit[1]+=(orbitTarget[1]-orbit[1])*0.25;
    } else {
      // momentum with exponential damping
      orbit[0]+=vel[0]*dt;
      orbit[1]=Math.max(-1.1,Math.min(1.1, orbit[1]+vel[1]*dt));
      const damp=Math.pow(0.045, dt);            // ~96%/s decay feel
      vel[0]*=damp; vel[1]*=damp;
      // idle drift: after 4s untouched, the cosmos slowly turns
      if(now-lastInteract>4000){ vel[0]+= (0.02-vel[0])*0.02; }
    }

    // --- impact spring: damped oscillation (jelly) ---
    const pa=(now-pulseT)/1000;
    const pulse = pa<1.2 ? 0.02*Math.exp(-pa*5.0)*Math.sin(pa*30.0) : 0.0;

    gl.useProgram(prog);
    gl.uniform2f(U.iRes, canvas.width, canvas.height);
    gl.uniform1f(U.iTime, time);
    gl.uniform2f(U.iOrbit, orbit[0], orbit[1]);
    gl.uniform1i(U.nRip, ripCount);
    gl.uniform3fv(U.rip, rip);
    gl.uniform1fv(U.ripStr, ripStr);
    gl.uniform1fv(U.ripT, ripT);
    gl.uniform1f(U.iPulse, pulse);
    gl.uniform1f(U.iGlow, totalGlow(time));
    gl.uniform1f(U.iQual, qual);
    gl.drawArrays(gl.TRIANGLES,0,3);
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);

  return { addRipple, pulse, setPointer, beginDrag, release,
           getOrbit(){ return [orbit[0], orbit[1]]; },
           getQuality(){ return qual; }, dispose(){ dead=true; } };
}
