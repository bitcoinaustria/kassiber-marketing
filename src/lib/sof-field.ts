// The same world-space disc is seen from orbit and from inside a spiral arm.
// A mipmapped noise texture supplies dust at several scales without a raymarch.
export type Vec = [number, number, number];
export type View = {
  eye: Vec;
  right: Vec;
  up: Vec;
  forward: Vec;
  cx: number;
  cy: number;
  focal: number;
};
const center = [-1.5, -1.7, -13] as const;
const winding = (radius: number) => 2.65 * Math.log(1 + radius * 0.22);

const planeVertex = `
  attribute vec2 position;
  varying vec2 uv;
  void main() { uv=position*.5+.5; gl_Position=vec4(position,0.,1.); }
`;
export const threshold = `
  float bayer2(vec2 xy) {
    vec2 p=mod(floor(xy),2.);
    return 2.*p.x+3.*p.y-4.*p.x*p.y;
  }
  float bayerAt(vec2 xy) { return (4.*bayer2(xy)+bayer2(xy*.5)+.5)/16.; }
  float bayer() { return bayerAt(gl_FragCoord.xy); }
`;
export const amberPalette = `
  vec3 amber(float levels) {
    vec3 ink=mix(vec3(.39,.17,.072),vec3(.99,.50,.16),smoothstep(.0,.91,levels));
    return mix(ink*min(levels,1.),vec3(1.,.84,.58),smoothstep(.83,1.52,levels));
  }
`;
const uniforms = `
  uniform vec3 eye, right, up, forward, nucleus;
  uniform vec2 size, principal;
  uniform float focal, dim;
`;
const planeFragment = `
  precision highp float;
  varying vec2 uv;
  uniform sampler2D grain;
  uniform float immersion;
  ${uniforms}
  ${threshold}
  ${amberPalette}
  float noise(vec2 p) { return texture2D(grain,p/256.).r; }
  void main() {
    vec2 xy=(uv-principal)*size/focal;
    vec3 ray=normalize(forward + xy.x*right + xy.y*up);
    // Integrate an ellipsoidal halo analytically. It has depth even when the
    // disc is seen edge-on, and the low-density side fades into true black.
    vec3 haloAxes=vec3(8.7,3.8,7.3);
    vec3 eyeHalo=(eye-nucleus)/haloAxes, rayHalo=ray/haloAxes;
    float nearest=-dot(eyeHalo,rayHalo)/dot(rayHalo,rayHalo);
    vec3 shortest=eyeHalo+max(0.,nearest)*rayHalo;
    float radius2=dot(shortest,shortest);
    float bulge=exp(-radius2*1.9)*.54+exp(-radius2*.50)*.135;
    bulge*=smoothstep(-2.,7.,nearest);
    float edge=1.-smoothstep(.78,1.28,length((uv-.5)*vec2(1.38,1.65)));
    vec3 sky=vec3(.50,.22,.085)*floor(bulge*dim*11.+bayer())/11.;
    float travel=(nucleus.y-eye.y)/min(-.0001,ray.y);
    vec2 p=(eye+travel*ray-nucleus).xz;
    float r=length(p);
    if (ray.y>=-.008 || r>85.) { gl_FragColor=vec4(sky*edge,1.); return; }
    float angle=atan(p.y,p.x);
    float n=noise(p*.59);
    float blur=smoothstep(15.,52.,travel)*1.8;
    float clumps=.52*noise(p*1.72)+.30*texture2D(grain,p*4.25/256.,blur).r+.18*texture2D(grain,p*11.4/256.,blur).r;
    float silk=noise(p*9.+8.*n);
    // Two winding arms, with narrow bright ridges and dark dust lanes.
    // The projected stars below use the same logarithmic spiral.
    float wind=2.65*log(1.+r*.22);
    float phase=angle-wind+(n-.5)*.24+(clumps-.5)*.18+.08*sin(2.*angle+r*.19);
    float arms=.5+.5*cos(phase*2.);
    float ribs=.5+.5*cos(phase*24.+(n-.5)*3.2+.65*sin(angle*3.+r*.22));
    float lane=pow(arms,6.)*(.25+.75*ribs);
    float veil=exp(-r*.049)*(.12+.46*arms);
    float light=veil + exp(-r*.047)*lane*(.73+1.94*clumps);
    light*=.19+1.58*clumps*clumps+.52*n;
    float dust=pow(.5+.5*cos(phase*2.-.54+(silk-.5)*.32),24.);
    light*=1.-dust*(.41+.38*n);
    light+=1.36*exp(-r*.57)+.45*exp(-r*r*.11)+bulge*(.42+.47*clumps);
    light*=1.-smoothstep(36.,65.,r);
    float blue=smoothstep(.35,.94,cos(angle-wind+.25))*smoothstep(2.,11.,r);
    // A tilted ribbon rises above the disc between the two swap gates.
    // Its separate plane gives the close pass a different parallax from the galaxy.
    float den=ray.y+.063*ray.x-.041*ray.z;
    float distanceToRibbon=(-.33-eye.y-.063*eye.x+.041*eye.z)/min(-.0001,den);
    vec2 sheet=(eye+ray*distanceToRibbon).xz;
    float span=sheet.y+3.;
    float spine=sheet.x-2.0-.54*span-1.10*sin(span*.24);
    float fibres=.48*noise(sheet*.9)+.32*noise(sheet*2.9)+.20*noise(sheet*7.6);
    float cut=spine+(fibres-.5)*2.8;
    float ridge=exp(-abs(cut)*.72)*(.32+.68*fibres);
    ridge+=.43*exp(-abs(cut+2.7+.58*sin(span*.6))*1.6);
    float band=exp(-span*span*.009)*(1.-smoothstep(4.,12.,abs(spine)))*step(den,-.001);
    float sheetLight=band*ridge*(.28+1.6*fibres);
    float cover=band*(.19+.57*exp(-abs(cut)*.56));
    light=mix(light,light*.28+sheetLight*1.35,cover);
    blue=mix(blue,.98,min(.95,cover+sheetLight*.35));

    // Seen from within the Liquid layer, its foreground dust filters the
    // distant warm arms. The sky above the sheet retains its original colour.
    float inside=immersion*(1.-smoothstep(.68,1.12,uv.y));
    blue=mix(blue,.98,inside*(.92+.08*band));
    light+=inside*(sheetLight*.47+.08);
    float v=light*dim;
    float levels=floor(min(1.55,v*1.22/(1.+v*.24))*9.+bayer())/9.;
    vec3 warm=amber(levels);
    vec3 cool=mix(vec3(.11,.20,.32),vec3(.44,.80,.97),smoothstep(.0,1.04,levels));
    cool=mix(cool*min(levels,1.),vec3(.76,.92,.99),smoothstep(.94,1.51,levels));
    vec3 disc=mix(warm,cool,blue);
    gl_FragColor=vec4((disc+sky*(1.-max(disc.r,disc.b)))*edge,1.);
  }`;
