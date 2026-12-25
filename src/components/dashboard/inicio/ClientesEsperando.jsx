// Linha do bloco "Agora": clientes que o robô passou para a unidade e ninguém respondeu nas últimas 48 h.
// Prova (dez/2026): respondido em até 24 h, 47% compram; sem resposta, 21%. Um toque abre o WhatsApp do cliente.
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import AvisoLinha from "@/components/shared/AvisoLinha";
import { getClientesEsperando } from "@/entities/clientesEsperando";
import { nomeExibicao } from "@/lib/customerActions";
import { getWhatsAppLink } from "@/lib/whatsappUtils";
import { registrarEvento } from "@/lib/telemetria";
import { chaveJaAbri, haQuantoTempo, marcarAberto, motivoCurto, quemEspera, tituloEspera } from "@/lib/clientesEsperando";

const POR_VEZ = 5;

function lerAbertos(evoId) {
  try { return JSON.parse(localStorage.getItem(chaveJaAbri(evoId))) || {}; } catch { return {}; }
}

export function useClientesEsperando(evoId) {
  const { data, isLoading } = useQuery({
    queryKey: ["clientes-esperando", evoId],
    queryFn: ({ signal }) => getClientesEsperando(evoId, { signal }),
    enabled: !!evoId,
    staleTime: 2 * 60 * 1000,
    retry: 1,
  });
  return { lista: data, carregando: isLoading };
}

export default function ClientesEsperando({ evoId }) {
  const { lista } = useClientesEsperando(evoId);
  const [abertos, setAbertos] = useState(() => lerAbertos(evoId));
  const [aberta, setAberta] = useState(false);
  const [todos, setTodos] = useState(false);
  const espera = quemEspera(lista, abertos);
  if (!espera.length) return null;

  const responder = (tel) => {
    registrarEvento("esperando_responder");
    const novo = marcarAberto(abertos, tel);
    try { localStorage.setItem(chaveJaAbri(evoId), JSON.stringify(novo)); } catch { /* navegador sem espaço: só não lembra */ }
    // espera o link abrir antes de tirar a linha
    setTimeout(() => setAbertos(novo), 400);
  };
  const vista = todos ? espera : espera.slice(0, POR_VEZ);

  return (
    <div>
      <AvisoLinha
        tom="atencao"
        icone="chat"
        titulo={tituloEspera(espera.length)}
        detalhe="O robô passou para você e ainda não foi respondido."
        acao={aberta ? "Fechar" : "Ver"}
        aberta={aberta}
        onClick={() => { if (!aberta) registrarEvento("esperando_aberto", { detalhe: String(espera.length) }); setAberta(!aberta); }}
      />
      {aberta && (
        <ul className="divide-y divide-surface-line border-t border-surface-line bg-surface">
          {vista.map((c) => (
            <li key={c.tel} className="flex items-center gap-3 px-4 py-3 sm:px-5">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-ink">
                  {nomeExibicao({ nome: c.nome, telefone: c.tel })}
                  <span className="ml-2 font-normal text-ink-2">{haQuantoTempo(c.ultimo)}</span>
                </p>
                <p className="mt-0.5 line-clamp-2 break-words text-sm leading-snug text-ink-2">{motivoCurto(c.motivo)}</p>
              </div>
              <a
                href={getWhatsAppLink(c.tel)}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => responder(c.tel)}
                className="inline-flex min-h-11 shrink-0 touch-manipulation items-center rounded-xl border border-brand/30 bg-white px-4 text-sm font-semibold text-brand-dark active:bg-brand-soft md:hover:bg-brand-soft"
              >
                Responder
              </a>
            </li>
          ))}
          {espera.length > POR_VEZ && !todos && (
            <li>
              <button type="button" onClick={() => setTodos(true)} className="flex min-h-11 w-full items-center justify-center text-sm font-semibold text-brand-dark">
                Ver os outros {espera.length - POR_VEZ}
              </button>
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
