# PetCare

Passeio, transporte ao pet shop e pet sitter. Expo (React Native) + Firebase (Auth + Firestore),
mesma arquitetura do CareLink: sem servidor próprio, regras do Firestore como camada de negócio.
Projeto Firebase: `petapp-rcs` (Firestore em `southamerica-east1`, plano Spark).

## Rodar

```bash
npm install
npx expo start                # w = web, a = Android, ou QR code no Expo Go
npm run deploy:rules          # publica firestore.rules (npx firebase-tools login antes)
npm run seed                  # contas e dados demo (senha em SEED_PASSWORD no .env.local)
npm run check-rules           # 129 tentativas de fraude/uso válido contra o projeto real
```

Regras recém-publicadas levam de segundos a alguns minutos para valer em todos os servidores;
se o `check-rules` falhar logo após um deploy, rode de novo.

Contas demo (`*@demo.petapp.example`): `maria` (tutora), `joao`, `ana`, `carlos` (prestadores), `admin`.

## Telas (mockup → rota)

| # | Tela | Rota |
|---|------|------|
| 1 | Boas-vindas | `boas-vindas.tsx` |
| 2 | Login (e-mail, Google; Apple "em breve") | `login.tsx`, `cadastro.tsx` |
| 3 | Início do tutor | `tutor/index.tsx` |
| 4 | Cadastro do pet (2 etapas, foto) | `pet/novo.tsx` |
| 5 | Detalhe do pet | `pet/[id].tsx` |
| 6 | Solicitar passeio (data/hora, endereço, observações, estimativa) | `solicitar/passeio.tsx` |
| 7 | Escolha do prestador (Todos / Avaliações / Preço) | `solicitar/prestador.tsx` |
| 8–9 | Acompanhamento (mapa ilustrativo, linha do tempo) | `pedido/[id].tsx` |
| 11 | Pet sitter | `solicitar/petsitter.tsx` |
| 12 | Perfil do prestador (estatísticas, avaliações) | `prestador-perfil/[id].tsx` |
| 13 | Meus serviços (em andamento / histórico) | `tutor/servicos.tsx` |
| 14 | Avaliações | `avaliacoes/[id].tsx` |
| 16 | Pet shop e serviços | `petshop/[id].tsx` (lista em `solicitar/petshop.tsx`) |
| 16 | Verificação do prestador | `documentos.tsx` (admin: `admin.tsx`) |

Prestador: abas `prestador/` (Pedidos, Agenda, Histórico, Perfil). Menu inferior global: `components/menu-inferior.tsx`. Dados e onboarding: `meus-dados.tsx`, `papel.tsx`.

Visual: `src/components/ui.tsx` (paleta, Botão, Campo, Select, Abas, Avatar, Nota…) e `visual.tsx`
(cores/ícones por serviço). Endereço e observações do pedido em montagem ficam em memória
(`src/lib/rascunho.ts`), não na URL.

## Dados (Firestore)

| Coleção | Conteúdo | Quem lê / escreve |
|---|---|---|
| `users/{uid}` | perfil público, foto, serviços, preços, `verificado`, nota, `aceitos/concluidos/cancelados` | todos logados leem; dono edita, exceto campos de confiança |
| `contacts/{uid}` | telefone, endereço | só o dono |
| `pets/{id}` | ficha + foto | só o dono (o pedido leva uma cópia) |
| `petShops/{id}` | tabela de preços | todos leem; admin escreve |
| `pedidos/{id}` | serviço, pet, valor, status com horários, observações | tutor e prestador do pedido |
| `ocupacoes/{pedidoId}` | horário reservado (prestador, início, fim — sem dados do tutor) | todos logados leem; nasce com o pedido, sai no cancelamento/recusa |
| `conversas/{uidA_uidB}` + `/mensagens` | chat tutor ↔ prestador (uma conversa por par) | só os 2 participantes; só nasce ligada a um pedido entre eles |
| `pedidos/{id}/fotos` | fotos do serviço (JPEG ≤ 400 KB + legenda) | só tutor e prestador do pedido; só o prestador envia, com o serviço ativo |
| `favoritos/{uid}` | prestadores favoritos do tutor (`ids`) | só o dono |
| `pushTokens/{uid}` | tokens Expo do aparelho | dono; outros só com conversa em comum, ou admin |
| `pedidoPrivado/{id}` | endereço do serviço e telefone do tutor | prestador só depois de aceitar |
| `reviews/{pedidoId}` | nota e comentário | uma por pedido concluído |
| `verificacaoDocs/{uid}_{tipo}` + `verificacaoImagens/…` | status e foto do documento (CPF junto da identidade) | prestador dono e admins |
| `admins/{uid}` | marca admin | só pelo console/API admin |

