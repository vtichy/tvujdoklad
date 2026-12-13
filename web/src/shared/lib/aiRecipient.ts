/**
 * Names, in the dative, who receives documents selected for AI import. An own installation may
 * use any compatible service, which the server reports by its host.
 */
export const aiRecipient = (provider: string) => {
  if (provider === 'Scaleway') return 'společnosti Scaleway';
  return provider ? `službě ${provider}` : 'službě pro rozpoznání dokladů';
};
