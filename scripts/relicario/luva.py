"""
A luva do doutor Weisel: couro escuro, chapas de cobre e três pedras cianas.

    blender -b --factory-startup -P scripts/relicario/luva.py -- <pasta de saída> [--rapido] [--ver]

Mão direita, em pé sobre o punho rasgado, com as costas para quem olha (-y). Uma unidade vale uns 14 cm.
O couro é um campo de distância (ossos com raio, fundidos) que o OpenVDB transforma em malha. As chapas
nascem do mesmo jeito, encostadas no couro por raio. O site dobra os dedos com os ossos de `luva.json`.
"""
import json
import math
import os
import sys

import bpy
import numpy as np
import openvdb
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import assar  # noqa: E402
import campo as c  # noqa: E402
from oficina import *  # noqa: E402, F403

GROSSO = 2.0 if (VER or RAPIDO) else 1.0  # a prévia usa malha mais solta


# ---------------------------------------------------------------- materiais
def mat_couro(nome, claro, escuro, grao=1.0):
    """couro velho: grão miúdo, vinco escuro, quina lambida pelo uso"""
    n = Nos(nome)
    pos = n.onde()
    m = n.ruido(pos, 3.2, 6, 0.62, 0.7)
    f = n.ruido(pos, 34, 5, 0.65)
    v = n.no('TexVoronoi', {'Vector': pos, 'Scale': 105 * grao, 'Randomness': 1.0}, feature='DISTANCE_TO_EDGE').outputs[0]
    poro = n.faixa(v, 0.0, 0.16)
    racha = n.no('TexVoronoi', {'Vector': n.no('Mapping', {'Vector': pos, 'Scale': (1.0, 1.0, 0.55)}).outputs[0], 'Scale': 9 * grao}, feature='DISTANCE_TO_EDGE').outputs[0]
    racha = n.conta('MULTIPLY', n.faixa(racha, 0.022, 0.0), n.faixa(m, 0.42, 0.62))
    quina = aresta(n, 0.03)
    ao = fresta(n, 0.16)
    sujeira = n.faixa(ao, 0.95, 0.35)
    cor = n.mistura(n.faixa(m, 0.30, 0.70), escuro, claro)
    cor = n.mistura(n.conta('MULTIPLY', n.faixa(f, 0.5, 0.75), 0.35), cor, tuple(min(1, x * 1.7) for x in claro))
    cor = n.mistura(n.conta('MULTIPLY', n.conta('SUBTRACT', 1.0, poro), 0.30), cor, tuple(x * 0.4 for x in escuro))
    cor = n.mistura(n.conta('MULTIPLY', racha, 0.7), cor, tuple(x * 0.25 for x in escuro))
    cor = n.mistura(n.conta('MULTIPLY', sujeira, 0.85), cor, tuple(x * 0.12 for x in escuro))
    cor = n.mistura(n.conta('MULTIPLY', quina, 0.55), cor, tuple(min(1, x * 2.1 + 0.03) for x in claro))
    alt = n.conta('ADD', n.conta('MULTIPLY', poro, 0.30), n.conta('MULTIPLY', f, 0.6))
    alt = n.conta('SUBTRACT', alt, n.conta('MULTIPLY', racha, 0.9))
    rug = n.conta('ADD', n.faixa(m, 0.3, 0.7, 0.62, 0.46), n.conta('MULTIPLY', sujeira, 0.25), True)
    rug = n.conta('SUBTRACT', rug, n.conta('MULTIPLY', quina, 0.10), True)
    return n.fecha(cor, rug, 0.0, alt, 0.0035)


