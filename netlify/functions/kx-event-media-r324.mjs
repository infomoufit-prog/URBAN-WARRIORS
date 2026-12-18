import {existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {eventMediaGateway} from '../../server/event-media-r324/netlify-adapter.mjs';
import {netlifyEventCodec} from '../../server/event-media-r324/codec.mjs';

const relativePath=fileURLToPath(new URL('../../server/event-media-r324/vendor/linux-x64/ffmpeg',import.meta.url));
const vendored=[relativePath,resolve('server/event-media-r324/vendor/linux-x64/ffmpeg')].find(existsSync);
const codec=process.platform==='linux'&&process.arch==='x64'&&vendored?netlifyEventCodec(vendored):null;
// All prerequisites, including verified room ACL, are checked by the gateway.
const handler=eventMediaGateway(process.env,{codec});
export default handler;
