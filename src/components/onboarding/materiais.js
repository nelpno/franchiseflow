// Fonte única dos links de materiais externos (Drive, vídeo de boas-vindas).
// Usada pela trilha "Primeiros passos" (journeySteps.js), pelo CatalogUpload.jsx (wizard
// "Meu Vendedor") e pelo guia de Tutoriais. Trocar um link é mudar aqui — um lugar só.
// Ver CLAUDE.md raiz do dashboard, seção "Primeiros passos (onboarding)".

// Drive reorganizado em 4 pastas (reunião Nelson × Celso, 29/09/2026): 1. Configurações
// (WhatsApp, Meta Business Suite, Robô) · 2. Universidade Maxi Massas (Maxi Treinamento,
// Papo Massa) · 3. Marketing (Postagens, Papelaria, Prontas para imprimir, Sacola e embalagens,
// Artes editáveis) · 4. Manuais. Conferido no Drive em 29/09 à noite.
// (Antes, 28/09: 6 pastas, de "1. Comece aqui" a "6. Marca e artes".) Mover no Drive NÃO muda o link: os ids abaixo seguem valendo; o comentário diz
// onde cada pasta mora hoje. Tudo abre para qualquer um com o link (leitura).
export const DRIVE_FRANQUEADOS = "https://drive.google.com/drive/folders/1JuqdvhWBdK7-YvLhZEMX0mh9xfrel3lh"; // raiz "Franqueados"
export const DRIVE_VIDEOS_TREINAMENTO = "https://drive.google.com/drive/folders/1DwQLHOKo2Lf8RJ83-ADAqJcIYmi5m-VH"; // 1. Configurações (WhatsApp e Meta)
export const DRIVE_ROBO = "https://drive.google.com/drive/folders/18W51ZqadWPZ5Fta6TSfIt0PWwC4y6fDV"; // 1. Configurações › Robô
export const DRIVE_SACOLA = "https://drive.google.com/drive/folders/1GrhGrvR7x1tBYSwWQQEs5gQk4YqoR2h9"; // 3. Marketing › Sacola e embalagens
export const DRIVE_META_BUSINESS = "https://drive.google.com/drive/folders/1dHR5Erx6ShhkL4eIFFZPUm-R4q2bjbXU"; // …Vídeos de configuração › 2. Meta Business Suite
export const DRIVE_POSTAGENS = "https://drive.google.com/drive/folders/1r-0rojeukSj4Hdw98zSmPEqemwg7anWC"; // 3. Marketing › Postagens redes sociais
// Artes para divulgar o Cardápio digital (09/12/2026): stories, status e carrossel sem link de unidade + 2 imagens "como postar" e as legendas.
// Pasta em 3. Marketing › Postagens redes sociais › "Cardápio digital - artes e como postar" (dona nelpno@, herda o link aberto). Fonte: cs-celso/materiais/2026-12-09-arte-cardapio-digital.
export const DRIVE_CARDAPIO_ARTES = "https://drive.google.com/drive/folders/1Zimz4ZzQWooT737Y8kW2SH0um9MRv5bA";
// Guia do catálogo do WhatsApp para o robô ler o carrinho (13/10/2026): nome = painel com peso,
// preço = painel, sem item informativo, carrinho ligado. Google Doc ao lado do vídeo "03. Catálogo"
// em 1. Configurações › 1. WhatsApp Business. Substitui copiar o catálogo de Rio Claro (tinha item fora do painel e item a R$ 0,00).
// 29/10/2026: guia v2 em passo a passo (Doc novo; o de 13/10 ficou como "(antigo)"). Modelo para copiar = Campinas Proost Souza.
// Fotos do pacote em fundo branco, uma por sabor, da embalagem nova com etiqueta (07/11/2026), para a foto
// de cada item do catálogo do WhatsApp. Pasta "3_Fotos Profissionais › Embalagens › Embalagem nova 2026-11"
// (dona: fabrica@). Faltam lasanha, pastel, rondelli rolo BM/QQ, conchiglione BM e sofioli BM (sem foto ainda).
export const DRIVE_FOTOS_EMBALAGEM = "https://drive.google.com/drive/folders/1Z_HCMzCxZdgQ8BTQgupXb5hPoGIjPotN";
export const DRIVE_CATALOGO_ROBO = "https://docs.google.com/document/d/1biJnHno8lr8_QvGITMPB0aSlw0fpE9il4kpoolfMUnI/edit?usp=sharing";

// O modelo do cardápio no Canva saiu em 29/11/2026 (o link de edição passou a pedir acesso):
// o cardápio é gerado pelo app (Meu robô › Vendedor › Gerar cardápio).

// Vídeo de boas-vindas: o Short EH-zq8NzvjQ (tour do menu) NÃO é o vídeo certo para esta
// tela (Nelson, 16/09/2026). Fica null até gravar o novo; a tela esconde o link.
// Roteiro: docs/roteiro-tutoriais.md, VIDEO 2. Formato: { url: "https://www.youtube.com/shorts/<ID>" }.
export const VIDEO_BOAS_VINDAS = null;
