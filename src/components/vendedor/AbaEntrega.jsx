// Meu robô › Entrega e retirada (24/12/2026): como o cliente recebe. O robô só oferece o que estiver ligado aqui.
import Bloco from "@/components/vendedor/Bloco";
import { AvisoCampo, Campo, Chave, DICA, ENTRADA, Escolha, ROTULO } from "@/components/vendedor/campos";
import DeliveryScheduleEditor from "@/components/vendedor/DeliveryScheduleEditor";
import EntregaCard, { QuemEntrega, TesteRapido } from "@/components/vendedor/EntregaCard";
import HorarioEspecialCard from "@/components/vendedor/HorarioEspecialCard";
import OperatingHoursEditor, { HORARIO_PADRAO } from "@/components/vendedor/OperatingHoursEditor";
import { resumoEntrega, resumoHorarioEspecial, resumoRetirada } from "@/lib/resumoMeuRobo";
import { hojeBRT } from "@/lib/horarioEspecial";

const TIPOS_DE_RETIRADA = [
  { valor: "simples", titulo: "Retirada simples", texto: "O cliente combina e busca com você, sem ponto comercial." },
  { valor: "loja", titulo: "Loja ou ponto comercial", texto: "O robô fala “nossa loja” e passa o endereço." },
];

const numeroOuNulo = (e) => (e.target.value ? Number(e.target.value) : null);

/** Retirada sem entrega: o horário que o robô usa (o próprio; senão o da entrega, que segue gravado com ela desligada). */
function horariosSemEntrega(form) {
  if (form.pickup_schedule?.length) return form.pickup_schedule;
  const daEntrega = (form.delivery_schedule || [])
    .filter((g) => g?.days?.length && g.delivery_start && g.delivery_end)
    .map((g) => ({ days: g.days, open: g.delivery_start, close: g.delivery_end }));
  return daEntrega.length ? daEntrega : form.operating_hours?.length ? form.operating_hours : null;
}

/** Sem entrega, o horário de retirada é também o de funcionamento (a checagem do QR lê opening_hours e working_days). */
const gravarSemEntrega = (grupos) => ({
  pickup_schedule: grupos,
  has_custom_pickup_hours: true,
  opening_hours: grupos.map((g) => `${g.days.join(",")}: ${g.open}-${g.close}`).join(" | "),
  working_days: [...new Set(grupos.flatMap((g) => g.days))].join(","),
});

/** Frete em texto livre ("por modalidade"): formato antigo, sem unidade nenhuma em 24/12/2026. Continua editável. */
function EntregaTextoLivre({ form, mudar, onHorarios }) {
  return (
    <div className="space-y-5">
      <AvisoCampo icone="info">
        Seu frete está em texto livre. Os bairros com preço próprio e os tipos de entrega aparecem quando o suporte passar o seu frete para o formato novo com você.
      </AvisoCampo>
      <QuemEntrega value={form.delivery_method} onChange={(v) => mudar("delivery_method", v)} />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Campo rotulo="Até quantos km" obrigatorio>
          <input type="number" inputMode="decimal" min="1" max="60" placeholder="7" value={form.max_delivery_radius_km ?? ""} onChange={(e) => mudar("max_delivery_radius_km", numeroOuNulo(e))} className={ENTRADA} />
        </Campo>
        <Campo rotulo="Pedido mínimo (R$)" ajuda="pedidoMinimo">
          <input type="number" inputMode="decimal" min="0" placeholder="Sem mínimo" value={form.min_order_value ?? ""} onChange={(e) => mudar("min_order_value", numeroOuNulo(e))} className={ENTRADA} />
        </Campo>
        <Campo rotulo="Chega em até (min)" dica="Vazio, o robô fala só o horário.">
          <input type="number" inputMode="numeric" min="15" max="180" placeholder="Vazio" value={form.avg_prep_time_minutes ?? ""} onChange={(e) => mudar("avg_prep_time_minutes", numeroOuNulo(e))} className={ENTRADA} />
        </Campo>
      </div>
      <DeliveryScheduleEditor value={form.delivery_schedule} onChange={onHorarios} />
    </div>
  );
}

