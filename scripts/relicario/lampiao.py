"""
O lampião das almas: gaiola hexagonal de ferro com seis chapas vazadas, espinhos, volutas e um gancho.

    blender -b --factory-startup -P scripts/relicario/lampiao.py -- <pasta de saída> [--rapido] [--ver]

A chapa 0 é a portinhola: tem o pivô na dobradiça. As outras cinco são cópias dela (mesma pintura).
O recorte das chapas também sai como imagem (`folha_luz`): é com ele que o site joga a luz na mesa.
"""
import json
import math
import os
import sys

import bpy
import numpy as np
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import assar  # noqa: E402
import campo as c  # noqa: E402
from oficina import *  # noqa: E402, F403

T30 = math.tan(math.pi / 6)
Z0, Z1 = -0.64, 0.46  # pé e topo das chapas
A0, A1 = 0.43, 0.50  # apótema no pé e no topo
FRENTE = [math.radians(-90 + 60 * k) for k in range(6)]
QUINA = [f + math.radians(30) for f in FRENTE]


def apotema(z):
    return A0 + (A1 - A0) * (z - Z0) / (Z1 - Z0)


FERRO_VELHO = ((0.105, 0.098, 0.092), (0.026, 0.025, 0.026))
MAT |= {
    'ferro': mat_metal('ferro', *FERRO_VELHO, zinabre=(0.045, 0.075, 0.066), escala=1.2),
    'chapa': mat_metal('chapa', (0.115, 0.078, 0.062), (0.030, 0.021, 0.019), zinabre=(0.035, 0.062, 0.055), escala=1.6),
    'elo': mat_metal('elo', (0.13, 0.118, 0.105), (0.03, 0.028, 0.027), escala=1.5),
    'vidro': Nos('vidro').fecha((0.05, 0.6, 0.62), 0.3, 0.0),
}


# ---------------------------------------------------------------- a chapa
def fecha_curva(f, n):
    return [f(2 * math.pi * i / n) for i in range(n)]


def lua(cx, cy, r, vira):
    """o olho redondo, com a dentada que o fantasma da arte tem"""

    def p(t):
        d = math.atan2(math.sin(t - vira), math.cos(t - vira))
        q = r * (1 - 0.42 * math.exp(-((d / 0.30) ** 2)))
        return (cx + q * math.cos(t), cy + q * math.sin(t))

    return fecha_curva(p, 40)


def mariposa(cx, cy, s, gira, torta=0.0):
    """alma de quatro pontas, duas maiores"""

    def p(t):
        q = 0.42 + 0.58 * abs(math.cos(t * 2 + 0.5 * math.sin(t))) ** 1.7
        q *= 1.0 + 0.32 * math.cos(t - 0.4) + torta * math.sin(3 * t)
        x, y = s * q * math.cos(t) * 1.38, s * q * math.sin(t) * 1.02
        return (cx + x * math.cos(gira) - y * math.sin(gira), cy + x * math.sin(gira) + y * math.cos(gira))

    return fecha_curva(p, 44)


def chama(cx, cy, larg, alto, tomba):
    """folha pontuda, em pé, que nasce do pé da chapa"""
    pts = []
    for i in range(15):
        t = i / 14
        pts.append((larg * math.sin(math.pi * t**0.72) ** 1.15, t))
    lado = [(x, t) for x, t in pts] + [(-x * 0.8, t) for x, t in reversed(pts[1:-1])]
    return [(cx + x + tomba * alto * t * t, cy + alto * t) for x, t in lado]


def boca(cx, cy, r):
    return fecha_curva(lambda t: (cx + r * math.cos(t), cy + r * 1.12 * math.sin(t)), 36)


