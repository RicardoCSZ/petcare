"""Gera o ícone do app, o ícone adaptável do Android, o favicon e a imagem da splash a partir
da arte da marca (cachorro e gato com o coração vermelho), em assets/images/marca.png.

Para trocar a arte por um SVG exportado do Photoshop (camadas como PNG embutidas), passe o
arquivo: as camadas são juntas, recortadas e salvas em marca.png antes de gerar o resto. A última
camada (o coração) também sai sozinha em marca-coracao.png, e as outras em marca-bichos.png,
para o LogoMarca animar o coração.

Uso: python scripts/gerar-icone.py [arte.svg]
"""
import base64
import io
import re
import sys
from pathlib import Path

from PIL import Image

RAIZ = Path(__file__).resolve().parent.parent
SAIDA = RAIZ / 'assets' / 'images'
MARCA = SAIDA / 'marca.png'
BRANCO = (255, 255, 255, 255)


def importar_svg(caminho):
    """Junta as camadas PNG de um SVG do Photoshop (<image> + <use>) num PNG transparente recortado."""
    s = Path(caminho).read_text(encoding='utf-8')
    imagens = {
        i: Image.open(io.BytesIO(base64.b64decode(d))).convert('RGBA')
        for i, d in re.findall(r'id="([^"]+)"\s+href="data:image/png;base64,([A-Za-z0-9+/=]+)"', s)
    }
    largura, altura = (int(v) for v in re.search(r'viewBox="0 0 (\d+) (\d+)"', s).groups())
    camadas = []
    for uso in re.findall(r'<use [^>]*>', s):
        nome = uso.split('id="')[1].split('"')[0]
        if nome.lower() == 'background':
            continue  # O fundo branco do Photoshop sai; cada saída escolhe o seu.
        img = imagens[re.search(r'href="#([^"]+)"', uso).group(1)]
        m = re.search(r'matrix\(([\d.]+),0,0,([\d.]+),([\d.-]+),([\d.-]+)\)', uso)
        if m:
            esc, _, x, y = (float(v) for v in m.groups())
            img = img.resize((round(img.width * esc), round(img.height * esc)), Image.LANCZOS)
        else:
            x = float(re.search(r'x="([\d.-]+)"', uso).group(1))
            y = float(re.search(r'y="([\d.-]+)"', uso).group(1))
        camada = Image.new('RGBA', (largura, altura), (0, 0, 0, 0))
        camada.alpha_composite(img, (round(x), round(y)))
        camadas.append(camada)
    tela = Image.new('RGBA', (largura, altura), (0, 0, 0, 0))
    for camada in camadas:
        tela.alpha_composite(camada)
    caixa = tela.getbbox()
    tela.crop(caixa).save(MARCA)
    print('ok marca.png', tela.crop(caixa).size)
    bichos = Image.new('RGBA', (largura, altura), (0, 0, 0, 0))
    for camada in camadas[:-1]:
        bichos.alpha_composite(camada)
    bichos.crop(caixa).save(SAIDA / 'marca-bichos.png')
    coracao = camadas[-1].crop(caixa)
    coracao.save(SAIDA / 'marca-coracao.png')
    # Centro do coração em % da arte: é a origem da batida no LogoMarca.
    c = coracao.getbbox()
    print('coracao centro %', round((c[0] + c[2]) / 2 / coracao.width * 100, 1), round((c[1] + c[3]) / 2 / coracao.height * 100, 1))


def centralizar(arte, lado, largura_rel, fundo=(0, 0, 0, 0)):
    """Arte centralizada numa tela quadrada, ocupando largura_rel da largura."""
    tela = Image.new('RGBA', (lado, lado), fundo)
    w = round(lado * largura_rel)
    h = round(arte.height * w / arte.width)
    tela.alpha_composite(arte.resize((w, h), Image.LANCZOS), ((lado - w) // 2, (lado - h) // 2))
    return tela


def salvar(img, nome):
    img.save(SAIDA / nome)
    print('ok', nome, img.size)


if len(sys.argv) > 1:
    importar_svg(sys.argv[1])
arte = Image.open(MARCA).convert('RGBA')

# Ícone principal (iOS e legado): fundo branco cheio, o sistema arredonda os cantos.
salvar(centralizar(arte, 1024, 0.84, BRANCO), 'icon.png')

# Android adaptável: a arte é larga, então fica menor para caber no círculo da zona segura.
salvar(Image.new('RGBA', (512, 512), BRANCO), 'android-icon-background.png')
salvar(centralizar(arte, 512, 0.56), 'android-icon-foreground.png')
# Monocromático (ícones temáticos): só a silhueta, o sistema pinta.
silhueta = Image.new('RGBA', arte.size, BRANCO)
silhueta.putalpha(arte.getchannel('A'))
salvar(centralizar(silhueta, 432, 0.56), 'android-icon-monochrome.png')

salvar(centralizar(arte, 48, 0.96, BRANCO), 'favicon.png')
salvar(centralizar(arte, 512, 1), 'splash-icon.png')
