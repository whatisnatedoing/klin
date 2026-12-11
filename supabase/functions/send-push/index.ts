import { adminClient } from '../_shared/clients.ts';
import { depsFrom } from '../_shared/push_deps.ts';
import { handle } from './handler.ts';

Deno.serve((req) => handle(req, Deno.env.get('PUSH_SECRET'), () => depsFrom(adminClient(), Deno.env.get('EXPO_ACCESS_TOKEN'))));
