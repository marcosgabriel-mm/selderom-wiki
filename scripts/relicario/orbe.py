"""
O orbe verde em 3D: modela, pinta e assa. Roda sem janela:

    blender -b --factory-startup -P scripts/relicario/orbe.py -- <pasta de saída> [--rapido] [--ver]

Sai `orbe.glb` (peças separadas, cada uma com o pivô no lugar em que se mexe) e os mapas em PNG,
que `scripts/relicario.mjs` converte para webp. --rapido assa pequeno; --ver só renderiza, sem assar.

O objeto fica com o eixo do medalhão em Z e raio 1. As pétalas giram na costura (Z = 0); o miolo
(moldura, três anéis e a pedra) sobe pela haste. Os traços vêm de `gravura.py`.
"""
import json
import math
import random
import os
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import assar  # noqa: E402
import gravura as g  # noqa: E402
from oficina import *  # noqa: E402, F403

TILE = 1024 if RAPIDO or VER else 2048

PETALAS = 6
VAO = 0.0028  # metade da fresta entre as pétalas
FI0 = math.radians(14)  # onde cai a primeira costura: longe das saídas dos circuitos
R_IN = 0.925
Z_MED = 0.868  # tampo dos anéis: um pouco afundado na pedra
Z_PLACA = -0.075


def mat_pedra(mapa):
    n = Nos('casca')
    pos = n.onde()
    uv = n.no('UVMap', uv_map='UVMap').outputs[0]
    t = n.no('TexImage', {'Vector': uv}, image=mapa, interpolation='Cubic')
    s = n.no('SeparateColor', {0: t.outputs[0]})
    sulco, sujo, linha = s.outputs[0], s.outputs[1], s.outputs[2]
    grande = n.ruido(pos, 2.1, 6, 0.6, 0.4)
    medio = n.ruido(pos, 7.5, 8, 0.68, 0.6)
    fino = n.ruido(pos, 46, 6, 0.7)
    furos = n.no('TexVoronoi', {'Vector': pos, 'Scale': 34.0, 'Randomness': 1.0}).outputs['Distance']
    onde = n.ruido(pos, 5.0, 4, 0.6)
    furo = n.conta('MULTIPLY', n.faixa(furos, 0.30, 0.12), n.faixa(onde, 0.47, 0.62))
    mancha = n.faixa(medio, 0.50, 0.68)
    # a gravura some onde a pedra foi mais tocada
    gasto = n.faixa(grande, 0.34, 0.5, 0.42, 1.0)
    grava = n.conta('MULTIPLY', sulco, gasto)
    cor = n.mistura(n.faixa(grande, 0.32, 0.7), (0.030, 0.115, 0.094), (0.085, 0.255, 0.205))
    cor = n.mistura(n.faixa(medio, 0.36, 0.62), cor, (0.155, 0.385, 0.315))
    cor = n.mistura(n.conta('MULTIPLY', mancha, 0.72), cor, (0.03, 0.085, 0.072))
    cor = n.mistura(n.conta('MULTIPLY', n.faixa(fino, 0.55, 0.72), 0.55), cor, (0.024, 0.065, 0.055))
    cor = n.mistura(n.conta('MULTIPLY', n.faixa(fino, 0.44, 0.3), 0.4), cor, (0.36, 0.60, 0.52))
    cor = n.mistura(n.conta('MULTIPLY', sujo, 0.55), cor, (0.02, 0.05, 0.043))
    cor = n.mistura(n.conta('MULTIPLY', n.faixa(fresta(n, 0.08), 0.9, 0.4), 0.8), cor, (0.008, 0.02, 0.017))
    cor = n.mistura(n.conta('MULTIPLY', aresta(n, 0.014), 0.7), cor, (0.42, 0.62, 0.55))
    cor = n.mistura(furo, cor, (0.012, 0.03, 0.026))
    cor = n.mistura(grava, cor, (0.006, 0.014, 0.012))
    cor = n.mistura(linha, cor, (0.01, 0.05, 0.035))
    rug = n.conta('ADD', n.faixa(medio, 0.3, 0.7, 0.30, 0.56), n.conta('MULTIPLY', n.conta('ADD', grava, furo, True), 0.4), True)
    alt = n.conta('SUBTRACT', n.conta('MULTIPLY', medio, 0.9), n.conta('MULTIPLY', grava, 1.0))
    alt = n.conta('SUBTRACT', alt, n.conta('MULTIPLY', furo, 1.1))
    alt = n.conta('SUBTRACT', alt, n.conta('MULTIPLY', linha, 1.5))
    alt = n.conta('ADD', alt, n.conta('MULTIPLY', fino, 0.22))
    return n.fecha(cor, rug, 0.0, alt, 0.0075, n.mistura(linha, (0, 0, 0), (0.0, 0.75, 0.32)))


print('gravura…', flush=True)
c = g.casca(TILE)
um = np.ones_like(c['sulco'])
IM_CASCA = imagem('casca_desenho', np.stack([c['sulco'], c['sujo'], c['linha'], um], -1))
p = g.placa(1024 if RAPIDO or VER else 2048)
IM_PLACA = imagem('placa_desenho', np.stack([p, p, p, np.ones_like(p)], -1))

