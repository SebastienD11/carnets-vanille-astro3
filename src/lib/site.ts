// Everything about the site that is not stored in WordPress: navigation, identity copy, switches.
// WordPress content is linked by id, never by address, so a new slug in WordPress needs no change
// here. A card that points to nothing fails the build. To add one, put its id in FR or EN below:
// WordPress shows it in the address of the edit screen (post=6723).
import { AGENDA_PATHS } from './agenda/path.ts'
import { page, post, type WpRef } from './links.ts'
import type { Post } from './wordpress/types.ts'

export const FEATURES = {
  /**
   * Mobile bottom bar (Sommaire and Menu). Built, but off: the hamburger is the default.
   * Set to true to try it.
   */
  mobileBottomBar: false,
  /** Trial: soft fade between pages (PageTransitions.astro). Set to false to turn it off. */
  pageTransitions: true
}

export const AUTHOR_PHOTO_ALT = 'Sarah Lagache'
const HERO_SAINT_MALO =
  'https://content.carnetsvanille.com/wp-content/uploads/2020/06/remparts-st-malo-bretagne.jpg'
const HERO_QUEBEC =
  'https://content.carnetsvanille.com/wp-content/uploads/2025/02/patinoire-parc-molson-montreal.jpg'

/** WordPress content by id (see links.ts), or an address outside WordPress. */
export type LinkTo = WpRef | string
export type NavLink = { label: string; to: LinkTo }
/** A link of the menu. Without `on`, it is in both: the list of the phone menu and the panel of the header. `bar`: on a
 *  computer, in the bar itself instead of the panel. `panel`: only in the panel. */
export type MenuLink = NavLink & { on?: 'bar' | 'panel' }
/** `crop` moves the photo inside its card, when the subject is not in the middle. */
export type PlaceLink = { label: string; to: WpRef; crop?: string }

type TileIcon = 'compass' | 'utensils' | 'bed' | 'parking' | 'waves' | 'calendar' | 'castle' | 'pin'

/** A button in the search panel, and the words it searches for. */
export type SearchIdea = { label: string; query: string }
/** The short line under a search result. The first topic that fits a post is used, else its category. */
export type SearchTopic = { label: string; posts?: WpRef[]; tags?: number[]; categories?: number[] }

export type Site = {
  hero: { title: string; bio: string; image: string; imageAlt: string }
  /** Photo tiles at the top of the home page. Each photo comes from the post it links to. `opens` is another page
   *  of this site to open instead: the photo stays the post's. `inSource`: the post is a French one, with no version
   *  in this language, so its tile needs `opens`. */
  tiles: (PlaceLink & { icon: TileIcon } & ({ opens?: string; inSource?: false } | { opens: string; inSource: true }))[]
  /** Côte d'Émeraude block on the home page: the article on the whole coast, then 3 or 5 places. */
  coast: { title: string; intro: string; to: WpRef; places: PlaceLink[] }
  /** Last row of the Côte d'Émeraude block: 2 or 4 places, without those already in `coast` or `tiles`. */
  nearby: PlaceLink[]
  /** The menu, for phones (Menu.astro) and computers (Header.astro, VisitMenu.astro). On phones it has three groups,
   *  with the ebook button before the last one. The panel of the computers shows the first two, and calls the whole
   *  coast `panelLabel`. */
  menu: {
    town: { title: string; links: MenuLink[]; all: NavLink }
    coast: { title: string; places: PlaceLink[]; all: NavLink & { panelLabel: string } }
    more: NavLink[]
  }
  /** Secondary links on the home page. */
  more: NavLink[]
  footer: { title: string; links: NavLink[] }[]
  socials: Link[]
  legal: NavLink[]
  ebook: { to: WpRef; title: string; text: string; points: string[]; cta: string } | null
  sarah: { title: string; text: string; link: Link }
  byline: string
  search: {
    /** Check that a new idea gives good results before adding it. */
    ideas: SearchIdea[]
    /** Offered when nothing was found. */
    otherIdeas: SearchIdea[]
    guides: PlaceLink[]
    topics: SearchTopic[]
    /** Categories about Saint-Malo and around: at equal relevance, they come before the others. */
    homeCategories: number[]
  }
  /** Photo at the top of a destination page. */
  landingHero: { to: WpRef; image: string; alt: string }[]
  mailerlite: {
    groups: { id: string; label: string }[]
    groupCommentEbook: string
    groupSampleEbook: string
  }
}

