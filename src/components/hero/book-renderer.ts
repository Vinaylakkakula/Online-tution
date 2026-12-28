// Cinematic open-book scene, rendered with WebGL2 and no runtime dependencies.
//
// The book is real geometry, not a flat card: every leaf is a curve that leaves
// the spine and settles on its page block, so the cover opens, the block fans
// and single pages bend while they turn. A shadow map gives contact shadows and
// a procedural window mask gives the dappled side light of the reference film.
//
// This file has no React in it: `createBookRenderer(canvas, options)` returns a
// small controller which <BookScene> drives.

export type BookOptions = {
  /** "scene": table, wall and light. "overlay": the book alone on a transparent canvas. */
  mode: "scene" | "overlay";
  /** Floating gold study symbols. */
  objects: boolean;
  particles: boolean;
  /** 0.5 (light) .. 1 (full). Scales resolution and shadow size. */
  quality: number;
};
export type BookRenderer = {
  resize: (cssWidth: number, cssHeight: number, dpr: number) => void;
  /** Draw the scene at `t` seconds. */
  render: (t: number) => void;
  dispose: () => void;
};

type V3 = [number, number, number];
type M4 = Float32Array;

const W = 2.05; // page width
const D = 1.45; // half page height (depth on the table)
const T = 0.56; // thickness of the page block
const SPLIT = 0.56; // share of the pages that stay on the left
const OPEN_SECONDS = 6.4;
const TURN_EVERY = 6;
const TURN_SECONDS = 2.6;

// ---------------------------------------------------------------- small maths
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const ease = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a: V3): V3 => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
function mul(a: M4, b: M4): M4 {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
  return o;
}
function lookAt(eye: V3, at: V3, up: V3): M4 {
  const z = norm(sub(eye, at));
  const x = norm(cross(up, z));
  const y = cross(z, x);
  const d = (v: V3) => -(v[0] * eye[0] + v[1] * eye[1] + v[2] * eye[2]);
  return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, d(x), d(y), d(z), 1]);
}
function perspective(fovY: number, aspect: number, near: number, far: number, shiftX: number, shiftY: number): M4 {
  const f = 1 / Math.tan(fovY / 2);
  const o = new Float32Array(16);
  o[0] = f / aspect;
  o[5] = f;
  o[8] = shiftX; // lens shift: moves the book without changing its perspective
  o[9] = shiftY;
  o[10] = (far + near) / (near - far);
  o[11] = -1;
  o[14] = (2 * far * near) / (near - far);
  return o;
}
function ortho(s: number, near: number, far: number): M4 {
  const o = new Float32Array(16);
  o[0] = o[5] = 1 / s;
  o[10] = -2 / (far - near);
  o[14] = -(far + near) / (far - near);
  o[15] = 1;
  return o;
}

// ------------------------------------------------------------------ materials
const PAPER = 0;
const EDGE = 1;
const LEATHER = 2;
const TABLE = 3;
const WALL = 4;

const VS = `#version 300 es
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNor; layout(location=2) in vec2 aUv; layout(location=3) in float aMat;
uniform mat4 uVP; uniform mat4 uLight;
out vec3 vPos; out vec3 vNor; out vec2 vUv; out vec4 vSh; flat out float vMat;
void main(){ vPos=aPos; vNor=aNor; vUv=aUv; vMat=aMat; vSh=uLight*vec4(aPos,1.); gl_Position=uVP*vec4(aPos,1.); }`;

const DEPTH_FS = `#version 300 es
precision highp float; void main(){}`;

