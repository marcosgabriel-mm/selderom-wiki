"""
O sinete da rainha: anel de prata, face hexagonal com uma serpente sobre raios, e a carta em que ele se crava.

    blender -b --factory-startup -P scripts/relicario/sinete.py -- <pasta de saída> [--rapido] [--ver]

O anel tem o dedo em Y e a face em +Z. A serpente é um mapa de altura traçado por cima da foto da mesa
(`Imagens/Mesa/Sinete da autoridade da rainha…`); o mesmo mapa vai para o site e é ele que marca a cera.
"""
import json
import math
import os
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Vector, noise

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import assar  # noqa: E402
import campo as c  # noqa: E402
from oficina import *  # noqa: E402, F403

APOTEMA = 0.46  # do centro ao lado do hexágono (os lados retos ficam à esquerda e à direita)
RAIO = APOTEMA / math.cos(math.pi / 6)
BORDA = 0.062
FUNDURA = 0.125
FACE = 0.98  # altura da face; o centro do dedo é o zero
R_DEDO = 0.66
MEIA = 0.56  # meia largura do quadrado que o mapa cobre
N = 512 if RAPIDO or VER else 1024

# ---------------------------------------------------------------- a serpente
#: (x, y) em pixels da foto ampliada, meia largura do corpo, altura do meio do corpo
CORPO = [
    (535, 108, 13, 0.075), (548, 150, 40, 0.078), (562, 205, 62, 0.080), (578, 262, 52, 0.078), (592, 310, 42, 0.074),
    (520, 352, 44, 0.070), (418, 405, 48, 0.066), (408, 490, 50, 0.068), (500, 545, 50, 0.074), (610, 510, 50, 0.078),
    (690, 425, 50, 0.076), (790, 365, 49, 0.068), (885, 410, 48, 0.054), (880, 500, 47, 0.040), (790, 560, 46, 0.030),
    (640, 585, 46, 0.026), (450, 580, 47, 0.032), (270, 620, 50, 0.046), (178, 720, 53, 0.058), (240, 820, 54, 0.066),
    (390, 790, 53, 0.072), (520, 690, 50, 0.076), (625, 645, 47, 0.078), (690, 725, 45, 0.076), (625, 825, 44, 0.070),
    (500, 890, 47, 0.064), (425, 970, 48, 0.058), (470, 1045, 44, 0.050), (550, 1010, 34, 0.042), (610, 945, 25, 0.036), (700, 905, 15, 0.030), (742, 902, 6, 0.024),
]
#: voltas que passam por trás
TRAS = [
    [(450, 340, 34, 0.030), (340, 345, 38, 0.034), (272, 420, 40, 0.034), (320, 500, 38, 0.028), (430, 520, 36, 0.022)],
    [(690, 590, 36, 0.024), (800, 610, 41, 0.036), (872, 690, 42, 0.036), (800, 750, 40, 0.030), (700, 765, 36, 0.022)],
    [(700, 800, 26, 0.026), (745, 850, 26, 0.026), (690, 905, 22, 0.022)],
]
PX = (APOTEMA - BORDA) / 470


def suave(pts, passos=60):
    """curva que passa por todos os pontos"""
    p = np.array(pts, float)
    p = np.concatenate([[2 * p[0] - p[1]], p, [2 * p[-1] - p[-2]]])
    s = []
    for a in range(1, len(p) - 2):
        t = np.arange(passos)[:, None] / passos
        s.append(0.5 * (2 * p[a] + (p[a + 1] - p[a - 1]) * t + (2 * p[a - 1] - 5 * p[a] + 4 * p[a + 1] - p[a + 2]) * t**2 + (3 * p[a] - p[a - 1] - 3 * p[a + 1] + p[a + 2]) * t**3))
    return np.concatenate(s)