export type Link = { label: string; href: string }
export type Place = PlaceLink & { href: string; post: Post | null }

/** The site with its links built, from getLinkedSite(). */
export type LinkedSite = Omit<Site, 'tiles' | 'coast' | 'nearby' | 'menu' | 'more' | 'footer' | 'legal' | 'ebook' | 'search'> & {
  /** On the Home, under the tiles. Only there when the map has a page. */
  map?: Link
  tiles: (Place & { icon: TileIcon; opens?: string; inSource?: boolean })[]
  coast: Omit<Site['coast'], 'places'> & { href: string; post: Post | null; places: Place[] }
  nearby: Place[]
  menu: {
    town: { title: string; links: (Link & Pick<MenuLink, 'on'>)[]; all: Link }
    coast: { title: string; places: Place[]; all: Link & { panelLabel: string } }
    more: Link[]
  }
  more: Link[]
  footer: { title: string; links: Link[] }[]
  legal: Link[]
  ebook: (NonNullable<Site['ebook']> & { href: string }) | null
  search: Omit<Site['search'], 'guides'> & { guides: Place[] }
}

/** What Footer.astro shows. */
export type FooterLinks = Pick<LinkedSite, 'footer' | 'legal' | 'socials'>

const socials: Link[] = [
  { label: 'Instagram', href: 'https://www.instagram.com/carnetsvanille/' },
  { label: 'Facebook', href: 'https://www.facebook.com/carnetsvanille' },
  { label: 'Pinterest', href: 'https://www.pinterest.ca/carnetsvanille/' },
  { label: 'TikTok', href: 'https://www.tiktok.com/@carnetsvanille' }
]

/** The networks named under Sarah's intro on the home page. */
const HOME_SOCIALS = ['Instagram', 'Facebook', 'TikTok']
export const homeSocials = socials.filter((social) => HOME_SOCIALS.includes(social.label))

const CONTACT = 'mailto:sarah@carnetsvanille.com'

// French content. The comment is the slug when the id was added, only as a reminder.
const FR = {
  queFaire: post(6723), // visiter-saint-malo-intra-muros
  restaurants: post(7408), // restaurants-saint-malo
  hebergements: post(11990), // hebergements-saint-malo
  parking: post(13229), // se-garer-saint-malo
  marees: post(10204), // grandes-marees-saint-malo
  evenements: post(10600), // evenements-saint-malo
  coteDEmeraude: post(7776), // cote-demeraude
  cancale: post(6337), // visiter-cancale
  dinard: post(9593), // visiter-dinard
  capFrehel: post(10058), // cap-frehel
  pointeDuGrouin: post(10002), // pointe-du-grouin-cancale
  gr34: post(9842), // gr34-cote-demeraude
  dinan: post(9478), // visiter-dinan
  montSaintMichel: post(6041), // visite-mont-saint-michel-conseils
  saintSuliac: post(10016), // visiter-saint-suliac
  dolDeBretagne: post(12088), // dol-de-bretagne
  boutique: post(13658), // ma-boutique-saint-malo-maree-haute-maree-basse
  saintMalo: page(9323), // saint-malo
  quebec: page(9349), // quebec
  monde: page(9398), // decouvrir-le-monde
  ebook: page(10826), // ebook-saint-malo
  mentionsLegales: page(3) // mentions-legales
}
export const EBOOK_PAGE_ID = FR.ebook.id
/** The article on the year's events: it holds the small calendar block, and names the big festivals. */
export const EVENTS_POST_ID = FR.evenements.id

