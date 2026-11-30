# Painel Nika Baby

Painel financeiro (contas a pagar) da Nika Baby, publicado via GitHub Pages.
Os dados ficam **criptografados** dentro do `index.html`; o acesso é feito com usuário e senha.

## Como funciona a segurança
- `acessos.json`: chave **pública** (RSA-OAEP 2048) + a chave privada **cifrada com a senha de cada usuário** (PBKDF2 310k + AES-GCM). Não contém senhas nem dados financeiros legíveis.
- A cada publicação, os dados são cifrados com uma chave AES nova, que é cifrada com a chave pública.
- Quem publica (build) não precisa de nenhuma senha. Só quem tem usuário/senha consegue abrir.
- **Nenhum dado financeiro em texto puro entra neste repositório** (ver `.gitignore`).
- CPF/CNPJ dos fornecedores são removidos antes de cifrar (LGPD).
- Senhas: mínimo 12 caracteres, PBKDF2 com 600 mil iterações. Remover um usuário troca o par de chaves.
- Cada publicação substitui o histórico (commit único).

## Publicar um mês novo
1. `cd ferramentas && npm i`
2. `node parse.mjs <exportacao-conta-azul.xls> <pasta-lotes>/AAAA-MM.json "Contas a pagar — mês/AAAA" AAAAMM`
3. `node build.mjs template.html ../acessos.json <pasta-lotes> ../index.html`
4. `bash ferramentas/publicar.sh "Painel: mês/AAAA"` — publica como commit único (sem histórico de versões antigas).

A pasta de lotes fica fora do repositório (os lotes em texto puro nunca são commitados).

## Usuários
Criados/alterados na página de Acessos (o próprio `ferramentas/template.html`, aberto sem dados), que gera um novo `acessos.json`.