Fotos são JPEG reduzido em data URI (sem Storage no plano Spark): perfil/pet ≤ 200 KB, documento ≤ 900 KB.

## O que as regras garantem

- Preço = preço do prestador e tabela do pet shop. Passeio de 30 min a 4 h (de meia em meia hora): horas × preço de 1 h + meia hora × preço de 30 min.
- Status só anda pelo fluxo, com horário do servidor; prestador aceita/recusa/avança; tutor cancela até o aceite.
- Estatísticas do prestador: +1 exatamente na transição (aceite, conclusão, cancelamento após aceite),
  no mesmo batch, com marca única `pedido:status` — nem dá para inflar, nem para pular.
- Nota só muda junto com uma avaliação nova; ninguém mexe na própria nota.
- Selo `verificado` exige documentos aprovados: identidade (+ CPF), selfie com documento,
  comprovante de residência, antecedentes; CNH também para quem faz transporte. Documento aprovado
  fica travado; admin não analisa os próprios.

## Agenda do prestador

- `users/{uid}.agenda`: dias da semana com faixa de horário + datas de folga (aba **Agenda**).
- Cada pedido reserva o horário em `ocupacoes/{pedidoId}`; as regras exigem a reserva junto com o
  pedido (mesmo início, fim = início + duração) e a remoção ao cancelar/recusar.
- Na escolha do prestador, só aparece como disponível quem atende naquele dia/hora, sem folga e sem
  outra reserva sobreposta (`src/lib/agenda.ts`); os demais vão para "Indisponíveis", com o motivo.
- Pedido aguardando resposta também segura o horário (quem pediu primeiro tem prioridade).
- Ainda é checagem do app: as regras não recusam um pedido fora do horário do prestador
  (ele pode recusar; ao aceitar com conflito, o app avisa).

## Chat

- Tela **Conversas** no menu (bolinha com o número de conversas não lidas) e `chat/[id]`, em tempo real.
- A conversa nasce no mesmo batch do pedido; o botão **Conversar** no pedido abre/religa a conversa.
- Regras: só participantes leem/escrevem; remetente = quem está logado; horário do servidor;
  cada um marca só a própria leitura; ninguém abre conversa com quem não tem pedido em comum.
- Sem push ainda: a mensagem aparece na hora para quem está com o app aberto.

## Fotos durante o serviço

- No pedido, o prestador toca em **Enviar foto** (câmera ou galeria), vê a prévia, põe legenda e envia;
  a foto é reduzida para 1080 px (`src/lib/fotos.ts`).
- Tutor e prestador veem a galeria (miniaturas → tela cheia com legenda e horário).
- O tutor recebe um aviso no chat ("📷 João enviou uma foto de Thor") no mesmo batch.
- O prestador pode apagar uma foto enviada por engano enquanto o serviço está ativo.

## Repetir pedido

- Início: cartão "Seu último pedido" (último concluído) com **Repetir pedido**; no pedido encerrado,
  **Repetir este pedido**.
- O formulário abre preenchido (pet, duração, pet shop/serviço, observações, mesmo horário no próximo
  dia possível) — `src/lib/repetir.ts`, em memória como o rascunho.
- Na escolha, se o mesmo prestador está livre: **Enviar de novo para …** (um toque + confirmação);
  se não, aviso com o motivo e a lista normal.

## Notificações push

- Expo Push API, enviada do aparelho de quem faz a ação (sem Cloud Functions), como no CareLink.
  Eventos em `src/lib/avisos.ts`; registro do aparelho em `components/gerenciador-push.tsx`.
- Só funcionam no app instalado (APK do EAS), não no navegador nem no Expo Go.
- Projeto EAS: `@ricardocs/petcare`. App Android no Firebase: `com.petcare.app` (`google-services.json`).
- **Falta (uma vez):** chave FCM V1 — Console do Firebase › Configurações do projeto › Contas de
  serviço › Gerar nova chave privada; depois `npx eas-cli credentials` › Android › Google Service
  Account › FCM V1 › enviar o arquivo. Não versionar esse arquivo.
- Limitação: quem tem conversa com você consegue ler seu token e mandar push direto pela API da Expo.
  Em produção: Cloud Function (plano Blaze) disparando a partir do Firestore.

## Termos e exclusão de conta

- **Termos (LGPD):** texto em `src/lib/termos.ts`. O aceite fica em `consents/{uid}` (versão + hora do servidor). `PortaTermos` bloqueia o app até a versão atual ser aceita; mudar `VERSAO_TERMOS` pede aceite de novo a todos. O cadastro por e-mail já registra o aceite; quem entra com Google vê a tela de aceite. Leitura em Perfil › Termos e privacidade (`/termos`). **Antes de publicar:** troque `EMAIL_SUPORTE` por um e-mail real.
- **Excluir conta** (Perfil › Excluir conta, `/excluir-conta`; exigência da Google Play): bloqueada com pedidos em andamento. Pede a senha de novo (ou o Google de novo) e apaga pets, contato, endereços de pedidos encerrados, favoritos, tokens de push, aceite, documentos de verificação (só depois de tirar o selo) e o perfil; por último o login. Pedidos e mensagens ficam no histórico da outra parte; avaliações viram "Usuário removido". Lógica em `src/lib/conta.ts`.

