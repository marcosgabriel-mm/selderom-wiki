"""
Gravura do orbe verde: o desenho da pedra como campo de distâncias, sem textura pintada à mão.

Os circuitos e as faixas acesas foram copiados ponto a ponto de `vault/Imagens/Mesa/Orbe verde.png`
(562x563) e projetados de volta na esfera; o resto (runas, retas, molduras) é sorteado com semente fixa.
Só depende de numpy, que já vem dentro do Blender.
"""
import math
import random

import numpy as np

# ---------- a esfera na foto da mesa ----------
CX, CY, RAIO = 270.0, 284.5, 196.5
SENO_MEDALHAO = 0.44
TETA_MEDALHAO = math.asin(SENO_MEDALHAO)


def unit(v):
    v = np.asarray(v, float)
    return v / np.linalg.norm(v)


def da_foto(x, y):
    """pixel da foto -> ponto da esfera (x para a direita, y para cima, z para quem olha)"""
    a, b = (x - CX) / RAIO, (CY - y) / RAIO
    d = math.hypot(a, b)
    if d > 0.9995:
        a, b = a / d * 0.9995, b / d * 0.9995
    return np.array([a, b, math.sqrt(max(0.0, 1 - a * a - b * b))])


# o eixo do objeto passa pelo meio do medalhão; o zero do giro é onde sai o primeiro circuito
EIXO = unit([-0.733, 0.263, 0.627])
_t = da_foto(200, 219)
E1 = unit(_t - EIXO * _t.dot(EIXO))
E2 = np.cross(EIXO, E1)
#: colunas = eixos do objeto vistos na foto (serve para o site abrir na mesma pose)
POSE = np.stack([E1, E2, EIXO], axis=1)


def local(p):
    return POSE.T @ np.asarray(p, float)


FAIXAS_FOTO = [
    [(428, 200), (420, 250), (408, 290), (391, 330), (365, 375), (330, 425), (298, 450), (240, 478)],
    [(451, 220), (448, 250), (440, 290), (422, 332), (400, 378), (363, 427), (335, 455), (295, 478)],
]
#: ângulo de cada faixa a partir do medalhão
FAIXAS = [math.acos(float(np.mean([da_foto(*p).dot(EIXO) for p in f]))) for f in FAIXAS_FOTO]

TRONCO_1 = [(198, 222), (206, 216), (228, 219), (240, 217), (276, 218), (300, 216), (308, 220)]
TRONCO_2 = [(136, 312), (139, 331), (145, 342), (153, 350), (172, 357), (187, 360), (230, 360), (262, 361)]
# cada ramo: em que ponto do tronco nasce, os pontos, e em qual faixa morre
RAMOS = [
    (TRONCO_1, None, None, None),
    (TRONCO_1, 1, [(225, 233), (240, 262), (252, 292), (260, 315), (366, 375)], 0),
    (TRONCO_1, 3, [(254, 233), (270, 262), (282, 290), (291, 314), (400, 377)], 1),
    (TRONCO_1, 4, [(285, 233), (293, 255), (301, 280), (391, 332)], 0),
    (TRONCO_1, 6, [(315, 235), (325, 262), (334, 282), (422, 332)], 1),
    (TRONCO_2, None, None, None),
    (TRONCO_2, 7, [(300, 392), (363, 428)], 1),
    (TRONCO_2, 6, [(255, 383), (290, 404), (328, 425)], 0),
    (TRONCO_2, 5, [(210, 395), (235, 410), (298, 450)], 0),
    (TRONCO_2, 3, [(169, 384), (181, 398), (225, 403), (260, 406), (335, 455)], 1),
]


def polar(p):
    return math.acos(max(-1, min(1, p[2]))), math.atan2(p[1], p[0])


def de_polar(teta, fi):
    return np.array([math.sin(teta) * math.cos(fi), math.sin(teta) * math.sin(fi), math.cos(teta)])


def gira(p, a):
    c, s = math.cos(a), math.sin(a)
    return np.array([c * p[0] - s * p[1], s * p[0] + c * p[1], p[2]])