FUROS = [
    lua(-0.112, 0.305, 0.082, math.radians(-25)),
    lua(0.112, 0.300, 0.082, math.radians(-65)),
    mariposa(-0.150, 0.130, 0.066, 0.5, 0.10),
    mariposa(0.150, 0.118, 0.066, 2.4, -0.10),
    mariposa(0.0, 0.185, 0.040, 1.57),
    boca(0.0, 0.010, 0.066),
    mariposa(-0.148, -0.070, 0.060, 1.9, 0.12),
    mariposa(0.146, -0.085, 0.062, 1.1, -0.12),
    mariposa(-0.010, -0.170, 0.056, 0.2, 0.10),
    chama(-0.165, -0.430, 0.026, 0.235, 0.22),
    chama(-0.095, -0.455, 0.032, 0.180, -0.12),
    chama(-0.022, -0.460, 0.028, 0.215, 0.15),
    chama(0.052, -0.455, 0.030, 0.170, 0.10),
    chama(0.122, -0.440, 0.028, 0.245, -0.18),
    chama(0.180, -0.430, 0.017, 0.140, 0.10),
]
MEIO_Z = -0.09  # o y = 0 da chapa cai nesta altura
ALTO_CHAPA = (Z1 - Z0) / math.cos(math.atan((A1 - A0) / (Z1 - Z0)))


def largura(y):
    """meia largura da chapa na altura y (dela)"""
    return apotema(MEIO_Z + y) * T30


def contorno():
    y0, y1 = Z0 - MEIO_Z + 0.008, Z1 - MEIO_Z - 0.004
    return [(-largura(y0) + 0.014, y0), (largura(y0) - 0.014, y0), (largura(y1) - 0.014, y1), (-largura(y1) + 0.014, y1)]


def recorte():
    """a máscara da luz: branco no furo. u de -0.3 a 0.3, v de -0.58 a 0.58"""
    w, h = 384, 768
    X, Y = np.meshgrid(((np.arange(w) + 0.5) / w - 0.5) * 0.6, ((np.arange(h) + 0.5) / h - 0.5) * 1.16)
    tudo = np.zeros((h, w), bool)
    for furo in FUROS:
        q = np.array(furo)
        d = np.zeros((h, w), bool)
        for (x0, y0), (x1, y1) in zip(q, np.roll(q, -1, 0)):
            cruza = (y0 > Y) != (y1 > Y)
            with np.errstate(divide='ignore', invalid='ignore'):
                d ^= cruza & (X < (x1 - x0) * (Y - y0) / (y1 - y0) + x0)
        tudo |= d
    grava_png('folha_luz', c.rgba(tudo.astype(np.float32)))


def matriz(k, y=0.0, fora=0.0):
    """do plano da chapa (x, y, z para fora) para a face k do lampião"""
    f = FRENTE[k]
    d = Vector((math.cos(f), math.sin(f), 0))
    tomba = (A1 - A0) / (Z1 - Z0)
    sobe = (Vector((0, 0, 1)) + d * tomba).normalized()

    lado = Vector((-math.sin(f), math.cos(f), 0))
    normal = lado.cross(sobe).normalized()
    m = Matrix((lado, sobe, normal)).transposed().to_4x4()
    m.translation = d * (apotema(MEIO_Z) + fora) + Vector((0, 0, MEIO_Z))
    return m


def folha():
    cu = bpy.data.curves.new('folha', 'CURVE')
    cu.dimensions, cu.fill_mode = '2D', 'BOTH'
    cu.extrude, cu.bevel_depth, cu.bevel_resolution = 0.008, 0.003, 0
    for pts in [contorno(), *FUROS]:
        s = cu.splines.new('POLY')
        s.points.add(len(pts) - 1)
        for q, (x, y) in zip(s.points, pts):
            q.co = (x, y, 0, 1)
        s.use_cyclic_u = True
    ob = bpy.data.objects.new('folha', cu)
    cena.collection.objects.link(ob)
    bpy.context.view_layer.update()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(ob)
    m = Malha()
    m.poe([v.co.copy() for v in me.vertices], [tuple(p.vertices) for p in me.polygons], 'chapa')
    # a boca: aro grosso e duas sobrancelhas de ferro que correm até a borda
    aro = [(0.079 * math.cos(t), 0.010 + 0.088 * math.sin(t), 0.012) for t in (2 * math.pi * i / 40 for i in range(41))]
    m.tubo(aro, [0.0125] * len(aro), 'chapa', 8)
    aro2 = [(0.103 * math.cos(t), 0.010 + 0.113 * math.sin(t), 0.008) for t in (2 * math.pi * i / 40 for i in range(41))]
    m.tubo(aro2, [0.007] * len(aro2), 'chapa', 6)
    for s in (-1, 1):
        cam = []
        for i in range(22):
            t = i / 21
            x = s * (0.02 + 0.225 * t)
            cam.append((x, 0.128 - 0.115 * t**1.9 + 0.012 * math.sin(t * math.pi), 0.010))
        m.tubo(cam, [0.0105 * (1 - 0.55 * i / 21) for i in range(22)], 'chapa', 7)
    # moldura da folha
    cc = contorno()
    for a, b in zip(cc, cc[1:] + cc[:1]):
        m.barra((*a, 0.006), (*b, 0.006), 0.020, 0.012, 'chapa', ponta=0.3)
    return m


