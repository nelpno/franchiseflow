import { useState } from 'react';
import { supabase } from '@/api/supabaseClient';
import { useAuth } from '@/lib/AuthContext';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import MaterialIcon from "@/components/ui/MaterialIcon";
import AuthTela, { BotaoEntrada, CAMPO, ErroForm, ROTULO_CAMPO } from "@/components/auth/AuthTela";
import { erroEntrada } from "@/lib/erroEntrada";

// Uma regra da senha: círculo vazio até passar, verde com o check depois. Sempre à vista.
function Regra({ ok, children }) {
  return (
    <li className={`flex items-center gap-2 text-base ${ok ? 'font-semibold text-ok-ink' : 'text-ink-2'}`}>
      <MaterialIcon icon={ok ? 'check_circle' : 'radio_button_unchecked'} filled={ok} size={22} className="shrink-0" />
      {children}
    </li>
  );
}

export default function SetPassword() {
  const [password, setPassword] = useState('');
  // Um campo só, com a senha à vista (24/12/2026): ver o que digitou substitui o "repita a senha".
  const [visivel, setVisivel] = useState(true);
  const [isLoading, setIsLoading] = useState(false);
  const [erro, setErro] = useState(null);
  const { clearPasswordSetup, logout, user } = useAuth();
  const navigate = useNavigate();

  const isRecovery = sessionStorage.getItem('password_setup_type') === 'recovery';

  // 8+ caracteres, letra e número (16/09/2026): o servidor nunca exigiu maiúscula e minúscula.
  const temTamanho = password.length >= 8;
  const temLetraENumero = /[a-zA-Z]/.test(password) && /[0-9]/.test(password);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isLoading) return;
    if (!temTamanho || !temLetraENumero) {
      const faltam = 8 - password.length;
      setErro({
        tipo: 'regra',
        texto: !temTamanho ? `Falta${faltam === 1 ? '' : 'm'} ${faltam} caractere${faltam === 1 ? '' : 's'}.` : 'Use letras e números juntos.',
      });
      document.getElementById('password')?.focus();
      return;
    }

    setErro(null);
    setIsLoading(true);
    setVisivel(false); // o navegador só oferece guardar a senha de campo do tipo senha
    try {
      // Quem perdeu o convite (vale 24 h) cria a 1ª senha pelo "Esqueci a senha": é primeiro acesso do mesmo
      // jeito, com as boas-vindas e a trilha. Por isso quem diz é a conta, não o tipo do link (24/12/2026).
      const { data: { session } = {} } = await supabase.auth.getSession();
      const primeiroAcesso = session?.user ? !session.user.user_metadata?.password_set : !isRecovery;
      const { error } = await supabase.auth.updateUser({ password, data: { password_set: true } });
      // Digitou a senha que já tem (link velho do e-mail com a sessão ainda viva; o 422 "same_password"
      // prendia na tela). A senha está certa: segue.
      const mesmaSenha = error && (error.code === 'same_password' || /different from the old password/i.test(error.message || ''));
      if (error && !mesmaSenha) throw error;

      toast.success(
        mesmaSenha ? 'Essa já é a sua senha. Entrando…'
          : primeiroAcesso ? 'Senha criada! Boas-vindas à Maxi Massas.' : 'Senha nova criada.'
      );
      clearPasswordSetup();
      sessionStorage.removeItem('password_setup_type');
      // Franqueada de unidade em Primeiros passos cai DIRETO na trilha (29/11/2026). Quem decide é
      // o Layout, que sabe o status da trilha: unidade já concluída (2º gestor, reconvite) fica
      // na Início. A marca some quando a trilha abre (Onboarding.jsx).
      if (primeiroAcesso && user?.role === 'franchisee') {
        try { sessionStorage.setItem('abrir_trilha_apos_senha', '1'); } catch { /* sem storage: fica na Início */ }
      }
      navigate('/');
    } catch (error) {
      setErro(erroEntrada(error));
      setVisivel(true);
    } finally {
      setIsLoading(false);
    }
  };

  // A sessão do link acabou: volta à tela de entrar já com o aviso e o botão de pedir outro.
  const pedirOutroLink = () => {
    try { sessionStorage.setItem('auth_link_error', 'session_expired'); } catch { /* sem storage */ }
    clearPasswordSetup();
    logout();
  };

  return (
    <AuthTela titulo={isRecovery ? 'Crie uma senha nova' : 'Boas-vindas à família Maxi Massas'}>
      <div>
        <h1 className="font-plus-jakarta text-2xl font-extrabold tracking-tight text-ink">Crie sua senha</h1>
        {user?.email && (
          <p className="mt-1 text-base text-ink-2">
            Você vai entrar com <strong className="block text-ink [overflow-wrap:anywhere]">{user.email}</strong>
          </p>
        )}
      </div>

      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
        {/* Para o celular guardar a senha junto com o e-mail certo. */}
        <input type="email" name="email" autoComplete="username" value={user?.email || ''} readOnly hidden />
        <div className="flex flex-col gap-1.5">
          <label htmlFor="password" className={ROTULO_CAMPO}>Nova senha</label>
          <div className="relative">
            <input
              id="password"
              name="new-password"
              type={visivel ? 'text' : 'password'}
              autoComplete="new-password"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              placeholder="Crie uma senha"
              value={password}
              onChange={(e) => { setPassword(e.target.value); setErro(null); }}
              autoFocus
              aria-describedby="regras-senha"
              aria-invalid={erro ? true : undefined}
              className={`${CAMPO} pr-14 ${erro ? 'border-err' : 'border-surface-line'}`}
            />
            <button
              type="button"
              onClick={() => setVisivel((v) => !v)}
              aria-label={visivel ? 'Ocultar senha' : 'Mostrar senha'}
              className="absolute right-1 top-1 flex h-11 w-11 items-center justify-center rounded-xl text-ink-2 hover:text-ink"
            >
              <MaterialIcon icon={visivel ? 'visibility_off' : 'visibility'} size={22} />
            </button>
          </div>
        </div>

        <ul id="regras-senha" className="flex flex-col gap-1.5">
          <Regra ok={temTamanho}>8 caracteres ou mais</Regra>
          <Regra ok={temLetraENumero}>Letras e números</Regra>
        </ul>

        {erro && (
          <ErroForm texto={erro.texto}>
            {erro.tipo === 'sessao' && (
              <button type="button" onClick={pedirOutroLink} className="min-h-11 text-left font-bold underline underline-offset-4">
                Receber outro link
              </button>
            )}
          </ErroForm>
        )}

        <BotaoEntrada type="submit" carregando={isLoading} textoCarregando="Criando a senha…">
          Criar senha e entrar
        </BotaoEntrada>
      </form>
    </AuthTela>
  );
}
