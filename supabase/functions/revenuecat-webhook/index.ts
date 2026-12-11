import { adminClient } from '../_shared/clients.ts';
import { handle } from './handler.ts';

Deno.serve((req) => handle(req, {
  secret: () => Deno.env.get('REVENUECAT_WEBHOOK_SECRET'),
  apply: async (a) => { const { error } = await adminClient().rpc('apply_subscription_event', a); return { error: error ? error.message : null }; },
}));