def face():
    """altura do fundo da face, de 0 (raio) a ~0.12 (dorso), e por onde a serpente anda"""
    eixo = ((np.arange(N) + 0.5) / N * 2 - 1) * MEIA
    X, Y = np.meshgrid(eixo, eixo)
    alt = np.zeros((N, N), np.float32)
    anda, lado, tem = np.zeros_like(alt), np.zeros_like(alt), np.zeros_like(alt)
    ang, r = np.arctan2(Y, X), np.hypot(X, Y)
    # raios: sulcos finos que saem do meio, com a largura da foto
    k = 78
    dente = np.abs(((ang / (2 * math.pi) * k + 0.13 * np.sin(ang * 5)) % 1.0) - 0.5) * 2
    alt += 0.024 * c.passo(0.25, 0.75, dente) * c.passo(0.05, 0.16, r)
    total = 0.0
    for nome, pts in [('tras', q) for q in TRAS] + [('corpo', CORPO)]:
        q = suave(pts)
        x, y, meia, z = (q[:, 0] - 533) * PX, (640 - q[:, 1]) * PX, q[:, 2] * PX, q[:, 3]
        comp = np.concatenate([[0], np.cumsum(np.hypot(np.diff(x), np.diff(y)))])
        dx, dy = np.gradient(x), np.gradient(y)
        nn = np.hypot(dx, dy)
        for i in range(len(q)):
            m = meia[i]
            a0, a1 = [int(np.clip((v / MEIA + 1) / 2 * N, 0, N)) for v in (x[i] - m, x[i] + m)]
            b0, b1 = [int(np.clip((v / MEIA + 1) / 2 * N, 0, N)) for v in (y[i] - m, y[i] + m)]
            sx, sy = X[b0 : b1 + 1, a0 : a1 + 1] - x[i], Y[b0 : b1 + 1, a0 : a1 + 1] - y[i]
            d2 = (sx**2 + sy**2) / m**2
            h = np.where(d2 < 1, z[i] + m * 0.62 * np.sqrt(np.maximum(0, 1 - d2)) - m * 0.35, 0)
            alvo = alt[b0 : b1 + 1, a0 : a1 + 1]
            ganha = h > alvo
            alvo[ganha] = h[ganha]
            anda[b0 : b1 + 1, a0 : a1 + 1][ganha] = comp[i]
            lado[b0 : b1 + 1, a0 : a1 + 1][ganha] = ((sx * -dy[i] + sy * dx[i]) / nn[i] / m)[ganha]
            tem[b0 : b1 + 1, a0 : a1 + 1][ganha] = 1.0 if nome == 'corpo' else 0.55
        if nome == 'corpo':
            total = comp[-1]
    # escamas em losango no dorso e anéis na barriga
    u, v = anda * 92, np.arcsin(np.clip(lado, -1, 1)) * 5.4
    losango = np.abs(np.sin((u + v) / 2)) * np.abs(np.sin((u - v) / 2))
    anel = np.abs(np.sin(anda * 70))
    escama = np.where(lado > 0.42, anel**0.6, losango**0.5)
    cabeca = c.passo(0.13, 0.09, anda) * (tem == 1)
    alt += np.where(tem > 0, (escama - 0.6) * 0.0075 * (1 - cabeca), 0)
    # olhos e a prega da boca
    for ox, oy, rr, hh in ((532, 208, 11, 0.011), (596, 212, 11, 0.011)):
        d = np.hypot(X - (ox - 533) * PX, Y - (640 - oy) * PX) / (rr * PX)
        alt += hh * c.passo(1.0, 0.4, d) - 0.006 * np.exp(-(((d - 1.4) / 0.35) ** 2))
    meio = np.exp(-(((X - (545 - 533) * PX) / (5 * PX)) ** 2)) * c.passo((640 - 175) * PX, (640 - 130) * PX, Y)
    alt -= 0.006 * meio
    return X, Y, alt, np.where(tem == 1, anda / total, 0), tem


X, Y, ALT, ANDA, TEM = face()
# distância ao hexágono: negativa dentro
HEX = np.maximum(np.abs(X), np.abs(X) * 0.5 + np.abs(Y) * math.cos(math.pi / 6)) - APOTEMA
dentro = HEX < -BORDA
#: 1 no plano da borda (o que mais afunda na cera), 0 no fundo da face; fora do anel fica 0
PERFIL = np.where(HEX < 0, np.where(dentro, np.clip(ALT / FUNDURA, 0, 0.98), 1.0), 0.0)
beira = c.passo(-BORDA - 0.012, -BORDA + 0.004, HEX) * (HEX < 0)
PERFIL = np.maximum(PERFIL, beira)
grava_png('face_altura', c.rgba(PERFIL, ANDA, np.where(dentro, TEM, 0)))
IM_FACE = imagem('face', c.rgba(ALT / FUNDURA, np.where(dentro, TEM, 0), ANDA))