MAT |= {
    'casca': mat_pedra(IM_CASCA),
    'latao': mat_metal('latao', *LATAO, zinabre=(0.05, 0.20, 0.155)),
    'placa': mat_metal('placa', (0.50, 0.32, 0.12), (0.15, 0.085, 0.028), zinabre=(0.04, 0.15, 0.12), mapa=IM_PLACA),
    'ferro': mat_metal('ferro', *FERRO, zinabre=(0.03, 0.10, 0.08)),
    'forro': mat_metal('forro', (0.40, 0.25, 0.095), (0.10, 0.058, 0.02), zinabre=(0.03, 0.12, 0.095)),
    'vidro': mat_vidro('vidro', (0.014, 0.19, 0.10), 0.35),
    'canal': mat_vidro('canal', (0.03, 0.22, 0.13), 1.6),
    # as faces de cima do medalhão têm imagem própria: são as que se vê de perto
    'med_latao': mat_metal('med_latao', *LATAO, zinabre=(0.05, 0.20, 0.155)),
    'med_ferro': mat_metal('med_ferro', *FERRO, zinabre=(0.03, 0.10, 0.08)),
    'med_vidro': mat_vidro('med_vidro', (0.014, 0.19, 0.10), 0.35),
    'med_canal': mat_vidro('med_canal', (0.03, 0.22, 0.13), 1.6),
    'nucleo': mat_vidro('nucleo', (0.08, 0.70, 0.36), 2.0),
    'madeira': mat_madeira('madeira', (0.125, 0.052, 0.024), (0.035, 0.013, 0.007)),
    'bronze': mat_metal('bronze', (0.44, 0.27, 0.105), (0.12, 0.066, 0.024), zinabre=(0.04, 0.13, 0.10), escala=0.6),
    'mesa': mat_madeira('mesa', (0.085, 0.045, 0.026), (0.022, 0.011, 0.007), tabuas=True),
}


def de_cima(ob):
    """projeta de cima as faces à vista do medalhão; as mais altas são pintadas por último e ficam por cima"""
    me = ob.data
    bm = bmesh.new()
    bm.from_mesh(me)
    bm.faces.sort(key=lambda f: f.calc_center_median().z)
    bm.to_mesh(me)
    bm.free()
    nomes = [m.name for m in me.materials]
    for n in nomes:
        me.materials.append(MAT[f'med_{n}'].mat)
    uv = me.uv_layers[0].data
    for f in me.polygons:
        if f.normal.z < 0.3:
            continue
        f.material_index += len(nomes)
        for i in f.loop_indices:
            v = me.vertices[me.loops[i].vertex_index].co
            uv[i].uv = (0.5 + v.x / 0.9, 0.5 + v.y / 0.9)



# ---------- a casca: seis pétalas e a bacia ----------


def grade(t0, t1, f0, f1, nt, nf, raio):
    vs = [g.de_polar(t0 + (t1 - t0) * i / nt, f0 + (f1 - f0) * j / nf) * raio for i in range(nt + 1) for j in range(nf + 1)]
    fs = [(i * (nf + 1) + j, (i + 1) * (nf + 1) + j, (i + 1) * (nf + 1) + j + 1, i * (nf + 1) + j + 1) for i in range(nt) for j in range(nf)]
    return vs, fs


def petala(k):
    larg = 2 * math.pi / PETALAS
    a, b = FI0 + k * larg, FI0 + (k + 1) * larg
    t0, t1 = g.TETA_MEDALHAO, math.radians(89.75)
    nt, nf = 26, 20
    bm = bmesh.new()

    # a fresta tem largura constante, então o giro da borda depende da altura
    def borda(t, j, raio):
        s = math.sin(t) * raio
        folga = math.asin(min(0.9, VAO / s))
        f = a + folga + (b - a - 2 * folga) * j / nf
        return g.de_polar(t, f) * raio

    camadas = []
    for raio in (1.0, R_IN):
        ta = math.asin(0.442 / raio)
        camadas.append([[bm.verts.new(borda(ta + (t1 - ta) * i / nt, j, raio)) for j in range(nf + 1)] for i in range(nt + 1)])
    fora, dentro = camadas
    face = lambda *v: bm.faces.new(v)
    miolo = []
    for i in range(nt):
        for j in range(nf):
            face(fora[i][j], fora[i + 1][j], fora[i + 1][j + 1], fora[i][j + 1])
            f = face(dentro[i][j], dentro[i][j + 1], dentro[i + 1][j + 1], dentro[i + 1][j])
            if 2 <= i < nt - 2 and 2 <= j < nf - 2:
                miolo.append(f)
    for i in range(nt):
        face(fora[i][0], dentro[i][0], dentro[i + 1][0], fora[i + 1][0])
        face(fora[i][nf], fora[i + 1][nf], dentro[i + 1][nf], dentro[i][nf])
    for j in range(nf):
        face(fora[0][j], fora[0][j + 1], dentro[0][j + 1], dentro[0][j])
        face(fora[nt][j], dentro[nt][j], dentro[nt][j + 1], fora[nt][j + 1])
    # o forro tem um painel rebaixado
    r = bmesh.ops.inset_region(bm, faces=miolo, thickness=0.016, depth=0.0, use_even_offset=True)
    for v in {v for f in miolo for v in f.verts}:
        v.co *= (R_IN + 0.022) / v.co.length
    bm.normal_update()
    me = bpy.data.meshes.new(f'petala_{k}')
    bm.to_mesh(me)
    bm.free()
    me.materials.append(MAT['casca'].mat)
    me.materials.append(MAT['forro'].mat)
    meio = (a + b) / 2
    pivo = Vector((math.cos(meio), math.sin(meio), 0)) * 0.985
    me.transform(Matrix.Translation(-pivo))
    ob = bpy.data.objects.new(f'petala_{k}', me)
    ob.location = pivo
    cena.collection.objects.link(ob)
    m = ob.modifiers.new('chanfro', 'BEVEL')
    m.width, m.segments, m.limit_method, m.angle_limit, m.harden_normals = 0.0055, 2, 'ANGLE', math.radians(40), True
    acaba(ob, 40)
    pinta_casca(ob)
    ob['giro'] = meio
    pecas[ob.name] = ob
    return ob


