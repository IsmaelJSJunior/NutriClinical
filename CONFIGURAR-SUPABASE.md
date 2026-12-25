# Como configurar o Supabase no NutriClinical

Faça isso uma vez só. Leva uns 15 minutos.

O NutriClinical é uma **plataforma**:
- **Administrador** (você): cria e gerencia as contas dos profissionais.
- **Profissionais** (nutricionistas, médicos, educadores físicos...): cada um vê **só os próprios pacientes**.
- **Pacientes**: entram com código + senha e veem só o próprio plano.

## 1. Criar o projeto
1. Acesse https://supabase.com e crie uma conta (pode entrar com o GitHub).
2. Clique em **New project**.
3. Dê um nome (ex.: `nutriclinical`), crie uma **senha do banco** forte e guarde-a.
4. Em **Region**, escolha **South America (São Paulo)**. Isso ajuda com a LGPD.
5. Clique em **Create new project** e espere uns 2 minutos.

## 2. Criar as tabelas e as regras de segurança
1. No menu da esquerda, clique em **SQL Editor** → **New query**.
2. Abra o arquivo [`supabase/schema.sql`](supabase/schema.sql), copie **tudo** e cole no editor.
3. Clique em **Run**. Deve aparecer "Success. No rows returned".

> Se você já tinha rodado uma versão antiga deste arquivo, pode rodar de novo: ele atualiza o que precisa.

## 3. Desligar o cadastro público
Ninguém cria conta sozinho: você cria os profissionais pelo painel de administrador, e os profissionais criam os pacientes.
1. Vá em **Authentication** → **Sign In / Providers** (ou **Providers**).
2. Em **Email**, **desligue** a opção **Allow new users to sign up**.
3. Salve.

## 4. Ajustar o endereço do site (para o "Esqueci minha senha")
1. Vá em **Authentication** → **URL Configuration**.
2. Em **Site URL**, coloque `https://nutriclinical.vercel.app`.
3. Em **Redirect URLs**, adicione `https://nutriclinical.vercel.app` e também `http://localhost:8083` (para testar no seu PC).

> O e-mail de teste que vem no Supabase é bem limitado (poucos envios por hora e, em geral, só para quem é da equipe do projeto). Enquanto você não configurar um serviço de e-mail próprio (SMTP), use o botão **Nova senha** do painel de administrador para os profissionais.

## 5. Criar a SUA conta de administrador
1. Vá em **Authentication** → **Users** → **Add user** → **Create new user**.
2. Digite o **seu** e-mail e uma senha forte. Marque **Auto Confirm User**.
3. Volte ao **SQL Editor**, cole o comando abaixo **trocando o e-mail** e clique em **Run**:

```sql
insert into public.profiles (id, role, full_name, display_name)
select id, 'admin', 'Administrador', 'Administrador' from auth.users where email = 'SEU_EMAIL@exemplo.com'
on conflict (id) do update set role = 'admin', patient_code = null, nutri_id = null;
```

Deve aparecer "Success. 1 row affected". Se aparecer "0 rows", o e-mail está diferente do cadastrado.

## 6. Copiar as chaves para o arquivo `.env`
1. No Supabase, vá em **Project Settings** → **API** (ou **API Keys**).
2. Abra o arquivo `.env` na pasta `NutriClinical` e acrescente (use o `.env.example` como modelo):

```
VITE_SUPABASE_URL="(Project URL)"
VITE_SUPABASE_ANON_KEY="(chave anon / publishable)"
SUPABASE_SERVICE_ROLE_KEY="(chave service_role / secret)"
```

Opcional: `VITE_CONTACT_URL` (link para quem quer pedir acesso, ex.: seu WhatsApp `https://wa.me/55...`) e `PROFESSIONAL_DAILY_AI_LIMIT` (usos de IA por profissional por dia; padrão 60).

⚠️ A chave **service_role** dá acesso total ao banco. Ela fica só no `.env` (que não vai para o GitHub). Nunca a cole em chat, e-mail ou no código.

## 7. Colocar as chaves na Vercel (para o site publicado funcionar)
O arquivo `.env` só vale no seu computador. O site publicado lê as chaves da Vercel:
1. Acesse https://vercel.com, abra o projeto **nutriclinical** → **Settings** → **Environment Variables**.
2. Adicione, uma por uma (nome exatamente igual), com os mesmos valores do `.env`:

| Nome | De onde vem |
|---|---|
| `VITE_SUPABASE_URL` | Project URL do Supabase |
| `VITE_SUPABASE_ANON_KEY` | chave anon / publishable |
| `SUPABASE_SERVICE_ROLE_KEY` | chave service_role / secret (marque como **Sensitive**) |
| `GEMINI_API_KEY` | sua chave do Google Gemini (marque como **Sensitive**) |

3. Vá em **Deployments** → três pontinhos do mais recente → **Redeploy**. Sem isso as chaves não entram no site.
4. Abra https://nutriclinical.vercel.app/api/health. Deve aparecer `"banco":"configurado"` e `"ia":"configurada"`.

## 8. Testar
No site publicado (https://nutriclinical.vercel.app), siga a lista de conferência abaixo. Para rodar no seu computador, no terminal, dentro da pasta `NutriClinical`:

```
npm install
npm run dev
```

E abra http://localhost:8083. Confira:
1. Clique em **Entrar** e use o e-mail e a senha do passo 5. Deve abrir o seu **painel de profissional**.
2. Toque em **Administração** (ícone de escudo no topo) → **Novo profissional**, preencha os dados e crie a conta. Copie a senha que aparece.
3. Saia (menu no canto superior direito → **Sair**) e entre com o e-mail e a senha do profissional.
4. Crie uma **Nova consulta** com código (ex.: `TESTE1`) e senha (mínimo de 6 caracteres) para o paciente.
5. Saia, clique em **Sou paciente** e entre com `TESTE1` + a senha. Deve aparecer **só** o plano desse paciente.
6. Crie um **segundo profissional** e confira que ele **não** vê o paciente `TESTE1`.

## Como funciona
- **Cada profissional só enxerga os próprios pacientes.** Isso é garantido pelas regras do banco (RLS), não só pela tela.
- **Desativar um profissional** (no painel) bloqueia o login dele e o acesso dos pacientes dele. Nenhum dado é apagado; dá para reativar.
- **Senhas não ficam salvas no prontuário.** Depois de cadastrar, o app mostra a senha para você copiar e enviar. Se o paciente esquecer, o profissional usa o botão **Nova senha**.
- Profissionais podem trocar a própria senha pelo **Esqueci minha senha** (chega um e-mail).
- O código do paciente é único na plataforma inteira (é usado no login).
- A IA só funciona para quem está logado. Cada paciente pode gerar até 4 receitas por dia, e cada profissional tem um limite diário de usos da IA.
- Se a IA estiver fora do ar, o plano vem marcado como **MODELO GENÉRICO** e o app avisa.
