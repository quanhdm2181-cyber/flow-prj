(function () {
  'use strict';
  var FT = (self.FT = self.FT || {});
  // Hand-drawn SVG trees for QFlou, original to this project (no external assets in this file; the two
  // pictures in the unlock list are described in assets/ASSETS.md).
  // Coordinate system: viewBox 0 0 160 200, the tree stands on (80, 190).
  
  const shadow = '<ellipse cx="80" cy="191" rx="36" ry="6" fill="#4b6b1a" opacity=".16"/>';
  
  const ART = {
    oak: `
      <g class="trunk">
        <path d="M71 190 C74 168 74 150 70 124 L90 124 C86 150 86 168 89 190 Z" fill="#8A5A34"/>
        <path d="M81 190 C83 168 84 150 85 124 L90 124 C86 150 86 168 89 190 Z" fill="#6E4527"/>
        <path d="M78 150 C70 140 64 136 56 134" stroke="#8A5A34" stroke-width="5" stroke-linecap="round" fill="none"/>
      </g>
      <g class="canopy">
        <circle cx="48" cy="112" r="28" fill="#5C982C"/>
        <circle cx="112" cy="112" r="28" fill="#5C982C"/>
        <circle cx="80" cy="118" r="30" fill="#538C27"/>
        <circle cx="80" cy="78" r="44" fill="#74AE38"/>
        <circle cx="46" cy="94" r="27" fill="#74AE38"/>
        <circle cx="114" cy="94" r="27" fill="#6AA533"/>
        <circle cx="66" cy="62" r="20" fill="#93C84B"/>
        <circle cx="98" cy="70" r="13" fill="#8BC244"/>
        <circle cx="42" cy="88" r="9" fill="#93C84B"/>
        <circle cx="60" cy="56" r="6" fill="#B6DD6E"/>
      </g>`,
    pine: `
      <g class="trunk">
        <rect x="73" y="150" width="14" height="40" rx="4" fill="#7A4D2C"/>
        <rect x="80" y="150" width="7" height="40" rx="3" fill="#633D22"/>
      </g>
      <g class="canopy" stroke-linejoin="round">
        <path d="M30 162 L130 162 L80 100 Z" fill="#3F7D2A" stroke="#3F7D2A" stroke-width="10"/>
        <path d="M80 100 L130 162 L80 162 Z" fill="#356F23" stroke="#356F23" stroke-width="10"/>
        <path d="M40 126 L120 126 L80 64 Z" fill="#4E9132" stroke="#4E9132" stroke-width="10"/>
        <path d="M80 64 L120 126 L80 126 Z" fill="#43832B" stroke="#43832B" stroke-width="10"/>
        <path d="M52 90 L108 90 L80 30 Z" fill="#66A83B" stroke="#66A83B" stroke-width="10"/>
        <path d="M80 30 L108 90 L80 90 Z" fill="#5A9934" stroke="#5A9934" stroke-width="10"/>
        <path d="M62 84 L80 44" stroke="#8CC655" stroke-width="4" stroke-linecap="round"/>
        <path d="M50 120 L66 92" stroke="#7DBA4B" stroke-width="4" stroke-linecap="round"/>
      </g>`,
    cherry: `
      <g class="trunk">
        <path d="M73 190 C76 166 76 150 74 132 L86 132 C84 150 84 166 87 190 Z" fill="#7B4A32"/>
        <path d="M76 148 C66 136 58 128 46 122" stroke="#7B4A32" stroke-width="5" stroke-linecap="round" fill="none"/>
        <path d="M84 144 C94 132 104 126 116 122" stroke="#7B4A32" stroke-width="5" stroke-linecap="round" fill="none"/>
      </g>
      <g class="canopy">
        <circle cx="44" cy="104" r="27" fill="#EE8DB6"/>
        <circle cx="116" cy="104" r="27" fill="#EE8DB6"/>
        <circle cx="80" cy="110" r="28" fill="#E77FAB"/>
        <circle cx="80" cy="74" r="40" fill="#F5A9CB"/>
        <circle cx="50" cy="84" r="25" fill="#F5A9CB"/>
        <circle cx="110" cy="86" r="25" fill="#F29CC2"/>
        <circle cx="68" cy="60" r="17" fill="#FBC9DE"/>
        <circle cx="100" cy="66" r="11" fill="#FBC9DE"/>
        <g fill="#FFFFFF" opacity=".9">
          <circle cx="58" cy="96" r="2.6"/><circle cx="96" cy="100" r="2.4"/><circle cx="84" cy="56" r="2.2"/>
          <circle cx="120" cy="96" r="2.2"/><circle cx="40" cy="110" r="2.2"/><circle cx="74" cy="84" r="2"/>
        </g>
      </g>
      <g class="petals" fill="#F5A9CB">
        <ellipse cx="34" cy="160" rx="3.5" ry="2" transform="rotate(-20 34 160)"/>
        <ellipse cx="124" cy="170" rx="3.5" ry="2" transform="rotate(25 124 170)"/>
        <ellipse cx="108" cy="184" rx="3" ry="1.8"/>
      </g>`,
    birch: `
      <g class="trunk">
        <path d="M74 190 L76 88 L84 88 L86 190 Z" fill="#F4F1E8" stroke="#C9C1AE" stroke-width="1.5"/>
        <g fill="#3D3A36">
          <rect x="76" y="168" width="6" height="2.5" rx="1"/><rect x="79" y="150" width="6" height="2.5" rx="1"/>
          <rect x="76" y="132" width="5" height="2.5" rx="1"/><rect x="80" y="116" width="5" height="2" rx="1"/>
          <rect x="77" y="102" width="4" height="2" rx="1"/>
        </g>
        <path d="M78 128 L64 112" stroke="#E7E1D2" stroke-width="3.5" stroke-linecap="round"/>
      </g>
      <g class="canopy">
        <ellipse cx="80" cy="82" rx="38" ry="56" fill="#9CC03F"/>
        <ellipse cx="58" cy="104" rx="20" ry="24" fill="#A9C94B"/>
        <ellipse cx="104" cy="100" rx="20" ry="26" fill="#90B537"/>
        <ellipse cx="72" cy="70" rx="24" ry="38" fill="#C2D965"/>
        <ellipse cx="66" cy="52" rx="10" ry="16" fill="#DCEA8F"/>
        <circle cx="98" cy="70" r="5" fill="#DCEA8F"/>
      </g>`,
    jacaranda: `
      <g class="trunk">
        <path d="M74 190 C76 170 77 150 74 126 L86 126 C83 150 84 170 87 190 Z" fill="#7C5136"/>
        <path d="M77 140 C64 126 50 118 34 114" stroke="#7C5136" stroke-width="5" stroke-linecap="round" fill="none"/>
        <path d="M83 138 C96 124 112 118 126 114" stroke="#7C5136" stroke-width="5" stroke-linecap="round" fill="none"/>
      </g>
      <g class="canopy">
        <ellipse cx="80" cy="108" rx="66" ry="22" fill="#8086E2"/>
        <ellipse cx="80" cy="88" rx="58" ry="28" fill="#A2ABF0"/>
        <circle cx="44" cy="92" r="22" fill="#A2ABF0"/>
        <circle cx="118" cy="94" r="20" fill="#959DEC"/>
        <circle cx="80" cy="66" r="30" fill="#B3BAF4"/>
        <circle cx="66" cy="60" r="14" fill="#CDD2FA"/>
        <g fill="#7F50E8">
          <circle cx="52" cy="100" r="3"/><circle cx="96" cy="78" r="3"/><circle cx="110" cy="104" r="2.6"/>
          <circle cx="70" cy="86" r="2.6"/><circle cx="30" cy="104" r="2.4"/><circle cx="88" cy="58" r="2.4"/>
        </g>
      </g>`,
    lemon: `
      <g class="trunk">
        <path d="M73 190 C75 168 75 152 73 130 L87 130 C85 152 85 168 87 190 Z" fill="#83552F"/>
        <path d="M81 190 C83 168 83 152 84 130 L87 130 C85 152 85 168 87 190 Z" fill="#6A4325"/>
      </g>
      <g class="canopy">
        <circle cx="80" cy="90" r="50" fill="#3F7E35"/>
        <circle cx="72" cy="80" r="40" fill="#4C9140"/>
        <circle cx="104" cy="104" r="22" fill="#3F7E35"/>
        <circle cx="62" cy="64" r="17" fill="#62A84F"/>
        <circle cx="54" cy="58" r="6" fill="#7DBE66"/>
        <g stroke="#D9A514" stroke-width="1.5" fill="#FFE04D">
          <ellipse cx="56" cy="104" rx="7" ry="5.5" transform="rotate(-20 56 104)"/>
          <ellipse cx="98" cy="72" rx="7" ry="5.5" transform="rotate(15 98 72)"/>
          <ellipse cx="106" cy="114" rx="6.5" ry="5" transform="rotate(10 106 114)"/>
          <ellipse cx="78" cy="118" rx="6.5" ry="5"/>
          <ellipse cx="80" cy="56" rx="6" ry="4.6" transform="rotate(-10 80 56)"/>
        </g>
      </g>`,
  };
  
  const LEAF_TINT = {
    oak: '#74AE38', pine: '#4E9132', cherry: '#F5A9CB', birch: '#A9C94B', jacaranda: '#A2ABF0', lemon: '#4C9140',
  };
  
  function scaled(inner, s) {
    const tx = 80 * (1 - s);
    const ty = 190 * (1 - s);
    return `<g transform="translate(${tx} ${ty}) scale(${s})">${inner}</g>`;
  }
  
  const SEED = `
    <ellipse cx="80" cy="188" rx="26" ry="7" fill="#8A5A34"/>
    <ellipse cx="80" cy="186" rx="22" ry="5" fill="#A06B40"/>
    <ellipse cx="80" cy="181" rx="7" ry="5" fill="#C58B52" transform="rotate(-18 80 181)"/>
    <path d="M80 177 C79 172 81 169 84 167" stroke="#7EAE1C" stroke-width="2.5" fill="none" stroke-linecap="round"/>`;
  
  function sprout(tint) {
    return `
    <ellipse cx="80" cy="188" rx="24" ry="6" fill="#8A5A34"/>
    <g class="canopy">
      <path d="M80 187 C80 176 80 166 80 154" stroke="#5E9A2E" stroke-width="4" stroke-linecap="round" fill="none"/>
      <path d="M80 160 C70 150 58 150 52 156 C60 166 72 166 80 160 Z" fill="#7EAE1C"/>
      <path d="M80 152 C88 140 102 138 110 144 C102 156 90 158 80 152 Z" fill="${tint}"/>
    </g>`;
  }
  
  /** Growth stage (0 seed, 1 sprout, 2 sapling, 3 young tree) from progress 0..1. */
  function stageFor(progress) {
    if (progress < 0.2) return 0;
    if (progress < 0.45) return 1;
    if (progress < 0.75) return 2;
    return 3;
  }
  const STAGE_NAMES = ['Seed', 'Sprout', 'Sapling', 'Young tree', 'Tree'];
  
  /**
   * @param {string} species
   * @param {{stage?: number, className?: string}} [opts] stage 4 = fully grown
   */
  function treeSVG(species, opts = {}) {
    const stage = opts.stage ?? 4;
    const art = ART[species] || ART.oak;
    let body;
    if (stage === 0) body = SEED;
    else if (stage === 1) body = sprout(LEAF_TINT[species] || '#7EAE1C');
    else if (stage === 2) body = scaled(art, 0.48);
    else if (stage === 3) body = scaled(art, 0.76);
    else body = art;
    return `<svg class="tree-svg ${opts.className || ''}" viewBox="0 0 160 200" aria-hidden="true" focusable="false" data-species="${species}" data-stage="${stage}">${shadow}<g class="tree-body">${body}</g></svg>`;
  }
  
  /** Floating "home garden" island, inspired by Flow's globe-shaped gardens. */
  const BOWL_D = 'M30 150 C40 262 200 330 400 330 C600 330 760 262 770 150'; // island bowl outline (open)
  function islandSVG() {
    return `
    <svg class="island-svg" viewBox="0 0 800 345" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="grass" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#D3E78F"/><stop offset="1" stop-color="#B2D263"/>
        </linearGradient>
        <linearGradient id="bowl" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#F3F9FB"/><stop offset="1" stop-color="#C9DFE8"/>
        </linearGradient>
        <clipPath id="bowlClip"><path d="${BOWL_D} Z"/></clipPath>
      </defs>
      <ellipse cx="400" cy="338" rx="230" ry="6" fill="#7EAE1C" opacity=".14"/>
      <path d="${BOWL_D} Z" fill="url(#bowl)"/>
      <g clip-path="url(#bowlClip)" fill="#8CC63F">
        <path d="M80 190 C130 175 200 195 230 230 C250 260 215 290 165 282 C115 274 62 240 80 190 Z"/>
        <path d="M440 230 C490 205 565 212 600 240 C630 268 598 312 540 318 C482 324 428 290 440 230 Z"/>
        <path d="M665 185 C705 178 760 195 770 220 C742 246 704 246 684 232 C664 220 655 200 665 185 Z"/>
        <path d="M300 300 C330 292 370 298 380 320 C360 334 320 334 300 322 Z" opacity=".85"/>
      </g>
      <path d="${BOWL_D}" fill="none" stroke="#FFFFFF" stroke-width="4" opacity=".7"/>
      <ellipse cx="400" cy="156" rx="372" ry="96" fill="#9DC254"/>
      <ellipse cx="400" cy="146" rx="370" ry="92" fill="url(#grass)"/>
      <g fill="#C5DE7A" opacity=".8">
        <ellipse cx="240" cy="120" rx="70" ry="14"/><ellipse cx="560" cy="180" rx="90" ry="16"/>
      </g>
      <g class="flowers">
        <circle cx="120" cy="170" r="5" fill="#FFF096"/><circle cx="128" cy="176" r="4" fill="#FFFFFF"/>
        <circle cx="690" cy="128" r="5" fill="#A2ABF0"/><circle cx="700" cy="134" r="4" fill="#FFF096"/>
        <circle cx="610" cy="222" r="4" fill="#FFFFFF"/><circle cx="180" cy="98" r="4" fill="#A2ABF0"/>
      </g>
    </svg>`;
  }
  
  const DROP_D = 'M12 2.5C9 7 5.5 10.6 5.5 14.6A6.5 6.5 0 0 0 18.5 14.6C18.5 10.6 15 7 12 2.5Z'; // raindrop outline
  const DROP_ICON = `<svg class="drop-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="${DROP_D}" fill="#6FB7F0"/><path d="M12 2.5C15 7 18.5 10.6 18.5 14.6A6.5 6.5 0 0 1 12 21.1Z" fill="#4C9BE0"/><ellipse cx="9.2" cy="14" rx="1.6" ry="2.6" fill="#FFFFFF" opacity=".75"/></svg>`;
  Object.assign(FT, { stageFor, STAGE_NAMES, treeSVG, islandSVG, DROP_D, DROP_ICON });
})();
