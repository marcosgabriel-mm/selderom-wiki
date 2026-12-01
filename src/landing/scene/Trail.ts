import {
  Camera,
  FloatType,
  HalfFloatType,
  LinearFilter,
  Mesh,
  OrthographicCamera,
  PlaneGeometry,
  RGBAFormat,
  Scene,
  ShaderMaterial,
  Vector2,
  WebGLRenderTarget,
  WebGLRenderer,
} from 'three';

/**
 * Rastro do mouse numa textura (ping-pong). R = intensidade, GB = velocidade.
 * O vertex shader das partículas lê esta textura na posição de tela de cada partícula.
 */
export class Trail {
  readonly size: number;
  private a: WebGLRenderTarget;
  private b: WebGLRenderTarget;
  private scene = new Scene();
  private cam: Camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private mat: ShaderMaterial;
  private prev = new Vector2(0.5, 0.5);
  private cur = new Vector2(0.5, 0.5);
  private energy = 0;

  constructor(size = 256, halfFloat = true) {
    this.size = size;
    const opts = {
      type: halfFloat ? HalfFloatType : FloatType,
      format: RGBAFormat,
      minFilter: LinearFilter,
      magFilter: LinearFilter,
      depthBuffer: false,
    };
    this.a = new WebGLRenderTarget(size, size, opts);
    this.b = new WebGLRenderTarget(size, size, opts);
    this.mat = new ShaderMaterial({
      uniforms: {
        uPrev: { value: this.a.texture },
        uFrom: { value: new Vector2() },
        uTo: { value: new Vector2() },
        uAspect: { value: 1 },
        uRadius: { value: 0.07 },
        uStrength: { value: 0 },
        uDecay: { value: 0.965 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uPrev;
        uniform vec2 uFrom, uTo;
        uniform float uAspect, uRadius, uStrength, uDecay;
        varying vec2 vUv;
        float segDist(vec2 p, vec2 a, vec2 b){
          vec2 pa = p - a, ba = b - a;
          float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0);
          return length(pa - ba * h);
        }
        void main(){
          vec4 prev = texture2D(uPrev, vUv);
          vec2 asp = vec2(uAspect, 1.0);
          float d = segDist(vUv * asp, uFrom * asp, uTo * asp);
          float brush = smoothstep(uRadius, 0.0, d) * uStrength;
          vec2 vel = (uTo - uFrom);
          float r = min(prev.r * uDecay + brush, 1.0);
          vec2 v = prev.gb * 0.95 + vel * brush * 6.0;
          gl_FragColor = vec4(r, v, 1.0);
        }
      `,
      depthTest: false,
      depthWrite: false,
    });
    this.scene.add(new Mesh(new PlaneGeometry(2, 2), this.mat));
  }

  get texture() {
    return this.a.texture;
  }

  /** mouse em uv de tela (0..1, origem embaixo à esquerda) */
  pointer(u: number, v: number) {
    this.cur.set(u, v);
  }

  update(gl: WebGLRenderer, aspect: number, dt: number) {
    const dist = this.cur.distanceTo(this.prev);
    // energia sobe com a velocidade e decai devagar; parado, o rastro some
    this.energy = Math.min(1, this.energy * Math.pow(0.02, dt) + dist * 18);
    const u = this.mat.uniforms;
    u.uPrev.value = this.a.texture;
    u.uFrom.value.copy(this.prev);
    u.uTo.value.copy(this.cur);
    u.uAspect.value = aspect;
    u.uStrength.value = this.energy;
    u.uDecay.value = Math.pow(0.965, dt * 60);
    const old = gl.getRenderTarget();
    gl.setRenderTarget(this.b);
    gl.render(this.scene, this.cam);
    gl.setRenderTarget(old);
    [this.a, this.b] = [this.b, this.a];
    this.prev.copy(this.cur);
  }

  dispose() {
    this.a.dispose();
    this.b.dispose();
    this.mat.dispose();
  }
}
