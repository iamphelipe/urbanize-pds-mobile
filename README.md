# Urbanize PDS — Aplicativo

Equipe: Phelipe, Alexandry, Letícia e Iury. Aplicativo acadêmico de testes.

## Desenvolvimento

```bash
npm ci
cp .env.example .env
npm run start -- --dev-client
```

Substitua o IP de exemplo em `.env` pelo IP da máquina que executa o backend acadêmico. No Android emulador, normalmente use `10.0.2.2`; no celular físico, use o IP da rede local e libere a porta 3333 somente na rede necessária.

Este projeto contém módulos nativos e requer um development build. Não conte com execução completa no Expo Go.

## Build independente

Nome: Urbanize PDS. Identificadores Android/iOS: `br.edu.urbanizepds.app`.

Primeiro crie e vincule um projeto Expo próprio para esta cópia, por exemplo usando `eas init`, verificando que o projeto selecionado é `urbanize-pds-mobile`. O identificador EAS não vem configurado. Não use credenciais de outro projeto.

Para Android, configure uma chave Google Maps acadêmica e restrita ao identificador e certificado deste aplicativo. Depois gere um APK de avaliação com `eas build --platform android --profile preview`. O perfil development gera o development client. Não há perfil de envio para lojas.

Google, Apple e push exigem configuração e credenciais independentes para os respectivos testes. Sem elas, registre esses cenários como bloqueados; use as contas com e-mail e senha criadas para demonstração. Para push Android, configure `PDS_GOOGLE_SERVICES_FILE` com um arquivo local do projeto acadêmico e configure também o serviço correspondente no backend.

Para iOS em aparelho real, será necessário provisionamento Apple próprio. Nenhuma conta ou certificado foi incluído nesta cópia.

## Testes

Execute `npm run test:unit`, `npm run typecheck` e `npm run lint`. Registre avaliações individuais, correções e resultados dos novos testes conforme `docs/TESTES.md`.
