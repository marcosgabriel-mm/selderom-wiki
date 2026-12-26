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
import os
import random
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import assar  # noqa: E402
import gravura as g  # noqa: E402

args = sys.argv[sys.argv.index('--') + 1 :]
SAIDA = os.path.abspath(args[0])
RAPIDO = '--rapido' in args
VER = '--ver' in args
os.makedirs(SAIDA, exist_ok=True)

TILE = 1024 if RAPIDO or VER else 2048

PETALAS = 6
VAO = 0.0028  # metade da fresta entre as pétalas
FI0 = math.radians(14)  # onde cai a primeira costura: longe das saídas dos circuitos
R_IN = 0.925
Z_MED = 0.868  # tampo dos anéis: um pouco afundado na pedra
Z_PLACA = -0.075

bpy.ops.wm.read_factory_settings(use_empty=True)
cena = bpy.context.scene
cena.render.engine = 'CYCLES'
cena.cycles.device = 'CPU'

#: o pai de tudo que é o orbe; a textura usa o espaço dele, então o desenho não anda com a pose
raiz = bpy.data.objects.new('orbe', None)
cena.collection.objects.link(raiz)

# ---------------------------------------------------------------- materiais
imagens = {}


def imagem(nome, dados):
    h, w = dados.shape[:2]
    im = bpy.data.images.new(nome, w, h, alpha=True, float_buffer=True, is_data=True)
    im.pixels.foreach_set(dados.astype(np.float32).ravel())
    im.pack()
    imagens[nome] = im
    return im


class Nos:
    """atalho para montar nós sem escrever o nome de tudo"""

    def __init__(self, nome):
        self.mat = bpy.data.materials.new(nome)
        self.mat.use_nodes = True
        self.t = self.mat.node_tree
        self.t.nodes.clear()
        self.saida = self.t.nodes.new('ShaderNodeOutputMaterial')
        self.passes = {}
        self.ao = self.quina = None  # os dois que traçam raios: o bake calcula uma vez só

    def no(self, tipo, ent=None, **props):
        n = self.t.nodes.new('ShaderNode' + tipo)
        for k, v in props.items():
            setattr(n, k, v)
        for k, v in (ent or {}).items():
            self.liga(v, n.inputs[k])
        return n

    def liga(self, v, soquete):
        if isinstance(v, bpy.types.NodeSocket):
            self.t.links.new(v, soquete)
        elif isinstance(v, (tuple, list)) and len(v) == 3 and soquete.type == 'RGBA':
            soquete.default_value = (*v, 1)
        else:
            soquete.default_value = v

    def onde(self, mundo=False):
        if mundo:
            return self.no('NewGeometry').outputs['Position']
        n = self.no('TexCoord')
        n.object = raiz
        return n.outputs['Object']

    def conta(self, op, a, b=0.0, preso=False):
        return self.no('Math', {0: a, 1: b}, operation=op, use_clamp=preso).outputs[0]

    def mistura(self, fac, a, b, modo='MIX'):
        n = self.no('Mix', data_type='RGBA', blend_type=modo)
        self.liga(fac, n.inputs[0])
        self.liga(a, n.inputs[6])
        self.liga(b, n.inputs[7])
        return n.outputs[2]

    def faixa(self, v, a, b, c=0.0, d=1.0):
        return self.no('MapRange', {0: v, 1: a, 2: b, 3: c, 4: d}, interpolation_type='SMOOTHSTEP').outputs[0]

    def ruido(self, onde, escala, det=5, asp=0.55, dist=0.0):
        return self.no('TexNoise', {'Vector': onde, 'Scale': escala, 'Detail': det, 'Roughness': asp, 'Distortion': dist}).outputs[0]

    def fecha(self, cor, rug, metal, altura=None, forca=0.004, brilho=None, tinta=None):
        """monta o Principled para ver e guarda os soquetes para assar"""
        bs = self.no('BsdfPrincipled', {'Base Color': cor, 'Roughness': rug, 'Metallic': metal})
        if altura is not None:
            b = self.no('Bump', {'Height': altura, 'Distance': forca, 'Strength': 1.0})
            self.t.links.new(b.outputs[0], bs.inputs['Normal'])
        if brilho is not None:
            self.liga(self.mistura(1.0, brilho, tinta, 'MULTIPLY') if tinta else brilho, bs.inputs['Emission Color'])
            bs.inputs['Emission Strength'].default_value = 1.0
        self.bsdf = bs
        self.passes = {'cor': cor, 'rug': rug, 'metal': metal, 'brilho': brilho if brilho is not None else (0, 0, 0)}
        self.t.links.new(bs.outputs[0], self.saida.inputs[0])
        return self


