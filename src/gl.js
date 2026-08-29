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

  // Fragment shader: raymarch a unit sphere, shade it, add travelling ripples from up to
  // 8 recent click points, and render a starfield volume with parallax behind it.
  const FRAG = `#version 300 es
  precision highp float;
  in vec2 uv; out vec4 frag;
  uniform vec2  iRes;
  uniform float iTime;
  uniform vec2  iOrbit;        // drag orbit (yaw,pitch)
  uniform int   nRip;
  uniform vec3  rip[8];        // xy = sphere-surface point (normalized dir), z = birth time
  uniform float ripStr[8];

  // hash / noise for stars
  float hash(vec3 p){ p=fract(p*0.3183099+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }

  mat3 rotY(float a){ float c=cos(a),s=sin(a); return mat3(c,0,s, 0,1,0, -s,0,c); }
  mat3 rotX(float a){ float c=cos(a),s=sin(a); return mat3(1,0,0, 0,c,-s, 0,s,c); }

  // starfield: sample along the ray through a few parallax layers
  vec3 stars(vec3 rd, vec3 ro){
    vec3 col=vec3(0.);
    for(int L=0; L<4; L++){
      float depth = 5.0 + float(L)*7.0;
      vec3 pos = ro + rd*depth;
      vec3 cell = floor(pos*0.9);
      float h = hash(cell + float(L)*7.3);
      if(h > 0.955){
        vec3 c2 = (fract(pos*0.9)-0.5);
        float d = length(c2);
        float star = smoothstep(0.09,0.0,d);
        float tw = 0.55 + 0.45*sin(iTime*1.5 + h*40.0);
        vec3 tint = mix(vec3(0.55,0.72,1.0), vec3(1.0,0.92,0.82), h);
        col += star * tw * tint * (0.9 - float(L)*0.14);
      }
    }
    return col;
  }

  // sphere intersect
  bool hitSphere(vec3 ro, vec3 rd, float r, out float t, out vec3 n, out vec3 pos){
    float b = dot(ro,rd); float c = dot(ro,ro)-r*r;
    float h = b*b - c; if(h<0.0) return false;
    h=sqrt(h); t = -b-h; if(t<0.0) return false;
    pos = ro + rd*t; n = normalize(pos); return true;
  }

  void main(){
    vec2 p = (uv*iRes - 0.5*iRes)/iRes.y;   // aspect-correct, center 0
    vec3 ro = vec3(0.0,0.0,7.0);
    vec3 rd = normalize(vec3(p*1.35, -1.0));

    // orbit whole scene by drag
    mat3 rot = rotY(iOrbit.x) * rotX(iOrbit.y);
    vec3 rdR = rot*rd; vec3 roR = rot*ro;

    vec3 col = stars(rdR, roR);

    float t; vec3 n, pos;
    if(hitSphere(roR, rdR, 1.0, t, n, pos)){
      // base sphere shading (dark, glassy)
      vec3 ld = normalize(vec3(0.6,0.8,0.6));
      float diff = max(dot(n,ld),0.0);
      float fres = pow(1.0-max(dot(n,-rdR),0.0), 3.0);
      vec3 base = mix(vec3(0.03,0.04,0.07), vec3(0.10,0.12,0.20), diff);

      // ripples: each is a ring expanding across the surface from a click point (dir)
      float ripple=0.0;
      for(int i=0;i<8;i++){
        if(i>=nRip) break;
        vec3 c = normalize(rip[i]);
        float ang = acos(clamp(dot(n,c),-1.0,1.0));  // geodesic distance on sphere
        float age = iTime - rip[i].z;
        if(age<0.0 || age>2.2) continue;
        float speed = 2.4;
        float front = age*speed;
        float d = ang - front;
        float ring = exp(-40.0*d*d) * exp(-age*1.6);  // gaussian ring, decaying
        ripple += ring * ripStr[i];
      }
      vec3 rc = vec3(0.35,0.9,1.0) * ripple * 2.2;

      col = base + fres*vec3(0.25,0.5,0.9)*0.9 + rc;
      // subtle inner glow
      col += vec3(0.02,0.05,0.09);
    } else {
      // tight atmospheric halo hugging the sphere silhouette only
      float rr = length(p*1.35);
      float halo = smoothstep(0.32,0.14,rr);
      col += vec3(0.2,0.45,0.9) * halo * 0.12;
    }

    // vignette + gamma
    col *= 1.0 - 0.35*dot(p,p);
    col = pow(max(col,0.0), vec3(0.85));
    frag = vec4(col, 1.0);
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
    rip:gl.getUniformLocation(prog,'rip'), ripStr:gl.getUniformLocation(prog,'ripStr') };

  const MAXR=8;
  const rip=new Float32Array(MAXR*3), ripStr=new Float32Array(MAXR);
  let ripCount=0, ripHead=0;
  let orbit=[0.0,0.0], orbitTarget=[0.0,0.0];
  let dead=false, start=performance.now();

  function resize(){
    const dpr=Math.min(window.devicePixelRatio||1, 2);
    const w=Math.floor(canvas.clientWidth*dpr), h=Math.floor(canvas.clientHeight*dpr);
    if(canvas.width!==w||canvas.height!==h){ canvas.width=w; canvas.height=h; gl.viewport(0,0,w,h); }
  }

  // Convert a screen click (u,v in 0..1) into a direction on the sphere surface, roughly.
  function addRipple(u,v,strength){
    // reconstruct the ray, intersect sphere in JS to get the surface dir
    const px=(u*canvas.clientWidth - 0.5*canvas.clientWidth)/canvas.clientHeight;
    const py=(v*canvas.clientHeight - 0.5*canvas.clientHeight)/canvas.clientHeight;
    // rd (note: uv v is bottom-up in GL; our u,v come top-down so flip py). Match shader FOV *1.35.
    const rd=[px*1.35, -py*1.35, -1.0]; const rl=Math.hypot(...rd); rd[0]/=rl; rd[1]/=rl; rd[2]/=rl;
    const ro=[0,0,7.0];
    const b=ro[0]*rd[0]+ro[1]*rd[1]+ro[2]*rd[2];
    const c=ro[0]*ro[0]+ro[1]*ro[1]+ro[2]*ro[2]-1.0;
    let dir;
    const disc=b*b-c;
    if(disc>=0){ const t=-b-Math.sqrt(disc); dir=[ro[0]+rd[0]*t, ro[1]+rd[1]*t, ro[2]+rd[2]*t]; }
    else { dir=[rd[0],rd[1],rd[2]]; } // missed sphere → use ray dir (edge ripple)
    // apply inverse orbit so the ripple sticks to where the user clicked in view space
    const idx=ripHead*3;
    rip[idx]=dir[0]; rip[idx+1]=dir[1]; rip[idx+2]=(performance.now()-start)/1000;
    ripStr[ripHead]=Math.min(2.0, strength||1.0);
    ripHead=(ripHead+1)%MAXR; ripCount=Math.min(MAXR, ripCount+1);
  }
  function pulse(){ addRipple(0.5,0.5,1.2); }
  function setPointer(dx,dy){ orbitTarget[0]=dx; orbitTarget[1]=dy; }

  function loop(){
    if(dead) return;
    resize();
    const time=(performance.now()-start)/1000;
    // ease orbit toward target (inertia)
    orbit[0]+=(orbitTarget[0]-orbit[0])*0.08;
    orbit[1]+=(orbitTarget[1]-orbit[1])*0.08;
    gl.useProgram(prog);
    gl.uniform2f(U.iRes, canvas.width, canvas.height);
    gl.uniform1f(U.iTime, time);
    gl.uniform2f(U.iOrbit, orbit[0], orbit[1]);
    gl.uniform1i(U.nRip, ripCount);
    gl.uniform3fv(U.rip, rip);
    gl.uniform1fv(U.ripStr, ripStr);
    gl.drawArrays(gl.TRIANGLES,0,3);
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);

  return { addRipple, pulse, setPointer, dispose(){ dead=true; } };
}