COBRE = ((0.56, 0.265, 0.135), (0.20, 0.080, 0.040))
MAT |= {
    'couro': mat_couro('couro', (0.118, 0.052, 0.026), (0.042, 0.018, 0.010)),
    'claro': mat_couro('claro', (0.245, 0.118, 0.055), (0.100, 0.043, 0.020), 1.25),
    'linha': mat_couro('linha', (0.36, 0.25, 0.145), (0.16, 0.10, 0.055), 2.5),
    'cobre': mat_metal('cobre', *COBRE, zinabre=(0.05, 0.15, 0.125), escala=1.5),
    'aro': mat_metal('aro', (0.66, 0.36, 0.17), (0.22, 0.10, 0.045), zinabre=(0.045, 0.13, 0.11), escala=2.2),
    'pedra': Nos('pedra').fecha((0.02, 0.5, 0.55), 0.12, 0.0),
    'mao': Nos('mao').fecha((0.1, 0.8, 0.85), 0.5, 0.0),
}

# ---------------------------------------------------------------- os ossos
PUNHO = np.array((0.0, 0.0, 1.24))


def dedo(base, abre, dobra, falanges):
    """juntas de um dedo: `abre` para o lado, `dobra` acumulada para a palma (+y)"""
    p, cur, pts = np.array(base, float), 0.0, [np.array(base, float)]
    for comp, d in zip(falanges, dobra):
        cur += math.radians(d)
        a = math.radians(abre)
        p = p + comp * np.array((math.sin(a) * math.cos(cur), math.sin(cur), math.cos(a) * math.cos(cur)))
        pts.append(p)
    return pts


DEDOS = {
    'polegar': [np.array(p, float) for p in ((-0.135, 0.055, 1.36), (-0.330, 0.115, 1.585), (-0.455, 0.150, 1.795), (-0.525, 0.170, 1.965))],
    'indicador': dedo((-0.232, 0.010, 1.945), -8, (5, 9, 8), (0.300, 0.185, 0.130)),
    'medio': dedo((-0.078, -0.006, 1.985), -2, (4, 9, 8), (0.330, 0.210, 0.140)),
    'anelar': dedo((0.076, 0.004, 1.950), 4, (5, 9, 8), (0.305, 0.190, 0.135)),
    'minimo': dedo((0.216, 0.030, 1.875), 12, (6, 9, 8), (0.240, 0.140, 0.115)),
}
RAIOS = {
    'polegar': (0.112, 0.090, 0.078, 0.060),
    'indicador': (0.084, 0.077, 0.070, 0.059),
    'medio': (0.086, 0.079, 0.072, 0.061),
    'anelar': (0.083, 0.076, 0.069, 0.058),
    'minimo': (0.074, 0.065, 0.058, 0.049),
}
# onde o couro acaba, medido da junta de cima; None é dedo inteiro
CORTE = {'polegar': (1, 0.085), 'indicador': None, 'medio': None, 'anelar': None, 'minimo': (0, 0.165)}


# ---------------------------------------------------------------- o campo
def capsula(P, a, b, ra, rb):
    d = b - a
    h = np.clip(((P - a) @ d) / (d @ d), 0, 1)
    return np.linalg.norm(P - a - h[..., None] * d, axis=-1) - (ra + (rb - ra) * h)


def une(a, b, k):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
    return b + (a - b) * h - k * h * (1 - h)


def punho_rasgado(P):
    """onde a barra do punho acaba, em volta do braço"""
    a = np.arctan2(P[..., 1], P[..., 0])
    q = np.stack([np.cos(a) * 1.6, np.sin(a) * 1.6, np.zeros_like(a)], -1)
    dente = np.abs(c.ruido(q * 3.1, 5)) ** 0.6
    return 0.030 + 0.055 * dente + 0.030 * c.ruido(q * 1.1, 8)


def antebraco(P, folga=0.0):
    z = P[..., 2]
    zs = (-0.2, 0.0, 0.35, 0.75, 1.05, 1.24, 1.34)
    a = np.interp(z, zs, (0.392, 0.385, 0.360, 0.315, 0.268, 0.238, 0.240)) + folga
    b = np.interp(z, zs, (0.345, 0.338, 0.310, 0.262, 0.212, 0.172, 0.165)) + folga
    r = (np.abs(P[..., 0] / a) ** 2.2 + np.abs(P[..., 1] / b) ** 2.2) ** (1 / 2.2)
    d = (r - 1) * np.minimum(a, b)
    return np.maximum(d, z - 1.30)


