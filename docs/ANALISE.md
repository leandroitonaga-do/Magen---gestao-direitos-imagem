# Gestão de Direitos de Imagem — Análise (Etapa A)

> Projeto Magen · Colégio Positivo — documento produzido antes da implementação,
> conforme a Seção 3 (Etapa A) do escopo. Premissas marcadas com **[P]**;
> decisões que precisam de confirmação marcadas com **[CONFIRMAR]**.

## 1. Resumo executivo

A organização coleta termos de autorização de uso de imagem em papel e não
consegue responder com segurança: *quem autorizou o quê, até quando, e em quais
fotos cada pessoa aparece*. A plataforma digitaliza o ciclo completo:

1. **Consentimento** — termos versionados e imutáveis, assinatura eletrônica por
   link seguro, evidência (IP, user-agent, hash do termo), revogação e vencimento.
2. **Fotografias** — eventos com código automático, upload em lote, detecção e
   identificação de rostos (sempre com revisão humana nos casos incertos) e
   avaliação automática da situação de cada foto para cada finalidade.
3. **Governança** — RBAC por unidade, trilha de auditoria imutável, LGPD
   (dados biométricos tratados como sensíveis), painel com indicadores.

O MVP roda 100% local (SQLite + armazenamento em disco + provedor facial
simulado), com **interfaces desacopladas** prontas para SharePoint (Microsoft
Graph), Azure AI Face e e-mail em produção.

## 2. Premissas adotadas

- **[P1]** A máquina de desenvolvimento **não tem Docker**; o MVP local usa
  **SQLite** via Prisma. O `docker-compose.yml` com PostgreSQL está pronto;
  a migração é trocar o provider e regenerar migrações. Consequência: os
  "enums" vivem na aplicação (`src/lib/domain/enums.ts` + Zod), não no banco.
- **[P2]** Uma única organização (Colégio Positivo) no MVP; o modelo já suporta
  multiorganização (`Organization`).
- **[P3]** Login local por e-mail/senha (bcrypt) simulando o que será
  Microsoft Entra ID; a estrutura de sessão não muda quando o OIDC entrar.
- **[P4]** Fotografia com pessoa **bloqueada nunca fica "parcialmente
  autorizada" automaticamente** — `PARTIALLY_AUTHORIZED` só existe após decisão
  humana (recorte/tarja). A máquina bloqueia e abre tarefa de revisão.
- **[P5]** Rosto **não identificado não bloqueia** a foto, mas impede a
  liberação (estado `UNIDENTIFIED_FACE` → revisão).
- **[P6]** Pessoa sem nenhum termo vigente = **não autorizada** (opt-in, LGPD).
- **[P7]** As marcas visuais vêm das pastas-modelo (`Logos/`): Positivo
  (principal), Semeador e Vila Olímpia (unidades da seed).
- **[P8]** Datas gravadas em UTC; exibição em `America/Sao_Paulo` (configurável).
- **[P9]** Placeholder de imagens da seed são SVGs geométricos — nunca fotos reais.

## 3. Arquitetura

```mermaid
flowchart LR
  subgraph Cliente
    P[Painel administrativo\nNext.js App Router] 
    A[Página pública de assinatura\n/assinar/token]
  end

  subgraph Servidor["Next.js (Server Components + Actions + Route Handlers)"]
    AUTH[Sessão JWT httpOnly\nlocal: e-mail e senha\nprod: Entra ID]
    RBAC[RBAC por papel e unidade]
    DOM[Domínio puro\nevaluatePhoto / faceAutoDecision]
    AUD[Auditoria append-only]
    W[Worker de fila]
  end

  subgraph Providers["Interfaces desacopladas (src/providers)"]
    S[StorageProvider\nlocal → SharePoint/Graph]
    F[FaceRecognitionProvider\nmock → Azure AI Face]
    N[NotificationProvider\nconsole → e-mail]
    Q[QueueProvider\nProcessingJob no banco]
    E[SignatureEvidenceProvider]
  end

  DB[(Prisma\nSQLite → PostgreSQL)]

  P --> AUTH --> RBAC --> DOM
  A --> E
  DOM --> AUD --> DB
  RBAC --> DB
  W --> Q --> DB
  W --> F
  W --> S
  W --> N
```

Pontos-chave:

- **O banco é a fonte oficial** de metadados e decisões; o armazenamento
  (disco/SharePoint) guarda apenas os binários com nomes aleatórios.
- **Processamento assíncrono**: upload só grava e enfileira; detecção,
  identificação e avaliação rodam no worker, com idempotência
  (`idempotencyKey`) e novas tentativas com backoff.
- **Reconhecimento facial nunca decide sozinho** (Seção 9): score acima do
  limite superior = "correspondência provável" (ainda consulta a autorização);
  entre limites = revisão humana; abaixo = não identificado.

## 4. Modelo de dados (resumo)

