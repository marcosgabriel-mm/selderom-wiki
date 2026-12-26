"""
Do modelo ao que o site baixa: abre os uv, assa cor, relevo e superfície em poucas imagens e exporta o glb.

Os dois nós caros (quina gasta e fresta) traçam raios. Eles são assados uma vez, viram imagem, e os
outros mapas leem dessa imagem com quatro amostras.
"""
import math
import os
import time

import bpy
import numpy as np

#: em qual imagem cada material cai; o núcleo não tem textura, é o shader do site
DESTINO = {'casca': 'casca', 'madeira': 'base', 'bronze': 'base', 'mesa': 'mesa'}
#: peças repetidas usam o uv (e a pintura) da primeira
GEMEAS = {'petala_0': [f'petala_{k}' for k in range(1, 6)], 'planeta_0': ['planeta_1', 'planeta_2'], 'pinhao_0': [f'pinhao_{k}' for k in range(1, 6)]}
#: quantos texels por área cada peça merece: o medalhão é visto de perto
PESO = {'moldura': 1.0, 'anel_a': 0.9, 'anel_b': 0.9, 'anel_c': 0.9, 'petala_0': 0.62, 'bacia': 0.4, 'placa': 1.0, 'sol': 1.2, 'planeta_0': 1.4, 'coroa': 1.2, 'pinhao_0': 1.4} | {f'selo_{k}': 1.5 for k in range(6)}


def destino(nome):
    return 'med' if nome.startswith('med_') else DESTINO.get(nome, 'mec')


def seleciona(obs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]


def abre_uv(obs, pesos, margem):
    """abre as faces que não são da casca, acerta a densidade de cada peça e empacota tudo junto"""
    seleciona(obs)
    for o in obs:
        nomes = [m.name for m in o.data.materials]
        me = o.data
        sel = np.array([destino(nomes[p.material_index]) in ('mec', 'base') for p in me.polygons])
        me.polygons.foreach_set('select', sel)
        vs, es = np.zeros(len(me.vertices), bool), np.zeros(len(me.edges), bool)
        for p in me.polygons:
            if sel[p.index]:
                vs[list(p.vertices)] = True
                es[[me.loops[i].edge_index for i in p.loop_indices]] = True
        me.vertices.foreach_set('select', vs)
        me.edges.foreach_set('select', es)
    bpy.context.scene.tool_settings.mesh_select_mode = (False, False, True)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(58), island_margin=0.0, area_weight=0.0, correct_aspect=True)
    bpy.ops.object.mode_set(mode='OBJECT')
    for o in obs:
        me = o.data
        uv = np.zeros(len(me.loops) * 2, np.float32)
        me.uv_layers[0].data.foreach_get('uv', uv)
        uv = uv.reshape(-1, 2)
        au = a3 = 0.0
        meus = []
        for p in me.polygons:
            if not p.select:
                continue
            q = uv[list(p.loop_indices)]
            au += abs(float(np.sum(q[:, 0] * np.roll(q[:, 1], -1) - q[:, 1] * np.roll(q[:, 0], -1)))) / 2
            a3 += p.area
            meus += p.loop_indices
        uv[meus] *= pesos.get(o.name, 1.0) * math.sqrt(a3 / max(au, 1e-12)) * 0.05
        me.uv_layers[0].data.foreach_set('uv', uv.ravel())
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.pack_islands(rotate=True, scale=True, margin_method='FRACTION', margin=margem, shape_method='AABB')
    bpy.ops.object.mode_set(mode='OBJECT')


def copia_uv(de, para):
    a, b = de.data, para.data
    assert len(a.loops) == len(b.loops), (de.name, para.name)
    nomes = [m.name for m in b.materials]
    ua, ub = a.uv_layers[0].data, b.uv_layers[0].data
    for p in b.polygons:
        if nomes[p.material_index] != 'casca':
            for i in p.loop_indices:
                ub[i].uv = ua[i].uv