const FS = `#version 300 es
precision highp float; precision highp sampler2DShadow;
in vec3 vPos; in vec3 vNor; in vec2 vUv; in vec4 vSh; flat in float vMat; out vec4 o;
uniform vec3 uEye; uniform vec3 uSun; uniform float uTime; uniform float uOverlay; uniform sampler2D uText; uniform sampler2DShadow uShadow; uniform float uTexel;
float h(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ s+=a*n(p); p=p*2.03+7.1; a*=.5; } return s; }
float shadow(vec3 N){
  vec3 c=vSh.xyz*.5+.5; if(c.x<.01||c.y<.01||c.x>.99||c.y>.99) return 1.;
  float b=.0012+.0022*(1.-abs(dot(N,uSun))); float s=0.;
  float a=h(gl_FragCoord.xy)*6.283; mat2 r=mat2(cos(a),-sin(a),sin(a),cos(a));
  const vec2 k[8]=vec2[8](vec2(-.33,.94),vec2(.71,.6),vec2(-.92,.2),vec2(.2,-.1),vec2(.95,-.3),vec2(-.6,-.65),vec2(.35,-.9),vec2(-.1,.4));
  for(int i=0;i<8;i++) s+=texture(uShadow,vec3(c.xy+r*k[i]*uTexel*2.6,c.z-b));
  return s/8.;
}
// Window panes and foliage between the sun and the table.
float window(vec3 p){
  vec3 q=p-uSun*((p.y-3.)/uSun.y); vec2 w=q.xz; w.x+=.25*sin(uTime*.12);
  float leaf=fbm(w*1.15+vec2(uTime*.018,3.));
  float leaf2=fbm(w*2.6+vec2(9.,uTime*.03));
  float g=smoothstep(.41,.62,leaf*.74+leaf2*.28);
  vec2 f=abs(fract(w*vec2(.34,.30)+vec2(.12,.30))-.5);
  float bars=smoothstep(.485,.44,max(f.x,f.y));
  return g*mix(.35,1.,bars);
}
vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
void main(){
  vec3 N=normalize(vNor); vec3 V=normalize(uEye-vPos);
  int m=int(vMat+.5); vec3 alb; float spec=.0,gloss=20.,trans=0.; float ao=1.; vec3 emit=vec3(0.);
  if(m==0){
    if(dot(N,V)<0.) N=-N;
    vec2 u=vUv; float ink=smoothstep(.03,.62,texture(uText,u).r);
    float stain=fbm(u*5.); vec3 paper=mix(vec3(.86,.79,.62),vec3(.93,.88,.74),stain);
    float e=min(min(u.x,1.-u.x),min(u.y,1.-u.y)); paper*=mix(vec3(.80,.66,.44),vec3(1.),smoothstep(-.02,.09,e+.03*(stain-.5)));
    alb=mix(paper,vec3(.17,.15,.11),ink*.94); trans=.30; ao=mix(.42,1.,smoothstep(0.,.20,u.x));
  } else if(m==1){ if(dot(N,V)<0.) N=-N;
    float l=vUv.y*150.; float g=fbm(vec2(vUv.x*5.,l*.55)); float fine=n(vec2(vUv.x*26.,l));
    float sig=smoothstep(.0,.18,abs(fract(vUv.y*9.+.02*g)-.5)*2.);
    alb=mix(vec3(.24,.17,.10),vec3(.60,.49,.33),clamp(g*.75+fine*.5,0.,1.))*mix(.72,1.,sig); ao=.88;
  } else if(m==2){ if(dot(N,V)<0.) N=-N;
    float g=fbm(vUv*vec2(9.,13.)); float cr=n(vUv*150.); alb=mix(vec3(.030,.032,.036),vec3(.105,.092,.080),g*g*1.5)*(.8+.4*cr);
    vec2 c=min(vUv,1.-vUv); float corner=c.x+c.y; float frame=min(c.x,c.y);
    float gold=smoothstep(.150,.135,corner+.03*g); gold=max(gold,(smoothstep(.016,.012,frame)+smoothstep(.055,.051,frame)*smoothstep(.043,.047,frame))*step(.38,g));
    alb=mix(alb,mix(vec3(.42,.21,.08),vec3(.90,.62,.28),n(vUv*70.)),clamp(gold,0.,1.)*.9); spec=mix(.20,.75,gold); gloss=mix(18.,34.,gold);
    vec3 b=vec3(n(vUv*120.)-.5,0.,n(vUv*120.+40.)-.5); N=normalize(N+b*.28);
  } else if(m==3){
    vec2 p=vPos.xz; float a=-.42; p=mat2(cos(a),-sin(a),sin(a),cos(a))*p;
    float pl=floor(p.x/1.28); float fx=abs(fract(p.x/1.28)-.5)*1.28; float sd=h(vec2(pl,3.));
    vec2 q=vec2(p.x*3.4+sd*30.,p.y*.55+sd*9.); float w=fbm(q*vec2(1.,.6));
    vec2 kn=vec2(fract(p.x/1.28)-.5,fract(p.y/4.2+sd)-.5)*vec2(1.28,4.2); float kd=length(kn*vec2(1.6,.8));
    float ring=sin((q.x*2.2+w*9.+6./(kd+.35))*5.); float grain=n(vec2(p.x*85.,p.y*3.5+sd*8.));
    float t=.5+.30*ring*.6+.4*(grain-.5)+.5*(w-.5);
    alb=mix(vec3(.050,.030,.018),vec3(.27,.150,.078),clamp(t,0.,1.))*(.75+.5*sd);
    float gap=smoothstep(.640,.618,fx); alb*=mix(.06,1.,gap);
    float dx=ring*.10+(grain-.5)*.9; N=normalize(vec3(dx*.28,1.,(w-.5)*.16)); spec=.30; gloss=26.;
  } else {
    // Out-of-focus shutters and wall, painted soft on purpose (shallow depth of field).
    vec2 u=vUv; float d=smoothstep(.0,1.,u.y);
    vec3 c=mix(vec3(.034,.024,.018),vec3(.050,.040,.032),d);
    float frame=smoothstep(.40,.36,u.x); c=mix(c,vec3(.075,.078,.070),frame*.85);
    float post=smoothstep(.345,.36,u.x)*smoothstep(.405,.39,u.x); c+=vec3(.105,.108,.098)*post;
    float panel=smoothstep(.17,.19,u.x)*smoothstep(.315,.295,u.x)*smoothstep(.50,.53,u.y); c+=vec3(.055,.060,.055)*panel;
    float sill=smoothstep(.29,.31,u.y)*smoothstep(.37,.34,u.y)*frame; c+=vec3(.12,.105,.082)*sill;
    c+=vec3(.55,.62,.66)*smoothstep(.05,.0,u.x)*smoothstep(.80,.92,u.y);
    float r=smoothstep(.84,.86,u.x); c=mix(c,vec3(.030,.034,.032),r*.8); emit=c*.36; alb=vec3(0.);
  }
  float nl=dot(N,uSun); float s=(m==4)?0.:shadow(N); float win=mix(window(vPos),1.,uOverlay*.65);
  vec3 sun=vec3(1.0,.78,.50)*2.75*win*s;
  vec3 col=alb*(max(nl,0.)+trans*max(-nl,0.)*.8)*sun;
  vec3 sky=mix(vec3(.030,.024,.018),vec3(.075,.084,.084),N.y*.5+.5); float left=clamp(.75-N.x*.45,0.,1.3);
  col+=alb*sky*left*ao*(1.6+uOverlay*1.6);
  if(m==0) col+=alb*vec3(1.,.72,.42)*.16*win; // light scattered inside the pages
  vec3 H=normalize(uSun+V); col+=sun*spec*pow(max(dot(N,H),0.),gloss)*.42*step(0.,nl);
  float rim=pow(1.-max(dot(N,V),0.),4.); if(m<4) col+=rim*spec*vec3(.10,.10,.09);
  if(m==3){ float r=length(vPos.xz-vec2(.0,.1)); col*=mix(1.,.10,smoothstep(2.6,7.0,r)); }
  col+=emit; o=vec4(pow(aces(col*1.12),vec3(1./2.2)),1.);
}`;

