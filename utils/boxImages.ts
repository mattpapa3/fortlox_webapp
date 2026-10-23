const BOX_IMAGES: Record<string, string> = {
    Small: '/assets/boxes image w_logo/small.png',
    Medium: '/assets/boxes image w_logo/medium.png',
    Large: '/assets/boxes image w_logo/large.png',
    'Extra Large': '/assets/boxes image w_logo/xl.png',
}

export function getBoxImageSrc(size?: string | null): string {
    return BOX_IMAGES[size ?? 'Small'] ?? BOX_IMAGES.Small
}
