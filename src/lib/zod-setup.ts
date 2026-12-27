/**
 * Zod speeds up object parsing by compiling code with `new Function`, which a
 * Content-Security-Policy without 'unsafe-eval' blocks (it probes with
 * `Function("")` on first use). Jitless mode parses the same way without it.
 * Every module that uses zod imports `z` from here so this runs first.
 */
import { z } from "zod";

z.config({ jitless: true });

export { z };
