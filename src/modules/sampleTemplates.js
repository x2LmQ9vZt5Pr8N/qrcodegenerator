/**
 * High-Resolution Preset Label Templates (Millimeter Dimensions)
 * Provides gorgeous, realistic product label designs for instant 1-click testing.
 */

export const SAMPLE_TEMPLATES = [
  {
    id: 'craft_beer',
    name: 'Craft IPA Brew',
    category: 'Beverage',
    defaultWidth: 100, // mm
    defaultHeight: 75, // mm
    suggestedQr: { xMm: 70, yMm: 40, sizeMm: 25, xInch: 2.76, yInch: 1.57, sizeInch: 0.98, errorCorrection: 'M' },
    generate: (w = 1200, h = 900) => {
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">
        <defs>
          <linearGradient id="bgGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#0f172a" />
            <stop offset="50%" stop-color="#1e293b" />
            <stop offset="100%" stop-color="#090d16" />
          </linearGradient>
          <linearGradient id="goldGrad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stop-color="#f59e0b" />
            <stop offset="50%" stop-color="#fbbf24" />
            <stop offset="100%" stop-color="#d97706" />
          </linearGradient>
          <pattern id="hopPattern" width="40" height="40" patternUnits="userSpaceOnUse">
            <circle cx="20" cy="20" r="1" fill="#334155" opacity="0.3"/>
          </pattern>
        </defs>
        
        <!-- Background -->
        <rect width="${w}" height="${h}" fill="url(#bgGrad)" rx="24"/>
        <rect width="${w}" height="${h}" fill="url(#hopPattern)" rx="24"/>
        
        <!-- Gold Border -->
        <rect x="20" y="20" width="${w - 40}" height="${h - 40}" fill="none" stroke="url(#goldGrad)" stroke-width="4" rx="16" stroke-dasharray="12, 4"/>
        <rect x="30" y="30" width="${w - 60}" height="${h - 60}" fill="none" stroke="#f59e0b" stroke-width="1" rx="10" opacity="0.5"/>

        <!-- Header Badge -->
        <circle cx="140" cy="140" r="60" fill="#f59e0b" opacity="0.15"/>
        <circle cx="140" cy="140" r="48" fill="none" stroke="#fbbf24" stroke-width="2"/>
        <text x="140" y="132" font-family="'Outfit', sans-serif" font-size="16" font-weight="900" fill="#fbbf24" text-anchor="middle" letter-spacing="2">ESTD</text>
        <text x="140" y="156" font-family="'Outfit', sans-serif" font-size="22" font-weight="900" fill="#ffffff" text-anchor="middle">2026</text>

        <!-- Brand Title -->
        <text x="240" y="125" font-family="'Outfit', sans-serif" font-size="44" font-weight="900" fill="url(#goldGrad)" letter-spacing="3">NORTHERN PEAK</text>
        <text x="242" y="165" font-family="'Plus Jakarta Sans', sans-serif" font-size="20" font-weight="600" fill="#94a3b8" letter-spacing="6">ARTISAN BREWING CO.</text>
        
        <line x1="240" y1="185" x2="${w - 60}" y2="185" stroke="#334155" stroke-width="2"/>

        <!-- Main Product Name -->
        <text x="80" y="310" font-family="'Outfit', sans-serif" font-size="76" font-weight="900" fill="#ffffff" letter-spacing="2">CITRA HAZY IPA</text>
        <text x="80" y="360" font-family="'Plus Jakarta Sans', sans-serif" font-size="24" font-weight="500" fill="#38bdf8" letter-spacing="2">DOUBLE DRY-HOPPED • 6.8% ABV • 45 IBU</text>

        <!-- Product Notes -->
        <text x="80" y="440" font-family="'Plus Jakarta Sans', sans-serif" font-size="19" fill="#94a3b8" width="500">Brewed with premium Pacific Northwest Citra &amp; Mosaic hops.</text>
        <text x="80" y="475" font-family="'Plus Jakarta Sans', sans-serif" font-size="19" fill="#94a3b8">Bursting with ripe mango, passionfruit, and bright citrus notes.</text>

        <!-- Footer specs -->
        <rect x="80" y="${h - 170}" width="180" height="90" fill="#1e293b" rx="12" stroke="#334155" stroke-width="1.5"/>
        <text x="170" y="${h - 130}" font-family="'Outfit', sans-serif" font-size="15" fill="#94a3b8" text-anchor="middle" font-weight="600">NET CONTENTS</text>
        <text x="170" y="${h - 100}" font-family="'Outfit', sans-serif" font-size="24" fill="#fbbf24" text-anchor="middle" font-weight="800">16 FL OZ (473ml)</text>

        <rect x="280" y="${h - 170}" width="220" height="90" fill="#1e293b" rx="12" stroke="#334155" stroke-width="1.5"/>
        <text x="390" y="${h - 130}" font-family="'Outfit', sans-serif" font-size="15" fill="#94a3b8" text-anchor="middle" font-weight="600">SERVE TEMPERATURE</text>
        <text x="390" y="${h - 100}" font-family="'Outfit', sans-serif" font-size="24" fill="#38bdf8" text-anchor="middle" font-weight="800">42°F - 46°F</text>

        <!-- QR Zone Frame Callout -->
        <rect x="${w - 380}" y="${h - 380}" width="310" height="300" fill="#0b1120" rx="16" stroke="#fbbf24" stroke-width="2" stroke-dasharray="6,4"/>
        <text x="${w - 225}" y="${h - 340}" font-family="'Plus Jakarta Sans', sans-serif" font-size="16" font-weight="700" fill="#fbbf24" text-anchor="middle" letter-spacing="1">SCAN TO VERIFY</text>
        <text x="${w - 225}" y="${h - 105}" font-family="'JetBrains Mono', monospace" font-size="14" fill="#94a3b8" text-anchor="middle">AUTHENTIC BATCH</text>
      </svg>`;
      return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    }
  },
  {
    id: 'organic_honey',
    name: 'Organic Wildflower Honey',
    category: 'Gourmet Food',
    defaultWidth: 75, // mm
    defaultHeight: 75, // mm
    suggestedQr: { xMm: 48, yMm: 45, sizeMm: 22, xInch: 1.89, yInch: 1.77, sizeInch: 0.87, errorCorrection: 'M' },
    generate: (w = 900, h = 900) => {
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">
        <defs>
          <linearGradient id="amberGrad" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="#fffbeb" />
            <stop offset="50%" stop-color="#fef3c7" />
            <stop offset="100%" stop-color="#fde68a" />
          </linearGradient>
        </defs>
        
        <rect width="${w}" height="${h}" fill="url(#amberGrad)" rx="24"/>
        <rect x="25" y="25" width="${w - 50}" height="${h - 50}" fill="none" stroke="#b45309" stroke-width="3" rx="16"/>
        <rect x="35" y="35" width="${w - 70}" height="${h - 70}" fill="none" stroke="#d97706" stroke-width="1" rx="10"/>

        <!-- Top Badge -->
        <text x="${w / 2}" y="120" font-family="'Outfit', sans-serif" font-size="20" font-weight="800" fill="#b45309" text-anchor="middle" letter-spacing="4">100% RAW &amp; UNFILTERED</text>
        <line x1="180" y1="140" x2="${w - 180}" y2="140" stroke="#d97706" stroke-width="2"/>

        <text x="${w / 2}" y="230" font-family="'Outfit', sans-serif" font-size="52" font-weight="900" fill="#78350f" text-anchor="middle" letter-spacing="2">GOLDEN APIARY</text>
        <text x="${w / 2}" y="290" font-family="'Plus Jakarta Sans', sans-serif" font-size="34" font-weight="700" fill="#b45309" text-anchor="middle">WILDFLOWER HONEY</text>

        <!-- Leaf decorative line -->
        <text x="${w / 2}" y="350" font-family="'Plus Jakarta Sans', sans-serif" font-size="20" font-style="italic" fill="#92400e" text-anchor="middle">Harvested from Mountain Meadows</text>

        <!-- Left Spec Box -->
        <rect x="70" y="420" width="220" height="180" fill="#ffffff" opacity="0.9" rx="12" stroke="#d97706" stroke-width="1.5"/>
        <text x="180" y="465" font-family="'Outfit', sans-serif" font-size="16" fill="#78350f" text-anchor="middle" font-weight="700">NET WT.</text>
        <text x="180" y="510" font-family="'Outfit', sans-serif" font-size="32" fill="#b45309" text-anchor="middle" font-weight="900">16 OZ</text>
        <text x="180" y="555" font-family="'Plus Jakarta Sans', sans-serif" font-size="15" fill="#92400e" text-anchor="middle">(454 GRAMS)</text>

        <!-- Bottom Certification -->
        <rect x="70" y="${h - 180}" width="${w - 140}" height="90" fill="#78350f" rx="12"/>
        <text x="${w / 2}" y="${h - 140}" font-family="'Outfit', sans-serif" font-size="20" font-weight="800" fill="#fde68a" text-anchor="middle" letter-spacing="3">ORGANIC CERTIFIED • NON-GMO</text>
        <text x="${w / 2}" y="${h - 105}" font-family="'Plus Jakarta Sans', sans-serif" font-size="16" fill="#fef3c7" text-anchor="middle">Store at room temperature. Never expires.</text>
      </svg>`;
      return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    }
  },
  {
    id: 'asset_tag',
    name: 'Enterprise Asset Tag',
    category: 'Industrial / Tech',
    defaultWidth: 75, // mm
    defaultHeight: 38, // mm
    suggestedQr: { xMm: 5, yMm: 5, sizeMm: 28, xInch: 0.2, yInch: 0.2, sizeInch: 1.1, errorCorrection: 'H' },
    generate: (w = 900, h = 450) => {
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">
        <defs>
          <linearGradient id="metalGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#0f172a" />
            <stop offset="100%" stop-color="#1e293b" />
          </linearGradient>
        </defs>
        
        <rect width="${w}" height="${h}" fill="url(#metalGrad)" rx="16"/>
        <rect x="12" y="12" width="${w - 24}" height="${h - 24}" fill="none" stroke="#38bdf8" stroke-width="2" rx="10"/>

        <!-- Header -->
        <rect x="360" y="30" width="${w - 390}" height="65" fill="#0284c7" rx="8"/>
        <text x="380" y="74" font-family="'Outfit', sans-serif" font-size="28" font-weight="900" fill="#ffffff" letter-spacing="2">PROPERTY OF ACME CORP</text>

        <!-- Details -->
        <text x="360" y="150" font-family="'Plus Jakarta Sans', sans-serif" font-size="20" font-weight="700" fill="#94a3b8">HARDWARE ASSET TRACKING</text>
        <text x="360" y="190" font-family="'JetBrains Mono', monospace" font-size="18" fill="#e2e8f0">LOCATION: DATA CENTER B-04</text>
        <text x="360" y="230" font-family="'JetBrains Mono', monospace" font-size="18" fill="#e2e8f0">DEPT: CLOUD INFRASTRUCTURE</text>

        <!-- Warning bar -->
        <rect x="360" y="${h - 110}" width="${w - 390}" height="55" fill="#dc2626" rx="6"/>
        <text x="${360 + (w - 390) / 2}" y="${h - 75}" font-family="'Outfit', sans-serif" font-size="18" font-weight="900" fill="#ffffff" text-anchor="middle" letter-spacing="2">DO NOT REMOVE OR TAMPER</text>
      </svg>`;
      return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    }
  },
  {
    id: 'cosmetic_serum',
    name: 'Botanical Serum',
    category: 'Cosmetics & Beauty',
    defaultWidth: 50, // mm
    defaultHeight: 100, // mm
    suggestedQr: { xMm: 12.5, yMm: 68, sizeMm: 25, xInch: 0.49, yInch: 2.68, sizeInch: 0.98, errorCorrection: 'M' },
    generate: (w = 600, h = 1200) => {
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">
        <defs>
          <linearGradient id="roseGrad" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="#fff1f2" />
            <stop offset="50%" stop-color="#ffe4e6" />
            <stop offset="100%" stop-color="#fecdd3" />
          </linearGradient>
        </defs>
        
        <rect width="${w}" height="${h}" fill="url(#roseGrad)" rx="20"/>
        <rect x="20" y="20" width="${w - 40}" height="${h - 40}" fill="none" stroke="#fda4af" stroke-width="1.5" rx="14"/>

        <text x="${w / 2}" y="140" font-family="'Outfit', sans-serif" font-size="28" font-weight="300" fill="#9f1239" text-anchor="middle" letter-spacing="8">LUMIÈRE</text>
        <text x="${w / 2}" y="180" font-family="'Plus Jakarta Sans', sans-serif" font-size="14" font-weight="600" fill="#e11d48" text-anchor="middle" letter-spacing="4">LABORATOIRES</text>

        <line x1="150" y1="230" x2="${w - 150}" y2="230" stroke="#fda4af" stroke-width="1"/>

        <text x="${w / 2}" y="360" font-family="'Outfit', sans-serif" font-size="44" font-weight="700" fill="#881337" text-anchor="middle">ROSEHIP</text>
        <text x="${w / 2}" y="420" font-family="'Outfit', sans-serif" font-size="36" font-weight="400" fill="#9f1239" text-anchor="middle">HYDRA-GLOW</text>
        <text x="${w / 2}" y="470" font-family="'Plus Jakarta Sans', sans-serif" font-size="20" font-weight="600" fill="#e11d48" text-anchor="middle" letter-spacing="3">FACIAL SERUM</text>

        <text x="${w / 2}" y="560" font-family="'Plus Jakarta Sans', sans-serif" font-size="17" fill="#4c0519" text-anchor="middle">Hyaluronic Acid + Niacinamide</text>
        <text x="${w / 2}" y="600" font-family="'Plus Jakarta Sans', sans-serif" font-size="17" fill="#4c0519" text-anchor="middle">Pure Cold-Pressed Botanical</text>

        <circle cx="${w / 2}" cy="680" r="28" fill="#fda4af" opacity="0.5"/>
        <text x="${w / 2}" y="687" font-family="'Outfit', sans-serif" font-size="18" font-weight="800" fill="#9f1239" text-anchor="middle">30ml</text>

        <text x="${w / 2}" y="${h - 90}" font-family="'Plus Jakarta Sans', sans-serif" font-size="15" font-weight="600" fill="#9f1239" text-anchor="middle" letter-spacing="3">PARIS • NEW YORK</text>
      </svg>`;
      return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    }
  },
  {
    id: 'artisan_coffee',
    name: 'Specialty Coffee Roast',
    category: 'Gourmet Food',
    defaultWidth: 100, // mm
    defaultHeight: 100, // mm
    suggestedQr: { xMm: 68, yMm: 66, sizeMm: 28, xInch: 2.68, yInch: 2.6, sizeInch: 1.1, errorCorrection: 'M' },
    generate: (w = 1200, h = 1200) => {
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">
        <defs>
          <linearGradient id="darkBg" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#18181b" />
            <stop offset="100%" stop-color="#09090b" />
          </linearGradient>
        </defs>
        
        <rect width="${w}" height="${h}" fill="url(#darkBg)" rx="28"/>
        <rect x="30" y="30" width="${w - 60}" height="${h - 60}" fill="none" stroke="#e4d4b8" stroke-width="2" rx="18"/>

        <!-- Header -->
        <text x="${w / 2}" y="150" font-family="'Outfit', sans-serif" font-size="34" font-weight="900" fill="#e4d4b8" text-anchor="middle" letter-spacing="6">VALLEY ROASTERS</text>
        <text x="${w / 2}" y="195" font-family="'Plus Jakarta Sans', sans-serif" font-size="18" font-weight="500" fill="#a1a1aa" text-anchor="middle" letter-spacing="4">SINGLE ORIGIN MICROLOT</text>
        
        <line x1="200" y1="240" x2="${w - 200}" y2="240" stroke="#52525b" stroke-width="1.5"/>

        <text x="90" y="370" font-family="'Outfit', sans-serif" font-size="68" font-weight="900" fill="#f4efe6">ETHIOPIA YIRGACHEFFE</text>
        <text x="90" y="440" font-family="'Plus Jakarta Sans', sans-serif" font-size="28" font-weight="600" fill="#f59e0b">WASHED PROCESS • GRADE 1</text>

        <!-- Flavour Notes -->
        <rect x="90" y="510" width="${w - 180}" height="140" fill="#27272a" rx="16" stroke="#3f3f46" stroke-width="1"/>
        <text x="120" y="560" font-family="'Outfit', sans-serif" font-size="20" font-weight="700" fill="#e4d4b8" letter-spacing="2">CUPPING NOTES</text>
        <text x="120" y="610" font-family="'Plus Jakarta Sans', sans-serif" font-size="24" fill="#ffffff">Jasmine Blossom • Bergamot • Meyer Lemon • Peach Tea</text>

        <!-- Stats Left -->
        <text x="90" y="740" font-family="'Plus Jakarta Sans', sans-serif" font-size="20" font-weight="600" fill="#a1a1aa">ELEVATION: 1,950m - 2,200m</text>
        <text x="90" y="785" font-family="'Plus Jakarta Sans', sans-serif" font-size="20" font-weight="600" fill="#a1a1aa">ROAST LEVEL: LIGHT-MEDIUM</text>
        <text x="90" y="830" font-family="'Plus Jakarta Sans', sans-serif" font-size="20" font-weight="600" fill="#a1a1aa">NET WEIGHT: 12 OZ (340G)</text>

        <!-- Bottom bar -->
        <rect x="90" y="${h - 180}" width="420" height="90" fill="#d97706" rx="12"/>
        <text x="300" y="${h - 125}" font-family="'Outfit', sans-serif" font-size="24" font-weight="900" fill="#ffffff" text-anchor="middle" letter-spacing="2">ROASTED FRESH WEEKLY</text>
      </svg>`;
      return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    }
  },
  {
    id: 'warning_caution',
    name: 'Safety & Warehouse Warning',
    category: 'Industrial / Safety',
    defaultWidth: 100, // mm
    defaultHeight: 100, // mm
    suggestedQr: { xMm: 68, yMm: 66, sizeMm: 28, xInch: 2.68, yInch: 2.6, sizeInch: 1.1, errorCorrection: 'H' },
    generate: (w = 1200, h = 1200) => {
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">
        <rect width="${w}" height="${h}" fill="#facc15" rx="28"/>
        <rect x="25" y="25" width="${w - 50}" height="${h - 50}" fill="none" stroke="#000000" stroke-width="8" rx="16"/>

        <!-- Header -->
        <rect x="40" y="40" width="${w - 80}" height="180" fill="#000000" rx="10"/>
        <text x="${w / 2}" y="165" font-family="'Outfit', sans-serif" font-size="100" font-weight="900" fill="#facc15" text-anchor="middle" letter-spacing="4">CAUTION</text>

        <text x="${w / 2}" y="320" font-family="'Outfit', sans-serif" font-size="54" font-weight="900" fill="#000000" text-anchor="middle">HEAVY PACKAGE / TEAM LIFT</text>

        <text x="80" y="440" font-family="'Plus Jakarta Sans', sans-serif" font-size="32" font-weight="700" fill="#000000">1. USE MECHANICAL AID OR TWO PERSONS</text>
        <text x="80" y="520" font-family="'Plus Jakarta Sans', sans-serif" font-size="32" font-weight="700" fill="#000000">2. KEEP BACK STRAIGHT, BEND KNEES</text>
        <text x="80" y="600" font-family="'Plus Jakarta Sans', sans-serif" font-size="32" font-weight="700" fill="#000000">3. SCAN TRACKING QR BEFORE MOVING</text>

        <!-- Bottom alert -->
        <rect x="80" y="${h - 220}" width="420" height="130" fill="#dc2626" rx="14"/>
        <text x="290" y="${h - 140}" font-family="'Outfit', sans-serif" font-size="34" font-weight="900" fill="#ffffff" text-anchor="middle">WEIGHT &gt; 50 LBS</text>
      </svg>`;
      return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    }
  }
];