def circuitos():
    """lista de (pontos, tempos): por onde a luz passa e quando chega em cada ponto (0 a 1)"""
    frente = []
    chegada = []
    for tronco, nasce, resto, faixa in RAMOS:
        if nasce is None:
            pts = [local(da_foto(*p)) for p in tronco]
            # o começo encosta na borda do medalhão
            pts[0] = de_polar(TETA_MEDALHAO - 0.01, polar(pts[0])[1])
            antes = 0.0
        else:
            pts = [local(da_foto(*p)) for p in [tronco[nasce], *resto]]
            pts[-1] = de_polar(FAIXAS[faixa], polar(pts[-1])[1])
            base = [local(da_foto(*p)) for p in tronco[: nasce + 1]]
            antes = sum(np.linalg.norm(b - a) for a, b in zip(base, base[1:]))
        t = [antes]
        for a, b in zip(pts, pts[1:]):
            t.append(t[-1] + float(np.linalg.norm(b - a)))
        frente.append((pts, t))
        if nasce is not None:
            chegada.append(polar(pts[-1])[1])
    maior = max(t[-1] for _, t in frente)
    saida = [(p, [x / maior * 0.42 for x in t]) for p, t in frente]
    # as faixas dão a volta a partir do meio das chegadas
    meio = math.atan2(sum(map(math.sin, chegada)), sum(map(math.cos, chegada)))
    for teta in FAIXAS:
        for lado in (1, -1):
            n = 90
            saida.append(
                ([de_polar(teta, meio + lado * math.pi * i / n) for i in range(n + 1)], [0.36 + 0.34 * i / n for i in range(n + 1)])
            )
    # nas costas, o mesmo desenho, e a luz volta da faixa para o medalhão
    for p, t in frente:
        saida.append(([gira(q, math.radians(172)) for q in p], [0.66 + 0.34 * (1 - x / maior) for x in t]))
    # embaixo, seis linhas da faixa até o soquete
    for i in range(6):
        fi = meio + math.pi * i / 3 + 0.3
        a, b, c = FAIXAS[1], math.radians(132), math.radians(161)
        pts = [de_polar(a, fi), de_polar(b, fi), de_polar(math.radians(141), fi + 0.22), de_polar(c, fi + 0.22)]
        t0 = 0.36 + 0.34 * abs(math.remainder(fi - meio, 2 * math.pi)) / math.pi
        saida.append((pts, [t0, t0 + 0.12, t0 + 0.16, min(1.0, t0 + 0.26)]))
    return saida


#: giro em que a luz sai do medalhão, para o canal dos anéis
SAIDAS = [polar(local(da_foto(*TRONCO_1[0])))[1], polar(local(da_foto(*TRONCO_2[0])))[1]]

# ---------- runas inventadas: traços numa grade 0..1 ----------
RUNAS = [
    [((0.2, 0), (0.2, 1)), ((0.2, 1), (0.8, 0.7)), ((0.2, 0.6), (0.8, 0.3))],
    [((0.2, 0), (0.2, 1)), ((0.2, 1), (0.8, 0.75)), ((0.8, 0.75), (0.2, 0.5))],
    [((0.5, 0), (0.5, 1)), ((0.1, 0.7), (0.5, 1)), ((0.9, 0.7), (0.5, 1))],
    [((0.2, 0), (0.2, 1)), ((0.8, 0), (0.8, 1)), ((0.2, 0.65), (0.8, 0.35))],
    [((0.1, 0), (0.5, 1)), ((0.9, 0), (0.5, 1)), ((0.3, 0.45), (0.7, 0.45))],
    [((0.1, 0.5), (0.5, 1)), ((0.5, 1), (0.9, 0.5)), ((0.9, 0.5), (0.5, 0)), ((0.5, 0), (0.1, 0.5))],
    [((0.8, 1), (0.2, 0.6)), ((0.2, 0.6), (0.8, 0.35)), ((0.8, 0.35), (0.2, 0))],
    [((0.15, 0), (0.85, 1)), ((0.85, 0), (0.15, 1))],
    [((0.5, 0), (0.5, 1)), ((0.1, 0.25), (0.9, 0.75))],
    [((0.2, 0), (0.2, 1)), ((0.2, 0.5), (0.8, 1)), ((0.2, 0.5), (0.8, 0))],
    [((0.15, 0), (0.15, 1)), ((0.15, 1), (0.85, 0)), ((0.85, 0), (0.85, 1))],
    [((0.5, 0), (0.5, 0.6)), ((0.5, 0.6), (0.1, 1)), ((0.5, 0.6), (0.9, 1)), ((0.3, 0.2), (0.7, 0.2))],
]


