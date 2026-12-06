import catalogueJson from './catalogue.json';
import type { Service } from '../lib/types';

export const catalogue = catalogueJson as unknown as {
  meta: { serviceCount: number; itemCount: number; extractedOn: string };
  settings: {
    serviceArea: string; deliveryWording: string; priceCaveat: string;
    instagram: string; supportEmail: string;
    features: Record<string, boolean>; offerActive: boolean;
  };
  offers: { id: string; title: string; description: string; terms: string }[];
  services: Service[];
  faqs: { id: string; question: string; answer: string }[];
};
export const services: Service[] = catalogue.services.filter((s) => s.visible);
export function serviceBySlug(slug: string): Service | undefined {
  return services.find((s) => s.slug === slug);
}
