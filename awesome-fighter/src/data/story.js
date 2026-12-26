// Who says what. One night a year the city stops its clocks, and whoever is left standing decides what time it starts again.
// Panels: art = who is drawn [fighter, pose, options], cap = narration, say = [fighter, line].
const P = (art, text, bg) => ({ art, ...(Array.isArray(text) ? { say: text } : { cap: text }), bg })
const NIGHT = 'night', DAWN = 'dawn', FIRE = 'fire', INK = 'ink', NEON = 'neon', MIST = 'mist', LEAF = 'leaf', BRASS = 'brass'

// three rivalries, and both sides of each
export const RIVAL = { mako: 'bruna', bruna: 'mako', wick: 'sable', sable: 'wick', zuzu: 'tock', tock: 'zuzu' }
export const QUOTES = {
  mako: { any: 'Good round. Same time tomorrow?', bruna: 'You taught me to stand my ground. You never taught me to stay there.', wick: 'Nice lamp. I work nights, I can see fine without it.', zuzu: 'You are quick. The sea is quicker, and it does not wear skates.', sable: 'Two stances, one way down.', tock: 'I start work at five. You can tell the clock I will be on time.', mako: 'I have been meaning to have a word with myself.' },
  bruna: { any: 'Drink some water. Then go home.', mako: 'You swing like the tide, boy. All that way in, all that way out.', wick: 'I have carried bells heavier than your whole swamp.', zuzu: 'Stand still and I will sign the cast.', sable: 'Pretty fans. I needed the breeze.', tock: 'I cast the bell in your tower. I know exactly where it cracks.', bruna: 'Finally. Somebody my own size.' },
  wick: { any: 'Go back the way you came. Follow the small lights, not the large ones.', mako: 'All that water, and still you came to put out one flame.', bruna: 'Iron forgets it was ever stone. The marsh does not.', zuzu: 'Hush now. You will wake the reeds.', sable: 'You swept the dead from your courtyard. Where did you think they went?', tock: 'I have waited longer than you have counted.', wick: 'So that is how I look to travellers.' },
  zuzu: { any: 'Again! Again! No? Your loss. I mean that literally.', mako: 'Cute scarf. Thanks for the handle!', bruna: 'Big arms, big swing, big miss!', wick: 'Your swamp needs a better playlist.', sable: 'You do two dances. I do all of them.', tock: 'Closing time is whenever I say it is!', zuzu: 'Okay, she was REALLY good.' },
  sable: { any: 'You were watching the wrong hand.', mako: 'Such honest fists. We will cure you of that.', bruna: 'A mountain is only a very slow landslide.', wick: 'Keep your lantern. Some of us prefer not to see what follows us.', zuzu: 'Sit. Breathe. You have been falling since you arrived.', tock: 'A machine with one face. How restful that must be.', sable: 'The tenth fold. I had wondered.' },
  tock: { any: 'Two minutes, eleven seconds. I had allowed for three.', mako: 'You are paid by the hour, I believe. You owe me one.', bruna: 'Your bell has rung four hundred thousand times. It has been flat for all of them.', wick: 'Your flame burns nine percent slow. I have corrected it.', zuzu: 'The party ended at midnight, madam. It has always ended at midnight.', sable: 'Two faces, and neither tells the time.', tock: 'One of us is fast. I shall find out which.' },
}
export const quote = (a, b) => QUOTES[a]?.[b] ?? QUOTES[a]?.any ?? ''

