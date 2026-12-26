/** Vercel Function. The keys are read here, on the server, and never reach the browser bundle. */
import { handleGenerate, type Env } from '../server/generateTemplate.js';

declare const process: { env: Env };

export default {
  fetch: (request: Request) => handleGenerate(request, process.env),
};