const pointVertex = `
  attribute vec4 grainPoint;
  attribute vec2 ink;
  varying vec3 color;
  varying float density;
  ${uniforms}
  void main(){
    vec3 v=grainPoint.xyz-eye;
    float z=dot(v,forward);
    vec2 xy=vec2(dot(v,right),dot(v,up));
    gl_Position=vec4(2.*xy*focal/size + (2.*principal-1.)*z,0.,z);
    float diameter=grainPoint.w*focal/max(1.,z);
    gl_PointSize=clamp(diameter,1.,9.);
    float depth=smoothstep(.7,4.8,z)*(1.-smoothstep(76.,153.,z));
    density=ink.y*depth*min(1.05,dim)*(1.-.81*smoothstep(2.8,9.,diameter));
    color=mix(vec3(.97,.56,.25),vec3(.47,.76,.93),ink.x);
  }
`;
// Reproject the same field stars twice. During a swap their projected
// positions open into radial line segments, then contract to points again.
const streakVertex = `
  attribute vec4 grainPoint;
  attribute vec2 ink;
  attribute float end;
  uniform float jump;
  varying vec3 color;
  ${uniforms}
  void main() {
    vec3 v=grainPoint.xyz-eye;
    float z=dot(v,forward);
    vec2 delta=vec2(dot(v,right),dot(v,up))*focal/size;
    float tail=end*jump*(.034+.23*ink.y);
    gl_Position=vec4(2.*delta*(1.+tail)+(2.*principal-1.)*z,0.,z);
    float bright=abs(jump)*smoothstep(.2,3.,z)*(.10+.58*ink.y)*(1.-end*.76);
    color=mix(vec3(.94,.59,.31),vec3(.53,.82,1.),smoothstep(-.8,.8,jump))*bright;
  }`;