def palma(P):
    d = None
    for (x0, y0), nome, r0, r1 in (((-0.120, 0.004), 'indicador', 0.128, 0.094), ((-0.045, -0.012), 'medio', 0.140, 0.098), ((0.040, -0.010), 'anelar', 0.138, 0.094), ((0.120, 0.008), 'minimo', 0.122, 0.086)):
        q = capsula(P, np.array((x0, y0, 1.28)), DEDOS[nome][0] - np.array((0, 0, 0.02)), r0, r1)
        d = q if d is None else une(d, q, 0.075)
    d = une(d, capsula(P, np.array((-0.125, 0.060, 1.36)), np.array((-0.265, 0.105, 1.555)), 0.125, 0.105), 0.07)
    return une(d, capsula(P, np.array((0.135, 0.070, 1.36)), np.array((0.190, 0.065, 1.66)), 0.100, 0.088), 0.07)


def dobras(P):
    """couro que mora numa mão: junta marcada no punho, onda larga no resto"""
    z = P[..., 2]
    n = c.fbm(P * 3.4, 3, 11)
    onda = np.sin((z + 0.05 * n + 0.10 * P[..., 0]) * 2 * math.pi / 0.074)
    pulso = np.exp(-(((z - 1.20) / 0.115) ** 2))
    d = -0.0095 * onda * pulso - 0.012 * n
    for nome, js in DEDOS.items():
        if nome == 'polegar':
            continue
        for j in (1, 2):
            if CORTE[nome]:
                continue
            q = js[j] - np.array((0, 0.0, 0))
            eixo = (js[j + 1] - js[j - 1]) / np.linalg.norm(js[j + 1] - js[j - 1])
            t = (P - q) @ eixo
            perto = np.exp(-((np.linalg.norm(P - q, axis=-1) / 0.085) ** 2))
            d += -0.0060 * np.cos(t * 2 * math.pi / 0.036) * perto
    return d


def dedos(P, nome, folga=0.0, cortado=True):
    js, rs = DEDOS[nome], RAIOS[nome]
    d = None
    for i in range(3):
        q = capsula(P, js[i], js[i + 1], rs[i] + folga, rs[i + 1] + folga)
        d = q if d is None else une(d, q, 0.02)
    if not cortado or not CORTE[nome]:
        return d, None
    j, dist = CORTE[nome]
    eixo = (js[j + 1] - js[j]) / np.linalg.norm(js[j + 1] - js[j])
    return d, (P - js[j]) @ eixo - dist


def couro(P):
    """a luva inteira: casca com abertura no punho, no polegar e no mínimo"""
    corpo = une(antebraco(P), palma(P), 0.085) + dobras(P)
    z = P[..., 2]
    furo = np.full(z.shape, 9.0)
    ponta = None
    for nome in DEDOS:
        d, t = dedos(P, nome)
        if t is not None:
            # a barra virada engrossa a boca; o vão entra um tanto
            furo = np.minimum(furo, np.maximum(d + 0.022, -(t + 0.17)))
            d = np.maximum(d - 0.010 * np.exp(-(((t + 0.014) / 0.015) ** 2)), t)
        ponta = d if ponta is None else une(ponta, d, 0.012)
    corpo = une(corpo, ponta, 0.055)
    corpo = np.maximum(corpo, punho_rasgado(P) - z)
    vao = np.maximum(antebraco(P, -0.030), z - 0.85)
    # a costura de trás, por onde a luva fecha
    fenda = np.maximum(np.maximum(np.abs(P[..., 0] + 0.02) - 0.017, 0.1 - P[..., 1]), z - 1.02)
    corpo = np.maximum(corpo, -np.maximum(fenda, -(corpo + 0.024)))
    return np.maximum(np.maximum(corpo, -vao), -furo)


