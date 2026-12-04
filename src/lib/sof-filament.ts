import { program, vertexLayout, type Vec, type View } from "./sof-field";
import { blend, flightRoute, offset, ramp, route, stops } from "./sof-route";

const projection = `
  uniform vec3 eye, right, up, forward;
  uniform vec2 size, principal;
  uniform float focal, pixelScale, flight, orbit;
  uniform mediump float head, progress, signal;
  vec4 project(vec3 position) {
    vec3 v = position-eye;
    float z = dot(v,forward);
    return vec4(vec2(dot(v,right),dot(v,up))*2.*focal/size+(2.*principal-1.)*z,z-.8,z);
  }
  float liquid(float hop) { return smoothstep(1.95,2.095,hop)*(1.-smoothstep(2.91,3.055,hop)); }
`;
const lineVertex = `
  attribute vec3 position, tangent, stroke, bend, slope;
  varying vec4 line;
  varying float transmission;
  ${projection}
  void main() {
    float localBend=flight*(1.-step(3.,stroke.x)*smoothstep(.644,.692,progress));
    vec3 loc=position+localBend*bend;
    vec3 direction=tangent+localBend*slope;
    vec4 clip=project(loc);
    float z=clip.w;
    vec3 ray=loc-eye;
    vec2 xy=vec2(dot(ray,right),dot(ray,up))/max(.4,z);
    vec2 tangentXY=vec2(dot(direction,right),dot(direction,up))-xy*dot(direction,forward);
    vec2 side=vec2(-tangentXY.y,tangentXY.x)/max(.0001,length(tangentXY));
    float depth=1.-smoothstep(6.,48.,z);
    float spread=stroke.z>.5?4.:mix(10.,19.,depth);
    // Expand only the glow footprint. Distances in the fragment shader are CSS
    // pixels, so even a close camera pass keeps the hot thread hairline-thin.
    float distance=stroke.y*spread;
    clip.xy+=side*distance*pixelScale*2./size*z;
    gl_Position=clip;
    line=vec4(stroke.x,distance,depth,stroke.z);
    // Intersect the actual sloping blue dust sheet between camera and filament.
    float den=ray.y+.063*ray.x-.041*ray.z;
    float at=(-.33-eye.y-.063*eye.x+.041*eye.z)/min(-.0001,den);
    vec2 sheet=(eye+at*ray).xz;
    float span=sheet.y+3., spine=sheet.x-2.-.54*span-1.10*sin(span*.24);
    transmission=1.-.52*exp(-abs(spine)*.32-span*span*.009)*smoothstep(.0,.13,at)*(1.-smoothstep(.83,1.05,at));
  }`;
const lineFragment = `
  precision mediump float;
  varying vec4 line;
  varying float transmission;
  uniform mediump float head, signal, progress;
  void main(){
    float hop=line.x,d=abs(line.y),depth=line.z;
    bool link=line.w>.5;
    if(hop>head+(link?.09:0.)) discard;
    float cold=link?1.:smoothstep(1.95,2.095,hop)*(1.-smoothstep(2.91,3.055,hop));
    vec3 ink=mix(vec3(1.,.32,.055),vec3(.12,.59,1.),cold);
    vec3 white=mix(vec3(1.,.85,.61),vec3(.81,.95,1.),cold);
    float halfWidth=link?.42:mix(.60,.97,depth);
    float core=1.-smoothstep(halfWidth-.42,halfWidth+.42,d);
    float tail=signal<0.?0.:exp(-max(0.,hop-signal)*8.)*smoothstep(-.033,.0,hop-signal);
    float leader=exp(-abs(head-hop)*16.)*step(head,5.99);
    float energy=max(tail,leader);
    float farLight=mix(.73,1.,depth);
    float haze=exp(-d*d/(mix(21.,52.,depth)))*(.075+.095*energy)+exp(-d*.62)*(.16+.27*energy);
    vec3 light=core*mix(ink,white,.66+.34*energy)*(.90+.1*energy) + haze*ink;
    float quiet=smoothstep(.514,.538,progress)*(1.-smoothstep(.608,.644,progress));
    gl_FragColor=vec4(light*farLight*transmission*(link?.51:1.)*(1.-quiet*(.69+.31*smoothstep(3.2,3.55,hop))),1.);
  }`;
