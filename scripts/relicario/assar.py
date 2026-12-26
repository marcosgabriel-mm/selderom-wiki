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


def seleciona(obs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]


def abre_uv(obs, pesos, margem, livre):
    """abre as faces dos materiais livres (os outros trazem uv próprio), acerta a densidade de cada peça e empacota tudo junto"""
    seleciona(obs)
    for o in obs:
        nomes = [m.name for m in o.data.materials]
        me = o.data
        sel = np.array([livre(nomes[p.material_index]) for p in me.polygons])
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


def copia_uv(de, para, livre):
    a, b = de.data, para.data
    assert len(a.loops) == len(b.loops), (de.name, para.name)
    nomes = [m.name for m in b.materials]
    ua, ub = a.uv_layers[0].data, b.uv_layers[0].data
    for p in b.polygons:
        if livre(nomes[p.material_index]):
            for i in p.loop_indices:
                ub[i].uv = ua[i].uv


def tudo(saida, nome, cena, pecas, MAT, rapido, lados, destino=None, abre=(), proprias=(), gemeas=None, peso=None, luz=(), sem=()):
    """
    lados: {imagem: (largura, altura)} · destino(material) -> imagem · abre: [(peças, margem)] que dividem uma imagem
    proprias: imagens cujo uv já vem pronto · gemeas: {peça: [cópias]} · luz: imagens com máscara de brilho
    sem: peças e materiais que o site desenha sozinho, sem textura
    """
    q = 4 if rapido else 1
    lados = {k: (w // q, h // q) for k, (w, h) in lados.items()}
    destino = destino or (lambda _: next(iter(lados)))
    livre = lambda m: m not in sem and destino(m) not in proprias
    for obs, margem in abre:
        abre_uv(obs, peso or {}, margem, livre)
    for de, para in (gemeas or {}).items():
        for n in para:
            copia_uv(pecas[de], pecas[n], livre)

    cena.cycles.use_denoising = False
    cena.render.bake.margin = max(4, 16 // q)
    cena.render.bake.use_clear = False
    irmas = {n for v in (gemeas or {}).values() for n in v}
    # a cópia que tem uv próprio (a casca de cada pétala) também é assada
    alvo_obs = [o for n, o in pecas.items() if n not in sem and (n not in irmas or any(destino(m.name) in proprias for m in o.data.materials))]
    usados = [m for n, m in MAT.items() if n not in sem]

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
    if luz:
        brilhos = assa('cor', 4)
        for k in brilhos:
            brilhos[k].name = f'{k}_luz'
        prontos.append({k: v for k, v in brilhos.items() if k in luz})
    for grupo in prontos:
        for im in grupo.values():
            im.filepath_raw = os.path.join(saida, f'{im.name}.png')
            im.file_format = 'PNG'
            im.save()
    exporta(saida, nome, MAT)


def exporta(saida, nome, MAT):
    # no arquivo final cada material é só um nome; as texturas o site põe
    for m in MAT.values():
        m.t.nodes.clear()
        m.mat.use_nodes = False
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.export_scene.gltf(
        filepath=os.path.join(saida, f'{nome}.glb'), export_format='GLB', use_selection=False, export_yup=True, export_apply=False,
        export_materials='EXPORT', export_image_format='NONE', export_extras=True, export_tangents=False, export_animations=False, export_cameras=False, export_lights=False,
    )