def pinta_casca(ob):
    """a face virada para fora leva a pedra e o uv do atlas; o resto é forro"""
    me = ob.data
    uv = me.uv_layers[0].data
    o = ob.location
    for f in me.polygons:
        c = f.center + o
        n = c.normalized()
        fora = c.length > 0.968 and f.normal.dot(n) > 0.35
        f.material_index = 0 if fora else 1
        if fora:
            baixo = c.z < 0
            for li in f.loop_indices:
                p = (me.vertices[me.loops[li].vertex_index].co + o).normalized()
                t, fi = g.polar(p)
                if baixo:
                    t = math.pi - t
                q = t / (math.pi / 2) * 0.47
                u, v = 0.5 + q * math.cos(fi), 0.5 + q * math.sin(fi) * (-1 if baixo else 1)
                uv[li].uv = ((u + baixo) / 2, v)


for k in range(PETALAS):
    petala(k)


def bacia():
    m = Malha()
    n = 120
    t0 = math.radians(90.25)
    nt = 40
    perfil = [(math.sin(t) * 1.0, math.cos(t) * 1.0) for t in (t0 + (math.pi - 0.02 - t0) * i / nt for i in range(nt + 1))]
    m.torno(perfil, 'casca', n, fecha=False)
    m.torno([(R_IN, -0.005), (1.0 - 0.0001, math.cos(t0))], 'forro', n, fecha=False)
    m.torno([(R_IN, -0.005), (R_IN, -0.2)], 'forro', n, fecha=False)
    me = bpy.data.meshes.new('bacia')
    me.from_pydata(m.v, [], m.f)
    me.materials.append(MAT['casca'].mat)
    me.materials.append(MAT['forro'].mat)
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=2e-4)
    for f in bm.faces:
        c = f.calc_center_median()
        alvo = Vector((c.x, c.y, c.z)) if c.length > 0.97 else (Vector((0, 0, 1)) if c.z > -0.02 else Vector((-c.x, -c.y, 0)))
        f.normal_update()
        if f.normal.dot(alvo) < 0:
            f.normal_flip()
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new('bacia', me)
    cena.collection.objects.link(ob)
    acaba(ob, 40)
    pinta_casca(ob)
    # a virada da borda é metal
    for f in ob.data.polygons:
        if abs(f.normal.z) > 0.9 and f.center.z > -0.02:
            f.material_index = 1
    pecas['bacia'] = ob


bacia()


# ---------- o medalhão ----------
def relevo_runas(m, raio, alt_letra, n, z, mat, semente, fora=(), larg=0.008, sobe=0.008):
    """runas em volta de um anel, pulando os ângulos em `fora`"""
    r = random.Random(semente)
    for i in range(n):
        f = 2 * math.pi * i / n
        runa = r.choice(g.RUNAS)
        if any(abs(math.remainder(f - q, 2 * math.pi)) < 0.62 * 2 * math.pi / n + 0.05 for q in fora):
            continue
        for (x0, y0), (x1, y1) in runa:
            q = lambda u, v: (lambda R, a: (R * math.cos(a), R * math.sin(a), z))(raio + (v - 0.5) * alt_letra, f - (u - 0.5) * alt_letra * 0.8 / raio)
            m.barra(q(x0, y0), q(x1, y1), larg, sobe, mat, ponta=0.35)


CANAIS = g.SAIDAS