class Mapa:
    """campo de gravura sobre uma grade de pontos; `lado` em texels"""

    def __init__(self, P, proj):
        self.P = P
        self.proj = proj
        h, w = P.shape[:2]
        self.h, self.w = h, w
        self.sulco = np.zeros((h, w), np.float32)
        self.sujo = np.zeros((h, w), np.float32)
        self.dcirc = np.full((h, w), 9.0, np.float32)
        self.tcirc = np.zeros((h, w), np.float32)

    def _janela(self, a, b, margem):
        qa, qb = self.proj(a), self.proj(b)
        if qa is None or qb is None:
            return None
        k = margem * self.escala
        x0, x1 = int(min(qa[0], qb[0]) - k), int(max(qa[0], qb[0]) + k) + 1
        y0, y1 = int(min(qa[1], qb[1]) - k), int(max(qa[1], qb[1]) + k) + 1
        x0, y0, x1, y1 = max(0, x0), max(0, y0), min(self.w, x1), min(self.h, y1)
        return None if x0 >= x1 or y0 >= y1 else (slice(y0, y1), slice(x0, x1))

    def _dist(self, j, a, b):
        p = self.P[j]
        ab = b - a
        k = np.clip(((p - a) @ ab) / max(1e-12, float(ab @ ab)), 0, 1)
        return np.linalg.norm(p - a - k[..., None] * ab, axis=-1), k

    def sulca(self, a, b, meia, fundo=1.0):
        a, b = np.asarray(a, float), np.asarray(b, float)
        j = self._janela(a, b, meia * 5 + 0.004)
        if j is None:
            return
        d, _ = self._dist(j, a, b)
        np.maximum(self.sulco[j], fundo * np.clip(1.25 - d / meia, 0, 1), out=self.sulco[j])
        np.maximum(self.sujo[j], fundo * np.clip(1 - d / (meia * 5), 0, 1) ** 2, out=self.sujo[j])

    def acende(self, a, b, ta, tb):
        j = self._janela(a, b, 0.14)
        if j is None:
            return
        d, k = self._dist(j, a, b)
        perto = d < self.dcirc[j]
        self.dcirc[j][perto] = d[perto]
        self.tcirc[j][perto] = (ta + (tb - ta) * k)[perto]


def passos(a, b, passo=0.05):
    """corta o arco de a até b em pedaços curtos, sempre em cima da esfera"""
    n = max(1, int(math.ceil(np.linalg.norm(np.asarray(b) - a) / passo)))
    return [unit(np.asarray(a) * (1 - i / n) + np.asarray(b) * (i / n)) for i in range(n + 1)]


