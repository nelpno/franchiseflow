import { useState, useEffect } from 'react';
import { supabase } from '@/api/supabaseClient';
import MaterialIcon from "@/components/ui/MaterialIcon";
import AuthTela, { BotaoEntrada, CAMPO, ErroForm, ROTULO_CAMPO } from "@/components/auth/AuthTela";
import { linkWhatsAppMaxi } from "@/lib/contatoMaxi";
import { erroEntrada } from "@/lib/erroEntrada";
import "@/lib/instalarApp"; // guarda o convite do Android para "Pôr o app na tela do celular"

// Autofill de celular pode deixar espaco/maiuscula no e-mail. No reset, e-mail que nao casa
// com nenhum usuario devolve 200 vazio e NENHUM email e enviado (anti-enumeracao do Supabase).
const normalizeEmail = (value) => (value || '').trim().toLowerCase();

const TENTATIVAS = 5;
const ESPERA_SENHA = 60;
const ESPERA_LINK = 60; // o Supabase recusa outro pedido do mesmo e-mail antes disso

const LINK_TEXTO = "min-h-11 self-center text-[15px] font-semibold text-brand-dark hover:underline";

// Contagem regressiva em segundos (0 = parada).
function useContagem() {
  const [segundos, setSegundos] = useState(0);
  useEffect(() => {
    if (segundos <= 0) return undefined;
    const t = setTimeout(() => setSegundos((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [segundos]);
  return [segundos, setSegundos];
}

export default function Login() {
  // "entrar" | "link" (pedir o link) | "enviado" (o que fazer depois de pedir)
  const [tela, setTela] = useState('entrar');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [erro, setErro] = useState(null);
  const [erradas, setErradas] = useState(0);
  const [pausa, setPausa] = useContagem();
  const [esperaLink, setEsperaLink] = useContagem();
  // Link de convite ou de senha vencido/já usado: quem grava a marca é o AuthContext (auth_link_error).
  const [linkVencido, setLinkVencido] = useState(() => !!sessionStorage.getItem('auth_link_error'));

  useEffect(() => {
    if (!linkVencido) return;
    try {
      window.clarity?.('event', 'link_vencido_exibido');
    } catch {
      // Analytics nunca pode travar a tela
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const irPara = (nova) => {
    setTela(nova);
    setErro(null);
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    if (pausa > 0 || isLoading) return;
    setErro(null);
    setIsLoading(true);
    // Nunca fica carregando para sempre (depois de entrar, quem mostra a espera é o AuthContext)
    const seguranca = setTimeout(() => setIsLoading(false), 10000);
    try {
      const { error } = await supabase.auth.signInWithPassword({ email: normalizeEmail(email), password });
      if (error) throw error;
      sessionStorage.removeItem('auth_link_error');
    } catch (error) {
      const lido = erroEntrada(error);
      setErro(lido);
      if (lido.tipo === 'senha') {
        const total = erradas + 1;
        setErradas(total % TENTATIVAS);
        if (total >= TENTATIVAS) setPausa(ESPERA_SENHA);
      }
    } finally {
      clearTimeout(seguranca);
      setIsLoading(false);
    }
  };

  const pedirLink = async (e) => {
    e?.preventDefault();
    const limpo = normalizeEmail(email);
    if (!limpo || isLoading || esperaLink > 0) return;
    setErro(null);
    setIsLoading(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(limpo, {
        redirectTo: window.location.origin + '/set-password'
      });
      if (error) throw error;
      setLinkVencido(false);
      sessionStorage.removeItem('auth_link_error');
      setEsperaLink(ESPERA_LINK);
      setTela('enviado');
    } catch (error) {
      setErro(erroEntrada(error));
    } finally {
      setIsLoading(false);
    }
  };

  // Do erro de senha (ou do aviso de link vencido) direto para o pedido: com o e-mail na mão, já envia.
  const pedirLinkDireto = () => {
    if (normalizeEmail(email).includes('@')) pedirLink();
    else irPara('link');
  };

  const whatsappMaxi = linkWhatsAppMaxi();
  const campoEmail = (
    <div className="flex flex-col gap-1.5">
      <label htmlFor="email" className={ROTULO_CAMPO}>E-mail</label>
      <input
        id="email"
        name="email"
        type="email"
        inputMode="email"
        autoComplete="username"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        placeholder="seu@email.com"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        required
        className={`${CAMPO} ${erro?.tipo === 'senha' ? 'border-err' : 'border-surface-line'}`}
      />
    </div>
  );

  return (
    <AuthTela
      titulo="Sua unidade na palma da mão"
      frase="Vendas, estoque e clientes num lugar só."
      rodape={whatsappMaxi && (
        <a
          href={whatsappMaxi}
          target="_blank"
          rel="noopener noreferrer"
          className="flex min-h-11 items-center justify-center gap-2 text-base font-semibold text-ink-2 hover:text-ink"
        >
          <MaterialIcon icon="chat" size={20} className="text-ok-ink" />
          Não conseguiu? Fale com a Maxi
        </a>
      )}
    >
      {tela === 'enviado' ? (
        <>
          <div role="status">
            <h1 className="font-plus-jakarta text-2xl font-extrabold tracking-tight text-ink">Veja o seu e-mail</h1>
            {/* O Supabase responde sucesso até para e-mail que não existe: NUNCA afirmar que foi enviado. */}
            <p className="mt-2 text-base leading-relaxed text-ink-2">
              Se <strong className="text-ink [overflow-wrap:anywhere]">{normalizeEmail(email)}</strong> estiver cadastrado, o link chega em
              alguns minutos. Ele vale por 24 horas e abre a tela de criar a senha.
            </p>
            <p className="mt-2 text-base leading-relaxed text-ink-2">
              Não chegou? Olhe no spam e confira se é o e-mail que recebeu o convite.
            </p>
          </div>
          {erro && <ErroForm texto={erro.texto} />}
          <button
            type="button"
            onClick={pedirLink}
            disabled={esperaLink > 0 || isLoading}
            className="min-h-[52px] rounded-2xl border border-surface-line bg-white px-4 text-base font-bold text-ink hover:bg-surface disabled:cursor-not-allowed disabled:text-ink-3"
          >
            {esperaLink > 0 ? `Pedir de novo em ${esperaLink} s` : isLoading ? 'Pedindo…' : 'Pedir de novo'}
          </button>
          <div className="flex flex-wrap justify-center gap-x-4">
            <button type="button" onClick={() => { setEsperaLink(0); irPara('link'); }} className={LINK_TEXTO}>Trocar o e-mail</button>
            <button type="button" onClick={() => irPara('entrar')} className={LINK_TEXTO}>Voltar para entrar</button>
          </div>
        </>
      ) : (
        <>
          {linkVencido && tela === 'entrar' && (
            <div role="status" className="flex items-start gap-3 rounded-2xl bg-warn-soft px-3.5 py-3 text-warn-ink">
              <MaterialIcon icon="info" size={20} className="mt-0.5 shrink-0" />
              <div className="min-w-0 flex-1 text-base leading-snug">
                <p className="font-semibold">Esse link já foi usado ou venceu.</p>
                <p className="mt-0.5">Já criou a senha? É só entrar.</p>
                <button type="button" onClick={pedirLinkDireto} className="min-h-11 text-left font-bold underline underline-offset-4">
                  Ainda não: receber outro link
                </button>
              </div>
            </div>
          )}

          <div>
            <h1 className="font-plus-jakarta text-2xl font-extrabold tracking-tight text-ink">
              {tela === 'link' ? 'Receber link de acesso' : 'Entrar'}
            </h1>
            <p className="mt-1 text-base text-ink-2">
              {tela === 'link'
                ? 'Você recebe um link por e-mail e cria a sua senha.'
                : 'Você entra uma vez, e o acesso fica salvo neste aparelho.'}
            </p>
          </div>

          <form onSubmit={tela === 'link' ? pedirLink : handleLogin} className="flex flex-col gap-4">
            {campoEmail}

            {tela === 'entrar' && (
              <div className="flex flex-col gap-1.5">
                <label htmlFor="password" className={ROTULO_CAMPO}>Senha</label>
                <div className="relative">
                  <input
                    id="password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    placeholder="Sua senha"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    aria-describedby={erro ? 'erro-entrada' : undefined}
                    className={`${CAMPO} pr-14 ${erro?.tipo === 'senha' ? 'border-err' : 'border-surface-line'}`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                    className="absolute right-1 top-1 flex h-11 w-11 items-center justify-center rounded-xl text-ink-2 hover:text-ink"
                  >
                    <MaterialIcon icon={showPassword ? 'visibility_off' : 'visibility'} size={22} />
                  </button>
                </div>
              </div>
            )}

            {erro && (
              <ErroForm id="erro-entrada" texto={pausa > 0 ? 'Foram 5 senhas erradas. Espere 1 minuto ou crie uma senha nova.' : erro.texto}>
                {erro.tipo === 'senha' && tela === 'entrar' && (
                  <button type="button" onClick={pedirLinkDireto} className="min-h-11 text-left font-bold underline underline-offset-4">
                    Receber link para senha nova
                  </button>
                )}
              </ErroForm>
            )}

            <BotaoEntrada
              type="submit"
              carregando={isLoading}
              textoCarregando={tela === 'link' ? 'Pedindo o link…' : 'Entrando…'}
              disabled={tela === 'entrar' ? pausa > 0 : esperaLink > 0}
            >
              {tela === 'link'
                ? esperaLink > 0 ? `Espere ${esperaLink} s` : 'Enviar link'
                : pausa > 0 ? `Espere ${pausa} s` : 'Entrar'}
            </BotaoEntrada>

            <button type="button" onClick={() => irPara(tela === 'link' ? 'entrar' : 'link')} className={LINK_TEXTO}>
              {tela === 'link' ? 'Já tenho senha: entrar' : 'Primeiro acesso ou esqueceu a senha?'}
            </button>
          </form>
        </>
      )}
    </AuthTela>
  );
}