def canal(m, r0, r1, z, mat_metal='latao'):
    """o trecho por onde a luz passa: vidro entre dois trilhos"""
    for f in CANAIS:
        d = Vector((math.cos(f), math.sin(f), 0))
        l = Vector((-d.y, d.x, 0))
        a, b = d * (r0 + 0.003) + Vector((0, 0, z)), d * (r1 - 0.003) + Vector((0, 0, z))
        m.barra(a, b, 0.016, 0.0095, 'canal', ponta=0.3)
        for s in (-1, 1):
            m.barra(a + l * 0.0145 * s, b + l * 0.0145 * s, 0.0085, 0.013, mat_metal, ponta=0.25)


def moldura():
    m = Malha()
    z = Z_MED
    # aro de fora, que encosta na pedra, e a parede inclinada que desce até os anéis
    m.torno([(0.386, z - 0.07), (0.437, z - 0.07), (0.437, z + 0.034), (0.428, z + 0.041), (0.418, z + 0.036), (0.396, z + 0.004), (0.386, z + 0.004)], 'ferro', 128)
    # dentes em ziguezague na parede, como na foto
    n = 56
    for i in range(n):
        a0, a1, a2 = (2 * math.pi * (i + q) / n for q in (0, 0.5, 1))
        baixo = lambda a: (0.3985 * math.cos(a), 0.3985 * math.sin(a), z + 0.009)
        alto = lambda a: (0.4155 * math.cos(a), 0.4155 * math.sin(a), z + 0.034)
        cima = Vector((-math.cos(a1) * 0.8, -math.sin(a1) * 0.8, 0.6))
        m.barra(baixo(a0), alto(a1), 0.0042, 0.006, 'latao', cima)
        m.barra(alto(a1), baixo(a2), 0.0042, 0.006, 'latao', cima)
    # canal que liga os anéis ao circuito da pedra
    for f in CANAIS:
        d = Vector((math.cos(f), math.sin(f), 0))
        m.barra(d * 0.388 + Vector((0, 0, z + 0.004)), d * 0.421 + Vector((0, 0, z + 0.038)), 0.017, 0.008, 'canal', (-d.x * 0.7, -d.y * 0.7, 0.71))
        m.barra(d * 0.421 + Vector((0, 0, z + 0.036)), d * 0.441 + Vector((0, 0, z + 0.034)), 0.017, 0.009, 'canal')
    # três braços que seguram a moldura na haste, com espaço para os anéis girarem
    for i in range(3):
        f = 2 * math.pi * i / 3 + 0.5
        pts, rs = [], []
        for k in range(15):
            t = math.radians(8 + 84 * k / 14)
            pts.append((0.408 * math.sin(t) * math.cos(f), 0.408 * math.sin(t) * math.sin(f), z - 0.052 - 0.415 * math.cos(t)))
            rs.append(0.013 + 0.009 * abs(math.cos(t * 2)))
        m.tubo(pts, rs, 'latao', 8, 0.7)
        m.bola(pts[7], 0.024, 'latao', 10, 6)
    m.torno([(0.0, z - 0.50), (0.05, z - 0.50), (0.075, z - 0.475), (0.075, z - 0.455), (0.04, z - 0.44), (0.028, z - 0.40), (0.0, z - 0.385)], 'latao', 32, fecha=False)
    # haste: desce até dentro da bacia
    m.torno([(0.0, -0.42), (0.045, -0.42), (0.045, z - 0.49), (0.0, z - 0.49)], 'latao', 24, fecha=False)
    for q in range(9):
        zz = -0.30 + q * 0.075
        m.torno([(0.044, zz), (0.052, zz + 0.006), (0.052, zz + 0.014), (0.044, zz + 0.02)], 'ferro', 24)
    pecas['moldura'] = m.objeto('moldura', (0, 0, Z_MED), 0.0022, depois=de_cima)


def anel(nome, r0, r1, runas, semente, bolas=0, dentes=0):
    m = Malha()
    z = Z_MED
    b = 0.0125  # largura dos aros
    m.torno([(r0, z - 0.034), (r1, z - 0.034), (r1, z), (r1 - b, z), (r1 - b, z - 0.012), (r0 + b, z - 0.012), (r0 + b, z), (r0, z)], 'latao', 96)
    m.torno([(r0 + b * 0.6, z - 0.0105), (r1 - b * 0.6, z - 0.0105)], 'vidro', 96, fecha=False)
    meio, larg = (r0 + r1) / 2, r1 - r0 - 2 * b
    relevo_runas(m, meio, larg * 0.72, runas, z - 0.0108, 'latao', semente, CANAIS)
    canal(m, r0, r1, z - 0.004)
    # divisórias entre as runas
    r = random.Random(semente + 5)
    for i in range(runas):
        f = 2 * math.pi * (i + 0.5) / runas
        if r.random() < 0.55 and all(abs(math.remainder(f - q, 2 * math.pi)) > 0.12 for q in CANAIS):
            d = Vector((math.cos(f), math.sin(f), 0))
            m.barra(d * (r0 + b) + Vector((0, 0, z - 0.011)), d * (r1 - b) + Vector((0, 0, z - 0.011)), 0.006, 0.009, 'latao')
    # rebites do aro de fora: onde o dedo pega
    for i in range(bolas):
        f = 2 * math.pi * (i + 0.5) / bolas
        if all(abs(math.remainder(f - q, 2 * math.pi)) > 0.06 for q in CANAIS):
            m.bola((math.cos(f) * (r1 - b / 2), math.sin(f) * (r1 - b / 2), z + 0.0005), 0.0052, 'ferro', 8, 5, 0.8)
    # costas: um friso, que aparece quando o anel vira
    m.torno([(r0 + 0.012, z - 0.034), (r1 - 0.012, z - 0.034), (r1 - 0.02, z - 0.040), (r0 + 0.02, z - 0.040)], 'ferro', 96)
    relevo_runas(m, meio, larg * 0.6, runas, z - 0.0475, 'latao', semente + 9, (), 0.007, 0.009)
    pecas[nome] = m.objeto(nome, (0, 0, Z_MED), 0.0018, depois=de_cima)


