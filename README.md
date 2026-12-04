# Acampamento de Verão · Juv IPBSB

App de inscrições com três abas:

- **Inscrição**: formulário em 10 etapas curtas, com opções clicáveis sempre que possível. Gera o termo de autorização e a ficha de saúde em PDF a partir das respostas, com aceite eletrônico por nome e CPF (data, hora, IP e hash do texto ficam registrados). Para menores de 16 que vão de ônibus, pede o termo de viagem assinado no gov.br.
- **Inscritos**: busca por número, CPF ou nome e sobrenome, mostrando só o nome mascarado e o status. Os detalhes só abrem no aparelho que fez a inscrição ou pelo link pedido por e-mail, sem cadastro nem senha. Mostra a linha do tempo, o valor a pagar e os PDFs.
- **Gestão** (login de organizadores): painel com números, filtros, aprovar/rejeitar, conferir documentos, confirmar pagamento, mensagens prontas de cobrança e de confirmação para o WhatsApp (com botão para abrir a conversa e baixar o comprovante em PDF), ajuste de valor/bolsa, quartos com distribuição automática, planilha Excel (6 abas), PDF de impressão em lote, configuração do evento e histórico de ações.

- **Fila do WhatsApp** (Gestão → WhatsApp): cobranças e confirmações pendentes, cada uma com "Abrir no WhatsApp" (abre a conversa sem salvar o contato, com a mensagem pronta). A confirmação leva o link do comprovante em PDF.
- **Autorização de viagem**: menor de 16 no ônibus preenche os dados do formulário oficial do CNJ, baixa o PDF preenchido, assina no gov.br e envia de volta.
- **Faixa**: até 16 anos é UPA automaticamente; 17 escolhe UPA ou UMP; 18 escolhe UPA, UMP ou Conselheiro; 19+ escolhe UMP ou Conselheiro. Quem é da UMP responde sobre a gincana.
- **Vagas**: o número não aparece para o público; quem passa do limite aparece na Gestão como "Lista de espera".

Stack: Next.js 16 + Postgres (Supabase) + Vercel. E-mails pelo Gmail da Juventude com senha de app (opcional).

**Pagamento fica fora do app**: não há PIX nem cobrança dentro dele. A organização manda o PIX pelo WhatsApp e só marca "Confirmar pagamento" no painel.

**E-mails** (só estes): link de acesso (quando o inscrito pede ou o organizador envia), inscrição não aprovada e autorização de viagem recusada.

## Fluxo de status

`Iniciada → (Aguardando documentação) → Aguardando aprovação → Aguardando pagamento → Confirmada`

A etapa de documentação só aparece para menores de 16 anos no ônibus. Rejeitada e Cancelada liberam a vaga.

## Colocar no ar

1. **Supabase**: crie um projeto (região São Paulo). Em *SQL Editor*, rode `db/schema.sql`.
2. **Variáveis**: copie `.env.example` para `.env.local` e preencha `DATABASE_URL` (connection string do *Transaction pooler*, porta 6543) e `SESSION_SECRET` (`openssl rand -base64 48`).
3. **Configuração inicial e primeiro administrador**:
   ```bash
   npm install
   ADMIN_EMAIL=voce@email.com ADMIN_SENHA='uma-senha-forte' ADMIN_NOME='Victor' npm run seed
   ```
4. **Vercel**: importe o repositório e cadastre as mesmas variáveis, mais `APP_URL` (o endereço final) e, para e-mails reais, `GMAIL_USUARIO` e `GMAIL_SENHA_APP`.
   (Alternativa sem terminal: rode `db/supabase-setup.sql` no SQL Editor, que cria tabelas, configuração e o primeiro admin.)
5. Entre em **Gestão → Configuração** e ajuste: datas do acampamento, janelas dos grupos, lotes, vagas e o texto oficial das regras.

Desenvolvimento local: `npm run dev` (com um Postgres local em `DATABASE_URL`, rode `npm run db:setup` para criar as tabelas).

## Decisões importantes

- **Sem cadastro**: cada inscrição tem um token secreto (só o hash fica no banco), guardado em cookie no aparelho; em outro aparelho, o link chega por e-mail sob pedido. "Enviar link de acesso" gera um token novo e invalida o anterior.
- **Busca pública** não expõe dados: nome mascarado ("Daniel R. G."), e-mail mascarado e status.
- **Arquivos** (termo gov.br enviado pelo inscrito, comprovante anexado pela organização) ficam no próprio Postgres, limitados a 4 MB. Os PDFs de termo e ficha são gerados na hora a partir dos dados, então não ocupam espaço.
- **Triagem da assinatura gov.br**: ao receber o PDF, o app confere se existe assinatura digital, se o certificado é do gov.br e se o nome do responsável aparece nele. O organizador confirma no botão "Validar no ITI" antes de aprovar.
- **Lote**: definido pela data em que o formulário é enviado.
- **LGPD**: aviso de privacidade no início, aceite do responsável para menores, histórico de quem abriu documentos e exportou planilhas, e botão para apagar fichas de saúde e autorizações após o acampamento.

## Limites do plano gratuito (para acompanhar)

Supabase free: 500 MB de banco e pausa após 1 semana sem uso (os dados ficam guardados). Gmail: cerca de 500 e-mails por dia (o app manda poucos). Vercel Hobby: uso não comercial; como o app não cobra nem processa pagamento, fica dentro do uso pessoal.
