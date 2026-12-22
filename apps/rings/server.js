import { fileURLToPath } from 'node:url';
import { createApp, loadEnv } from '../../core/server.js';

const env = loadEnv(fileURLToPath(new URL('../../.env.rings', import.meta.url)));
createApp({ name: 'Growth Rings', publicDir: fileURLToPath(new URL('./public/', import.meta.url)), env, port: Number(env.PORT) || 4102 }).start();