moldura()
anel('anel_a', 0.288, 0.383, 26, 3, 40)
anel('anel_b', 0.196, 0.284, 18, 8, 28)
anel('anel_c', 0.122, 0.192, 11, 21, 18)


def nucleo():
    """a pedra lapidada do meio"""
    m = bpy.data.meshes.new('nucleo')
    bm = bmesh.new()
    pts = [(0, 0, 0.098), (0, 0, -0.122)]
    for r, z, n, f in ((0.058, 0.083, 6, 0.0), (0.097, 0.043, 12, 0.0), (0.112, 0.0, 12, 0.5), (0.09, -0.05, 12, 0.0), (0.045, -0.098, 6, 0.5)):
        pts += [(r * math.cos(2 * math.pi * (i + f) / n), r * math.sin(2 * math.pi * (i + f) / n), z) for i in range(n)]
    for p in pts:
        bm.verts.new(p)
    bmesh.ops.convex_hull(bm, input=bm.verts)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(m)
    bm.free()
    m.materials.append(MAT['nucleo'].mat)
    m.uv_layers.new(name='UVMap')
    ob = bpy.data.objects.new('nucleo', m)
    ob.location = (0, 0, Z_MED - 0.05)
    cena.collection.objects.link(ob)
    pecas['nucleo'] = ob


nucleo()


def selo(k):
    """um disco aceso com uma runa no forro de cada pétala, e o fio de luz que chega nele"""
    f = FI0 + (k + 0.5) * 2 * math.pi / PETALAS
    R = R_IN + 0.0215
    m = Malha()
    m.torno([(0.0, 0.0), (0.112, 0.0)], 'vidro', 48, fecha=False)
    m.v = [(x, y, z + 0.004) for x, y, z in m.v]
    m.torno([(0.108, -0.012), (0.132, -0.012), (0.132, 0.004), (0.126, 0.012), (0.114, 0.012), (0.108, 0.006)], 'latao', 48)
    for (x0, y0), (x1, y1) in g.RUNAS[(k * 5 + 2) % len(g.RUNAS)]:
        m.barra(((x0 - 0.5) * 0.13, (y0 - 0.5) * 0.14, 0.003), ((x1 - 0.5) * 0.13, (y1 - 0.5) * 0.14, 0.003), 0.017, 0.012, 'latao', ponta=0.35)
    t = math.radians(55)
    c = Vector(g.de_polar(t, f))
    para_cima = Vector((-math.cos(t) * math.cos(f), -math.cos(t) * math.sin(f), math.sin(t)))
    normal = -c
    lado = para_cima.cross(normal)
    mtx = Matrix((lado, para_cima, normal)).transposed().to_4x4()
    mtx.translation = c * (R - 0.004)
    m.v = [tuple(mtx @ Vector(v)) for v in m.v]
    ts = [math.radians(63.5 + 16.5 * i / 5) for i in range(6)]
    for a, b in zip(ts, ts[1:]):
        pa, pb = Vector(g.de_polar(a, f)) * (R + 0.002), Vector(g.de_polar(b, f)) * (R + 0.002)
        n = -(pa + pb).normalized()
        l = Vector((-math.sin(f), math.cos(f), 0))
        m.barra(pa, pb, 0.012, 0.008, 'canal', n, 0.3)
        for s in (-1, 1):
            m.barra(pa + l * 0.012 * s, pb + l * 0.012 * s, 0.008, 0.011, 'latao', n, 0.25)
    pivo = pecas[f'petala_{k}'].location
    pecas[f'selo_{k}'] = m.objeto(f'selo_{k}', pivo, 0.002, cima=normal)


for k in range(PETALAS):
    selo(k)

# ---------- o mecanismo ----------


