// Coastal City - loading, materials and drawing. World is Z-up, 1 unit = 1 metre.
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
export const SUN = new THREE.Vector3(.4126, -.589, .695).normalize();

export async function loadPack(url, total, onProgress) {
  const r = await fetch(url); if (!r.ok) throw new Error('Could not download the city (' + r.status + ')');
  const parts = []; let got = 0;
  if (r.body && r.body.getReader) {
    const rd = r.body.getReader();
    for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; onProgress(Math.min(1, got / total), got); }
  } else { const b = new Uint8Array(await r.arrayBuffer()); parts.push(b); }
  // city.json is a list of base64 pieces of one gzip file
  const pieces = JSON.parse(await new Blob(parts).text()).map(t => { const b = atob(t), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; });
  const blob = new Blob(pieces); const head = new Uint8Array(await blob.slice(0, 2).arrayBuffer());
  let buf;
  if (head[0] === 0x1f && head[1] === 0x8b) {
    if (self.DecompressionStream) buf = await new Response(blob.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    else { const { gunzipSync } = await import('https://cdn.jsdelivr.net/npm/fflate@0.8.2/esm/browser.js'); const u = gunzipSync(new Uint8Array(await blob.arrayBuffer())); buf = u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength); }
  } else buf = await blob.arrayBuffer();
  const n = new DataView(buf).getUint32(0, true), H = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), base = 4 + n;
  const get = (T, [o, c]) => new T(buf, base + o, c);
  return { H, get };
}