const fr: Site = {
  hero: {
    title: 'De retour à Saint-Malo',
    bio: "Moi c'est Sarah. Après 10 ans au Québec, je suis rentrée chez moi, à Saint-Malo. Je teste, je marche, je goûte, et je vous partage mes vraies adresses.",
    image: HERO_SAINT_MALO,
    imageAlt: 'Les remparts de Saint-Malo vus depuis la plage'
  },
  tiles: [
    { label: 'Que faire', to: FR.queFaire, icon: 'compass' },
    { label: 'Où manger', to: FR.restaurants, icon: 'utensils' },
    { label: 'Où dormir', to: FR.hebergements, icon: 'bed' },
    { label: 'Où se garer', to: FR.parking, icon: 'parking' },
    { label: 'Les marées', to: FR.marees, icon: 'waves' },
    { label: 'Les événements', to: FR.evenements, opens: AGENDA_PATHS.fr, icon: 'calendar' }
  ],
  coast: {
    title: "La Côte d'Émeraude",
    intro: 'De Cancale au Cap Fréhel, le vert de la mer me charme à chaque fois.',
    to: FR.coteDEmeraude,
    places: [
      { label: 'Cancale', to: FR.cancale },
      { label: 'Dinard', to: FR.dinard, crop: 'object-left' },
      { label: 'Cap Fréhel', to: FR.capFrehel },
      { label: 'Pointe du Grouin', to: FR.pointeDuGrouin },
      { label: 'Le GR34 à pied', to: FR.gr34 }
    ]
  },
  nearby: [
    { label: 'Dinan', to: FR.dinan },
    { label: 'Mont-Saint-Michel', to: FR.montSaintMichel },
    { label: 'Saint-Suliac', to: FR.saintSuliac },
    { label: 'Dol-de-Bretagne', to: FR.dolDeBretagne, crop: 'max-md:object-[85%_50%]' }
  ],
  menu: {
    town: {
      title: 'Saint-Malo',
      links: [
        { label: 'Que faire', to: FR.queFaire },
        { label: 'Agenda', to: AGENDA_PATHS.fr, on: 'bar' },
        { label: 'Où manger', to: FR.restaurants },
        { label: 'Où dormir', to: FR.hebergements },
        { label: 'Se garer', to: FR.parking },
        { label: 'Les marées', to: FR.marees, on: 'panel' }
      ],
      all: { label: 'Tout sur Saint-Malo', to: FR.saintMalo }
    },
    coast: {
      title: "La Côte d'Émeraude et ses environs",
      places: [
        { label: 'Cancale', to: FR.cancale },
        { label: 'Dinard', to: FR.dinard, crop: 'object-left' },
        { label: 'Cap Fréhel', to: FR.capFrehel },
        { label: 'Pointe du Grouin', to: FR.pointeDuGrouin },
        { label: 'Mont-Saint-Michel', to: FR.montSaintMichel },
        { label: 'Dinan', to: FR.dinan },
        { label: 'Saint-Suliac', to: FR.saintSuliac }
      ],
      all: { label: "Découvrir la Côte d'Émeraude", panelLabel: "Toute la Côte\u00a0d'Émeraude", to: FR.coteDEmeraude }
    },
    more: [
      { label: "Quand j'étais à Montréal", to: FR.quebec },
      { label: 'Ma boutique', to: FR.boutique },
      { label: "Et d'ailleurs", to: FR.monde }
    ]
  },
  more: [
    { label: 'Ma boutique, Marée Haute Marée Basse', to: FR.boutique },
    { label: 'Mes 10 ans au Québec', to: FR.quebec },
    { label: "Et d'ailleurs", to: FR.monde }
  ],
  footer: [
    {
      title: 'Préparer votre visite à Saint-Malo',
      links: [
        { label: 'Que faire', to: FR.queFaire },
        { label: 'Où manger', to: FR.restaurants },
        { label: 'Où dormir', to: FR.hebergements },
        { label: 'Où se garer', to: FR.parking }
      ]
    },
    {
      title: 'Carnets Vanille',
      links: [
        { label: "L'ebook", to: FR.ebook },
        { label: 'Ma boutique', to: FR.boutique },
        { label: "Québec, et d'ailleurs", to: FR.quebec },
        { label: 'Partenariat', to: CONTACT }
      ]
    }
  ],
  socials,
  legal: [
    { label: 'Mentions légales', to: FR.mentionsLegales },
    { label: 'Contact', to: CONTACT }
  ],
  ebook: {
    to: FR.ebook,
    title: 'Tout mon Saint-Malo dans votre poche',
    text: "Mon ebook sur Saint-Malo et la Côte d'Émeraude, à garder sur votre téléphone pendant le séjour.",
    points: ['Mes conseils de visite', "Des suggestions d'itinéraires", 'Des anecdotes sur la ville'],
    cta: "Découvrir l'ebook"
  },
  sarah: {
    title: "Moi c'est Sarah",
    text: 'Malouine de retour à Saint-Malo après 10 ans au Québec. Je teste, je marche, je goûte, et je vous partage mes vraies adresses.',
    link: { label: 'Me suivre sur Instagram', href: 'https://www.instagram.com/carnetsvanille/' }
  },
  byline: 'Par Sarah, Malouine',
  search: {
    ideas: [
      { label: 'Une galette', query: 'galette' },
      { label: 'Une plage', query: 'plage' },
      { label: 'Me garer', query: 'parking' },
      { label: 'Avec les enfants', query: 'enfants' },
      { label: 'Il pleut…', query: 'pluie' },
      { label: 'Une balade', query: 'balade' }
    ],
    otherIdeas: [
      { label: 'Une galette', query: 'galette' },
      { label: 'Un brunch', query: 'brunch' },
      { label: 'Une plage', query: 'plage' },
      { label: 'Une balade', query: 'balade' }
    ],
    guides: [
      { label: '23 choses à faire à Saint-Malo', to: FR.queFaire },
      { label: 'Découvrir la Côte d’Émeraude', to: FR.coteDEmeraude },
      { label: 'Où se garer à Saint-Malo ?', to: FR.parking }
    ],
    topics: [
      { label: 'Se garer', posts: [FR.parking] },
      { label: 'Les marées', posts: [FR.marees] },
      { label: 'Ma boutique', posts: [FR.boutique] },
      { label: 'Où manger', tags: [41] }, // restaurants-saint-malo
      { label: 'Où dormir', tags: [70] }, // hebergements-a-saint-malo
      { label: 'Les événements', tags: [43] }, // evenements-saint-malo
      { label: 'Que faire', tags: [55] }, // activites-saint-malo
      { label: 'Autour de Saint-Malo', categories: [36] } // bretagne
    ],
    homeCategories: [36]
  },
  landingHero: [
    { to: FR.saintMalo, image: HERO_SAINT_MALO, alt: 'Les remparts de Saint-Malo vus depuis la plage' },
    { to: FR.quebec, image: HERO_QUEBEC, alt: 'Patinoire du parc Molson à Montréal' }
  ],
  mailerlite: {
    groups: [
      { id: '88968404275299938', label: 'Saint-Malo et la Bretagne' }
    ],
    groupCommentEbook: '88968404275299938',
    groupSampleEbook: '88968404289980009'
  }
}