def aresta(n, raio=0.012):
    """1 na quina gasta, 0 no plano: compara a normal chanfrada com a de verdade"""
    b = n.no('Bevel', {'Radius': raio}, samples=6).outputs[0]
    geo = n.no('NewGeometry').outputs['Normal']
    dot = n.no('VectorMath', {0: b, 1: geo}, operation='DOT_PRODUCT').outputs['Value']
    n.quina = n.faixa(dot, 0.995, 0.86)
    return n.quina


def fresta(n, dist=0.12):
    n.ao = n.no('AmbientOcclusion', {'Distance': dist}, samples=8).outputs['AO']
    return n.ao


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


def mat_metal(nome, claro, escuro, zinabre=None, mapa=None, escala=1.0, inverte=False):
    """metal velho: escuro na fresta, claro na quina, com risco e mancha"""
    n = Nos(nome)
    pos = n.onde()
    m = n.ruido(pos, 6 * escala, 7, 0.65, 0.5)
    f = n.ruido(pos, 60 * escala, 5, 0.7)
    risco = n.ruido(n.no('Mapping', {'Vector': pos, 'Scale': (90, 9, 40), 'Rotation': (0.4, 0.2, 0.9)}).outputs[0], 1.0, 3, 0.6)
    quina = aresta(n, 0.009 / escala)
    ao = fresta(n, 0.10 / escala)
    sujeira = n.faixa(ao, 0.92, 0.35)
    cor = n.mistura(n.faixa(m, 0.34, 0.68), escuro, claro)
    if zinabre:
        cor = n.mistura(n.conta('MULTIPLY', n.faixa(m, 0.52, 0.40), n.faixa(f, 0.40, 0.62, 0.1, 0.65)), cor, zinabre)
    cor = n.mistura(n.conta('MULTIPLY', sujeira, 0.86), cor, tuple(c * 0.10 for c in escuro))
    clara = tuple(min(1.0, c * 1.35 + 0.08) for c in claro)
    cor = n.mistura(n.conta('MULTIPLY', quina, 0.85), cor, clara)
    alt = n.conta('ADD', n.conta('MULTIPLY', f, 0.35), n.conta('MULTIPLY', risco, 0.25))
    rug = n.faixa(m, 0.3, 0.7, 0.44, 0.27)
    if mapa:
        pl = n.no('Mapping', {'Vector': pos, 'Location': (0.5, 0.5, 0), 'Scale': (0.5, 0.5, 0)}).outputs[0]
        s = n.no('SeparateColor', {0: n.no('TexImage', {'Vector': pl}, image=mapa, extension='CLIP').outputs[0]}).outputs[0]
        cor = n.mistura(n.conta('MULTIPLY', s, 0.92), cor, tuple(c * 0.05 for c in escuro))
        alt = n.conta('SUBTRACT', alt, n.conta('MULTIPLY', s, 1.6))
        rug = n.conta('ADD', rug, n.conta('MULTIPLY', s, 0.4), True)
    rug = n.conta('ADD', rug, n.conta('MULTIPLY', sujeira, 0.35), True)
    rug = n.conta('SUBTRACT', rug, n.conta('MULTIPLY', quina, 0.10), True)
    metal = n.conta('SUBTRACT', 1.0, n.conta('MULTIPLY', sujeira, 0.55), True)
    return n.fecha(cor, rug, metal, alt, 0.0025)