const pointFragment = `
  precision mediump float;
  varying vec3 color;
  varying float density;
  void main() {
    vec2 p=gl_PointCoord*2.-1.;
    float light=exp(-2.2*dot(p,p))*density;
    gl_FragColor=vec4(color*light,1.);
  }`;

export function program(
  gl: WebGLRenderingContext,
  vertex: string,
  fragment: string,
) {
  const result = gl.createProgram()!;
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(result, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(result);
  if (!gl.getProgramParameter(result, gl.LINK_STATUS))
    throw new Error("Galaxy shader unavailable");
  const uniform = (name: string) => gl.getUniformLocation(result, name);
  return {
    result,
    eye: uniform("eye"),
    right: uniform("right"),
    up: uniform("up"),
    forward: uniform("forward"),
    size: uniform("size"),
    principal: uniform("principal"),
    focal: uniform("focal"),
    dim: uniform("dim"),
    nucleus: uniform("nucleus"),
  };
}

// These meshes never change during a scroll. Bind a stored vertex layout
// per draw, with the same attributes on WebGL 1 devices without VAOs.
export function vertexLayout(
  gl: WebGLRenderingContext,
  shader: WebGLProgram,
  buffer: WebGLBuffer | null,
  format: [string, number][],
) {
  const ext = gl.getExtension("OES_vertex_array_object");
  const vao = ext?.createVertexArrayOES();
  const stride = format.reduce((sum, [, n]) => sum + n, 0) * 4;
  let offset = 0;
  const attributes = format.map(([name, count]) => {
    const location = gl.getAttribLocation(shader, name);
    const attr = { location, count, offset };
    offset += count * 4;
    return attr;
  });
  function configure() {
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    for (const { location, count, offset } of attributes) {
      gl.enableVertexAttribArray(location);
      gl.vertexAttribPointer(location, count, gl.FLOAT, false, stride, offset);
    }
  }
  if (ext && vao) {
    ext.bindVertexArrayOES(vao);
    configure();
    ext.bindVertexArrayOES(null);
    return {
      bind: () => ext.bindVertexArrayOES(vao),
      end: () => ext.bindVertexArrayOES(null),
    };
  }
  return {
    bind: configure,
    end: () => {
      for (const { location } of attributes)
        gl.disableVertexAttribArray(location);
    },
  };
}
// Render the expensive procedural disc into a small texture. The route and its
// type stay sharp at display resolution, and the final orbital view is reused.
export function createField(gl: WebGLRenderingContext, compact: boolean) {
  const plane = program(gl, planeVertex, planeFragment);
  const points = program(gl, pointVertex, pointFragment);
  const streaks = program(
    gl,
    streakVertex,
    `precision mediump float;
    varying vec3 color; void main(){gl_FragColor=vec4(color,1.);}`,
  );
  const blit = program(
    gl,
    planeVertex,
    `precision mediump float;
    varying vec2 uv; uniform sampler2D field;
    void main(){gl_FragColor=texture2D(field,uv);}`,
  );
  const composite = program(
    gl,
    planeVertex,
    `
    precision highp float;
    varying vec2 uv;
    uniform sampler2D field;
    uniform vec4 lens; // centre and Einstein radius in UV, strength
    uniform float aspect, stillness;
    void main() {
      vec2 delta=(uv-lens.xy)*vec2(aspect,1.);
      float r2=dot(delta,delta)/max(lens.z*lens.z,.000001);
      if(lens.w<=0. || r2>14.) {gl_FragColor=vec4(texture2D(field,uv).rgb*stillness,1.); return;}
      // Thin lens equation beta = theta - thetaE^2 / theta. A compact
      // falloff preserves the surrounding field. The Einstein annulus samples
      // along its tangent to stretch individual grains into image arcs.
      float bend=1.38*lens.w*exp(-.17*r2)/max(.23,r2);
      vec2 source=uv-(uv-lens.xy)*bend;
      float annulus=exp(-3.3*abs(r2-1.04))*lens.w;
      vec2 tangent=vec2(-delta.y/aspect,delta.x)*(.24*annulus);
      vec3 mid=texture2D(field,source).rgb;
      vec3 ends=max(texture2D(field,source-tangent).rgb,texture2D(field,source+tangent).rgb);
      float shade=1.-.75*lens.w*exp(-.30*r2);
      vec3 warped=max(mid,ends*(.30+.68*annulus));
      gl_FragColor=vec4(warped*shade*stillness,1.);
    }
  `,
  );
  const source = gl.createTexture();
  const framebuffer = gl.createFramebuffer();
  let cachedW = 0,
    cachedH = 0;
  let seed = 81271;
  const rand = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const normal = () =>
    Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand());
  const noise = new Uint8Array(256 * 256);
  for (let i = 0; i < noise.length; i++) noise[i] = Math.round(rand() * 255);
  const grain = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, grain);
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.LUMINANCE,
    256,
    256,
    0,
    gl.LUMINANCE,
    gl.UNSIGNED_BYTE,
    noise,
  );
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(
    gl.TEXTURE_2D,
    gl.TEXTURE_MIN_FILTER,
    gl.LINEAR_MIPMAP_LINEAR,
  );
  gl.generateMipmap(gl.TEXTURE_2D);

  function buffer(data: Float32Array) {
    const b = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    return b;
  }
  const triangle = buffer(new Float32Array([-1, -1, 3, -1, -1, 3]));
  const count = compact ? 3100 : 9200;
  const samples = new Float32Array(count * 6);
  for (let i = 0; i < count; i++) {
    const radius = 1.5 + rand() ** 1.25 * 53;
    const arm = i % 2,
      angle =
        winding(radius) +
        arm * Math.PI +
        normal() * (i % 5 === 0 ? 1.05 : 0.23);
    const x = Math.cos(angle) * radius,
      z = Math.sin(angle) * radius;
    const height = normal() * (i % 6 === 0 ? 2.45 : 0.43 + radius * 0.016);
    const blue =
      Math.max(
        0,
        Math.min(1, (Math.cos(angle - winding(radius) + 0.43) - 0.58) * 2.7),
        0.76 * Math.exp(-((x - 2) ** 2 / 81 + (z - 11) ** 2 / 36)),
      ) * Math.min(1, radius / 8);
    samples.set(
      [
        center[0] + x,
        center[1] + height,
        center[2] + z,
        0.028 + 0.14 * rand() ** 5,
        blue,
        0.12 + 0.7 * rand() ** 2,
      ],
      i * 6,
    );
  }
  const cloud = buffer(samples);
  const immersion = gl.getUniformLocation(plane.result, "immersion");
  const streakCount = compact ? 590 : 1200;
  const segments = new Float32Array(streakCount * 14);
  for (let i = 0; i < streakCount; i++) {
    for (let end = 0; end < 2; end++) {
      const k = (i * 2 + end) * 7;
      segments.set(samples.subarray(i * 6, i * 6 + 6), k);
      segments[k + 6] = end;
    }
  }
  const tails = buffer(segments);
  const jumpUniform = gl.getUniformLocation(streaks.result, "jump");
  const lensUniform = gl.getUniformLocation(composite.result, "lens");
  const stillness = gl.getUniformLocation(composite.result, "stillness");
  const aspect = gl.getUniformLocation(composite.result, "aspect");
  const quadFormat: [string, number][] = [["position", 2]];
  const baseLayout = vertexLayout(gl, plane.result, triangle, quadFormat);
  const lensLayout = vertexLayout(gl, composite.result, triangle, quadFormat);
  const flatLayout = vertexLayout(gl, blit.result, triangle, quadFormat);
  const pointLayout = vertexLayout(gl, points.result, cloud, [
    ["grainPoint", 4],
    ["ink", 2],
  ]);
  const streakLayout = vertexLayout(gl, streaks.result, tails, [
    ["grainPoint", 4],
    ["ink", 2],
    ["end", 1],
  ]);
  function bind(
    p: typeof plane,
    view: View,
    w: number,
    h: number,
    scale: number,
    dim: number,
  ) {
    gl.useProgram(p.result);
    gl.uniform3fv(p.eye, view.eye);
    gl.uniform3fv(p.right, view.right);
    gl.uniform3fv(p.up, view.up);
    gl.uniform3fv(p.forward, view.forward);
    gl.uniform3fv(p.nucleus, center);
    gl.uniform2f(p.size, w, h);
    gl.uniform2f(p.principal, view.cx, 1 - view.cy);
    gl.uniform1f(p.focal, view.focal * scale);
    gl.uniform1f(p.dim, dim);
  }
  function render(
    view: View,
    w: number,
    h: number,
    scale: number,
    dim: number,
    liquidDepth: number,
    jump: number,
  ) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    if (w !== cachedW || h !== cachedH) {
      gl.bindTexture(gl.TEXTURE_2D, source);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        w,
        h,
        0,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        null,
      );
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.framebufferTexture2D(
        gl.FRAMEBUFFER,
        gl.COLOR_ATTACHMENT0,
        gl.TEXTURE_2D,
        source,
        0,
      );
      cachedW = w;
      cachedH = h;
    }
    gl.disable(gl.DEPTH_TEST);
    gl.bindTexture(gl.TEXTURE_2D, grain);
    gl.viewport(0, 0, w, h);
    gl.disable(gl.BLEND);
    bind(plane, view, w, h, scale, dim);
    gl.uniform1f(immersion, liquidDepth);

    baseLayout.bind();
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    baseLayout.end();
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    if (Math.abs(jump) > 0.015) {
      bind(streaks, view, w, h, scale, dim);
      gl.uniform1f(jumpUniform, jump);
      streakLayout.bind();
      gl.drawArrays(gl.LINES, 0, streakCount * 2);
      streakLayout.end();
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  function display(
    w: number,
    h: number,
    x: number,
    y: number,
    radius: number,
    strength: number,
    brightness: number,
  ) {
    gl.viewport(0, 0, w, h);
    gl.disable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);
    const lensed = strength > 0.001;
    gl.useProgram(lensed ? composite.result : blit.result);
    const layout = lensed ? lensLayout : flatLayout;
    if (lensed) {
      gl.uniform4f(lensUniform, x, y, radius, strength);
      gl.uniform1f(aspect, w / h);
      gl.uniform1f(stillness, brightness);
    }
    gl.bindTexture(gl.TEXTURE_2D, source);
    layout.bind();
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    layout.end();
  }
  // Keep individual stars crisp when the procedural dust uses a smaller buffer.
  function stars(view: View, scale: number, dim: number, detail: number) {
    if (dim < .01) return;
    bind(points, view, gl.drawingBufferWidth, gl.drawingBufferHeight, scale, dim);
    pointLayout.bind();
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.drawArrays(gl.POINTS, 0, Math.floor(count * detail));
    pointLayout.end();
  }
  return { render, display, stars };
}