# ---------------------------------------------------------------- o corpo
def hexagono(r_ap, z, vira=0.0):
    return [Vector((r_ap / math.cos(math.pi / 6) * math.cos(q + vira), r_ap / math.cos(math.pi / 6) * math.sin(q + vira), z)) for q in QUINA]


def loft(m, perfil, mat, tampa=False):
    """perfil [(apótema, z)] em volta do hexágono, de baixo para cima, por fora"""
    aneis = [hexagono(a, z) for a, z in perfil]
    vs = [v for a in aneis for v in a]
    fs = [(i * 6 + k, i * 6 + (k + 1) % 6, (i + 1) * 6 + (k + 1) % 6, (i + 1) * 6 + k) for i in range(len(aneis) - 1) for k in range(6)]
    if tampa:
        fs += [tuple(range(5, -1, -1)), tuple((len(aneis) - 1) * 6 + k for k in range(6))]
    m.poe(vs, fs, mat)


def corpo():
    m = Malha()
    # montantes nas seis quinas
    for q in QUINA:
        d = Vector((math.cos(q), math.sin(q), 0))
        a = d * (apotema(Z0) / math.cos(math.pi / 6)) + Vector((0, 0, Z0 - 0.02))
        b = d * (apotema(Z1) / math.cos(math.pi / 6)) + Vector((0, 0, Z1 + 0.02))
        m.tubo([a, b], [0.024, 0.024], 'ferro', 8)
        for t in (0.02, 0.5, 0.98):
            p = a.lerp(b, t)
            m.tubo([p - Vector((0, 0, 0.020)), p - Vector((0, 0, 0.012)), p + Vector((0, 0, 0.012)), p + Vector((0, 0, 0.020))], [0.027, 0.034, 0.034, 0.027], 'ferro', 10)
    # cornija
    loft(m, [(0.440, 0.452), (0.520, 0.452), (0.535, 0.470), (0.535, 0.492), (0.512, 0.506), (0.522, 0.530), (0.556, 0.548), (0.572, 0.560), (0.572, 0.590), (0.548, 0.606), (0.530, 0.612)], 'ferro')
    # cúpula de gomos
    dom = [(0.530 * math.cos(t) ** 0.8 + 0.0 if t < 1.5 else 0.0, 0.612 + 0.235 * math.sin(t)) for t in (math.radians(a) for a in (0, 14, 28, 42, 55, 66))]
    loft(m, dom, 'ferro')
    for q in QUINA:
        cam = [Vector((r / math.cos(math.pi / 6) * math.cos(q), r / math.cos(math.pi / 6) * math.sin(q), z + 0.004)) for r, z in dom]
        m.tubo(cam, [0.016] * len(cam), 'ferro', 7)
    # um arco em relevo por gomo
    for f in FRENTE:
        d, l = Vector((math.cos(f), math.sin(f), 0)), Vector((-math.sin(f), math.cos(f), 0))
        cam = []
        for i in range(17):
            t = math.pi * i / 16
            alt = 0.052 + 0.135 * math.sin(t)
            ang = math.asin(min(0.99, alt / 0.235))
            cam.append(d * (0.530 * math.cos(ang) ** 0.8 + 0.004) + l * (0.185 * math.cos(t) * (1 - 0.25 * math.sin(t))) + Vector((0, 0, 0.612 + alt)))
        m.tubo(cam, [0.0085] * 17, 'ferro', 6)
    # tampo e o soco do gancho
    topo = dom[-1][1]
    loft(m, [(dom[-1][0] + 0.012, topo - 0.012), (dom[-1][0] + 0.030, topo), (dom[-1][0] + 0.030, topo + 0.026), (dom[-1][0] - 0.01, topo + 0.040), (0.155, topo + 0.052), (0.150, topo + 0.085), (0.175, topo + 0.095), (0.175, topo + 0.115), (0.10, topo + 0.13)], 'ferro', tampa=True)
    z = topo + 0.12
    # o gancho: sobe torto e fecha em volta do elo
    cam = [(0.0, z), (0.004, z + 0.06), (-0.02, z + 0.12), (-0.075, z + 0.175), (-0.092, z + 0.245), (-0.05, z + 0.312), (0.022, z + 0.325), (0.082, z + 0.285), (0.092, z + 0.215), (0.058, z + 0.175)]
    pts = [Vector((x, 0, y)) for x, y in suave2(cam, 6)]
    m.tubo(pts, [0.034 * (1 - 0.55 * i / (len(pts) - 1)) for i in range(len(pts))], 'ferro', 12)
    m.torno([(0.0, z - 0.004), (0.085, z - 0.004), (0.085, z + 0.012), (0.062, z + 0.030), (0.042, z + 0.040), (0.0, z + 0.040)], 'ferro', 24, fecha=False)
    # o outro lado da alça, quebrado
    toco = [Vector((-0.115, 0.03, z - 0.01)), Vector((-0.135, 0.03, z + 0.05)), Vector((-0.128, 0.034, z + 0.105)), Vector((-0.112, 0.036, z + 0.135))]
    m.tubo(toco, [0.030, 0.026, 0.028, 0.022], 'ferro', 9)
    global GANCHO
    GANCHO = z + 0.29
    # espinhos nas quinas: nascem na cornija, abrem e apontam para cima
    for i, q in enumerate(QUINA):
        d, l = Vector((math.cos(q), math.sin(q), 0)), Vector((-math.sin(q), math.cos(q), 0))
        cam = [(0.560, 0.30, 0.004), (0.606, 0.40, 0.022), (0.640, 0.50, 0.040), (0.650, 0.60, 0.050), (0.662, 0.70, 0.045), (0.690, 0.82, 0.034), (0.728, 0.94, 0.021), (0.775, 1.07 + 0.05 * ((i * 7) % 3 - 1), 0.002)]
        p = suave2([(r, zz) for r, zz, _ in cam], 4)
        esp = np.interp(np.linspace(0, 1, len(p)), np.linspace(0, 1, len(cam)), [w for _, _, w in cam])
        vs, fs = [], []
        for (r, zz), w in zip(p, esp):
            meio = d * r + Vector((0, 0, zz))
            vs += [meio + d * w * 1.0, meio + l * w * 0.62, meio - d * w * 0.75, meio - l * w * 0.62]
        n = len(p)
        fs = [(a * 4 + b, a * 4 + (b + 1) % 4, (a + 1) * 4 + (b + 1) % 4, (a + 1) * 4 + b) for a in range(n - 1) for b in range(4)]
        fs += [(3, 2, 1, 0), tuple((n - 1) * 4 + b for b in range(4))]
        m.poe(vs, fs, 'ferro')
        # a farpa que morde a cornija
        a = d * 0.655 + Vector((0, 0, 0.55))
        m.tubo([a, a + d * 0.045 - Vector((0, 0, 0.035)), a + d * 0.055 - Vector((0, 0, 0.095))], [0.024, 0.015, 0.002], 'ferro', 6)
    # a bandeja: seis proas que levantam na ponta
    loft(m, [(0.30, -0.735), (0.455, -0.728), (0.490, -0.700), (0.490, -0.672), (0.468, -0.655), (0.30, -0.650)], 'ferro', tampa=True)
    for q in QUINA:
        d, l = Vector((math.cos(q), math.sin(q), 0)), Vector((-math.sin(q), math.cos(q), 0))
        vs, n = [], 12
        for i in range(n + 1):
            t = i / n
            r = 0.46 + 0.40 * t
            zz = -0.700 + 0.030 * t + 0.165 * t**2.6
            w = 0.205 * (1 - t) ** 0.8 + 0.003
            e = 0.030 * (1 - t) + 0.004
            c0 = d * r + Vector((0, 0, zz))
            vs += [c0 - l * w + Vector((0, 0, 0.040 * (1 - t))), c0 + Vector((0, 0, -0.012)), c0 + l * w + Vector((0, 0, 0.040 * (1 - t))), c0 - Vector((0, 0, e + 0.012))]
        fs = [(a * 4 + b, a * 4 + (b + 1) % 4, (a + 1) * 4 + (b + 1) % 4, (a + 1) * 4 + b) for a in range(n) for b in range(4)]
        fs += [(3, 2, 1, 0), tuple(n * 4 + b for b in range(4))]
        m.poe(vs, fs, 'ferro')
    # embaixo: seis volutas em volta da haste
    for f in FRENTE:
        d = Vector((math.cos(f), math.sin(f), 0))
        cam = []
        for i in range(46):
            t = i / 45
            ang = -math.pi * 0.5 + t * math.pi * 3.5
            r = 0.108 * (1 - t) ** 0.85 + 0.014
            cam.append(d * (0.232 + r * math.cos(ang)) + Vector((0, 0, -0.870 - r * math.sin(ang))))
        cam = [d * 0.37 + Vector((0, 0, -0.735)), d * 0.325 + Vector((0, 0, -0.752))] + cam
        m.tubo(cam, [0.022] * 2 + [0.023 - 0.012 * i / 45 for i in range(46)], 'ferro', 9)
        m.bola(cam[-1], 0.020, 'ferro', 10, 6)
        # espinho da voluta
        a = d * 0.335 + Vector((0, 0, -0.905))
        m.tubo([a, a + d * 0.05 - Vector((0, 0, 0.012)), a + d * 0.075 + Vector((0, 0, 0.028))], [0.018, 0.012, 0.002], 'ferro', 6)
    m.torno([(0.0, -1.46), (0.012, -1.40), (0.026, -1.33), (0.018, -1.28), (0.050, -1.25), (0.062, -1.225), (0.050, -1.20), (0.026, -1.18), (0.034, -1.11), (0.052, -1.05), (0.078, -1.01), (0.060, -0.98), (0.046, -0.95), (0.060, -0.86), (0.10, -0.78), (0.16, -0.735), (0.0, -0.735)], 'ferro', 28, fecha=False)
    for i in range(3):
        a = math.radians(30 + 120 * i)
        d = Vector((math.cos(a), math.sin(a), 0))
        p = Vector((0, 0, -1.225))
        m.tubo([p + d * 0.045, p + d * 0.105 + Vector((0, 0, 0.02)), p + d * 0.115 + Vector((0, 0, 0.085))], [0.022, 0.015, 0.002], 'ferro', 7)
    pecas['corpo'] = m.objeto('corpo', (0, 0, 0), 0.0035, 30)


