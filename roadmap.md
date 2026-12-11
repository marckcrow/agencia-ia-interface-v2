# Resumos semanais

- [x] Gerar três resumos via AI Gateway com dados demonstrativos, sem integrar o sistema original.
- [x] Exibir os resultados no Painel central e preservar aprovação humana.
- [x] Testar dados, regra de aprovação e geração na tela.

# Autenticação

- [ ] Oferecer cadastro e entrada por e-mail/senha, Google e Lovable, sem tabela de perfis.
- [ ] Proteger as telas administrativas e preservar o destino após o acesso.
- [ ] Exibir conta conectada e saída segura; validar o fluxo completo na prévia.

# Acesso por e-mail e senha

- [x] Confirmar e-mail/senha ativo e cadastro funcionando na prévia autenticada.
- [x] Exigir confirmação por e-mail para novas contas.
- [x] Diagnosticar a resposta "Unauthorized": bloqueio da camada de prévia antes do serviço de contas.
- [x] Mostrar erro em português para respostas que não sejam JSON e validar o fluxo.
