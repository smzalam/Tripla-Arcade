// Random guest names like "Brave Falcon".
const ADJECTIVES = [
    'Brave', 'Clever', 'Swift', 'Quiet', 'Lucky', 'Bold', 'Calm', 'Eager', 'Fuzzy', 'Gentle',
    'Happy', 'Jolly', 'Keen', 'Lively', 'Merry', 'Nimble', 'Plucky', 'Quick', 'Rapid', 'Sly',
    'Snappy', 'Sunny', 'Tiny', 'Witty', 'Zesty', 'Daring', 'Mellow', 'Spry', 'Cosmic', 'Breezy',
];

const ANIMALS = [
    'Falcon', 'Otter', 'Badger', 'Panda', 'Fox', 'Heron', 'Lynx', 'Moose', 'Newt', 'Owl',
    'Puffin', 'Quokka', 'Raven', 'Seal', 'Tiger', 'Walrus', 'Yak', 'Zebra', 'Duck', 'Gecko',
    'Koala', 'Lemur', 'Marten', 'Ocelot', 'Penguin', 'Robin', 'Sloth', 'Toucan', 'Wombat', 'Bison',
];

const pick = <T>(items: readonly T[], random: () => number): T =>
    items[Math.floor(random() * items.length)] as T;

export const randomNickname = (random: () => number = Math.random): string =>
    `${pick(ADJECTIVES, random)} ${pick(ANIMALS, random)}`;
