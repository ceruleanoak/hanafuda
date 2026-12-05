import { KoiKoi } from '../wt194/src/game/KoiKoi.js';
import { KoiKoiShop } from '../wt194/src/game/KoiKoiShop.js';
for (const C of [KoiKoi]) { const g = new C(null); console.log(C.name, typeof g.announcedYaku); }
