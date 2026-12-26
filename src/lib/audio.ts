/**
 * Som do site, 100% procedural (WebAudio): zumbido, vento, sinos e uma pequena
 * trilha que se compõe com o scroll (caixinha de música das Filhas, tema de cada
 * jogador). Módulo único: continua tocando ao navegar entre landing, wiki e mapa.
 */
type Listener = (on: boolean) => void;
type Voice = 'musicbox' | 'harp' | 'pad' | 'marimba' | 'harpsichord' | 'brass' | 'celesta' | 'metal' | 'demon' | 'orgao' | 'violino';

export type Scene = 'hero' | 'filhas' | 'jogadores' | 'fim' | 'wiki' | 'mapa' | 'lugar';

interface Pattern {
  steps: (number | null)[]; // notas MIDI por colcheia
  bpm: number;
  voice: Voice;
  root: number; // nota MIDI do zumbido
  gain: number;
  /** por passo: 0 normal, 1 abafada (desconhecida), 2 rachada (morta) */
  color?: number[];
}

/** Temas dos jogadores (8 colcheias em loop). */
const MOTIFS: Record<string, Pattern> = {
  mike: { steps: [62, 69, 74, 76, 74, 69, 65, 69], bpm: 78, voice: 'celesta', root: 38, gain: 0.8 },
  kael: { steps: [46, null, 49, null, 53, null, 52, null], bpm: 58, voice: 'pad', root: 34, gain: 0.8 },
  bhalin: { steps: [65, 69, 72, 69, 70, 67, 64, 67], bpm: 104, voice: 'marimba', root: 41, gain: 0.8 },
  annatar: { steps: [69, 67, 64, null, 62, 64, 60, null], bpm: 56, voice: 'musicbox', root: 45, gain: 0.7 },
  paimon: { steps: [41, null, 44, 47, null, 50, 47, null], bpm: 70, voice: 'brass', root: 29, gain: 0.8 },
  ophilia: { steps: [76, 80, 83, 88, 83, 80, 76, 71], bpm: 64, voice: 'celesta', root: 40, gain: 0.6 },
  morgana: { steps: [67, 70, 74, 79, 78, 74, 70, 74], bpm: 96, voice: 'harpsichord', root: 43, gain: 0.7 },
  corvo: { steps: [43, null, 43, 55, null, 46, null, 50], bpm: 92, voice: 'metal', root: 31, gain: 0.7 },
  zadrak: { steps: [40, 46, null, 40, 46, 52, null, 46], bpm: 80, voice: 'demon', root: 28, gain: 0.7 },
  // Nico: pentatônica dedilhada, como o bandolim que ele materializa
  nico: { steps: [64, 67, 69, 72, 69, 67, 64, 62], bpm: 88, voice: 'harp', root: 40, gain: 0.7 },
};

/** O que se ouve dentro de cada lugar, em cada clima dele (src/lugares/<id>/index.tsx). Sem entrada aqui, fica só o zumbido e o vento. */
const LUGAR: Record<string, Record<string, { root: number; pattern?: Pattern }>> = {
  igreja: {
    porta: { root: 36, pattern: { steps: [60, null, 67, null, 72, null, 67, null, 65, null, 69, null, 64, null, 67, null], bpm: 46, voice: 'orgao', root: 36, gain: 0.7 } },
    dia: { root: 36, pattern: { steps: [60, null, 67, null, 72, null, 67, null, 65, null, 69, null, 64, null, 67, null], bpm: 46, voice: 'orgao', root: 36, gain: 0.7 } },
    noite: { root: 29 },
    luta: { root: 28, pattern: { steps: [40, null, 40, 41, null, 40, null, 46], bpm: 104, voice: 'demon', root: 28, gain: 0.6 } },
    // o Dó de Sonata, rachado
    pedra: { root: 36, pattern: { steps: [60, null, 63, null, 60, null, 66, null], bpm: 58, voice: 'musicbox', root: 36, gain: 0.8, color: [2, 2, 2, 2, 2, 2, 2, 2] } },
    queda: { root: 33, pattern: { steps: [60, null, null, null, 57, null, null, null], bpm: 44, voice: 'musicbox', root: 33, gain: 0.6, color: [2, 0, 0, 0, 1, 0, 0, 0] } },
    /** a sala parada, com o vitral tampado */
    cupula: { root: 31 },
    almas: { root: 38, pattern: { steps: [62, 69, 74, 78, 81, 78, 74, 69], bpm: 66, voice: 'celesta', root: 38, gain: 0.75 } },
  },
  // um alaúde de canto de sala: anima a casa cheia, vai sumindo de madrugada
  taverna: {
    porta: { root: 38, pattern: { steps: [62, 69, 66, 69, 64, 69, 67, 69, 62, 69, 66, 71, 69, null, 66, 64], bpm: 84, voice: 'harp', root: 38, gain: 0.6 } },
    noite: { root: 38, pattern: { steps: [62, 66, 69, 66, 71, 69, 66, 64, 62, 66, 69, 74, 71, 69, 66, null], bpm: 104, voice: 'harp', root: 38, gain: 0.7 } },
    manha: { root: 38, pattern: { steps: [62, 69, 66, 69, 64, 69, 67, 69, 62, 69, 66, 71, 69, null, 66, 64], bpm: 84, voice: 'harp', root: 38, gain: 0.6 } },
    madrugada: { root: 33, pattern: { steps: [57, null, null, 60, null, null, 64, null, 62, null, null, null, 53, null, null, null], bpm: 58, voice: 'harp', root: 33, gain: 0.5 } },
    // a escala que Mike achou no porão, sempre a mesma
    mesa: { root: 36, pattern: { steps: [60, null, 64, null, 62, null, 67, null, 65, null, 69, null, null, null, null, null], bpm: 66, voice: 'musicbox', root: 36, gain: 0.6 } },
    palco: { root: 33 },
  },
  // o motor é o zumbido; por cima dele, pouca coisa
  'cria-trilhas': {
    porta: { root: 34, pattern: { steps: [58, null, 65, null, 62, null, 69, null, 67, null, 65, null, 62, null, null, null], bpm: 72, voice: 'harp', root: 34, gain: 0.55 } },
    corredor: { root: 34, pattern: { steps: [58, null, 65, null, 62, null, 69, null, 67, null, 65, null, 62, null, null, null], bpm: 72, voice: 'harp', root: 34, gain: 0.6 } },
    papeis: { root: 37, pattern: { steps: [73, null, 80, null, 77, null, null, 84, null, null, 80, null, null, null, null, null], bpm: 70, voice: 'celesta', root: 37, gain: 0.55 } },
    // um coração, com um tempo a mais do que devia
    maca: { root: 30, pattern: { steps: [42, 42, null, null, null, 42, 42, null, null, null], bpm: 62, voice: 'marimba', root: 30, gain: 0.7 } },
    voo: { root: 39, pattern: { steps: [63, 70, 75, 79, 77, 75, 70, 67, 65, 72, 77, 80, 79, 77, 72, 70], bpm: 92, voice: 'harp', root: 39, gain: 0.65 } },
    falas: { root: 32, pattern: { steps: [68, null, null, null, 63, null, null, null, null, null, 67, null, null, null, null, null], bpm: 50, voice: 'musicbox', root: 32, gain: 0.5 } },
    vazio: { root: 30, pattern: { steps: [66, null, null, null, null, null, 61, null, null, null, null, null, 64, null, null, null], bpm: 44, voice: 'musicbox', root: 30, gain: 0.45 } },
    leme: { root: 29 },
  },
  // passo de tropa de dia; de noite sobra o tambor, e depois nem ele
  quartel: {
    porta: { root: 38, pattern: { steps: [50, null, 57, 50, null, null, 57, null, 50, null, 57, 50, null, 62, 57, null], bpm: 96, voice: 'marimba', root: 38, gain: 0.55 } },
    soldados: { root: 38, pattern: { steps: [50, null, 57, 50, null, null, 57, null, 50, null, 57, 50, null, 62, 57, null], bpm: 96, voice: 'marimba', root: 38, gain: 0.6 } },
    capita: { root: 38, pattern: { steps: [62, null, null, 69, null, null, 67, null, 65, null, null, 62, null, null, null, null], bpm: 76, voice: 'harp', root: 38, gain: 0.55 } },
    explosao: { root: 26, pattern: { steps: [38, null, 38, 39, null, 38, 45, null], bpm: 116, voice: 'demon', root: 26, gain: 0.5 } },
    acorda: { root: 31, pattern: { steps: [55, null, null, null, null, 58, null, null, 54, null, null, null, null, null, null, null], bpm: 48, voice: 'musicbox', root: 31, gain: 0.5 } },
    grade: { root: 28 },
  },
  // sala de leitura: o relógio da torre marca, e quase ninguém fala
  biblioteca: {
    porta: { root: 36, pattern: { steps: [72, null, 67, null, 72, null, 67, null, 76, null, 67, null, 74, null, 67, null], bpm: 60, voice: 'harp', root: 36, gain: 0.45 } },
    balcao: { root: 33, pattern: { steps: [69, null, 64, null, 69, null, 64, null, 72, null, 64, null, 71, null, 63, null], bpm: 60, voice: 'marimba', root: 33, gain: 0.5 } },
    // alguém espera do lado de fora, e só o relógio responde
    escada: { root: 31, pattern: { steps: [67, null, null, null, 62, null, null, null], bpm: 60, voice: 'marimba', root: 31, gain: 0.4 } },
    devolve: { root: 36, pattern: { steps: [72, 76, 79, null, 77, 76, 74, null, 76, 79, 84, null, 83, 79, null, null], bpm: 78, voice: 'harp', root: 36, gain: 0.55 } },
    estrelas: { root: 31 },
  },
  palacio: {
    porta: { root: 38, pattern: { steps: [62, null, 69, null, 74, null, 69, null, 66, null, 71, null, 74, null, 78, null], bpm: 66, voice: 'harp', root: 38, gain: 0.5 } },
    cinco: { root: 35, pattern: { steps: [66, null, 71, null, 74, null, 71, null, 64, null, 69, null, 73, null, 69, null], bpm: 58, voice: 'harp', root: 35, gain: 0.5 } },
    // uma pavana: mesa comprida, talher de prata e todo mundo tentando se comportar
    banquete: { root: 38, pattern: { steps: [62, 66, 69, null, 74, 73, 69, null, 67, 71, 74, null, 73, 69, 66, null], bpm: 92, voice: 'harpsichord', root: 38, gain: 0.45 } },
    ceu: { root: 26 },
    herois: { root: 33 },
  },
  // a loja borbulha: três tempos, um pouco tortos
  misturas: {
    porta: { root: 41, pattern: { steps: [65, null, 69, 72, null, 69, 64, null, 70, 72, null, 67], bpm: 88, voice: 'harp', root: 41, gain: 0.5 } },
    nariz: { root: 41, pattern: { steps: [53, null, 60, null, 57, null, 52, null, 58, null, 55, null], bpm: 96, voice: 'marimba', root: 41, gain: 0.55 } },
    perfumes: { root: 38, pattern: { steps: [74, null, null, 77, null, 81, null, null, 79, null, 76, null], bpm: 66, voice: 'celesta', root: 38, gain: 0.5 } },
    norte: { root: 33, pattern: { steps: [69, null, null, null, 64, null, null, null, 65, null, null, null, null, null, null, null], bpm: 54, voice: 'musicbox', root: 33, gain: 0.45 } },
    sapo: { root: 34 },
  },
  // madrugada numa torre: cravo ao longe, e um violino que não acerta
  torre: {
    porta: { root: 31, pattern: { steps: [55, null, 62, null, 58, null, 62, null, 53, null, 60, null, 57, null, 60, null], bpm: 60, voice: 'harp', root: 31, gain: 0.45 } },
    janela: { root: 31, pattern: { steps: [67, null, null, null, 70, null, null, null, 65, null, null, null, null, null, null, null], bpm: 54, voice: 'celesta', root: 31, gain: 0.5 } },
    corredor: { root: 26, pattern: { steps: [43, null, null, 43, null, null, null, null, 41, null, null, 41, null, null, null, null], bpm: 72, voice: 'marimba', root: 26, gain: 0.5 } },
    // o tema do Kael, desafinado
    violinos: { root: 34, pattern: { steps: [58, null, 61, null, 65, null, 64, null, null, null, null, null, null, null, null, null], bpm: 66, voice: 'violino', root: 34, gain: 0.7, color: [2, 0, 2, 0, 2, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0] } },
    partitura: { root: 31 },
  },
  // uma valsa de beira de rio: a casa cheia, depois quase ninguém
  'rio-fluente': {
    porta: { root: 38, pattern: { steps: [62, null, 69, 65, null, 69, 60, null, 67, 64, null, 67], bpm: 80, voice: 'harp', root: 38, gain: 0.5 } },
    balcao: { root: 38, pattern: { steps: [62, 65, 69, 74, null, 69, 60, 64, 67, 72, null, 67], bpm: 104, voice: 'marimba', root: 38, gain: 0.55 } },
    poste: { root: 41, pattern: { steps: [65, null, null, 72, null, null, 69, null, null, 67, null, null], bpm: 72, voice: 'musicbox', root: 41, gain: 0.45 } },
    lareira: { root: 26, pattern: { steps: [50, null, null, null, 57, null, null, null, 53, null, null, null], bpm: 56, voice: 'harp', root: 26, gain: 0.5 } },
    luzes: { root: 38 },
  },
};