def malha_de(f, lo, hi, passo, adapta=0.0):
    """campo -> (pontos, faces); roda em fatias para não encher a memória"""
    passo *= GROSSO
    n = [int(math.ceil((b - a) / passo)) + 1 for a, b in zip(lo, hi)]
    xs = [lo[i] + passo * np.arange(n[i]) for i in range(3)]
    v = np.empty(n, np.float32)
    for i in range(0, n[0], 24):
        P = np.stack(np.meshgrid(xs[0][i : i + 24], xs[1], xs[2], indexing='ij'), -1)
        v[i : i + 24] = f(P)
    g = openvdb.FloatGrid(9.0)
    g.copyFromArray(v)
    pts, tris, quads = g.convertToPolygons(isovalue=0.0, adaptivity=adapta)
    pts = pts * passo + np.array(lo)
    return pts.tolist(), [tuple(int(i) for i in q) for q in quads] + [tuple(int(i) for i in t) for t in tris]


def enxuga(ob, tris, angulo=60):
    agora = sum(len(p.vertices) - 2 for p in ob.data.polygons)
    if agora > tris:
        d = ob.modifiers.new('enxuga', 'DECIMATE')
        d.ratio = tris / agora
        acaba(ob, angulo)


def peca(nome, vs, fs, mat, tris):
    m = Malha()
    m.poe(vs, fs, mat)
    pecas[nome] = m.objeto(nome, (0, 0, 0), 0, 60)
    enxuga(pecas[nome], tris)
    return pecas[nome]


vs, fs = malha_de(couro, (-0.66, -0.44, -0.03), (0.50, 0.46, 2.78), 0.0095)
peca('couro', vs, fs, 'couro', 30000)
BVH = BVHTree.FromPolygons([Vector(v) for v in vs], fs)


def toca(o, d, longe=2.0):
    """onde o raio de fora encosta no couro"""
    p, n, _, _ = BVH.ray_cast(Vector(o), Vector(d).normalized(), longe)
    return p, n


# ---------------------------------------------------------------- o couro claro
def caixa2(x, y, cx, cy, w, h, r, gira=0.0):
    co, si = math.cos(gira), math.sin(gira)
    u, v = (x - cx) * co + (y - cy) * si, -(x - cx) * si + (y - cy) * co
    qx, qy = np.abs(u) - w + r, np.abs(v) - h + r
    return np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy), 0) - r


def tira(P):
    """a pulseira de couro claro e o painel nas costas da mão"""
    base = une(antebraco(P), palma(P), 0.085) + 0.6 * dobras(P)
    x, z = P[..., 0], P[..., 2]
    zz = z - 0.10 * x
    pulseira = np.abs(zz - 1.275) - 0.062
    painel = np.maximum(caixa2(x, z, 0.055, 1.57, 0.155, 0.33, 0.07, -0.10), P[..., 1] + 0.02)
    reg = np.minimum(pulseira, painel)
    # a beirada é virada e costurada
    alto = 0.024 + 0.008 * np.exp(-(((reg + 0.016) / 0.012) ** 2))
    w = np.stack([reg + 0.010, np.abs(base - alto / 2) - alto / 2 + 0.010], -1)
    return np.linalg.norm(np.maximum(w, 0), axis=-1) + np.minimum(np.maximum(w[..., 0], w[..., 1]), 0) - 0.010


vs, fs = malha_de(tira, (-0.34, -0.30, 1.10), (0.36, 0.30, 2.0), 0.0075)
peca('claro', vs, fs, 'claro', 9000)
BVH2 = BVHTree.FromPolygons([Vector(v) for v in vs], fs)


