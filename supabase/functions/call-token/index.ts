import { userClient } from '../_shared/clients.ts';
import { handle } from './handler.ts';

Deno.serve((req) => handle(req, {
  user: userClient,
  env: () => ({ url: Deno.env.get('LIVEKIT_URL'), key: Deno.env.get('LIVEKIT_API_KEY'), secret: Deno.env.get('LIVEKIT_API_SECRET') }),
}));
