import { useEffect, useRef, useState } from 'react';

// Start at the requested threshold, then stay active until fully off screen.
export function useInView(threshold = 0) {
  const ref = useRef(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!ref.current || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) setVisible(false);
        else if (entry.intersectionRatio >= threshold) setVisible(true);
      },
      { threshold: threshold ? [0, threshold] : 0 },
    );
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [threshold]);
  return [ref, visible];
}
