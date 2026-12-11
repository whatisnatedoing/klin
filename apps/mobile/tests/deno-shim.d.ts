// The Edge Function helpers read `Deno.env` when a function runs. The tests import them under Node and never call it; this only satisfies the type checker.
declare const Deno: { env: { get(name: string): string | undefined } };