def placa():
    m = Malha()
    z = Z_PLACA
    m.torno([(0.075, z - 0.05), (R_IN - 0.004, z - 0.05), (R_IN - 0.004, z - 0.004), (R_IN - 0.02, z), (0.075, z)], 'placa', 120)
    # aro de cima, com rebites
    m.torno([(0.862, z), (R_IN - 0.005, z), (R_IN - 0.005, z + 0.03), (0.874, z + 0.03)], 'latao', 120)
    for i in range(36):
        f = 2 * math.pi * i / 36 + 0.05
        m.bola((0.898 * math.cos(f), 0.898 * math.sin(f), z + 0.03), 0.0095, 'ferro', 8, 5, 0.7)
    # aro de luz, entre os pinhões e a borda
    m.torno([(0.822, z - 0.002), (0.842, z - 0.002), (0.840, z + 0.007), (0.824, z + 0.007)], 'canal', 120)
    for r0, r1 in ((0.812, 0.822), (0.842, 0.852)):
        m.torno([(r0, z - 0.002), (r1, z - 0.002), (r1, z + 0.011), (r0, z + 0.011)], 'latao', 120)
    # luva da haste
    m.torno([(0.054, z - 0.05), (0.09, z - 0.05), (0.09, z + 0.10), (0.082, z + 0.112), (0.054, z + 0.112)], 'latao', 40)
    # um mancal por pétala, na costura
    for k in range(PETALAS):
        f = FI0 + (k + 0.5) * 2 * math.pi / PETALAS
        d, l = Vector((math.cos(f), math.sin(f), 0)), Vector((-math.sin(f), math.cos(f), 0))
        c = d * 0.845 + Vector((0, 0, z))
        for s in (-1, 1):
            m.barra(c + l * 0.052 * s - d * 0.03, c + l * 0.052 * s + d * 0.034, 0.02, 0.052, 'latao', ponta=0.0)
        eixo = c + Vector((0, 0, 0.033))
        m.tubo([eixo - l * 0.074, eixo + l * 0.074], [0.0125, 0.0125], 'ferro', 12)
    pecas['placa'] = m.objeto('placa', (0, 0, 0), 0.003)


placa()
MOD = 0.2 / 24
SOL, PLANETA, COROA = 24, 18, 60
engrenagens = []


def eng(nome, centro, fase, faz, grupo):
    m = Malha()
    faz(m)
    ob = m.objeto(nome, (0, 0, 0), 0.0022)
    ob.location = (*centro, Z_PLACA + 0.012)
    ob.rotation_euler = (0, 0, fase)
    pecas[nome] = ob
    engrenagens.append((nome, grupo))
    return ob


eng('sol', (0, 0), 0.0, lambda m: m.engrenagem(SOL, 0.2, 0.042, 'latao', raios=0) or m.torno([(0.095, 0.004), (0.172, 0.004), (0.172, 0.05), (0.15, 0.058), (0.095, 0.058)], 'ferro', 48), 'sol')
for i in range(3):
    f = 2 * math.pi * i / 3 + math.radians(20)
    # dente do sol encontra vão do planeta
    fase_sol = (f % (2 * math.pi / SOL)) / (2 * math.pi / SOL)
    fase = f + math.pi + (0.5 + fase_sol) * 2 * math.pi / PLANETA
    ob = eng(f'planeta_{i}', (0.35 * math.cos(f), 0.35 * math.sin(f)), fase, lambda m: m.engrenagem(PLANETA, 0.15, 0.042, 'latao', raios=5, furo=0.028), 'planeta')


def coroa(m):
    """dentada por dentro (planetas) e por fora (pinhões)"""
    n_in, n_out = COROA, 72
    alt = 0.042
    k = 360
    r_in, r_out = 0.5, 0.6
    onda = lambda a, n, f=0.0: max(-1, min(1, 2.4 * math.cos(n * (a - f))))
    vs = []
    for z in (0.0, alt):
        for i in range(k):
            a = 2 * math.pi * i / k
            for r in (r_in - MOD * 0.95 * onda(a, n_in, FASE_COROA), r_out + MOD * 0.95 * onda(a, n_out)):
                vs.append((r * math.cos(a), r * math.sin(a), z))
    fs = []
    for i in range(k):
        j = (i + 1) % k
        a, b, c, d = 2 * i, 2 * j, 2 * k + 2 * i, 2 * k + 2 * j
        fs += [(a, b, d, c), (b + 1, a + 1, c + 1, d + 1), (c, d, d + 1, c + 1), (b, a, a + 1, b + 1)]
    m.poe(vs, fs, 'latao')
    m.torno([(0.528, alt * 0.9), (0.572, alt * 0.9), (0.566, alt * 1.3), (0.534, alt * 1.3)], 'ferro', 120)


# a coroa encaixa no primeiro planeta: no ângulo dele, o planeta tem um dente ou um vão
_f = math.radians(20)
_pl = pecas['planeta_0'].rotation_euler.z
_d = ((_f - _pl) % (2 * math.pi / PLANETA)) / (2 * math.pi / PLANETA)
FASE_COROA = _f + (0.5 - _d) * 2 * math.pi / COROA
eng('coroa', (0, 0), 0.0, coroa, 'coroa')
for k in range(PETALAS):
    f = FI0 + (k + 0.5) * 2 * math.pi / PETALAS
    dente = (f % (2 * math.pi / 72)) / (2 * math.pi / 72)
    eng(f'pinhao_{k}', (0.7 * math.cos(f), 0.7 * math.sin(f)), f + math.pi + (0.5 + dente) * 2 * math.pi / 12, lambda m: m.engrenagem(12, 0.1, 0.05, 'ferro', raios=4, furo=0.026), 'pinhao')