def pousa(o, d):
    """a superfície de fora, contando o couro claro"""
    a, b = BVH.ray_cast(Vector(o), Vector(d), 3.0), BVH2.ray_cast(Vector(o), Vector(d), 3.0)
    if a[0] is None or (b[0] is not None and b[3] < a[3]):
        a = b
    return a[0], a[1]


# ---------------------------------------------------------------- chapas
def quadro(ang, z, inclina=0.0):
    """um lugar em volta do braço: `ang` graus para a direita das costas da mão"""
    a = math.radians(ang)
    n = Vector((math.sin(a), -math.cos(a), inclina)).normalized()
    p, _ = pousa(Vector((0, 0, z)) + n * 1.2, -n)
    lado = Vector((0, 0, 1)).cross(-n).normalized() * -1
    lado = n.cross(Vector((0, 0, 1))).normalized() * -1
    return p, n, lado, n.cross(lado).normalized()


def placa(malha, lugar, f2, meio, grosso=0.030, folga=0.006, rebites=(), borda=0.010, mat='cobre'):
    """chapa curvada: a superfície do couro vira uma quádrica lisa e o contorno `f2` é estampado nela"""
    o, n, lado, cima = lugar
    xs, ys = np.linspace(-meio[0], meio[0], 17), np.linspace(-meio[1], meio[1], 17)
    A, h = [], []
    for x in xs:
        for y in ys:
            if f2(np.array(x), np.array(y)) > 0.01:
                continue
            p, _ = pousa(o + lado * x + cima * y + n * 0.6, -n)
            if p is not None and (p - o).dot(n) > -0.35:
                A.append((1, x, y, x * x, x * y, y * y))
                h.append((p - o).dot(n))
    A, h = np.array(A), np.array(h)
    k = np.linalg.lstsq(A, h, rcond=None)[0]
    k[0] += np.percentile(h - A @ k, 92) + folga
    q = lambda x, y: k[0] + k[1] * x + k[2] * y + k[3] * x * x + k[4] * x * y + k[5] * y * y

    def f(P):
        x, y, z = P[..., 0], P[..., 1], P[..., 2]
        d2 = f2(x, y)
        t = grosso + borda * np.exp(-(((d2 + 0.018) / 0.011) ** 2))
        w = np.stack([d2 + 0.007, np.abs(z - t / 2) - t / 2 + 0.007], -1)
        return np.linalg.norm(np.maximum(w, 0), axis=-1) + np.minimum(np.maximum(w[..., 0], w[..., 1]), 0) - 0.007

    vs, fs = malha_de(f, (-meio[0] - 0.03, -meio[1] - 0.03, -0.03), (meio[0] + 0.03, meio[1] + 0.03, grosso + borda + 0.03), 0.0062)
    malha.poe([o + lado * x + cima * y + n * (z + q(x, y)) for x, y, z in vs], fs, mat)

    def onde(x, y, z=0.0):
        """matriz de um ponto em cima da chapa, com a normal dela"""
        nx, ny = -(k[1] + 2 * k[3] * x + k[4] * y), -(k[2] + k[4] * x + 2 * k[5] * y)
        nn = (lado * nx + cima * ny + n).normalized()
        l = (lado - nn * lado.dot(nn)).normalized()
        m = Matrix((l, nn.cross(l), nn)).transposed().to_4x4()
        m.translation = o + lado * x + cima * y + n * (grosso + q(x, y)) + nn * z
        return m

    for x, y in rebites:
        t = Malha()
        t.torno([(0.0, -0.01), (0.027, -0.01), (0.027, 0.004), (0.023, 0.007), (0.0205, 0.007), (0.019, 0.015), (0.012, 0.021), (0.0, 0.023)], 'aro', 18, fecha=False)
        # a fenda do parafuso
        malha.poe(t.v, t.f, 'aro', onde(x, y))
    return onde


