import type { HeroIcon } from '../../Navigation/NavItems';

interface CarouselButtonProps {
    handler: () => void;
    Icon: HeroIcon;
    label: string;
}

const CarouselButton = ({ handler, Icon, label }: CarouselButtonProps) => (
    <button className="bg-secondary rounded-lg px-12 py-2" onClick={handler} aria-label={label}>
        <Icon className="text-primary h-12 w-12" />
    </button>
);

export default CarouselButton;
