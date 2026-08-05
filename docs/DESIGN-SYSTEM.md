# Design system inferido dos painéis-modelo

Fonte: `MODELO - Dupla Diplomaçao/Painel.html` (497 KB) e
`MODELO - Jornada de carreiras/PainelV3.html` (261 KB) + `REGRAS_UX.md`.
Implementado em `src/app/globals.css`.

## Cores (idênticas aos modelos)

| Token | Valor | Uso |
|-------|-------|-----|
| `--orange` | `#f5540f` | Cor primária, item de menu ativo, botões |
| `--amber` | `#ee920c` | Secundária, gradientes com o laranja |
| `--navy` | `#08254f` | Hero/banner, avatar (2ª cor mais usada no modelo) |
| `--bg` | `#f7f3ee` | Fundo da aplicação (off-white quente) |
| `--card` | `#ffffff` | Cartões |
| `--ink` | `#111` | Texto principal |
| `--muted` | `#6d6d6d` | Texto secundário |
| `--line` | `rgba(0,0,0,.08)` | Bordas |
| `--green` `--red` `--blue` `--purple` | `#1f6f3f` `#c0392b` `#2f6fed` `#7c3aed` | Estados/indicadores |

## Tipografia

`Inter, system-ui, -apple-system, "Segoe UI", sans-serif`, corpo 14px.
Títulos em peso 800; rótulos de seção em caps 11–13px com letter-spacing.

## Animações (assinatura visual dos modelos)

- `--anim-ease: cubic-bezier(.2,.75,.25,1)` e `--anim-bounce: cubic-bezier(.18,.9,.32,1.28)`
- Durações: `.28s` / `.5s` / `.75s`; stagger de `70–110ms`
- `menuCascade`: itens do menu entram da esquerda, em cascata (`--i` define o atraso)
- `panelBlockIn`: topbar (delay .4s) e hero (delay .56s) sobem com leve escala
- `viewSwap`: blocos de conteúdo sobem 10px em sequência ao trocar de tela
- `barGrow`: barras de dados crescem da esquerda com atraso incremental
- Count-up com ease-out cúbico nos números do dashboard
- `prefers-reduced-motion` desativa tudo

## Layout ("para onde vai" cada coisa)

- **Sidebar** (272px, branca, borda direita): marca **Colégio Positivo** no
  topo, menu com ícones de traço 1.8, item ativo `#fff3ea` + texto laranja,
  seções em caps, bloco de suporte no rodapé. No celular vira gaveta
  (`transform: translateX(-108%)`) com backdrop.
- **Topbar** sticky com blur: hambúrguer (mobile) + breadcrumb em caps +
  título da página + avatar navy + botão Sair.
- **Banner de informações (hero)**: gradiente navy→azul com brilho laranja,
  saudação "Olá, {nome}!" com o nome em `#ffb38a`, descrição, e **marcas das
  unidades à direita** (branco via filtro, máx. 3) — some no celular
  (padrão `hero-marcas` do modelo).
- **Dashboard**: grade de 4 `status-card` (faixa colorida de 5px à esquerda,
  hover levanta 3px), depois cartões com `bar-list`, depois tabela de
  atividade. Cartões com raio 20px e sombra `0 12px 36px rgba(27,33,48,.045)`.

## Regras de UX herdadas de REGRAS_UX.md (obrigatórias)

1. **Todo botão de ação assíncrona** desabilita e troca o texto
   ("Entrando…", "Enviando…") e restaura no sucesso **e** na falha.
2. **Confirmação antes de ações irreversíveis**, com ciência explícita
   quando houver aviso relevante.
3. Comunicações com conteúdo real e acolhedor — nada de mensagens vazias.

## Marcas

`public/marcas/`: `positivo.png` (principal — sidebar e login),
`semeador.png`, `vila-olimpia.png`, `passo-certo.png` (unidades — hero e
tela de Unidades). No hero as marcas são exibidas em branco
(`filter: brightness(0) invert(1)`), como no modelo.
