// Little drawn pictures for the journey book: one flat scene per weekend stop, on a 120x90 grid.
// A stop's page shows its scene until a real photo of the 3D view has been kept (src/ui/records.js).

const sky = (id, top, bottom) => `<defs><linearGradient id="sk-${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${top}"/><stop offset="1" stop-color="${bottom}"/></linearGradient></defs><rect width="120" height="90" fill="url(#sk-${id})"/>`;
const dots = (list, r, fill) => list.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`).join('');

const SCENES = {
  // Dusk, the marquee lit, the red carpet out
  cinema: () => `${sky('cinema', '#2c2a5e', '#7a4f8f')}
    ${dots([[14, 12], [30, 22], [52, 9], [74, 16], [108, 30], [8, 34]], 0.9, '#fff6d6')}
    <circle cx="98" cy="15" r="6.5" fill="#ffe9a8"/><circle cx="95.5" cy="13.5" r="5.5" fill="#3d3470" opacity=".55"/>
    <rect y="68" width="120" height="22" fill="#4c7a57"/>
    <rect x="28" y="32" width="64" height="38" rx="2" fill="#e5484d"/>
    <rect x="36" y="19" width="48" height="15" rx="3" fill="#ffd166"/>
    <rect x="40" y="23" width="40" height="7" rx="1.5" fill="#fff8e4"/>
    <path d="M45 26.5h4M52 26.5h7M62 26.5h5M70 26.5h6" stroke="#b5303a" stroke-width="2.4" stroke-linecap="round"/>
    ${dots([[33, 37], [41, 37], [49, 37], [57, 37], [65, 37], [73, 37], [81, 37], [89, 37]], 1.4, '#fff3b8')}
    <rect x="50" y="46" width="20" height="24" rx="1.5" fill="#5b1f2a"/><path d="M60 46v24" stroke="#e5484d" stroke-width="1"/>
    <rect x="33" y="45" width="11" height="15" rx="1" fill="#ffe9c7"/><rect x="76" y="45" width="11" height="15" rx="1" fill="#cfe3ff"/>
    <path d="M50 70h20l7 20H43z" fill="#c2313d"/>
    <path d="M12 66l2 14h10l2-14z" fill="#fff"/><path d="M15.5 66l1 14M19 66v14M22.5 66l-1 14" stroke="#e5484d" stroke-width="1.6"/>
    ${dots([[14, 64], [18, 62], [22, 63.5], [25, 65], [20, 65.5]], 2.6, '#fff1b0')}`,
  // A sunny meadow, the barn, a pony behind the fence
  horse: () => `${sky('horse', '#a9dcf3', '#e8f7ff')}
    <circle cx="100" cy="16" r="8" fill="#ffd166"/>
    <path d="M0 58c20-14 44-14 62-4s40 6 58-6v42H0z" fill="#a8d977"/><path d="M0 68c30-8 80-8 120 0v22H0z" fill="#86c45e"/>
    <rect x="10" y="38" width="30" height="24" fill="#c9772f"/><path d="M7 39l18-13 18 13z" fill="#8f4f1e"/>
    <rect x="20" y="47" width="10" height="15" rx="1" fill="#6e3b16"/><path d="M20 47l10 15M30 47l-10 15" stroke="#c9772f" stroke-width="1"/>
    <ellipse cx="80" cy="55" rx="14" ry="8" fill="#8a5a33"/>
    <path d="M90 52l6-13 5 2-3 13z" fill="#8a5a33"/><path d="M95 38l9 1 3 6-5 2-7-3z" fill="#8a5a33"/>
    <path d="M94 39l-5 12" stroke="#4d2f17" stroke-width="2.6" stroke-linecap="round"/><circle cx="102" cy="41.5" r=".9" fill="#2b1a0d"/>
    <path d="M70 60v12M76 62v10M86 62v10M91 60v12" stroke="#6e4526" stroke-width="3" stroke-linecap="round"/>
    <path d="M66 53c-5 2-6 8-4 13" stroke="#4d2f17" stroke-width="2.6" stroke-linecap="round" fill="none"/>
    <path d="M0 70h120M0 77h120" stroke="#fbf4e6" stroke-width="2.2"/>
    <path d="M8 65v18M30 65v18M52 65v18M74 65v18M96 65v18M116 65v18" stroke="#fbf4e6" stroke-width="3" stroke-linecap="round"/>`,
  // The hall, the piste and two crossed foils
  fencing: () => `${sky('fencing', '#d6e4ff', '#eef4ff')}
    <rect y="60" width="120" height="30" fill="#b7c6e8"/>
    <path d="M6 10h108" stroke="#93a6d6" stroke-width="1"/>
    <path d="M10 10l5 9 5-9zM28 10l5 9 5-9zM46 10l5 9 5-9zM64 10l5 9 5-9zM82 10l5 9 5-9zM100 10l5 9 5-9z" fill="#3f7bf0"/>
    <path d="M19 10l5 9 5-9zM55 10l5 9 5-9zM91 10l5 9 5-9z" fill="#ffd166"/>
    <path d="M4 68h112l4 14H0z" fill="#3f7bf0"/><path d="M60 68v14M30 68l-2 14M90 68l2 14" stroke="#fff" stroke-width="1.2" opacity=".85"/>
    <path d="M36 62 82 24" stroke="#7f8aa3" stroke-width="2.2" stroke-linecap="round"/><path d="M84 62 38 24" stroke="#7f8aa3" stroke-width="2.2" stroke-linecap="round"/>
    <circle cx="41" cy="58" r="5" fill="#ffd166"/><circle cx="79" cy="58" r="5" fill="#ff8fb1"/>
    <path d="M34 64l5-4M86 64l-5-4" stroke="#3b2b3f" stroke-width="3" stroke-linecap="round"/>
    <path d="M60 36l2.2 4.6 5 .7-3.6 3.5.8 5-4.4-2.4-4.4 2.4.8-5-3.6-3.5 5-.7z" fill="#fff" stroke="#3f7bf0" stroke-width="1"/>`,
  // Game night: the board, the dice and the pawns on the table
  boardgames: () => `${sky('boardgames', '#e6dcff', '#f6f1ff')}
    <rect x="12" y="10" width="26" height="20" rx="2" fill="#fff" stroke="#c9b8f5" stroke-width="1.5"/><path d="M12 20h26M25 10v20" stroke="#c9b8f5" stroke-width="1.5"/>
    <path d="M84 8v10" stroke="#8b78c9" stroke-width="1.5"/><path d="M74 26c0-6 4-9 10-9s10 3 10 9z" fill="#ffd166"/>
    <path d="M6 52h108l6 38H0z" fill="#b98558"/><path d="M6 52h108" stroke="#8f6238" stroke-width="2"/>
    <path d="M36 58h44l8 24H28z" fill="#fff"/>
    <path d="M36 58h11l-1.6 6H33.8zM58 58h11l1.4 6H57.9zM45.4 64h12.5l.2 6H44zM70.4 64H82l2 6H71zM31.4 70H44l-1.4 6H29.6zM58.1 70H71l1.2 6H58.2zM42.6 76h15.6l.1 6H41.2zM72.2 76H86l2 6H73.4z" fill="#8b5cf6"/>
    <rect x="92" y="60" width="13" height="13" rx="3" fill="#fff" stroke="#3b2b3f" stroke-width="1" transform="rotate(12 98 66)"/>${dots([[95.5, 63.5], [98.5, 66.5], [101.5, 69.5]], 1.1, '#3b2b3f')}
    <rect x="10" y="64" width="12" height="12" rx="3" fill="#ef5b6f" transform="rotate(-10 16 70)"/>${dots([[13.5, 67.5], [18.5, 72.5]], 1.1, '#fff')}
    <path d="M50 62a3 3 0 1 1 4 0l2.4 8h-8.8z" fill="#ffb347"/><path d="M66 66a3 3 0 1 1 4 0l2.4 8h-8.8z" fill="#21a99a"/>`,
  // The café: the awning, a pot on the wheel, coffee on the side
  clay: () => `${sky('clay', '#ffe7d9', '#fff5ec')}
    <path d="M0 0h120v14H0z" fill="#d9734e"/>
    <path d="M0 14a6 6 0 0 0 12 0 6 6 0 0 0 12 0 6 6 0 0 0 12 0 6 6 0 0 0 12 0 6 6 0 0 0 12 0 6 6 0 0 0 12 0 6 6 0 0 0 12 0 6 6 0 0 0 12 0 6 6 0 0 0 12 0 6 6 0 0 0 12 0z" fill="#fff"/>
    <path d="M12 0v14M36 0v14M60 0v14M84 0v14M108 0v14" stroke="#fff" stroke-width="6" opacity=".35"/>
    <path d="M8 40h34" stroke="#b98558" stroke-width="2.4" stroke-linecap="round"/>
    <path d="M11 39c-2-6 1-9 4-9s6 3 4 9z" fill="#e9a27f"/><path d="M24 39v-7h7v7z" fill="#8fbf9f"/><path d="M34 39c-1-4 0-7 3-7s4 3 3 7z" fill="#f2c14e"/>
    <rect y="68" width="120" height="22" fill="#e9c9a8"/>
    <ellipse cx="60" cy="70" rx="24" ry="5" fill="#8f8a93"/><ellipse cx="60" cy="68" rx="24" ry="5" fill="#b9b3bd"/>
    <path d="M52 68c-7-8-6-17 0-21 2-2 1-5-1-7h18c-2 2-3 5-1 7 6 4 7 13 0 21z" fill="#d9734e"/>
    <path d="M51 40h18" stroke="#b5552f" stroke-width="2.4" stroke-linecap="round"/><path d="M49 55c6 2 16 2 22 0" stroke="#f0a583" stroke-width="1.6" fill="none"/>
    <path d="M92 60h14v8a5 5 0 0 1-5 5h-4a5 5 0 0 1-5-5z" fill="#fff"/><path d="M106 62c5 0 5 7 0 7" stroke="#fff" stroke-width="2" fill="none"/>
    <path d="M96 55c-2-3 2-4 0-7M102 55c-2-3 2-4 0-7" stroke="#c9a28a" stroke-width="1.4" stroke-linecap="round" fill="none"/>`,
  // The studio: a painting on the easel, the palette and the pencils
  drawing: () => `${sky('drawing', '#ffe1ee', '#fff4f8')}
    <rect y="66" width="120" height="24" fill="#f3c9d8"/>
    <rect x="6" y="8" width="24" height="18" rx="1.5" fill="#fff" stroke="#f0a9c6" stroke-width="1.4"/><path d="M9 22l6-7 5 5 3-3 4 5z" fill="#bfe3b4"/>
    <path d="M44 84 56 20M82 84 70 20M63 20v64" stroke="#b98558" stroke-width="2.6" stroke-linecap="round"/>
    <rect x="40" y="24" width="46" height="36" rx="1.5" fill="#fff" stroke="#e7d7c3" stroke-width="1.6"/>
    <circle cx="74" cy="34" r="5" fill="#ffd166"/><path d="M41 58c8-14 16-14 23-6s12 4 21-6v12z" fill="#9ad06a"/>
    <path d="M52 44s-4-2.5-4-5.4a2.2 2.2 0 0 1 4-1.3 2.2 2.2 0 0 1 4 1.3c0 2.900-4 5.400-4 5.400z" fill="#ef5b6f"/>
    <path d="M38 62h50" stroke="#b98558" stroke-width="3" stroke-linecap="round"/>
    <path d="M96 70c0-7 6-10 12-9s8 6 6 11-6 4-8 3-3 1-2 3-8 0-8-8z" fill="#f6e4bd"/>
    ${dots([[101, 68], [106, 65.5], [111, 68.5]], 1.8, '#ef5b6f')}<circle cx="106" cy="65.5" r="1.8" fill="#3f7bf0"/><circle cx="111" cy="68.500" r="1.8" fill="#21a99a"/>
    <path d="M10 70h14l-2 14H12z" fill="#8b5cf6"/><path d="M13 70 11 56M17 70V54M21 70l2-13" stroke="#ffb347" stroke-width="2.4" stroke-linecap="round"/>
    <path d="M11 56l1-3M17 54v-3M23 57l1-3" stroke="#3b2b3f" stroke-width="1.6" stroke-linecap="round"/>`,
  // A weekend that has not opened yet
  locked: () => `${sky('locked', '#dedbeb', '#efedf6')}
    ${dots([[20, 20], [98, 26], [30, 70], [92, 68]], 1.6, '#fff')}
    <path d="M22 44l1.600 3.400 3.700.5-2.700 2.600.6 3.700-3.200-1.700-3.200 1.700.6-3.700-2.700-2.600 3.700-.5zM98 46l1.300 2.800 3 .4-2.200 2.100.5 3-2.600-1.400-2.600 1.400.5-3-2.200-2.100 3-.4z" fill="#fff"/>
    <rect x="44" y="40" width="32" height="26" rx="5" fill="#a9a6bf"/><path d="M51 40v-7a9 9 0 0 1 18 0v7" fill="none" stroke="#a9a6bf" stroke-width="5" stroke-linecap="round"/>
    <circle cx="60" cy="51" r="3.2" fill="#efedf6"/><path d="M60 52v7" stroke="#efedf6" stroke-width="2.6" stroke-linecap="round"/>`,
};

export const hasScene = (id) => id in SCENES;
export function sceneSvg(id) {
  const draw = SCENES[id];
  return draw ? `<svg class="scene" viewBox="0 0 120 90" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${draw()}</svg>` : '';
}
