import { adminClient, userClient } from '../_shared/clients.ts';
import { handle } from './handler.ts';

Deno.serve((req) => handle(req, { user: userClient, admin: adminClient }));