def mat_prata(nome, fundo=False):
    """prata usada: fresta quase preta, plano riscado, quina polida"""
    n = Nos(nome)
    pos = n.onde()
    m = n.ruido(pos, 5, 7, 0.65, 0.5)
    f = n.ruido(pos, 70, 5, 0.7)
    risco = n.ruido(n.no('Mapping', {'Vector': pos, 'Scale': (70, 7, 50), 'Rotation': (0.3, 0.5, 0.9)}).outputs[0], 1.0, 3, 0.6)
    # riscos fundos, cruzados, como os da foto
    fundos = 0.0
    for giro, sorte in (((0.2, 0.9, 0.35), 3.0), ((1.1, 0.2, 1.4), 9.0), ((0.5, 1.7, 2.3), 17.0)):
        q = n.no('Mapping', {'Vector': pos, 'Rotation': giro, 'Location': (sorte, sorte, 0), 'Scale': (1.6, 11.0, 1.6)}).outputs[0]
        v = n.no('TexVoronoi', {'Vector': q, 'Scale': 1.7}, feature='DISTANCE_TO_EDGE').outputs['Distance']
        fundos = n.conta('ADD', fundos, n.conta('MULTIPLY', n.faixa(v, 0.009, 0.0), n.faixa(n.ruido(pos, 3.2 + sorte, 3), 0.52, 0.62)), True)
    quina = aresta(n, 0.013)
    ao = fresta(n, 0.09 if fundo else 0.12)
    sujo = n.faixa(ao, 0.96, 0.35)
    claro, escuro = (0.78, 0.765, 0.73), (0.36, 0.345, 0.32)
    cor = n.mistura(n.faixa(m, 0.32, 0.7), escuro, claro)
    cor = n.mistura(n.conta('MULTIPLY', n.faixa(f, 0.52, 0.72), 0.35), cor, (0.20, 0.185, 0.165))
    alt = n.conta('ADD', n.conta('MULTIPLY', f, 0.25), n.conta('MULTIPLY', risco, 0.35))
    rug = n.faixa(m, 0.3, 0.7, 0.42, 0.22)
    if fundo:
        t = n.no('TexImage', {'Vector': n.no('UVMap', uv_map='UVMap').outputs[0]}, image=IM_FACE, interpolation='Cubic')
        s = n.no('SeparateColor', {0: t.outputs[0]})
        # a serpente brilha, os raios ficam no preto da pátina
        dorso = n.faixa(s.outputs[0], 0.30, 0.72)
        patina = n.conta('SUBTRACT', 1.0, n.conta('MULTIPLY', dorso, s.outputs[1]), True)
        cor = n.mistura(n.conta('MULTIPLY', patina, 0.90), cor, (0.035, 0.033, 0.031))
        fio = n.conta('MULTIPLY', n.faixa(s.outputs[0], 0.15, 0.20), n.conta('SUBTRACT', 1.0, s.outputs[1], True))
        cor = n.mistura(n.conta('MULTIPLY', fio, 0.35), cor, (0.42, 0.40, 0.37))
        rug = n.conta('ADD', rug, n.conta('MULTIPLY', patina, 0.18), True)
        alt = n.conta('ADD', n.conta('MULTIPLY', alt, 0.12), n.conta('MULTIPLY', s.outputs[0], 14.0))
    else:
        cor = n.mistura(n.conta('MULTIPLY', fundos, 0.85), cor, (0.05, 0.047, 0.043))
        alt = n.conta('SUBTRACT', alt, n.conta('MULTIPLY', fundos, 0.9))
        rug = n.conta('ADD', rug, n.conta('MULTIPLY', fundos, 0.3), True)
    cor = n.mistura(n.conta('MULTIPLY', sujo, 0.9), cor, (0.018, 0.017, 0.016))
    cor = n.mistura(n.conta('MULTIPLY', quina, 0.75), cor, (0.92, 0.905, 0.87))
    rug = n.conta('SUBTRACT', n.conta('ADD', rug, n.conta('MULTIPLY', sujo, 0.3), True), n.conta('MULTIPLY', quina, 0.1), True)
    metal = n.conta('SUBTRACT', 1.0, n.conta('MULTIPLY', sujo, 0.5), True)
    return n.fecha(cor, rug, metal, alt, 0.0035)