// English content. Translations have their own ids.
const EN = {
  thingsToDo: post(11680), // things-to-do-in-st-malo
  placesToStay: post(12010), // st-malo-places-to-stay
  parking: post(13418), // parking-saint-malo
  tides: post(13415), // saint-malo-tides
  forts: post(11812), // saint-malo-forts
  emeraldCoast: post(11733), // emerald-coast-brittany-france
  cancale: post(11716), // visit-cancale-france
  dinard: post(11729), // visit-dinard-france
  capFrehel: post(11739), // cap-frehel-france
  dinan: post(11723), // visit-dinan-brittany
  montSaintMichel: post(11686), // things-to-do-mont-saint-michel
  dolDeBretagne: post(12114), // visit-dol-de-bretagne
  saintMalo: page(11641), // saint-malo
  quebec: page(11648), // quebec
  world: page(11658), // discovering-the-world
  legal: page(11640) // legal-information
}

// English shows only what exists in English: no ebook, no restaurant guide, no shop.
const en: Site = {
  hero: {
    title: 'Back in Saint-Malo',
    bio: "I'm Sarah. After 10 years in Québec, I came back home to Saint-Malo. I try, I walk, I taste, and I share the places I really recommend.",
    image: HERO_SAINT_MALO,
    imageAlt: 'The ramparts of Saint-Malo seen from the beach'
  },
  tiles: [
    { label: 'Things to do', to: EN.thingsToDo, icon: 'compass' },
    { label: 'Where to stay', to: EN.placesToStay, icon: 'bed' },
    { label: 'Parking', to: EN.parking, icon: 'parking' },
    { label: 'Tides', to: EN.tides, icon: 'waves' },
    { label: 'The forts', to: EN.forts, icon: 'castle' },
    { label: 'Mont-Saint-Michel', to: EN.montSaintMichel, icon: 'pin' },
    { label: 'Events', to: FR.evenements, inSource: true, opens: AGENDA_PATHS.en, icon: 'calendar' }
  ],
  coast: {
    title: 'The Emerald Coast',
    intro: 'From Cancale to Cap Fréhel, the green of the sea charms me every time.',
    to: EN.emeraldCoast,
    places: [
      { label: 'Cancale', to: EN.cancale },
      { label: 'Dinard', to: EN.dinard, crop: 'object-left' },
      { label: 'Cap Fréhel', to: EN.capFrehel }
    ]
  },
  nearby: [
    { label: 'Dinan', to: EN.dinan },
    { label: 'Dol-de-Bretagne', to: EN.dolDeBretagne, crop: 'max-md:object-[85%_50%] lg:object-top' }
  ],
  menu: {
    town: {
      title: 'Saint-Malo',
      links: [
        { label: 'Things to do', to: EN.thingsToDo },
        { label: 'Events', to: AGENDA_PATHS.en, on: 'bar' },
        { label: 'Where to stay', to: EN.placesToStay },
        { label: 'Parking', to: EN.parking },
        { label: 'Tides', to: EN.tides }
      ],
      all: { label: 'More about Saint-Malo', to: EN.saintMalo }
    },
    coast: {
      title: 'The Emerald Coast and nearby',
      places: [
        { label: 'Cancale', to: EN.cancale },
        { label: 'Dinard', to: EN.dinard, crop: 'object-left' },
        { label: 'Cap Fréhel', to: EN.capFrehel },
        { label: 'Mont-Saint-Michel', to: EN.montSaintMichel },
        { label: 'Dinan', to: EN.dinan }
      ],
      all: { label: 'Discover the Emerald Coast', panelLabel: 'The whole Emerald\u00a0Coast', to: EN.emeraldCoast }
    },
    more: [
      { label: 'When I lived in Montreal', to: EN.quebec },
      { label: 'Further afield', to: EN.world }
    ]
  },
  more: [
    { label: 'To Québec', to: EN.quebec },
    { label: 'Further afield', to: EN.world }
  ],
  footer: [
    {
      title: 'Plan your visit to Saint-Malo',
      links: [
        { label: 'Things to do', to: EN.thingsToDo },
        { label: 'Where to stay', to: EN.placesToStay },
        { label: 'Parking', to: EN.parking },
        { label: 'Tides', to: EN.tides }
      ]
    },
    {
      title: 'Carnets Vanille',
      links: [
        { label: 'Saint-Malo', to: EN.saintMalo },
        { label: 'Québec', to: EN.quebec },
        { label: 'Further afield', to: EN.world },
        { label: 'Partnership', to: CONTACT }
      ]
    }
  ],
  socials,
  legal: [
    { label: 'Legal information', to: EN.legal },
    { label: 'Contact', to: CONTACT }
  ],
  ebook: null,
  sarah: {
    title: "I'm Sarah",
    text: "From Saint-Malo, back after 10 years in Québec. I try, I walk, I taste, and I share the places I really recommend.",
    link: { label: 'Follow me on Instagram', href: 'https://www.instagram.com/carnetsvanille/' }
  },
  byline: 'By Sarah, from Saint-Malo',
  search: {
    ideas: [
      { label: 'A beach', query: 'beach' },
      { label: 'Oysters', query: 'oysters' },
      { label: 'Somewhere to park', query: 'parking' },
      { label: 'The tides', query: 'tides' },
      { label: 'A castle', query: 'castle' },
      { label: 'A walk', query: 'walk' }
    ],
    otherIdeas: [
      { label: 'Oysters', query: 'oysters' },
      { label: 'A beach', query: 'beach' },
      { label: 'A castle', query: 'castle' },
      { label: 'A walk', query: 'walk' }
    ],
    guides: [
      { label: '23 things to do in Saint-Malo', to: EN.thingsToDo },
      { label: 'Discover the Emerald Coast', to: EN.emeraldCoast },
      { label: 'Where to park in Saint-Malo', to: EN.parking }
    ],
    topics: [
      { label: 'Parking', posts: [EN.parking] },
      { label: 'Tides', posts: [EN.tides] },
      { label: 'Where to eat', tags: [114] }, // restaurants-in-saint-malo
      { label: 'Where to stay', tags: [98] }, // accommodation-in-saint-malo
      { label: 'What’s on', tags: [118] }, // events-in-saint-malo
      { label: 'Things to do', tags: [83] }, // saint-malo-activities
      { label: 'Around Saint-Malo', categories: [120] } // brittany
    ],
    homeCategories: [120]
  },
  landingHero: [],
  mailerlite: {
    groups: [
      { id: '88968404275299938', label: 'Saint-Malo and Brittany' }
    ],
    groupCommentEbook: '88968404275299938',
    groupSampleEbook: '88968404289980009'
  }
}

export const getSite = (lang: string): Site => (lang === 'en' ? en : fr)