const dustVertex = `
  attribute vec3 position, scatter;
  attribute vec4 grain;
  varying vec3 spark;
  uniform vec3 leadPosition, signalPosition;
  ${projection}
  void main(){
    float hop=grain.x,kind=grain.y,jitter=grain.w;
    vec3 world=position;
    float light=1.,radius=grain.z;
    if(kind<.5) {
      // The wake pulls away from the newly traced segment and dissolves.
      float age=head-hop;
      world+=scatter*(.14+clamp(age,0.,1.4)*1.5);
      light=smoothstep(-.015,.035,age)*(1.-.92*smoothstep(.22,1.25,age))*(.21+.53*jitter);
    } else if(kind>1.5&&kind<2.5) {
      float a=orbit+jitter*3.14159;
      world+=vec3(.70*cos(a),.31*sin(a)+.21*cos(a),-.19*sin(a))*flight;
      light=smoothstep(.155,.204,progress)*(1.-smoothstep(.302,.347,progress));
    } else if(kind>2.5) {
      bool pulse=kind>3.5;
      world=pulse?signalPosition:leadPosition;
      hop=pulse?signal:head;
      light=pulse?step(0.,signal):smoothstep(.01,.08,head)*(1.-smoothstep(5.93,6.,head));
    } else {
      light=(1.-smoothstep(head+.008,head+.11,hop))*jitter;
    }
    float quiet=smoothstep(.516,.534,progress)*(1.-smoothstep(.618,.653,progress));
    if(kind!=2.) light*=1.-quiet;
    vec4 clip=project(world);
    float depth=1.-smoothstep(6.,48.,clip.w);
    gl_Position=clip;
    float diameter=radius*(.54+.46*depth);
    if(kind<.5) diameter=clamp(radius*focal/max(1.,clip.w)/pixelScale,.65,2.15);
    gl_PointSize=clamp(diameter*pixelScale,1.,160.);
    spark=vec3(kind,light*mix(.73,1.,depth),kind>1.2&&kind<1.5?1.:liquid(hop));
  }`;
const dustFragment = `
  precision mediump float;
  varying vec3 spark;
  void main(){
    vec2 q=gl_PointCoord*2.-1.;
    float d=dot(q,q), kind=spark.x;
    vec3 ink=mix(vec3(1.,.55,.23),vec3(.42,.78,1.),spark.z);
    if(kind<.5) {
      float grain=floor((.56+.44*max(0.,1.-d))*spark.y*9.+.5)/9.;
      gl_FragColor=vec4(ink*grain,1.);
    } else {
      vec2 p=abs(q);
      float light=.18*exp(-5.*d)+.66*exp(-43.*d)+.72*exp(-180.*d);
      light+=.37*exp(-p.x*61.-p.y*4.)+.47*exp(-p.y*68.-p.x*3.9);
      gl_FragColor=vec4((ink*light+vec3(.83,.88,.86)*smoothstep(.76,1.62,light))*spark.y,1.);
    }
  }`;

function geometry(compact: boolean) {
  const lines: number[] = [],
    dust: number[] = [];
  function stroke(points: Vec[], hop: (j: number) => number, partner = false) {
    const strip: number[] = [];
    const flight = points.map((point, j) =>
      partner ? point : flightRoute(hop(j)),
    );
    points.forEach((point, j) => {
      const a = points[Math.max(0, j - 1)],
        b = points[Math.min(points.length - 1, j + 1)];
      const tangent: Vec = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const fa = flight[Math.max(0, j - 1)],
        fb = flight[Math.min(points.length - 1, j + 1)];
      const bend = point.map((n, k) => flight[j][k] - n);
      const slope = tangent.map((n, k) => fb[k] - fa[k] - n);
      for (const side of [-1, 1])
        strip.push(
          ...point,
          ...tangent,
          hop(j),
          side,
          Number(partner),
          ...bend,
          ...slope,
        );
    });
    if (lines.length) lines.push(...lines.slice(-15), ...strip.slice(0, 15));
    lines.push(...strip);
  }
  const spans = 288;
  stroke(
    Array.from({ length: spans + 1 }, (_, i) => route((i * 6) / spans)),
    (i) => (i * 6) / spans,
  );
  let seed = 9421;
  const rand = () => (seed = (1664525 * seed + 1013904223) >>> 0) / 4294967296;
  for (let i = 0; i < (compact ? 180 : 420); i++) {
    const hop = rand() * 6,
      a = rand() * Math.PI * 2;
    const spread = 0.1 + 0.78 * rand() ** 2;
    dust.push(
      ...flightRoute(hop),
      Math.cos(a) * spread,
      Math.sin(a) * spread * 0.64,
      -spread * rand(),
      hop,
      0,
      0.012 + 0.036 * rand(),
      rand(),
    );
  }
  stops.forEach(({ world, kind }, i) => {
    const cold = kind === "swap";
    if (kind !== "privacy")
      dust.push(
        ...world,
        0,
        0,
        0,
        i,
        cold ? 1.3 : 1,
        cold ? 29 : 40,
        cold ? 0.91 : 1,
      );
    if (cold) {
      const pair = offset(world, [0.43, 0.13, -0.25]);
      const arc = Array.from({ length: 13 }, (_, j) => {
        const u = j / 12;
        return offset(world, [
          u * 0.43,
          u * 0.13 + 0.11 * Math.sin(Math.PI * u),
          -u * 0.25,
        ]);
      });
      stroke(arc, () => i, true);
      dust.push(...pair, 0, 0, 0, i, 1.3, 23, 0.94);
    }
    if (i === 1) {
      for (const arm of [0, 1])
        dust.push(...world, 0, 0, 0, i, 2, arm === 0 ? 36 : 31, arm);
    }
  });
  dust.push(0, 0, 0, 0, 0, 0, 0, 3, 44, 1, 0, 0, 0, 0, 0, 0, 0, 4, 36, 1);
  return { lines, dust };
}

