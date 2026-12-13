import { createDockServer } from './app.ts';
const runtime = createDockServer();
const port = Number(process.env.PORT ?? 8088);
runtime.server.listen(port, process.env.HOST ?? '127.0.0.1', () =>
  console.info('Tvůj Doklad ciphertext storage listening on port', port),
);
for (const signal of ['SIGINT', 'SIGTERM'])
  process.on(signal, () =>
    runtime.server.close(() => {
      runtime.store.close();
      process.exit(0);
    }),
  );
