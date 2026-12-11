import type { Timestamp } from 'firebase/firestore';

export type Papel = 'tutor' | 'prestador' | 'petshop';
export type TipoServico = 'passeio' | 'transporte' | 'petsitter';
/** Chave do preço no perfil do prestador; as regras conferem o valor do pedido por ela. */
/** Hospedagem: quem leva o pet até a casa do cuidador (e busca de volta). */
export type Entrega = 'tutor' | 'cuidador';

export type ChavePreco = 'passeio30' | 'passeio60' | 'transporte' | 'petsitter';
/** Valores em centavos. */
export type Precos = Partial<Record<ChavePreco, number>> & {
  /** Acréscimo por pet a mais no mesmo passeio/visita; ausente = só um pet por pedido. */
  petExtra?: number;
};

/** users/{uid} — perfil público (legível por qualquer usuário logado). */
export interface Perfil {
  id: string;
  papel?: Papel;
  nome: string;
  /** JPEG reduzido em data URI (sem Storage no plano Spark). */
  foto?: string | null;
  onboarded?: boolean;
  /** Já viu a apresentação inicial (src/app/boas-vindas.tsx). */
  apresentacaoVista?: boolean;
  bairro?: string;
  cidade?: string;
  uf?: string;
  criadoEm?: Timestamp;
  /** Centro do bairro (src/lib/geo.ts): distância até o prestador. */
  geo?: { lat: number; lng: number };
  /** Tutor co-tutor: id do tutor cuja família acompanha (vale enquanto for membro, src/lib/familia.ts). */
  familiaDe?: string | null;
  // Prestador
  servicos?: TipoServico[];
  /** Pets que atende; ausente = todos (src/lib/atendimento.ts). */
  especies?: Especie[];
  portes?: Porte[];
  precos?: Precos;
  anosExperiencia?: number;
  bio?: string;
  /** Dias e horários de atendimento + datas bloqueadas (público: tutores precisam ver). */
  agenda?: Agenda;
  // Campos de confiança: só as regras/admin alteram.
  verificado?: boolean;
  /** CNH e CRLV aprovados: pode receber pedidos de transporte (só admin liga; regras conferem). */
  /** Conta para receber pelo app cadastrada no Pagar.me (servidor grava). */
  recebimentoOk?: boolean;
  transporteOk?: boolean;
  /** Carro do transporte, copiado do CRLV aprovado (placa fica só no documento e no pedido aceito). */
  veiculo?: VeiculoPublico;
  /** Foto do carro, enviada pelo motorista (JPEG em data URI, como as outras fotos). */
  fotoVeiculo?: string | null;
  avaliacao?: number;
  avaliacoes?: number;
  /** Estatísticas: só mudam junto com a transição de um pedido (regras). */
  aceitos?: number;
  concluidos?: number;
  cancelados?: number;
  /** Pedidos que expiraram sem resposta. */
  semResposta?: number;
  /** Prestador: aparece primeiro na busca até esta data (indique e ganhe, src/lib/indicacao.ts). */
  destaqueAte?: Timestamp | null;
  /** Últimas 3 indicações trocadas por destaque ("id1|id2|id3"; as regras conferem). */
  indicacaoResgate?: string;
}

export interface VeiculoPublico {
  modelo: string;
  cor: string;
  ano: number;
}

export interface Veiculo extends VeiculoPublico {
  /** Placa normalizada: ABC1234 ou ABC1D23 (Mercosul). */
  placa: string;
}

export type DiaSemana = '0' | '1' | '2' | '3' | '4' | '5' | '6';

/** Agenda semanal do prestador. Horários "HH:MM", no fuso do aparelho (Brasil). */
export interface Agenda {
  /** 0 = domingo … 6 = sábado; null = não atende. */
  semana: Record<DiaSemana, { inicio: string; fim: string } | null>;
  /** Datas de folga, "AAAA-MM-DD". */
  bloqueios: string[];
}

/** ocupacoes/{pedidoId} — horário reservado de um prestador (sem dados do tutor). */
export interface Ocupacao {
  id: string;
  prestadorId: string;
  inicio: Timestamp;
  fim: Timestamp;
}

/** contacts/{uid} — só o dono lê. */
export interface Contato {
  telefone?: string;
  /** Texto montado a partir das partes abaixo (é o que vai para o prestador após o aceite). */
  endereco?: string;
  cep?: string;
  rua?: string;
  numero?: string;
  complemento?: string;
}

export type Especie = 'cachorro' | 'gato' | 'outro';
export type Porte = 'pequeno' | 'medio' | 'grande';
export type Sexo = 'macho' | 'femea';