def tudo(saida, cena, pecas, MAT, desenho, rapido):
    q = 4 if rapido else 1
    lados = {'casca': (4096 // q, 2048 // q), 'mec': (3072 // q, 3072 // q), 'med': (2048 // q, 2048 // q), 'base': (2048 // q, 2048 // q), 'mesa': (1024 // q, 1024 // q)}
    irmas = {n for v in GEMEAS.values() for n in v}
    unicas = [o for n, o in pecas.items() if n not in irmas and n not in ('nucleo', 'suporte', 'mesa')]
    abre_uv(unicas, PESO, 0.0016)
    abre_uv([pecas['suporte']], {}, 0.003)
    for de, para in GEMEAS.items():
        for n in para:
            copia_uv(pecas[de], pecas[n])

    cena.cycles.use_denoising = False
    cena.render.bake.margin = max(4, 16 // q)
    cena.render.bake.use_clear = False
    casca = [o for n, o in pecas.items() if n.startswith('petala') or n == 'bacia']
    alvo_obs = list(dict.fromkeys(unicas + casca + [pecas['suporte'], pecas['mesa']]))
    usados = [m for n, m in MAT.items() if n != 'nucleo']

    def assa(passe, amostras, tipo='EMIT', srgb=False, fundo=(0, 0, 0, 1), menor=1):
        ims = {}
        for k, (w, h) in lados.items():
            im = bpy.data.images.new(f'{k}_{passe}', w // menor, h // menor, alpha=False)
            im.colorspace_settings.name = 'sRGB' if srgb else 'Non-Color'
            im.generated_color = fundo
            ims[k] = im
        for m in usados:
            n = m.t.nodes.get('alvo') or m.no('TexImage')
            n.name = 'alvo'
            n.image = ims[destino(m.mat.name)]
            m.t.nodes.active = n
            for x in m.t.nodes:
                x.select = x is n
            if tipo == 'EMIT':
                e = m.no('Emission')
                m.liga(passe_de(m, passe), e.inputs[0])
                m.t.links.new(e.outputs[0], m.saida.inputs[0])
            else:
                m.t.links.new(m.bsdf.outputs[0], m.saida.inputs[0])
        cena.cycles.samples = amostras
        seleciona(alvo_obs)
        t0 = time.time()
        bpy.ops.object.bake(type=tipo)
        print('assado', passe, round(time.time() - t0), 's', flush=True)
        return ims

    def passe_de(m, passe):
        if passe == 'raios':
            return m.no('CombineColor', {0: m.ao if m.ao else 1.0, 1: m.quina if m.quina else 0.0, 2: 0.0}).outputs[0]
        if passe == 'cor':
            return m.passes['cor']
        # superfície: oclusão, aspereza, metal (a ordem do glTF)
        return m.no('CombineColor', {0: m.ao if m.ao else 1.0, 1: m.passes['rug'], 2: m.passes['metal']}).outputs[0]

    raios = assa('raios', 4 if rapido else 10, menor=2)
    for m in usados:
        t = m.no('TexImage', {'Vector': m.no('UVMap', uv_map='UVMap').outputs[0]}, image=raios[destino(m.mat.name)])
        s = m.no('SeparateColor', {0: t.outputs[0]})
        for velho, novo in ((m.ao, s.outputs[0]), (m.quina, s.outputs[1])):
            if velho:
                for l in list(velho.links):
                    m.t.links.new(novo, l.to_socket)
        m.ao, m.quina = m.ao and s.outputs[0], m.quina and s.outputs[1]

    prontos = [assa('cor', 4, srgb=True), assa('sup', 4, fundo=(1, 0.5, 0, 1)), assa('normal', 4, 'NORMAL', fundo=(0.5, 0.5, 1, 1))]
    # brilho do esmalte: só a máscara, em cinza
    for m in usados:
        m.passes['cor'] = m.passes['brilho'] if m.mat.name.endswith(('vidro', 'canal')) else (0, 0, 0)
    luz = assa('cor', 4)
    for k in ('casca', 'base', 'mesa'):
        bpy.data.images.remove(luz.pop(k))
    for k in luz:
        luz[k].name = f'{k}_luz'
    prontos.append(luz)
    for grupo in prontos:
        for im in grupo.values():
            im.filepath_raw = os.path.join(saida, f'{im.name}.png')
            im.file_format = 'PNG'
            im.save()
    # a luz dos circuitos vem direto do desenho: linha, halo e a hora em que ela chega
    h, w = desenho['linha'].shape
    v = np.ones((h, w, 4), np.float32)
    v[..., 0], v[..., 1] = desenho['linha'], desenho['halo']
    v[..., 2] = np.where(desenho['halo'] > 0.004, desenho['tempo'], 0)
    im = bpy.data.images.new('casca_luz', w, h, alpha=False, is_data=True)
    im.pixels.foreach_set(v.ravel())
    im.filepath_raw, im.file_format = os.path.join(saida, 'casca_luz.png'), 'PNG'
    im.save()

    # no arquivo final cada material é só um nome; as texturas o site põe
    for m in MAT.values():
        m.t.nodes.clear()
        m.mat.use_nodes = False
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.export_scene.gltf(
        filepath=os.path.join(saida, 'orbe.glb'), export_format='GLB', use_selection=False, export_yup=True, export_apply=False,
        export_materials='EXPORT', export_image_format='NONE', export_extras=True, export_tangents=False, export_animations=False, export_cameras=False, export_lights=False,
    )
