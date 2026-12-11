import { adminClient } from '../_shared/clients.ts';
import { depsFrom } from '../_shared/purge_deps.ts';
import { handle } from './handler.ts';

Deno.serve((req) => handle(req, Deno.env.get('PURGE_SECRET'), () => depsFrom(adminClient())));