// ---------- one shader draws every surface: windows, roads, glass, glow, paint
const VERT_HEAD = `
attribute vec4 acol; attribute vec2 auv;
varying vec3 vC; varying vec2 vU; varying vec3 vW; flat varying float vM;
#ifdef INST
attribute vec3 icol; attribute float iph; uniform float uTime;
#endif
`;
const VERT_BODY = `
vM = floor(acol.a*255.+.5); vC = acol.rgb*acol.rgb; vU = auv;
#ifdef INST
 if (vM==17.) vC = icol; else if (vM>=10.&&vM<17.) vC *= icol;
 #ifdef WALK
  float sw = sin(uTime*5.5+iph*40.)*step(.001,iph); float sd = sign(position.y);
  if (position.z<.84) transformed.x += sw*sd*.42*(.84-position.z);
  else if (abs(position.y)>.215 && position.z<1.42) transformed.x -= sw*sd*.4*(1.42-position.z);
 #endif
 vW = (modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;
#else
 vW = (modelMatrix*vec4(transformed,1.)).xyz;
#endif
`;
const FRAG_HEAD = `
varying vec3 vC; varying vec2 vU; varying vec3 vW; flat varying float vM; uniform vec3 uSun; uniform float uRefl,uWet,uSnow,uCloud;
float h21(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
vec3 skyCol(vec3 d){ float z=max(d.z,0.); vec3 c=mix(vec3(.72,.82,.90),vec3(.16,.36,.68),pow(z,.55)); c=mix(c,vec3(.50,.54,.58),uCloud*.85); c=mix(vec3(.34,.38,.40),c,smoothstep(-.12,.04,d.z)); return c+(1.-uCloud)*vec3(1.,.8,.5)*pow(max(dot(d,uSun),0.),60.)*.6; }
float box1(float x,float a,float b,float w){ return smoothstep(a-w,a+w,x)*(1.-smoothstep(b-w,b+w,x)); }
vec3 gEm; float gRe;
vec3 surf(){
  float m=vM; vec3 c=vC; gEm=vec3(0.); gRe=0.;
  if(m>=10.&&m<17.){
    float bay,fl,mu,lo,hi,lit=.05,re=.55; vec3 g;
    if(m<10.5){bay=1.6;fl=3.8;mu=.05;lo=.10;hi=.97;g=vec3(.16,.27,.34);re=.75;lit=.03;}
    else if(m<11.5){bay=2.2;fl=4.;mu=.04;lo=.16;hi=.98;g=vec3(.10,.25,.40);re=.75;lit=.03;}
    else if(m<12.5){bay=3.;fl=3.5;mu=.27;lo=.25;hi=.78;g=vec3(.10,.14,.17);re=.35;}
    else if(m<13.5){bay=2.6;fl=3.7;mu=.24;lo=.18;hi=.84;g=vec3(.12,.16,.19);re=.35;}
    else if(m<14.5){bay=4.2;fl=3.3;mu=.13;lo=.30;hi=.80;g=vec3(.12,.24,.28);re=.4;}
    else if(m<15.5){bay=4.5;fl=3.3;mu=.05;lo=.28;hi=.98;g=vec3(.14,.26,.32);re=.5;}
    else {bay=5.;fl=4.6;mu=.06;lo=.10;hi=.72;g=vec3(.16,.20,.22);lit=.35;re=.4;}
    vec2 p=vec2(vU.x/bay,vU.y/fl), f=fract(p), w=clamp(fwidth(p),0.0001,.5);
    float k=box1(f.x,mu,1.-mu,w.x*.7)*box1(f.y,lo,hi,w.y*.7), avg=(1.-2.*mu)*(hi-lo), far=smoothstep(.3,.9,max(w.x,w.y)); k=mix(k,avg,far);
    float r=mix(h21(floor(p)),.5,far); c=mix(c*(.93+.07*vn(vU*.4)),g*mix(.45,1.1,r),k); gRe=re*k; gEm=vec3(1.,.72,.38)*k*step(r,lit)*.55*(1.-far);
  } else if(m<.5) c*=.94+.12*vn(vW.xy*.35+vW.z*.3);
  else if(m<1.5) c*=.78+.44*vn(vW.xy*.16+vW.z*.2)*(.7+.6*vn(vW.xy*1.7));
  else if(m<2.5) gRe=.16; else if(m<3.5) gRe=.55; else if(m<4.5) gRe=.22;
  else if(m<5.5){ c=vec3(.035,.05,.06); gRe=.62; }
  else if(m<6.5){ gEm=c*1.25; c*=.4; }
  else if(m<7.5){
    float a=abs(vU.x), w=max(fwidth(vU.x),.002), v=vU.y; float dash=step(fract(v/12.),.4);
    float wh=max((1.-smoothstep(.011,.011+w,abs(a-.47)))*dash,1.-smoothstep(.009,.009+w,abs(a-.93))), ye=1.-smoothstep(.011,.011+w,abs(a-.025)); float fd=1.-smoothstep(.02,.12,w);
    c=vec3(.052+.036*vn(vW.xy*.12)+.012*vn(vW.xy*2.)); c=mix(c,vec3(.62),wh*fd); c=mix(c,vec3(.7,.42,.04),ye*fd);
  } else if(m<8.5){ c=vec3(.03,.40,.48); gRe=.3; }
  else if(m<9.5) c*=.62+.5*vn(vW.xy*.022)+.34*vn(vW.xy*.35);
  else if(m<17.5) gRe=.2; else if(m<18.5){ c=vec3(.7,.86,.9); gRe=.5; }
  #ifndef INDOOR
  if((uWet>.01||uSnow>.01)&&m!=4.&&m!=6.&&m!=18.){ vec3 gn=normalize(cross(dFdx(vW),dFdy(vW))); float u=smoothstep(.55,.9,abs(gn.z)); float pd=smoothstep(.56,.80,vn(vW.xy*.31)*.7+vn(vW.xy*1.1)*.3);
    c*=1.-uWet*(.22+.22*u); gRe=max(gRe,uWet*u*(.07+.34*pd)); float sn=smoothstep(.25,.6,uSnow*u*(.75+.5*vn(vW.xy*.5))); if(m>6.5&&m<7.5) sn*=.55; c=mix(c,vec3(.82,.86,.92),sn); gRe*=1.-sn; }
  #endif
  return c;
}
`;
export const U = { uTime: { value: 0 }, uSun: { value: SUN }, uRefl: { value: 1 }, uWet: { value: 0 }, uSnow: { value: 0 }, uCloud: { value: 0 }, uWave: { value: 1 } };
export function makeMat({ inst = false, walk = false, clear = false, flat = true, indoor = false } = {}) {
  const m = new THREE.MeshLambertMaterial({ flatShading: flat, side: THREE.DoubleSide, transparent: clear, opacity: clear ? .22 : 1, depthWrite: !clear });
  m.defines = {}; if (inst) m.defines.INST = 1; if (walk) m.defines.WALK = 1; if (indoor) m.defines.INDOOR = 1;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = VERT_HEAD + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + VERT_BODY);
    s.fragmentShader = FRAG_HEAD + s.fragmentShader
      .replace('#include <color_fragment>', 'diffuseColor.rgb = surf();')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += gEm;')
      .replace('#include <opaque_fragment>', `if(gRe>0.){ vec3 wn=inverseTransformDirection(normal,viewMatrix), vd=normalize(vW-cameraPosition); float fr=pow(1.-max(dot(-vd,wn),0.),4.); outgoingLight=mix(outgoingLight,skyCol(reflect(vd,wn))*.8,clamp(gRe*(.45+.75*fr),0.,.92)*uRefl); }\n#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'cc' + (inst ? 1 : 0) + (walk ? 1 : 0) + (clear ? 1 : 0) + (flat ? 1 : 0) + (indoor ? 1 : 0);
  return m;
}
export function geoFrom(get, d, normals) {
  const g = new THREE.BufferGeometry(), p = get(Float32Array, d.p);
  g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('auv', new THREE.BufferAttribute(get(Float32Array, d.u), 2)); g.setAttribute('acol', new THREE.BufferAttribute(get(Uint8Array, d.c), 4, true));
  if (normals && d.n) g.setAttribute('normal', new THREE.BufferAttribute(get(Int8Array, d.n), 3, true));
  g.setIndex(new THREE.BufferAttribute(get(Uint32Array, d.i), 1)); return g;
}
// split a prefab in solid and see-through parts
export function splitClear(g) {
  const ix = g.index.array, c = g.attributes.acol.array, a = [], b = [];
  for (let i = 0; i < ix.length; i += 3) (c[ix[i] * 4 + 3] === 18 ? b : a).push(ix[i], ix[i + 1], ix[i + 2]);
  const mk = l => { const q = new THREE.BufferGeometry(); for (const k in g.attributes) q.setAttribute(k, g.attributes[k]); q.setIndex(new THREE.BufferAttribute(new Uint32Array(l), 1)); return q; };
  return [mk(a), b.length ? mk(b) : null];
}
// ---------- a growing pile of copies of one model
export class Batch {
  constructor(scene, geo, { max = 64, walk = false, mats, shadow = true, indoor = false } = {}) {
    this.max = max; this.n = 0; this.scene = scene; this.parts = splitClear(geo); this.mats = mats; this.walk = walk; this.indoor = indoor; this.shadow = shadow; this.alloc();
  }
  alloc() {
    if (this.mesh) for (const m of this.mesh) { this.scene.remove(m); m.dispose(); m.geometry.dispose(); }
    const om = this.im, oc = this.ic, op = this.ip;
    this.im = new THREE.InstancedBufferAttribute(new Float32Array(this.max * 16), 16); this.ic = new THREE.InstancedBufferAttribute(new Float32Array(this.max * 3).fill(1), 3); this.ip = new THREE.InstancedBufferAttribute(new Float32Array(this.max), 1);
    if (om) { this.im.array.set(om.array); this.ic.array.set(oc.array); this.ip.array.set(op.array); }
    for (const a of [this.im, this.ic, this.ip]) a.setUsage(THREE.DynamicDrawUsage);
    this.mesh = this.parts.filter(Boolean).map((g0, i) => {
      const g = new THREE.BufferGeometry(); for (const k in g0.attributes) g.setAttribute(k, g0.attributes[k]); g.setIndex(g0.index); g.setAttribute('icol', this.ic); g.setAttribute('iph', this.ip);
      const m = new THREE.InstancedMesh(g, i ? this.mats.instClear : this.indoor ? this.mats.indoor : this.walk ? this.mats.walk : this.mats.inst, 1); m.instanceMatrix = this.im; m.count = 0; m.frustumCulled = false; m.castShadow = !i && this.shadow; m.receiveShadow = !i; this.scene.add(m); return m;
    });
  }
  grow() { this.max = Math.ceil(this.max * 1.7) + 8; this.alloc(); }
  add(x, y, z, yaw = 0, pitch = 0, roll = 0, s = 1, col = null, ph = 0) {
    if (this.n >= this.max) this.grow();
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(-pitch), sp = Math.sin(-pitch), cr = Math.cos(roll), sr = Math.sin(roll), a = this.im.array, o = this.n * 16;
    a[o] = cy * cp * s; a[o + 1] = sy * cp * s; a[o + 2] = -sp * s; a[o + 3] = 0;
    a[o + 4] = (cy * sp * sr - sy * cr) * s; a[o + 5] = (sy * sp * sr + cy * cr) * s; a[o + 6] = cp * sr * s; a[o + 7] = 0;
    a[o + 8] = (cy * sp * cr + sy * sr) * s; a[o + 9] = (sy * sp * cr - cy * sr) * s; a[o + 10] = cp * cr * s; a[o + 11] = 0;
    a[o + 12] = x; a[o + 13] = y; a[o + 14] = z; a[o + 15] = 1; this.post(col, ph);
  }
  addM(m, col = null) { if (this.n >= this.max) this.grow(); this.im.array.set(m.elements, this.n * 16); this.post(col, 0); }
  post(col, ph) { const c = this.ic.array, o = this.n * 3; if (col) { c[o] = col[0]; c[o + 1] = col[1]; c[o + 2] = col[2]; } else c[o] = c[o + 1] = c[o + 2] = 1; this.ip.array[this.n] = ph; this.n++; }
  flush() {
    for (const m of this.mesh) { m.count = this.n; m.visible = this.n > 0; }
    if (this.n) for (const [a, k] of [[this.im, 16], [this.ic, 3], [this.ip, 1]]) { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * k); a.needsUpdate = true; }
  }
}
// ---------- sky and sea
export function makeSky(scene) {
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: false, uniforms: { ...U, uGloom: { value: 0 } }, vertexShader: 'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position*100.,1.); }',
    fragmentShader: `varying vec3 d; uniform vec3 uSun; uniform float uTime,uGloom,uCloud; float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z);} float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);} float fb(vec2 p){ return n(p)*.5+n(p*2.1)*.27+n(p*4.3)*.15+n(p*8.7)*.08; }
    void main(){ vec3 v=normalize(d); float z=max(v.z,0.); vec3 c=mix(vec3(.66,.79,.89),vec3(.09,.27,.60),pow(z,.5)); float s=max(dot(v,uSun),0.); c+=(1.-uCloud)*(vec3(1.,.75,.42)*(pow(s,8.)*.12+pow(s,180.)*.6)+vec3(1.,.95,.85)*smoothstep(.9993,.9997,s)*4.);
    if(v.z>.015){ vec2 p=v.xy/(v.z+.12)*1.3+uTime*.004; float fq=fb(p*1.5); float k=mix(smoothstep(.5,.82,fq),1.,uCloud); float l=fb(p*1.5+uSun.xy*.12); vec3 cl=mix(mix(vec3(.98,.97,.95),vec3(.70,.76,.84),smoothstep(.4,.8,l)),mix(vec3(.60,.64,.68),vec3(.36,.40,.45),smoothstep(.3,.75,l)),uCloud); c=mix(c,cl,k*mix(.85,1.,uCloud)*smoothstep(.015,.2,v.z)); }
    c=mix(c,vec3(.52,.56,.60),uCloud*(1.-smoothstep(.0,.16,v.z)));
    c=mix(c,vec3(.12,.14,.16),uGloom*.85); gl_FragColor=vec4(c,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    }` }));
  sky.frustumCulled = false; sky.renderOrder = -10; scene.add(sky);
  const sea = new THREE.Mesh(new THREE.CircleGeometry(16000, 96), new THREE.ShaderMaterial({ uniforms: { ...U, uFog: { value: new THREE.Color(.66, .79, .89) }, uFar: { value: new THREE.Vector2(900, 7000) } }, vertexShader: 'varying vec3 w; void main(){ vec4 p=modelMatrix*vec4(position,1.); w=p.xyz; gl_Position=projectionMatrix*viewMatrix*p; }',
    fragmentShader: `varying vec3 w; uniform float uTime,uCloud,uWave; uniform vec3 uSun,uFog; uniform vec2 uFar; float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z);} float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
    float wv(vec2 p){ return n(p*.07+uTime*.35)*.9+n(p*.19-uTime*.5)*.45+n(p*.55+uTime*.8)*.16; }
    void main(){ vec3 v=w-cameraPosition; float D=length(v); v/=D; float e=.5+D*.004, a=1./(1.+D*.004); float q=wv(w.xy); vec3 N=normalize(vec3((q-wv(w.xy+vec2(e,0)))/e*a*uWave,(q-wv(w.xy+vec2(0,e)))/e*a*uWave,1.)); float fr=.03+.97*pow(1.-max(dot(-v,N),0.),5.); vec3 r=reflect(v,N); r.z=abs(r.z);
    vec3 s=mix(vec3(.66,.79,.89),vec3(.09,.27,.60),pow(r.z,.5)); s=mix(s,vec3(.46,.50,.54),uCloud); vec3 c=mix(mix(vec3(.004,.085,.13)+vec3(.0,.05,.06)*q,vec3(.03,.07,.085)+vec3(.02,.03,.03)*q,uCloud),s,fr*.85); c+=(1.-uCloud)*vec3(1.,.85,.6)*pow(max(dot(r,uSun),0.),220.)*1.6; c=mix(c,uFog,smoothstep(uFar.x,uFar.y,D)); gl_FragColor=vec4(c,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    }` }));
  sea.position.z = -2.6; scene.add(sea); return { sky, sea };
}
// ---------- collision shapes
export class Solid {
  constructor(pos, idx) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(new THREE.BufferAttribute(idx, 1)); this.bvh = new MeshBVH(g, { maxLeafTris: 8, strategy: 0 }); this.ray = new THREE.Ray(); }
  first(o, d, far) { this.ray.origin.copy(o); this.ray.direction.copy(d); return this.bvh.raycastFirst(this.ray, THREE.DoubleSide, 0, far); }
}

// ---------- weather: rain streaks and snowflakes that follow the camera
export function makeFalling(scene) {
  const mk = (n, line) => {
    const g = new THREE.BufferGeometry(), a = new Float32Array(n * (line ? 2 : 1) * 4); for (let i = 0; i < n; i++) { const s = [Math.random(), Math.random(), Math.random()]; if (line) { a.set([...s, 0], i * 8); a.set([...s, 1], i * 8 + 4); } else a.set([...s, Math.random()], i * 4); } g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(a.length / 4 * 3), 3)); g.setAttribute('seed', new THREE.BufferAttribute(a, 4));
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uTime: U.uTime, uAmt: { value: 0 }, uCam: { value: new THREE.Vector3 }, uVel: { value: new THREE.Vector3 }, uPx: { value: 1 } },
      vertexShader: line ? 'attribute vec4 seed; uniform float uTime,uAmt; uniform vec3 uCam,uVel; varying float a; void main(){ vec3 B=vec3(44.,44.,30.); vec3 v=vec3(3.,1.5,-(26.+seed.x*9.)); vec3 p=mod(seed.xyz*B+v*uTime-uCam,B)-B*.5; p+=seed.w*(v-uVel)*.028; a=step(seed.y*.999,uAmt)*(1.-seed.w*.7)*smoothstep(22.,8.,length(p)); gl_Position=projectionMatrix*viewMatrix*vec4(p+uCam,1.); }'
        : 'attribute vec4 seed; uniform float uTime,uAmt,uPx; uniform vec3 uCam; varying float a; void main(){ vec3 B=vec3(46.,46.,28.); vec3 v=vec3(1.4,.6,-(1.7+seed.w*1.2)); vec3 q=seed.xyz*B+v*uTime; q.xy+=vec2(sin(uTime*1.3+seed.w*40.),cos(uTime*1.1+seed.x*40.))*.5; vec3 p=mod(q-uCam,B)-B*.5; vec4 e=viewMatrix*vec4(p+uCam,1.); a=step(seed.y*.999,uAmt)*smoothstep(23.,12.,length(p)); gl_Position=projectionMatrix*e; gl_PointSize=clamp(uPx*(.045+.05*seed.w)/max(.5,-e.z),1.,14.); }',
      fragmentShader: line ? 'varying float a; void main(){ gl_FragColor=vec4(.78,.84,.90,a*.42); }' : 'varying float a; void main(){ float d=length(gl_PointCoord-.5); gl_FragColor=vec4(1.,1.,1.,a*smoothstep(.5,.2,d)*.9); }' });
    const o = line ? new THREE.LineSegments(g, m) : new THREE.Points(g, m); o.frustumCulled = false; o.visible = false; o.renderOrder = 5; scene.add(o); return o;
  };
  return { rain: mk(5000, true), snow: mk(6000, false) };
}
