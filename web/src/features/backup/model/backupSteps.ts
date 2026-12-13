export type BackupStep = 'choice' | 'changes' | 'password' | 'recovery';

export const backupStepTitle = (step: BackupStep, cloud: boolean) => {
  if (step === 'choice') return cloud ? 'Stáhnout zálohu' : 'Zálohovat evidenci';
  if (step === 'changes') return 'Zahrnout rozepsané změny?';
  if (step === 'password') return 'Nastavit heslo k archivu';
  return 'Uložte si obnovovací klíč';
};