def suave2(pts, passos):
    p = np.array(pts, float)
    p = np.concatenate([[2 * p[0] - p[1]], p, [2 * p[-1] - p[-2]]])
    s = []
    for a in range(1, len(p) - 2):
        for t in np.arange(passos) / passos:
            s.append(0.5 * (2 * p[a] + (p[a + 1] - p[a - 1]) * t + (2 * p[a - 1] - 5 * p[a] + 4 * p[a + 1] - p[a + 2]) * t**2 + (3 * p[a] - p[a - 1] - 3 * p[a + 1] + p[a + 2]) * t**3))
    return [tuple(x) for x in s] + [tuple(p[-2])]


GANCHO = 0.0
corpo()
recorte()
base = folha()
plano = list(base.v)
# a dobradiça: o canto esquerdo de quem olha, inclinado como o montante
esquerda = [Vector((-largura(y) + 0.014, y, 0)) for y in (Z0 - MEIO_Z, Z1 - MEIO_Z)]
for k in range(6):
    mt = matriz(k)
    base.v = [tuple(mt @ Vector(v)) for v in plano]
    p0, p1 = mt @ esquerda[0], mt @ esquerda[1]
    ob = base.objeto(f'folha_{k}', tuple((p0 + p1) / 2), 0, 18)
    pecas[ob.name] = ob
    if k == 0:
        EIXO = (p1 - p0).normalized()