def mat_vidro(nome, cor, forca):
    """esmalte verde: o brilho sai na máscara, quem acende é o site"""
    n = Nos(nome)
    pos = n.onde()
    m = n.ruido(pos, 16, 6, 0.65, 1.2)
    veia = n.faixa(n.conta('ABSOLUTE', n.conta('SUBTRACT', m, 0.5)), 0.05, 0.0)
    c = n.mistura(n.faixa(m, 0.3, 0.7), tuple(x * 0.35 for x in cor), cor)
    b = n.conta('MULTIPLY', n.conta('ADD', n.faixa(m, 0.25, 0.75, 0.45, 1.0), n.conta('MULTIPLY', veia, 0.35), True), fresta(n, 0.03))
    n.fecha(c, 0.16, 0.0, m, 0.003, n.no('CombineColor', {0: b, 1: b, 2: b}).outputs[0], cor)
    n.bsdf.inputs['Emission Strength'].default_value = forca
    return n


def mat_madeira(nome, claro, escuro, tabuas=False):
    """verniz velho; `tabuas` é o tampo da mesa"""
    n = Nos(nome)
    pos = n.onde(True)
    if tabuas:
        q = n.no('Mapping', {'Vector': pos, 'Scale': (0.9, 7.0, 1.0), 'Rotation': (0, 0, 0.35)}).outputs[0]
        br = n.no('TexBrick', {'Vector': n.no('Mapping', {'Vector': pos, 'Rotation': (0, 0, 0.35)}).outputs[0], 'Scale': 1.0, 'Mortar Size': 0.006, 'Mortar Smooth': 0.3, 'Brick Width': 3.2, 'Row Height': 0.62, 'Color1': (0.2, 0.2, 0.2), 'Color2': (0.9, 0.9, 0.9), 'Mortar': (0, 0, 0)})
        junta, tom = br.outputs['Fac'], br.outputs['Color']
    else:
        q = n.no('Mapping', {'Vector': pos, 'Scale': (2.2, 2.2, 14.0)}).outputs[0]
        junta, tom = 0.0, (0.55, 0.55, 0.55)
    veio = n.ruido(q, 3.2, 9, 0.62, 1.8)
    poro = n.ruido(q, 26, 4, 0.6)
    cor = n.mistura(n.faixa(veio, 0.3, 0.7), escuro, claro)
    cor = n.mistura(0.4, cor, tom, 'MULTIPLY')
    cor = n.mistura(n.conta('MULTIPLY', n.faixa(poro, 0.54, 0.7), 0.7), cor, tuple(c * 0.25 for c in escuro))
    quina = aresta(n, 0.02)
    ao = fresta(n, 1.1 if tabuas else 0.3)
    cor = n.mistura(n.conta('MULTIPLY', n.faixa(ao, 0.97, 0.3), 0.9), cor, tuple(c * 0.12 for c in escuro))
    cor = n.mistura(n.conta('MULTIPLY', quina, 0.5), cor, tuple(min(1, c * 1.9) for c in claro))
    cor = n.mistura(junta, cor, (0.002, 0.002, 0.002))
    alt = n.conta('SUBTRACT', n.conta('MULTIPLY', veio, 0.5), n.conta('ADD', n.conta('MULTIPLY', poro, 0.4), n.conta('MULTIPLY', junta, 3.0)))
    if not tabuas:
        alt = n.conta('MULTIPLY', poro, -0.6)
    rug = n.conta('ADD', n.faixa(veio, 0.3, 0.7, 0.34, 0.52), n.conta('MULTIPLY', junta, 0.4), True)
    return n.fecha(cor, rug, 0.0, alt, 0.004 if tabuas else 0.0014)


print('gravura…', flush=True)
c = g.casca(TILE)
um = np.ones_like(c['sulco'])
IM_CASCA = imagem('casca_desenho', np.stack([c['sulco'], c['sujo'], c['linha'], um], -1))
p = g.placa(1024 if RAPIDO or VER else 2048)
IM_PLACA = imagem('placa_desenho', np.stack([p, p, p, np.ones_like(p)], -1))

