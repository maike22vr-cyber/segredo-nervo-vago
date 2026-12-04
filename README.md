# O Segredo do Nervo Vago — Funil + Painel de Inteligência & UTMs

Repositório oficial pronto para deploy gratuito na **Vercel** com rastreamento próprio em **Supabase** e integração de vendas reais via **Webhook da Hubla**.

## Rotas do Projeto
- `/` ou `/nervo-vago` — Funil interativo de 28 telas (**O Segredo do Nervo Vago** → Checkout Hubla `R$ 47`)
- `/admin` ou `/admin-vago` — Central de Inteligência de Funil, Gargalos, Dores/Desejos e Rastreamento de Vendas por UTM (PIN padrão: `2026`)
- `/api/track` — Endpoint Serverless que grava cada avanço de tela, tempo por pergunta e UTMs no Supabase
- `/api/stats` — Endpoint Serverless protegido por PIN que alimenta o painel administrativo
- `/api/hubla-webhook` — Endpoint Serverless para colar na Hubla e registrar vendas pagas automaticamente

## Variáveis de Ambiente na Vercel (`Settings → Environment Variables`)
1. `SUPABASE_URL` — URL do seu projeto no Supabase (ex.: `https://xxxx.supabase.co`)
2. `SUPABASE_SERVICE_ROLE_KEY` — Chave `service_role` (em *Project Settings → API* no Supabase)
3. `ADMIN_PIN` — Senha numérica ou texto para abrir o `/admin` (ex.: `2026`)
