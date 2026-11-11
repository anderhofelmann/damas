# Damas

Jogo de **damas brasileiras** (8×8, captura obrigatória, lei da maioria, dama voadora, pedra captura para trás) para jogar contra o computador, no navegador — celular, tablet e desktop.

## Recursos
- 5 níveis de dificuldade (IA negamax com poda alfa-beta, tabela de transposição e aprofundamento iterativo, rodando em Web Worker)
- Treinador: dicas ligáveis, explicação do lance e comentário após cada jogada
- Desfazer, empate, desistir; partida salva na conta
- Cadastro/login (nome, e-mail e senha), pontuação e ranking
- Temas de tabuleiro e sons sintetizados
- Login com Google opcional (desligado por padrão)

## Estrutura
- `js/engine.js` — regras e IA (JS puro, usado na página e no worker)
- `js/app.js` — interface e contas
- `api/` — PHP (sessão, CSRF, dados em arquivos JSON por usuário)
- `data/` — criado em execução; não versionado

## Como rodar
Requer PHP 8+:

```bash
php -S localhost:8099
```

Abra http://localhost:8099/. O diretório de dados pode ser trocado com a variável de ambiente `DM_DATA_DIR`.

### Login com Google (opcional)
Crie `data/config.json` com `{"google_client_id": "SEU_ID.apps.googleusercontent.com"}`.

## Online
https://www.andercursos.com.br/damas/

## Licença
MIT