# o vidro por dentro: seis faces lisas, o site desenha as almas nele
v = Malha()
for k in range(6):
    mt = matriz(k, fora=-0.030)
    y0, y1 = Z0 - MEIO_Z + 0.01, Z1 - MEIO_Z - 0.01
    e = 0.030 * T30
    v.poe([mt @ Vector(q) for q in ((-largura(y0) + e, y0, 0), (largura(y0) - e, y0, 0), (largura(y1) - e, y1, 0), (-largura(y1) + e, y1, 0))], [(0, 1, 2, 3)], 'vidro')
pecas['vidro'] = v.objeto('vidro', (0, 0, 0), 0)

# a corrente: elos que se cruzam, do gancho até sumir em cima
elos = Malha()
passo = 0.150
for i in range(15):
    zc = GANCHO + 0.082 + i * passo
    cam = []
    for j in range(25):
        t = 2 * math.pi * j / 24
        x, y = 0.052 * math.cos(t), 0.052 * math.sin(t) + (0.048 if math.sin(t) > 0 else -0.048)
        cam.append(Vector((x, 0, zc + y)) if i % 2 else Vector((0, x, zc + y)))
    elos.tubo(cam, [0.0145] * 25, 'elo', 8)
pecas['corrente'] = elos.objeto('corrente', (0, 0, 0), 0)
print('triângulos', {n: sum(len(p.vertices) - 2 for p in o.data.polygons) for n, o in pecas.items()}, flush=True)