/** pets/{id} — só o dono lê; o pedido leva uma cópia (PetResumo). */
/** Ponto da imagem (0–1) no centro do quadro + zoom (1–3). */
export interface AjusteFoto {
  x: number;
  y: number;
  zoom: number;
}

export interface Pet {
  id: string;
  donoId: string;
  nome: string;
  foto?: string | null;
  /** Enquadramento da foto no topo do perfil (ver FotoAjustada). */
  fotoAjuste?: AjusteFoto | null;
  especie: Especie;
  raca: string;
  sexo: Sexo;
  idadeAnos: number;
  pesoKg: number;
  porte: Porte;
  temperamento: string;
  vacinas: string[];
  castrado: boolean;
  necessidadesEspeciais?: string;
  observacoes?: string;
  contatoVeterinario?: string;
}

export type PetResumo = Pick<
  Pet,
  'nome' | 'foto' | 'especie' | 'raca' | 'porte' | 'pesoKg' | 'temperamento' | 'vacinas' | 'castrado' | 'observacoes' | 'necessidadesEspeciais'
>;

export type ServicoFixo = 'banho' | 'tosa' | 'banho_tosa' | 'veterinario' | 'unhas' | 'higiene';
/** Serviço criado pela própria loja (nome em PetShop.nomesProprios): p1 a p8. */
export type ServicoProprio = `p${number}`;
export type ServicoPetShop = ServicoFixo | ServicoProprio;

/** petShops/{id} — escrita só por admin. Preços em centavos. */
export interface PetShop {
  id: string;
  nome: string;
  endereco: string;
  avaliacao: number;
  /** Coordenada do endereço (src/lib/geo.ts), para a distância na lista. */
  geo?: { lat: number; lng: number } | null;
  /** Quantas avaliações de tutores (avaliacoesLoja) entraram na média. */
  avaliacoes?: number;
  ultimaReview?: string;
  servicos: Partial<Record<ServicoPetShop, number>>;
  /** Nome de cada serviço próprio da loja (os preços ficam em `servicos`). */
  nomesProprios?: Partial<Record<ServicoProprio, string>>;
  /** Foto/logo da loja: JPEG reduzido em data URI (≤ 200 KB, como a foto de perfil). */
  foto?: string | null;
  /** Enquadramento da foto (arrastar/zoom), como o da foto do pet. */
  fotoAjuste?: AjusteFoto | null;
  /** Loja cadastrada pelo próprio dono (conta "petshop"); ausente nas criadas pelo admin. */
  donoId?: string;
  /** Ausente = aprovada (lojas antigas, criadas pelo admin). */
  status?: 'pendente' | 'aprovado' | 'recusado';
  /** Motivo da recusa (admin). */
  motivo?: string;
  cep?: string;
  rua?: string;
  numero?: string;
  complemento?: string;
  bairro?: string;
  cidade?: string;
  uf?: string;
  telefone?: string;
  /** Só dígitos (14). */
  cnpj?: string;
  descricao?: string;
  /** Resumo dos horários, ex.: "Seg a Sex, 08:00–18:00 · Sáb, 08:00–14:00" (gerado de `semana`). */
  horario?: string;
  /** Dias e horários de funcionamento (mesmo formato da agenda do prestador). */
  semana?: Agenda['semana'];
  /** Agenda pausada (feriado, lotação): nada novo para antes deste momento. null = aberta. */
  pausadoAte?: Timestamp | null;
  /** Motivo mostrado ao tutor, ex.: "Feriado". */
  pausaMotivo?: string;
  criadoEm?: Timestamp;
}

export type StatusPedido =
  | 'aguardando'
  | 'aceito'
  | 'recusado'
  /** O prestador não respondeu em 48 h (ou até o horário do serviço). */
  | 'expirado'
  | 'a_caminho'
  | 'em_andamento'
  | 'no_petshop'
  | 'servico_iniciado'
  | 'pronto_retorno'
  | 'retornando'
  | 'concluido'
  | 'cancelado';

