# Auth (AuthContext.jsx), login, convite e e-mail de senha

> movido do CLAUDE.md em 14/11/2026, texto na íntegra.

- Race conditions: `lastAuthUserRef` + `lastSignedInTimeRef` + safety timeouts (8s init, 10s login). NÃO há mutex
- `onAuthStateChange('SIGNED_IN')`: setar `setIsLoading(true)` ANTES de `loadUserProfile`. Safety timeout 10s
- `onAuthStateChange('SIGNED_OUT')`: guard `lastSignedInTimeRef` (3s). NUNCA `getSession()` dentro do handler
- Login/SetPassword: `setIsLoading(false)` OBRIGATÓRIO no caminho de sucesso
- Detecção convite: `user_metadata.password_set` (PKCE não passa `type=invite`)
- "Nenhuma unidade vinculada a este acesso" = `profiles.managed_franchise_ids` vazio. O vínculo nasce no gatilho `handle_new_user` pelo `franchise_invites` com `status='pending'` e o mesmo e-mail; desde 29/11/2026 compara com `lower(trim())` (GRU Vila Augusta: convite com "M" maiúsculo, o Auth grava minúsculo, conta nasceu sem unidade). Consertar a conta: `update profiles set managed_franchise_ids = array['<uuid>','<evo>']` + convite `accepted`. SQL: `supabase/2026-11-29-convite-email-minuscula.sql`.
- Convite sem passar pela tela (30/11/2026, Araras): `insert into franchise_invites (franchise_id, email, status) values ('<evo_id>', '<email minúsculo>', 'pending')` + `POST /auth/v1/invite?redirect_to=https://app.maximassas.tech/set-password?type=invite` com a service role e corpo `{email, data:{role:'franchisee', nome, unidade}}` (o mesmo do n8n `franchise-invite`). Prova de saída: `auth_logs` com `user_invited` em ~3,6 s; a conta nasce com as 2 chaves da unidade.
- NUNCA `window.location.href` após signIn — `onAuthStateChange` cuida do redirect
- `profileLoadFailed` + `retryProfile()`: se perfil falha 2x, mostra retry UI (8s timeout)
- `resetPasswordForEmail` devolve SUCESSO para e-mail que NÃO existe (anti-enumeração): nunca exibir "email enviado"; mostrar o endereço digitado ("Se X estiver cadastrado...").
- "Não chegou o e-mail" do Auth: a prova está em `query_logs` source `auth_logs` (`POST /recover` ~1 ms sem `auth_event` = nada enviado; ~3,5 s com `user_recovery_requested` = saiu). `auth.audit_log_entries` (sempre vazia) e `recovery_sent_at` mentem. SMTP `smtp.gmail.com` `fabrica@`, 30/h, 60 s entre envios, OTP 1 h; estouro = 429, nunca 200 calado. O `referer` do log do GoTrue é o `redirect_to`, não a tela da pessoa. Vale igual para convite e magic link (caso de Bauru, 12/08/2026)
