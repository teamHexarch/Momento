/**
 * Everything on the Licences page (/licences): work by other people that Momento uses. Add a row whenever a package, font,
 * picture or piece of code is added. `text` points to the licence printed in full lower on the page (texts.ts).
 * Checked against each project's own licence on 31 December 2026.
 */
export type Part = { name: string; by: string; use: string; licence: string; href?: string; text?: TextId; licenceHref?: string };
export type TextId = 'mit' | 'apache' | 'ofl' | 'bsd';

const MIT = { licence: 'MIT', text: 'mit' } as const;
const APACHE = { licence: 'Apache 2.0', text: 'apache' } as const;
const OFL = { licence: 'SIL OFL 1.1', text: 'ofl' } as const;

export const GROUPS: { id: string; title: string; intro: string; parts: Part[] }[] = [
  {
    id: 'fonts', title: 'Fonts', intro: 'The letters you read on Momento.',
    parts: [
      { name: 'Newsreader', by: 'Production Type', use: 'Titles', href: 'https://github.com/productiontype/Newsreader', ...OFL },
      { name: 'Switzer', by: 'Indian Type Foundry', use: 'Text and buttons', href: 'https://www.fontshare.com/fonts/switzer', licence: 'ITF Free Font License', licenceHref: 'https://www.fontshare.com/licenses/itf-ffl' },
      { name: 'Shantell Sans', by: 'Shantell Martin, Arrow Type and contributors', use: 'Handwritten captions', href: 'https://github.com/arrowtype/shantell-sans', ...OFL },
      { name: 'Twemoji flags', by: 'Twitter, Inc. and other contributors', use: 'Country flags on devices without them', href: 'https://github.com/twitter/twemoji', licence: 'CC BY 4.0', licenceHref: 'https://creativecommons.org/licenses/by/4.0/' },
      { name: 'Country Flag Emoji Polyfill', by: 'TalkJS, with font tools by Mozilla (Apache 2.0)', use: 'The font file the flags come in', href: 'https://github.com/talkjs/country-flag-emoji-polyfill', ...MIT },
    ],
  },
  {
    id: 'pictures', title: 'Photos and maps', intro: 'Sample photos, the globe and the maps on the Social page.',
    parts: [
      {
        name: 'Sample photos', use: 'The example albums on the home page', href: 'https://unsplash.com', licence: 'Unsplash License', licenceHref: 'https://unsplash.com/license',
        by: 'Oleksii Topolianskyi (Preikestolen, Norway), Alejandro Escamilla, Alexander Shustov, Jennifer Trovato, Danka & Peter, Matthew Wiebe, Roberto Nickson, Scott Webb, Roksolana Zasiadko, Jared Erondu, Rachel Davis, Christian Joudrey, sergee bee, Joseph Barrientos, Sérgio Rola, Liane Metzler, Karl Fredrickson, Padurariu Alexandru and Samuel Scrimshaw, on Unsplash',
      },
      { name: 'Earth at night', by: 'NASA Earth Observatory', use: 'The globe', href: 'https://earthobservatory.nasa.gov/features/NightLights', licence: 'Public domain' },
      { name: 'Map pictures', by: 'Esri, Maxar, Earthstar Geographics and the GIS user community', use: 'The map', href: 'https://www.esri.com', licence: 'Esri terms', licenceHref: 'https://www.esri.com/en-us/legal/terms/full-master-agreement' },
      { name: 'Photon place search', by: 'komoot, with data © OpenStreetMap contributors', use: 'Finding a town or venue', href: 'https://photon.komoot.io', licence: 'ODbL 1.0', licenceHref: 'https://www.openstreetmap.org/copyright' },
    ],
  },
  {
    id: 'website', title: 'Website software', intro: 'Code that runs in your browser.',
    parts: [
      { name: 'React', by: 'Meta Platforms, Inc. and affiliates', use: 'Building the pages', href: 'https://react.dev', ...MIT },
      { name: 'Next.js', by: 'Vercel, Inc.', use: 'Building the pages', href: 'https://nextjs.org', ...MIT },
      { name: 'Tailwind CSS', by: 'Tailwind Labs, Inc.', use: 'Styling', href: 'https://tailwindcss.com', ...MIT },
      { name: 'UI SDK', by: 'Vercel, Inc.', use: 'Menus and controls', href: 'https://www.npmjs.com/package/@ui-sdk/react', ...APACHE },
      { name: 'Liquid Glass components', by: 'liquidglass.onemorethink.dev', use: 'The glass look', href: 'https://liquidglass.onemorethink.dev', ...MIT },
      { name: 'liquid-glass', by: 'Bilal Abdullah Gürşen', use: 'The glass look', href: 'https://github.com/bilalgursen/liquid-glass', ...MIT },
      { name: 'liquid-glass', by: 'Glass HQ', use: 'Light and motion on the glass', href: 'https://github.com/Glass-HQ/liquid-glass', ...MIT },
      { name: 'Glisse', by: 'Kelvin Zhang', use: 'How the glass bends what is behind it', href: 'https://github.com/0kzh/glisse', ...MIT },
      { name: 'Liquid Glass Studio', by: 'Charles Yin', use: 'How pieces of glass join', href: 'https://github.com/iyinchao/liquid-glass-studio', ...MIT },
      { name: 'glimm', by: 'Noman Ijaz', use: 'Button and page effects', href: 'https://glimm.dev', ...MIT },
      { name: 'Distortion Waves', by: 'Jakub Antalik', use: 'The wave when a page changes', href: 'https://github.com/Jakubantalik/Libraries.dev', ...MIT },
      { name: 'MapLibre GL JS', by: 'MapLibre contributors', use: 'The map', href: 'https://maplibre.org', licence: 'BSD 3-Clause', text: 'bsd' },
      { name: 'jsQR', by: 'Cosmo Wolfe and contributors', use: 'Scanning QR codes', href: 'https://github.com/cozmo/jsQR', ...APACHE },
      { name: 'QR Code Generator', by: 'Kazuhiko Arase', use: 'Making QR codes', href: 'https://github.com/kazuhikoarase/qrcode-generator', ...MIT },
    ],
  },
  {
    id: 'server', title: 'Server software', intro: 'Code that runs on our server and isn’t sent to you.',
    parts: [
      { name: 'Node.js', by: 'OpenJS Foundation and contributors', use: 'Running the server', href: 'https://nodejs.org', licence: 'MIT' },
      { name: 'Express', by: 'TJ Holowaychuk, Douglas Christopher Wilson and contributors', use: 'Answering requests', href: 'https://expressjs.com', licence: 'MIT' },
      { name: 'Mongoose', by: 'Automattic and contributors', use: 'Talking to the database', href: 'https://mongoosejs.com', licence: 'MIT' },
      { name: 'Caddy', by: 'The Caddy Authors', use: 'Secure connections', href: 'https://caddyserver.com', licence: 'Apache 2.0' },
      { name: 'AWS SDK for JavaScript', by: 'Amazon', use: 'Photo storage, email and photo checks', href: 'https://github.com/aws/aws-sdk-js-v3', licence: 'Apache 2.0' },
      { name: 'Google Auth Library', by: 'Google', use: 'Log in with Google', href: 'https://github.com/googleapis/google-cloud-node-core', licence: 'Apache 2.0' },
      { name: 'sharp and libvips', by: 'Lovell Fuller, the libvips authors and contributors', use: 'Resizing photos', href: 'https://sharp.pixelplumbing.com', licence: 'Apache 2.0, LGPL 3.0' },
      { name: 'libheif-js and heic-decode', by: 'catdad and the libheif authors', use: 'Opening iPhone photos', href: 'https://github.com/catdad-experiments/heic-decode', licence: 'LGPL 3.0, ISC' },
      { name: 'exifr', by: 'Mike Kovařík', use: 'Reading photo details', href: 'https://github.com/MikeKovarik/exifr', licence: 'MIT' },
      { name: 'Archiver, Multer', by: 'Chris Talkington, Hage Yaapa and contributors', use: 'Zip downloads and uploads', href: 'https://www.archiverjs.com', licence: 'MIT' },
      { name: 'web-push', by: 'Marco Castelluccio and contributors', use: 'Notifications', href: 'https://github.com/web-push-libs/web-push', licence: 'MPL 2.0' },
      { name: 'bcrypt.js', by: 'Daniel Wirtz', use: 'Protecting passwords', href: 'https://github.com/dcodeIO/bcrypt.js', licence: 'BSD 3-Clause' },
      { name: 'SecLists', by: 'Daniel Miessler', use: 'The list of passwords that are too common', href: 'https://github.com/danielmiessler/SecLists', licence: 'MIT' },
    ],
  },
];