LATAO = ((0.62, 0.40, 0.155), (0.21, 0.115, 0.036))
FERRO = ((0.115, 0.115, 0.105), (0.032, 0.034, 0.032))
MAT = {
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


# ---------------------------------------------------------------- malhas
class Malha:
    """vai juntando pedaços; cada face lembra o material"""

    def __init__(self):
        self.v, self.f, self.m = [], [], []

    def poe(self, vs, fs, mat, mtx=None):
        k = len(self.v)
        self.v += [tuple(mtx @ Vector(v)) if mtx else tuple(v) for v in vs]
        self.f += [tuple(i + k for i in f) for f in fs]
        self.m += [mat] * len(fs)

    def torno(self, perfil, mat, n=96, fecha=True, a0=0.0, a1=2 * math.pi):
        """gira um perfil [(raio, z), ...] em volta de Z; perfil em sentido anti-horário"""
        volta = abs(a1 - a0 - 2 * math.pi) < 1e-6
        k = len(perfil)
        cols = n if volta else n + 1
        vs = [(r * math.cos(a), r * math.sin(a), z) for a in (a0 + (a1 - a0) * i / n for i in range(cols)) for r, z in perfil]
        fs = []
        for i in range(n):
            j = (i + 1) % cols
            for q in range(k if fecha else k - 1):
                w = (q + 1) % k
                fs.append((i * k + q, j * k + q, j * k + w, i * k + w))
        if not volta and fecha:
            fs += [tuple(range(k)), tuple(reversed([(cols - 1) * k + q for q in range(k)]))]
        self.poe(vs, fs, mat)

    def disco(self, raio, z, mat, n=96, cima=True):
        vs = [(0, 0, z)] + [(raio * math.cos(2 * math.pi * i / n), raio * math.sin(2 * math.pi * i / n), z) for i in range(n)]
        fs = [(0, 1 + i, 1 + (i + 1) % n) if cima else (0, 1 + (i + 1) % n, 1 + i) for i in range(n)]
        self.poe(vs, fs, mat)

    def barra(self, a, b, larg, alt, mat, cima=(0, 0, 1), ponta=0.0):
        """caixa deitada de a até b; `ponta` afina o topo"""
        a, b = Vector(a), Vector(b)
        d = (b - a).normalized()
        u = Vector(cima)
        lado = d.cross(u).normalized() * larg / 2
        t = 1 - ponta
        vs = [a - lado, a + lado, b + lado, b - lado]
        vs += [q + u * alt for q in (a - lado * t, a + lado * t, b + lado * t, b - lado * t)]
        self.poe(vs, [(0, 1, 2, 3), (4, 7, 6, 5), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)], mat)

    def tubo(self, pts, raios, mat, n=10, achata=1.0):
        """varre um círculo ao longo de um caminho plano no próprio espaço"""
        pts = [Vector(p) for p in pts]
        ref = None
        vs, fs = [], []
        for i, p in enumerate(pts):
            d = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
            if ref is None:
                ref = d.orthogonal().normalized()
            ref = (ref - d * ref.dot(d)).normalized()
            bi = d.cross(ref)
            for k in range(n):
                a = 2 * math.pi * k / n
                vs.append(p + (ref * math.cos(a) + bi * math.sin(a) * achata) * raios[i])
        for i in range(len(pts) - 1):
            for k in range(n):
                j = (k + 1) % n
                fs.append((i * n + k, i * n + j, (i + 1) * n + j, (i + 1) * n + k))
        fs += [tuple(reversed(range(n))), tuple((len(pts) - 1) * n + k for k in range(n))]
        self.poe(vs, fs, mat)

    def bola(self, centro, raio, mat, n=12, m=7, achata=1.0):
        c = Vector(centro)
        vs = [c + Vector((0, 0, raio * achata))]
        for i in range(1, m):
            t = math.pi * i / m
            vs += [c + Vector((raio * math.sin(t) * math.cos(2 * math.pi * k / n), raio * math.sin(t) * math.sin(2 * math.pi * k / n), raio * math.cos(t) * achata)) for k in range(n)]
        vs.append(c - Vector((0, 0, raio * achata)))
        fs = [(0, 1 + k, 1 + (k + 1) % n) for k in range(n)]
        for i in range(m - 2):
            a, b = 1 + i * n, 1 + (i + 1) * n
            fs += [(a + k, b + k, b + (k + 1) % n, a + (k + 1) % n) for k in range(n)]
        a = 1 + (m - 2) * n
        fs += [(a + (k + 1) % n, a + k, len(vs) - 1) for k in range(n)]
        self.poe(vs, fs, mat)

    def engrenagem(self, dentes, raio, alt, mat, z=0.0, raios=5, furo=0.035, fase=0.0):
        """disco dentado com raios; a fase é o ângulo do meio de um dente"""
        passo = 2 * math.pi / dentes
        mod = raio * 2 / dentes
        fora = []
        for i in range(dentes):
            a = fase + i * passo
            for da, r in ((-0.27, -1.05), (-0.13, 0.92), (0.13, 0.92), (0.27, -1.05)):
                fora.append((a + da * passo, raio + r * mod))
        k = len(fora)
        dentro = raio - mod * 2.6
        aneis = [[(r * math.cos(a), r * math.sin(a), q) for a, r in fora] for q in (z, z + alt)]
        aneis += [[(dentro * math.cos(a), dentro * math.sin(a), q) for a, _ in fora] for q in (z, z + alt)]
        vs = [v for a in aneis for v in a]
        fs = []
        for i in range(k):
            j = (i + 1) % k
            fs += [(i, j, k + j, k + i), (k + i, k + j, 3 * k + j, 3 * k + i), (2 * k + j, 2 * k + i, 3 * k + i, 3 * k + j), (j, i, 2 * k + i, 2 * k + j)]
        self.poe(vs, fs, mat)
        if raios:
            for i in range(raios):
                a = 2 * math.pi * i / raios
                d = Vector((math.cos(a), math.sin(a), 0))
                self.barra(d * furo * 1.2 + Vector((0, 0, z + alt * 0.18)), d * (dentro + 0.004) + Vector((0, 0, z + alt * 0.18)), mod * 2.6, alt * 0.6, mat)
            self.torno([(furo * 0.55, z), (furo * 1.9, z), (furo * 1.9, z + alt * 1.1), (furo * 1.5, z + alt * 1.35), (furo * 0.55, z + alt * 1.35)], mat, 32)

    def objeto(self, nome, origem=(0, 0, 0), chanfro=0.004, angulo=32, cima=(0, 0, 1), medalhao=False):
        me = bpy.data.meshes.new(nome)
        o = Vector(origem)
        me.from_pydata([Vector(v) - o for v in self.v], [], self.f)
        nomes = sorted(set(self.m))
        for n in nomes:
            me.materials.append(MAT[n].mat)
        me.polygons.foreach_set('material_index', [nomes.index(m) for m in self.m])
        bm = bmesh.new()
        bm.from_mesh(me)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        # o esmalte é uma folha solta: sem isto o Blender pode virá-la para baixo
        for f in bm.faces:
            if nomes[f.material_index] == 'vidro' and f.normal.dot(Vector(cima)) < -0.5:
                f.normal_flip()
        bm.to_mesh(me)
        bm.free()
        ob = bpy.data.objects.new(nome, me)
        ob.location = o
        cena.collection.objects.link(ob)
        if chanfro:
            b = ob.modifiers.new('chanfro', 'BEVEL')
            b.width, b.segments, b.limit_method, b.angle_limit = chanfro, 1, 'ANGLE', math.radians(angulo)
            b.harden_normals = True
            b.use_clamp_overlap = True
        acaba(ob, angulo)
        if medalhao:
            de_cima(ob)
        return ob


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


