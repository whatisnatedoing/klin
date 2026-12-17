import { adminClient, userClient } from '../_shared/clients.ts';
import { handle } from './handler.ts';

// Deployed WITH JWT verification (the default): only a signed-in person's token gets in, and the handler checks the person again.
Deno.serve((req) => handle(req, {
  user: userClient,
  admin: adminClient,
  env: () => ({ apiKey: Deno.env.get('OPENAI_API_KEY'), model: Deno.env.get('OPENAI_MODEL') }),
}));
