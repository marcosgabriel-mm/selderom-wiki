"""
A pedra negra (o fragmento do Tenebriun): um cristal em pé na ponta, já partido em lascas que encaixam.

    blender -b --factory-startup -P scripts/relicario/cristal.py -- <pasta de saída> [--rapido] [--ver]

Nada é assado: a superfície sai de numpy, e a normal vai no espaço do objeto (serve para a lasca solta também).
O corpo é uma folha (volta, altura); `uv` é essa folha. Cada lasca tem o casco (`casco`) e a quebra (`corte`).
"""
import json
import math
import os
import random
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import assar  # noqa: E402
import campo as c  # noqa: E402
from oficina import *  # noqa: E402, F403

LASCAS = 38
TOPO, FUNDO = 1.32, -1.08
#: quinas da cintura: (ângulo, raio, altura). A primeira é a aresta que se vê de frente
QUINAS = [(-90, 0.70, -0.16), (-22, 0.72, 0.04), (38, 0.66, -0.10), (104, 0.70, 0.02), (163, 0.67, -0.08), (212, 0.73, -0.02)]
W, H = (1024, 512) if RAPIDO or VER else (2048, 1024)


def corpo(u, v):
    """ponto da pedra lisa: u de 0 a 1 na volta, v de 0 (ponta de baixo) a 1 (ponta de cima)"""
    ang = [math.radians(a) for a, _, _ in QUINAS]
    x = np.array([r * math.cos(a) for a, (_, r, _) in zip(ang, QUINAS)])
    y = np.array([r * math.sin(a) for a, (_, r, _) in zip(ang, QUINAS)])
    z = np.array([q[2] for q in QUINAS])
    n = len(QUINAS)
    t = (u % 1.0) * n
    i = np.floor(t).astype(int) % n
    f = t - np.floor(t)
    j = (i + 1) % n
    cint = np.stack([x[i] + (x[j] - x[i]) * f, y[i] + (y[j] - y[i]) * f, z[i] + (z[j] - z[i]) * f], -1)
    ponta = np.where((v > 0.5)[..., None], np.array([0.03, -0.02, TOPO]), np.array([-0.02, 0.0, FUNDO]))
    k = np.abs(v * 2 - 1)[..., None]
    return cint + (ponta - cint) * k


def superficie(u, v):
    """posição com relevo, e as máscaras do desenho"""
    p = corpo(u, v)
    e = 1e-3
    du, dv = corpo(u + e, v) - corpo(u - e, v), corpo(u, np.clip(v + e, 0, 1)) - corpo(u, np.clip(v - e, 0, 1))
    n = np.cross(du, dv)
    n /= np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-9)
    # o vidro escorreu: tudo é esticado na altura e torcido
    q = p * np.array([2.3, 2.3, 1.15])
    torce = np.stack([c.fbm(q * 0.9 + 11, 3, 1), c.fbm(q * 0.9 + 37, 3, 2), c.fbm(q * 0.9 + 71, 3, 3)], -1)
    q = q + torce * 1.0
    f1, _ = c.celulas(q * 0.92, 5)
    g1, _ = c.celulas(q * 1.9 + 9, 6)
    bolha = c.passo(0.40, 0.24, f1)
    # em cima o vidro escorreu em gotas grandes; embaixo quase não há veia
    alto = c.passo(-0.55, 0.55, p[..., 2] + 0.35 * c.fbm(p * 1.4 + 90, 2, 77))
    beira = np.exp(-(((f1 - 0.42) / 0.05) ** 2)) * (0.45 + 0.55 * alto)
    beira2 = np.exp(-(((g1 - 0.36) / 0.075) ** 2)) * c.passo(0.0, 0.4, c.fbm(p * 1.7 + 5, 2, 9)) * (0.2 + 0.8 * alto)
    onda = c.fbm(q * np.array([1.6, 1.6, 0.7]) + 3, 4, 21)
    fio = 1 - np.abs(np.sin(onda * 15.0))
    fio = fio**7 * c.passo(-0.15, 0.3, c.fbm(p * 1.2 + 23, 2, 55))
    gota, _ = c.celulas(p * 9.5 + torce * 0.4, 12)
    gota = c.passo(0.30, 0.12, gota) * c.passo(0.05, 0.4, c.fbm(p * 2.6 + 50, 2, 14))
    # as quinas e as pontas ficam nuas: a silhueta é de cristal, não de cera
    t = (u % 1.0) * len(QUINAS)
    quina = np.minimum(t - np.floor(t), np.ceil(t) - t)
    k = np.abs(v * 2 - 1)
    solto = c.passo(0.0, 0.11, quina) * c.passo(0.0, 0.10, k) * c.passo(1.0, 0.86, k)
    alt = 0.027 * beira - 0.036 * bolha + 0.011 * beira2 + 0.007 * fio + 0.013 * gota + 0.034 * onda
    alt = alt * (0.12 + 0.88 * solto)
    veia = np.clip(beira * 0.95 + beira2 * 0.45 + fio * 0.22, 0, 1)
    return p + n * alt[..., None], {'veia': veia, 'bolha': bolha, 'onda': onda, 'gota': gota, 'quina': 1 - c.passo(0.0, 0.035, np.minimum(quina, k * 0.5 + (k < 1e-6)))}


