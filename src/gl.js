// Nothing — WebGL2 renderer: 3D sphere with click-point ripple physics + draggable
// parallax star volume. Runs its own rAF loop; the click handler only pushes a ripple
// source into a small ring buffer (never touches GL directly) so the click path stays fast.
//
// Exposes: initGL(canvas) -> { addRipple(u,v,strength), setPointer(dx,dy), pulse(), dispose() }
//   addRipple(u,v): u,v in 0..1 screen space of the click; converted to sphere hit-point.
//   setPointer(dx,dy): parallax/orbit offset in radians (drag).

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
  uniform vec2  iOrbit;        // drag orbit (yaw,pitch)
  uniform int   nRip;
  uniform vec3  rip[8];        // xyz = sphere-surface point (object space), unused .w
  uniform float ripStr[8];
  uniform float ripT[8];       // birth time of each ripple

  float hash(vec3 p){ p=fract(p*0.3183099+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
  float hash21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
  // value noise for nebula
  float vnoise(vec3 x){
    vec3 i=floor(x), f=fract(x); f=f*f*(3.-2.*f);
    float n=i.x+i.y*57.+i.z*113.;
    float a=hash(vec3(n)),b=hash(vec3(n+1.)),c=hash(vec3(n+57.)),d=hash(vec3(n+58.));
    float e=hash(vec3(n+113.)),g=hash(vec3(n+114.)),h=hash(vec3(n+170.)),ii=hash(vec3(n+171.));
    return mix(mix(mix(a,b,f.x),mix(c,d,f.x),f.y),mix(mix(e,g,f.x),mix(h,ii,f.x),f.y),f.z);
  }
  float fbm(vec3 p){ float v=0.,a=.5; for(int i=0;i<4;i++){ v+=a*vnoise(p); p*=2.03; a*=.5; } return v; }

  mat3 rotY(float a){ float c=cos(a),s=sin(a); return mat3(c,0,s, 0,1,0, -s,0,c); }
  mat3 rotX(float a){ float c=cos(a),s=sin(a); return mat3(1,0,0, 0,c,-s, 0,s,c); }

  // Deep, vast starfield — many layers with parallax + slow drift, plus a faint nebula.
  vec3 universe(vec3 rd){
    vec3 col=vec3(0.);
    // faint nebula bands from fbm along the ray direction
    float neb = fbm(rd*2.2 + vec3(0.0,0.0,iTime*0.01));
    neb = smoothstep(0.55,0.95,neb);
    col += neb * vec3(0.05,0.09,0.16) * 0.7;
    float neb2 = fbm(rd*3.7 + vec3(10.0,5.0,-iTime*0.008));
    col += smoothstep(0.6,1.0,neb2) * vec3(0.10,0.05,0.14) * 0.5;
    // star layers
    for(int L=0; L<6; L++){
      float fl=float(L);
      float scale = 8.0 + fl*13.0;
      vec3 dir = rd;
      // slow drift so the universe feels alive
      dir.xy += vec2(sin(iTime*0.02+fl), cos(iTime*0.015+fl))*0.002*(fl+1.0);
      vec3 pos = dir*scale;
      vec3 cell=floor(pos); vec3 f=fract(pos);
      float h=hash(cell+fl*19.7);
      float thresh = 0.982 - fl*0.004;
      if(h>thresh){
        vec2 sub=f.xy-0.5;
        // star position jitter within cell
        vec2 jitter=(vec2(hash(cell+1.3),hash(cell+2.7))-0.5)*0.6;
        float d=length(sub-jitter);
        float core=smoothstep(0.10,0.0,d);
        float glow=smoothstep(0.35,0.0,d)*0.25;
        float tw=0.6+0.4*sin(iTime*(1.0+h*2.0)+h*60.0);
        vec3 tint=mix(vec3(0.6,0.75,1.0),vec3(1.0,0.85,0.7),hash(cell+5.1));
        float bright=(core+glow)*tw*(1.0-fl*0.12);
        col += bright*tint;
      }
    }
    return col;
  }

  bool hitSphere(vec3 ro, vec3 rd, float r, out float t, out vec3 n, out vec3 pos){
    float b=dot(ro,rd); float c=dot(ro,ro)-r*r; float h=b*b-c; if(h<0.0) return false;
    h=sqrt(h); t=-b-h; if(t<0.0) return false; pos=ro+rd*t; n=normalize(pos); return true;
  }

  void main(){
    vec2 p=(uv*iRes-0.5*iRes)/iRes.y;
    vec3 ro=vec3(0.0,0.0,7.0); vec3 rd=normalize(vec3(p*1.35,-1.0));
    mat3 rot=rotY(iOrbit.x)*rotX(iOrbit.y);
    vec3 rdR=rot*rd; vec3 roR=rot*ro;

    vec3 col=universe(rdR);

    float t; vec3 n, pos;
    if(hitSphere(roR,rdR,1.0,t,n,pos)){
      // --- realistic dark glassy sphere ---
      vec3 V=-rdR;
      vec3 ld=normalize(vec3(0.55,0.7,0.5));
      float diff=max(dot(n,ld),0.0);
      float fres=pow(1.0-max(dot(n,V),0.0),3.5);
      // specular highlight
      vec3 H=normalize(ld+V); float spec=pow(max(dot(n,H),0.0),60.0);
      // subtle surface micro-detail
      float detail=fbm(n*6.0+vec3(0.0,0.0,iTime*0.03))*0.06;
      vec3 base=mix(vec3(0.015,0.02,0.035), vec3(0.05,0.07,0.12), diff);
      base += detail*vec3(0.1,0.15,0.25);

      // --- bioluminescent ripples: soft, organic, deep-sea glow ---
      float bio=0.0;
      for(int i=0;i<8;i++){
        if(i>=nRip) break;
        vec3 c=normalize(rip[i]);
        float ang=acos(clamp(dot(n,c),-1.0,1.0));   // geodesic distance from tap point
        float age=iTime-ripT[i];
        if(age<0.0||age>3.2) continue;
        float speed=1.35;                            // slower, gentler propagation
        float front=age*speed;
        float d=ang-front;
        // soft-but-visible ring (leading + faint trailing); wide enough to feel organic
        float ring=exp(-22.0*d*d);
        float trail=0.4*exp(-10.0*(d+0.28)*(d+0.28));
        float envelope=exp(-age*0.95) * smoothstep(0.0,0.12,age); // fade in then out
        bio += (ring+trail)*envelope*ripStr[i];
      }
      // bioluminescent color: cool cyan-green, subsurface-ish, never harsh
      vec3 bioCol = mix(vec3(0.12,0.62,0.6), vec3(0.3,0.95,0.78), 0.5+0.5*sin(iTime*0.7));
      // visible glow but soft — bioluminescent, not neon
      vec3 rc = bioCol * bio * 1.7;
      // subsurface bleed: ripple lifts nearby base subtly
      rc += bioCol * bio*bio * 0.3;

      col = base + fres*vec3(0.12,0.28,0.5)*0.7 + spec*vec3(0.4,0.6,0.9)*0.5 + rc;
      col += vec3(0.01,0.02,0.04); // faint ambient
    } else {
      float rr=length(p*1.35);
      float halo=smoothstep(0.34,0.15,rr);
      col += vec3(0.10,0.25,0.5)*halo*0.10;
    }

    col*=1.0-0.28*dot(p,p);          // vignette
    col=col/(col+vec3(0.8));         // filmic-ish tonemap for high-quality range
    col=pow(max(col,0.0),vec3(0.9)); // gamma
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

  const U={ iRes:gl.getUniformLocation(prog,'iRes'), iTime:gl.getUniformLocation(prog,'iTime'),
    iOrbit:gl.getUniformLocation(prog,'iOrbit'), nRip:gl.getUniformLocation(prog,'nRip'),
    rip:gl.getUniformLocation(prog,'rip'), ripStr:gl.getUniformLocation(prog,'ripStr'),
    ripT:gl.getUniformLocation(prog,'ripT') };

  const MAXR=8;
  const rip=new Float32Array(MAXR*3), ripStr=new Float32Array(MAXR), ripT=new Float32Array(MAXR);
  let ripCount=0, ripHead=0;
  let orbit=[0.0,0.0], orbitTarget=[0.0,0.0];
  let dead=false, start=performance.now();

  function resize(){
    const dpr=Math.min(window.devicePixelRatio||1, 2);
    const w=Math.floor(canvas.clientWidth*dpr), h=Math.floor(canvas.clientHeight*dpr);
    if(canvas.width!==w||canvas.height!==h){ canvas.width=w; canvas.height=h; gl.viewport(0,0,w,h); }
  }

  // rotation helpers (match the shader's rotY(orbit.x)*rotX(orbit.y))
  function applyRot(v, ox, oy){
    // rotY(ox)
    let cx=Math.cos(ox), sx=Math.sin(ox);
    let x=cx*v[0]+sx*v[2], y=v[1], z=-sx*v[0]+cx*v[2];
    // rotX(oy)
    let cy=Math.cos(oy), sy=Math.sin(oy);
    let y2=cy*y - sy*z, z2=sy*y + cy*z;
    return [x, y2, z2];
  }

  // Precise physics: cast the screen ray, apply the SAME orbit rotation the shader uses
  // (rot = rotY(ox)*rotX(oy)), intersect the unit sphere, and store the object-space hit
  // point. The shader then measures geodesic distance from that exact point → the ripple
  // originates from precisely where the finger touched the sphere, orbit included.
  function addRipple(u,v,strength){
    const px=(u*canvas.clientWidth-0.5*canvas.clientWidth)/canvas.clientHeight;
    const py=(v*canvas.clientHeight-0.5*canvas.clientHeight)/canvas.clientHeight;
    let rd=[px*1.35,-py*1.35,-1.0]; const rl=Math.hypot(rd[0],rd[1],rd[2]); rd=[rd[0]/rl,rd[1]/rl,rd[2]/rl];
    let ro=[0,0,7.0];
    // rotate ray into object space exactly like the shader
    rd=applyRot(rd, orbit[0], orbit[1]);
    ro=applyRot(ro, orbit[0], orbit[1]);
    const b=ro[0]*rd[0]+ro[1]*rd[1]+ro[2]*rd[2];
    const c=ro[0]*ro[0]+ro[1]*ro[1]+ro[2]*ro[2]-1.0;
    const disc=b*b-c;
    let dir;
    if(disc>=0){ const t=-b-Math.sqrt(disc); dir=[ro[0]+rd[0]*t, ro[1]+rd[1]*t, ro[2]+rd[2]*t];
      const dl=Math.hypot(dir[0],dir[1],dir[2]); dir=[dir[0]/dl,dir[1]/dl,dir[2]/dl]; }
    else {
      // missed sphere: project the ray onto the nearest surface point (closest approach dir)
      const closest=[ro[0]-b*rd[0], ro[1]-b*rd[1], ro[2]-b*rd[2]];
      const cl=Math.hypot(closest[0],closest[1],closest[2])||1;
      dir=[closest[0]/cl, closest[1]/cl, closest[2]/cl];
    }
    const idx=ripHead*3;
    rip[idx]=dir[0]; rip[idx+1]=dir[1]; rip[idx+2]=dir[2];
    ripStr[ripHead]=Math.min(2.0, strength||1.0);
    ripT[ripHead]=(performance.now()-start)/1000;
    ripHead=(ripHead+1)%MAXR; ripCount=Math.min(MAXR, ripCount+1);
  }
  function pulse(){ addRipple(0.5,0.5,1.2); }
  function setPointer(dx,dy){ orbitTarget[0]=dx; orbitTarget[1]=dy; }

  function loop(){
    if(dead) return;
    resize();
    const time=(performance.now()-start)/1000;
    orbit[0]+=(orbitTarget[0]-orbit[0])*0.08;
    orbit[1]+=(orbitTarget[1]-orbit[1])*0.08;
    gl.useProgram(prog);
    gl.uniform2f(U.iRes, canvas.width, canvas.height);
    gl.uniform1f(U.iTime, time);
    gl.uniform2f(U.iOrbit, orbit[0], orbit[1]);
    gl.uniform1i(U.nRip, ripCount);
    gl.uniform3fv(U.rip, rip);
    gl.uniform1fv(U.ripStr, ripStr);
    gl.uniform1fv(U.ripT, ripT);
    gl.drawArrays(gl.TRIANGLES,0,3);
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);

  return { addRipple, pulse, setPointer, dispose(){ dead=true; } };
}