const POINT_VS = `#version 300 es
layout(location=0) in vec4 aSeed; uniform mat4 uVP; uniform float uTime; uniform float uPx; uniform float uKind; out float vA; flat out float vI;
void main(){
  float t=uTime; vec3 p;
  if(uKind<.5){ // dust
    p=vec3(mix(-3.6,4.4,aSeed.x),mix(.2,3.6,fract(aSeed.y+t*.006*(.4+aSeed.w))),mix(-2.4,1.8,aSeed.z));
    p.x+=.25*sin(t*.13+aSeed.w*40.); p.z+=.2*cos(t*.1+aSeed.x*31.);
    gl_Position=uVP*vec4(p,1.); gl_PointSize=uPx*(.009+.020*aSeed.w*aSeed.w)/gl_Position.w*3.; vA=(.30+.70*sin(t*.7+aSeed.w*60.)*sin(t*.7+aSeed.w*60.))*smoothstep(-2.6,2.2,p.x);
  } else {      // floating symbols
    p=vec3(mix(-2.5,3.1,aSeed.x),1.55+aSeed.y*1.5+.12*sin(t*.5+aSeed.w*20.),mix(-1.9,-.2,aSeed.z)); p.x+=.1*sin(t*.31+aSeed.w*9.);
    gl_Position=uVP*vec4(p,1.); gl_PointSize=uPx*(.32+.14*aSeed.w)/gl_Position.w; vA=smoothstep(3.5,6.5,t)*(.34+.26*aSeed.w);
  }
  vI=aSeed.w*7.999; }`;
