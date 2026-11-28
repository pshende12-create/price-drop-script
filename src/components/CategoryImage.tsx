import { useEffect, useState } from 'react';
import { Package } from 'lucide-react';
import { CATEGORY_IMAGE_MAP } from '../data/nagpurCatalog';
import type { CategoryId } from '../types/market';
import { resolveProductStudioFallbackImage } from '../utils/storefrontEngine';

interface CategoryImageProps {
  category: CategoryId;
  alt: string;
  imageUrl?: string;
  productName?: string;
  brand?: string;
  className?: string;
}

/**
 * Displays the original API/store product photo when available & allowed,
 * automatically falling back to the matching high-res generated studio image
 * (and finally a styled icon placeholder) so no image frame ever breaks.
 */
export function CategoryImage({
  category,
  alt,
  imageUrl,
  productName,
  brand,
  className = 'h-10 w-10',
}: CategoryImageProps) {
  const studioFallback = productName
    ? resolveProductStudioFallbackImage({ name: productName, brand, category })
    : CATEGORY_IMAGE_MAP[category];

  const [useFallback, setUseFallback] = useState(!imageUrl);
  const [fallbackFailed, setFallbackFailed] = useState(false);

  useEffect(() => {
    setUseFallback(!imageUrl);
    setFallbackFailed(false);
  }, [imageUrl, studioFallback]);

  const activeSrc = !useFallback && imageUrl ? imageUrl : studioFallback;

  if (fallbackFailed || !activeSrc) {
    return (
      <div
        className={`${className} flex shrink-0 items-center justify-center rounded-md border border-slate-200 bg-slate-100 text-slate-400`}
        aria-label={alt}
      >
        <Package className="h-4 w-4" aria-hidden="true" />
      </div>
    );
  }

  return (
    <img
      src={activeSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      loading="lazy"
      onError={() => {
        if (!useFallback && imageUrl) {
          setUseFallback(true);
        } else {
          setFallbackFailed(true);
        }
      }}
      className={`${className} shrink-0 rounded-md border border-slate-200/80 bg-slate-100 object-cover`}
    />
  );
}
