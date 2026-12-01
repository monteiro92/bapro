# Configuração do checkout de impulsionamento

O checkout PIX usa o backend Express (server.js) e nunca concede créditos a partir do navegador.

## Dependências e implantação

- Instale as dependências atualizadas com `npm install` (o backend usa `firebase-admin`).
- Faça o deploy do servidor Node/Express; não publique apenas a pasta estática `dist`, pois as rotas `/api/asaas-*` precisam estar ativas.
- Publique também `firestore.rules` e `storage.rules` no projeto Firebase. As regras do Firestore liberam somente leitura pública do espelho não sensível `order_tracking` e dos cards `destaques_ativos`; gravações financeiras continuam exclusivas do backend Admin.
- Para o Modo Demo, habilite o provedor **Anônimo** em Firebase Authentication → Sign-in method. O login E-mail/Senha e o cadastro de restaurantes permanecem no mesmo fluxo.
- Configure as regras de Storage de `storage.rules` no Firebase Storage.

## Segredos do servidor

Configure no gerenciador de segredos da hospedagem, nunca no código do navegador:

- `ASAAS_API_KEY`: chave privada da API Asaas.
- `ASAAS_BASE_URL`: produção `https://api.asaas.com/v3`; para testes, use a URL oficial do sandbox.
- `ASAAS_WEBHOOK_TOKEN`: token aleatório longo, igual ao token configurado no webhook do Asaas.
- `FIREBASE_SERVICE_ACCOUNT_JSON`: JSON da conta de serviço Firebase Admin em uma única variável secreta. Se a hospedagem já fornece Application Default Credentials, pode ser omitida.

## Modo demonstração

O botão de simulação aparece apenas para sessões anônimas criadas pelo botão Modo Demo. Para testar a liberação de destaque/créditos sem cobrança, configure `ASAAS_ENABLE_TEST_SIMULATION=true` somente em ambiente de homologação. Em produção, mantenha `false` (ou remova a variável). O endpoint de simulação recusa contas autenticadas comuns e não chama o Asaas; a rota de cobrança PIX real também bloqueia sessões anônimas.

## Webhook Asaas

Cadastre no painel Asaas a URL pública:

`https://SEU-DOMINIO/api/asaas-webhook`

Configure o token de autenticação do webhook com o mesmo valor de `ASAAS_WEBHOOK_TOKEN` e habilite os eventos de pagamento recebido (`PAYMENT_RECEIVED`). O servidor consulta o pagamento diretamente na API Asaas e confere o valor antes de creditar qualquer benefício. O processamento é idempotente.

## Regras de segurança

- Não crie regras de cliente que permitam escrever em `asaas_payments`, `destaques_ativos` ou nos campos de saldo/destaque da loja.
- A chave Asaas e a credencial Firebase Admin nunca devem usar prefixo `VITE_`.
- O destaque e os créditos só são liberados após webhook autenticado e confirmação `RECEIVED` consultada no Asaas.