def engaste(malha, mtx, r):
    """o copo da pedra: gola larga, degrau, e a garra que a prende"""
    t = Malha()
    t.torno(
        [(r * 0.90, 0.0), (r * 1.44, -0.022), (r * 1.46, 0.012), (r * 1.40, 0.024), (r * 1.27, 0.026), (r * 1.24, 0.034), (r * 1.24, 0.062), (r * 1.20, 0.074), (r * 1.08, 0.078), (r * 1.00, 0.070), (r * 0.97, 0.052), (r * 0.90, 0.045)],
        'aro', 56,
    )
    for i in range(12):
        a = 2 * math.pi * (i + 0.5) / 12
        t.bola((r * 1.335 * math.cos(a), r * 1.335 * math.sin(a), 0.026), 0.0085, 'aro', 8, 5)
    malha.poe(t.v, t.f, 'aro', mtx)


def cabuchao(nome, mtx, r):
    t = Malha()
    perfil = [(r * math.cos(a), 0.050 + r * 0.50 * math.sin(a)) for a in np.linspace(0, math.pi / 2, 12)]
    perfil[-1] = (0.0, perfil[-1][1])
    t.torno([(r, 0.03)] + perfil, 'pedra', 48, fecha=False)
    ob = t.objeto(nome, (0, 0, 0), 0, 70)
    ob.matrix_world = mtx
    pecas[nome] = ob


mm = Malha()
RP = 0.130
# as três chapas pequenas, do lado do polegar
for i, (z, w) in enumerate(((0.285, 0.150), (0.590, 0.138), (0.880, 0.120))):
    lug = quadro(-52, z)
    f2 = lambda x, y, w=w: caixa2(x, y, 0, 0, w, 0.108, 0.030, 0.05)
    placa(mm, lug, f2, (w + 0.02, 0.125), 0.026, rebites=((w - 0.040, -0.060),))

# a chapa comprida, com duas pedras
Z1, Z2 = 0.345, 0.835
lug = quadro(20, (Z1 + Z2) / 2, 0.10)
meia = (Z2 - Z1) / 2


def longa(x, y):
    d = caixa2(x, y, 0.0, 0.0, 0.128, 0.40, 0.05)
    d = une(d, np.hypot(x - 0.02, y - meia) - 0.198, 0.03)
    d = une(d, np.hypot(x - 0.02, y + meia) - 0.205, 0.03)
    # orelhas dos rebites
    for ox, oy in ORELHAS:
        d = une(d, np.hypot(x - ox, y - oy) - 0.040, 0.035)
    return d


ORELHAS = ((-0.185, -0.385), (-0.158, 0.030), (-0.165, 0.385), (0.150, 0.0), (0.165, -0.415), (0.150, 0.415))
em = placa(mm, lug, longa, (0.25, 0.50), 0.030, rebites=ORELHAS)
for nome, y in (('pedra_braco', -meia), ('pedra_pulso', meia)):
    engaste(mm, em(0.02, y, -0.004), RP)
    cabuchao(nome, em(0.02, y, -0.004), RP)

# argolas da costura de trás
furos = []
for i in range(6):
    z = 0.16 + i * 0.155
    for s in (-1, 1):
        p, n = toca((-0.02 + s * 0.072, 1.0, z), (0, -1, 0))
        n = Vector((n.x, n.y, 0)).normalized()
        q = n.to_track_quat('Z', 'Y').to_matrix().to_4x4()
        q.translation = p + n * 0.003
        t = Malha()
        t.torno([(0.013, -0.006), (0.027, -0.006), (0.026, 0.005), (0.020, 0.010), (0.014, 0.007)], 'aro', 16)
        mm.poe(t.v, t.f, 'aro', q)
        furos.append(p + n * 0.012)
pecas['metal'] = mm.objeto('metal', (0, 0, 0), 0, 34)
enxuga(pecas['metal'], 30000, 34)