const POINT_FS = `#version 300 es
precision highp float; in float vA; flat in float vI; uniform float uKind; uniform sampler2D uSym; out vec4 o;
void main(){ vec2 p=gl_PointCoord; if(uKind<.5){ float d=length(p-.5); float a=smoothstep(.5,.08,d)*vA; o=vec4(vec3(1.,.90,.70)*a,a); }
  else { float a=texture(uSym,vec2((p.x+floor(vI))/8.,p.y)).a*vA; o=vec4(vec3(1.,.80,.44)*a,a); } }`;

// ------------------------------------------------------------------- textures
function pageTexture(): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = 1400;
  const g = c.getContext("2d")!;
  g.fillStyle = "#000";
  g.fillRect(0, 0, c.width, c.height);
  let s = 7;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  g.strokeStyle = "#fff";
  g.fillStyle = "#fff";
  g.lineCap = "round";
  // Printed texture: marks with the rhythm of set type, deliberately not readable words.
  const column = (x0: number, x1: number) => {
    for (let y = 190; y < 1270; y += 25) {
      let x = x0;
      const end = r() < 0.09 ? x0 + (x1 - x0) * (0.3 + r() * 0.5) : x1;
      while (x < end - 8) {
        const word = 2 + Math.floor(r() * 7);
        for (let k = 0; k < word && x < end; k++) {
          g.lineWidth = 2.6 + r() * 1.6;
          g.globalAlpha = 0.62 + r() * 0.38;
          g.beginPath();
          const up = r() < 0.25 ? 14 : 9.5;
          g.moveTo(x, y);
          g.lineTo(x + (r() - 0.5) * 2, y - up);
          if (r() < 0.7) g.arc(x + 3, y - 4.5, 3.6, Math.PI, Math.PI * (1.2 + r()));
          g.stroke();
          x += 8.2;
        }
        x += 9;
      }
    }
  };
  column(120, 490);
  column(534, 905);
  g.globalAlpha = 0.9;
  for (let i = 0; i < 9; i++) g.fillRect(440 + i * 17, 118, 9, 13 - (i % 3) * 2);
  g.fillRect(511, 180, 1.5, 1090);
  return c;
}
function symbolTexture(): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = 128;
  const g = c.getContext("2d")!;
  g.strokeStyle = g.fillStyle = "#fff";
  g.lineWidth = 3.4;
  g.lineJoin = g.lineCap = "round";
  g.shadowColor = "#fff";
  g.shadowBlur = 7;
  g.textAlign = "center";
  g.textBaseline = "middle";
  const at = (i: number, draw: () => void) => {
    g.save();
    g.translate(i * 128 + 64, 64);
    draw();
    g.restore();
  };
  const glyph = (t: string, size: number) => () => {
    g.font = `italic ${size}px Georgia, "Times New Roman", serif`;
    g.fillText(t, 0, 4);
  };
  at(0, glyph("π", 78));
  at(1, () => {
    for (let k = 0; k < 3; k++) {
      g.save();
      g.rotate((k * Math.PI) / 3);
      g.beginPath();
      g.ellipse(0, 0, 44, 16, 0, 0, Math.PI * 2);
      g.stroke();
      g.restore();
    }
    g.beginPath();
    g.arc(0, 0, 6, 0, 7);
    g.fill();
  });
  at(2, glyph("√x", 58));
  at(3, () => {
    g.beginPath();
    g.moveTo(-38, 30);
    g.lineTo(38, 30);
    g.lineTo(-38, -34);
    g.closePath();
    g.stroke();
    g.strokeRect(-38, 18, 12, 12);
  });
  at(4, glyph("∑", 70));
  at(5, () => {
    g.beginPath();
    g.moveTo(-12, -42);
    g.lineTo(-12, -10);
    g.lineTo(-36, 34);
    g.quadraticCurveTo(-38, 42, -28, 42);
    g.lineTo(28, 42);
    g.quadraticCurveTo(38, 42, 36, 34);
    g.lineTo(12, -10);
    g.lineTo(12, -42);
    g.moveTo(-19, -42);
    g.lineTo(19, -42);
    g.moveTo(-26, 16);
    g.lineTo(26, 16);
    g.stroke();
  });
  at(6, glyph("∞", 78));
  at(7, () => {
    g.beginPath();
    g.arc(0, 0, 40, 0, 7);
    g.moveTo(-40, 0);
    g.lineTo(40, 0);
    g.stroke();
    g.beginPath();
    g.ellipse(0, 0, 17, 40, 0, 0, 7);
    g.stroke();
  });
  return c;
}

