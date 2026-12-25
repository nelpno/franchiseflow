import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { createPageUrl } from "@/utils";

export default function PageNotFound() {
  return (
    <div className="flex min-h-[70vh] items-center justify-center p-6">
      <div className="w-full max-w-md space-y-4 text-center">
        <h1 className="text-xl font-bold text-ink">Esta página não existe</h1>
        <p className="text-base text-ink-2">O endereço pode ter mudado. Pela Início você chega em todas as telas.</p>
        <Button asChild className="min-h-11">
          <Link to={createPageUrl("Dashboard")}>Ir para a Início</Link>
        </Button>
      </div>
    </div>
  );
}
