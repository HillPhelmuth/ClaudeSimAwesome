// `id` is the folder the build publishes the game in, the #play/<id> link and the key favorites are saved under.
const games = [
  {
    id: 'racing',
    title: 'Awesome Racing',
    genre: 'Racing',
    image: '/covers/racing.webp',
    description:
      'Race up to seven rivals at Laguna Seca, or drive 10 km of Highway 1 through Big Sur while the weather changes the road.',
    controls: 'Keyboard or gamepad',
    colors: ['#ffc21a', '#14161a'],
  },
  {
    id: 'boxing',
    title: 'The Long Count',
    genre: 'Sports',
    image: '/covers/boxing.webp',
    description:
      'One heavyweight fight night, from the ring walks to the scorecards. Pick your punches, then work your own corner between rounds.',
    controls: 'Keyboard or gamepad',
    colors: ['#c4202c', '#ffffff'],
  },
  {
    id: 'rts',
    title: 'Coldfront',
    genre: 'Strategy',
    image: '/covers/rts.webp',
    description:
      'Lead one of three very different armies through a winter that picks no sides. Learn the ropes, fight skirmishes, raid bases or outlast the cold.',
    controls: 'Keyboard and mouse',
    local: 'You play against the computer. Online rooms need the game’s own server.',
    colors: ['#bfe4f5', '#14161a'],
  },
  {
    id: 'shooter',
    title: 'Cinder Psalm',
    genre: 'Shooter',
    image: '/covers/shooter.webp',
    description:
      'Five levels of gothic machine-hell in ink and molten iron. Dash, hook and kick your way through, with no reloading and no cover.',
    controls: 'Keyboard and mouse, or gamepad',
    colors: ['#ff7a1a', '#14161a'],
  },
  {
    id: 'sniper',
    title: 'Cold Bore',
    genre: 'Sniper',
    image: '/covers/sniper.webp',
    description:
      'Plan, pack and walk into an alpine valley. Measure the distance, read the wind, hide the shot under a noise, then get out while they hunt you.',
    controls: 'Keyboard and mouse, or gamepad',
    colors: ['#3b5631', '#ffffff'],
  },
  {
    id: 'snowboard',
    title: 'Awesome Snowboard',
    genre: 'Sports',
    image: '/covers/snowboard.webp',
    description:
      'An open mountain, 8 km across. Ride groomed pistes, backcountry lines, a terrain park and the village streets.',
    controls: 'Keyboard and mouse, or gamepad',
    local: 'You ride alone with computer riders. Sharing the mountain needs the game’s own server.',
    colors: ['#1c5fd4', '#ffffff'],
  },
  {
    id: 'fighter',
    title: 'Awesome Fighter',
    genre: 'Fighting',
    image: '/covers/fighter.webp',
    description:
      'Six fighters, an arcade ladder and a training room that shows its working. Play the computer or share a keyboard.',
    controls: 'Keyboard, gamepad or touch',
    local: 'Play here is on this device. Online matches need the game’s own server.',
    colors: ['#19c5c2', '#14161a'],
  },
  {
    id: 'towers',
    title: 'Hollowspire',
    genre: 'Tower Defense',
    image: '/covers/towers.webp',
    description:
      'Build and fuse towers with no timer running, then jump in and fight beside them. Three maps, four classes, three bosses.',
    controls: 'Keyboard and mouse, or gamepad',
    colors: ['#6a3fc9', '#ffffff'],
  },
]

const SITE = '56Opus Games'
const STORE = '56opus.favorites'
const $ = (id) => document.getElementById(id)
const icons = {
  play: '<path d="M6 3.5v17l14-8.5z" fill="currentColor" stroke="none"/>',
  heart: '<path d="M12 20.5 3.9 12.4a5 5 0 0 1 7.1-7.1l1 1 1-1a5 5 0 0 1 7.1 7.1z"/>',
  left: '<path d="m14.5 5-7 7 7 7"/>',
  right: '<path d="m9.5 5 7 7-7 7"/>',
  full: '<path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5"/>',
}
const icon = (name) => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${icons[name]}</svg>`
const paint = (el, [field, ink]) => {
  el.style.setProperty('--field', field)
  el.style.setProperty('--ink', ink)
}

const favorites = new Set()
function readFavorites() {
  favorites.clear()
  try {
    const saved = JSON.parse(localStorage.getItem(STORE) ?? '[]')
    for (const { id } of games) if (saved.includes(id)) favorites.add(id)
  } catch {
    // Storage is blocked or damaged: start with no favorites.
  }
}
function toggleFavorite(id) {
  if (!favorites.delete(id)) favorites.add(id)
  try {
    localStorage.setItem(STORE, JSON.stringify([...favorites]))
  } catch {
    // Storage is blocked: the choice lasts until the page closes.
  }
}

let featured = 0
let genre = ''
let savedOnly = false
let playing = null
let scroll = 0

function showHeart(button, game) {
  button.setAttribute('aria-pressed', favorites.has(game.id))
  button.setAttribute('aria-label', `Favorite ${game.title}`)
}

function facts(game) {
  return [game.genre, game.controls, game.local && 'Local play']
    .filter(Boolean)
    .map((text) => `<span>${text}</span>`)
    .join('')
}

function feature(index) {
  featured = (index + games.length) % games.length
  const game = games[featured]
  paint($('hero'), game.colors)
  $('rings').style.setProperty('--turn', index)
  $('art').src = game.image
  $('title').textContent = game.title
  $('description').textContent = game.description
  $('facts').innerHTML = facts(game)
  $('play').href = `#play/${game.id}`
  showHeart($('like'), game)
  ;[...$('dots').children].forEach((dot, i) => dot.setAttribute('aria-pressed', i === featured))
}

