import { useEffect, useState } from "react";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { Input } from "@/components/ui/input";
import { BTN_PRIMARIO, BTN_SECUNDARIO } from "@/components/shared/adminUi";
import { CAMPO, ROTULO_CAMPO } from "@/components/minha-loja/lancamentoUi";
import MaterialIcon from "@/components/ui/MaterialIcon";
import { format, differenceInDays, subDays } from "date-fns";
import { parseDateOnly } from "@/lib/dateOnly";

const MAX_DAYS = 90;

// maxDays: teto do intervalo (Início antigo = 90). null = sem teto (Gestão › Resultado, 13/10/2026:
// "de tal a tal data" sem limite; a data final continua até hoje). minDate ('yyyy-MM-dd'): piso do
// início quando não há teto (um ano digitado errado, 0026, travava a tela montando ~24 mil meses).
export default function CustomDateRangeSheet({ open, onOpenChange, currentRange, onApply, onClear, maxDays = MAX_DAYS, minDate, descricao }) {
  const [startStr, setStartStr] = useState("");
  const [endStr, setEndStr] = useState("");
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (currentRange?.start && currentRange?.end) {
      setStartStr(format(currentRange.start, "yyyy-MM-dd"));
      setEndStr(format(currentRange.end, "yyyy-MM-dd"));
    } else {
      const today = new Date();
      setStartStr(format(subDays(today, 30), "yyyy-MM-dd"));
      setEndStr(format(today, "yyyy-MM-dd"));
    }
  }, [open, currentRange]);

  const handleApply = () => {
    const start = parseDateOnly(startStr);
    const end = parseDateOnly(endStr);
    if (!start || !end) {
      setError("Preencha as duas datas.");
      return;
    }
    // Comparação em texto: new Date com ano < 100 vira 19xx e escaparia da conferência.
    if (!maxDays && minDate && startStr < minDate) {
      setError(`Data inicial não pode ser antes de ${format(parseDateOnly(minDate), "dd/MM/yyyy")}.`);
      return;
    }
    if (end < start) {
      setError("Data final deve ser maior ou igual à inicial.");
      return;
    }
    const today = parseDateOnly(format(new Date(), "yyyy-MM-dd"));
    if (end > today) {
      setError("Data final não pode ser futura.");
      return;
    }
    if (maxDays) {
      const oldestAllowed = subDays(today, maxDays - 1);
      if (start < oldestAllowed) {
        setError(`Período máximo: últimos ${maxDays} dias.`);
        return;
      }
      if (differenceInDays(end, start) + 1 > maxDays) {
        setError(`Intervalo máximo: ${maxDays} dias.`);
        return;
      }
    }
    setError(null);
    onApply({ start, end });
    onOpenChange(false);
  };

  const handleClear = () => {
    onClear();
    onOpenChange(false);
  };

  const hasRange = !!(currentRange?.start && currentRange?.end);
  const todayStr = format(new Date(), "yyyy-MM-dd");
  const minStartStr = maxDays ? format(subDays(new Date(), maxDays - 1), "yyyy-MM-dd") : minDate;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        className="max-h-[90dvh] overflow-y-auto overscroll-contain rounded-t-2xl p-4 sm:bottom-8 sm:left-1/2 sm:right-auto sm:w-full sm:max-w-md sm:-translate-x-1/2 sm:rounded-2xl sm:p-6"
      >
        <SheetHeader className="mb-4 pr-10 text-left">
          <SheetTitle className="font-plus-jakarta text-lg font-semibold">Escolha as datas</SheetTitle>
          <SheetDescription className="text-sm text-ink-2">
            {descricao || (maxDays ? `Escolha o intervalo (máximo ${maxDays} dias).` : "Escolha o intervalo.")}
          </SheetDescription>
        </SheetHeader>

        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-3">
            <label className={ROTULO_CAMPO}>
              De
              <Input
                type="date"
                value={startStr}
                onChange={(e) => setStartStr(e.target.value)}
                min={minStartStr}
                max={todayStr}
                className={`${CAMPO} pr-2`}
              />
            </label>
            <label className={ROTULO_CAMPO}>
              Até
              <Input
                type="date"
                value={endStr}
                onChange={(e) => setEndStr(e.target.value)}
                min={startStr || minStartStr}
                max={todayStr}
                className={`${CAMPO} pr-2`}
              />
            </label>
          </div>

          {error && (
            <p role="alert" className="flex items-start gap-2 rounded-xl bg-brand-soft px-3 py-2.5 text-sm text-brand-dark">
              <MaterialIcon icon="error" size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
              {error}
            </p>
          )}

          <div className="flex gap-2">
            {hasRange && (
              <button type="button" onClick={handleClear} className={`${BTN_SECUNDARIO} h-12`}>Limpar</button>
            )}
            <button type="button" onClick={handleApply} className={`${BTN_PRIMARIO} h-12 flex-1`}>Aplicar</button>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
