// O endereço antigo do cadastro: manda para a ficha da unidade ou para a lista (regra em lib/navRedirects.js).
import { Navigate, useLocation, useSearchParams } from "react-router-dom";
import { resolveFranchisesRedirect } from "@/lib/navRedirects";

export default function Franchises() {
  const [params] = useSearchParams();
  const { state } = useLocation();
  return <Navigate to={resolveFranchisesRedirect(Object.fromEntries(params))} state={state} replace />;
}
