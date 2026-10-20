'use client';

import Image from 'next/image';
import { useState } from 'react';
import { BOX_SIZES, type BoxSizeKey } from '@/utils/boxSizes';
import styles from './BoxFitGallery.module.css';

type FitExample = {
    src: string;
    alt: string;
    caption: string;
};

function boxExamples(folder: string, size: string, images: [file: string, caption: string][]): FitExample[] {
    return images.map(([file, caption]) => ({
        src: `/assets/Aeiral boxes with items/${folder}/${file}`,
        alt: `${caption} storage example for the ${size} Fort Lox box`,
        caption,
    }));
}

const BOX_FIT_EXAMPLES: Record<BoxSizeKey, FitExample[]> = {
    small: boxExamples('small', 'Small', [
        ['small_tech.png', 'Tech Accessories'],
        ['Organized Office Supplies in Yellow-Lidded Bin.png', 'Office Supplies'],
        ['shoes.png', 'Shoes & Accessories'],
        ['decor.png', 'Decor'],
    ]),
    medium: boxExamples('medium', 'Medium', [
        ['sportsgear.png', 'Sports Gear'],
        ['college_essentials.png', 'College Essentials'],
        ['kitchenware.png', 'Kitchenware'],
        ['games.png', 'Games'],
    ]),
    large: boxExamples('large', 'Large', [
        ['bedding.png', 'Bedding'],
        ['Winter clothing.png', 'Winter Clothing'],
        ['seasonal_decorations.png', 'Seasonal Decorations'],
        ['tools.png', 'Tools'],
    ]),
    xlarge: boxExamples('xl', 'Extra Large', [
        ['camping.png', 'Camping Gear'],
        ['fitness.png', 'Fitness Equipment'],
        ['baby_equipment.png', 'Baby Equipment'],
        ['video_equipment.png', 'Video Equipment'],
    ]),
};

export default function BoxFitGallery() {
    const [selectedSize, setSelectedSize] = useState<BoxSizeKey>('small');
    const size = BOX_SIZES.find(option => option.key === selectedSize)!;

    return (
        <div className={styles.explorer}>
            <div className={styles.sizeOptions} role="group" aria-label="Choose a box size">
                {BOX_SIZES.map(option => (
                    <button
                        key={option.key}
                        type="button"
                        className={`${styles.sizeButton}${selectedSize === option.key ? ` ${styles.selected}` : ''}`}
                        aria-pressed={selectedSize === option.key}
                        aria-controls="box-fit-gallery"
                        onClick={() => setSelectedSize(option.key)}
                    >
                        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false">
                            <path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
                            <path d="m4 7.5 8 4.5 8-4.5M12 12v9M8 5.25l8 4.5" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
                        </svg>
                        <span>{option.label}</span>
                    </button>
                ))}
            </div>

            <div className={styles.selection} aria-live="polite" aria-atomic="true">
                <h3 id="box-fit-selection-title">{size.label} Box</h3>
                <p>{size.dimensions.replaceAll(' x ', ' × ')} inches</p>
            </div>

            <div id="box-fit-gallery" className={styles.gallery} role="region" aria-labelledby="box-fit-selection-title">
                {BOX_FIT_EXAMPLES[selectedSize].map(example => (
                    <figure key={example.src} className={styles.example}>
                        <Image className={styles.exampleImage} src={example.src} alt={example.alt} width={640} height={640} sizes="(max-width: 480px) calc(100vw - 40px), (max-width: 1080px) 50vw, 520px" />
                        <figcaption>{example.caption}</figcaption>
                    </figure>
                ))}
            </div>
        </div>
    );
}