def mat_papel():
    n = Nos('papel')
    pos = n.onde(True)
    g = n.ruido(pos, 1.3, 6, 0.6, 0.6)
    m = n.ruido(pos, 7, 7, 0.65)
    fibra = n.ruido(n.no('Mapping', {'Vector': pos, 'Scale': (8, 60, 8), 'Rotation': (0, 0, 0.5)}).outputs[0], 1.0, 5, 0.7)
    fibra2 = n.ruido(n.no('Mapping', {'Vector': pos, 'Scale': (70, 9, 8), 'Rotation': (0, 0, 0.2)}).outputs[0], 1.0, 5, 0.7)
    ao = fresta(n, 0.16)
    quina = aresta(n, 0.02)
    cor = n.mistura(n.faixa(g, 0.3, 0.7), (0.235, 0.165, 0.094), (0.375, 0.285, 0.178))
    cor = n.mistura(n.conta('MULTIPLY', n.faixa(m, 0.5, 0.72), 0.55), cor, (0.15, 0.092, 0.046))
    cor = n.mistura(n.conta('MULTIPLY', n.faixa(fibra, 0.55, 0.75), 0.3), cor, (0.45, 0.36, 0.24))
    cor = n.mistura(n.conta('MULTIPLY', n.faixa(ao, 0.98, 0.35), 0.85), cor, (0.075, 0.042, 0.02))
    cor = n.mistura(n.conta('MULTIPLY', quina, 0.45), cor, (0.50, 0.41, 0.28))
    alt = n.conta('ADD', n.conta('MULTIPLY', m, 0.7), n.conta('ADD', n.conta('MULTIPLY', fibra, 0.3), n.conta('MULTIPLY', fibra2, 0.3)))
    return n.fecha(cor, n.faixa(m, 0.3, 0.7, 0.72, 0.9), 0.0, alt, 0.006)


MAT |= {'prata': mat_prata('prata'), 'face': mat_prata('face', True), 'papel': mat_papel()}