```mermaid
erDiagram
  Organization ||--o{ SchoolUnit : possui
  Organization ||--o{ User : possui
  User ||--o{ RoleAssignment : papeis
  SchoolUnit ||--o{ Person : pertence
  Person ||--o| Student : e
  Person ||--o| Guardian : e
  Person ||--o| Employee : e
  Guardian ||--o{ GuardianStudentRelationship : vincula
  Student ||--o{ GuardianStudentRelationship : vincula
  ConsentTermTemplate ||--o{ ConsentTermVersion : versoes
  Person ||--o{ ConsentAuthorization : autorizacoes
  ConsentTermVersion ||--o{ ConsentAuthorization : baseia
  ConsentAuthorization ||--o{ ConsentAuthorizationPurpose : finalidades
  ConsentPurpose ||--o{ ConsentAuthorizationPurpose : catalogo
  ConsentAuthorization ||--o{ ConsentEvidence : evidencias
  ConsentAuthorization ||--o{ ConsentRevocation : revogacoes
  Person ||--o{ FaceProfile : perfis
  FaceProfile ||--o{ FaceReference : referencias
  SchoolUnit ||--o{ PhotoEvent : eventos
  PhotoEvent ||--o{ PhotoAsset : fotos
  PhotoAsset ||--o{ DetectedFace : rostos
  DetectedFace ||--o{ FaceMatch : correspondencias
  PhotoAsset ||--o{ PhotoPermissionEvaluation : avaliacoes
  PhotoAsset ||--o{ ReviewTask : revisoes
```

Invariantes:

- `ConsentTermVersion` publicada é **imutável** (hash SHA-256 do conteúdo);
  mudanças geram nova versão e a antiga vira `ARCHIVED`/`SUPERSEDED`.
- Autorização guarda a **versão exata** aceita + IP + user-agent + hash +
  evidências; revogação nunca apaga, adiciona (`ConsentRevocation`).
- `PhotoAsset` tem `sha256` único por evento (dedupe de upload).
- `AuditLog` é append-only; nunca contém biometria/termos integrais/segredos.

## 5. Situações (máquinas de estado)

**Autorização**: `DRAFT → PENDING_SIGNATURE → ACTIVE → (EXPIRED | REVOKED)`;
`REJECTED` quando o responsável recusa; `SUPERSEDED` quando uma nova a substitui.
A regra `effectiveAuthorizationStatus` nunca confia só no status gravado:
recalcula pela data (o job diário materializa a mudança).

**Fotografia**: `UPLOADED → PROCESSING → (AUTHORIZED | BLOCKED |
REVIEW_REQUIRED | UNIDENTIFIED_FACE | NO_FACE_DETECTED | PROCESSING_ERROR)`;
`PARTIALLY_AUTHORIZED` apenas por decisão humana. Precedência do bloqueio:
se *uma* pessoa está bloqueada, a foto inteira bloqueia (Seção 8).

## 6. Mapa de telas (22 telas da Seção 19)

| # | Tela | Rota | Etapa |
|---|------|------|-------|
| 1 | Login | `/login` | ✅ B |
| 2 | Dashboard | `/painel` | ✅ B |
| 3 | Unidades | `/painel/unidades` | ✅ B |
| 4 | Pessoas (com filtros aluno/responsável/funcionário) | `/painel/pessoas` | ✅ B |
| 5–6 | Alunos / Responsáveis (visões filtradas de Pessoas) | `/painel/pessoas?tipo=…` | ✅ B |
| 7–8 | Modelos e versões de termo | `/painel/termos` | ✅ B (leitura) |
| 9 | Autorizações | `/painel/autorizacoes` | ✅ B (leitura) |
| 10 | Eventos | `/painel/eventos` | ✅ B (leitura) |
| 11 | Criação de evento | `/painel/eventos/novo` | Módulo 1 |
| 12 | Upload em lote (arrastar e soltar) | `/painel/eventos/[id]/upload` | Módulo 2 |
| 13 | Galeria com filtros | `/painel/galeria` | ✅ B (filtros básicos) |
| 14 | Detalhe da foto com caixas nos rostos | `/painel/galeria/[id]` | Módulo 3 |
| 15 | Revisão facial (lado a lado) | `/painel/revisao` | ✅ B (fila) / Módulo 3 (decisão) |
| 16 | Vencimentos | `/painel/vencimentos` | ✅ B |
| 17 | Revogações | `/painel/autorizacoes` + ação | Módulo 4 |
| 18 | Notificações | `/painel/notificacoes` | ✅ B |
| 19 | Auditoria | `/painel/auditoria` | ✅ B |
| 20 | Configurações | `/painel/configuracoes` | ✅ B (leitura) |
| 21 | Página pública de assinatura | `/assinar/[token]` | Módulo 5 |
| 22 | Recibo da autorização | `/assinar/[token]/recibo` | Módulo 5 |

## 7. Fluxos principais

**Assinatura (Seção 10)**: gerar link → validar token → identidade visual →
dados do responsável e aluno → termo completo → confirmação explícita →
finalidades → assinatura digitada/desenhada → foto facial de referência
(câmera ou arquivo, com aviso de privacidade, sem reconhecimento no navegador)
→ revisão → confirmação → recibo + evidências + auditoria.

