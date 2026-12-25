/**
 * Configurações gerais do NutriClinical (lidas do arquivo .env).
 *
 * VITE_CONTACT_URL (opcional): link para quem quer pedir acesso à plataforma,
 * por exemplo um link do WhatsApp (https://wa.me/55DDDNUMERO) ou um formulário.
 * Se ficar vazio, o botão "Solicitar acesso" não aparece na página inicial.
 */
export const CONTACT_URL: string = import.meta.env.VITE_CONTACT_URL?.trim() || '';
