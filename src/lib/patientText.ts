/**
 * Textos do plano como o PACIENTE os vê (portal, PDF e cópia para WhatsApp).
 * Avisos de bastidor, escritos para o profissional, viram orientações para o paciente.
 * Os alertas de segurança (alergias, plano provisório) são reescritos, nunca apagados.
 */
export function forPatient(text: string | undefined | null): string {
  return (text || '')
    .replace(
      /⚠️ MODELO GENÉRICO[^\n]*/g,
      '⚠️ Plano provisório: ainda precisa ser conferido com suas alergias e restrições. Aguarde a revisão do seu profissional antes de seguir.'
    )
    .replace(
      /⚠️ Revise antes de entregar: este texto cita ([^\n]*), que aparece nas restrições do paciente\./g,
      '⚠️ Atenção: este texto cita $1, que aparece nas suas restrições. Confirme com o seu profissional antes de consumir.'
    )
    .replace(/⚠️ A IA não conseguiu gerar esta parte\.[^\n]*/g, 'Esta parte ainda será preenchida pelo seu profissional.')
    .replace(/Padrão \(IA Livre\)/g, 'Personalizada');
}
