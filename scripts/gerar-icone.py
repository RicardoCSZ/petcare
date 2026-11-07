"""Gera o ícone do app, o ícone adaptável do Android, o favicon e a imagem da splash a partir
do logo (pata branca com coração vermelho sobre o marrom da marca).

Uso: python scripts/gerar-icone.py
"""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

RAIZ = Path(__file__).resolve().parent.parent
SAIDA = RAIZ / 'assets' / 'images'
FONTE = RAIZ / 'node_modules/@expo/vector-icons/build/vendor/react-native-vector-icons/Fonts/Ionicons.ttf'

PAW = chr(62617)
HEART = chr(62314)
# Mesmo degradê do LogoMarca: claro no alto à esquerda, escuro embaixo à direita.
CLARO = (0xA9, 0x71, 0x3D)
MEIO = (0x8B, 0x5A, 0x2B)
ESCURO = (0x5E, 0x3A, 0x1B)
CORACAO = (0xE5, 0x48, 0x4D)
BRANCO = (255, 255, 255)


def degrade(n):
    """Degradê diagonal de três cores, n x n."""
    img = Image.new('RGB', (n, n))
    px = img.load()
    for y in range(n):
        for x in range(n):
            t = (x + y) / (2 * (n - 1))
            a, b, u = (CLARO, MEIO, t / 0.5) if t < 0.5 else (MEIO, ESCURO, (t - 0.5) / 0.5)
            px[x, y] = tuple(round(a[i] + (b[i] - a[i]) * u) for i in range(3))
    return img.convert('RGBA')


def glifo(draw, char, tamanho, centro, cor):
    fonte = ImageFont.truetype(str(FONTE), tamanho)
    draw.text(centro, char, font=fonte, fill=cor, anchor='mm')


def pata(n, escala, coracao=True, cor=BRANCO):
    """Pata (com o coração na almofada) centralizada numa tela transparente n x n."""
    img = Image.new('RGBA', (n, n), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    lado = round(n * escala)
    c = n / 2
    glifo(d, PAW, lado, (c, c), cor)
    if coracao:
        # No logo o coração fica a 60% da altura da pata, com 1/3 do tamanho dela.
        caixa = img.getbbox()
        topo, base = caixa[1], caixa[3]
        y = topo + (base - topo) * 0.66
        glifo(d, HEART, round(lado * 0.32), (c, y), CORACAO)
    return img


def salvar(img, nome, tamanho=None):
    if tamanho:
        img = img.resize((tamanho, tamanho), Image.LANCZOS)
    img.save(SAIDA / nome)
    print('ok', nome, img.size)


G = 1024
fundo = degrade(G)

# Ícone principal (iOS e legado): quadrado cheio, o sistema arredonda.
salvar(Image.alpha_composite(fundo, pata(G, 0.62)), 'icon.png')

# Android adaptável: frente só com a pata dentro da zona segura (66% do centro).
salvar(fundo, 'android-icon-background.png', 512)
salvar(pata(G, 0.42), 'android-icon-foreground.png', 512)
salvar(pata(G, 0.42, coracao=False), 'android-icon-monochrome.png', 432)

# Favicon: selo arredondado como o LogoMarca.
mascara = Image.new('L', (G, G), 0)
ImageDraw.Draw(mascara).rounded_rectangle((0, 0, G - 1, G - 1), radius=round(G * 0.3), fill=255)
selo = Image.new('RGBA', (G, G), (0, 0, 0, 0))
selo.paste(Image.alpha_composite(fundo, pata(G, 0.62)), mask=mascara)
salvar(selo, 'favicon.png', 48)

# Splash: o selo sobre fundo marrom claro.
salvar(selo, 'splash-icon.png', 512)