/** pedidos/{id} */
export interface Pedido {
  id: string;
  tipo: TipoServico;
  tutorId: string;
  tutorNome: string;
  prestadorId: string;
  prestadorNome: string;
  petId: string;
  pet: PetResumo;
  bairro: string;
  agendadoPara: Timestamp;
  duracaoMin: number | null;
  /** 'passeio' para passeios (preço composto por horas + meia hora); senão a chave do preço. */
  chavePreco: ChavePreco | 'passeio';
  valor: number;
  /** Só passeio: composição do valor (conferida pelas regras). */
  horas?: number;
  meias?: number;
  petShopId: string | null;
  petShopNome: string | null;
  servicoPetShop: ServicoPetShop | null;
  /** Serviços a mais no mesmo pet shop (além de servicoPetShop); valorPetShop é a soma de todos. */
  servicosExtras?: ServicoPetShop[];
  /** Nome dos serviços próprios da loja no pedido (a loja pode renomear depois). */
  nomesServicos?: Partial<Record<ServicoProprio, string>>;
  valorPetShop: number | null;
  /** Transporte para loja cadastrada pelo dono: o dono vê o pedido no painel da loja (loja-agenda). */
  petShopDonoId?: string;
  /** Pedido recusado/expirado que este substitui (outro prestador). */
  substituiDe?: string;
  /** Pet sitter: rotina da visita escolhida pelo tutor (vira o checklist do diário). */
  rotina?: string[];
  /** Hospedagem (petsitter, na casa do cuidador): nº de diárias de 24 h (duracaoMin = diarias × 1440). */
  diarias?: number;
  /** Hospedagem: quem leva e busca o pet. Ausente em pedidos antigos (= cuidador). */
  entrega?: Entrega;
  /** Hospedagem com o tutor levando: endereço do cuidador, gravado no aceite (só as partes leem). */
  enderecoCuidador?: string;
  /** Transporte aceito: carro do motorista (do CRLV aprovado), para o tutor conferir na busca. */
  veiculo?: { modelo: string; cor: string; placa: string };
  /** Encerrado pela Cloud Function fecharPedidosEsquecidos (o prestador não finalizou a tempo). */
  fechadoAutomatico?: boolean;
  /** Pagamento pelo app (servidor grava): 'pago' libera sair para o serviço. */
  pagamento?: 'pendente' | 'pago' | 'estornado';
  status: StatusPedido;
  /** Pets além do principal (`pet`), no mesmo passeio ou visita. */
  outrosPetIds?: string[];
  outrosPets?: PetResumo[];
  /** Passeio recorrente: pedidos da mesma série (src/lib/serie.ts). */
  serieId?: string;
  /** Horário (servidor) em que cada status foi atingido. */
  tempos: Partial<Record<StatusPedido, Timestamp>>;
  avaliado: boolean;
  /** Recados do tutor ao prestador (visível antes do aceite: não colocar dados pessoais). */
  observacoes?: string;
}

/** pedidoPrivado/{id} — endereço do tutor; o prestador só lê depois de aceitar. */
import type { LocalServico } from './geo';

export interface PedidoPrivado {
  tutorId: string;
  prestadorId: string;
  endereco: string;
  /** Pedidos antigos: telefone não é mais gravado nem mostrado. */
  telefone?: string;
  /** Coordenada do endereço, para o check-in (src/lib/presenca.ts). */
  geo?: LocalServico | null;
}

export type StatusAgendamento = 'agendado' | 'no_petshop' | 'servico_iniciado' | 'pronto_retorno' | 'concluido' | 'cancelado';

/** agendamentosLoja/{id} — o tutor leva o pet ao pet shop, sem motorista (src/lib/agendamentos.ts). */
export interface AgendamentoLoja {
  id: string;
  tutorId: string;
  tutorNome: string;
  petShopId: string;
  petShopDonoId: string;
  petShopNome: string;
  petId: string;
  pet: PetResumo;
  servicoPetShop: ServicoPetShop;
  servicosExtras?: ServicoPetShop[];
  nomesServicos?: Partial<Record<ServicoProprio, string>>;
  /** Soma dos serviços, pago na loja. */
  valorPetShop: number;
  agendadoPara: Timestamp;
  observacoes: string;
  status: StatusAgendamento;
  tempos: Partial<Record<StatusAgendamento, Timestamp>>;
  canceladoPor?: 'tutor' | 'loja';
  criadoEm?: Timestamp;
}

/** avaliacoesLoja/{pedidoId} — nota do tutor para o pet shop de um transporte concluído. */
export interface AvaliacaoLoja {
  id: string;
  tutorId: string;
  tutorNome: string;
  petShopId: string;
  nota: number;
  comentario: string;
  criadoEm?: Timestamp;
  /** Resposta pública da loja. */
  resposta?: string;
  respondidoEm?: Timestamp;
}

/** reviews/{pedidoId} */
export interface Review {
  id: string;
  tutorId: string;
  tutorNome: string;
  prestadorId: string;
  nota: number;
  comentario: string;
  criadoEm?: Timestamp;
}
