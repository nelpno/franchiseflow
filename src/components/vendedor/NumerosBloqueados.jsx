import { useCallback, useEffect, useState } from "react";
import MaterialIcon from "@/components/ui/MaterialIcon";
import { BTN_SECUNDARIO } from "@/components/shared/adminUi";
import { Campo, ENTRADA } from "@/components/vendedor/campos";
import { toast } from "sonner";
import { safeErrorMessage } from "@/lib/safeErrorMessage";
import { formatPhone } from "@/lib/whatsappUtils";
import { chaveTelefone, listarBloqueios, bloquearNumero, desbloquearNumero } from "@/lib/roboBloqueios";

/**
 * Números que o robô não responde nesta unidade (fornecedor, maquininha, banco, família).
 * Grava na hora, fora do botão Salvar da tela: o robô passa a ignorar o número na próxima mensagem.
 */
export default function NumerosBloqueados({ franchiseId, onQuantos }) {
  const [itens, setItens] = useState([]);
  const [carregando, setCarregando] = useState(true);
  const [telefone, setTelefone] = useState("");
  const [nome, setNome] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [removendo, setRemovendo] = useState(null);

  const carregar = useCallback(async () => {
    if (!franchiseId || franchiseId === "default") return;
    setCarregando(true);
    try {
      setItens(await listarBloqueios(franchiseId));
    } catch (error) {
      toast.error(safeErrorMessage(error, "Não consegui carregar os números bloqueados."));
    } finally {
      setCarregando(false);
    }
  }, [franchiseId]);

  useEffect(() => { carregar(); }, [carregar]);
  useEffect(() => { if (!carregando) onQuantos?.(itens.length); }, [carregando, itens.length, onQuantos]);

  const adicionar = async () => {
    if (!chaveTelefone(telefone)) {
      toast.error("Número inválido: coloque o DDD e o número (ex.: 11 98765-4321).");
      return;
    }
    setSalvando(true);
    try {
      await bloquearNumero(franchiseId, telefone, nome.trim());
      toast.success("Pronto: o robô não responde mais esse número.");
      setTelefone("");
      setNome("");
      carregar();
    } catch (error) {
      toast.error(safeErrorMessage(error, "Não consegui bloquear o número."));
    } finally {
      setSalvando(false);
    }
  };

  const remover = async (item) => {
    setRemovendo(item.id);
    try {
      await desbloquearNumero(item.id);
      toast.success("O robô volta a responder esse número.");
      setItens((atual) => atual.filter((i) => i.id !== item.id));
    } catch (error) {
      toast.error(safeErrorMessage(error, "Não consegui desbloquear o número."));
    } finally {
      setRemovendo(null);
    }
  };

  if (!franchiseId || franchiseId === "default") return null;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end">
        <Campo rotulo="Telefone">
          <input className={ENTRADA} type="tel" inputMode="tel" value={telefone}
            onChange={(e) => setTelefone(e.target.value)} placeholder="(11) 98765-4321" />
        </Campo>
        <Campo rotulo="Quem é">
          <input className={ENTRADA} type="text" value={nome} maxLength={80}
            onChange={(e) => setNome(e.target.value)} placeholder="Ex.: fornecedor" />
        </Campo>
        <button type="button" onClick={adicionar} disabled={salvando || !telefone.trim()} className={`${BTN_SECUNDARIO} min-h-11`}>
          {salvando ? "Bloqueando…" : "Bloquear"}
        </button>
      </div>

      {carregando ? (
        <p className="text-sm text-ink-3">Carregando…</p>
      ) : itens.length === 0 ? (
        <p className="text-sm text-ink-3">Nenhum número bloqueado: o robô responde todo mundo.</p>
      ) : (
        <ul className="divide-y divide-surface-line rounded-xl border border-surface-line">
          {itens.map((item) => (
            <li key={item.id} className="flex min-h-14 items-center gap-3 px-3 py-2">
              <MaterialIcon icon="block" size={20} className="shrink-0 text-ink-3" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold tabular-nums text-ink">{formatPhone(item.phone_raw) || item.phone_raw}</p>
                {item.label && <p className="text-xs text-ink-2 [overflow-wrap:anywhere]">{item.label}</p>}
              </div>
              <button type="button" onClick={() => remover(item)} disabled={removendo === item.id}
                className="min-h-10 shrink-0 px-2 text-sm font-semibold text-brand-dark hover:underline disabled:opacity-50">
                {removendo === item.id ? "Liberando…" : "Liberar"}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