def mapas():
    u, v = np.meshgrid((np.arange(W) + 0.5) / W, (np.arange(H) + 0.5) / H)
    p, m = superficie(u, v)
    du = np.roll(p, -1, 1) - np.roll(p, 1, 1)
    dv = np.gradient(p, axis=0)
    n = np.cross(du, dv)
    n /= np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-9)
    # Blender (z para cima) -> site (y para cima)
    n = np.stack([n[..., 0], n[..., 2], -n[..., 1]], -1)
    fino = c.fbm(p * 14, 4, 33)
    risco = c.passo(0.46, 0.5, 1 - np.abs(c.fbm(p * np.array([9.0, 9.0, 3.0]) + 8, 3, 41)) * 1.1) * c.passo(0.0, 0.3, fino)
    # quanto se vê para dentro: a bolha é janela, a veia é opaca
    janela = np.clip(0.42 + 0.5 * m['bolha'] + 0.45 * m['onda'] - 0.75 * m['veia'], 0, 1)
    asp = np.clip(0.07 + 0.10 * m['veia'] + 0.22 * c.passo(0.1, 0.5, fino) * (1 - m['veia']) + 0.25 * risco, 0, 1)
    claro = np.clip(m['veia'] * (0.55 + 0.6 * c.passo(-0.55, 0.9, p[..., 2])) + 0.55 * m['quina'] + 0.25 * m['gota'], 0, 1)
    return c.rgba(n * 0.5 + 0.5), c.rgba(claro, asp, janela)


def malha():
    """a folha fechada, com as quinas caindo sempre em cima de um vértice"""
    nq, nv = (18, 44) if RAPIDO else (30, 72)
    cols = nq * len(QUINAS)
    us = np.arange(cols + 1) / cols
    k = np.linspace(0, 1, nv + 1)
    vs = np.concatenate([k * 0.5, 0.5 + k[1:] * 0.5])
    u, v = np.meshgrid(us, vs)
    p, _ = superficie(u, v)
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new('UVMap')
    L = len(vs)
    pontas = [bm.verts.new(p[0].mean(0)), bm.verts.new(p[-1].mean(0))]
    g = [[bm.verts.new(p[a, b]) for b in range(cols)] for a in range(1, L - 1)]

    def face(cantos):
        f = bm.faces.new([q[0] for q in cantos])
        for l, q in zip(f.loops, cantos):
            l[uv].uv = q[1]

    at = lambda a, b: (g[a - 1][b % cols], (us[b], vs[a]))
    for a in range(1, L - 2):
        for b in range(cols):
            face([at(a, b), at(a, b + 1), at(a + 1, b + 1), at(a + 1, b)])
    for b in range(cols):
        meio = (us[b] + us[b + 1]) / 2
        face([(pontas[0], (meio, 0.0)), at(1, b + 1), at(1, b)])
        face([(pontas[1], (meio, 1.0)), at(L - 2, b), at(L - 2, b + 1)])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    return bm