# ---------- o suporte e a mesa: em pé no mundo, com o orbe no zero ----------
CHAO = -1.52


def suporte():
    m = Malha()
    z = CHAO
    perfil = [(0, z), (0.93, z), (0.95, z + 0.018), (0.95, z + 0.05), (0.915, z + 0.066), (0.885, z + 0.075), (0.87, z + 0.10), (0.86, z + 0.135), (0.80, z + 0.155), (0.755, z + 0.162), (0.745, z + 0.19), (0.72, z + 0.205), (0.0, z + 0.205)]
    m.torno(perfil, 'madeira', 120, fecha=False)
    # friso de metal embutido, com runas
    m.torno([(0.56, z + 0.203), (0.69, z + 0.203), (0.69, z + 0.211), (0.678, z + 0.215), (0.572, z + 0.215), (0.56, z + 0.211)], 'bronze', 120)
    relevo_runas(m, 0.625, 0.062, 40, z + 0.2145, 'bronze', 31, (), 0.0095, 0.006)
    m.torno([(0.944, z + 0.026), (0.957, z + 0.028), (0.957, z + 0.042), (0.944, z + 0.044)], 'bronze', 120)
    # coluna curta do meio
    m.torno([(0.0, z + 0.2), (0.24, z + 0.2), (0.24, z + 0.225), (0.17, z + 0.25), (0.12, z + 0.29), (0.10, z + 0.34), (0.125, z + 0.38), (0.16, z + 0.40), (0.16, z + 0.42), (0.0, z + 0.42)], 'bronze', 64, fecha=False)
    # três garras em S
    for i in range(3):
        f = math.radians(90 + 120 * i)
        d = Vector((math.cos(f), math.sin(f), 0))
        cam = [(0.20, z + 0.235), (0.34, z + 0.245), (0.47, z + 0.29), (0.565, z + 0.38), (0.62, z + 0.49), (0.665, z + 0.60), (0.735, z + 0.695), (0.82, z + 0.775), (0.895, z + 0.865), (0.94, z + 0.965), (0.952, z + 1.06)]
        # suaviza o caminho
        q = []
        for a in range(len(cam) - 1):
            p0, p1, p2, p3 = cam[max(0, a - 1)], cam[a], cam[a + 1], cam[min(len(cam) - 1, a + 2)]
            for s in range(3):
                t = s / 3
                q.append(tuple(0.5 * (2 * p1[w] + (p2[w] - p0[w]) * t + (2 * p0[w] - 5 * p1[w] + 4 * p2[w] - p3[w]) * t * t + (3 * p1[w] - p0[w] - 3 * p2[w] + p3[w]) * t**3) for w in (0, 1)))
        q.append(cam[-1])
        # encosta por fora da esfera, nunca dentro
        pts = []
        for r, zz in q:
            raio = math.hypot(r, zz)
            if zz > CHAO + 0.55 and raio < 1.036:
                r, zz = r * 1.036 / raio, zz * 1.036 / raio
            pts.append(d * r + Vector((0, 0, zz)))
        n = len(pts)
        m.tubo(pts, [0.052 - 0.028 * (k / (n - 1)) + 0.010 * math.sin(math.pi * k / (n - 1)) for k in range(n)], 'bronze', 12, 0.72)
        m.bola(pts[-1], 0.034, 'bronze', 14, 8)
        for k, r in ((6, 0.064), (15, 0.052), (24, 0.043)):
            a, b = pts[k], pts[k + 1]
            dd = (b - a).normalized()
            m.tubo([a - dd * 0.013, a - dd * 0.008, a + dd * 0.008, a + dd * 0.013], [r * 0.86, r, r, r * 0.86], 'bronze', 16, 0.8)
        # rebite que prende a garra na base
        m.bola(d * 0.47 + Vector((0, 0, z + 0.213)), 0.022, 'bronze', 12, 6, 0.7)
    pecas['suporte'] = m.objeto('suporte', (0, 0, 0), 0.004)
    t = Malha()
    n = 64
    aneis = [0.0, 0.9, 1.3, 2.0, 3.2, 4.6]
    t.torno([(r, CHAO) for r in reversed(aneis[1:])], 'mesa', n, fecha=False)
    t.disco(aneis[1], CHAO, 'mesa', n)
    ob = t.objeto('mesa', (0, 0, 0), 0)
    uv = ob.data.uv_layers[0].data
    for l in ob.data.loops:
        v = ob.data.vertices[l.vertex_index].co
        uv[l.index].uv = (0.5 + v.x / 9.3, 0.5 + v.y / 9.3)
    if ob.data.polygons[0].normal.z < 0:
        ob.data.flip_normals()
    pecas['mesa'] = ob


suporte()

ORBE = [n for n in pecas if n not in ('suporte', 'mesa')]
print('triângulos', sum(len(p.vertices) - 2 for o in pecas.values() for p in o.data.polygons), {n: sum(len(p.vertices) - 2 for p in o.data.polygons) for n, o in pecas.items()}, flush=True)

