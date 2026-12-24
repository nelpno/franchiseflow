// Cadastro de UMA unidade (painel lateral). Excluir mora só aqui, no fim.
import { Link } from "react-router-dom";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import MaterialIcon from "@/components/ui/MaterialIcon";
import { BTN_PRIMARIO, BTN_SECUNDARIO, LINK_VOLTAR, ROTULO } from "@/components/shared/adminUi";
import RoleBadge from "./RoleBadge";

const STATUS = { active: "Ativa", inactive: "Inativa", suspended: "Suspensa" };

export default function FranchiseDetailSheet({
  linha, currentUser, voltar, onClose, onVerPassos, onEditarFiscal, onPermissoes, onConvidar, onDesvincular, onExcluir,
}) {
  const franchise = linha?.franchise;
  const admin = currentUser?.role === "admin";
  return (
    <Sheet open={!!linha} onOpenChange={(open) => { if (!open) onClose(); }}>
      <SheetContent side="right" className="w-full overflow-y-auto bg-white sm:max-w-lg">
        {linha && (
          <>
            <SheetHeader className="mb-5 text-left">
              {voltar && (
                <Link to={voltar.to} className={`${LINK_VOLTAR} self-start`}>← Voltar para {voltar.label}</Link>
              )}
              <SheetTitle className="flex items-center gap-2 pr-8 font-plus-jakarta text-xl font-bold text-ink">
                <MaterialIcon icon="store" size={22} className="text-brand" />
                {linha.nome}
              </SheetTitle>
              <SheetDescription className="text-ink-2">
                {STATUS[franchise.status] || "Sem status"} · <span className="font-mono text-xs">{franchise.evolution_instance_id}</span>
              </SheetDescription>
            </SheetHeader>

            <div className="space-y-6">
              <section className="space-y-2">
                <h3 className={ROTULO}>Dados da unidade</h3>
                {[
                  ["person", franchise.owner_name],
                  ["location_on", franchise.city],
                  ["phone", franchise.phone_number],
                  ["apartment", franchise.name !== franchise.city ? franchise.name : null],
                ].filter(([, v]) => v).map(([icone, valor]) => (
                  <p key={icone} className="flex items-center gap-3 text-sm text-ink-2">
                    <MaterialIcon icon={icone} size={16} aria-hidden="true" />
                    {valor}
                  </p>
                ))}
              </section>

              <section className="space-y-2">
                <h3 className={ROTULO}>Quem tem acesso</h3>
                {linha.vinculados.length === 0 ? (
                  <p className="flex items-center gap-2 rounded-xl border border-warn/40 bg-warn-soft p-3 text-sm text-warn-ink">
                    <MaterialIcon icon="warning" size={16} />
                    Ninguém ligado a esta unidade
                  </p>
                ) : (
                  linha.vinculados.map((u) => (
                    <div key={u.id} className="flex items-center gap-3 rounded-xl border border-surface-line bg-surface p-3">
                      <div className="min-w-0 flex-1">
                        <p className="flex items-center gap-2 text-sm font-semibold text-ink">
                          <span className="truncate">{u.full_name || "Sem nome"}</span>
                          <RoleBadge role={u.role} />
                        </p>
                        <p className="truncate text-xs text-ink-2">{u.email}</p>
                      </div>
                      {admin && u.role === "franchisee" && (
                        <button
                          type="button"
                          onClick={() => onDesvincular(u, franchise)}
                          aria-label={`Desvincular ${u.full_name || u.email}`}
                          title="Desvincular"
                          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-ink-3 hover:bg-white hover:text-brand"
                        >
                          <MaterialIcon icon="link_off" size={18} />
                        </button>
                      )}
                    </div>
                  ))
                )}
                {linha.convite && <p className="text-sm text-ink-2">{linha.convite.texto}</p>}
                {admin && (
                  <button type="button" onClick={() => onConvidar(linha)} className={`${BTN_SECUNDARIO} w-full`}>
                    <MaterialIcon icon="mail" size={18} aria-hidden="true" />
                    Convidar franqueado
                  </button>
                )}
              </section>

              <section className="space-y-2 border-t border-surface-line pt-4">
                <div className="flex items-center justify-between">
                  <h3 className={ROTULO}>Primeiros passos</h3>
                  <span className="text-sm font-semibold text-ink-2">
                    {linha.passos === null ? "Não foram abertos" : linha.emPassos ? `${linha.passos}%` : "Concluído"}
                  </span>
                </div>
                {linha.passos !== null && (
                  <div className="h-2 w-full rounded-full bg-surface-2">
                    <div className={`h-2 rounded-full ${linha.emPassos ? "bg-brand" : "bg-ok"}`} style={{ width: `${linha.passos}%` }} />
                  </div>
                )}
                <button type="button" onClick={() => onVerPassos(franchise)} className={`${BTN_SECUNDARIO} w-full`}>
                  <MaterialIcon icon="checklist" size={18} aria-hidden="true" />
                  Ver primeiros passos
                </button>
              </section>

              {admin && (
                <section className="space-y-2 border-t border-surface-line pt-4">
                  <button type="button" onClick={() => onEditarFiscal(franchise)} className={`${BTN_PRIMARIO} w-full`}>
                    <MaterialIcon icon="receipt_long" size={18} aria-hidden="true" />
                    Editar dados fiscais
                  </button>
                  <button type="button" onClick={() => onPermissoes(franchise)} className={`${BTN_SECUNDARIO} w-full`}>
                    <MaterialIcon icon="settings" size={18} aria-hidden="true" />
                    Editar permissões
                  </button>
                  <div className="pt-8">
                    <button
                      type="button"
                      onClick={() => onExcluir(franchise)}
                      className="inline-flex min-h-10 w-full items-center justify-center gap-1.5 rounded-xl text-sm font-semibold text-err hover:bg-err-soft"
                    >
                      <MaterialIcon icon="delete" size={18} aria-hidden="true" />
                      Excluir unidade
                    </button>
                  </div>
                </section>
              )}
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
