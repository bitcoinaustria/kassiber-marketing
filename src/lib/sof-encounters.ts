import {
  amberPalette,
  threshold,
  program,
  vertexLayout,
  type Vec,
  type View,
} from "./sof-field";
import { mix, nodes, offset, ramp } from "./sof-route";

// The image spans +/-15.5 Schwarzschild radii. Its capture boundary is
// the critical impact parameter, sqrt(27)/2 in the same units.
const diskExtent = 15.5 / (Math.sqrt(27) / 2);
const vertex = `
  attribute vec3 position,tangent;
  attribute vec4 stroke; // path fraction, side, kind, arm
  uniform vec3 eye,right,up,forward;
  uniform vec2 size,principal;
  uniform float focal,pixelScale,horizon,binaryAngle;
  varying vec4 line;
  varying vec2 disc;
  void main() {
    float u=stroke.x, side=stroke.y, kind=stroke.z, arm=stroke.w;
    vec3 loc=position, direction=tangent;
    if(kind==7.) {
      float a=binaryAngle+arm*3.14159-(1.-u)*1.32;
      vec3 orbit=vec3(.70*cos(a),.31*sin(a)+.21*cos(a),-.19*sin(a));
      loc+=orbit;
      direction=vec3(-.70*sin(a),.31*cos(a)-.21*sin(a),-.19*cos(a));
    }
    vec3 v=loc-eye;
    float z=dot(v,forward);
    vec2 xy=vec2(dot(v,right),dot(v,up));
    vec4 clip=vec4(2.*xy*focal/size+(2.*principal-1.)*z,z-.8,z);
    vec2 t=vec2(dot(direction,right),dot(direction,up))-xy/max(.5,z)*dot(direction,forward);
    vec2 n=vec2(-t.y,t.x)/max(.0001,length(t));
    float d=side*3.;
    vec2 px=n*d;
    if (kind==10.) {
      // A point of light at each wallet or transfer on the wider map.
      px=tangent.xy*(3.+4.*arm);
      d=tangent.y;
      u=tangent.x;
    }
    disc=vec2(0.);
    if (kind==8.) {
      disc=tangent.xy*horizon*${diskExtent.toFixed(7)};
      px=disc;
    }
    clip.xy+=px*pixelScale*2./size*z;
    gl_Position=clip;
    line=vec4(u,d,kind,arm);
  }`;