# a chapa das costas da mão, com a terceira
mh = Malha()
RM = 0.108
o, _ = pousa((0.085, -1.0, 1.735), (0, 1, 0))
n = Vector((0.20, -1.0, 0.04)).normalized()
lado = Vector((1, 0.2, 0)).normalized()
lado = (lado - n * lado.dot(n)).normalized()
lug = (o, n, lado, n.cross(lado).normalized())
if lug[3].z < 0:
    lug = (o, n, lado, -lug[3])


def costas(x, y):
    """oito lados tortos, como na arte: mais larga embaixo"""
    d = caixa2(x, y, 0.0, 0.0, 0.178, 0.185, 0.02)
    d = np.maximum(d, (np.abs(x) + np.abs(y) * 0.95) - 0.285)
    return np.maximum(d, x * 0.95 + y * 0.30 - 0.165)


em = placa(mh, lug, costas, (0.20, 0.21), 0.026, rebites=((-0.138, 0.085), (-0.138, -0.085), (-0.015, -0.150), (-0.015, 0.152)))
engaste(mh, em(0.012, 0.0, -0.004), RM)
cabuchao('pedra_mao', em(0.012, 0.0, -0.004), RM)
pecas['metal_mao'] = mh.objeto('metal_mao', (0, 0, 0), 0, 34)
enxuga(pecas['metal_mao'], 9000, 34)

# ---------------------------------------------------------------- linhas e cordão
ml = Malha()


def pontos(cam, comp=0.030, vao=0.018, r=0.0052, fora=0.003):
    """pesponto ao longo de um caminho já pousado: [(ponto, normal)]"""
    ps = np.array([p for p, _ in cam])
    s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(ps, axis=0), axis=1))])
    ns = np.array([q for _, q in cam])
    em = lambda t: (Vector([np.interp(t, s, ps[:, k]) for k in range(3)]), Vector([np.interp(t, s, ns[:, k]) for k in range(3)]).normalized())
    t = vao
    while t + comp < s[-1]:
        q = []
        for u, h in ((0, -0.7), (0.18, 0.7), (0.5, 1.0), (0.82, 0.7), (1, -0.7)):
            p, nn = em(t + comp * u)
            q.append(p + nn * (fora * h + 0.001))
        ml.tubo(q, [r * 0.8, r, r, r, r * 0.8], 'linha', 5)
        t += comp + vao


def desce(xz, d=(0, 1, 0), de=-1.0):
    saida = []
    for x, z in xz:
        p, nn = pousa((x, de, z), d)
        if p is not None:
            saida.append((p, nn))
    return saida


# em volta do painel claro
co, si = math.cos(-0.10), math.sin(-0.10)
volta = []
for i in range(60):
    t = i / 59
    y = -0.24 + 0.52 * t
    volta.append((0.055 - 0.128 * co - y * si, 1.57 - 0.128 * si + y * co))
pontos(desce(volta))
# as duas beiradas da pulseira, em volta do braço
for zz in (1.275 - 0.044, 1.275 + 0.044):
    anel = []
    for i in range(91):
        a = 2 * math.pi * i / 90
        d = Vector((math.cos(a), math.sin(a), 0))
        z = zz + 0.10 * d.x * 0.25
        p, nn = pousa(Vector((0, 0, z)) + d * 0.9, -d)
        if p is not None and (p.x**2 + p.y**2) < 0.42**2:
            anel.append((p, nn))
    pontos(anel)
# dorso dos dedos: uma costura de cada lado do indicador e do médio, até a ponta
for nome in ('indicador', 'medio', 'anelar'):
    js = DEDOS[nome]
    for s in (-1, 1):
        cam = []
        for i in range(40):
            t = 0.10 + 2.55 * i / 39
            j = min(int(t), 2)
            q = js[j] + (js[j + 1] - js[j]) * (t - j)
            r = np.interp(t, (0, 1, 2, 3), RAIOS[nome]) * 0.62
            p, nn = pousa((q[0] + s * r, -1.0, q[2]), (0, 1, 0))
            if p is not None:
                cam.append((p, nn))
        pontos(cam, 0.026, 0.016, 0.0046)
