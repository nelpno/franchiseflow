import AuthHero, { LogoMaxi } from "@/components/auth/AuthHero";
import MaterialIcon from "@/components/ui/MaterialIcon";

export const CAMPO =
  "h-[52px] w-full rounded-2xl border bg-surface px-4 text-[17px] text-ink outline-none placeholder:text-ink-3 focus:border-brand focus:ring-2 focus:ring-brand/20";
export const ROTULO_CAMPO = "text-base font-semibold text-ink";

/**
 * Moldura das telas de entrada (Entrar e Criar senha): faixa vermelha no celular e no tablet, vitrine ao lado
 * no computador, e o cartão branco com o formulário. `rodape` fica fora do cartão.
 */
export default function AuthTela({ titulo, frase, children, rodape }) {
  return (
    <div className="flex min-h-[100dvh] flex-col bg-surface text-ink lg:items-center lg:justify-center lg:p-6">
      <div className="bg-brand bg-farinha px-6 pb-16 pt-8 text-white lg:hidden">
        <div className="mx-auto flex w-full max-w-md flex-col gap-4">
          <LogoMaxi />
          <div>
            <p className="font-plus-jakarta text-[28px] font-extrabold leading-[1.15] tracking-tight [text-wrap:balance]">{titulo}</p>
            {frase && <p className="mt-2 text-base leading-snug">{frase}</p>}
          </div>
        </div>
      </div>
      <main className="w-full lg:flex lg:max-w-5xl lg:overflow-hidden lg:rounded-3xl lg:border lg:border-surface-line lg:bg-white">
        <AuthHero titulo={titulo} />
        <section className="-mt-10 flex w-full flex-col px-4 pb-8 lg:mt-0 lg:w-1/2 lg:justify-center lg:px-12 lg:py-10">
          <div className="mx-auto flex w-full max-w-md flex-col gap-4 rounded-3xl border border-surface-line bg-white p-5 lg:border-0 lg:p-0">
            {children}
          </div>
          {rodape && <div className="mx-auto mt-5 w-full max-w-md">{rodape}</div>}
        </section>
      </main>
    </div>
  );
}

// Erro dentro do formulário, perto do campo (o aviso flutuante sumia em segundos), com o que fazer.
export function ErroForm({ id, texto, children }) {
  return (
    <div id={id} role="alert" className="flex items-start gap-3 rounded-2xl bg-err-soft px-3.5 py-3 text-err">
      <MaterialIcon icon="error" size={20} className="mt-0.5 shrink-0" />
      <div className="min-w-0 flex-1 text-base leading-snug">
        <p className="font-semibold">{texto}</p>
        {children}
      </div>
    </div>
  );
}

export function BotaoEntrada({ carregando, textoCarregando, children, ...props }) {
  return (
    <button
      {...props}
      disabled={carregando || props.disabled}
      className="flex min-h-14 w-full items-center justify-center gap-2.5 rounded-2xl bg-brand px-4 text-[17px] font-bold text-white hover:bg-brand-dark disabled:cursor-not-allowed disabled:opacity-70"
    >
      {carregando && <MaterialIcon icon="progress_activity" size={22} className="animate-spin" />}
      {carregando ? textoCarregando : children}
    </button>
  );
}