export const STORY = {
  mako: {
    open: [P([['mako', 'idle']], 'Midnight, Harbour Nine. Every clock in the city stops, the way they do for one night each year.', NIGHT), P([['mako', 'walkF', { e: 'grit' }]], ['mako', 'Last one standing says what time it starts again? Fine. I need a day off.'], NIGHT)],
    rival: [P([['bruna', 'idle', { flip: 1 }]], ['bruna', 'You left my foundry with your hands still soft, Mako Reyes.'], FIRE), P([['mako', 'idle', { e: 'grit' }]], ['mako', 'You told me to come back when I could knock you down.'], FIRE), P([['bruna', 'win', { flip: 1 }]], ['bruna', 'I told you to come back when you could lift the bell. Close enough. Show me.'], FIRE)],
    boss: [P([['mako', 'idle']], 'The top of the tower should be empty. It is not.', INK), P([['mako', 'idle', { ghost: 1, flip: 1, pal: 0 }]], 'Everybody who climbs this far meets the same person.', INK), P([['mako', 'idle', { e: 'grit' }]], ['mako', 'Huh. I really do drop my left.'], INK)],
    end: [P([['mako', 'win']], 'The ink runs off the ledge and into the rain. Mako puts one wrapped hand on the great brass key.', INK), P([['bruna', 'win', { flip: 1 }], ['mako', 'idle']], ['bruna', 'Well? What time is it, champion?'], BRASS), P([['mako', 'win', { e: 'smirk' }]], ['mako', 'Sunday.'], DAWN)],
  },
  bruna: {
    open: [P([['bruna', 'idle']], 'The Iron Opera, final act. Half the audience is asleep. The furnace is not.', FIRE), P([['bruna', 'win']], ['bruna', 'I cast the bell in that tower forty years ago. Tonight I am going up there to tune it.'], FIRE)],
    rival: [P([['mako', 'idle', { flip: 1 }]], ['mako', 'You could take the stairs slower. Nobody would laugh.'], NIGHT), P([['bruna', 'idle', { e: 'grit' }]], ['bruna', 'I carried you down stairs once. Broken nose, crying about a scarf.'], NIGHT), P([['mako', 'idle', { flip: 1, e: 'grit' }]], ['mako', 'It is a good scarf. Hands up, Bruna.'], NIGHT)],
    boss: [P([['bruna', 'idle']], 'The bell hums before anyone has touched it.', INK), P([['bruna', 'idle', { ghost: 1, flip: 1 }]], 'Something black and very large is leaning on it, the way she always does.', INK), P([['bruna', 'idle', { e: 'grit' }]], ['bruna', 'Off. You will leave a mark.'], INK)],
    end: [P([['bruna', 'win']], 'She sets her shoulder to the bell and pushes, a hair to the left.', INK), P([['tock', 'idle', { flip: 1 }]], ['tock', 'Madam, that is... that is actually rather better.'], BRASS), P([['bruna', 'win', { e: 'smirk' }]], 'It rings once, in tune, and the whole city wakes up without knowing why it feels so well rested.', DAWN)],
  },
  wick: {
    open: [P([['wick', 'idle']], 'Lantern Marsh. The travellers have gone home. The lights have not.', MIST), P([['wick', 'walkF']], ['wick', 'No clocks tonight. Then the ones I look after may walk a little further than usual.'], MIST)],
    rival: [P([['sable', 'idle', { flip: 1 }]], ['sable', 'Lampkeeper. You are standing on nine generations of my family.'], LEAF), P([['wick', 'idle']], ['wick', 'I know. I walk them home every night. They ask after you.'], LEAF), P([['sable', 'idle', { flip: 1, e: 'grit' }]], ['sable', 'Then tell them I was busy.'], LEAF)],
    boss: [P([['wick', 'idle']], 'At the top of the tower the lantern gutters. It has never done that before.', INK), P([['wick', 'idle', { ghost: 1, flip: 1 }]], 'Every light throws a shadow. He had always wondered where his went.', INK), P([['wick', 'idle']], ['wick', 'There you are. Come in out of the dark.'], INK)],
    end: [P([['wick', 'win']], 'He hangs the lantern on the minute hand. From up here it reaches everyone.', INK), P([['sable', 'idle', { flip: 1 }]], ['sable', 'Grandmother says to stand up straight. She is insufferable.'], MIST), P([['wick', 'win']], ['wick', 'Let it be an hour before dawn. Just until they are all across.'], DAWN)],
  },
  zuzu: {
    open: [P([['zuzu', 'idle', { e: 'smirk' }]], 'Halo Rink. Last song of the night. It has been the last song for three hours.', NEON), P([['zuzu', 'win']], ['zuzu', 'The clocks stop and the winner picks the time? So nobody ever has to go HOME?'], NEON)],
    rival: [P([['tock', 'idle', { flip: 1 }]], ['tock', 'Miss Ricochet. Your licence expired at midnight. You have been dancing in tomorrow without a permit.'], BRASS), P([['zuzu', 'idle', { e: 'grit' }]], ['zuzu', 'You turned my lights off in the middle of the CHORUS, clock man.'], BRASS), P([['tock', 'idle', { flip: 1 }]], ['tock', 'It was a very long chorus.'], BRASS)],
    boss: [P([['zuzu', 'idle']], 'No music up here. Just wheels, going round, a half beat behind her own.', INK), P([['zuzu', 'idle', { ghost: 1, flip: 1 }]], 'It has the hair. It has the boots. It is not having any fun at all.', INK), P([['zuzu', 'idle', { e: 'grit' }]], ['zuzu', 'Nope. Nope! Nobody gets to be sad in MY skates.'], INK)],
    end: [P([['zuzu', 'win', { e: 'smirk' }]], 'She winds the key as far as it will go, and then she keeps winding.', INK), P([['tock', 'idle', { flip: 1 }]], ['tock', 'It is eleven fifty-nine. It will be eleven fifty-nine for some time. I shall need a drink.'], NEON), P([['zuzu', 'win', { e: 'smirk' }]], ['zuzu', 'ONE. MORE. SONG!'], NEON)],
  },
  sable: {
    open: [P([['sable', 'idle']], 'The Ninefold Court falls silent. A leaf stops halfway to the ground.', LEAF), P([['sable', 'idle', { e: 'grit' }]], ['sable', 'Eight of us climbed that tower. Eight portraits in the hall. I would rather not be painted.'], LEAF)],
    rival: [P([['wick', 'idle', { flip: 1 }]], ['wick', 'You have two faces, and you look tired in both.'], MIST), P([['sable', 'idle']], ['sable', 'And you have one, and you hide it. Stand aside.'], MIST), P([['wick', 'idle', { flip: 1 }]], ['wick', 'Your eight are behind me. They would like to watch.'], MIST)],
    boss: [P([['sable', 'idle']], 'The last door is painted with eight figures and one empty space.', INK), P([['sable', 'idle', { ghost: 1, flip: 1 }]], 'The space steps down off the wall.', INK), P([['sable', 'idle', { e: 'grit' }]], ['sable', 'Which of us is the copy? No. Do not tell me. Let us find out.'], INK)],
    end: [P([['sable', 'win']], 'She folds the fans, both of them, and for once does not open them again.', INK), P([['wick', 'idle', { flip: 1 }]], ['wick', 'They have gone on ahead. They said to say it was nicely done.'], LEAF), P([['sable', 'win', { e: 'smirk' }]], ['sable', 'Then let it be early morning, some time in spring. I should like to see how that one goes.'], DAWN)],
  },
  tock: {
    open: [P([['tock', 'idle']], 'The Clockworks. For three hundred and sixty-four days he keeps the time. Tonight it is anybody\'s.', BRASS), P([['tock', 'win']], ['tock', 'Intolerable. I shall enter the thing myself, and set it to precisely what it was.'], BRASS)],
    rival: [P([['zuzu', 'idle', { flip: 1, e: 'smirk' }]], ['zuzu', 'Clock man! You came to a PARTY!'], NEON), P([['tock', 'idle']], ['tock', 'I came to a violation. There are forty of you dancing on the hour hand.'], NEON), P([['zuzu', 'idle', { flip: 1, e: 'smirk' }]], ['zuzu', 'Forty-one if you put the big key down!'], NEON)],
    boss: [P([['tock', 'idle']], 'Something in the tower is ticking. It is ticking one second ahead of him.', INK), P([['tock', 'idle', { ghost: 1, flip: 1 }]], 'He has never once been late. He has often wondered what for.', INK), P([['tock', 'idle']], ['tock', 'You are fast, sir. I must insist that you stop.'], INK)],
    end: [P([['tock', 'win']], 'He opens the great case, sets the hands to the exact second, and waits.', INK), P([['zuzu', 'idle', { flip: 1, e: 'smirk' }]], ['zuzu', 'So that is it? Same as before? You could have ANYTHING!'], BRASS), P([['tock', 'win']], ['tock', 'I have added one minute. For dancing. Do not tell the others.'], DAWN)],
  },
}