// The ring angle keeps counting past the last game so the rings always turn the way you are going.
let position = 0
const step = (by) => feature((position += by))
const jump = (to) => step(to - featured)

function card(game) {
  const item = document.createElement('article')
  item.dataset.id = game.id
  paint(item, game.colors)
  item.innerHTML = `
    <a href="#play/${game.id}">
      <span class="cover"><img src="${game.image}" alt="" width="1600" height="900" loading="lazy" /><i>${icon('play')}</i></span>
      <h3>${game.title}</h3>
    </a>
    <button class="heart">${icon('heart')}</button>
    <p>${game.description}</p>
    <p class="facts">${facts(game)}</p>`
  const heart = item.querySelector('button')
  showHeart(heart, game)
  heart.onclick = () => {
    toggleFavorite(game.id)
    showHeart(heart, game)
    showHeart($('like'), games[featured])
    showSavedCount()
    if (!savedOnly || favorites.has(game.id)) return
    const next = item.nextElementSibling ?? item.previousElementSibling
    renderShelf()
    if (next) $('grid').querySelector(`[data-id="${next.dataset.id}"] .heart`)?.focus()
    else $('nav-all').focus()
  }
  return item
}

function showSavedCount() {
  $('saved-count').textContent = favorites.size || ''
}

function renderShelf() {
  const visible = games.filter((g) => (!savedOnly || favorites.has(g.id)) && (!genre || g.genre === genre))
  $('hero').hidden = savedOnly
  $('nav-all').setAttribute('aria-current', savedOnly ? 'false' : 'page')
  $('nav-saved').setAttribute('aria-current', savedOnly ? 'page' : 'false')
  $('shelf-title').textContent = savedOnly ? 'Favorites' : 'All games'
  for (const button of $('genres').children) button.setAttribute('aria-pressed', button.value === genre)
  $('grid').replaceChildren(...visible.map(card))
  // Rows hold three. Wide cards at the start use up the remainder, so no row ends with a gap.
  const wide = visible.length < 2 ? 0 : [0, 4, 2][visible.length % 3]
  ;[...$('grid').children].forEach((item, i) => item.classList.toggle('wide', i < wide))
  $('empty').textContent = visible.length
    ? ''
    : favorites.size
      ? `None of your favorites are in ${genre}.`
      : 'No favorites yet. Select the heart on a game to keep it here.'
  showSavedCount()
}

function open(game) {
  if (!playing) scroll = scrollY
  playing = game
  paint($('player'), game.colors)
  $('playing').textContent = game.title
  $('note').textContent = game.local ?? ''
  $('exit').href = savedOnly ? '#favorites' : '#library'
  const frame = document.createElement('iframe')
  frame.title = game.title
  frame.allow = 'fullscreen; gamepad; autoplay; clipboard-write'
  frame.src = `/${game.id}/`
  frame.onload = () => frame.focus()
  $('stage').replaceChildren(frame)
}

function route() {
  const game = games.find((g) => location.hash === `#play/${g.id}`)
  $('library').hidden = !!game
  $('player').hidden = !game
  document.title = game ? `${game.title} | ${SITE}` : SITE
  if (game) return open(game)

  // Removing the frame is what stops the game, its sound and its pointer lock.
  $('stage').replaceChildren()
  savedOnly = location.hash === '#favorites'
  renderShelf()
  if (!playing) return
  const last = playing.id
  playing = null
  scrollTo(0, scroll)
  $('grid').querySelector(`[data-id="${last}"] a`)?.focus({ preventScroll: true })
}

$('play').innerHTML = `${icon('play')}Play now`
$('like').innerHTML = icon('heart')
$('prev').innerHTML = icon('left')
$('next').innerHTML = icon('right')
$('exit').insertAdjacentHTML('afterbegin', icon('left'))
$('full').insertAdjacentHTML('afterbegin', icon('full'))
games.forEach((game, i) => {
  const dot = document.createElement('button')
  dot.setAttribute('aria-label', game.title)
  dot.onclick = () => jump(i)
  $('dots').append(dot)
})
for (const name of ['', ...new Set(games.map((g) => g.genre))]) {
  const button = document.createElement('button')
  button.value = name
  button.textContent = name || 'All genres'
  button.onclick = () => {
    genre = name
    renderShelf()
  }
  $('genres').append(button)
}

$('prev').onclick = () => step(-1)
$('next').onclick = () => step(1)
$('like').onclick = () => {
  toggleFavorite(games[featured].id)
  showHeart($('like'), games[featured])
  renderShelf()
}
$('random').onclick = () => {
  location.hash = `play/${games[Math.floor(Math.random() * games.length)].id}`
}
$('full').hidden = !document.fullscreenEnabled
$('full').onclick = async () => {
  const frame = $('stage').firstElementChild
  try {
    await frame.requestFullscreen()
  } catch {
    // The browser refused; the game keeps running in the page.
  }
  frame.focus()
}
addEventListener('hashchange', route)
addEventListener('storage', (event) => {
  if (event.key !== STORE && event.key !== null) return
  readFavorites()
  showHeart($('like'), games[featured])
  renderShelf()
})

readFavorites()
feature(0)
route()
