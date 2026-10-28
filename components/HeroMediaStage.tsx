"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";

export default function HeroMediaStage({ children }: { children: ReactNode }) {
    const stageRef = useRef<HTMLDivElement>(null);

    useLayoutEffect(() => {
        const stage = stageRef.current;
        const videoSlide = stage?.querySelector<HTMLElement>(".is-active");
        if (!stage || !videoSlide) return;

        const mobile = window.matchMedia("(max-width: 640px)");
        const positionGallery = () => {
            const left = mobile.matches
                ? videoSlide.getBoundingClientRect().left
                    - stage.getBoundingClientRect().left
                    + stage.scrollLeft
                    - parseFloat(window.getComputedStyle(stage).paddingLeft)
                : 0;

            // Scroll only the gallery so the page stays at its current position.
            stage.scrollTo({ left, behavior: "instant" });
        };

        positionGallery();
        mobile.addEventListener("change", positionGallery);
        return () => mobile.removeEventListener("change", positionGallery);
    }, []);

    return (
        <div
            ref={stageRef}
            className="video-stage"
            role="region"
            aria-label="Fort Lox storage photos and video"
            tabIndex={0}
        >
            {children}
        </div>
    );
}
