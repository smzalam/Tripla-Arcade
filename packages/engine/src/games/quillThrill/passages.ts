/**
 * Passages for Quill Thrill. A passage's `kind` plays the part a map plays in the board games:
 * the daily system picks a kind and a passage of that kind.
 * Speeches are public-domain historical texts; everything else was written for Tripla.
 */
export type PassageKind = 'speech' | 'code' | 'numbers' | 'tongue-twister' | 'story';

export interface Passage {
    readonly id: string;
    readonly kind: PassageKind;
    readonly title: string;
    readonly text: string;
}

export const PASSAGES: readonly Passage[] = [
    {
        id: 'gettysburg',
        kind: 'speech',
        title: 'Gettysburg Address (1863)',
        text: 'Four score and seven years ago our fathers brought forth on this continent, a new nation, conceived in Liberty, and dedicated to the proposition that all men are created equal.',
    },
    {
        id: 'moon',
        kind: 'speech',
        title: 'Moon speech (1962)',
        text: 'We choose to go to the Moon in this decade and do the other things, not because they are easy, but because they are hard; because that goal will serve to organize and measure the best of our energies and skills.',
    },
    {
        id: 'fdr',
        kind: 'speech',
        title: 'First inaugural address (1933)',
        text: 'So, first of all, let me assert my firm belief that the only thing we have to fear is fear itself, nameless, unreasoning, unjustified terror which paralyzes needed efforts to convert retreat into advance.',
    },
    {
        id: 'code-fizz',
        kind: 'code',
        title: 'FizzBuzz',
        text: 'for (let i = 1; i <= 15; i++) { const out = (i % 3 === 0 ? "Fizz" : "") + (i % 5 === 0 ? "Buzz" : ""); console.log(out || i); }',
    },
    {
        id: 'code-sum',
        kind: 'code',
        title: 'Adding up',
        text: 'const total = scores.filter((s) => s > 0).map((s) => s * 2).reduce((sum, s) => sum + s, 0); return total;',
    },
    {
        id: 'numbers-launch',
        kind: 'numbers',
        title: 'Launch log',
        text: 'At 09:32 the rocket left pad 39A; by 09:44 it was 185 km up, moving at 7,800 m/s, with 3 of its 4 tanks empty and 2,310 kg of fuel left.',
    },
    {
        id: 'numbers-recipe',
        kind: 'numbers',
        title: 'Big batch',
        text: 'Mix 450 g of flour, 12 g of salt, 7 g of yeast and 320 ml of water; rest for 90 minutes, bake at 230 C for 25 to 30 minutes, then cool for 1 hour.',
    },
    {
        id: 'twister-duck',
        kind: 'tongue-twister',
        title: 'Duck pond',
        text: 'Quick quacking ducks quietly quit the quaint quay, while quirky quokkas quickly question which quacks quack quickest.',
    },
    {
        id: 'twister-quill',
        kind: 'tongue-twister',
        title: 'Quill skills',
        text: 'A skilled scribe still scribbles thrilling lines with a silly quill, swiftly spilling ink on six thick sheets of slick silk.',
    },
    {
        id: 'story-lighthouse',
        kind: 'story',
        title: 'The lighthouse',
        text: 'Every night the keeper climbed the hundred steps, wound the great lamp, and watched its beam sweep the dark water, counting the ships that passed safely home.',
    },
];

export const passageById = (id: string): Passage | undefined => PASSAGES.find((p) => p.id === id);
