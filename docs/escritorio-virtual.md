# Escritório virtual

Tela `/escritorio` da interface. Mostra os agentes numa planta vista de cima, quem está com cada tarefa, os encaminhamentos entre eles e onde o trabalho parou quando precisa de você.

## Como executar

```bash
bun install          # ou npm install
bun run dev          # abre em http://localhost:5173/escritorio  (porta pode variar)
bun run test         # testes, incluindo src/test/escritorio.test.ts
```

## Modos

| Modo | De onde vêm os dados | O que acontece |
|---|---|---|
| **Demonstração** (padrão) | `DemoEngine` em `src/features/escritorio/demo.ts`, só no navegador | Agentes de exemplo, tarefas e arquivos fictícios. Três tarefas começam sozinhas: fluxo completo, devolução para ajuste e bloqueio. Nada é executado por IA, gravado ou publicado. |
| **Conectado** | Eventos recebidos do backend por SSE | Toda mudança de tarefa, todo deslocamento de avatar e todo balão corresponde a um evento recebido. Os botões (enviar tarefa, aprovar, retomar, cancelar) enviam comandos HTTP e esperam o evento de volta; nada muda na tela antes disso. |

O modo Demonstração usa exatamente o mesmo contrato de eventos do modo Conectado. A tela nunca lê estado do motor de demonstração.

## Fluxo

```
Você envia → Recepção → Pesquisa → Produção (roteiro → arte → edição) → Revisão
           → aprova: Sala de Direção (sua aprovação é obrigatória) → resultado no painel
           → devolve: volta para Produção, depois Revisão de novo
```

Estados de tarefa: aguardando, em execução, aguardando outro agente, aguardando sua aprovação, concluído e com erro. Um bloqueio aparece como "com erro: bloqueada", com o motivo e a ação esperada de você.

Quem assume cada passo é decidido pelas **skills**: `pesquisa`, `roteiro`, `design`, `edicao-video`, `revisao`, `distribuicao`. Se nenhum agente tiver a skill exigida, a tarefa bloqueia e pede que você cadastre alguém.

## Cadastrar um agente

1. Abra **Agentes e salas** no topo da tela.
2. Preencha nome, especialidade, skills separadas por vírgula (ex.: `roteiro, revisao`) e a sala.
3. Clique em **Cadastrar agente**.

Também dá para renomear e criar salas (até 6 de trabalho) e mudar a sala de um agente clicando nele. O cadastro fica salvo no navegador (`localStorage`, chave `escritorio:config:v1`). Os agentes de exemplo seguem os nomes do backend (`a1` a `a9`); as skills e salas atribuídas a eles são exemplos.

> Limitação: o cadastro ainda não vem do backend (`GET /api/agentes` não traz skills nem sala). Quando trouxer, basta trocar `loadConfig()` em `registry.ts`.

## Contrato de eventos (modo Conectado)

Fonte: `src/features/escritorio/types.ts` (`officeEventSchema`, validado com zod). Evento inválido é descartado e aparece como aviso na tela.

Campos comuns: `id` (único), `em` (ISO 8601), `tarefaId`, `resumo` (opcional, até 120 caracteres; é o texto do balão).

| `tipo` | Campos extras | Efeito |
|---|---|---|
| `tarefa_criada` | `titulo`, `descricao` | Tarefa aparece na Recepção, estado *aguardando*. |
| `tarefa_iniciada` | `agenteId`, `etapa` | *Em execução*. Na primeira vez, o agente vai à Recepção buscar a tarefa. |
| `tarefa_transferida` | `agenteId`, `paraAgenteId`, `etapa` | *Aguardando outro agente*. O agente leva a folha até a mesa do próximo. |
| `revisao_devolvida` | `agenteId`, `paraAgenteId`, `etapa`, `motivo` | Devolução para ajuste. |
| `tarefa_bloqueada` | `agenteId`, `motivo`, `acaoEsperada` | *Com erro: bloqueada*. Aparece em "Precisa de você". |
| `tarefa_retomada` | `agenteId` | Fecha o bloqueio, volta para *em execução*. |
| `aprovacao_solicitada` | `agenteId` | *Aguardando sua aprovação*. O agente leva até a Sala de Direção. |
| `aprovacao_decidida` | `decisao` (`aprovada` \| `ajustes` \| `rejeitada`), `paraAgenteId?`, `motivo?` | Sua decisão, registrada pelo backend. |
| `tarefa_concluida` | `agenteId`, `resultado: { resumo, arquivos: [{ nome, url? }] }` | *Concluído*, resultado no painel. |
| `tarefa_erro` | `agenteId`, `motivo` | *Com erro*. |