def sementes():
    """pontos de quebra: miúdos perto da cintura, grandes nas pontas"""
    sorte = random.Random(23)
    pts = []
    while len(pts) < LASCAS:
        k = sorte.random() ** 0.75 * sorte.choice((-1, 1))
        v = 0.5 + 0.5 * k * 0.92
        q = Vector(corpo(np.array(sorte.random()), np.array(v)))
        q = Vector((q.x * sorte.uniform(0.35, 0.95), q.y * sorte.uniform(0.35, 0.95), q.z))
        if all((q - o).length > 0.19 for o in pts):
            pts.append(q)
    return pts


def parte(inteira):
    pts = sementes()
    for i, a in enumerate(pts):
        bm = inteira.copy()
        uv = bm.loops.layers.uv.active
        for b in sorted((q for j, q in enumerate(pts) if j != i), key=lambda q: (q - a).length):
            r = bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], dist=1e-6, plane_co=(a + b) / 2, plane_no=(b - a).normalized(), clear_outer=True)
            borda = [e for e in r['geom_cut'] if isinstance(e, bmesh.types.BMEdge) and e.is_boundary]
            if len(borda) > 2:
                novas = bmesh.ops.holes_fill(bm, edges=borda, sides=0)['faces']
                for f in novas:
                    f.material_index = 1
        if len(bm.faces) < 6:
            print('lasca vazia', i)
            continue
        bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 3])
        for f in bm.faces:
            if f.material_index == 1:
                f.smooth = False
                for l in f.loops:
                    l[uv].uv = (0.5, 0.5)
            else:
                f.smooth = True
        me = bpy.data.meshes.new(f'lasca_{i}')
        meio = sum((v.co for v in bm.verts), Vector()) / len(bm.verts)
        bmesh.ops.translate(bm, verts=bm.verts, vec=-meio)
        bm.to_mesh(me)
        aberta = sum(1 for e in bm.edges if e.is_boundary)
        if aberta:
            print('lasca', i, 'com', aberta, 'arestas abertas')
        bm.free()
        me.materials.append(MAT['casco'].mat)
        me.materials.append(MAT['corte'].mat)
        ob = bpy.data.objects.new(me.name, me)
        ob.location = meio
        cena.collection.objects.link(ob)
        pecas[me.name] = ob


normal, sup = mapas()
grava_png('cristal_normal', normal)
grava_png('cristal_sup', sup)
MAT['casco'] = n = Nos('casco')
im = imagem('sup', sup)
s = n.no('SeparateColor', {0: n.no('TexImage', {'Vector': n.no('UVMap', uv_map='UVMap').outputs[0]}, image=im).outputs[0]})
n.fecha(n.mistura(s.outputs[0], (0.006, 0.005, 0.011), (0.42, 0.40, 0.48)), s.outputs[1], 0.0)
MAT['corte'] = Nos('corte').fecha((0.02, 0.012, 0.04), 0.12, 0.0)
parte(malha())
print('triângulos', sum(len(o.data.polygons) for o in pecas.values()), 'em', len(pecas), 'lascas', flush=True)

if VER:

    def arruma(nome):
        for i, o in enumerate(pecas.values()):
            if nome == 'partido':
                o.location = o.location * 1.55

    previa({'inteiro': ((0, -7.2, 0.6), (0, 0, 0.1), 70), 'partido': ((0, -8.4, 1.0), (0, 0, 0.1), 60)}, arruma)

assar.exporta(SAIDA, 'pedra', MAT)
with open(os.path.join(SAIDA, 'pedra.json'), 'w') as arq:
    json.dump({'topo': TOPO, 'fundo': FUNDO}, arq)
print('pronto', flush=True)