if VER:
    b = bpy.data.lights.new('dentro', 'POINT')
    b.energy, b.color, b.shadow_soft_size = 14, (0.2, 0.95, 1.0), 0.12
    lo = bpy.data.objects.new('dentro', b)
    cena.collection.objects.link(lo)
    pecas['vidro'].hide_render = True

    def arruma(nome):
        o = pecas['folha_0']
        o.rotation_mode, o.rotation_axis_angle = 'AXIS_ANGLE', (-1.9 if nome == 'aberto' else 0.0, *EIXO)

    previa({'inteiro': ((1.2, -8.2, 1.6), (0, 0, -0.1), 78), 'perto': ((0.35, -4.2, 0.35), (0, 0, -0.05), 85), 'aberto': ((0.9, -6.0, 0.7), (0, 0, -0.1), 78), 'cima': ((1.6, -4.2, 3.0), (0, 0, 0.6), 80)}, arruma)

assar.tudo(
    SAIDA,
    'lampiao',
    cena,
    pecas,
    MAT,
    RAPIDO,
    lados={'corpo': (2048, 2048), 'folha': (1024, 1024)},
    destino=lambda n: 'folha' if n == 'chapa' else 'corpo',
    abre=[([pecas['corpo'], pecas['corrente']], 0.002), ([pecas['folha_0']], 0.003)],
    gemeas={'folha_0': [f'folha_{k}' for k in range(1, 6)]},
    peso={'corrente': 0.6},
    sem=('vidro',),
)
with open(os.path.join(SAIDA, 'lampiao.json'), 'w') as arq:
    # Blender (z para cima) -> site (y para cima)
    json.dump({'eixo': [round(EIXO.x, 5), round(EIXO.z, 5), round(-EIXO.y, 5)], 'gancho': round(GANCHO, 4), 'z0': Z0, 'z1': Z1, 'a0': A0, 'a1': A1, 'meio': MEIO_Z}, arq)
print('pronto', flush=True)
