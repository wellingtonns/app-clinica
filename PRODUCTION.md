# Stetic Soft em produção

Arquitetura alvo:

- Vercel Hobby para frontend Vite e funções serverless em `/api`.
- Supabase Free com PostgreSQL.
- Prisma ORM.
- Redis (Upstash) opcional, só para cache e limite de tentativas de login.

## Variáveis de ambiente

Configure na Vercel e localmente, sem commitar valores reais:

```env
POSTGRES_PRISMA_URL="postgresql://USER:PASSWORD@HOST:6543/postgres?pgbouncer=true&connection_limit=1"
POSTGRES_URL_NON_POOLING="postgresql://USER:PASSWORD@HOST:5432/postgres"
NEXT_PUBLIC_APP_NAME="Stetic Soft"
JWT_SECRET="gere-um-valor-longo-e-seguro"
BLOB_READ_WRITE_TOKEN="criado-ao-conectar-o-vercel-blob"
ADMIN_EMAIL="admin@sua-clinica.com"
ADMIN_PASSWORD="gere-uma-senha-forte"
APP_URL="https://seu-dominio.vercel.app"
RESEND_API_KEY="re_..."
EMAIL_FROM="SteticSoft <contato@seu-dominio.com>"
```

Use `POSTGRES_PRISMA_URL` com o pooler do Supabase para runtime e `POSTGRES_URL_NON_POOLING` com a conexao direta para migrations. A integracao Supabase da Vercel cria essas variaveis automaticamente.
Use `JWT_SECRET` para assinar o cookie httpOnly de sessão. Em produção, gere um valor forte e exclusivo.
Use `BLOB_READ_WRITE_TOKEN` para salvar imagens, contratos e arquivos do paciente no Vercel Blob. Para dados de paciente, prefira um Blob store privado; o app entrega os arquivos por uma rota autenticada em `/api/blob/file`.
Use `APP_URL` com a URL publica de producao, sem barra no final. `RESEND_API_KEY` e `EMAIL_FROM` habilitam o envio dos links de redefinicao de senha; o remetente precisa estar autorizado no Resend.

## Primeiro deploy

1. Criar o projeto no Supabase.
2. Configurar `DATABASE_URL` e `DIRECT_URL`.
3. Rodar migrations:

```bash
npm run prisma:deploy
```

4. Criar ou atualizar o usuario administrador inicial. Antes do comando, defina
   `ADMIN_EMAIL` e `ADMIN_PASSWORD` no ambiente local conectado ao banco de producao:

```bash
npm run prisma:seed
```

5. Fazer deploy na Vercel.

## Usuários

O cadastro público (`/cadastro` e `/api/auth/register`) está desativado. Para criar ou redefinir
o administrador:

- Pela Vercel: defina `ADMIN_EMAIL` e `ADMIN_PASSWORD` (mínimo 8 caracteres) em Production e faça
  um redeploy. O build roda o seed depois das migrations. Depois de entrar, remova as duas variáveis,
  senão a senha volta para esse valor a cada deploy.
- Localmente: rode `npm run prisma:seed` com as mesmas variáveis apontando para o banco desejado.

### Multi-clínica e papéis

Cada usuário pertence a uma clínica (`User.clinicId`) e tem uma função (`User.role`):

| Função | Acesso |
| --- | --- |
| `CLINIC_ADMIN` | Tudo da clínica, incluindo usuários e configurações |
| `RECEPTIONIST` | Pacientes, agenda e financeiro; consulta profissionais e estoque; não vê prontuários |
| `PROFESSIONAL` | Agenda, pacientes e prontuários; consulta profissionais e estoque; não vê o financeiro |
| `FINANCIAL` | Financeiro e estoque; consulta pacientes, agenda e profissionais |

A matriz fica em `api/_lib/roles.js` e é aplicada no backend em toda rota. A clínica do usuário
vem sempre da sessão (banco), nunca de parâmetro enviado pelo navegador.

O administrador da plataforma (`User.isPlatformAdmin = true`) acessa `/admin`: painel, lista de
clínicas, criação de clínica com o primeiro administrador, alteração de status e usuários. Ele vê
apenas totais da clínica, nunca dados de pacientes.

Para marcar um usuário como administrador da plataforma, rode o seed com:

```env
ADMIN_EMAIL="voce@empresa.com"
ADMIN_PASSWORD="senha-forte"
ADMIN_PLATFORM="true"
# opcional: clínica à qual o usuário fica vinculado (padrão: clinic_principal)
ADMIN_CLINIC_ID="clinic_principal"
```

Status de clínica: `TRIAL` (em teste) e `ACTIVE` (ativa) têm acesso; `SUSPENDED`, `INACTIVE` e
`CANCELED` bloqueiam o login e todas as rotas da clínica na hora, sem apagar dados. O fim do período
de teste (`trialEndsAt`) ainda é só informativo.

## Migrations

O build da Vercel só roda `prisma migrate deploy` quando `VERCEL_ENV=production`. Deploys de
Preview não aplicam migrations. Mesmo assim, configure em Preview um banco separado do de produção.

### Migration 000007_multi_tenant

Só adiciona estruturas; não apaga tabela nem coluna:

- cria a tabela `Clinic` e, se já houver dados, a clínica `clinic_principal`;
- adiciona `clinicId` em todas as tabelas de negócio e preenche os registros existentes com `clinic_principal`;
- converte o papel antigo dos usuários (`Administrador` → `CLINIC_ADMIN`, `Recepção` → `RECEPTIONIST`,
  `Profissional` → `PROFESSIONAL`, outros → `RECEPTIONIST`);
- troca a exclusão em cascata de agendamentos ao apagar profissional por bloqueio (`RESTRICT`);
- cria a tabela `AuditLog`.

Antes de aplicar em produção: faça backup do banco no Supabase e confira se os papéis antigos dos
usuários estão entre os valores acima.

## Testes

Os testes de integração da API rodam contra um PostgreSQL local descartável e se recusam a rodar
em outro host:

```bash
TEST_DATABASE_URL="postgresql://postgres:SENHA@localhost:5432/steticsoft_test" npm test
```

Eles aplicam as migrations, criam duas clínicas e verificam isolamento entre clínicas, permissões
por função, regras de negócio e o admin da plataforma.

## Cache opcional

Com `KV_REST_API_URL` e `KV_REST_API_TOKEN` (Upstash Redis), as leituras de `/api/clinic` e o limite de
tentativas de login usam Redis. Sem essas variáveis, o app funciona sem cache e o limite de tentativas
fica em memória por instância.

## Build

O build já executa `prisma generate` antes do Vite:

```bash
npm run build
```

## Dados

O app não usa `localStorage` como fonte principal. Os dados são carregados de `/api/clinic` e persistidos no PostgreSQL:

- Pacientes
- Profissionais
- Agendamentos
- Pagamentos
- Lançamentos financeiros
- Produtos
- Movimentações de estoque
- Registros operacionais do paciente

Para dados de teste opcionais, rode:

```bash
SEED_SAMPLE_DATA=true npm run prisma:seed
```
