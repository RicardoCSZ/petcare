/**
 * Gerador de QR Code em TypeScript puro (sem dependência nativa), modo byte (UTF-8).
 * Baseado no algoritmo de referência de Project Nayuki (MIT). Devolve a matriz de módulos
 * (true = escuro), que a tela desenha com Views.
 */

type Ecc = 'L' | 'M' | 'Q' | 'H';
const ECC_ORD: Record<Ecc, number> = { L: 0, M: 1, Q: 2, H: 3 };
const ECC_BITS: Record<Ecc, number> = { L: 1, M: 0, Q: 3, H: 2 };

// [ecc][versão] — codewords de correção por bloco e número de blocos (índice 0 sem uso).
const ECC_POR_BLOCO = [
  [-1, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
  [-1, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28],
  [-1, 13, 22, 18, 26, 18, 24, 18, 22, 20, 24, 28, 26, 24, 20, 30, 24, 28, 28, 26, 30, 28, 30, 30, 30, 30, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
  [-1, 17, 28, 22, 16, 22, 28, 26, 26, 24, 28, 24, 28, 22, 24, 24, 30, 28, 28, 26, 28, 30, 24, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
];
const NUM_BLOCOS = [
  [-1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25],
  [-1, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49],
  [-1, 1, 1, 2, 2, 4, 4, 6, 6, 8, 8, 8, 10, 12, 16, 12, 17, 16, 18, 21, 20, 23, 23, 25, 27, 29, 34, 34, 35, 38, 40, 43, 45, 48, 51, 53, 56, 59, 62, 65, 68],
  [-1, 1, 1, 2, 4, 4, 4, 5, 6, 8, 8, 11, 11, 16, 16, 18, 16, 19, 21, 25, 25, 25, 34, 30, 32, 35, 37, 40, 42, 45, 48, 51, 54, 57, 60, 63, 66, 70, 74, 77, 81],
];

function modulosDeDados(ver: number) {
  let r = (16 * ver + 128) * ver + 64;
  if (ver >= 2) {
    const n = Math.floor(ver / 7) + 2;
    r -= (25 * n - 10) * n - 55;
    if (ver >= 7) r -= 36;
  }
  return r;
}
const codewordsDeDados = (ver: number, ecc: Ecc) =>
  Math.floor(modulosDeDados(ver) / 8) - ECC_POR_BLOCO[ECC_ORD[ecc]][ver] * NUM_BLOCOS[ECC_ORD[ecc]][ver];

// ---------- Reed-Solomon (GF(256), polinômio 0x11D) ----------
function multGF(x: number, y: number) {
  let z = 0;
  for (let i = 7; i >= 0; i--) {
    z = (z << 1) ^ ((z >>> 7) * 0x11d);
    z ^= ((y >>> i) & 1) * x;
  }
  return z & 0xff;
}
function divisorRS(grau: number) {
  const r = new Array<number>(grau).fill(0);
  r[grau - 1] = 1;
  let raiz = 1;
  for (let i = 0; i < grau; i++) {
    for (let j = 0; j < r.length; j++) {
      r[j] = multGF(r[j], raiz);
      if (j + 1 < r.length) r[j] ^= r[j + 1];
    }
    raiz = multGF(raiz, 0x02);
  }
  return r;
}
function restoRS(dados: number[], divisor: number[]) {
  const r = divisor.map(() => 0);
  for (const b of dados) {
    const f = b ^ (r.shift() as number);
    r.push(0);
    divisor.forEach((c, i) => (r[i] ^= multGF(c, f)));
  }
  return r;
}

function utf8(texto: string): number[] {
  const out: number[] = [];
  for (const ch of texto) {
    let c = ch.codePointAt(0)!;
    if (c < 0x80) out.push(c);
    else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
    else if (c < 0x10000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    else out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    c = 0;
  }
  return out;
}

/** Matriz do QR Code (true = módulo escuro). Escolhe a menor versão que cabe. */
export function gerarQrCode(texto: string, ecc: Ecc = 'M'): boolean[][] {
  const bytes = utf8(texto);
  let ver = 1;
  for (; ; ver++) {
    if (ver > 40) throw new Error('Texto grande demais para QR Code');
    const bitsContagem = ver <= 9 ? 8 : 16;
    if (4 + bitsContagem + bytes.length * 8 <= codewordsDeDados(ver, ecc) * 8) break;
  }
  const size = ver * 4 + 17;
  const capacidade = codewordsDeDados(ver, ecc) * 8;

  // ----- bits de dados -----
  const bits: number[] = [];
  const add = (v: number, n: number) => {
    for (let i = n - 1; i >= 0; i--) bits.push((v >>> i) & 1);
  };
  add(0x4, 4); // modo byte
  add(bytes.length, ver <= 9 ? 8 : 16);
  bytes.forEach((b) => add(b, 8));
  add(0, Math.min(4, capacidade - bits.length));
  add(0, (8 - (bits.length % 8)) % 8);
  for (let pad = 0xec; bits.length < capacidade; pad ^= 0xec ^ 0x11) add(pad, 8);
  const dados: number[] = [];
  for (let i = 0; i < bits.length; i += 8) dados.push(parseInt(bits.slice(i, i + 8).join(''), 2));

  // ----- blocos + correção, intercalados -----
  const nBlocos = NUM_BLOCOS[ECC_ORD[ecc]][ver];
  const eccLen = ECC_POR_BLOCO[ECC_ORD[ecc]][ver];
  const totalCw = Math.floor(modulosDeDados(ver) / 8);
  const curtos = nBlocos - (totalCw % nBlocos);
  const lenCurto = Math.floor(totalCw / nBlocos);
  const div = divisorRS(eccLen);
  const blocos: number[][] = [];
  for (let i = 0, k = 0; i < nBlocos; i++) {
    const dat = dados.slice(k, k + lenCurto - eccLen + (i < curtos ? 0 : 1));
    k += dat.length;
    const ec = restoRS(dat, div);
    if (i < curtos) dat.push(0);
    blocos.push(dat.concat(ec));
  }
  const final: number[] = [];
  for (let i = 0; i < blocos[0].length; i++) {
    blocos.forEach((b, j) => {
      if (i !== lenCurto - eccLen || j >= curtos) final.push(b[i]);
    });
  }

  // ----- padrões fixos -----
  const mod: boolean[][] = Array.from({ length: size }, () => new Array<boolean>(size).fill(false));
  const fixo: boolean[][] = Array.from({ length: size }, () => new Array<boolean>(size).fill(false));
  const set = (x: number, y: number, v: boolean) => {
    mod[y][x] = v;
    fixo[y][x] = true;
  };
  for (let i = 0; i < size; i++) {
    set(6, i, i % 2 === 0);
    set(i, 6, i % 2 === 0);
  }
  const finder = (x: number, y: number) => {
    for (let dy = -4; dy <= 4; dy++)
      for (let dx = -4; dx <= 4; dx++) {
        const d = Math.max(Math.abs(dx), Math.abs(dy));
        const xx = x + dx;
        const yy = y + dy;
        if (xx >= 0 && xx < size && yy >= 0 && yy < size) set(xx, yy, d !== 2 && d !== 4);
      }
  };
  finder(3, 3);
  finder(size - 4, 3);
  finder(3, size - 4);
  // alinhamento
  const pos: number[] = [];
  if (ver > 1) {
    const n = Math.floor(ver / 7) + 2;
    const passo = ver === 32 ? 26 : Math.ceil((ver * 4 + 4) / (n * 2 - 2)) * 2;
    pos.push(6);
    for (let p = size - 7; pos.length < n; p -= passo) pos.splice(1, 0, p);
  }
  pos.forEach((x, i) =>
    pos.forEach((y, j) => {
      if ((i === 0 && j === 0) || (i === 0 && j === pos.length - 1) || (i === pos.length - 1 && j === 0)) return;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(x + dx, y + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }),
  );
  const formato = (mask: number) => {
    const dados5 = (ECC_BITS[ecc] << 3) | mask;
    let r = dados5;
    for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537);
    const b = ((dados5 << 10) | r) ^ 0x5412;
    const bit = (i: number) => ((b >>> i) & 1) !== 0;
    for (let i = 0; i <= 5; i++) set(8, i, bit(i));
    set(8, 7, bit(6));
    set(8, 8, bit(7));
    set(7, 8, bit(8));
    for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i));
    for (let i = 0; i < 8; i++) set(size - 1 - i, 8, bit(i));
    for (let i = 8; i < 15; i++) set(8, size - 15 + i, bit(i));
    set(8, size - 8, true);
  };
  formato(0); // reserva as áreas
  if (ver >= 7) {
    let r = ver;
    for (let i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11) * 0x1f25);
    const b = (ver << 12) | r;
    for (let i = 0; i < 18; i++) {
      const v = ((b >>> i) & 1) !== 0;
      const a = size - 11 + (i % 3);
      const c = Math.floor(i / 3);
      set(a, c, v);
      set(c, a, v);
    }
  }

  // ----- dados em zigue-zague -----
  let i = 0;
  for (let dir = size - 1; dir >= 1; dir -= 2) {
    if (dir === 6) dir = 5;
    for (let v = 0; v < size; v++)
      for (let j = 0; j < 2; j++) {
        const x = dir - j;
        const sobe = ((dir + 1) & 2) === 0;
        const y = sobe ? size - 1 - v : v;
        if (!fixo[y][x] && i < final.length * 8) {
          mod[y][x] = ((final[i >>> 3] >>> (7 - (i & 7))) & 1) !== 0;
          i++;
        }
      }
  }

  // ----- máscara com menor penalidade -----
  const aplicar = (m: number) => {
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        if (fixo[y][x]) continue;
        const inv = [
          (x + y) % 2 === 0,
          y % 2 === 0,
          x % 3 === 0,
          (x + y) % 3 === 0,
          (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
          ((x * y) % 2) + ((x * y) % 3) === 0,
          (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
          (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
        ][m];
        if (inv) mod[y][x] = !mod[y][x];
      }
  };
  const penalidade = () => {
    let p = 0;
    const linha = (get: (a: number, b: number) => boolean) => {
      for (let a = 0; a < size; a++) {
        let cor = false;
        let run = 0;
        const hist = [0, 0, 0, 0, 0, 0, 0];
        const conta = () => {
          const n = hist[1];
          const core = n > 0 && hist[2] === n && hist[3] === n * 3 && hist[4] === n && hist[5] === n;
          return (core && hist[0] >= n * 4 && hist[6] >= n ? 1 : 0) + (core && hist[6] >= n * 4 && hist[0] >= n ? 1 : 0);
        };
        const empurra = (r: number) => {
          if (hist[0] === 0) r += size;
          hist.pop();
          hist.unshift(r);
        };
        for (let b = 0; b < size; b++) {
          if (get(a, b) === cor) {
            run++;
            if (run === 5) p += 3;
            else if (run > 5) p++;
          } else {
            empurra(run);
            if (!cor) p += conta() * 40;
            cor = get(a, b);
            run = 1;
          }
        }
        // fim da linha
        if (cor) {
          empurra(run);
          run = 0;
        }
        run += size;
        empurra(run);
        p += conta() * 40;
      }
    };
    linha((a, b) => mod[a][b]);
    linha((a, b) => mod[b][a]);
    for (let y = 0; y < size - 1; y++)
      for (let x = 0; x < size - 1; x++) {
        const c = mod[y][x];
        if (c === mod[y][x + 1] && c === mod[y + 1][x] && c === mod[y + 1][x + 1]) p += 3;
      }
    let escuros = 0;
    mod.forEach((r) => r.forEach((c) => (escuros += c ? 1 : 0)));
    const total = size * size;
    const k = Math.ceil(Math.abs(escuros * 20 - total * 10) / total) - 1;
    return p + k * 10;
  };
  let melhor = 0;
  let menor = Infinity;
  for (let m = 0; m < 8; m++) {
    aplicar(m);
    formato(m);
    const pp = penalidade();
    if (pp < menor) {
      menor = pp;
      melhor = m;
    }
    aplicar(m); // desfaz (XOR)
  }
  aplicar(melhor);
  formato(melhor);
  return mod;
}