const fragment = `
  precision highp float;
  varying vec4 line;
  varying vec2 disc;
  uniform float exposure,horizon,feeding;
  uniform sampler2D diskImage;
  uniform float diskLight, fieldScale, pixelScale;
  ${threshold}
  ${amberPalette}
  void main() {
    // Round the kind: perspective-correct interpolation of a constant varying can land on
    // 7.9999 across a tilted quad, and an exact compare would paint the disk as a cream block.
    float u=line.x,d=abs(line.y),kind=floor(line.z+.5),arm=line.w;
    if(kind==8.) {
      float edge=length(disc)-horizon;
      vec2 fieldPixel=gl_FragCoord.xy*fieldScale/pixelScale;
      vec2 samplePoint=disc+(floor(fieldPixel)+.5-fieldPixel)/fieldScale;
      vec2 uv=.5+samplePoint/(2.*horizon*${diskExtent.toFixed(7)});
      vec4 gas=texture2D(diskImage,uv);
      // A quiet photon rim remains legible at the scale of the final map.
      float outline=1.-smoothstep(.16,1.08,abs(edge));
      float map=1.-smoothstep(5.,14.,horizon);
      float rim=outline*max(map,.36*(1.-diskLight));
      gas.a*=1.-map*smoothstep(-1.,1.,edge);
      float light=(.61*gas.r+.64*gas.g)*diskLight;
      float levels=floor(9.*light+bayerAt(fieldPixel))/9.;
      vec3 color=amber(levels);
      // The captured sky stays black. Out in the disk, let low-emission
      // lanes share some of the galaxy's glow between the brighter strands.
      float core=1.-smoothstep(-.8,1.,edge);
      float opacity=gas.a*mix(.24+.62*smoothstep(.04,.79,light),1.,core);
      float alpha=max(opacity,rim)*exposure;
      gl_FragColor=vec4((color*gas.a+vec3(1.,.80,.51)*rim)*exposure,alpha);
      return;
    }
    if(kind>=9.) {
      vec3 ink=mix(vec3(1.,.61,.28),vec3(.39,.75,1.),step(.64,arm));
      float radial=dot(vec2(u,d),vec2(u,d));
      float alpha=kind==10.?exp(-radial*14.)+.17*exp(-radial*3.):
        (.13+.33*arm)*(1.-smoothstep(.0,1.05,d));
      gl_FragColor=vec4(ink*alpha*exposure,alpha*exposure);
      return;
    }
    float strength=exposure, halfWidth=.70;
    vec3 ink=vec3(.93,.68,.44);
    if(kind==3.) {
      // The near, advancing side of the disk catches more light.
      ink=mix(vec3(.78,.32,.11),vec3(1.,.72,.42),fract(arm*.618));
      strength*= (.46+.45*fract(arm*.38))*(.32+.68*sin(u*3.0+.12))*(.68+.32*cos(u*5.2+arm*.71));
      float grain=fract(feeding+.618*arm);
      float crest=exp(-abs(u-grain)*68.);
      strength=strength*1.6 + exposure*crest*1.3;
      halfWidth=.69+.80*crest;
    } else if (kind==7.) {
      ink=vec3(.94,.73,.47);
      strength*=.18+.68*u*u;
    }
    float edge=1.-smoothstep(max(0.,halfWidth-.42),halfWidth+.52,d);
    float alpha=min(1.,strength*edge);
    gl_FragColor=vec4(ink*alpha,alpha);
  }`;

