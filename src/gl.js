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
  uniform vec2  iOrbit;
  uniform int   nRip;
  uniform vec3  rip[8];
  uniform float ripStr[8];
  uniform float ripT[8];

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

  // Directional environment: deep-space nebula + multi-layer stars, sampled by a direction.
  // Reused BOTH for the background AND for the sphere's reflections (that's the next-gen jump).
  vec3 envColor(vec3 dir){
    vec3 col=vec3(0.0);
    // layered nebula with color variation
    float n1=fbm(dir*2.0 + vec3(0.0,0.0,iTime*0.008));
    float n2=fbm(dir*4.3 + vec3(7.0,3.0,-iTime*0.006));
    float n3=fbm(dir*1.1 + vec3(-4.0,9.0,iTime*0.004));
    col += smoothstep(0.55,0.95,n1) * vec3(0.05,0.09,0.18) * 0.75;
    col += smoothstep(0.65,1.0,n2)  * vec3(0.13,0.05,0.17) * 0.55;
    col += smoothstep(0.6,1.0,n3) * vec3(0.03,0.12,0.14) * 0.45;
    // deep base tint gradient
    col += mix(vec3(0.004,0.006,0.012), vec3(0.01,0.02,0.04), dir.y*0.5+0.5);
    // stars: several density layers with round cores + soft glow + chromatic twinkle
    for(int L=0; L<7; L++){
      float fl=float(L);
      float scale=10.0+fl*15.0;
      vec3 d=dir;
      d.xy += vec2(sin(iTime*0.015+fl), cos(iTime*0.012+fl))*0.0015*(fl+1.0);
      vec3 pos=d*scale;
      vec3 cell=floor(pos), f=fract(pos);
      float h=hash(cell+fl*23.1);
      if(h>0.986-fl*0.003){
        vec2 jit=(vec2(hash(cell+1.7),hash(cell+3.9))-0.5)*0.7;
        float dd=length(f.xy-0.5-jit);
        float core=smoothstep(0.06,0.0,dd);
        float glow=smoothstep(0.4,0.0,dd)*0.18;
        float tw=0.55+0.45*sin(iTime*(0.8+h*2.5)+h*80.0);
        vec3 tint=mix(vec3(0.6,0.75,1.0), vec3(1.0,0.8,0.6), hash(cell+6.2));
        col += (core*2.2+glow)*tw*tint*(1.0-fl*0.10);
      }
    }
    return col;
  }

  bool hitSphere(vec3 ro, vec3 rd, float r, out float t, out vec3 n, out vec3 pos){
    float b=dot(ro,rd); float c=dot(ro,ro)-r*r; float h=b*b-c; if(h<0.0) return false;
    h=sqrt(h); t=-b-h; if(t<0.0) return false; pos=ro+rd*t; n=normalize(pos); return true;
  }

  // GGX-ish specular
  float dGGX(float ndh, float rough){ float a=rough*rough; float a2=a*a; float d=(ndh*ndh)*(a2-1.0)+1.0; return a2/(PI*d*d); }
  float gSchlick(float ndv, float k){ return ndv/(ndv*(1.0-k)+k); }
  vec3 fresnelSchlick(float ct, vec3 f0){ return f0 + (1.0-f0)*pow(1.0-ct,5.0); }

  vec3 shadeSphere(vec3 n, vec3 V, vec3 objN, vec3 rdR, mat3 rot){
    // two lights for cinematic key+rim (defined in VIEW space, rotated into object space
    // so lighting stays fixed to the camera while the sphere orbits)
    vec3 L1=rot*normalize(vec3(0.35,0.45,0.82));  // key toward viewer
    vec3 L2=rot*normalize(vec3(-0.7,0.1,0.4));     // rim (cool, side)
    vec3 baseAlbedo=vec3(0.20,0.26,0.40);
    float rough=0.38;
    vec3 F0=vec3(0.11);

    vec3 col=vec3(0.0);
    // --- environment reflection: mirror the starfield (softened) ---
    vec3 R=reflect(-V,n);
    vec3 envRefl=envColor(R)*0.8;
    float ndv=max(dot(n,V),0.0);
    vec3 F=fresnelSchlick(ndv,F0);
    vec3 envDiff=envColor(n)*0.5;

    // --- analytic lights (PBR-ish) with stronger key so it's clearly lit ---
    for(int i=0;i<2;i++){
      vec3 L = i==0?L1:L2;
      vec3 lc = i==0?vec3(1.0,0.96,0.88):vec3(0.45,0.62,1.0);
      float lint = i==0?1.8:0.8;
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
    // ambient fill so the dark side isn't pure black
    col += baseAlbedo*(envDiff + vec3(0.06,0.08,0.13));
    col += F*envRefl*0.9;                     // reflected universe
    // fresnel rim glow (iridescent)
    float rim=pow(1.0-ndv,3.5);
    col += rim*mix(vec3(0.15,0.4,0.85),vec3(0.5,0.25,0.7),0.5+0.5*sin(iTime*0.5))*0.6;
    return col;
  }

  void main(){
    vec2 p=(uv*iRes-0.5*iRes)/iRes.y;
    vec3 ro=vec3(0.0,0.0,7.0); vec3 rd=normalize(vec3(p*1.35,-1.0));
    mat3 rot=rotY(iOrbit.x)*rotX(iOrbit.y);
    vec3 rdR=rot*rd; vec3 roR=rot*ro;

    vec3 col=envColor(rdR);

    float t; vec3 n, pos;
    if(hitSphere(roR,rdR,1.0,t,n,pos)){
      vec3 V=-rdR;
      col = shadeSphere(n,V,pos,rdR,rot);

      // --- bioluminescent ripples (soft, HDR so bloom picks them up) ---
      float bio=0.0;
      for(int i=0;i<8;i++){
        if(i>=nRip) break;
        vec3 c=normalize(rip[i]);
        float ang=acos(clamp(dot(n,c),-1.0,1.0));
        float age=iTime-ripT[i];
        if(age<0.0||age>3.4) continue;
        float front=age*1.3;
        float d=ang-front;
        float ring=exp(-24.0*d*d);
        float trail=0.4*exp(-11.0*(d+0.26)*(d+0.26));
        float env=exp(-age*0.9)*smoothstep(0.0,0.12,age);
        bio+=(ring+trail)*env*ripStr[i];
      }
      vec3 bioCol=mix(vec3(0.15,0.75,0.68),vec3(0.35,1.0,0.8),0.5+0.5*sin(iTime*0.6));
      col += bioCol*bio*2.2 + bioCol*bio*bio*0.5;    // HDR-bright core -> bloom below
    } else {
      // atmospheric bloom-halo hugging the silhouette
      float rr=length(p*1.35);
      float halo=smoothstep(0.42,0.16,rr);
      col += vec3(0.08,0.2,0.45)*halo*halo*0.35;
    }

    // --- cheap HDR bloom: sample env brightness around the pixel and add glow ---
    // (single-pass approximate bloom — lifts bright stars/ripples into soft light)
    float lum=dot(col,vec3(0.299,0.587,0.114));
    vec3 bloom=vec3(0.0);
    for(int i=0;i<6;i++){
      float a=float(i)*1.0472;
      vec2 off=vec2(cos(a),sin(a))*(2.5/iRes.y);
      vec2 sp=(p+off);
      vec3 rdo=normalize(vec3(sp*1.35,-1.0));
      vec3 e=envColor(rot*rdo);
      float el=dot(e,vec3(0.299,0.587,0.114));
      bloom += e*smoothstep(0.6,1.4,el);
    }
    col += bloom*0.16;

    // vignette
    col*=1.0-0.30*dot(p,p);
    // ACES-ish filmic tonemap (the cinematic curve)
    col = (col*(2.51*col+0.03))/(col*(2.43*col+0.59)+0.14);
    col = clamp(col,0.0,1.0);
    // gamma
    col = pow(col, vec3(1.0/2.2));
    // dithering to kill banding (next-gen smoothness)
    float dith=(hash21(uv*iRes)-0.5)/255.0;
    col += dith;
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
