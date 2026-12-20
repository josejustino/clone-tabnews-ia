Projeto de clone do TabNews para o curso.dev, desenvolvido com Next.js e React.

Objetivo: recriar a experiência de uma plataforma de notícias e links focada em tecnologia, com uma estrutura simples e adequada para aprendizado e desenvolvimento incremental.

## Comandos

- `npm run dev`: inicia o servidor de desenvolvimento.
- `npm run build`: cria o build de produção.
- `npm run start`: inicia o servidor com o build de produção.
- `npm run lint`: executa o ESLint.
- `npm run format`: formata os arquivos com o Prettier.
- `npm run format:check`: verifica se os arquivos estão formatados.

## Testes E2E

- Toda rota deve ter um teste E2E que a acesse por HTTP através do servidor real e use o PostgreSQL real, sem mocks.
- Antes de executar `npm test` localmente, inicie o banco com `docker compose up -d`.
