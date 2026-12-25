// Chave liga/desliga por unidade (S1.2, 28/09/2026) — botão de EMERGÊNCIA do redesenho.
// O banco já resolve (unidade > rede > desligada) em get_feature_flags; aqui só a regra
// de segurança do front: qualquer dúvida (sem dado, erro, valor estranho) = DESLIGADA,
// que é o comportamento atual. Nunca ligar por engano.
//
// Chaves conhecidas (documentar aqui ao criar):
//   (ui_v2, telas novas do franqueado: ligada na rede em 28/09/2026 e aposentada em 24/12/2026 com as telas antigas; a linha no banco não faz mais nada.)
//   pix_na_baixa — pedido de Pix pelo WhatsApp na baixa "entregue" + comprovante em Reposição (P12, 04/10).
//   chamar_uber — botão "Chamar Uber" na venda com entrega (Edge Function uber-link; piloto São Miguel, 08/10).
//   cardapio_digital — página "Cardápio digital" no menu da franqueada. Desde 10/11/2026 ligada para a REDE (linha sem unidade);
//                      desligada por unidade = freio de emergência (menu some, página em pausa, robô sem link). Admin vê sempre.
//   cardapio_kit — promoção estruturada (kit/leve N) no cardápio do cliente; lida DENTRO da RPC cardapio_unidade.
//                  Só liga depois da prova do robô com a linha "Promoção:" do #PED- (ESPEC 5.1 A4).
//   credito_cliente — crédito do cliente (troco que fica, pagou a mais): selo + "Dar crédito" em Meus clientes e "Usar" na
//                     venda (23/11/2026, ligada na rede). Desligar esconde as telas; o saldo e a trava do banco continuam.
//   cs_leitura_ia — no Mural e na Ficha, o que falar e a mensagem pronta escritos pela IA com os números do dia (25/12/2026). Desligada = texto fixo.

export const FEATURE_KEYS = Object.freeze({
  CREDITO_CLIENTE: "credito_cliente",
  PIX_NA_BAIXA: "pix_na_baixa",
  CHAMAR_UBER: "chamar_uber",
  CARDAPIO_DIGITAL: "cardapio_digital",
  CARDAPIO_KIT: "cardapio_kit",
  CS_LEITURA_IA: "cs_leitura_ia",
});

export function isFeatureOn(flags, key) {
  if (!flags || typeof flags !== "object" || Array.isArray(flags)) return false;
  return flags[key] === true;
}
