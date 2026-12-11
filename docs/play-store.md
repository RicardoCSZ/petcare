# Petrilha — publicação na Play Store

Conta: **RCSouza Apps** (organização) · Pacote: `com.rcsouza.petrilha` · Contato: rcesarsouza94@gmail.com

## 1. Antes do primeiro build

- [ ] Firebase (`petapp-rcs`) → Adicionar app Android `com.rcsouza.petrilha` → baixar `google-services.json` e substituir o da pasta `petapp`.
- [ ] Cadastrar o SHA-1 de debug no app novo do Firebase: `5E:8F:16:06:2E:A3:CD:2C:4A:0D:54:78:76:BA:A6:F3:8C:AB:F6:25`.
- [ ] `npm run deploy:rules` (regras atualizadas).
- [ ] Publicar no site (repositório `ricardocsz.github.io`): `privacidade-petrilha.html`, `excluir-conta-petrilha.html` e o `index.html` atualizado.
- [ ] Deixar o repositório `RicardoCSZ/petcare` privado.

## 2. Gerar o AAB

```
npx eas build -p android --profile production
```

A EAS cria e guarda a chave de upload na primeira vez (responder **Yes** para gerar o keystore). O `versionCode` sobe sozinho a cada build.

Depois do primeiro envio ao Play Console: **Configuração → Integridade do app → Assinatura do app** → copiar o **SHA-1 da chave de assinatura do app** e cadastrar também no Firebase (sem isso o login com Google não funciona no app baixado da loja).

## 3. Ficha da loja

**Nome do app (30):** Petrilha – Passeio e Hospedagem

**Descrição curta (80):** Passeador, cuidador e transporte para seu pet, com profissionais verificados.

**Descrição completa:**

> O Petrilha conecta você a passeadores, cuidadores e motoristas de pet verificados perto de você, e aos pet shops da sua cidade.
>
> 🐾 **Passeio** — escolha a duração, acompanhe o trajeto ao vivo no mapa e receba fotos do passeio.
> 🏠 **Hospedagem** — seu pet fica na casa de um cuidador de confiança, com rotina marcada todos os dias e diário com fotos.
> 🚗 **Transporte e pet shop** — um motorista leva e traz seu pet do banho e tosa, ou agende direto na loja.
>
> **Segurança em primeiro lugar**
> • Prestadores com documentos, selfie e antecedentes conferidos pela equipe
> • Check-in e check-out com localização
> • Avaliações reais de outros tutores
> • Seu telefone e endereço ficam protegidos: a conversa é pelo chat do app
> • Botão de ajuda com veterinário 24 h durante o serviço
>
> **Tudo do seu pet em um lugar**
> Ficha com vacinas e cuidados, lembretes de saúde, histórico de serviços, favoritos e acesso compartilhado com a família.
>
> **Para prestadores e pet shops**
> Receba pedidos perto de você, organize sua agenda e acompanhe seus ganhos.
>
> Pagamento por Pix dentro do app.

**Categoria:** Estilo de vida · **Tags:** Animais de estimação

**Gráficos:** ícone 512×512 PNG; imagem de destaque 1024×500; 2 a 8 capturas de tela do celular (sugestão: início do tutor, escolha do prestador, passeio no mapa, diário da hospedagem, ficha do pet).

## 4. Conteúdo do app (Play Console → Política → Conteúdo do app)

- **Política de privacidade:** https://ricardocsz.github.io/privacidade-petrilha.html
- **Exclusão de conta (URL):** https://ricardocsz.github.io/excluir-conta-petrilha.html
- **Acesso ao app:** “Toda a funcionalidade requer login” → informar uma conta de teste de tutor (e-mail e senha) para a revisão do Google.
- **Anúncios:** Não contém anúncios.
- **Classificação de conteúdo:** categoria “Todos os outros tipos de app”; usuários interagem entre si (chat) = **Sim**; compartilha localização com outros usuários = **Sim**; compras digitais = Não; sem violência, sexo, drogas, apostas.
- **Público-alvo:** 18 anos ou mais. Não é voltado a crianças.
- **App de notícias / governo / saúde / financeiro:** Não.
- **Permissões de localização:** só em primeiro plano (sem localização em segundo plano).

## 5. Segurança dos dados (formulário)

- Coleta ou compartilha dados? **Sim** · Criptografados em trânsito? **Sim** · Usuário pode pedir exclusão? **Sim** (in-app e pelo link acima)

| Tipo de dado | Coletado | Compartilhado* | Obrigatório | Finalidade |
|---|---|---|---|---|
| Nome | Sim | Não | Sim | Funcionalidade, Gerenciamento da conta |
| E-mail | Sim | Não | Sim | Gerenciamento da conta |
| Telefone | Sim | Não | Sim | Gerenciamento da conta, Prevenção a fraudes |
| Endereço | Sim | Não | Sim | Funcionalidade |
| Outras infos (CPF, CNPJ) | Sim | Não | Não (só prestadores/lojas) | Prevenção a fraudes, Gerenciamento da conta |
| Localização precisa | Sim | Não | Não | Funcionalidade |
| Localização aproximada | Sim | Não | Sim | Funcionalidade |
| Informações financeiras (chave Pix, comprovante) | Sim | Não | Não | Funcionalidade |
| Fotos | Sim | Não | Não | Funcionalidade, Prevenção a fraudes |
| Mensagens no app | Sim | Não | Não | Funcionalidade |
| Biométricos? (*não há opção específica* — declarar como Fotos / Prevenção a fraudes) | | | | |
| Registros de falhas e diagnósticos | Sim | Não | Sim | Análise |
| IDs do dispositivo (token de push) | Sim | Não | Sim | Funcionalidade |

\* Pela definição do Google, envio a provedores de serviço (Firebase, AWS, Expo, Sentry) **não conta** como compartilhamento. Dados mostrados a outros usuários do app, por escolha do usuário, também não.

## 6. Lançamento

1. **Teste interno**: enviar o AAB, adicionar seu e-mail como testador, instalar pela Play Store e testar login com Google, pedido, pagamento e notificações.
2. **Produção**: promover a versão, país **Brasil**, revisão do Google (1 a 7 dias).