def acaba(ob, angulo=32):
    """aplica modificadores e deixa a normal lisa, com quina onde a dobra é forte"""
    dep = bpy.context.evaluated_depsgraph_get()
    novo = bpy.data.meshes.new_from_object(ob.evaluated_get(dep))
    ob.modifiers.clear()
    ob.data = novo
    novo.name = ob.name
    novo.shade_smooth()
    novo.set_sharp_from_angle(angle=math.radians(angulo + 14))
    if not novo.uv_layers:
        novo.uv_layers.new(name='UVMap')


pecas = {}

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
    pecas['moldura'] = m.objeto('moldura', (0, 0, Z_MED), 0.0022, medalhao=True)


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
    pecas[nome] = m.objeto(nome, (0, 0, Z_MED), 0.0018, medalhao=True)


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


def luzes():
    w = bpy.data.worlds.new('w')
    cena.world = w
    w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (0.012, 0.014, 0.016, 1)
    for nome, onde, tam, forca, cor in (
        ('chave', (3.2, -3.4, 4.2), 1.2, 420, (1.0, 0.80, 0.55)),
        ('contra', (-3.6, 3.0, 2.6), 2.4, 230, (0.62, 0.80, 1.0)),
        ('frente', (-3.0, -4.6, 1.0), 2.6, 60, (1.0, 0.86, 0.7)),
    ):
        l = bpy.data.lights.new(nome, 'AREA')
        l.size, l.energy, l.color = tam, forca, cor
        o = bpy.data.objects.new(nome, l)
        o.location = onde
        o.rotation_euler = (-Vector(onde)).to_track_quat('-Z', 'Y').to_euler()
        cena.collection.objects.link(o)
    cam = bpy.data.cameras.new('c')
    cam.lens = 70
    o = bpy.data.objects.new('c', cam)
    cena.collection.objects.link(o)
    cena.camera = o
    return o