# ---------------------------------------------------------------- o anel
def anel():
    m = Malha()
    f0 = math.atan2(APOTEMA, FACE)
    # ângulos de um lado: dentro da face pelo x, depois até embaixo
    angs = [math.atan2(APOTEMA * i / 7, FACE) for i in range(8)] + [f0 + (math.pi - f0) * (i / 44) ** 1.0 for i in range(1, 45)]
    todos = [-a for a in reversed(angs[1:-1])] + angs

    def corte(f):
        a = abs(f)
        if a <= f0 + 1e-6:
            x = FACE * math.tan(a)
            topo, meia = FACE / math.cos(a), RAIO - x * math.tan(math.pi / 6)
            k = x / APOTEMA
            lado, desce = meia + 0.012 + 0.030 * k, 0.17 - 0.03 * k
        else:
            s = (a - f0) / (math.pi - f0)
            topo = 0.775 + (FACE / math.cos(f0) - 0.775) * (1 - c.passo(0.0, 0.72, np.array(s)).item()) ** 1.15
            meia = 0.150 + (RAIO / 2 - 0.150) * (1 - c.passo(0.05, 0.95, np.array(s)).item())
            lado, desce = meia + 0.042 - 0.012 * s, 0.14 * (1 - s) ** 1.3 + 0.035
        return [(R_DEDO, -lado * 0.93), (max(R_DEDO + 0.02, topo - desce), -lado), (topo, -meia), (topo, meia), (max(R_DEDO + 0.02, topo - desce), lado), (R_DEDO, lado * 0.93)]

    vs, fs = [], []
    for f in todos:
        for r, y in corte(f):
            vs.append((r * math.sin(f), y, r * math.cos(f)))
    n = len(todos)
    for i in range(n):
        j = (i + 1) % n
        na_face = max(abs(todos[i]), abs(todos[j])) <= f0 + 1e-6 and j
        for k in range(6):
            if k == 2 and na_face:
                continue  # o tampo do hexágono é a borda com o fundo
            q = (k + 1) % 6
            fs.append((i * 6 + k, i * 6 + q, j * 6 + q, j * 6 + k))
    m.poe(vs, fs, 'prata')
    # a borda: o contorno do corpo, encolhido para dentro, e a parede que desce
    miolo = [i for i in range(n) if abs(todos[i]) <= f0 + 1e-6]
    contorno = [vs[i * 6 + 3] for i in miolo] + [vs[i * 6 + 2] for i in reversed(miolo)]
    k = (APOTEMA - BORDA) / APOTEMA
    t = len(contorno)
    dentro = [(x * k, y * k, z - 0.004) for x, y, z in contorno]
    fundo = [(x * (k - 0.018), y * (k - 0.018), z - FUNDURA) for x, y, z in contorno]
    m.poe([*contorno, *dentro, *fundo], [q for i in range(t) for j in [(i + 1) % t] for q in ((i, j, t + j, t + i), (t + i, t + j, 2 * t + j, 2 * t + i))], 'prata')
    # o fundo, com a serpente em relevo de verdade
    voltas, gomos = (60, 120) if RAPIDO else (92, 168)
    ks = k - 0.018
    pts = [(0.0, 0.0)]
    for a in range(1, voltas + 1):
        for b in range(gomos):
            w = b / gomos * 6
            i0 = int(w)
            p0, p1 = (Vector((RAIO * math.sin(math.radians(60 * e)), RAIO * math.cos(math.radians(60 * e)))) for e in (i0, i0 + 1))
            q = p0.lerp(p1, w - i0) * ks * (a / voltas)
            pts.append((q.x, q.y))

    def altura(x, y):
        u, v = (x / MEIA + 1) / 2 * N - 0.5, (y / MEIA + 1) / 2 * N - 0.5
        i, j = int(u), int(v)
        fu, fv = u - i, v - j
        return float((ALT[j, i] * (1 - fu) + ALT[j, i + 1] * fu) * (1 - fv) + (ALT[j + 1, i] * (1 - fu) + ALT[j + 1, i + 1] * fu) * fv)

    vs = [(x, y, FACE - FUNDURA + altura(x, y)) for x, y in pts]
    fs = [(0, 1 + (b + 1) % gomos, 1 + b) for b in range(gomos)]
    for a in range(voltas - 1):
        i, j = 1 + a * gomos, 1 + (a + 1) * gomos
        fs += [(i + b, i + (b + 1) % gomos, j + (b + 1) % gomos, j + b) for b in range(gomos)]
    m.poe(vs, fs, 'face')
    ob = m.objeto('anel', (0, 0, 0), 0.006, 24, depois=uv_da_face)
    pecas['anel'] = ob


def uv_da_face(ob):
    me = ob.data
    k = [x.name for x in me.materials].index('face')
    uv = me.uv_layers[0].data
    virar = []
    for f in me.polygons:
        if f.material_index != k:
            continue
        if f.normal.z < 0:
            virar.append(f.index)
        for i in f.loop_indices:
            v = me.vertices[me.loops[i].vertex_index].co
            uv[i].uv = (0.5 + v.x / (2 * MEIA), 0.5 + v.y / (2 * MEIA))
    if virar:
        print('faces do fundo viradas:', len(virar))


# ---------------------------------------------------------------- a carta
LARG, ALTO = 3.5, 2.3


