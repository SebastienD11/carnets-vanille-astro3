// Sarah's coloured boxes: the "verse" blocks of WordPress, which arrive as <pre>. Each one gets a type,
// and global.css gives each type its colour and its drawing.
import { decode } from 'html-entities'

export type AdviceType = 'advice' | 'info' | 'note' | 'other'

// The opening words that give the type, in French and English, written as `plain` leaves them.
// Anything else (prices, anecdotes, brands...) is "other".
const OPENINGS: [AdviceType, RegExp][] = [
  ['advice', /^((mon|mes|my|petits?|pro) )?(conseils?|astuces?|advice|tips?)\b|^bons? plans?\b|^n oubliez pas\b|^don t forget\b/],
  ['info', /^(infos?|informations?|practical info(rmation)?|acces|access|horaires?|opening (hours|times)|adresses?|address|(how to )?get(ting)? there)\b/],
  ['note', /^(notes?|a noter|please note|bon a savoir|good to know|attention)\b/]
]

// The words Sarah can write in the block's "Additional CSS class" field. They win over the text.
const CLASSES: Record<string, AdviceType> = {
  conseil: 'advice',
  conseils: 'advice',
  astuce: 'advice',
  advice: 'advice',
  tip: 'advice',
  info: 'info',
  infos: 'info',
  practical: 'info',
  note: 'note',
  notes: 'note',
  autre: 'other',
  other: 'other'
}

/** Lower case, without tags, accents or punctuation, and with single spaces. */
const plain = (html: string) =>
  decode(html.replace(/<br\b[^>]*>/gi, ' ').replace(/<[^>]*>/g, ''))
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()

export function adviceType(html: string, className = ''): AdviceType {
  for (const word of plain(className.replace(/[^\s]*-[^\s]*/g, '')).split(' ')) {
    if (Object.hasOwn(CLASSES, word)) return CLASSES[word]
  }
  // "Les horaires" and "L'accès" open like "Horaires" and "Accès".
  const opening = plain(html).replace(/^(les?|la|l|the) /, '')
  return OPENINGS.find(([, words]) => words.test(opening))?.[0] ?? 'other'
}

/** French puts a space before ! ? : ; and inside « ». A line must not break there. Tags are left alone. */
const keepPunctuation = (html: string) =>
  html.replace(/<[^>]*>|« | +(?=(?:<[^>]*>)*[!?:;»])/g, (match) =>
    match[0] === '<' ? match : match[0] === '«' ? '«\u00a0' : '\u00a0'
  )

export const markAdviceBlocks = (html: string) =>
  html.replace(/<pre\b([^>]*)>([\s\S]*?)<\/pre>/g, (_, attrs: string, text: string) => {
    const type = adviceType(text, attrs.match(/\sclass="([^"]*)"/)?.[1])
    return `<div class="cv-advice" data-advice="${type}"><pre${attrs}>${keepPunctuation(text)}</pre></div>`
  })