def mira(cam, onde, alvo=(0, 0, 0), lente=70):
    cam.location = onde
    cam.data.lens = lente
    cam.rotation_euler = (Vector(alvo) - Vector(onde)).to_track_quat('-Z', 'Y').to_euler()


if VER:
    cam = luzes()
    lado = 640
    cena.render.resolution_x = cena.render.resolution_y = lado
    cena.cycles.samples = 14
    cena.cycles.max_bounces = 3
    cena.cycles.use_denoising = True
    cena.view_settings.view_transform = 'AgX'
    eixo = POSE.to_3x3() @ Vector((0, 0, 1))
    vistas = {
        'fechado': (0, 0, (0, -6.6, 0.5), (0, 0, -0.18), 70),
        'medalhao': (0, 0, tuple(eixo * 3.0), tuple(eixo * 0.86), 95),
        'aberto': (math.radians(74), 0.36, (0, -7.2, 2.6), (0, 0, 0.15), 60),
        'dentro': (math.radians(74), 0.36, (0.4, -3.4, 3.4), (0, 0, 0.3), 50),
    }
    so = [a[5:].split(',') for a in args if a.startswith('--so=')]
    for nome, (ab, alto, onde, alvo, lente) in vistas.items():
        if so and nome not in so[0]:
            continue
        pose(ab, alto)
        mira(cam, onde, alvo, lente)
        cena.render.filepath = os.path.join(SAIDA, f'ver-{nome}.png')
        bpy.ops.render.render(write_still=True)
    sys.exit(0)

pose(inclina=False)
assar.tudo(SAIDA, cena, pecas, MAT, c, RAPIDO)
# do espaço do objeto no site (y = eixo do medalhão) para a pose da foto
volta = Matrix(((1, 0, 0), (0, 0, -1), (0, 1, 0)))  # site -> Blender
R = P @ volta
with open(os.path.join(SAIDA, 'orbe.json'), 'w') as arq:
    json.dump({'pose': [round(R[i][j], 5) for j in range(3) for i in range(3)], 'saidas': [round(x, 5) for x in g.SAIDAS]}, arq)
print('pronto', flush=True)