// ------------------------------------------------------------------- geometry
class Mesh {
  data = new Float32Array(9 * 60000);
  n = 0;
  /** Grid of points -> triangles with smooth normals. */
  grid(P: V3[][], uv: (i: number, j: number) => [number, number], mat: number, flip = false) {
    const I = P.length - 1;
    const J = P[0].length - 1;
    const N: V3[][] = P.map((row, i) =>
      row.map((_, j) => {
        const du = sub(P[Math.min(I, i + 1)][j], P[Math.max(0, i - 1)][j]);
        const dv = sub(P[i][Math.min(J, j + 1)], P[i][Math.max(0, j - 1)]);
        const c = norm(cross(du, dv));
        return flip ? [-c[0], -c[1], -c[2]] : c;
      })
    );
    const put = (i: number, j: number) => {
      const o = this.n++ * 9;
      const p = P[i][j];
      const q = N[i][j];
      const t = uv(i, j);
      const d = this.data;
      d[o] = p[0]; d[o + 1] = p[1]; d[o + 2] = p[2];
      d[o + 3] = q[0]; d[o + 4] = q[1]; d[o + 5] = q[2];
      d[o + 6] = t[0]; d[o + 7] = t[1]; d[o + 8] = mat;
    };
    for (let i = 0; i < I; i++)
      for (let j = 0; j < J; j++) {
        put(i, j); put(i + 1, j); put(i + 1, j + 1);
        put(i, j); put(i + 1, j + 1); put(i, j + 1);
      }
  }
}

type P2 = [number, number];
const SEG = 26;

/** Pose of the whole book for an opening amount (0 closed, 1 open on the table). */
function pose(open: number) {
  const cover = Math.PI * (1 - open); // angle of the front cover
  const psi = lerp(Math.PI / 2, 0.16, smooth(0.25, 1, open)); // the spine lies down as the book opens
  const root = (u: number): P2 => [Math.cos(psi) * u * T * lerp(1, 0.85, open), Math.sin(psi) * u * T];
  const hinge = root(1);
  hinge[1] = Math.max(hinge[1] * (1 - 0.55 * smooth(0.8, 1, open)), 0);
  // Point on leaf u at distance s from the spine, measured in the frame of the cover it rests on.
  const leaf = (u: number, s: number, side: -1 | 1, lift = 0): P2 => {
    const a = side < 0 ? Math.PI : cover;
    const H = side < 0 ? root(0) : hinge;
    const e: P2 = [Math.cos(a), Math.sin(a)];
    const nrm: P2 = side < 0 ? [0, 1] : [-Math.sin(a), Math.cos(a)];
    const w = side < 0 ? u * T : (1 - u) * T;
    const R = root(u);
    const relax = side < 0 ? open : open;
    const rise = 1 - Math.exp(-s * lerp(40, 7.5, relax));
    const share = w / T;
    const hump = relax * share * 0.62 * T * Math.sin(Math.PI * clamp(Math.pow(s, 0.62))) * (side > 0 ? 1.3 : 0.75);
    const mid = side > 0 ? Math.sin(Math.PI * open) * 0.34 * Math.sin(Math.PI * s * 0.95) * (0.35 + share) : 0; // block sags while it swings
    const droop = side > 0 ? -relax * 0.10 * s * s * share : 0;
    const len = s * W * (1 - 0.045 * relax * share);
    const off = w + hump + mid + droop + lift;
    return [lerp(R[0], H[0], rise) + e[0] * len + nrm[0] * off * rise, lerp(R[1], H[1], rise) + e[1] * len + nrm[1] * off * rise];
  };
  return { cover, root, hinge, leaf };
}

const YAW = -0.3;
const place = (p: P2, z: number): V3 => {
  const c = Math.cos(YAW);
  const s = Math.sin(YAW);
  return [p[0] * c + z * s, p[1] + 0.06, -p[0] * s + z * c];
};

function block(m: Mesh, ps: ReturnType<typeof pose>, side: -1 | 1, lo: number, hi: number) {
  const U = 9;
  const top = side < 0 ? hi : lo;
  const at = (u: number, s: number) => ps.leaf(u, s, side);
  const S = Array.from({ length: SEG + 1 }, (_, i) => Math.pow(i / SEG, 1.5));
  const face = (z: number, flip: boolean) =>
    m.grid(S.map((s) => Array.from({ length: U + 1 }, (_, j) => place(at(lerp(lo, hi, j / U), s), z))), (i, j) => [S[i], lerp(lo, hi, j / U)], EDGE, flip);
  face(D, side < 0 ? true : false);
  face(-D, side < 0 ? false : true);
  // fore edge, slightly concave like a rounded book
  m.grid(
    Array.from({ length: U + 1 }, (_, j) => {
      const u = lerp(lo, hi, j / U);
      return [-D, 0, D].map((z) => place(at(u, 1 - 0.018 * Math.sin((Math.PI * j) / U)), z));
    }),
    (i, j) => [j / 2, lerp(lo, hi, i / U)],
    EDGE,
    side > 0
  );
  sheet(m, (s) => at(top, s), side < 0);
}

