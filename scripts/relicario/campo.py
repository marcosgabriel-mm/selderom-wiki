"""Ruído, células e normal em numpy: o que os objetos sem bake usam para desenhar relevo e superfície."""
import numpy as np


def _sorte(i, semente):
    """inteiros (…, 3) -> três números de 0 a 1, sempre os mesmos"""
    i = i.astype(np.int64)
    h = (i[..., 0] * 73856093) ^ (i[..., 1] * 19349663) ^ (i[..., 2] * 83492791) ^ (semente * 2654435761)
    saida = []
    for k in range(3):
        h = (h ^ (h >> 13)) * 1274126177 & 0x7FFFFFFF
        h = h ^ (h >> 16)
        saida.append((h % 65521) / 65520.0)
    return np.stack(saida, -1).astype(np.float32)


def ruido(p, semente=0):
    """ruído de gradiente em 3D, perto de -1 a 1"""
    i = np.floor(p)
    f = (p - i).astype(np.float32)
    u = f * f * f * (f * (f * 6 - 15) + 10)
    tot = 0
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1):
                d = np.array((a, b, c), np.float32)
                g = _sorte(i + d, semente) * 2 - 1
                peso = np.prod(np.where(d == 1, u, 1 - u), -1)
                tot = tot + peso * np.sum(g * (f - d), -1)
    return tot * 1.55


def fbm(p, oitavas=5, semente=0, ganho=0.5):
    s, a, n = 0, 1.0, 0
    for k in range(oitavas):
        s = s + a * ruido(p * 2.0**k, semente + k * 17)
        n += a
        a *= ganho
    return s / n


def celulas(p, semente=0):
    """distância ao ponto mais perto e ao segundo, com um ponto por casa"""
    i = np.floor(p)
    f1 = np.full(p.shape[:-1], 9.0, np.float32)
    f2 = f1.copy()
    for a in (-1, 0, 1):
        for b in (-1, 0, 1):
            for c in (-1, 0, 1):
                q = i + np.array((a, b, c))
                d = np.linalg.norm(q + _sorte(q, semente) - p, axis=-1).astype(np.float32)
                f2 = np.where(d < f1, f1, np.minimum(f2, d))
                f1 = np.minimum(f1, d)
    return f1, f2


def passo(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def mistura(a, b, t):
    a, b = np.asarray(a, np.float32), np.asarray(b, np.float32)
    return a + (b - a) * (t[..., None] if a.ndim and a.shape[-1] == 3 else t)


def normal_plana(altura, escala):
    """normal tangente (x direita, y cima) de um mapa de altura quadrado, linha 0 embaixo"""
    dy, dx = np.gradient(altura)
    k = altura.shape[1] * escala
    n = np.stack([-dx * k, -dy * k, np.ones_like(altura)], -1)
    return n / np.linalg.norm(n, axis=-1, keepdims=True)


def rgba(v, *resto):
    """junta canais em (altura, largura, 4)"""
    v = np.stack((v, *resto), -1) if resto else v
    if v.ndim == 2:
        v = np.repeat(v[..., None], 3, -1)
    return np.concatenate([v[..., :3], np.ones((*v.shape[:2], 1))], -1).astype(np.float32)
