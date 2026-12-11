import { MESES } from '@/components/calendario';
import { tituloPedido } from '@/components/cartao-pedido';

import { tipoRegistro, type TipoRegistro } from './diario';
import { brl, textoDuracao } from './format';
import type { EntradaHistorico } from './historico';
import { escaparHtml as esc } from './print';
import type { Pet } from './types';

/**
 * Relatório mensal do pet (como o do CareLink): serviços, rotina, remédios, ocorrências e o resto
 * do diário de um mês, a partir do histórico (src/lib/historico.ts). Na tela e em PDF, para a
 * família e o veterinário.
 */

export interface RelatorioMes {
  ano: number;
  mes: number;
  servicos: EntradaHistorico[];
  passeios: { n: number; minutos: number };
  diarias: number;
  transportes: number;
  cuidadores: string[];
  gasto: number;
  rotina: { feitas: number; naoFeitas: number };
  naoFeitas: EntradaHistorico[];
  remedios: EntradaHistorico[];
  ocorrencias: EntradaHistorico[];
  refeicoes: number;
  agua: number;
  outros: EntradaHistorico[];
}

const chaveMes = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
export const nomeMes = (r: Pick<RelatorioMes, 'ano' | 'mes'>) => `${MESES[r.mes]} de ${r.ano}`;

/** Meses com algum registro (do mais novo para o mais antigo), sempre com o mês atual. */
export function mesesDoHistorico(entradas: EntradaHistorico[], agora = new Date()) {
  const chaves = new Set([chaveMes(agora), ...entradas.map((e) => chaveMes(e.em))]);
  return [...chaves]
    .sort()
    .reverse()
    .map((k) => ({ ano: Number(k.slice(0, 4)), mes: Number(k.slice(5, 7)) - 1 }));
}

export function montarRelatorio(entradas: EntradaHistorico[], ano: number, mes: number): RelatorioMes {
  const doMes = entradas.filter((e) => e.em.getFullYear() === ano && e.em.getMonth() === mes).sort((a, z) => a.em.getTime() - z.em.getTime());
  const deTipo = (...tipos: string[]) => doMes.filter((e) => tipos.includes(e.tipo));
  const servicos = deTipo('servico');
  const tarefas = deTipo('tarefa');
  const passeios = servicos.filter((e) => e.pedido.tipo === 'passeio');
  return {
    ano,
    mes,
    servicos,
    passeios: { n: passeios.length, minutos: passeios.reduce((s, e) => s + (e.pedido.duracaoMin ?? 0), 0) },
    diarias: servicos.filter((e) => e.pedido.tipo === 'petsitter').reduce((s, e) => s + (e.pedido.diarias ?? 1), 0),
    transportes: servicos.filter((e) => e.pedido.tipo === 'transporte').length,
    cuidadores: [...new Set(servicos.map((e) => e.pedido.prestadorNome))],
    gasto: servicos.reduce((s, e) => s + e.pedido.valor, 0),
    rotina: { feitas: tarefas.filter((e) => e.status === 'feito').length, naoFeitas: tarefas.filter((e) => e.status === 'nao_feito').length },
    naoFeitas: tarefas.filter((e) => e.status === 'nao_feito'),
    remedios: deTipo('remedio'),
    ocorrencias: deTipo('ocorrencia'),
    refeicoes: deTipo('alimentacao').length,
    agua: deTipo('agua').length,
    outros: deTipo('necessidades', 'brincadeira', 'humor', 'observacao'),
  };
}

export const taxaRotina = (r: RelatorioMes) => {
  const total = r.rotina.feitas + r.rotina.naoFeitas;
  return total ? Math.round((r.rotina.feitas / total) * 100) : null;
};

const diaHora = (d: Date) =>
  `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')} ${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
const primeiro = (nome: string) => nome.split(' ')[0];

/** Documento A4 para imprimir ou salvar em PDF. */
export function relatorioHtml(r: RelatorioMes, pet: Pet, tutorNome: string) {
  const titulo = nomeMes(r);
  const taxa = taxaRotina(r);
  const lista = (itens: EntradaHistorico[], texto: (e: EntradaHistorico) => string) =>
    itens.length
      ? `<table>${itens.map((e) => `<tr><td class="d">${diaHora(e.em)}</td><td>${texto(e)}</td></tr>`).join('')}</table>`
      : '<p class="muted">Nenhum registro.</p>';
  const ficha = [
    pet.vacinas.length ? `<p><b>Vacinas:</b> ${pet.vacinas.map(esc).join(', ')}</p>` : '',
    pet.necessidadesEspeciais ? `<p><b>Necessidades especiais:</b> ${esc(pet.necessidadesEspeciais)}</p>` : '',
    pet.observacoes ? `<p><b>Observações:</b> ${esc(pet.observacoes)}</p>` : '',
    pet.contatoVeterinario ? `<p><b>Veterinário:</b> ${esc(pet.contatoVeterinario)}</p>` : '',
  ].join('');

  return `<!doctype html><html><head><meta charset="utf-8"><title>Relatório de ${esc(pet.nome)} · ${titulo}</title>