def sorteia_gravura(risca, semente=12):
    """risca(a, b, meia, fundo) recebe pontos da esfera"""
    r = random.Random(semente)

    def ponto():
        z = r.uniform(-1, 1)
        f = r.uniform(0, 2 * math.pi)
        s = math.sqrt(1 - z * z)
        return np.array([s * math.cos(f), s * math.sin(f), z])

    def base(p, giro):
        ref = np.array([0, 0, 1.0]) if abs(p[2]) < 0.9 else np.array([1.0, 0, 0])
        e = unit(np.cross(ref, p))
        n = np.cross(p, e)
        c, s = math.cos(giro), math.sin(giro)
        return e * c + n * s, n * c - e * s

    def linha(a, b, meia, fundo=1.0):
        q = passos(a, b)
        for x, y in zip(q, q[1:]):
            risca(x, y, meia, fundo)

    def no_plano(p, e, n):
        return lambda u, v: unit(p + e * u + n * v)

    # retas compridas, de construção
    for _ in range(64):
        p = ponto()
        e, _n = base(p, r.uniform(0, 6.28))
        L = r.uniform(0.35, 1.1)
        linha(unit(p - e * L * 0.5), unit(p + e * L * 0.5), 0.0032, r.uniform(0.6, 1))
    # círculos, alguns duplos e com raios
    for _ in range(26):
        p = ponto()
        e, n = base(p, 0)
        raio = r.uniform(0.1, 0.42)
        for k in range(r.choice([1, 2, 2])):
            q = [unit(p * math.cos(raio - k * 0.022) + (e * math.cos(t) + n * math.sin(t)) * math.sin(raio - k * 0.022)) for t in np.linspace(0, 6.2832, 64)]
            for x, y in zip(q, q[1:]):
                risca(x, y, 0.0032, 0.9)
        if r.random() < 0.6:
            m = r.choice([6, 8, 12, 16])
            for i in range(m):
                t = 6.2832 * i / m
                d = e * math.cos(t) + n * math.sin(t)
                linha(unit(p + d * raio * 0.72), unit(p + d * raio * 0.94), 0.003, 0.8)
    # molduras tortas, uma dentro da outra
    for _ in range(38):
        p = ponto()
        e, n = base(p, r.uniform(0, 6.28))
        f = no_plano(p, e, n)
        w, h = r.uniform(0.08, 0.24), r.uniform(0.07, 0.2)
        for k in range(r.choice([1, 2, 3])):
            a, b = w - k * 0.026, h - k * 0.026
            if min(a, b) < 0.02:
                break
            c = [f(-a, -b), f(a, -b), f(a, b), f(-a, b)]
            for i in range(4):
                linha(c[i], c[(i + 1) % 4], 0.0034, 0.95)
        if r.random() < 0.5:
            linha(f(-w, -h), f(w, h), 0.003, 0.7)
    # escadas: duas linhas com degraus
    for _ in range(16):
        p = ponto()
        e, n = base(p, r.uniform(0, 6.28))
        f = no_plano(p, e, n)
        L, h = r.uniform(0.3, 0.6), r.uniform(0.018, 0.032)
        linha(f(-L, -h), f(L, -h), 0.0034)
        linha(f(-L, h), f(L, h), 0.0034)
        m = int(L * 2 / 0.036)
        for i in range(m):
            u = -L + 2 * L * (i + 0.5) / m
            risca(f(u, -h * 0.7), f(u + 0.008, h * 0.7), 0.003, 0.9)
    # feixes de paralelas
    for _ in range(9):
        p = ponto()
        e, n = base(p, r.uniform(0, 6.28))
        f = no_plano(p, e, n)
        for i in range(r.randint(5, 11)):
            v = (i - 5) * 0.034
            linha(f(-r.uniform(0.1, 0.34), v), f(r.uniform(0.1, 0.34), v), 0.003, 0.8)
    # linhas de runas
    for _ in range(95):
        p = ponto()
        e, n = base(p, r.uniform(0, 6.28))
        f = no_plano(p, e, n)
        alt = r.uniform(0.036, 0.075)
        m = r.randint(3, 9)
        for i in range(m):
            for (x0, y0), (x1, y1) in r.choice(RUNAS):
                u = (i - m / 2) * alt * 0.95
                risca(f(u + x0 * alt * 0.7, y0 * alt), f(u + x1 * alt * 0.7, y1 * alt), 0.0036, 1.0)
    # arcos soltos
    for _ in range(120):
        p = ponto()
        e, n = base(p, r.uniform(0, 6.28))
        f = no_plano(p, e, n)
        a, t0, t1 = r.uniform(0.018, 0.07), r.uniform(0, 6), r.uniform(2, 6)
        q = [f(a * math.cos(t0 + t1 * i / 14) * (1 - 0.04 * i), a * math.sin(t0 + t1 * i / 14) * (1 - 0.04 * i)) for i in range(15)]
        for x, y in zip(q, q[1:]):
            risca(x, y, 0.0032, 0.9)


