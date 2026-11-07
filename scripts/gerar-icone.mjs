// Gera o ícone do app, o ícone adaptável do Android, o favicon, a imagem da splash e a marca
// usada no LogoMarca a partir de assets/images/marca.svg (cachorro e gato com os rabos
// formando um coração, em branco sobre o marrom da marca).
//
// Uso: npm run icone
import { Resvg } from '@resvg/resvg-js';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const pasta = fileURLToPath(new URL('../assets/images/', import.meta.url));
const marca = readFileSync(pasta + 'marca.svg', 'utf8')
  .replace(/^[\s\S]*?<svg[^>]*>/, '')
  .replace(/<\/svg>\s*$/, '');

/** Tira um elemento da marca pelo id (o coração vermelho ou a orelha com contorno marrom). */
const sem = (svg, id) => svg.replace(new RegExp(`<path id="${id}"[^>]*/>`), '');

// Mesmo degradê do LogoMarca: claro no alto à esquerda, escuro embaixo à direita.
const DEGRADE = `<defs><linearGradient id="g" x1="0.1" y1="0" x2="0.9" y2="1">
  <stop offset="0" stop-color="#A9713D"/><stop offset="0.5" stop-color="#8B5A2B"/><stop offset="1" stop-color="#5E3A1B"/>
</linearGradient></defs>`;

/** Marca escalada em torno do centro; o desenho fica um pouco abaixo do meio, então sobe um tanto. */
const grupo = (conteudo, escala) =>
  `<g transform="translate(512 512) scale(${escala}) translate(-512 -532)">${conteudo}</g>`;

function salvar(nome, corpo, lado) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">${corpo}</svg>`;
  const png = new Resvg(svg, { fitTo: { mode: 'width', value: lado } }).render().asPng();
  writeFileSync(pasta + nome, png);
  console.log('ok', nome, lado);
}

const fundo = `${DEGRADE}<rect width="1024" height="1024" fill="url(#g)"/>`;
const selo = `${DEGRADE}<rect width="1024" height="1024" rx="307" fill="url(#g)"/>`;

// Ícone principal (iOS e legado): quadrado cheio, o sistema arredonda.
salvar('icon.png', fundo + grupo(marca, 0.88), 1024);

// Android adaptável: frente só com a marca dentro da zona segura (66% do centro).
salvar('android-icon-background.png', fundo, 512);
salvar('android-icon-foreground.png', grupo(marca, 0.78), 512);
// Monocromático (ícones temáticos): uma cor só, sem o coração preenchido nem a orelha.
salvar('android-icon-monochrome.png', grupo(sem(sem(marca, 'coracao'), 'orelha'), 0.78), 432);

// Favicon e splash: selo arredondado como o LogoMarca.
salvar('favicon.png', selo + grupo(marca, 0.95), 48);
salvar('splash-icon.png', selo + grupo(marca, 0.95), 512);

// Marca do LogoMarca: sem o coração, que o componente desenha por cima e anima.
salvar('marca-logo.png', grupo(sem(marca, 'coracao'), 1), 512);
