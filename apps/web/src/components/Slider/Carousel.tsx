import { ChevronDoubleLeftIcon, ChevronDoubleRightIcon } from '@heroicons/react/24/outline';
import { motion } from 'framer-motion';
import { Children, type CSSProperties, type ReactNode, useState } from 'react';
import CarouselButton from './Buttons/CarouselButton';

const MAX_VISIBILITY = 2;

const Carousel = ({ children }: { children: ReactNode }) => {
    const [active, setActive] = useState(0);
    const count = Children.count(children);

    return (
        <motion.div exit={{ opacity: 0 }} transition={{ duration: 0.2 }} className="carousel">
            {Children.map(children, (child, i) => (
                <div
                    className="card-container"
                    // The 3D tilt is driven by these CSS variables (see .card-container in index.css).
                    style={
                        {
                            '--active': i === active ? 1 : 0,
                            '--offset': (active - i) / 3,
                            '--direction': Math.sign(active - i),
                            '--abs-offset': Math.abs(active - i) / 2,
                            pointerEvents: active === i ? 'auto' : 'none',
                            opacity: Math.abs(active - i) >= MAX_VISIBILITY ? '0' : '1',
                            display: Math.abs(active - i) > MAX_VISIBILITY ? 'none' : 'block',
                        } as CSSProperties
                    }
                >
                    {child}
                </div>
            ))}
            <div className="left-[19%] absolute flex flex-row place-content-center gap-96 xl:gap-[48rem] bottom-10">
                {active > 0 && (
                    <CarouselButton
                        handler={() => setActive((i) => i - 1)}
                        Icon={ChevronDoubleLeftIcon}
                        label="Previous game"
                    />
                )}
                {active < count - 1 && (
                    <CarouselButton
                        handler={() => setActive((i) => i + 1)}
                        Icon={ChevronDoubleRightIcon}
                        label="Next game"
                    />
                )}
            </div>
        </motion.div>
    );
};

export default Carousel;
