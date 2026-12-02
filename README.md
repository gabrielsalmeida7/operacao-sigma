# Operação Sigma

Sistema desktop gamificado para estudos de concursos — XP, níveis, streaks, missões, conquistas e projeções de futuro.

## Stack

- **Desktop:** Tauri 2
- **Frontend:** React + TypeScript + Vite
- **UI:** TailwindCSS + Shadcn/UI
- **Banco:** SQLite (`@tauri-apps/plugin-sql`)
- **Schema:** Prisma (migrations e tipos em dev)

## Pré-requisitos

1. [Node.js](https://nodejs.org/) 20+
2. [Rust](https://www.rust-lang.org/tools/install) (para build desktop)
3. [Tauri prerequisites (Windows)](https://tauri.app/start/prerequisites/)

## Instalação

```bash
cd Sigma
npm install
npx prisma generate
```

## Desenvolvimento

```bash
npm run tauri:dev
```

Na **primeira execução**, o Rust compila ~400 crates — pode levar **5–15 minutos**. As próximas abrem bem mais rápido.

Apenas frontend (sem Tauri):

```bash
npm run dev
```

> O banco SQLite só funciona dentro do app Tauri. O modo `npm run dev` exibe a interface, mas persistência requer `tauri:dev`.

### Erro `cargo metadata: program not found`

O Rust está instalado, mas o terminal não encontra o `cargo` no PATH. Opções:

1. **Reinicie o Cursor/terminal** após instalar o Rust (recomendado).
2. Use os scripts do projeto (`npm run tauri:dev`) — eles adicionam `%USERPROFILE%\.cargo\bin` ao PATH automaticamente.
3. Adicione manualmente ao PATH do Windows: `%USERPROFILE%\.cargo\bin`

## Build de produção

```bash
npm run build        # Frontend
npm run tauri:build  # Instalador Windows (.msi via NSIS)
```

## Scripts úteis

| Comando | Descrição |
|---------|-----------|
| `npm run db:push` | Sincroniza schema Prisma com SQLite local |
| `npm run db:seed` | Popula conquistas, missões e disciplinas |

## Funcionalidades

### V1
- Dashboard com nível, XP, streak e meta diária
- Timer de estudo com persistência
- Registro manual de questões e simulados
- Check-in diário com missão do dia
- Missões diárias/semanais com recompensas
- Conquistas automáticas
- Histórico mensal com gráficos
- Tela "Meu Futuro" com projeções
- Exportação de backup do banco

### V2
- Celebrações (level-up, conquistas, missões, meta diária)
- Taxa de acerto por disciplina
- Skill tree visual com cores por desempenho
- Feed de atividade (timeline)
- Relatório semanal comparativo
- Múltiplos editais alvo com disciplinas vinculadas

Ver [ROADMAP.md](ROADMAP.md) para melhorias futuras.

## Prévia web de Programação e Concursos

A prévia usa o SQLite do servidor em três telas de Programação. Conhecimento mostra a grade e permite registrar conclusões. Estudo reúne o cronômetro e os materiais. Histórico exibe as últimas 50 sessões finalizadas. Em Concursos, Editais cadastra e edita provas e matérias. Ciclos monta a fila, guarda o próximo bloco e permite reordenar os blocos pendentes e ajustar sua duração. O Guia do Ciclo explica a rotina. As sessões são registradas por matéria e separadas por área no histórico. O cronômetro continua após recarregar a página. Em Estudo de Concursos, é possível registrar questões e simulados por matéria, com tópico e segmento opcionais. O TQR guiado acompanha o próximo bloco do ciclo, retoma a fase após recarregar e conclui o bloco ao registrar o resultado. Com pelo menos 70% de acertos, o tópico atual é concluído. Abaixo de 70%, a próxima sessão da matéria começa pelo reestudo dos erros. O Histórico de Concursos mostra as sessões e os registros de questões mais recentes. Nesta prévia, a fila segue a ordem configurada em Ciclos. Os registros de questões atualizam os contadores do SQLite. A gamificação e a regeneração automática da fila ATRF continuam a cargo do desktop.

No Coolify, configure `SIGMA_WEB_USER` e `SIGMA_WEB_PASSWORD` como variáveis de execução. Use HTTPS. O navegador pede as credenciais ao abrir o site. Use credenciais exclusivas para o Sigma. O endpoint `/api/health` continua disponível para o healthcheck. Em execução local, use as mesmas variáveis com `npm run build` e `npm run server:start`.

Use uma montagem persistente no diretório definido por `SIGMA_DATA_DIR`, que é `/data` no Dockerfile. O servidor cria ou abre `sigma.db` nessa montagem. Para o primeiro teste, use uma cópia dedicada.

Teste do fluxo SQLite/API com `node --import tsx --test scripts/web-study.test.ts`.