function sheet(m: Mesh, f: (s: number) => P2, mirror: boolean, inset = 0) {
  const S = Array.from({ length: SEG + 1 }, (_, i) => Math.pow(i / SEG, 1.5));
  const Z = [-D + inset, -D * 0.5, 0, D * 0.5, D - inset];
  m.grid(S.map((s) => { const p = f(s); return Z.map((z) => place(p, z)); }), (i, j) => [mirror ? 1 - S[i] * 0.999 : S[i], (Z[j] / D) * 0.5 + 0.5], PAPER);
  // u runs from the spine on both sides so the gutter shading lands correctly
  if (mirror) {
    const count = SEG * 4 * 6;
    for (let k = m.n - count; k < m.n; k++) m.data[k * 9 + 6] = 1 - m.data[k * 9 + 6];
  }
}

function board(m: Mesh, a: P2, b: P2, thick: number, over: number) {
  const dir: P2 = [b[0] - a[0], b[1] - a[1]];
  const l = Math.hypot(dir[0], dir[1]) || 1;
  const nn: P2 = [(-dir[1] / l) * thick, (dir[0] / l) * thick];
  const z = D + over;
  const q = (p: P2, s: number): P2 => [p[0] + nn[0] * s, p[1] + nn[1] * s];
  const K = 6;
  const row = (s: number) => Array.from({ length: K + 1 }, (_, i) => { const p = q([lerp(a[0], b[0], i / K), lerp(a[1], b[1], i / K)], s); return [-z, 0, z].map((zz) => place(p, zz)); });
  const outer = row(-1);
  const inner = row(0);
  const uv = (i: number, j: number): [number, number] => [i / K, j / 2];
  m.grid(outer, uv, LEATHER, false);
  m.grid(inner, uv, LEATHER, true);
  for (const [j, flip] of [[2, true], [0, false]] as const) m.grid([0, 1].map((k) => (k ? inner : outer).map((r) => r[j])), (i, k) => [k / K, 0.075 + i * 0.012], LEATHER, flip);
  m.grid([0, 1].map((k) => (k ? inner : outer)[K]), (i, k) => [0.075 + i * 0.012, k / 2], LEATHER, true);
}

function buildBook(m: Mesh, t: number) {
  const open = ease(clamp((t - 0.5) / OPEN_SECONDS));
  const ps = pose(open);
  const over = 0.075;
  // covers and spine
  const L0 = ps.root(0);
  board(m, [L0[0], L0[1] - 0.002], [L0[0] - W - over, L0[1] - 0.002], -0.05, over);
  const e: P2 = [Math.cos(ps.cover), Math.sin(ps.cover)];
  board(m, ps.hinge, [ps.hinge[0] + e[0] * (W + over), ps.hinge[1] + e[1] * (W + over)], 0.05, over);
  board(m, L0, ps.hinge, 0.045, over);

  // Leaves that lag behind the block while the book opens, then a page turn every few seconds.
  const after = t - 0.5 - OPEN_SECONDS;
  block(m, ps, -1, 0, SPLIT);
  block(m, ps, 1, SPLIT, 1);
  const leafAt = (q: number, bend: number) => {
    const ang = Math.PI * (1 - q);
    const w0 = 1 - smooth(0, 0.2, q);
    const w1 = smooth(0.8, 1, q);
    const R = ps.root(SPLIT);
    const curve: P2[] = [];
    let p: P2 = [R[0], R[1]];
    const S = 60;
    for (let i = 0; i <= S; i++) {
      curve.push(p);
      const s = i / S;
      const a = lerp(Math.PI / 2, ang, 1 - Math.exp(-s * 5)) + bend * Math.sin(Math.PI * q) * (s * s * 1.35 - 0.25);
      p = [p[0] + (Math.cos(a) * W) / S, p[1] + (Math.sin(a) * W) / S];
    }
    return (s: number): P2 => {
      const c = curve[Math.round(clamp(s) * S)];
      const l = ps.leaf(SPLIT, s, -1, 0.012);
      const r = ps.leaf(SPLIT, s, 1, 0.012);
      const f = 1 - w0 - w1;
      return [c[0] * f + l[0] * w0 + r[0] * w1, c[1] * f + l[1] * w0 + r[1] * w1];
    };
  };
  if (open > 0 && open < 1) {
    for (const [lag, bend] of [[0.55, 0.9], [0.82, 0.5]]) {
      const q = ease(clamp((t - 0.5 - lag * 1.9) / (OPEN_SECONDS - lag * 1.2)));
      if (q > 0.001 && q <= open) sheet(m, leafAt(q, bend), false, 0.01);
    }
  } else if (after > 0) {
    const q = clamp((after % TURN_EVERY) / TURN_SECONDS);
    if (q > 0 && q < 1) sheet(m, leafAt(ease(q), 0.95), false, 0.01);
  }
}

