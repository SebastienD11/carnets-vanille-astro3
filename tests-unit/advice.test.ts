// Unit tests for the type of Sarah's coloured boxes. The texts are real openings. Run with `npm run test:unit`.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { adviceType, markAdviceBlocks, type AdviceType } from '../src/lib/adviceBlocks.ts'

const OPENINGS: Record<AdviceType, string[]> = {
  advice: [
    '<em>Mon conseil ?</em> Montez sur les remparts',
    '<em>Mon conseil&nbsp;?</em> Lorsque vous entrez dans le Mont',
    '<em>Mon conseil </em>? Pensez à réserver',
    'MON CONSEIL : partez tôt',
    'Mes conseils : partez tôt',
    '<em>Petit conseil</em> : s’il fait très beau, couvrez-vous encore plus !',
    'Astuce : prenez un parapluie',
    'Bon plan : si vous êtes chez Scotia, vous pouvez prendre la carte Scène',
    'N’oubliez pas de récupérer toutes vos fiches de paie',
    '<em>My advice<strong>:</strong></em> to learn more about the race',
    '<em>My tip</em>: Check the ice conditions',
    '<em>Pro tip</em>: If it’s a beautiful sunny day',
    // It names a galette, a price or opening hours, and is still advice.
    '<em>Mon conseil ?</em> Achetez une galette à 9€, les horaires sont affichés'
  ],
  info: [
    '<em>Infos pratiques</em> : les tickets coûtent 8€',
    '<em>Accès</em> : Depuis Stowe',
    'L’accès se fait par la plage',
    'Horaires : de 10h à 18h',
    'Adresse : 1 rue de Dinan',
    '<em>Practical information:</em> You can rent snowshoes',
    '<em>Practical info:</em> Access to the ice is free.',
    'Opening hours: note that the market is only open on weekends',
    'Getting there: take the bus'
  ],
  note: [
    '<em>Note</em> : il est possible de visiter le Fort national.',
    '<em>Note Septembre 2025 : cet article va évoluer',
    '<em>À noter</em> : votre employeur doit être averti',
    'A\u0300 noter : la même chose, avec un accent séparé',
    '&Agrave;&nbsp;noter : la même chose, écrite en entités',
    'Bon à savoir : le parking est gratuit',
    'Attention : la marée monte vite',
    '<em>Notes:</em> The tower is open all year round.'
  ],
  other: [
    'Le prix de la galette complète est de 9€. La crêpe beurre-sucre est à 4.50€.',
    'La complète est à 8,70€ et la crêpe beurre-sucre est à 4,40€.',
    '<em>Anecdote</em> : pendant l’été, vous pouvez observer la relève de la garde',
    '<em>Quelques marques à regarder</em> : Sorel, Decathlon..',
    '<strong>Le +</strong> : Le bassin tactile pour les plus grands.<br>',
    'Fun fact: during the summer, you can watch the Changing of the Guard',
    'Notebooks are sold at the entrance',
    ''
  ]
}

for (const [type, texts] of Object.entries(OPENINGS)) {
  test(`opening words: ${type}`, () => {
    for (const text of texts) assert.equal(adviceType(text, 'wp-block-verse'), type, text)
  })
}

test('the class written in WordPress wins over the text', () => {
  const text = '<em>Mon conseil ?</em> Partez tôt'
  for (const [word, type] of [
    ['conseil', 'advice'], ['advice', 'advice'], ['infos', 'info'], ['Info', 'info'], ['practical', 'info'],
    ['note', 'note'], ['autre', 'other'], ['other', 'other']
  ]) {
    assert.equal(adviceType('Une phrase', `wp-block-verse ${word}`), type)
    assert.equal(adviceType(text, `${word} wp-block-verse`), type)
  }
  // WordPress's own classes, and words we do not know, change nothing.
  assert.equal(adviceType(text, 'wp-block-verse has-note-color bleu'), 'advice')
})

test('a WordPress block keeps its class and text, and gets its type', () => {
  assert.equal(
    markAdviceBlocks('<p>Avant !</p>\n<pre class="wp-block-verse infos">Une phrase.<br>\nUne autre.</pre>'),
    '<p>Avant !</p>\n<div class="cv-advice" data-advice="info"><pre class="wp-block-verse infos">Une phrase.<br>\nUne autre.</pre></div>'
  )
})

test('French punctuation stays with its word, and links are not touched', () => {
  const text = markAdviceBlocks(
    '<pre><em>Mon conseil </em>? Venez ! <a href="/a" title="Oui ! Non">« Ici »</a> ; ou <b>là</b> : voilà</pre>'
  )
  assert.ok(
    text.includes(
      '<em>Mon conseil\u00a0</em>? Venez\u00a0! <a href="/a" title="Oui ! Non">«\u00a0Ici\u00a0»</a>\u00a0; ou <b>là</b>\u00a0: voilà'
    ),
    text
  )
})
