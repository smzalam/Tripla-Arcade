import {
    BookmarkSquareIcon,
    PuzzlePieceIcon,
    TrophyIcon,
    UserIcon,
} from '@heroicons/react/24/outline';

export type HeroIcon = typeof PuzzlePieceIcon;

export interface NavItem {
    name: string;
    url: string;
    Icon: HeroIcon;
}

export const NavItems: NavItem[] = [
    { name: 'Games', url: '/choose_games', Icon: PuzzlePieceIcon },
    { name: 'Leaderboard', url: '/leaderboard', Icon: TrophyIcon },
    { name: 'Guide', url: '/guide', Icon: BookmarkSquareIcon },
    { name: 'Profile', url: '/profile', Icon: UserIcon },
];