# o cordão cruzado de trás
for i in range(5):
    for a, b in ((furos[2 * i], furos[2 * i + 3]), (furos[2 * i + 1], furos[2 * i + 2])):
        cam = [a - Vector((0, 0.022, 0)), a + Vector((0, 0.010, 0)), a.lerp(b, 0.5) + Vector((0, 0.022 if (a.x < b.x) else 0.034, 0)), b + Vector((0, 0.010, 0)), b - Vector((0, 0.022, 0))]
        ml.tubo(cam, [0.0105] * 5, 'linha', 7)
a, b = furos[-2], furos[-1]
ml.tubo([a, a.lerp(b, 0.5) + Vector((0, 0.03, 0.01)), b], [0.0105] * 3, 'linha', 7)
for s, p in ((-1, a), (1, b)):
    ml.tubo([p, p + Vector((s * 0.03, 0.035, 0.03)), p + Vector((s * 0.075, 0.03, -0.02)), p + Vector((s * 0.09, 0.025, -0.11)), p + Vector((s * 0.075, 0.035, -0.20))], [0.0105, 0.0105, 0.010, 0.010, 0.013], 'linha', 7)
pecas['linha'] = ml.objeto('linha', (0, 0, 0), 0, 60)


# ---------------------------------------------------------------- a mão que falta: o site a desenha em luz
def mao(P):
    d = une(antebraco(P, -0.045), palma(P) + 0.026, 0.085)
    for nome in DEDOS:
        d = une(d, dedos(P, nome, -0.014, False)[0], 0.030)
    return np.maximum(d, 0.95 - P[..., 2])


vs, fs = malha_de(mao, (-0.66, -0.40, 0.92), (0.50, 0.46, 2.78), 0.012 / GROSSO)
peca('mao', vs, fs, 'mao', 9000)
print('triângulos', {n: sum(len(p.vertices) - 2 for p in o.data.polygons) for n, o in pecas.items()}, flush=True)

for o in pecas.values():
    o['parte'] = o.name
if VER:
    pecas['mao'].hide_render = True
    previa({
        'costas': ((0.6, -8.4, 2.0), (0, 0, 1.32), 82), 'perto': ((1.0, -4.6, 1.6), (0.02, 0, 0.75), 85), 'dorso': ((0.3, -4.6, 2.5), (-0.05, 0, 1.9), 85),
        'palma': ((-2.4, 7.6, 1.9), (0, 0, 1.32), 82), 'polegar': ((-7.6, -3.0, 2.2), (0, 0, 1.32), 82), 'cima': ((0.8, -3.6, 5.0), (0, 0, 1.9), 80),
    }, lado=820, amostras=18)

assar.tudo(
    SAIDA, 'luva', cena, pecas, MAT, RAPIDO,
    lados={'couro': (2048, 2048), 'cobre': (2048, 2048)},
    destino=lambda n: 'cobre' if n in ('cobre', 'aro') else 'couro',
    abre=[([pecas['couro'], pecas['claro'], pecas['linha']], 0.002), ([pecas['metal'], pecas['metal_mao']], 0.002)],
    peso={'claro': 1.35, 'linha': 0.6},
    sem=('pedra', 'mao', 'pedra_mao', 'pedra_pulso', 'pedra_braco'),
)
eixo = lambda p: [round(float(p[0]), 5), round(float(p[2]), 5), round(float(-p[1]), 5)]
with open(os.path.join(SAIDA, 'luva.json'), 'w') as arq:
    # Blender (z para cima) -> site (y para cima)
    json.dump({'punho': eixo(PUNHO), 'dedos': {n: [eixo(p) for p in js] for n, js in DEDOS.items()}, 'raios': RAIOS, 'corte': {n: (list(v) if v else None) for n, v in CORTE.items()}}, arq)
print('pronto', flush=True)
