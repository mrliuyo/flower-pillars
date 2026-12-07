import { PillarArt } from './scene';

const art = new PillarArt(document.getElementById('app')!);
art.mount().catch(console.error);
import.meta.hot?.dispose(() => art.destroy());
if (import.meta.env.DEV) (window as unknown as { art: PillarArt }).art = art; // dev-only handle for testing
