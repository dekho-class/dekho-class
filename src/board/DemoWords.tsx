import { useLayoutEffect, useRef } from "react";
import { written } from "../shared/script";

// Fit the actual Urdu lines inside the space left by the question panel and navigation.
export function DemoWords({ text }: { text: string }) {
  const area = useRef<HTMLDivElement>(null);
  const paragraph = useRef<HTMLParagraphElement>(null);

  useLayoutEffect(() => {
    const box = area.current!, words = paragraph.current!;
    box.scrollTop = 0;
    function fit() {
      if (!box.isConnected || !box.clientHeight || !box.clientWidth) return;
      // Below the readable minimum the box scrolls, starting at the first line.
      let low = 24, high = 46;
      while (low < high) {
        const size = Math.ceil((low + high) / 2);
        words.style.fontSize = size + "px";
        if (words.offsetHeight <= box.clientHeight && words.scrollWidth <= box.clientWidth) low = size;
        else high = size - 1;
      }
      words.style.fontSize = low + "px";
    }
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(box);
    document.fonts.addEventListener("loadingdone", fit);
    return () => {
      observer.disconnect();
      document.fonts.removeEventListener("loadingdone", fit);
    };
  }, [text]);

  return (
    <div className="demo-reading" tabIndex={0} role="region" aria-label="Lesson text" ref={area}>
      <p {...written(text)} ref={paragraph}>{text}</p>
    </div>
  );
}