# a pose da foto: eixo do medalhão para cima à esquerda, na direção de quem olha.
# No site y é para cima; aqui o mundo tem z para cima, e quem olha está em -y.
P = Matrix(g.POSE.tolist())  # local -> foto (x direita, y cima, z para quem olha)
FOTO = Matrix(((1, 0, 0), (0, 0, -1), (0, 1, 0)))  # foto -> mundo do Blender
POSE = (FOTO @ P).to_4x4()
for n in ORBE:
    pecas[n].parent = raiz


#: aberto, o eixo olha para cima e um pouco para a frente: as pétalas passam por cima das garras
ABERTO = (Matrix.Translation((0, 0, 0.1)) @ Matrix.Rotation(math.radians(24), 4, 'X') @ Matrix.Rotation(math.radians(-60), 4, 'Z'))


def pose(aberto=0.0, sobe=0.0, inclina=True):
    raiz.matrix_world = (ABERTO if aberto else POSE) if inclina else Matrix.Identity(4)
    for k in range(PETALAS):
        o = pecas[f'petala_{k}']
        f = o['giro']
        o.rotation_mode = 'AXIS_ANGLE'
        o.rotation_axis_angle = (aberto, -math.sin(f), math.cos(f), 0)
        s = pecas[f'selo_{k}']
        s.rotation_mode, s.rotation_axis_angle = 'AXIS_ANGLE', o.rotation_axis_angle
    for n, z in (('moldura', Z_MED), ('anel_a', Z_MED), ('anel_b', Z_MED), ('anel_c', Z_MED), ('nucleo', Z_MED - 0.05)):
        pecas[n].location.z = z + sobe
    bpy.context.view_layer.update()


eixo = POSE.to_3x3() @ Vector((0, 0, 1))
if VER:
    previa(
        {
            'fechado': ((0, -6.6, 0.5), (0, 0, -0.18), 70),
            'medalhao': (tuple(eixo * 3.0), tuple(eixo * 0.86), 95),
            'aberto': ((0, -7.2, 2.6), (0, 0, 0.15), 60),
            'dentro': ((0.4, -3.4, 3.4), (0, 0, 0.3), 50),
        },
        lambda nome: pose(math.radians(74), 0.36) if nome in ('aberto', 'dentro') else pose(),
    )

pose(inclina=False)
#: em qual imagem cada material cai; o núcleo não tem textura, é o shader do site
DESTINO = {'casca': 'casca', 'madeira': 'base', 'bronze': 'base', 'mesa': 'mesa'}
#: peças repetidas usam o uv (e a pintura) da primeira
GEMEAS = {'petala_0': [f'petala_{k}' for k in range(1, 6)], 'planeta_0': ['planeta_1', 'planeta_2'], 'pinhao_0': [f'pinhao_{k}' for k in range(1, 6)]}
irmas = {n for v in GEMEAS.values() for n in v}
assar.tudo(
    SAIDA,
    'orbe',
    cena,
    pecas,
    MAT,
    RAPIDO,
    lados={'casca': (4096, 2048), 'mec': (3072, 3072), 'med': (2048, 2048), 'base': (2048, 2048), 'mesa': (1024, 1024)},
    destino=lambda nome: 'med' if nome.startswith('med_') else DESTINO.get(nome, 'mec'),
    abre=[([o for n, o in pecas.items() if n not in irmas and n not in ('nucleo', 'suporte', 'mesa')], 0.0016), ([pecas['suporte']], 0.003)],
    proprias=('casca', 'med', 'mesa'),
    gemeas=GEMEAS,
    # quantos texels por área cada peça merece: o medalhão é visto de perto
    peso={'moldura': 1.0, 'anel_a': 0.9, 'anel_b': 0.9, 'anel_c': 0.9, 'petala_0': 0.62, 'bacia': 0.4, 'placa': 1.0, 'sol': 1.2, 'planeta_0': 1.4, 'coroa': 1.2, 'pinhao_0': 1.4} | {f'selo_{k}': 1.5 for k in range(6)},
    luz=('mec', 'med'),
    sem=('nucleo',),
)
# a luz dos circuitos vem direto do desenho: linha, halo e a hora em que ela chega
v = np.ones((*c['linha'].shape, 4), np.float32)
v[..., 0], v[..., 1], v[..., 2] = c['linha'], c['halo'], np.where(c['halo'] > 0.004, c['tempo'], 0)
grava_png('casca_luz', v)
# do espaço do objeto no site (y = eixo do medalhão) para a pose da foto
volta = Matrix(((1, 0, 0), (0, 0, -1), (0, 1, 0)))  # site -> Blender
R = P @ volta
with open(os.path.join(SAIDA, 'orbe.json'), 'w') as arq:
    json.dump({'pose': [round(R[i][j], 5) for j in range(3) for i in range(3)], 'saidas': [round(x, 5) for x in g.SAIDAS]}, arq)
print('pronto', flush=True)
