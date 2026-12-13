import { startServer } from './app';
import { startAmbushLoop } from './battle/ambush';

startServer()
  .then(() => {
    startAmbushLoop();
  })
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
