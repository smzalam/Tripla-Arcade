import IMAGES from '../../../assets/images/images';

interface ExitButtonProps {
    onClick: () => void;
    label?: string;
}

const ExitButton = ({ onClick, label = 'Leave' }: ExitButtonProps) => (
    <button
        onClick={onClick}
        className="flex flex-row gap-4 hover:bg-secondary px-4 hover:rounded-md active:bg-black place-items-center"
    >
        <span className="grid place-self-center justify-self-center text-3xl text-accent">
            {label}
        </span>
        <img
            src={IMAGES.backIcon}
            alt=""
            className="max-w-iconSize grid justify-self-center place-self-center"
        />
    </button>
);

export default ExitButton;
