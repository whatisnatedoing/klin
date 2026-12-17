import { useLocationPublisher } from './hooks';

/** Renders nothing. Keeps your position fresh for your partner while Klin is open and you are both sharing. */
export function LocationPublisher() {
  useLocationPublisher(true);
  return null;
}