export function createEncounters(
  gl: WebGLRenderingContext,
  image: HTMLImageElement,
) {
  const shader = program(gl, vertex, fragment);
  const values: number[] = [];
  type Range = [number, number];
  const stride = 10;
  let start = 0;
  function strip(vertices: number[]) {
    if (values.length > start * stride)
      values.push(...values.slice(-stride), ...vertices.slice(0, stride));
    values.push(...vertices);
  }
  function finish(): Range {
    const end = values.length / stride;
    const range: Range = [start, end - start];
    start = end;
    return range;
  }
  function path(points: Vec[], kind: number, arm: number) {
    const verts: number[] = [];
    points.forEach((v, j) => {
      const a = points[Math.max(0, j - 1)],
        b = points[Math.min(points.length - 1, j + 1)];
      for (const side of [-1, 1])
        verts.push(
          ...v,
          b[0] - a[0],
          b[1] - a[1],
          b[2] - a[2],
          j / (points.length - 1),
          side,
          kind,
          arm,
        );
    });
    strip(verts);
  }
  // Unrelated activity is a separate, seeded 3D mesh. The camera reveals it
  // only on the pullback. No other wallet becomes part of the selected path.
  function star(point: Vec, ink: number) {
    const vertices: number[] = [];
    for (const x of [-1, 1]) for (const y of [-1, 1])
      vertices.push(...point, x, y, 0, 0, 0, 10, ink);
    strip(vertices);
  }
  let seed = 391;
  const random = () => (seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296;
  function connect(a: Vec, b: Vec, ink: number) {
    const bend = (random() - .5) * 2.4;
    path(Array.from({ length: 10 }, (_, j) => {
      const t = j / 9;
      return [mix(a[0], b[0], t), mix(a[1], b[1], t) + bend * Math.sin(t * Math.PI), mix(a[2], b[2], t)];
    }), 9, ink);
  }
  let previous: Vec | undefined;
  for (let i = 0; i < 38; i++) {
    const center: Vec = [random() * 65 - 22, random() * 27 - 12, random() * 27 - 18];
    const ink = random();
    if (previous && i % 3) connect(previous, center, ink);
    previous = center;
    const points = [center];
    star(center, ink);
    for (let j = 0; j < 11; j++) {
      const a = random() * Math.PI * 2;
      const r = 1 + 6 * random();
      const point = offset(center, [r * Math.cos(a), r * Math.sin(a) * .68, random() * 5 - 2.5]);
      connect(points[Math.floor(random() * points.length)], point, ink);
      star(point, ink);
      points.push(point);
    }
  }
  const network = finish();
  for (let arm = 0; arm < 13; arm++) {
    const points = Array.from({ length: 65 }, (_, j) => {
      const u = j / 64;
      const r = mix(3.7 + 1.8 * Math.sin(arm * 1.7) ** 2, 0.18, u);
      const a = arm * 2.4 + u * (2.2 + 0.65 * Math.sin(arm)) + 2.7 * u * u;
      const x = r * Math.cos(a),
        y = r * Math.sin(a);
      return offset(nodes[4], [x, -0.19 * x + 0.41 * y, -0.28 * y]);
    });
    path(points, 3, arm);
  }
  const accretion = finish();
  for (let i = 0; i < 2; i++)
    path(
      Array.from({ length: 24 }, () => nodes[1]),
      7,
      i,
    );
  const binary = finish();
  // The inclined disk only occupies the middle half of the square texture.
  const quad: number[] = [];
  for (const [x, y] of [
    [-1, -0.54],
    [1, -0.54],
    [-1, 0.54],
    [1, 0.54],
  ]) {
    quad.push(...nodes[4], x, y, 0, 0, 0, 8, 0);
  }
  strip(quad);
  const disk = finish();
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(values), gl.STATIC_DRAW);
  const layout = vertexLayout(gl, shader.result, buf, [
    ["position", 3],
    ["tangent", 3],
    ["stroke", 4],
  ]);
  const uniform = (name: string) => gl.getUniformLocation(shader.result, name);
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.activeTexture(gl.TEXTURE0);
  gl.useProgram(shader.result);
  gl.uniform1i(uniform("diskImage"), 1);
  const grid = uniform("fieldScale");
  const diskLight = uniform("diskLight");
  const feeding = uniform("feeding");
  const scale = uniform("pixelScale"),
    horizon = uniform("horizon"),
    angle = uniform("binaryAngle");
  const exposure = uniform("exposure");
  function draw(range: Range, opacity: number) {
    if (opacity <= 0.002) return;
    gl.uniform1f(exposure, opacity);
    gl.drawArrays(gl.TRIANGLE_STRIP, range[0], range[1]);
  }
  return (
    v: View,
    w: number,
    h: number,
    dpr: number,
    p: number,
    radius: number,
    orbit: number,
    fieldScale: number,
  ) => {
    gl.useProgram(shader.result);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    layout.bind();
    gl.uniform3fv(shader.eye, v.eye);
    gl.uniform3fv(shader.right, v.right);
    gl.uniform3fv(shader.up, v.up);
    gl.uniform3fv(shader.forward, v.forward);
    gl.uniform2f(shader.size, w, h);
    gl.uniform2f(shader.principal, v.cx, 1 - v.cy);
    gl.uniform1f(shader.focal, v.focal * dpr);
    gl.uniform1f(scale, dpr);
    gl.uniform1f(horizon, radius);
    gl.uniform1f(grid, fieldScale);
    gl.uniform1f(angle, orbit);
    gl.uniform1f(feeding, 1.67 * ramp(0.449, 0.532, p));
    draw(network, ramp(.765, .818, p) * (1 - ramp(.835, .862, p)));
    draw(binary, ramp(0.159, 0.212, p) * (1 - ramp(0.302, 0.341, p)));
    const near = ramp(0.443, 0.511, p) * (1 - ramp(0.642, 0.702, p));
    const quiet = ramp(0.522, 0.539, p);
    draw(accretion, near * (0.79 - 0.73 * quiet + 0.18 * ramp(0.54, 0.56, p)));
    const encounter = ramp(0.444, 0.493, p);
    const hush = ramp(0.518, 0.542, p);
    const returnLight = ramp(0.64, 0.69, p);
    gl.uniform1f(diskLight, 1 - hush * (0.76 - 0.35 * returnLight));
    draw(disk, encounter);
    layout.end();
  };
}