export function createFilament(gl: WebGLRenderingContext, compact: boolean) {
  function layer(
    vert: string,
    frag: string,
    values: number[],
    format: [string, number][],
  ) {
    const p = program(gl, vert, frag);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(values), gl.STATIC_DRAW);
    const head = gl.getUniformLocation(p.result, "head"),
      signal = gl.getUniformLocation(p.result, "signal");
    const progress = gl.getUniformLocation(p.result, "progress"),
      scale = gl.getUniformLocation(p.result, "pixelScale");
    const layout = vertexLayout(gl, p.result, buf, format);
    const stride = format.reduce((sum, [, n]) => sum + n, 0);
    return {
      shader: p.result,
      count: values.length / stride,
      bind(
        view: View,
        w: number,
        h: number,
        dpr: number,
        t: number,
        phase: number,
        pulse: number,
      ) {
        gl.useProgram(p.result);
        gl.uniform3fv(p.eye, view.eye);
        gl.uniform3fv(p.right, view.right);
        gl.uniform3fv(p.up, view.up);
        gl.uniform3fv(p.forward, view.forward);
        gl.uniform2f(p.size, w, h);
        gl.uniform2f(p.principal, view.cx, 1 - view.cy);
        gl.uniform1f(p.focal, view.focal * dpr);
        gl.uniform1f(scale, dpr);
        gl.uniform1f(head, t);
        gl.uniform1f(signal, pulse);
        gl.uniform1f(progress, phase);
        layout.bind();
      },
      end: layout.end,
    };
  }
  const data = geometry(compact);
  const thread = layer(lineVertex, lineFragment, data.lines, [
    ["position", 3],
    ["tangent", 3],
    ["stroke", 3],
    ["bend", 3],
    ["slope", 3],
  ]);
  const grains = layer(dustVertex, dustFragment, data.dust, [
    ["position", 3],
    ["scatter", 3],
    ["grain", 4],
  ]);
  const lead = gl.getUniformLocation(grains.shader, "leadPosition");
  const signal = gl.getUniformLocation(grains.shader, "signalPosition");
  const flight = gl.getUniformLocation(thread.shader, "flight");
  const orbit = gl.getUniformLocation(grains.shader, "orbit");
  const binaryFlight = gl.getUniformLocation(grains.shader, "flight");
  return (
    view: View,
    w: number,
    h: number,
    scale: number,
    t: number,
    phase: number,
    pulse: number,
    orbitAngle: number,
  ) => {
    const args = [view, w, h, scale, t, phase, pulse] as const;
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    const close = 1 - ramp(0.756, 0.849, phase);
    thread.bind(...args);
    gl.uniform1f(flight, close);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, thread.count);
    thread.end();
    grains.bind(...args);
    gl.uniform1f(orbit, orbitAngle);
    gl.uniform1f(binaryFlight, close);
    gl.uniform3fv(lead, blend(route(t), flightRoute(t), close));
    gl.uniform3fv(
      signal,
      blend(route(Math.max(0, pulse)), flightRoute(Math.max(0, pulse)), close),
    );
    gl.drawArrays(gl.POINTS, 0, grains.count);
    grains.end();
  };
}
