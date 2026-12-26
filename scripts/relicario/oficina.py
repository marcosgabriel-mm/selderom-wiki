"""
A oficina: o que todo objeto do relicário usa no Blender. Nós de material, malhas, luz da prévia e o bake.

O script do objeto faz `from oficina import *`, enche `MAT` e `pecas`, e chama `previa()` ou `assar.tudo()`.
"""
import math
import os
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

args = sys.argv[sys.argv.index('--') + 1 :]
SAIDA = os.path.abspath(args[0])
RAPIDO = '--rapido' in args
VER = '--ver' in args
os.makedirs(SAIDA, exist_ok=True)

#: materiais (Nos) e peças (objetos do Blender) do objeto da vez, por nome
MAT = {}
pecas = {}

bpy.ops.wm.read_factory_settings(use_empty=True)
cena = bpy.context.scene
cena.render.engine = 'CYCLES'
cena.cycles.device = 'CPU'

#: o pai de tudo que se pega na mão; a textura usa o espaço dele, então o desenho não anda com a pose
raiz = bpy.data.objects.new('raiz', None)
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


def grava_png(nome, v):
    """matriz (altura, largura, 4), de baixo para cima, vira PNG de números na pasta de saída"""
    h, w = v.shape[:2]
    im = bpy.data.images.new(nome, w, h, alpha=False, is_data=True)
    im.pixels.foreach_set(v.astype(np.float32).ravel())
    im.filepath_raw, im.file_format = os.path.join(SAIDA, f'{nome}.png'), 'PNG'
    im.save()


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


LATAO = ((0.62, 0.40, 0.155), (0.21, 0.115, 0.036))
FERRO = ((0.115, 0.115, 0.105), (0.032, 0.034, 0.032))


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

    def objeto(self, nome, origem=(0, 0, 0), chanfro=0.004, angulo=32, cima=(0, 0, 1), depois=None):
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
        if depois:
            depois(ob)
        return ob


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


def previa(vistas, arruma=lambda nome: None, lado=640, amostras=14):
    """--ver: renderiza as vistas {nome: (onde, alvo, lente)} e sai"""
    cam = luzes()
    cena.render.resolution_x = cena.render.resolution_y = lado
    cena.cycles.samples = amostras
    cena.cycles.max_bounces = 3
    cena.cycles.use_denoising = True
    cena.view_settings.view_transform = 'AgX'
    so = [a[5:].split(',') for a in args if a.startswith('--so=')]
    for nome, (onde, alvo, lente) in vistas.items():
        if so and nome not in so[0]:
            continue
        arruma(nome)
        mira(cam, onde, alvo, lente)
        cena.render.filepath = os.path.join(SAIDA, f'ver-{nome}.png')
        bpy.ops.render.render(write_still=True)
    sys.exit(0)