**Upload e processamento (Seção 11)**: hash → dedupe → salvar original
(nome aleatório) → miniatura → metadados → fila → detectar rostos →
identificar (limites configuráveis) → avaliar autorizações
(`evaluatePhoto`) → atualizar situação → auditar.

**Vencimento/Revogação (Seção 13)**: job diário `CONSENT_EXPIRY_SCAN` marca
vencidas → localiza pessoas → reavalia fotos (`PHOTO_REEVALUATE`) → bloqueia →
notifica → audita. Revogação dispara o mesmo fluxo imediatamente.
**Nunca exclui imagens automaticamente** — bloqueia e aplica retenção.

## 8. Principais regras já implementadas (com testes)

- `evaluatePhoto` — todas as combinações da Seção 8 (23 testes passando):
  todos autorizados, um bloqueado, não identificado, revisão pendente,
  precedência de bloqueio, finalidade não coberta, múltiplas autorizações
  históricas, vencimento por data mesmo antes do job.
- `faceAutoDecision` — limites `FACE_MATCH_AUTO_APPROVE_THRESHOLD` /
  `FACE_MATCH_REVIEW_THRESHOLD`.
- RBAC — fotógrafo não altera termos; revisor não gerencia usuários;
  admin de unidade enxerga só a própria unidade.

## 9. Riscos

| Risco | Tipo | Mitigação |
|-------|------|-----------|
| Biometria é dado sensível (LGPD art. 5º II) | Jurídico | Opt-in explícito, finalidade explícita, retenção configurável, revisão do DPO **[CONFIRMAR]** |
| Falso positivo do reconhecimento facial | Técnico/Jurídico | Nunca decisão automática irreversível; faixa de revisão humana; trilha de quem confirmou |
| Termo juridicamente frágil | Jurídico | Versões imutáveis + hash + evidências; texto marcado como pendente de validação jurídica |
| Vazamento de imagens | Segurança | Nomes aleatórios, URLs autenticadas/temporárias, RBAC por unidade, logs sem biometria |
| Limites do Azure Face (acesso restrito da Microsoft) | Técnico | Provider desacoplado; formulário de acesso da Microsoft leva semanas — iniciar cedo **[CONFIRMAR]** |
| Projeto dentro de pasta Google Drive | Operacional | `node_modules`/`var` no .gitignore; recomendar mover para pasta local + Git remoto quando virar repositório |
| SQLite → PostgreSQL | Técnico | Prisma abstrai; enums já na aplicação; migração planejada na Etapa de produção |
| Grandes lotes de upload travando UI | Técnico | Fila assíncrona + upload com progresso por arquivo (Módulo 2) |

## 10. Plano incremental

- **Etapa A** — esta análise. ✅
- **Etapa B — Fundação** ✅ (entregue): estrutura, banco + seed, autenticação,
  RBAC, layout/navegação no padrão dos modelos, dashboard e 10 telas ligadas
  ao banco, providers locais, testes da regra central, lint/typecheck/build.
- **Módulo 1 — Eventos**: criação de evento com código `{CAT}-{ANO}-{SEQ}`,
  edição, etiquetas.
- **Módulo 2 — Upload e processamento**: drag-and-drop múltiplo com progresso,
  hash/dedupe, miniaturas reais (sharp), worker da fila, mock facial ponta a ponta.
- **Módulo 3 — Revisão facial e detalhe da foto**: caixas delimitadoras,
  confirmação/rejeição, reavaliação automática após decisão.
- **Módulo 4 — Vencimento, revogação e notificações**: job diário agendado,
  revogação com reavaliação imediata, tela de revogações.
- **Módulo 5 — Assinatura pública**: token seguro, formulário multi-etapa,
  captura facial com câmera, recibo, evidências completas.
- **Módulo 6 — LGPD**: painel do titular, exportação, eliminação/anonimização,
  relatório de auditoria, retenção.
- **Módulo 7 — Produção**: PostgreSQL, Entra ID, SharePoint/Graph, Azure Face,
  e-mail, implantação.

## 11. Decisões a confirmar

1. **[CONFIRMAR]** Nome definitivo da plataforma (provisório: "Gestão de
   Direitos de Imagem"; pasta do projeto: "Projeto Magen").
2. **[CONFIRMAR]** Unidades reais e marcas (seed usa Semeador e Vila Olímpia).
3. **[CONFIRMAR]** Catálogo de finalidades e canais (site, redes sociais,
   material impresso, mural interno, imprensa).
4. **[CONFIRMAR]** Vigência padrão do termo (seed: ano letivo).
5. **[CONFIRMAR]** Texto jurídico dos termos e aviso de privacidade (DPO).
6. **[CONFIRMAR]** Política de retenção de imagens bloqueadas (padrão: 180 dias).
7. **[CONFIRMAR]** Tenant do Microsoft 365 e permissões do Graph disponíveis.
8. **[CONFIRMAR]** Orçamento para Azure AI Face (ver estimativa no README).
9. **[CONFIRMAR]** Quando instalar Docker/PostgreSQL na máquina de dev.