def casca(T=2048):
    """
    Atlas 2T x T: à esquerda a metade do medalhão, à direita a de baixo (azimutal equidistante).
    Devolve sulco, sujo, linha acesa, halo e tempo de chegada da luz.
    """
    meio = T / 2
    R90 = 0.47 * T  # raio, em texels, de 90 graus: sobra uma beirada para o filtro
    y, x = np.mgrid[0:T, 0:T].astype(np.float32)
    dx, dy = (x + 0.5 - meio), (y + 0.5 - meio)
    d = np.sqrt(dx * dx + dy * dy)
    teta = d / R90 * (math.pi / 2)
    s = np.sin(teta) / np.maximum(d, 1e-6)
    tiles = []
    for lado in (1, -1):
        P = np.stack([dx * s, dy * s * lado, np.cos(teta) * lado], axis=-1)

        def proj(p, lado=lado):
            t, f = polar(p)
            if lado < 0:
                t = math.pi - t
            if t > 1.95:
                return None
            q = t / (math.pi / 2) * R90
            return meio + q * math.cos(f), meio + q * math.sin(f) * lado

        m = Mapa(P, proj)
        m.escala = R90 / (math.pi / 2) * 1.7
        tiles.append(m)

    def risca(a, b, meia, fundo=1.0):
        for m in tiles:
            m.sulca(a, b, meia, fundo)

    sorteia_gravura(risca)
    # o feixe de diagonais que passa por baixo dos circuitos, como na foto
    for k in range(13):
        a, b = (192, 248 + 13 * k), (410, 248 + 13 * k + 122)
        pts = [(a[0] + (b[0] - a[0]) * i / 24, a[1] + (b[1] - a[1]) * i / 24) for i in range(25)]
        pts = [local(da_foto(*p)) for p in pts if math.hypot((p[0] - CX) / RAIO, (p[1] - CY) / RAIO) < 0.97]
        pts = [p for p in pts if polar(p)[0] < FAIXAS[0]]
        for g in (0, math.radians(172)):
            for p, q in zip(pts, pts[1:]):
                risca(gira(p, g), gira(q, g), 0.0032, 0.9)
    # molduras lisas: em volta do medalhão, das faixas e do soquete de baixo
    for teta_ in (TETA_MEDALHAO + 0.03, TETA_MEDALHAO + 0.042, FAIXAS[0] - 0.045, FAIXAS[1] + 0.045, math.radians(160), math.radians(166)):
        q = [de_polar(teta_, f) for f in np.linspace(0, 2 * math.pi, 160)]
        for a, b in zip(q, q[1:]):
            risca(a, b, 0.0042, 1.0)

    for pts, t in circuitos():
        for a, b, ta, tb in zip(pts, pts[1:], t, t[1:]):
            q = passos(a, b)
            n = len(q) - 1
            for i in range(n):
                for m in tiles:
                    m.acende(q[i], q[i + 1], ta + (tb - ta) * i / n, ta + (tb - ta) * (i + 1) / n)

    junta = lambda nome: np.concatenate([getattr(m, nome) for m in tiles], axis=1)
    dc = junta('dcirc')
    linha = np.clip(1.6 - dc / 0.0085, 0, 1)
    halo = np.exp(-np.maximum(0, dc - 0.008) / 0.034) * np.clip((0.14 - dc) / 0.05, 0, 1)
    return {'sulco': junta('sulco'), 'sujo': junta('sujo'), 'linha': linha, 'halo': halo, 'tempo': junta('tcirc')}


def uv_casca(p):
    """ponto da esfera -> uv no atlas (v para cima, como no Blender)"""
    t, f = polar(unit(p))
    baixo = t > math.pi / 2 + 1e-4
    if baixo:
        t = math.pi - t
    q = t / (math.pi / 2) * 0.47
    u, v = 0.5 + q * math.cos(f), 0.5 + q * math.sin(f) * (-1 if baixo else 1)
    return (u + (1 if baixo else 0)) / 2, v


def placa(T=2048, semente=4):
    """gravura do disco de dentro: coroa graduada, runas e um céu de linhas. Plano -1..1"""
    y, x = np.mgrid[0:T, 0:T].astype(np.float32)
    P = np.stack([(x + 0.5) / T * 2 - 1, (y + 0.5) / T * 2 - 1, np.zeros_like(x)], axis=-1)
    m = Mapa(P, lambda p: ((p[0] + 1) / 2 * T, (p[1] + 1) / 2 * T))
    m.escala = T / 2
    r = random.Random(semente)
    pt = lambda raio, f: np.array([raio * math.cos(f), raio * math.sin(f), 0.0])
    for raio, w in ((0.885, 0.004), (0.84, 0.003), (0.775, 0.003), (0.62, 0.003), (0.46, 0.003), (0.3, 0.003)):
        for i in range(180):
            m.sulca(pt(raio, i * math.pi / 90), pt(raio, (i + 1) * math.pi / 90), w)
    for i in range(180):
        f = i * math.pi / 90
        m.sulca(pt(0.885, f), pt(0.862 if i % 5 else 0.845, f), 0.0022)
    for i in range(64):
        f = i * math.pi / 32
        for (x0, y0), (x1, y1) in r.choice(RUNAS):
            q = lambda u, v: pt(0.785 + v * 0.045, f - (u - 0.5) * 0.045)
            m.sulca(q(x0, y0), q(x1, y1), 0.0028)
    estrelas = [pt(math.sqrt(r.uniform(0.02, 0.56)), r.uniform(0, 6.283)) for _ in range(70)]
    for e in estrelas:
        m.sulca(e, e + 1e-4, r.choice([0.004, 0.006, 0.009]))
        perto = sorted(estrelas, key=lambda o: float(np.linalg.norm(o - e)))[1:3]
        m.sulca(e, perto[r.randint(0, 1)], 0.0016, 0.6)
    return m.sulco
