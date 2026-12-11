import { formatInviteCode } from '@klin/validation';

export function shareMessage(code: string): string {
  return `Join me on Klin. Open the app, choose "I have a code" and enter ${formatInviteCode(code)}. Or open this link on your phone: klin://join/${code}`;
}

export function retryText(seconds: number): string {
  const m = Math.ceil(seconds / 60);
  return seconds < 90 ? 'Too many tries. Wait a minute and try again.' : `Too many tries. Wait about ${m} minutes and try again.`;
}
