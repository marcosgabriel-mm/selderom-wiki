"""
O tampo vazio que os objetos dividem (public/relicario/comum/).

    blender -b --factory-startup -P scripts/relicario/mesa.py -- /tmp/mesa
    node scripts/relicario.mjs comum /tmp/mesa
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import assar  # noqa: E402
from oficina import *  # noqa: E402, F403

LADO = 9.3
MAT['mesa'] = mat_madeira('mesa', (0.085, 0.045, 0.026), (0.022, 0.011, 0.007), tabuas=True)
m = Malha()
h = LADO / 2
m.poe([(-h, -h, 0), (h, -h, 0), (h, h, 0), (-h, h, 0)], [(0, 1, 2, 3)], 'mesa')
ob = pecas['mesa'] = m.objeto('mesa', (0, 0, 0), 0)
uv = ob.data.uv_layers[0].data
for l in ob.data.loops:
    v = ob.data.vertices[l.vertex_index].co
    uv[l.index].uv = (0.5 + v.x / LADO, 0.5 + v.y / LADO)
assar.tudo(SAIDA, 'mesa', cena, pecas, MAT, False, lados={'mesa': (2048, 2048)}, proprias=('mesa',))
os.remove(os.path.join(SAIDA, 'mesa.glb'))
print('pronto', flush=True)