<style>
  body { font-family: -apple-system, Roboto, Arial, sans-serif; color: #1F2933; margin: 32px; font-size: 13px; }
  h1 { color: #8B5A2B; font-size: 22px; margin: 0; }
  h2 { font-size: 15px; color: #8B5A2B; margin: 24px 0 8px; border-bottom: 2px solid #F5ECE2; padding-bottom: 4px; }
  .sub, .muted { color: #6B7280; }
  .sub { margin: 4px 0 18px; }
  .grid { display: flex; gap: 10px; flex-wrap: wrap; }
  .card { flex: 1; min-width: 110px; background: #FAF7F4; border-radius: 10px; padding: 10px; }
  .card b { display: block; font-size: 20px; }
  .ok { color: #1E7A5C; } .warn { color: #E8890C; } .bad { color: #E5484D; }
  table { width: 100%; border-collapse: collapse; }
  td { padding: 5px 6px; border-bottom: 1px solid #EAE3DC; vertical-align: top; }
  td.d { white-space: nowrap; color: #6B7280; width: 90px; }
  .note { color: #6B7280; font-size: 11px; margin-top: 28px; }
</style></head><body>
  <h1>Relatório de ${esc(pet.nome)} · ${titulo}</h1>
  <div class="sub">${esc(pet.raca || pet.especie)} · ${pet.pesoKg} kg · tutor: ${esc(tutorNome)} · gerado em ${new Date().toLocaleDateString('pt-BR')}</div>

  <div class="grid">
    <div class="card"><b>${r.servicos.length}</b>serviços</div>
    <div class="card"><b class="${taxa == null ? '' : taxa >= 90 ? 'ok' : taxa >= 70 ? 'warn' : 'bad'}">${taxa == null ? '–' : `${taxa}%`}</b>da rotina feita</div>
    <div class="card"><b>${r.remedios.length}</b>remédios dados</div>
    <div class="card"><b class="${r.ocorrencias.length ? 'bad' : 'ok'}">${r.ocorrencias.length}</b>ocorrências</div>
  </div>

  ${ficha ? `<h2>Ficha</h2>${ficha}` : ''}

  <h2>Serviços</h2>
  <p>${r.passeios.n} passeio(s)${r.passeios.minutos ? ` (${textoDuracao(r.passeios.minutos)} no total)` : ''} · ${r.diarias} diária(s) de hospedagem · ${r.transportes} transporte(s)${r.gasto ? ` · total ${brl(r.gasto)}` : ''}</p>
  ${lista(r.servicos, (e) => `${esc(tituloPedido(e.pedido))} · ${esc(e.pedido.prestadorNome)}`)}

  <h2>Rotina</h2>
  <p>${r.rotina.feitas} item(ns) feito(s); ${r.rotina.naoFeitas} não feito(s).</p>
  ${r.naoFeitas.length ? `<p><b>Não feitos</b></p>${lista(r.naoFeitas, (e) => `${esc(e.titulo ?? '')}${e.nota ? `: ${esc(e.nota)}` : ''}`)}` : ''}

  <h2>Remédios</h2>
  ${lista(r.remedios, (e) => `${esc(primeiro(e.pedido.prestadorNome))}${e.nota ? `: ${esc(e.nota)}` : ''}`)}

  <h2>Ocorrências</h2>
  ${lista(r.ocorrencias, (e) => `${esc(primeiro(e.pedido.prestadorNome))}: ${esc(e.nota)}`)}

  <h2>Alimentação</h2>
  <p>${r.refeicoes} refeição(ões) e ${r.agua} troca(s) de água registradas.</p>

  <h2>Outros registros do diário</h2>
  ${lista(r.outros, (e) => `<b>${esc(tipoRegistro(e.tipo as TipoRegistro).rotulo)}</b>${e.nota ? ` · ${esc(e.nota)}` : ''}`)}

  <p class="note">Registros feitos pelos cuidadores no diário do Petrilha, com horário do servidor. Documento informativo para a família e o veterinário; não substitui prontuário veterinário.</p>
</body></html>`;
}

/** Resumo em texto, para compartilhar quando não há PDF (APK sem o módulo de impressão). */
export function relatorioTexto(r: RelatorioMes, pet: Pet) {
  const taxa = taxaRotina(r);
  return [
    `Petrilha · Relatório de ${pet.nome} · ${nomeMes(r)}`,
    '',
    `Serviços: ${r.passeios.n} passeio(s), ${r.diarias} diária(s) de hospedagem, ${r.transportes} transporte(s)${r.cuidadores.length ? ` (${r.cuidadores.map(primeiro).join(', ')})` : ''}`,
    `Rotina: ${r.rotina.feitas} feito(s), ${r.rotina.naoFeitas} não feito(s)${taxa != null ? ` (${taxa}%)` : ''}`,
    `Remédios dados: ${r.remedios.length}`,
    `Ocorrências: ${r.ocorrencias.length}`,
    ...r.ocorrencias.map((e) => `- ${diaHora(e.em)}: ${e.nota}`),
  ].join('\n');
}