## Pedido sem resposta e pets atendidos

- **Expiração:** pedido "aguardando" vence 48 h depois de criado ou no horário do serviço (o que vier antes). Sem servidor, quem abrir o app primeiro (tutor ou prestador) marca `expirado`; as regras conferem o prazo pelo relógio do servidor, exigem a ocupação removida e +1 em `semResposta` do prestador no mesmo batch. Lógica em `expirarVencidos` (`src/lib/api.ts`) e `prazoResposta` (`src/lib/format.ts`).
- **Espécie e porte:** o prestador marca em Meus dados (`especies`, `portes`; ausente = atende todos). A escolha de prestador e o perfil público filtram pelo pet do pedido, e a regra de criação do pedido recusa pet incompatível. Funções em `src/lib/atendimento.ts`.

## Check-in e check-out com localização

- O endereço do pedido vira coordenada (OpenStreetMap/Nominatim) na criação e fica em `pedidoPrivado.geo` — o prestador só lê depois de aceitar.
- **Check-in** ("Cheguei: check-in para buscar o pet"): obrigatório para sair de "a caminho". **Check-out** vai no mesmo batch da conclusão ("Devolvi o pet"). Ficam em `pedidos/{id}/presenca/{checkin|checkout}` com hora do servidor, distância (m) e precisão do GPS — nunca as coordenadas do prestador.
- Mais de 300 m do endereço (2 km se só o bairro foi localizado), descontada a precisão do GPS, bloqueia no app; a regra recusa distância acima de 2,2 km. Endereço não achado no mapa: registra sem distância ("local não verificado").
- Limite honesto: sem servidor, a distância é calculada e informada pelo aparelho do prestador.
- Lógica em `src/lib/presenca.ts` e `src/lib/geo.ts`.

## Relatar problema

- Em qualquer pedido já respondido, tutor e prestador têm "Relatar um problema" (`/problema/[pedidoId]`): categoria (listas diferentes para tutor e prestador) + descrição. Pet ferido/perdido mostra orientação de ação imediata.
- `problemas/{pedidoId}_{autorId}`: um relato por pessoa por pedido; a outra parte não vê nem é avisada. Só o autor e admins leem.
- Admin: Perfil › Problemas relatados (`/admin-problemas`), urgentes primeiro; "Em análise" / "Resolver" (resposta obrigatória). O autor recebe push e vê a resposta no pedido. Lógica em `src/lib/problemas.ts`.

## Passeio recorrente

- No pedido de passeio, "Repetir toda semana": dias da semana + 1 a 8 semanas (`src/components/seletor-recorrencia.tsx`). O app cria um pedido por data com o mesmo `serieId` (`src/lib/serie.ts`); cada um segue o fluxo normal (aceite, check-in, expiração, avaliação).
- Escolha de prestador: só aparece quem está livre em todas as datas. Endereço localizado uma vez; um push resumido para o prestador.
- Na tela do pedido, cartão da série com todas as datas: prestador "Aceitar/Recusar os N pendentes", tutor "Cancelar os próximos N" (um aviso só). Se algum horário ficou ocupado no meio do envio, o app avisa quantos foram criados.

## Distância, GPS ao vivo e vários pets

- **Distância:** ao salvar o perfil, bairro/cidade viram o centro do bairro (`users.geo`, nunca posição de rua; perfis antigos são completados na primeira abertura). A escolha de prestador mostra "~2,3 km" e tem a ordem "Perto".
- **GPS ao vivo** (`src/lib/rastreio.ts`, `src/components/mapa-ao-vivo.tsx`): em passeio e transporte, do "a caminho" à volta, o celular do prestador grava posição + trajeto em `pedidos/{id}/rastro/atual` (a cada ~15 s / 20 m, com a tela do pedido aberta). O tutor vê no mapa do OpenStreetMap (`mapa-osm.tsx`, tiles em imagem, sem chave de API) e os km percorridos. Antes de escalar: trocar o servidor de tiles por um provedor com plano.
- **Vários pets** (até 3, passeio e pet sitter): o prestador define "pet adicional" (`precos.petExtra`; em branco = um pet só). O pedido guarda `outrosPetIds`/`outrosPets`; as regras conferem dono, espécie/porte de cada pet e o valor (base + extra × pets a mais).

## Monitoramento de erros (Sentry)