const SCALE = [60, 62, 64, 65, 67, 69, 71, 72]; // Dó Ré Mi Fá Sol Lá Si Dó
const SCENE_GAIN: Record<Scene, number> = { hero: 0.9, filhas: 0.85, jogadores: 0.8, fim: 0.8, wiki: 0.45, mapa: 0.65, lugar: 0.75 };
const STORAGE = 'selderom:som';

const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

class SoundEngine {
  on = false;
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private tone!: BiquadFilterNode; // filtro geral (mergulho abafa tudo)
  private bed!: GainNode; // zumbido + vento
  private seqBus!: GainNode; // trilha
  private delay!: DelayNode;
  private drones: OscillatorNode[] = [];
  private listeners = new Set<Listener>();
  private chimeTimer = 0;
  private schedTimer = 0;
  private pattern: Pattern | null = null;
  private nextPattern: Pattern | null = null;
  private step = 0;
  private nextTime = 0;
  private currentScene: Scene = 'hero';
  private distortion: WaveShaperNode | null = null;

  /** o usuário deixou o som ligado da última vez? (só liga depois de um gesto) */
  get wanted() {
    return localStorage.getItem(STORAGE) === '1';
  }

  subscribe(fn: Listener) {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }

  private emit() {
    this.listeners.forEach((fn) => fn(this.on));
  }

  private build() {
    const ctx = new AudioContext();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 0;
    this.tone = ctx.createBiquadFilter();
    this.tone.type = 'lowpass';
    this.tone.frequency.value = 20000;
    this.master.connect(this.tone).connect(ctx.destination);

    this.bed = ctx.createGain();
    this.bed.gain.value = 1;
    this.bed.connect(this.master);
    this.seqBus = ctx.createGain();
    this.seqBus.gain.value = 0;
    this.seqBus.connect(this.master);

    // eco escuro compartilhado
    this.delay = ctx.createDelay(2);
    this.delay.delayTime.value = 0.42;
    const fb = ctx.createGain();
    fb.gain.value = 0.36;
    const damp = ctx.createBiquadFilter();
    damp.type = 'lowpass';
    damp.frequency.value = 1900;
    this.delay.connect(damp).connect(fb).connect(this.delay);
    damp.connect(this.master);

    // zumbido grave (segue a tônica da cena)
    const droneFilter = ctx.createBiquadFilter();
    droneFilter.type = 'lowpass';
    droneFilter.frequency.value = 320;
    droneFilter.Q.value = 2;
    const droneGain = ctx.createGain();
    droneGain.gain.value = 0.045;
    droneFilter.connect(droneGain).connect(this.bed);
    for (const [ratio, det] of [
      [1, -6],
      [1, 7],
      [1.5, 3],
      [2, -4],
    ]) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = mtof(33) * ratio;
      o.detune.value = det;
      o.connect(droneFilter);
      o.start();
      this.drones.push(o);
    }
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.05;
    const lfoAmt = ctx.createGain();
    lfoAmt.gain.value = 140;
    lfo.connect(lfoAmt).connect(droneFilter.frequency);
    lfo.start();

    // vento: ruído rosa num passa-banda que respira
    const len = ctx.sampleRate * 4;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let b0 = 0,
      b1 = 0,
      b2 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + w * 0.029;
      b1 = 0.985 * b1 + w * 0.032;
      b2 = 0.95 * b2 + w * 0.048;
      data[i] = (b0 + b1 + b2) * 0.6;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    noise.loop = true;
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 500;
    band.Q.value = 0.6;
    const windGain = ctx.createGain();
    windGain.gain.value = 0.1;
    noise.connect(band).connect(windGain).connect(this.bed);
    noise.start();
    const wl = ctx.createOscillator();
    wl.frequency.value = 0.07;
    const wlAmt = ctx.createGain();
    wlAmt.gain.value = 260;
    wl.connect(wlAmt).connect(band.frequency);
    wl.start();

