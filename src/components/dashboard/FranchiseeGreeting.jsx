import { H1, SUBTITULO } from "@/components/shared/adminUi";

function getGreeting() {
  const hour = new Date().getHours();
  if (hour < 12) return "Bom dia";
  if (hour < 18) return "Boa tarde";
  return "Boa noite";
}

export default function FranchiseeGreeting({ userName, franchiseName }) {
  const firstName = userName?.split(" ")[0] || "Franqueado";

  return (
    <section>
      <h1 className={H1}>
        {getGreeting()}, {firstName}!
      </h1>
      {franchiseName && <p className={SUBTITULO}>{franchiseName}</p>}
    </section>
  );
}