`etapa`: `recepcao`, `pesquisa`, `producao`, `revisao`, `aprovacao`. `agenteId` usa os ids do cadastro; `voce` é a Sala de Direção.

Exemplo:

```json
{"id":"ev-42","em":"2026-12-02T14:03:00Z","tipo":"tarefa_transferida","tarefaId":"t-7","agenteId":"a1","paraAgenteId":"a2","etapa":"producao","resumo":"Pesquisa concluída. Enviando para produção."}
```

### Rotas que o backend precisa expor

Base configurável na tela (padrão `http://127.0.0.1:4321/api/escritorio`):

| Método e rota | Corpo | Resposta |
|---|---|---|
| `GET /eventos` | — | `text/event-stream`, uma linha `data: <OfficeEvent JSON>` por evento. Ao conectar, enviar o histórico relevante antes dos eventos novos. |
| `POST /tarefas` | `{ titulo, descricao }` | 2xx; depois emitir `tarefa_criada`. |
| `POST /tarefas/:id/decisao` | `{ decisao, motivo? }` | 2xx; depois emitir `aprovacao_decidida` e o que vier a seguir. |
| `POST /tarefas/:id/desbloqueio` | `{ nota }` | 2xx; depois emitir `tarefa_retomada`. |
| `POST /tarefas/:id/cancelamento` | — | 2xx; depois emitir `tarefa_erro`. |

CORS: a interface roda em outra origem, então o backend precisa responder `Access-Control-Allow-Origin` para a origem da interface e aceitar `OPTIONS`.

## O que falta para conectar os agentes reais

Verificado em 02/12/2026 no backend local (`agencia-ia-autonoma`, somente leitura):

- **Não existe fluxo de eventos.** O servidor (`server/index.js`) só responde a consultas: `/api/historico`, `/api/execucoes`, `/api/agentes` etc. Não há SSE, WebSocket nem `EventEmitter`.
- **Execuções não têm tarefa.** `abrirExecucao`/`encerrarExecucao` registram agente, descrição e créditos, mas não ligam a execução a uma tarefa nem a uma etapa.
- **Agentes sem skills e sala.** `db.agentes` tem só `id` e `nome` (a1 a a9).
- **Sem CORS** e o servidor escuta apenas em `127.0.0.1:4321`, ou seja, só funciona com a interface rodando na mesma máquina.

Caminho sugerido, uma etapa por vez:

1. No backend, criar um emissor de eventos que grava cada `OfficeEvent` em `db.eventos` e o envia aos clientes SSE em `GET /api/escritorio/eventos`.
2. Emitir os eventos nos pontos onde o fluxo já muda de estado: criação de pauta (A1), avaliação, roteiro, revisão final, decisão da Sala de Direção (`/api/conteudos/:id/decisao`) e abertura/encerramento de execuções.
3. Expor as rotas de comando acima, reaproveitando a decisão que já existe (a aprovação humana continua obrigatória e passa a ser registrada no backend).
4. Adicionar `skills` e `salaId` em `db.agentes` e servir o cadastro pela API.

## O que foi testado

| Item | Como | Resultado |
|---|---|---|
| Fluxo completo, devolução (pela Revisão e por você), bloqueio com retomada, bloqueio por falta de skill com cancelamento | Testes unitários do motor e do redutor (`src/test/escritorio.test.ts`) | Passam |
| Os mesmos fluxos na tela, aprovação na Sala de Direção, filtro por tarefa, detalhe do agente, cadastro de agente persistindo após recarregar, layout no celular | Navegador automatizado (Chromium) na tela `/escritorio` | Passam, sem erros no console |
| Modo Conectado | Navegador + servidor SSE **de teste** que segue este contrato: conexão, evento inválido descartado com aviso, aprovação enviada por POST e conclusão chegando por evento | Passa |
| Backend real (`agencia-ia-autonoma`) | — | **Não testado**: o backend ainda não expõe eventos nem as rotas de comando |