def carta():
    m = Malha()

    def aba(cantos, z, n=26, curva=0.0, fofura=1.0):
        """quadrilátero (ou triângulo, com dois cantos juntos) de papel, com a espessura virada para baixo"""
        a, b, d, e = (Vector((*q, 0)) for q in cantos)
        vs = []
        for i in range(n + 1):
            for j in range(n + 1):
                p = a.lerp(b, i / n).lerp(e.lerp(d, i / n), j / n)
                fofo = 0.020 * noise.noise(Vector((p.x * 1.1, p.y * 1.1, z * 40))) + 0.006 * noise.noise(Vector((p.x * 4, p.y * 4, z * 90)))
                vs.append((p.x, p.y, z + fofo * 0.6 * fofura + curva * (j / n) ** 2))
        fs = [(i * (n + 1) + j, (i + 1) * (n + 1) + j, (i + 1) * (n + 1) + j + 1, i * (n + 1) + j + 1) for i in range(n) for j in range(n)]
        t = len(vs)
        beira = [(i, 0) for i in range(n)] + [(n, j) for j in range(n)] + [(i, n) for i in range(n, 0, -1)] + [(0, j) for j in range(n, 0, -1)]
        vs += [(vs[i * (n + 1) + j][0], vs[i * (n + 1) + j][1], vs[i * (n + 1) + j][2] - 0.012) for i, j in beira]
        q = len(beira)
        fs += [(t + k, t + (k + 1) % q, beira[(k + 1) % q][0] * (n + 1) + beira[(k + 1) % q][1], beira[k][0] * (n + 1) + beira[k][1]) for k in range(q)]
        m.poe(vs, fs, 'papel')

    w, h = LARG / 2, ALTO / 2
    aba([(-w, -h), (w, -h), (w, h), (-w, h)], 0.014, fofura=0.0)
    # as abas dos lados ficam lisas: fofas, elas furariam a de baixo
    aba([(-w, h - 0.03), (-w, -h + 0.03), (-0.28, -0.17), (-0.28, 0.02)], 0.024, fofura=0.1)
    aba([(w, -h + 0.03), (w, h - 0.03), (0.28, 0.02), (0.28, -0.17)], 0.024, fofura=0.1)
    aba([(-w + 0.02, -h), (w - 0.02, -h), (0.17, 0.02), (-0.17, 0.02)], 0.046, fofura=0.6)
    aba([(w - 0.01, h), (-w + 0.01, h), (-0.10, -0.24), (0.10, -0.24)], 0.066, curva=0.008)
    pecas['carta'] = m.objeto('carta', (0, 0, 0), 0)


anel()
carta()
pecas['anel'].parent = raiz
print('triângulos', {n: sum(len(p.vertices) - 2 for p in o.data.polygons) for n, o in pecas.items()}, flush=True)

if VER:
    pecas['carta'].location.z = -1.1

    def arruma(nome):
        raiz.rotation_euler = {'foto': (math.radians(84), 0, 0), 'tres': (math.radians(40), math.radians(-12), math.radians(28)), 'face': (0, 0, 0), 'carta': (math.radians(60), 0, 0)}[nome]
        raiz.location.z = 1.6 if nome == 'carta' else 0

    previa({'foto': ((0, -7.0, 0.35), (0, 0, 0), 85), 'tres': ((0, -6.4, 2.4), (0, 0, 0), 85), 'face': ((0, -0.4, 6.0), (0, 0, 0.5), 130), 'carta': ((0, -5.4, 5.0), (0, 0, -1.0), 55)}, arruma)

# longe do anel: senão a sombra dele fica pintada no papel (o site põe a carta de volta na mesa)
pecas['carta'].location.z = -20
assar.tudo(
    SAIDA,
    'sinete',
    cena,
    pecas,
    MAT,
    RAPIDO,
    lados={'prata': (2048, 2048), 'face': (1024, 1024) if not RAPIDO else (2048, 2048), 'carta': (1536, 1536)},
    destino=lambda n: {'papel': 'carta'}.get(n, n),
    abre=[([pecas['anel']], 0.003), ([pecas['carta']], 0.004)],
    proprias=('face',),
)
with open(os.path.join(SAIDA, 'sinete.json'), 'w') as arq:
    json.dump({'face': FACE, 'apotema': APOTEMA, 'borda': BORDA, 'fundura': FUNDURA, 'meia': MEIA}, arq)
print('pronto', flush=True)