function buildRoom(m: Mesh) {
  const S = 12;
  const z0 = -3.9;
  m.grid([[-S, 0, z0], [S, 0, z0]].map((p) => [p as V3, [p[0], 0, 7] as V3]), () => [0, 0], TABLE, true);
  // front lip of the table edge at the back, then the wall
  m.grid([[-13, -4.2, -9], [13, -4.2, -9]].map((p) => [p as V3, [p[0], 6.6, -9] as V3]), (i, j) => [i, j], WALL);
}

// ------------------------------------------------------------------- renderer
export function createBookRenderer(canvas: HTMLCanvasElement, opts: BookOptions): BookRenderer | null {
  const gl = canvas.getContext("webgl2", { antialias: true, alpha: opts.mode === "overlay", premultipliedAlpha: true, powerPreference: "low-power" });
  if (!gl) return null;

  const program = (vs: string, fs: string) => {
    const p = gl.createProgram()!;
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s) ?? "shader error");
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    return p;
  };
  const main = program(VS, FS);
  const depth = program(VS, DEPTH_FS);
  const points = program(POINT_VS, POINT_FS);
  const loc = (p: WebGLProgram, n: string) => gl.getUniformLocation(p, n);

  const layout = (buf: WebGLBuffer) => {
    const vao = gl.createVertexArray()!;
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    ([[0, 3, 0], [1, 3, 12], [2, 2, 24], [3, 1, 32]] as const).forEach(([i, n, o]) => {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, n, gl.FLOAT, false, 36, o);
    });
    return vao;
  };
  const room = new Mesh();
  buildRoom(room);
  const roomBuf = gl.createBuffer()!;
  gl.bindBuffer(gl.ARRAY_BUFFER, roomBuf);
  gl.bufferData(gl.ARRAY_BUFFER, room.data.subarray(0, room.n * 9), gl.STATIC_DRAW);
  const roomVao = layout(roomBuf);
  const book = new Mesh();
  const bookBuf = gl.createBuffer()!;
  gl.bindBuffer(gl.ARRAY_BUFFER, bookBuf);
  gl.bufferData(gl.ARRAY_BUFFER, book.data.byteLength, gl.DYNAMIC_DRAW);
  const bookVao = layout(bookBuf);

  const DUST = 150;
  const SYMBOLS = 8;
  const seeds = new Float32Array((DUST + SYMBOLS) * 4);
  let sd = 11;
  const rnd = () => ((sd = (sd * 48271) % 2147483647) / 2147483647);
  for (let i = 0; i < DUST * 4; i++) seeds[i] = rnd();
  for (let i = 0; i < SYMBOLS; i++) seeds.set([(i + 0.5) / SYMBOLS, (i * 0.618) % 1, rnd(), ((i * 3) % 8) / 8 + 0.06], (DUST + i) * 4);
  const seedBuf = gl.createBuffer()!;
  const seedVao = gl.createVertexArray()!;
  gl.bindVertexArray(seedVao);
  gl.bindBuffer(gl.ARRAY_BUFFER, seedBuf);
  gl.bufferData(gl.ARRAY_BUFFER, seeds, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);

  const texture = (src: HTMLCanvasElement) => {
    const tx = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tx);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    const ext = gl.getExtension("EXT_texture_filter_anisotropic");
    if (ext) gl.texParameterf(gl.TEXTURE_2D, ext.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    return tx;
  };
  const textTex = texture(pageTexture());
  const symTex = opts.objects ? texture(symbolTexture()) : null;

  const SH = opts.quality < 0.75 ? 1024 : 2048;
  const shadowTex = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, shadowTex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, SH, SH, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
  const fbo = gl.createFramebuffer()!;
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, shadowTex, 0);
  gl.drawBuffers([gl.NONE]);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);

  const sun = norm([-0.62, 0.72, -0.46]);
  const lightVP = mul(ortho(4.9, 0.1, 18), lookAt([sun[0] * 8, sun[1] * 8, sun[2] * 8], [0, 0, 0], [0, 1, 0]));
  const overlay = opts.mode === "overlay";
  let w = 1;
  let h = 1;

  return {
    resize(cw, ch, dpr) {
      const k = Math.min(dpr, 1.75) * opts.quality;
      w = Math.max(1, Math.round(cw * k));
      h = Math.max(1, Math.round(ch * k));
      if (canvas.width !== w) canvas.width = w;
      if (canvas.height !== h) canvas.height = h;
    },
    render(t) {
      if (gl.isContextLost()) return;
      book.n = 0;
      buildBook(book, t);
      gl.bindBuffer(gl.ARRAY_BUFFER, bookBuf);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, book.data.subarray(0, book.n * 9));

      gl.enable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.viewport(0, 0, SH, SH);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.useProgram(depth);
      gl.uniformMatrix4fv(loc(depth, "uVP"), false, lightVP);
      gl.bindVertexArray(bookVao);
      gl.drawArrays(gl.TRIANGLES, 0, book.n);

      // Camera: a slow push-in with a little drift, framed by lens shift.
      const aspect = w / h;
      const wide = clamp((aspect - 0.6) / 1.1);
      const push = smooth(0, OPEN_SECONDS + 1, t);
      const dist = lerp(10.4, 8.3, wide) * lerp(1.07, 1, push);
      const az = 0.02 + 0.03 * Math.sin(t * 0.09);
      const el = 0.30 + 0.015 * Math.sin(t * 0.13);
      const at: V3 = [lerp(-0.35, 0.05, push), 0.42, 0];
      const eye: V3 = [at[0] + Math.sin(az) * Math.cos(el) * dist, at[1] + Math.sin(el) * dist, at[2] + Math.cos(az) * Math.cos(el) * dist];
      const vp = mul(perspective(0.6, aspect, 0.1, 40, lerp(0, -0.35, wide), lerp(0.50, 0.34, wide)), lookAt(eye, at, [0, 1, 0]));

      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, w, h);
      gl.clearColor(0, 0, 0, overlay ? 0 : 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.useProgram(main);
      gl.uniformMatrix4fv(loc(main, "uVP"), false, vp);
      gl.uniformMatrix4fv(loc(main, "uLight"), false, lightVP);
      gl.uniform3fv(loc(main, "uEye"), eye);
      gl.uniform3fv(loc(main, "uSun"), sun);
      gl.uniform1f(loc(main, "uTime"), t);
      gl.uniform1f(loc(main, "uOverlay"), overlay ? 1 : 0);
      gl.uniform1f(loc(main, "uTexel"), 1 / SH);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, textTex);
      gl.uniform1i(loc(main, "uText"), 0);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, shadowTex);
      gl.uniform1i(loc(main, "uShadow"), 1);
      if (!overlay) {
        gl.bindVertexArray(roomVao);
        gl.drawArrays(gl.TRIANGLES, 0, room.n);
      }
      gl.bindVertexArray(bookVao);
      gl.drawArrays(gl.TRIANGLES, 0, book.n);

      if (opts.particles || symTex) {
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        gl.depthMask(false);
        gl.useProgram(points);
        gl.uniformMatrix4fv(loc(points, "uVP"), false, vp);
        gl.uniform1f(loc(points, "uTime"), t);
        gl.uniform1f(loc(points, "uPx"), h * 1.6);
        gl.bindVertexArray(seedVao);
        if (opts.particles) {
          gl.uniform1f(loc(points, "uKind"), 0);
          gl.drawArrays(gl.POINTS, 0, DUST);
        }
        if (symTex) {
          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, symTex);
          gl.uniform1i(loc(points, "uSym"), 0);
          gl.uniform1f(loc(points, "uKind"), 1);
          gl.drawArrays(gl.POINTS, DUST, SYMBOLS);
        }
        gl.depthMask(true);
      }
    },
    dispose() {
      [main, depth, points].forEach((p) => gl.deleteProgram(p));
      [roomBuf, bookBuf, seedBuf].forEach((b) => gl.deleteBuffer(b));
      [roomVao, bookVao, seedVao].forEach((v) => gl.deleteVertexArray(v));
      [textTex, symTex, shadowTex].forEach((x) => x && gl.deleteTexture(x));
      gl.deleteFramebuffer(fbo);
    },
  };
}