- `src/lib/monitoramento.ts`: liga só com `EXPO_PUBLIC_SENTRY_DSN` e fora do modo dev; usuário identificado só pelo uid (sem e-mail/nome).
- Para ativar: criar conta em sentry.io → projeto React Native → copiar o DSN para `EXPO_PUBLIC_SENTRY_DSN` em `eas.json` (preview e production). O DSN não é segredo.
- Source maps (stack trace legível): criar um auth token no Sentry, salvar como segredo do EAS (`SENTRY_AUTH_TOKEN`), preencher `organization`/`project` no plugin `@sentry/react-native` do `app.json` e remover `SENTRY_DISABLE_AUTO_UPLOAD` do `eas.json`.

## Firebase App Check

- `src/lib/appCheck.ts` (Android/iOS: módulo nativo `@react-native-firebase/app-check` → token entregue ao SDK JS por `CustomProvider`) e `appCheck.web.ts` (reCAPTCHA Enterprise).
- Liga com `EXPO_PUBLIC_APPCHECK`: `playIntegrity` (já no perfil production) ou `debug` (APK de teste, com `EXPO_PUBLIC_APPCHECK_DEBUG_TOKEN`). Web: `EXPO_PUBLIC_RECAPTCHA_SITE_KEY`.
- Passos no console (nesta ordem):
  1. Firebase › App Check › app Android → Play Integrity (o SHA-256 já está cadastrado). Play Integrity só valida o app instalado pela Play Store (vincular o projeto no Play Console).
  2. Para APK de teste: gerar um token de depuração no console e colocá-lo em `EXPO_PUBLIC_APPCHECK_DEBUG_TOKEN` + `EXPO_PUBLIC_APPCHECK=debug` no perfil preview.
  3. Web: criar chave reCAPTCHA Enterprise e cadastrar no app da Web.
  4. Acompanhar as métricas (pedidos verificados × não verificados) e **só então** ativar a aplicação obrigatória no Firestore e no Authentication. Ativar antes bloqueia o app.
- iOS: `@react-native-firebase/app` exige `GoogleService-Info.plist` (registrar o app iOS no Firebase) antes do primeiro build iOS.

## Build Android (EAS)

```bash
EAS_NO_VCS=1 npx eas-cli@latest build -p android --profile preview   # APK para instalar
```

As variáveis `EXPO_PUBLIC_*` do build ficam no `eas.json` (o `.env.local` não sobe para a nuvem).

## Login com Google

- Web: pop-up (fallback para redirecionamento). Provedor ativado em `firebase.json`.
- Android/iOS: `@react-native-google-signin/google-signin`, só em build do EAS (no Expo Go o botão
  avisa). Falta: registrar o app Android no Firebase, cadastrar o SHA-1 da chave do EAS e definir
  `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` (OAuth "Web client").

## Próximos passos

- EAS Build (Android) + Google nativo + notificações push (Expo Push)
- GPS do passeio (`expo-location` + `react-native-maps`) no lugar do mapa ilustrativo
- Distância real até o prestador (geocodificação do bairro, como no CareLink)
- Pagamento com split e agregação de notas em Cloud Functions (plano Blaze)
- Login com Apple (exige conta Apple Developer)

## Pagamentos (Pagar.me, Pix com divisão automática)

Tutor paga por Pix depois que o prestador aceita; o Pagar.me divide o valor (85% para o
recebedor do prestador, 15% para o recebedor da plataforma, que paga a tarifa). O serviço só
começa pago (regras). Pedido pago e cancelado é estornado sozinho. Servidor em `functions/`.

Fica **desligado** até `config/pagamentos` ter `ativo: true`. Para ligar:

1. Firebase: mudar o projeto `petapp-rcs` para o plano **Blaze** (Cloud Functions).
2. Pagar.me: abrir a conta (CNPJ), pegar a chave secreta de teste (`sk_test_…`) e o id do
   recebedor da plataforma (`rp_…`).
3. Segredos (você digita; nunca vão para o Git):
   ```bash
   npx firebase-tools functions:secrets:set PAGARME_SECRET_KEY
   npx firebase-tools functions:secrets:set PAGARME_WEBHOOK_TOKEN
   ```
4. Deploy: `npx firebase-tools deploy --only functions` (pede `PAGARME_RECEBEDOR_APP` = `rp_…`).
5. No painel do Pagar.me, cadastrar o webhook
   `https://southamerica-east1-petapp-rcs.cloudfunctions.net/webhookPagarme?token=<PAGARME_WEBHOOK_TOKEN>`
   com os eventos `order.paid`, `order.payment_failed`, `order.canceled`, `charge.paid`,
   `charge.refunded` e `charge.payment_failed`.
6. Firestore (console): criar `config/pagamentos` com `ativo: true` (boolean).
7. Testar no sandbox; depois trocar a chave por `sk_…` de produção e fazer deploy de novo.
