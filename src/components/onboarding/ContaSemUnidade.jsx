import { useAuth } from "@/lib/AuthContext";
import { invalidarFranquias } from "@/lib/franchisesCache";
import { linkWhatsAppMaxi } from "@/lib/contatoMaxi";
import MaterialIcon from "@/components/ui/MaterialIcon";
import logoImg from "@/assets/logo-maxi-massas-optimized.png";

// Conta de franqueada que ainda não está ligada a nenhuma unidade (29/11/2026).
// Antes ela entrava num app inteiro de telas vazias, com 3 textos diferentes de aviso e
// nenhum botão (GRU Vila Augusta: 3 visitas em 3 dias tocando no aviso). Agora é uma tela
// só, com o que fazer: falar com a Maxi já com o e-mail na mensagem, e "Tentar de novo"
// recarrega o perfil (o vínculo feito pela Maxi aparece sem sair e entrar).
export default function ContaSemUnidade() {
  const { user, logout, retryProfile } = useAuth();
  const email = user?.email || "";
  const primeiroNome = (user?.full_name || "").includes("@") ? "" : (user?.full_name || "").split(" ")[0];
  const whatsapp = linkWhatsAppMaxi(
    `Olá! Criei minha senha no app da Maxi Massas, mas minha conta ainda não está ligada à unidade. Meu e-mail de acesso é ${email}.`
  );

  return (
    <div className="min-h-screen bg-surface flex flex-col">
      <div className="flex-1 flex flex-col px-6 py-8 max-w-lg w-full mx-auto">
        <img src={logoImg} alt="Maxi Massas" className="h-9 w-auto object-contain self-start mb-8" />

        <span className="w-14 h-14 rounded-2xl bg-brand-soft text-brand flex items-center justify-center mb-5">
          <MaterialIcon icon="link" size={30} />
        </span>
        <h1 className="font-plus-jakarta font-extrabold text-[26px] leading-tight text-ink mb-3">
          {primeiroNome ? `${primeiroNome}, falta ligar sua conta à unidade` : "Falta ligar sua conta à unidade"}
        </h1>
        <p className="text-[17px] leading-relaxed text-ink mb-2">
          Sua senha foi criada. Agora a equipe Maxi precisa ligar este acesso à sua unidade. Leva poucos minutos.
        </p>
        <p className="text-[15px] leading-relaxed text-ink-2 mb-7">
          Seu e-mail de acesso: <strong className="text-ink break-all">{email}</strong>
        </p>

        <div className="flex flex-col gap-3">
          {whatsapp && (
            <a
              href={whatsapp}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[56px] rounded-2xl bg-brand hover:bg-brand-dark text-white text-[17px] font-bold flex items-center justify-center gap-2.5"
            >
              <MaterialIcon icon="chat" size={22} />
              Avisar a Maxi no WhatsApp
            </a>
          )}
          <button
            type="button"
            onClick={() => {
              // A lista de unidades fica 60 s no cache: sem limpar, o vínculo novo não aparece.
              invalidarFranquias();
              if (retryProfile) retryProfile(); else window.location.reload();
            }}
            className="min-h-[52px] rounded-2xl border border-surface-line bg-white text-ink text-[16px] font-semibold flex items-center justify-center gap-2"
          >
            <MaterialIcon icon="refresh" size={20} />
            Já me avisaram: tentar de novo
          </button>
        </div>

        <button
          type="button"
          onClick={() => logout?.()}
          className="mt-auto pt-10 min-h-[44px] text-[15px] font-semibold text-ink-3 hover:text-ink"
        >
          Entrar com outro e-mail
        </button>
      </div>
    </div>
  );
}