function Retirada({ form, mudar, aplicar, enderecoDaUnidade, outroEndereco, onOutroEndereco }) {
  const temEntrega = form.has_delivery !== false;
  return (
    <div className="space-y-5">
      <Escolha
        rotulo="Como é a retirada" opcoes={TIPOS_DE_RETIRADA} valor={form.pickup_is_store ? "loja" : "simples"}
        onChange={(v) => aplicar(v === "loja" ? { pickup_is_store: true } : { pickup_is_store: false, pickup_walk_in: false })}
      />
      {/* Pedido da Nathallie (São Miguel, 05/12/2026): cliente mais velho acha golpe pedir antes e desiste. Só loja; padrão desligado. */}
      {form.pickup_is_store && (
        <Chave titulo="Pode vir comprar sem pedir antes" checked={form.pickup_walk_in} onChange={(v) => mudar("pickup_walk_in", v)}
          texto="O robô convida a vir no horário e se oferece para separar um sabor." />
      )}
      <Chave titulo="Só com hora combinada" checked={form.pickup_requires_scheduling ?? true} onChange={(v) => mudar("pickup_requires_scheduling", v)}
        texto="O robô combina dia e hora antes. Desligada, o cliente chega no horário sem avisar." />
      <div className="space-y-3">
        <Escolha
          rotulo="Onde o cliente busca" valor={outroEndereco ? "outro" : "unidade"}
          opcoes={[
            { valor: "unidade", titulo: "No endereço da unidade", texto: enderecoDaUnidade || "Preencha o endereço na aba Unidade." },
            { valor: "outro", titulo: "Em outro endereço" },
          ]}
          onChange={(v) => { onOutroEndereco(v === "outro"); if (v === "unidade") mudar("pickup_address", ""); }}
        />
        {outroEndereco && (
          <Campo rotulo="Endereço de retirada" dica="Só o endereço: portão e interfone o robô não passa ao cliente.">
            <input type="text" placeholder="Ex.: Av. Brasil, 500, Centro" value={form.pickup_address || ""} onChange={(e) => mudar("pickup_address", e.target.value)} className={ENTRADA} />
          </Campo>
        )}
      </div>
      {temEntrega ? (
        <Chave
          titulo="Horário diferente do da entrega" texto="Desligada, a retirada segue o horário da entrega." checked={form.has_custom_pickup_hours}
          onChange={(v) => aplicar({ has_custom_pickup_hours: v, pickup_schedule: v ? (form.pickup_schedule?.length ? form.pickup_schedule : HORARIO_PADRAO) : [] })}
        >
          <OperatingHoursEditor value={form.pickup_schedule || []} onChange={(v) => mudar("pickup_schedule", v)} />
        </Chave>
      ) : (
        <div className="space-y-3">
          <div>
            <p className={ROTULO}>Horários de retirada</p>
            <p className={DICA}>Sem entrega, este é também o horário de funcionamento da unidade.</p>
          </div>
          <OperatingHoursEditor value={horariosSemEntrega(form) || []} onChange={(v) => aplicar(gravarSemEntrega(v))} />
        </div>
      )}
    </div>
  );
}

/** frete = { modelo, modo, problemas, semHorarioSalvo, onChange } do cartão Entrega. */
export default function AbaEntrega({ form, mudar, aplicar, bloco, frete, onHorarios, enderecoDaUnidade, outroEndereco, onOutroEndereco }) {
  const temEntrega = form.has_delivery !== false;
  const temRetirada = !!form.has_pickup;
  const calculado = frete.modo === "estruturado";
  // Unidade nova só com retirada: o horário padrão que aparece na tela é gravado junto (antes parecia salvo e não estava).
  const ligar = (patch) => {
    const depois = { ...form, ...patch };
    const semHorario = depois.has_delivery === false && depois.has_pickup && !horariosSemEntrega(depois);
    aplicar(semHorario ? { ...patch, ...gravarSemEntrega(HORARIO_PADRAO) } : patch);
  };
  return (
    <div className="space-y-3 md:space-y-4">
      <Bloco {...bloco("entrega")} icone="delivery_dining" titulo="Entrega" resumo={resumoEntrega(form)}>
        <Chave titulo="Fazemos entrega" texto="O cliente recebe o pedido em casa." checked={temEntrega} onChange={(v) => ligar({ has_delivery: v })} />
        {temEntrega && (frete.modelo ? (
          <div className="border-t border-surface-line pt-5">
            <EntregaCard
              modelo={frete.modelo} onChange={frete.onChange} estruturado={calculado}
              minOrder={form.min_order_value} onMinOrderChange={(v) => mudar("min_order_value", v)}
              quemEntrega={form.delivery_method} onQuemEntregaChange={(v) => mudar("delivery_method", v)}
              periodoUnico={form.entrega_periodo_unico} onPeriodoUnicoChange={(v) => mudar("entrega_periodo_unico", v)}
              problemas={frete.problemas} semHorarioSalvo={frete.semHorarioSalvo} onUsarSugestao={() => frete.onChange(frete.modelo)}
            />
          </div>
        ) : <EntregaTextoLivre form={form} mudar={mudar} onHorarios={onHorarios} />)}
      </Bloco>

      {temEntrega && frete.modelo && (
        <Bloco {...bloco("teste")} icone="calculate" titulo="Teste rápido" resumo="Veja quanto o robô cobra antes de salvar.">
          <TesteRapido modelo={frete.modelo} estruturado={calculado} />
        </Bloco>
      )}

      <Bloco {...bloco("retirada")} icone="store" titulo="Retirada" resumo={resumoRetirada(form)}>
        <Chave titulo="Aceitamos retirada" texto="O cliente busca o pedido com você." checked={temRetirada} onChange={(v) => ligar({ has_pickup: v })} />
        {temRetirada && (
          <div className="border-t border-surface-line pt-5">
            <Retirada form={form} mudar={mudar} aplicar={aplicar} enderecoDaUnidade={enderecoDaUnidade} outroEndereco={outroEndereco} onOutroEndereco={onOutroEndereco} />
          </div>
        )}
      </Bloco>

      {(temEntrega || temRetirada) && (
        <Bloco {...bloco("horario-especial")} icone="event_busy" titulo="Horário especial" resumo={resumoHorarioEspecial(form, hojeBRT())}>
          <HorarioEspecialCard value={form.horario_especial} onChange={(v) => mudar("horario_especial", v)} hasDelivery={temEntrega} hasPickup={temRetirada} />
        </Bloco>
      )}
    </div>
  );
}