    // distorção do Za'drak
    const curve = new Float32Array(1024);
    for (let i = 0; i < curve.length; i++) {
      const x = (i / curve.length) * 2 - 1;
      curve[i] = Math.tanh(x * 3.2);
    }
    this.distortion = ctx.createWaveShaper();
    this.distortion.curve = curve;
    this.distortion.connect(this.seqBus);
  }

  // ---------------- liga/desliga ----------------
  start() {
    if (!this.ctx) this.build();
    const ctx = this.ctx!;
    void ctx.resume();
    this.on = true;
    localStorage.setItem(STORAGE, '1');
    this.master.gain.cancelScheduledValues(ctx.currentTime);
    this.master.gain.setTargetAtTime(SCENE_GAIN[this.currentScene], ctx.currentTime, 1.2);
    this.scheduleChimes();
    this.startSequencer();
    this.emit();
  }

  stop() {
    this.on = false;
    localStorage.setItem(STORAGE, '0');
    if (this.ctx) this.master.gain.setTargetAtTime(0, this.ctx.currentTime, 0.4);
    clearTimeout(this.chimeTimer);
    clearInterval(this.schedTimer);
    this.emit();
  }

  toggle() {
    if (this.on) this.stop();
    else this.start();
  }

  // ---------------- cenas ----------------
  scene(s: Scene) {
    if (s === this.currentScene) return;
    this.currentScene = s;
    if (s === 'hero' || s === 'fim' || s === 'wiki' || s === 'mapa' || s === 'lugar') this.setPattern(null);
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    if (this.on) this.master.gain.setTargetAtTime(SCENE_GAIN[s], t, 1.5);
    if (s === 'wiki' || s === 'mapa' || s === 'hero' || s === 'fim') this.setRoot(33);
  }

  /** Filhas: toca a nota da que entrou e monta a caixinha com todas até ela. */
  daughters(active: number, filhas: { revelado: boolean; morto: boolean }[]) {
    if (active < 0) {
      this.setPattern(null);
      return;
    }
    const colorOf = (i: number) => (filhas[i]?.morto ? 2 : filhas[i]?.revelado ? 0 : 1);
    this.note(SCALE[active] ?? 72, 'musicbox', this.ctx ? this.ctx.currentTime + 0.02 : 0, 1.1, colorOf(active));
    // padrão: sobe pelas notas já ouvidas e volta, em 8 colcheias
    const pool = SCALE.slice(0, active + 1);
    const steps: number[] = [];
    const color: number[] = [];
    for (let k = 0; k < 8; k++) {
      const idx = pool.length === 1 ? 0 : k < pool.length ? k : Math.max(0, 2 * pool.length - 2 - k) % pool.length;
      steps.push(pool[idx]);
      color.push(colorOf(idx));
    }
    this.setRoot(36);
    this.setPattern({ steps, bpm: 72, voice: 'musicbox', root: 36, gain: 0.55, color });
  }

  /** Jogadores: troca para o tema do personagem. */
  player(id: string | null) {
    if (!id) {
      this.setPattern(null);
      return;
    }
    const m = MOTIFS[id];
    if (!m) return;
    this.setRoot(m.root);
    this.setPattern(m);
    if (this.ctx && this.on) {
      // acorde de entrada
      const t = this.ctx.currentTime + 0.03;
      const notes = m.steps.filter((x): x is number => x !== null).slice(0, 3);
      notes.forEach((n, i) => this.note(n, m.voice, t + i * 0.06, 0.7 * m.gain));
    }
  }

  // ---------------- dentro de um lugar ----------------
  lugar(id: string | null, clima = 'porta') {
    const c = id ? LUGAR[id]?.[clima] : undefined;
    this.setPattern(c?.pattern ?? null);
    if (c) this.setRoot(c.root);
    if (!this.on || !this.ctx) return;
    const t = this.ctx.currentTime + 0.02;
    if (id !== 'igreja') return;
    if (clima === 'noite') this.noise(t, 2.6, 'lowpass', 160, 50, 0.16);
    if (clima === 'luta') this.trovao();
    if (clima === 'cupula') this.chapa(true);
    if (clima === 'almas') this.noise(t, 3.4, 'bandpass', 500, 2600, 0.05, 1.4);
  }

  /** uma corda do alaúde da taverna: de Dó a Si */
  alaude(i: number, forca = 1) {
    if (!this.on || !this.ctx) return;
    const t = this.ctx.currentTime + 0.01;
    this.note(SCALE[i] - 12, 'harp', t, 0.85 * forca);
    this.note(SCALE[i], 'harp', t + 0.012, 0.4 * forca);
  }
  /** as sete soaram e o sol nasce */
  amanhece() {
    if (!this.on || !this.ctx) return;
    const t = this.ctx.currentTime + 0.05;
    [48, 55, 60, 64, 67, 72, 76].forEach((m, i) => this.note(m, 'harp', t + i * 0.16, 0.6));
    this.note(48, 'pad', t + 0.4, 0.5);
    this.note(64, 'pad', t + 1.2, 0.4);
  }

  /** a roda do Cria-Trilhas: cada runa que acende sobe um degrau, por cima do clique da catraca */
  runa(n: number) {
    if (!this.on || !this.ctx) return;
    const t = this.ctx.currentTime + 0.01;
    this.noise(t, 0.05, 'bandpass', 1500, 700, 0.07, 5);
    this.note([53, 56, 58, 60, 63][n % 5] + 12 * Math.floor(n / 5), 'celesta', t, 0.55);
  }
  /** as dezesseis acesas: o motor pega, o ar passa e ele sobe */
  levanta() {
    if (!this.on || !this.ctx) return;
    const t = this.ctx.currentTime + 0.05;
    this.noise(t, 6, 'lowpass', 70, 420, 0.2);
    this.noise(t + 1.4, 6.5, 'bandpass', 260, 1500, 0.06, 0.8);
    this.note(41, 'pad', t + 0.2, 0.6);
    [53, 60, 65, 68, 72, 77, 80, 84].forEach((m, i) => this.note(m, 'harp', t + 3.4 + i * 0.34, 0.5));
    this.note(53, 'pad', t + 5, 0.45);
  }

  /** relicário: um dente de anel de metal; `n` de 0 (fora) a 2 (dentro) */
  dente(n: number) {
    if (!this.on || !this.ctx) return;
    const t = this.ctx.currentTime + 0.005;
    this.noise(t, 0.035, 'bandpass', 2300 + n * 700, 1400, 0.1, 7);
    this.note(50 + n * 5, 'marimba', t, 0.12);
  }
  /** a luz atravessa mais um trecho do caminho */
  trecho(n: number) {
    if (!this.on || !this.ctx) return;
    const t = this.ctx.currentTime + 0.02;
    this.noise(t, 0.2, 'lowpass', 420, 90, 0.2);
    this.note([52, 59, 64, 71][Math.min(3, n - 1)], 'celesta', t + 0.03, 0.8);
  }
  /** o orbe: a luz corre, ele se vira, a trava solta e as pétalas descem */
  orbeAbre() {
    if (!this.on || !this.ctx) return;
    const t = this.ctx.currentTime + 0.05;
    this.noise(t + 0.2, 3, 'bandpass', 300, 2400, 0.05, 1.2);
    [52, 55, 59, 62, 66, 67, 71].forEach((m, i) => this.note(m, 'celesta', t + 0.4 + i * 0.34, 0.45));
    this.noise(t + 1.6, 2, 'lowpass', 130, 60, 0.26);
    this.noise(t + 3.7, 0.4, 'lowpass', 700, 70, 0.34);
    this.note(33, 'metal', t + 3.7, 0.7);
    for (let i = 0; i < 16; i++) this.noise(t + 4.5 + i * 0.15, 0.04, 'bandpass', 1500 + (i % 3) * 300, 900, 0.07, 7);
    this.noise(t + 4.5, 2.6, 'lowpass', 240, 90, 0.18);
    this.note(40, 'pad', t + 4.4, 0.6);
    [64, 71, 76, 83].forEach((m, i) => this.note(m, 'harp', t + 6.2 + i * 0.22, 0.5));
    this.note(52, 'pad', t + 6.4, 0.5);
  }
  orbeFecha() {
    if (!this.on || !this.ctx) return;
    const t = this.ctx.currentTime + 0.02;
    for (let i = 0; i < 9; i++) this.noise(t + i * 0.14, 0.04, 'bandpass', 1700 - i * 80, 900, 0.07, 7);
    this.noise(t + 1.9, 0.5, 'lowpass', 520, 60, 0.34);
    this.note(33, 'metal', t + 1.9, 0.6);
  }

  // ---------------- a pedra negra ----------------
  private zumbe: { os: OscillatorNode[]; g: GainNode } | null = null;
  /** a mão encosta: um grave que sobe devagar e bate contra si mesmo; `de` é quanto ela já tinha respondido */
  pedraResponde(de: number, dura: number) {
    if (!this.on || !this.ctx) return;
    this.pedraCala();
    const ctx = this.ctx;
    const t = ctx.currentTime + 0.01;
    const falta = Math.max(0.1, (1 - de) * dura);
    const g = ctx.createGain();
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(90 + 500 * de, t);
    f.frequency.exponentialRampToValueAtTime(900, t + falta);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.05 + 0.1 * de, t + 0.25);
    g.gain.exponentialRampToValueAtTime(0.2, t + falta);
    f.connect(g).connect(this.master);
    const os = [41.2, 43.1, 82.9, 123.4].map((hz, i) => {
      const o = ctx.createOscillator();
      o.type = i > 1 ? 'triangle' : 'sawtooth';
      o.frequency.setValueAtTime(hz * (1 + 0.12 * de), t);
      o.frequency.exponentialRampToValueAtTime(hz * 1.12, t + falta);
      const v = ctx.createGain();
      v.gain.value = [0.6, 0.6, 0.35, 0.16][i];
      o.connect(v).connect(f);
      o.start(t);
      o.stop(t + falta + 1.5);
      return o;
    });
    this.zumbe = { os, g };
  }
  pedraCala() {
    if (!this.zumbe || !this.ctx) return;
    const t = this.ctx.currentTime;
    const { os, g } = this.zumbe;
    this.zumbe = null;
    g.gain.cancelScheduledValues(t);
    g.gain.setTargetAtTime(0.0001, t, 0.12);
    for (const o of os) o.stop(t + 0.8);
  }
  /** parte sem estrondo: estala, o ar some e fica uma nota sem nome */
  pedraParte() {
    this.pedraCala();
    if (!this.on || !this.ctx) return;
    const t = this.ctx.currentTime + 0.01;
    for (let i = 0; i < 22; i++) this.noise(t + Math.pow(i / 22, 1.7) * 1.8, 0.05, 'bandpass', 2400 + Math.random() * 3600, 1500, 0.09 * (1 - i / 30), 9);
    this.noise(t, 0.5, 'lowpass', 500, 40, 0.4);
    this.noise(t + 0.4, 4.5, 'lowpass', 70, 200, 0.24);
    this.note(28, 'demon', t + 0.3, 0.45);
    [88, 95, 87, 94].forEach((m, i) => this.note(m, 'celesta', t + 1 + i * 0.62, 0.22));
    this.note(40, 'pad', t + 1.4, 0.6);
    this.note(46, 'pad', t + 2.9, 0.4);
  }
  /** a quebra ao contrário */
  pedraJunta() {
    if (!this.on || !this.ctx) return;
    const t = this.ctx.currentTime + 0.01;
    this.noise(t, 2.6, 'bandpass', 180, 1700, 0.08, 0.8);
    for (let i = 0; i < 18; i++) this.noise(t + 2.6 - Math.pow(i / 18, 1.6) * 1.7, 0.04, 'bandpass', 2200 + Math.random() * 3000, 1500, 0.07, 9);
    this.noise(t + 2.6, 0.3, 'lowpass', 420, 50, 0.4);
  }

  // ---------------- o sinete ----------------
  /** a cera cai grossa no papel */
  ceraCai() {
    if (!this.on || !this.ctx) return;
    const t = this.ctx.currentTime + 0.75;
    this.noise(t, 1.7, 'lowpass', 340, 210, 0.09);
    for (let i = 0; i < 6; i++) this.bolha(t + 0.1 + i * 0.26 + Math.random() * 0.1, 150 + Math.random() * 90, 0.03, 0.12);
  }
  /** o metal entra na cera */
  ceraCede() {
    if (!this.on || !this.ctx) return;
    const t = this.ctx.currentTime + 0.005;
    this.noise(t, 0.5, 'lowpass', 620, 170, 0.14, 2);
    this.bolha(t + 0.05, 110, 0.04, 0.2);
  }
  /** o fundo: a mesa responde e a prata canta */
  selo() {
    if (!this.on || !this.ctx) return;
    const t = this.ctx.currentTime + 0.005;
    this.noise(t, 0.22, 'lowpass', 380, 50, 0.5);
    this.note(29, 'marimba', t, 0.7);
    this.noise(t + 0.55, 0.16, 'bandpass', 900, 2100, 0.05, 2);
    [74, 81, 86].forEach((m, i) => this.note(m, 'celesta', t + 0.7 + i * 0.05, 0.3));
    [50, 57, 62, 65].forEach((m, i) => this.note(m, 'harpsichord', t + 1.5 + i * 0.16, 0.4));
    this.note(38, 'pad', t + 1.5, 0.5);
  }

  // ---------------- o lampião das almas ----------------
  /** o elo morde o gancho quando ele volta */
  corrente() {
    if (!this.on || !this.ctx) return;
    const t = this.ctx.currentTime + 0.05;
    for (let i = 0; i < 5; i++) this.noise(t + i * 0.09 + Math.random() * 0.05, 0.035, 'bandpass', 2600 + Math.random() * 1400, 1800, 0.05, 9);
    this.note(45, 'metal', t + 0.1, 0.14);
  }
  /** ferro velho cedendo um dedo */
  dobradica() {
    if (!this.on || !this.ctx) return;
    const t = this.ctx.currentTime + 0.005;
    for (let i = 0; i < 4; i++) this.noise(t + i * 0.05 + Math.random() * 0.02, 0.06, 'bandpass', 620 + i * 90 + Math.random() * 160, 480, 0.06, 15);
  }
  /** a porta bate, o ar sai e cada alma leva uma nota; a última fica sozinha */
  almasSaem() {
    if (!this.on || !this.ctx) return;
    const t = this.ctx.currentTime + 0.01;
    this.noise(t, 0.1, 'bandpass', 1900, 900, 0.16, 5);
    this.note(41, 'metal', t, 0.4);
    this.noise(t + 0.1, 5, 'bandpass', 420, 2100, 0.1, 0.8);
    this.note(38, 'pad', t + 0.2, 0.6);
    [62, 65, 69, 74, 77, 81, 76, 69, 72, 77, 84, 81, 86].forEach((m, i) => this.note(m, 'harp', t + 0.3 + i * 0.27, 0.42));
    this.note(45, 'pad', t + 2.4, 0.5);
    this.noise(t + 3.6, 3.5, 'highpass', 1800, 5200, 0.025);
    [74, 77, 76, 69].forEach((m, i) => this.note(m, 'musicbox', t + 6 + i * 0.62, 0.6));
    this.note(50, 'pad', t + 6, 0.45);
  }
  lampiaoFecha() {
    if (!this.on || !this.ctx) return;
    const t = this.ctx.currentTime + 0.01;
    this.dobradica();
    this.noise(t + 0.7, 0.2, 'lowpass', 900, 110, 0.3);
    this.note(38, 'metal', t + 0.7, 0.45);
  }

  /** uma pedra da luva: braço, pulso e mão, do grave ao agudo */
  pedraDaLuva(i: number) {
    if (!this.on || !this.ctx) return;
    const t = this.ctx.currentTime + 0.01;
    const m = [62, 69, 74][i];
    this.note(m, 'musicbox', t, 0.7);
    this.note(m - 12, 'harp', t, 0.45);
    this.noise(t, 0.05, 'bandpass', 2600, 1400, 0.03, 6);
  }
  /** a resposta saiu errada: o couro range e as pedras desafinam */
  luvaErra() {
    if (!this.on || !this.ctx) return;
    const t = this.ctx.currentTime + 0.01;
    [49, 50, 56].forEach((m, i) => this.note(m, 'metal', t + i * 0.03, 0.3));
    this.noise(t, 0.35, 'bandpass', 520, 240, 0.07, 5);
  }
  /** a mão fecha, o ar entra na luva e os cinco dedos soltam as cinco linhas */
  luvaAcorda() {
    if (!this.on || !this.ctx) return;
    const t = this.ctx.currentTime + 0.01;
    for (let i = 0; i < 5; i++) this.noise(t + 0.15 + i * 0.11, 0.1, 'bandpass', 420 + i * 60, 260, 0.06, 7);
    this.note(38, 'pad', t + 0.3, 0.6);
    this.noise(t + 0.7, 1.6, 'bandpass', 300, 1900, 0.07, 1);
    [64, 67, 71, 74, 77].forEach((m, i) => {
      this.note(m, 'harp', t + 1.75 + i * 0.13, 0.55);
      this.note(m, 'pad', t + 1.9 + i * 0.13, 0.16);
    });
    this.noise(t + 1.8, 2.6, 'highpass', 1500, 5600, 0.022);
    [76, 79, 77, 74].forEach((m, i) => this.note(m, 'musicbox', t + 3.6 + i * 0.34, 0.45));
  }
  /** uma linha da pauta: as cinco notas que moram nela, de cima para baixo */
  fioDaLuva(i: number, forca = 1) {
    if (!this.on || !this.ctx) return;
    const t = this.ctx.currentTime + 0.005;
    const m = [77, 74, 71, 67, 64][i];
    this.note(m, 'harp', t, 0.6 * forca);
    this.note(m + 12, 'musicbox', t, 0.16 * forca);
  }
  luvaDorme() {
    if (!this.on || !this.ctx) return;
    const t = this.ctx.currentTime + 0.01;
    [77, 74, 71, 67, 64].forEach((m, i) => this.note(m, 'harp', t + i * 0.07, 0.35));
    this.noise(t + 0.2, 0.9, 'bandpass', 1500, 260, 0.05, 1);
    this.note(38, 'pad', t + 0.4, 0.35);
  }

  /** o quartel: o que explode em Elise */
  pancada() {
    if (!this.on || !this.ctx) return;
    const t = this.ctx.currentTime + 0.01;
    this.noise(t, 0.16, 'lowpass', 2400, 300, 0.34);
    this.noise(t + 0.03, 2.8, 'lowpass', 220, 38, 0.36);
    this.note(26, 'demon', t, 0.8);
    this.noise(t + 0.5, 3, 'bandpass', 1900, 700, 0.03, 0.8);
  }
  /** a grade do portão bate no chão */
  gradeCai(forca = 1) {
    if (!this.on || !this.ctx) return;
    const t = this.ctx.currentTime + 0.01;
    this.noise(t, 0.5, 'lowpass', 340, 60, 0.32 * forca);
    [38, 45, 51].forEach((m, i) => this.note(m, 'metal', t + i * 0.012, 0.6 * forca));
    for (let i = 0; i < 6; i++) this.noise(t + 0.06 + i * 0.05, 0.04, 'bandpass', 2400 - i * 180, 1500, 0.05 * forca, 8);
  }
  /** um dente da catraca: quanto mais alto, mais agudo */
  catraca(n: number) {
    if (!this.on || !this.ctx) return;
    const t = this.ctx.currentTime + 0.01;
    this.noise(t, 0.05, 'bandpass', 1700 + n * 60, 900, 0.12, 6);
    this.note(38 + n, 'metal', t, 0.16);
    this.noise(t + 0.03, 0.22, 'lowpass', 260, 110, 0.12);
  }
  /** a grade chega em cima e a lua sai de trás do templo */
  luaSobe() {
    if (!this.on || !this.ctx) return;
    const t = this.ctx.currentTime + 0.05;
    this.gradeCai(0.5);
    this.note(40, 'pad', t + 0.4, 0.6);
    [64, 67, 71, 75, 76].forEach((m, i) => this.note(m, 'musicbox', t + 1 + i * 0.55, 0.55));
    this.note(52, 'pad', t + 2.4, 0.45);
    this.note(28, 'demon', t + 3.6, 0.35);
  }

  /** a carta da biblioteca: cada estrela ligada sobe um grau */
  estrela(n: number) {
    if (!this.on || !this.ctx) return;
    const t = this.ctx.currentTime + 0.01;
    this.note([62, 64, 66, 69, 71][n % 5] + 12 * Math.floor(n / 5) - (n > 9 ? 12 : 0), 'celesta', t, 0.55);
    this.noise(t, 0.12, 'bandpass', 5200, 7400, 0.012, 3);
  }
  /** o leão inteiro: o Sol dele acende */
  figura() {
    if (!this.on || !this.ctx) return;
    const t = this.ctx.currentTime + 0.1;
    this.note(38, 'pad', t, 0.5);
    [62, 66, 69, 74].forEach((m, i) => this.note(m, 'harp', t + 0.3 + i * 0.13, 0.5));
  }
  /** o morcego fecha, a tinta se solta da parede e a cidade se monta */
  cidade() {
    if (!this.on || !this.ctx) return;
    const t = this.ctx.currentTime + 0.1;
    [57, 60, 64].forEach((m, i) => this.note(m, 'musicbox', t + i * 0.24, 0.5));
    this.noise(t + 3, 5, 'bandpass', 900, 5200, 0.035, 0.8);
    this.note(43, 'pad', t + 3, 0.55);
    [55, 62, 67, 71, 74, 78, 79, 83, 86].forEach((m, i) => this.note(m, 'harp', t + 4 + i * 0.42, 0.45));
    this.note(55, 'pad', t + 6.5, 0.45);
  }

  /** o palácio: o cinzel no mármore. Quanto menos pedra, mais agudo */
  cinzel(tirada: number) {
    if (!this.on || !this.ctx) return;
    const t = this.ctx.currentTime + 0.005;
    const f = 1900 + tirada * 1300 + Math.random() * 500;
    this.noise(t, 0.035, 'bandpass', f, f * 0.7, 0.13, 7);
    this.noise(t + 0.02, 0.16, 'highpass', 3200, 5200, 0.018, 0.8);
  }
  /** a última pedra solta e cai em volta da estátua */
  pedraPronta() {
    if (!this.on || !this.ctx) return;
    const t = this.ctx.currentTime + 0.02;
    for (let i = 0; i < 9; i++) this.noise(t + i * 0.09 + Math.random() * 0.05, 0.12, 'bandpass', 900 - i * 60 + Math.random() * 300, 300, 0.09, 2.4);
    this.noise(t, 1.2, 'lowpass', 300, 70, 0.2);
  }
  /** ela atravessa o salão no próprio peso; os pedestais acendem, e o sol nasce no vidro */
  pedraVai() {
    if (!this.on || !this.ctx) return;
    const t = this.ctx.currentTime + 0.02;
    this.noise(t, 3.4, 'lowpass', 130, 90, 0.26);
    this.noise(t + 3.3, 0.35, 'lowpass', 260, 60, 0.3);
    this.note(38, 'pad', t + 2.6, 0.5);
    [50, 57, 62, 66, 69, 74, 78, 81].forEach((m, i) => this.note(m, i < 4 ? 'brass' : 'harp', t + 3.1 + i * 0.34, i < 4 ? 0.4 : 0.5));
    this.note(62, 'orgao', t + 5.4, 0.55);
    this.note(69, 'orgao', t + 5.5, 0.4);
  }

  /** uma bolha: seno curto que sobe de afinação */
  private bolha(t: number, f0: number, forca = 0.035, dura = 0.09) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f0 * 2.4, t + dura * 0.78);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(forca, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dura);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + dura + 0.01);
  }
  /** a loja de Melissa: a cor `n` desce pelo vidro e pinga no balão */
  derrama(n: number) {
    if (!this.on || !this.ctx) return;
    const t = this.ctx.currentTime + 0.02;
    this.noise(t, 1.9, 'bandpass', 700, 1700, 0.022, 2);
    for (let i = 0; i < 12; i++) this.bolha(t + 0.1 + i * 0.14 + Math.random() * 0.08, 380 + i * 34 + Math.random() * 160, 0.022);
    this.note([65, 69, 72][n % 3], 'celesta', t + 0.05, 0.5);
    for (let i = 0; i < 7; i++) this.bolha(t + 2.1 + i * 0.16, 240 + n * 60 + Math.random() * 120, 0.03, 0.12);
  }
  /** três goles, cada um mais fundo */
  gole() {
    if (!this.on || !this.ctx) return;
    const t = this.ctx.currentTime + 0.02;
    [0, 0.42, 0.86].forEach((d, i) => {
      this.bolha(t + d, 190 - i * 28, 0.13, 0.16);
      this.noise(t + d, 0.09, 'lowpass', 700, 180, 0.08);
    });
    this.noise(t + 1.3, 1.9, 'bandpass', 1500, 130, 0.07, 2);
  }
  /** croac: duas rajadas curtas, na garganta */
  coaxo() {
    if (!this.on || !this.ctx) return;
    const t = this.ctx.currentTime + 0.01;
    const f = 300 + Math.random() * 50;
    for (const [de, n, tom] of [[0, 7, 1], [0.27, 11, 0.84]])
      for (let i = 0; i < n; i++) {
        const quando = t + de + i * 0.021;
        const forca = Math.sin(((i + 0.7) / (n + 0.4)) * Math.PI);
        this.noise(quando, 0.017, 'bandpass', f * tom * 1.6, f * tom, 0.34 * forca, 5);
        this.noise(quando, 0.014, 'bandpass', f * tom * 4.6, f * tom * 3.4, 0.09 * forca, 6);
      }
  }
  /** o sapo volta ao chão */
  pousa() {
    if (!this.on || !this.ctx) return;
    this.noise(this.ctx.currentTime + 0.005, 0.12, 'lowpass', 420, 90, 0.2);
  }
  /** moeda na madeira do balcão */
  moedas(n: number) {
    if (!this.on || !this.ctx) return;
    const t = this.ctx.currentTime + 0.01;
    for (let i = 0; i < n; i++) {
      const quando = t + i * 0.075 + (i ? Math.random() * 0.03 : 0);
      const f = 4300 + Math.random() * 1500;
      this.noise(quando, 0.09, 'bandpass', f, f * 0.94, 0.05, 22);
      this.noise(quando + 0.012, 0.13, 'bandpass', f * 1.48, f * 1.44, 0.028, 26);
    }
  }
  /** alguém some e deixa brasas */
  brasas() {
    if (!this.on || !this.ctx) return;
    const t = this.ctx.currentTime + 0.01;
    this.noise(t, 1.5, 'bandpass', 2600, 420, 0.07, 0.9);
    for (let i = 0; i < 14; i++) this.noise(t + 0.25 + Math.random() * 2.6, 0.02, 'highpass', 2600, 4200, 0.035);
    this.note(45, 'pad', t + 0.2, 0.4);
  }

  /** a porta da torre: uma nota inteira da partitura, com o arco */
  arco(midi: number) {
    if (!this.on || !this.ctx) return;
    const t = this.ctx.currentTime + 0.01;
    this.note(midi, 'violino', t, 1.1);
    this.note(midi - 12, 'violino', t + 0.02, 0.4);
  }
  /** o arco fora da nota: corda e breu, sem som de música */
  raspa() {
    if (!this.on || !this.ctx) return;
    const t = this.ctx.currentTime + 0.01;
    this.noise(t, 0.32, 'bandpass', 1300, 1700, 0.05, 6);
    this.note(43, 'violino', t, 0.3, 2);
  }
  /** a última nota: o acorde fica no ar, as cordas soltam uma a uma e as folhas cedem */
  cede() {
    if (!this.on || !this.ctx) return;
    const t = this.ctx.currentTime + 0.35;
    [43, 55, 62, 67, 70].forEach((m, i) => this.note(m, 'violino', t + i * 0.09, 0.6));
    [79, 74, 70, 67, 62].forEach((m, i) => this.note(m, 'harp', t + 0.75 + i * 0.13, 0.5));
    this.noise(t + 1, 3.4, 'lowpass', 120, 210, 0.24);
    for (let i = 0; i < 12; i++) this.noise(t + 1.1 + i * 0.16 + Math.random() * 0.06, 0.06, 'bandpass', 340 + i * 18, 260, 0.045, 12);
    this.note(31, 'pad', t + 2, 0.6);
    [86, 91, 98].forEach((m, i) => this.note(m, 'celesta', t + 3.4 + i * 0.5, 0.3));
  }
  /** a mão fecha na pedra e tudo apaga: um baque, e o zumbido de quem bateu a cabeça */
  escuro() {
    if (!this.on || !this.ctx) return;
    const t = this.ctx.currentTime + 0.005;
    this.noise(t, 0.2, 'lowpass', 900, 60, 0.5);
    this.noise(t + 0.05, 2.2, 'lowpass', 150, 34, 0.4);
    this.note(24, 'demon', t, 0.7);
    [0.9, 1.25, 2.1, 2.45, 3.4, 3.75].forEach((d) => this.noise(t + d, 0.13, 'lowpass', 110, 46, 0.3));
    this.note(103, 'celesta', t + 0.3, 0.18);
  }

  /** a porta da igreja: tranca, dobradiça e o ar que sai */
  porta() {
    if (!this.on || !this.ctx) return;
    const t = this.ctx.currentTime + 0.01;
    this.noise(t, 0.12, 'lowpass', 420, 120, 0.3);
    for (let i = 0; i < 16; i++) this.noise(t + 0.2 + i * 0.085 + Math.random() * 0.04, 0.05, 'bandpass', 420 + i * 24 + Math.random() * 120, 340, 0.05, 14);
    this.noise(t + 0.3, 2.4, 'bandpass', 260, 900, 0.07, 0.7);
  }

  /** a chapa de metal que cobre o vidro da cúpula */
  chapa(fecha = false) {
    if (!this.on || !this.ctx) return;
    const t = this.ctx.currentTime + 0.01;
    this.noise(t, 1.6, 'bandpass', fecha ? 1900 : 700, fecha ? 600 : 2300, 0.07, 5);
    for (let i = 0; i < 12; i++) this.noise(t + i * 0.12, 0.03, 'bandpass', 2600, 2200, 0.05, 6);
    if (fecha) this.noise(t + 1.6, 0.3, 'lowpass', 300, 80, 0.25);
    else this.note(72, 'orgao', t + 1.2, 0.8);
  }

  /** o Rio Fluente: a vela toca a água e leva uma nota. A quarta, a de Kael, fica sem resposta */
  vela(i: number) {
    if (!this.on || !this.ctx) return;
    const t = this.ctx.currentTime + 0.01;
    this.drop();
    this.noise(t + 0.03, 1.4, 'lowpass', 520, 180, 0.07);
    const notas = [[62, 69], [65, 72], [69, 74], [61]][i] ?? [62];
    notas.forEach((m, k) => this.note(m, 'harp', t + 0.12 + k * 0.22, 0.6));
    this.note(notas[0] - 12, 'pad', t + 0.2, 0.35);
  }

  // ---------------- gota d'água (efeito do Mike) ----------------
  /** "plic" curto: seno com queda rápida de afinação, bem baixinho */
  drop() {
    if (!this.on || !this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + 0.005;
    const f0 = 900 + Math.random() * 700;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f0 * 2.2, t + 0.05);
    o.frequency.exponentialRampToValueAtTime(f0 * 0.6, t + 0.16);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.05, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    o.connect(g).connect(this.master);
    g.connect(this.delay);
    o.start(t);
    o.stop(t + 0.25);
  }

  // ---------------- mergulho no espelho d'água (Filhas → jogadores) ----------------
  /**
   * Atravessar a água do retrato: a superfície rompendo, bolhas subindo e o mundo
   * ouvido de dentro d'água por uns segundos. back = voltando à tona (só o estalo, leve).
   */
  mergulho(back = false) {
    if (!this.on || !this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + 0.01;
    this.noise(t, back ? 0.35 : 0.6, 'lowpass', back ? 1800 : 2600, 220, back ? 0.1 : 0.22);
    if (back) return;
    // bolhas: senos curtos que sobem de afinação
    let bt = t + 0.22;
    for (let i = 0; i < 7; i++) {
      bt += 0.07 + Math.random() * 0.13;
      this.bolha(bt, 300 + Math.random() * 500);
    }
    // ouvido de dentro d'água: o filtro geral fecha e só reabre devagar
    const f = this.tone.frequency;
    f.cancelScheduledValues(t);
    f.setValueAtTime(Math.max(60, f.value), t);
    f.exponentialRampToValueAtTime(650, t + 0.25);
    f.setValueAtTime(650, t + 1.4);
    f.exponentialRampToValueAtTime(20000, t + 3.8);
  }

  // ---------------- a noite da chegada (jogadores → progresso) ----------------
  /** a câmera recua até a linha do tempo: uma corda de harpa por personagem, subindo devagar */
  fios() {
    if (!this.on || !this.ctx) return;
    const t = this.ctx.currentTime + 0.02;
    const escala = [50, 53, 57, 60, 62, 65, 69, 72, 74, 77];
    escala.slice(0, 9).forEach((m, i) => this.note(m, 'harp', t + i * 0.11 + Math.random() * 0.03, 0.42 - i * 0.025));
  }

  /** o quadro do grupo se monta: uma nota por pessoa, e por baixo a corda grave de quem está atrás */
  grupo() {
    if (!this.on || !this.ctx) return;
    this.setPattern(null);
    const t = this.ctx.currentTime + 0.02;
    this.note(33, 'pad', t, 0.7);
    this.noise(t, 4, 'lowpass', 90, 340, 0.12);
    [57, 60, 64, 65, 69, 72].forEach((m, i) => this.note(m, 'harp', t + 0.5 + i * 0.32, 0.5));
    this.note(62, 'musicbox', t + 3, 0.6, 1);
  }

  /** um fio só, puxado na página de um NPC: cada pessoa tem a sua corda */
  corda(n: number, forca = 1) {
    if (!this.on || !this.ctx) return;
    const escala = [50, 53, 57, 60, 62, 65, 69, 72, 74, 77];
    this.note(escala[((n % escala.length) + escala.length) % escala.length], 'harp', this.ctx.currentTime + 0.01, 0.4 * forca);
  }

  // ---------------- o mapa se abre e vira rede (progresso → mundo → registros) ----------------
  /** pergaminho se deitando na mesa: um sopro de papel */
  papel() {
    if (!this.on || !this.ctx) return;
    const t = this.ctx.currentTime + 0.01;
    this.noise(t, 0.9, 'bandpass', 900, 3400, 0.05, 0.8);
    this.noise(t + 0.25, 0.5, 'highpass', 4200, 2600, 0.025);
  }

  /** o papiro desenrola: fibra longa, dois rolos correndo para os lados */
  desenrola() {
    if (!this.on || !this.ctx) return;
    const t = this.ctx.currentTime + 0.01;
    this.noise(t, 2, 'bandpass', 700, 2600, 0.06, 0.9);
    for (let i = 0; i < 9; i++) this.noise(t + 0.1 + i * 0.19 + Math.random() * 0.05, 0.05, 'bandpass', 1500 + Math.random() * 900, 1200, 0.045, 3);
  }

  /** a maquete se ergue da folha: chão grave e madeirinhas assentando */
  ergue() {
    if (!this.on || !this.ctx) return;
    const t = this.ctx.currentTime + 0.01;
    this.noise(t, 2.4, 'lowpass', 90, 240, 0.12);
    for (let i = 0; i < 14; i++) this.noise(t + 0.3 + i * 0.13 + Math.random() * 0.08, 0.03, 'bandpass', 900 + Math.random() * 1500, 700, 0.05, 5);
    this.note(57, 'celesta', t + 1.9, 0.35);
  }

  /** descer do mapa-múndi até a cidade (ou subir de volta): vento atravessando nuvem */
  descida(volta = false) {
    if (!this.on || !this.ctx) return;
    const t = this.ctx.currentTime + 0.01;
    this.noise(t, 2.6, 'bandpass', volta ? 380 : 1500, volta ? 1700 : 320, 0.09, 0.7);
    this.noise(t + 0.7, 1.4, 'lowpass', 300, 120, 0.09);
    this.note(volta ? 69 : 64, 'celesta', t + 1.7, 0.3);
  }

  /** a luz corre pelas curvas do terreno quando se escolhe um lugar */
  varredura() {
    if (!this.on || !this.ctx) return;
    const t = this.ctx.currentTime + 0.01;
    this.blip(t, 'sine', 880, 440, 1.1, 0.03);
    this.noise(t, 1.3, 'bandpass', 2400, 700, 0.02, 2);
  }

  /** o trovão da luta na porta da pousada (S024) */
  trovao() {
    if (!this.on || !this.ctx) return;
    const t = this.ctx.currentTime + 0.01;
    this.noise(t, 0.09, 'highpass', 1800, 900, 0.07);
    this.noise(t + 0.06, 2.2, 'lowpass', 210, 60, 0.2);
  }

  /** os lugares se ligam: três sinos, cada vez mais longe */
  constelacao() {
    if (!this.on || !this.ctx) return;
    const t = this.ctx.currentTime + 0.02;
    [69, 76, 81].forEach((m, i) => this.note(m, 'celesta', t + i * 0.28, 0.5 - i * 0.12));
  }

  // ---------------- assinaturas sonoras dos efeitos ----------------
  private noiseBuf: AudioBuffer | null = null;
  private noise(t: number, dur: number, type: BiquadFilterType, f0: number, f1: number, peak: number, q = 1) {
    const ctx = this.ctx!;
    if (!this.noiseBuf) {
      const len = ctx.sampleRate;
      this.noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + dur * 0.35);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(this.master);
    g.connect(this.delay);
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.05);
  }
  private blip(t: number, type: OscillatorType, f0: number, f1: number, dur: number, peak: number, dest?: AudioNode) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(dest ?? this.master);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  /** som curto ligado ao gesto do mouse sobre o efeito de cada jogador (bem baixo) */
  fxSound(kind: string) {
    if (!this.on || !this.ctx) return;
    const t = this.ctx.currentTime + 0.005;
    const r = Math.random();
    switch (kind) {
      case 'shadows': // sussurro
        this.noise(t, 0.55, 'bandpass', 2400 + r * 800, 1300, 0.05, 3);
        this.blip(t, 'sine', 80, 60, 0.6, 0.03);
        break;
      case 'embers': // estalos
        for (let i = 0; i < 4; i++) this.noise(t + Math.random() * 0.25, 0.03, 'highpass', 2500, 4000, 0.06);
        break;
      case 'wind': // lufada
        this.noise(t, 0.8, 'bandpass', 380 + r * 200, 1300, 0.07, 0.8);
        break;
      case 'hellsmoke': // ronco + chiado
        this.noise(t, 0.7, 'lowpass', 260, 120, 0.12);
        this.noise(t + 0.15, 0.35, 'highpass', 5000, 7000, 0.025);
        break;
      case 'spectral': // bolha de vidro
        this.blip(t, 'sine', 1300 + r * 500, 1900 + r * 500, 0.35, 0.035);
        break;
      case 'spirits': { // bandolim: uma nota da pentatônica em trêmulo
        const f = [392, 440, 523, 587, 659][Math.floor(r * 5)];
        this.blip(t, 'triangle', f, f, 0.16, 0.03);
        this.blip(t + 0.07, 'triangle', f, f, 0.16, 0.022);
        break;
      }
      case 'gold': // moedas
        this.blip(t, 'sine', 2600 + r * 300, 2550, 0.25, 0.03);
        this.blip(t + 0.07, 'sine', 3700 + r * 300, 3650, 0.2, 0.02);
        break;
      case 'gears': // tique + faísca
        this.noise(t, 0.04, 'bandpass', 3200, 3000, 0.08, 4);
        if (r < 0.35) this.blip(t + 0.05, 'square', 120, 60, 0.12, 0.02);
        break;
      case 'demonflame': // rosnado
        if (this.distortion) this.blip(t, 'sawtooth', 62, 48, 0.55, 0.05, this.distortion);
        this.noise(t, 0.5, 'bandpass', 900, 500, 0.03, 2);
        break;
      case 'arrows': // flecha passando
        this.noise(t, 0.22, 'bandpass', 900, 3500, 0.05, 2);
        break;
    }
  }

  // ---------------- mergulho no O ----------------
  /**
   * Atravessar a marca: ar sugado subindo, grave que despenca, baque abafado e
   * o mundo inteiro afundando num filtro por um instante. back = voltando (mais leve).
   */
  portal(back = false) {
    if (!this.on || !this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + 0.01;
    const dur = back ? 0.9 : 1.6;

    // sucção de ar: ruído num passa-banda que sobe (ou desce, na volta)
    const src = ctx.createBufferSource();
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    src.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 1.4;
    bp.frequency.setValueAtTime(back ? 2200 : 260, t);
    bp.frequency.exponentialRampToValueAtTime(back ? 300 : 2600, t + dur * 0.8);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(back ? 0.12 : 0.28, t + dur * 0.75);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(bp).connect(g).connect(this.master);
    g.connect(this.delay);
    src.start(t);
    src.stop(t + dur + 0.1);
    if (back) return;

    // grave que despenca
    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(110, t + 0.6);
    sub.frequency.exponentialRampToValueAtTime(26, t + 2.4);
    const sg = ctx.createGain();
    sg.gain.setValueAtTime(0.0001, t + 0.6);
    sg.gain.exponentialRampToValueAtTime(0.5, t + 0.9);
    sg.gain.exponentialRampToValueAtTime(0.0001, t + 2.6);
    sub.connect(sg).connect(this.master);
    sub.start(t + 0.6);
    sub.stop(t + 2.7);

    // baque abafado ao cruzar
    const thud = ctx.createBufferSource();
    thud.buffer = buf;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 180;
    const tg = ctx.createGain();
    tg.gain.setValueAtTime(0.0001, t + 1.2);
    tg.gain.exponentialRampToValueAtTime(0.9, t + 1.22);
    tg.gain.exponentialRampToValueAtTime(0.0001, t + 1.7);
    thud.connect(lp).connect(tg).connect(this.master);
    thud.start(t + 1.2, 0.3);
    thud.stop(t + 1.8);

    // o mundo afunda: filtro geral fecha e reabre devagar
    const f = this.tone.frequency;
    f.cancelScheduledValues(t);
    f.setValueAtTime(20000, t);
    f.exponentialRampToValueAtTime(5000, t + 1.0);
    f.exponentialRampToValueAtTime(420, t + 1.25);
    f.exponentialRampToValueAtTime(20000, t + 3.6);
  }

  // ---------------- sinos ----------------
  chime(intensity = 1) {
    if (!this.on || !this.ctx) return;
    const notes = [57, 60, 62, 64, 67, 69, 72];
    this.note(notes[Math.floor(Math.random() * notes.length)], 'celesta', this.ctx.currentTime + 0.01, 0.6 * intensity);
  }

  private scheduleChimes() {
    clearTimeout(this.chimeTimer);
    if (!this.on) return;
    this.chimeTimer = window.setTimeout(() => {
      if (!this.pattern) this.chime(0.6);
      this.scheduleChimes();
    }, 8000 + Math.random() * 10000);
  }

  // ---------------- sequenciador ----------------
  private setPattern(p: Pattern | null) {
    if (!this.ctx) {
      this.pattern = p;
      return;
    }
    const t = this.ctx.currentTime;
    if (!p) {
      this.seqBus.gain.setTargetAtTime(0, t, 0.6);
      this.nextPattern = null;
      window.setTimeout(() => {
        if (!this.nextPattern) this.pattern = null;
      }, 1800);
      return;
    }
    this.seqBus.gain.setTargetAtTime(p.gain * 0.5, t, 0.5);
    if (!this.pattern) {
      this.pattern = p;
      this.step = 0;
      this.nextTime = t + 0.1;
    } else {
      this.nextPattern = p; // entra no próximo compasso
    }
  }

  private setRoot(midi: number) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const ratios = [1, 1, 1.5, 2];
    this.drones.forEach((o, i) => o.frequency.setTargetAtTime(mtof(midi) * ratios[i], t, 0.8));
  }

  private startSequencer() {
    clearInterval(this.schedTimer);
    this.schedTimer = window.setInterval(() => this.tick(), 50);
  }

  private tick() {
    if (!this.ctx || !this.on) return;
    const ctx = this.ctx;
    if (!this.pattern) {
      this.nextTime = ctx.currentTime + 0.05;
      return;
    }
    while (this.nextTime < ctx.currentTime + 0.25) {
      const p = this.pattern;
      const len = p.steps.length;
      const n = p.steps[this.step % len];
      if (n !== null) {
        const swing = this.step % 2 ? 0.012 : 0;
        this.note(n, p.voice, this.nextTime + swing, p.gain * (this.step % 4 === 0 ? 1 : 0.75), p.color?.[this.step % len] ?? 0);
      }
      this.nextTime += 60 / p.bpm / 2;
      this.step++;
      if (this.step % len === 0 && this.nextPattern) {
        this.pattern = this.nextPattern;
        this.nextPattern = null;
        this.step = 0;
      }
    }
  }

  // ---------------- vozes ----------------
  private note(midi: number, voice: Voice, t: number, vel = 1, color = 0) {
    if (!this.ctx || !this.on) return;
    const ctx = this.ctx;
    let f = mtof(midi);
    if (color === 2) f *= Math.pow(2, ((Math.random() - 0.5) * 70) / 1200); // rachada
    const out = ctx.createGain();
    out.gain.value = vel;
    let dest: AudioNode = this.seqBus;
    if (voice === 'demon' && this.distortion) dest = this.distortion;
    if (color === 1) {
      // abafada: desconhecida
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 700;
      out.gain.value = vel * 0.55;
      out.connect(lp).connect(dest);
    } else {
      out.connect(dest);
    }
    out.connect(this.delay);

    const env = (g: GainNode, a: number, peak: number, d: number) => {
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(peak, t + a);
      g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
    };
    const osc = (type: OscillatorType, freq: number, peak: number, a: number, d: number, detune = 0) => {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = freq;
      o.detune.value = detune;
      const g = ctx.createGain();
      env(g, a, peak, d);
      o.connect(g).connect(out);
      o.start(t);
      o.stop(t + a + d + 0.05);
      return o;
    };

    switch (voice) {
      case 'musicbox':
        osc('sine', f, 0.09, 0.004, 1.6);
        osc('sine', f * 4, 0.02, 0.002, 0.35);
        osc('triangle', f * 2, 0.015, 0.002, 0.6);
        break;
      case 'celesta':
        osc('sine', f, 0.07, 0.01, 2.6);
        osc('sine', f * 2, 0.025, 0.01, 1.4);
        osc('sine', f * 3.01, 0.012, 0.005, 0.8);
        break;
      case 'harp': {
        osc('triangle', f, 0.09, 0.003, 1.3);
        osc('sine', f * 2, 0.03, 0.002, 0.7);
        break;
      }
      case 'pad': {
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 650;
        const g = ctx.createGain();
        env(g, 0.5, 0.06, 2.2);
        lp.connect(g).connect(out);
        for (const det of [-9, 0, 8]) {
          const o = ctx.createOscillator();
          o.type = 'sawtooth';
          o.frequency.value = f;
          o.detune.value = det;
          o.connect(lp);
          o.start(t);
          o.stop(t + 2.8);
        }
        break;
      }
      case 'marimba':
        osc('sine', f, 0.11, 0.002, 0.45);
        osc('sine', f * 3.93, 0.025, 0.001, 0.08);
        break;
      case 'harpsichord': {
        const hp = ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = 300;
        hp.connect(out);
        for (const det of [-4, 5]) {
          const o = ctx.createOscillator();
          o.type = 'sawtooth';
          o.frequency.value = f;
          o.detune.value = det;
          const g = ctx.createGain();
          env(g, 0.002, 0.03, 0.5);
          o.connect(g).connect(hp);
          o.start(t);
          o.stop(t + 0.6);
        }
        break;
      }
      case 'brass': {
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(200, t);
        lp.frequency.linearRampToValueAtTime(1100, t + 0.12);
        lp.frequency.exponentialRampToValueAtTime(300, t + 0.9);
        const g = ctx.createGain();
        env(g, 0.05, 0.08, 1.0);
        lp.connect(g).connect(out);
        const o = ctx.createOscillator();
        o.type = 'square';
        o.frequency.value = f;
        o.connect(lp);
        o.start(t);
        o.stop(t + 1.2);
        break;
      }
      case 'metal': {
        // FM inarmônico: clangor de aço
        const car = ctx.createOscillator();
        car.frequency.value = f * 2;
        const mod = ctx.createOscillator();
        mod.frequency.value = f * 2 * 1.41;
        const idx = ctx.createGain();
        idx.gain.setValueAtTime(f * 6, t);
        idx.gain.exponentialRampToValueAtTime(1, t + 0.6);
        mod.connect(idx).connect(car.frequency);
        const g = ctx.createGain();
        env(g, 0.001, 0.05, 0.7);
        car.connect(g).connect(out);
        car.start(t);
        mod.start(t);
        car.stop(t + 0.8);
        mod.stop(t + 0.8);
        break;
      }
      case 'violino': {
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = Math.min(5200, f * 5.5);
        const caixa = ctx.createBiquadFilter();
        caixa.type = 'peaking';
        caixa.frequency.value = 520;
        caixa.gain.value = 5;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(0.05, t + 0.09);
        g.gain.setTargetAtTime(0.036, t + 0.12, 0.2);
        g.gain.setTargetAtTime(0.0001, t + 0.62, 0.16);
        lp.connect(caixa).connect(g).connect(out);
        // o vibrato só começa depois que a nota firma
        const mao = ctx.createOscillator();
        mao.frequency.value = 5.6;
        const quanto = ctx.createGain();
        quanto.gain.setValueAtTime(0, t);
        quanto.gain.linearRampToValueAtTime(14, t + 0.4);
        mao.connect(quanto);
        for (const det of [-3, 4]) {
          const o = ctx.createOscillator();
          o.type = 'sawtooth';
          o.frequency.value = f;
          o.detune.value = det;
          quanto.connect(o.detune);
          o.connect(lp);
          o.start(t);
          o.stop(t + 1.5);
        }
        mao.start(t);
        mao.stop(t + 1.5);
        break;
      }
      case 'orgao': {
        // tubos: oitavas e quinta, ataque de ar e corpo parado
        const g = ctx.createGain();
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(1, t + 0.18);
        g.gain.setValueAtTime(1, t + 1.5);
        g.gain.linearRampToValueAtTime(0, t + 3);
        g.connect(out);
        for (const [razao, forca] of [[0.5, 0.03], [1, 0.042], [2, 0.02], [3, 0.008], [4, 0.006]]) {
          const o = ctx.createOscillator();
          o.type = razao < 1 ? 'triangle' : 'sine';
          o.frequency.value = f * razao;
          o.detune.value = (razao - 1) * 2;
          const v = ctx.createGain();
          v.gain.value = forca;
          o.connect(v).connect(g);
          o.start(t);
          o.stop(t + 3.05);
        }
        break;
      }
      case 'demon': {
        osc('sawtooth', f, 0.05, 0.02, 0.9);
        osc('sawtooth', f * 1.414, 0.03, 0.02, 0.9); // trítono
        osc('sine', f / 2, 0.08, 0.01, 1.0);
        break;
      }
    }
  }
}

export const sound = new SoundEngine();
/** alias usado pela landing */
export const music = sound;
export const ambient = sound;
