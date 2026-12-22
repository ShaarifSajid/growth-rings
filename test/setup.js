// Browser modules import '/core/…'. Point Node at the same files.
import { register } from 'node:module';
const root = new URL('../core/public/', import.meta.url).href;
register('data:text/javascript,' + encodeURIComponent(`export const resolve=(s,c,n)=>n(s.startsWith('/core/')?${JSON.stringify(root)}+s.slice(6):s,c);`));
