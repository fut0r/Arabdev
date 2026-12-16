import { useInView } from './useInView';

export function ScrollIllustration({ name, still, width, height }) {
  const [image, inView] = useInView(0.5);
  const animate = inView && !still;
  return (
    <img
      ref={image}
      src={`/illustrations/${name}${animate ? '' : '-still'}.svg`}
      width={width}
      height={height}
      alt=""
      loading="lazy"
      decoding="async"
      fetchPriority="low"
    />
  );
}
